"""Offline sampler, synths and mixer for the show's soundtrack.

Orchestral samples: Sonatina Symphonic Orchestra (github.com/peastman/sso, CC Sampling Plus 1.0), read through its
own SFZ maps. Accordion, drums, bass and pads are synthesised here.
"""
import math, os, re
import numpy as np
import soundfile as sf
import pyloudnorm
from numba import njit
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
ROOT = os.environ['SSO']  # path to ".../Sonatina Symphonic Orchestra"
rng = np.random.default_rng(24)
NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def midi(s):
    """'eb4' or 'c#5' or '60' -> midi number, c4 = 60."""
    s = s.strip().lower()
    if re.fullmatch(r'-?\d+', s):
        return int(s)
    m = re.fullmatch(r'([a-g])([#b]*)(-?\d)', s)
    if not m:
        raise ValueError(f'not a note: {s!r}')
    return 12 * (int(m[3]) + 1) + NOTE[m[1]] + m[2].count('#') - m[2].count('b')


@njit(cache=True)
def resample(x, ratio, n, start):
    """Cubic Hermite read of a stereo sample at `ratio` source frames per output frame."""
    out = np.zeros((n, 2), np.float32)
    N = x.shape[0]
    p = float(start)
    for i in range(n):
        k = int(p)
        if k + 2 >= N:
            break
        f = p - k
        for c in range(2):
            a = x[k - 1 if k > 0 else 0, c]; b = x[k, c]; d = x[k + 1, c]; e = x[k + 2, c]
            c1 = 0.5 * (d - a); c2 = a - 2.5 * b + 2 * d - 0.5 * e; c3 = 0.5 * (e - a) + 1.5 * (b - d)
            out[i, c] = ((c3 * f + c2) * f + c1) * f + b
        p += ratio
    return out


def parse_sfz(path):
    """Regions of an SFZ file as dicts, with #include and #define resolved and group values inherited."""
    defs = {}

    def load(p):
        out = []
        for line in open(p, encoding='latin1'):
            line = line.split('//')[0].strip()
            m = re.match(r'#define\s+(\$\w+)\s+(\S+)', line)
            if m:
                defs[m[1]] = m[2]; continue
            m = re.match(r'#include\s+"([^"]+)"', line)
            if m:
                out += load(os.path.join(os.path.dirname(path), m[1].replace('\\', '/'))); continue
            for k, v in defs.items():
                line = line.replace(k, v)
            if line:
                out.append(line)
        return out

    regions, group, cur = [], {}, None
    for line in load(path):
        for tok in re.findall(r'<\w+>|\w+=.*?(?=\s+\w+=|\s*<\w+>|$)', line):
            if tok.startswith('<'):
                if tok == '<group>':
                    group = cur = {}
                elif tok == '<region>':
                    cur = dict(group); regions.append(cur)
                else:
                    cur = {}
            elif cur is not None:
                k, v = tok.split('=', 1)
                cur[k] = v.strip()
    return [r for r in regions if 'sample' in r]


_cache = {}


def load_sample(path):
    if path not in _cache:
        x, sr = sf.read(path, dtype='float32', always_2d=True)
        if x.shape[1] == 1:
            x = np.repeat(x, 2, 1)
        _cache[path] = (np.ascontiguousarray(x[:, :2]), sr)
    return _cache[path]


class Sampler:
    def __init__(self, sfz, attack=0.0, release=0.35, bright=(900, 4.5), offset=0, only=None):
        self.attack, self.release, self.bright, self.offset = attack, release, bright, offset
        self.regions, self.turn = [], {}
        for r in parse_sfz(os.path.join(ROOT, sfz)):
            p = re.sub(r'^.*?Samples(-looped)?/', 'Samples/', r['sample'].replace('\\', '/'))
            if only and not re.search(only, p):
                continue
            g = lambda *ks: next((midi(r[k]) for k in ks if k in r), None)
            lo, hi = g('lokey', 'key'), g('hikey', 'key')
            self.regions.append(dict(
                path=os.path.join(ROOT, p), lo=lo if lo is not None else 0, hi=hi if hi is not None else 127,
                root=g('pitch_keycenter', 'key') or 60,  # SFZ default is c4
                 tune=float(r.get('tune', 0)) + 100 * float(r.get('transpose', 0)), vol=float(r.get('volume', 0)),
                fi=(float(r.get('xfin_lovel', 0)), float(r.get('xfin_hivel', 0))),
                fo=(float(r.get('xfout_lovel', 128)), float(r.get('xfout_hivel', 129))),
                lv=float(r.get('lovel', 0)), hv=float(r.get('hivel', 127)),
                seq=int(r.get('seq_position', 1)), n=int(r.get('seq_length', 1))))
        if not self.regions:
            raise ValueError(f'no regions in {sfz}')
        self.lo = min(r['lo'] for r in self.regions); self.hi = max(r['hi'] for r in self.regions)

    def note(self, m, dur, vel):
        v = max(1, min(127, vel))
        k = min(max(int(round(m)), self.lo), self.hi)
        hit = [r for r in self.regions if r['lo'] <= k <= r['hi'] and r['lv'] <= v <= r['hv']]
        if not hit:
            near = min(self.regions, key=lambda r: min(abs(r['lo'] - k), abs(r['hi'] - k)))
            hit = [r for r in self.regions if r['lo'] == near['lo'] and r['hi'] == near['hi']]
        n = max(r['n'] for r in hit)
        if n > 1:
            t = self.turn[k] = self.turn.get(k, 0) + 1
            hit = [r for r in hit if r['n'] == 1 or r['seq'] == t % n + 1] or hit
        L = int((dur + self.release * 3) * SR)
        out = np.zeros((L, 2), np.float32)
        for r in hit:
            g = 1.0
            if v < r['fi'][1]: g *= max(0.0, (v - r['fi'][0]) / max(1e-6, r['fi'][1] - r['fi'][0]))
            if v > r['fo'][0]: g *= max(0.0, 1 - (v - r['fo'][0]) / max(1e-6, r['fo'][1] - r['fo'][0]))
            if g <= 0: continue
            x, sr = load_sample(r['path'])
            ratio = 2 ** ((m - r['root'] + r['tune'] / 100) / 12) * sr / SR
            y = resample(x, ratio, L, self.offset)
            have = int((len(x) - self.offset) / ratio) - 8
            need = int(min(L, (dur + self.release) * SR))
            if have < need and have > SR:  # longer than the recording: loop its middle with an equal-power crossfade
                a, b, xf = int(have * .45), int(have * .92), int(.22 * SR)
                w = np.linspace(0, 1, xf)[:, None]
                body = y[:b].copy(); pos = b
                y = np.zeros((L, 2), np.float32); y[:b] = body
                while pos < need:
                    seg = body[a:b]; s = pos - xf; e = min(L, s + len(seg))
                    y[s:pos] = y[s:pos] * np.sqrt(1 - w)[:max(0, pos - s)] + seg[:xf] * np.sqrt(w)
                    y[pos:e] = seg[xf:e - s]; pos = e
                    if e == L: break
            out += y * g * 10 ** (r['vol'] / 20)
        if self.bright:
            fc = min(20000, self.bright[0] * 2 ** (self.bright[1] * v / 127) * 2 ** ((m - 57) / 24))
            a = math.exp(-2 * math.pi * fc / SR)
            out = lfilter([1 - a], [1, -a], out, axis=0).astype(np.float32)
        env = np.ones(L, np.float32)
        na = max(16, int(self.attack * SR)); env[:na] *= np.sin(np.linspace(0, math.pi / 2, na)) ** 2
        nd = int(dur * SR)
        env[nd:] *= np.exp(-np.arange(L - nd) / (self.release / 2.2 * SR))
        env[-64:] *= np.linspace(1, 0, 64)
        return out * env[:, None] * (v / 100) ** 1.4


class Timpani:
    """Hits and rolls picked and tuned by the measured principal tone (1 : 1.5 : 2 : 2.5 comb), not by file name."""
    release = 2.0

    def __init__(self, kind='f'):
        self.s = []
        d = os.path.join(ROOT, 'Samples/Percussion')
        for f in sorted(os.listdir(d)):
            if re.match({'f': r'timpani-f-', 'p': r'timpani-p-', 'roll': r'timpani-roll-[acdf]', 'cresc': r'timpani-roll-crsc'}[kind], f):
                x, sr = load_sample(os.path.join(d, f)); seg = x[int(.05 * sr):int(1.5 * sr)].mean(1)
                X = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), 2 ** 18)); fr = sr / 2 ** 18
                ms = np.arange(34, 53, .05)
                sc = [sum(X[int(440 * 2 ** ((m - 69) / 12) * h / fr)] * g for h, g in ((1, 1), (1.5, 1), (2, .7), (2.5, .4))) for m in ms]
                self.s.append((float(ms[int(np.argmax(sc))]), x, sr))

    def note(self, m, dur, vel):
        p, x, sr = min(self.s, key=lambda q: abs(q[0] - m) + rng.random() * .4)
        n = int((dur + self.release) * SR); y = resample(x, 2 ** ((m - p) / 12) * sr / SR, n, 0)
        nd = int(dur * SR); e = np.ones(n); e[nd:] = np.exp(-np.arange(n - nd) / (.5 * SR))
        return y * e[:, None].astype(np.float32) * (vel / 100) ** 1.4


class OneShot:
    def __init__(self, *files, tune=0.0):
        self.f = [load_sample(os.path.join(ROOT, 'Samples/Percussion', f)) for f in files]; self.tune = tune; self.i = 0

    def note(self, m=0, dur=0, vel=100, maxlen=9.0):
        x, sr = self.f[self.i % len(self.f)]; self.i += 1
        r = 2 ** (self.tune / 12) * sr / SR
        return resample(x, r, int(min(len(x) / r, maxlen * SR)), 0) * (vel / 100) ** 1.4


def stereo(x, pan=0.0):
    a = (pan + 1) * math.pi / 4
    return np.stack([x * math.cos(a), x * math.sin(a)], 1).astype(np.float32) * 1.2


def saw(f, n, phase=0.0):
    """Band-limited-enough sawtooth (PolyBLEP)."""
    dt = f / SR
    p = (phase + np.arange(n) * dt) % 1.0 if np.isscalar(dt) else (phase + np.cumsum(dt)) % 1.0
    y = 2 * p - 1
    m = p < dt; q = p / dt; y = np.where(m, y - (2 * q - q * q - 1), y)
    m = p > 1 - dt; q = (p - 1) / dt; y = np.where(m, y - (q * q + 2 * q + 1), y)
    return y


def adsr(n, dur, a, d, s, r):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    return e * np.exp(-np.maximum(0, t - dur) / max(r, 1e-4))


def sweep_lp(x, fc, q=0.8):
    """State-variable low-pass with a cutoff array."""
    return _svf(x.astype(np.float64), np.broadcast_to(np.asarray(fc, np.float64), x.shape[:1]).copy(), q)


@njit(cache=True)
def _svf(x, fc, q):
    lo = 0.0; bd = 0.0; y = np.zeros_like(x)
    for i in range(len(x)):
        g = math.tan(math.pi * min(fc[i], 19000.0) / 48000.0); k = 1 / q
        a1 = 1 / (1 + g * (g + k))
        v1 = a1 * (bd + g * (x[i] - lo)); v2 = lo + g * v1
        bd = 2 * v1 - bd; lo = 2 * v2 - lo; y[i] = v2
    return y


class Accordion:
    """Three reeds per note, the outer two detuned, with a little bellows movement."""
    release = 0.08

    def note(self, m, dur, vel):
        n = int((dur + .35) * SR); f = 440 * 2 ** ((m - 69) / 12); t = np.arange(n) / SR
        y = np.zeros((n, 2))
        for det, pan, g in ((-13, -.5, .8), (0, 0, 1), (12, .5, .8)):
            ff = f * 2 ** (det / 1200)
            ph = 2 * math.pi * ff * t + rng.random() * 6.28
            w = sum(a * np.sin(k * ph + k * .7) for k, a in ((1, .9), (2, .75), (3, .8), (4, .45), (5, .5), (6, .22), (7, .26), (9, .12), (11, .07)) if k * ff < 15000)
            y += stereo(w * g, pan)
        e = adsr(n, dur, .018, .25, .82, .035) * (1 + .05 * np.sin(2 * math.pi * 5.3 * t))
        return (y * e[:, None] * .16 * (vel / 100) ** 1.3).astype(np.float32)


class SuperSaw:
    def __init__(self, voices=7, spread=16, cut=(900, 5200), env=.35, a=.006, d=.4, s=.6, r=.14, sub=0.0, q=.75):
        self.__dict__.update(voices=voices, spread=spread, cut=cut, env=env, a=a, d=d, s=s, release=r, sub=sub, q=q)

    def note(self, m, dur, vel):
        n = int((dur + self.release * 6) * SR); f = 440 * 2 ** ((m - 69) / 12); t = np.arange(n) / SR
        L = np.zeros(n); R = np.zeros(n)
        for i in range(self.voices):
            u = 0 if self.voices == 1 else i / (self.voices - 1) * 2 - 1
            w = saw(f * 2 ** (u * self.spread / 1200), n, rng.random())
            a = (u * .8 + 1) * math.pi / 4; L += w * math.cos(a); R += w * math.sin(a)
        if self.sub:
            s = np.sin(2 * math.pi * f / 2 * t) * self.sub * self.voices ** .5; L += s; R += s
        fc = self.cut[0] + (self.cut[1] - self.cut[0]) * np.exp(-t / self.env) * (vel / 100)
        e = adsr(n, dur, self.a, self.d, self.s, self.release) * .2 / self.voices ** .5 * (vel / 100) ** 1.3
        return np.stack([sweep_lp(L, fc, self.q) * e, sweep_lp(R, fc, self.q) * e], 1).astype(np.float32)


def kick(vel=100, long=False):
    n = int(.42 * SR); t = np.arange(n) / SR
    f = 47 + 150 * np.exp(-t / .028) + 30 * np.exp(-t / .1)
    y = np.sin(2 * math.pi * np.cumsum(f) / SR) * np.exp(-t / (.20 if long else .14))
    y += .5 * rng.normal(size=n) * np.exp(-t / .0025)
    return stereo(np.tanh(y * 1.8) * .8 * vel / 100) / 1.0


def clap(vel=100):
    n = int(.35 * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for d in (0, .011, .021, .032):
        k = int(d * SR); y[k:] += np.exp(-(t[:n - k]) / (.006 if d < .03 else .085))
    y *= rng.normal(size=n)
    sos = butter(2, [850, 5200], 'band', fs=SR, output='sos')
    return stereo(sosfilt(sos, y) * .9 * vel / 100)


def hat(vel=100, op=False):
    n = int((.32 if op else .07) * SR); t = np.arange(n) / SR
    y = sosfilt(butter(3, 7500, 'high', fs=SR, output='sos'), rng.normal(size=n)) * np.exp(-t / (.09 if op else .018))
    return stereo(y * .5 * vel / 100, .15)


def stomp(vel=100):
    n = int(.3 * SR); t = np.arange(n) / SR
    y = np.sin(2 * math.pi * np.cumsum(58 + 55 * np.exp(-t / .02)) / SR) * np.exp(-t / .07)
    w = sosfilt(butter(2, [180, 1400], 'band', fs=SR, output='sos'), rng.normal(size=n)) * np.exp(-t / .03)
    return stereo((y + w * .9) * .8 * vel / 100)


def riser(dur, f0=300, f1=9000):
    n = int(dur * SR); u = np.arange(n) / n
    y = np.stack([_svf(rng.normal(size=n), f0 * (f1 / f0) ** u, 2.5) for _ in range(2)], 1)
    return (y * (u ** 2.2)[:, None] * .5).astype(np.float32)


def boom(vel=100):
    n = int(3.2 * SR); t = np.arange(n) / SR
    y = np.sin(2 * math.pi * np.cumsum(34 + 46 * np.exp(-t / .12)) / SR) * np.exp(-t / .9)
    w = sosfilt(butter(2, 420, 'low', fs=SR, output='sos'), rng.normal(size=n)) * np.exp(-t / .35)
    return stereo(np.tanh(y * 1.5 + w) * .8 * vel / 100)


def hall(seconds=2.7, pre=.022, dark=1.0):
    """Synthetic stereo impulse response: early slaps off the facades, then band-wise decaying noise."""
    n = int(seconds * 1.35 * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2))
    for lo, hi, T in ((30, 220, seconds * 1.05), (220, 1800, seconds), (1800, 6000, seconds * .62 / dark), (6000, 14000, seconds * .33 / dark)):
        sos = butter(2, [lo, hi], 'band', fs=SR, output='sos')
        for c in range(2):
            ir[:, c] += sosfilt(sos, rng.normal(size=n)) * 10 ** (-3 * t / T)
    ir *= (1 - np.exp(-t / .03))[:, None]
    k = int(pre * SR); ir = np.concatenate([np.zeros((k, 2)), ir])[:n]
    for d, g, p in ((.031, .8, -.6), (.047, .6, .7), (.071, .5, -.3), (.093, .42, .5), (.128, .3, -.7)):
        i = int(d * SR); a = (p + 1) * math.pi / 4
        ir[i, 0] += g * 9 * math.cos(a); ir[i, 1] += g * 9 * math.sin(a)
    return ir / math.sqrt((ir ** 2).sum() / 2)


EARLY = .06  # a hand may be this early and still belong to the bar


class Mix:
    """Parts are balanced by measured loudness: each part names the LUFS it should sit at while it plays."""

    def __init__(self, seconds, pieces=()):
        """pieces: [(start, end, end of the pitched notes, release)] in seconds. With them the mix is a medley of these stretches, each part as loud as in the whole show."""
        self.n = int(seconds * SR); self.parts = {}; self.stems = {}; self.pieces = []; at = 0.0
        for a, z, hush, rel in pieces: self.pieces.append((a, z, hush, rel, at)); at += z - a
        self.short = at; self.meter = pyloudnorm.Meter(SR, block_size=.4)

    def part(self, name, lufs, window, send=.25, pan=0.0, stem=None, duck=0.0, hp=None, lp=None):
        i0, i1 = max(0, int(window[0] * SR)), min(self.n, int(window[1] * SR))
        self.parts[name] = dict(buf=np.zeros((i1 - i0, 2), np.float32), i0=i0, lufs=lufs, send=send, pan=pan, stem=stem or name, duck=duck, hp=hp, lp=lp)
        on = [(at + max(a, window[0]) - a, at + min(z, window[1]) - a) for a, z, _, _, at in self.pieces if a < window[1] and z > window[0]]
        if on:
            c0, c1 = int(max(0, on[0][0] - 4) * SR), int(min(self.short, on[-1][1] + 8) * SR); self.parts[name].update(c0=c0, cut=np.zeros((c1 - c0, 2), np.float32))
        return name

    @staticmethod
    def _lay(b, i, y):
        if i < 0: y = y[-i:]; i = 0
        k = min(len(y), len(b) - i)
        if k > 0: b[i:i + k] += y[:k]

    def add(self, name, t, y, dur=0.0):
        """dur: length of a pitched note. In a medley such a note stops with its stretch; drums, cymbals and the hall ring on."""
        p = self.parts[name]; self._lay(p['buf'], int(round(t * SR)) - p['i0'], y)
        if 'cut' not in p: return
        for a, z, hush, rel, at in self.pieces:
            end = hush if dur else z
            if a - EARLY <= t < end - EARLY: s, w = t, y
            elif dur and t < a - EARLY and t + dur > a + .12:  # held over the join: it comes in with the bar
                s, w = a, y[int((a - t) * SR):].copy(); q = min(len(w), int(.03 * SR)); w[:q] *= np.linspace(0, 1, q)[:, None]
            else: continue
            i = int((end - s) * SR)
            if dur and len(w) > i:
                w = w[:i + int(rel * SR)].copy(); w[i:] *= np.cos(np.linspace(0, math.pi / 2, len(w) - i))[:, None] ** 2
            self._lay(p['cut'], int(round((s - a + at) * SR)) - p['c0'], w)

    def put(self, name, t, y):
        """Only in the medley, at medley time t."""
        self._lay(self.parts[name]['cut'], int(round(t * SR)) - self.parts[name]['c0'], y)

    def source(self, t):
        """Show time at medley time t."""
        return np.interp(t, [x for a, z, _, _, at in self.pieces for x in (at, at + z - a - 1e-6)], [x for a, z, *_ in self.pieces for x in (a, z - 1e-6)])

    def finish(self, ducks):
        """ducks: kick times that pump the ducked parts. Returns the stereo mix and a level report."""
        if self.pieces: ducks = [t - a + at for t in ducks for a, z, _, _, at in self.pieces if a - EARLY <= t < z - EARLY]
        n = int(round(self.short * SR)) if self.pieces else self.n
        env = np.ones(n, np.float32); g = np.arange(int(.34 * SR)) / SR
        shape = 1 - np.exp(-(g / .11) ** 2 * 1.2)
        for t in ducks:
            i = int(t * SR); k = min(len(shape), n - i)
            if k > 0: env[i:i + k] = np.minimum(env[i:i + k], shape[:k])
        dry = np.zeros((n, 2), np.float64); wet = np.zeros((n, 2), np.float64); report = []

        def tone(b, p):
            for f, kind in ((p['hp'], 'high'), (p['lp'], 'low')):
                if f: b = sosfilt(butter(2, f, kind, fs=SR, output='sos'), b, axis=0)
            return b
        for name, p in self.parts.items():
            b = p.pop('buf').astype(np.float64)
            if not np.any(b): continue
            b = tone(b, p); L = self.meter.integrated_loudness(b)
            gain = 10 ** ((p['lufs'] - L) / 20)
            if self.pieces:
                if 'cut' not in p: continue
                b = tone(p.pop('cut').astype(np.float64), p); p['i0'] = p['c0']
            b *= gain
            if p['pan']:
                a = (p['pan'] + 1) * math.pi / 4; mid = b.mean(1, keepdims=True)
                b = (b * .55 + mid * .45) * np.array([[math.cos(a), math.sin(a)]]) * math.sqrt(2)
            w = slice(p['i0'], p['i0'] + len(b))
            if p['duck']: b *= (1 - p['duck'] * (1 - env[w]))[:, None]
            dry[w] += b; wet[w] += b * p['send']
            s = self.stems.setdefault(p['stem'], np.zeros(n, np.float64)); s[w] += np.abs(b).mean(1)
            report.append((name, round(L, 1), p['lufs'], round(float(np.abs(b).max()), 2)))
        ir = hall()
        w = np.stack([fftconvolve(wet[:, c], ir[:, c])[:n] for c in range(2)], 1)
        w = sosfilt(butter(2, 160, 'high', fs=SR, output='sos'), w, axis=0)
        return dry + w * .55, report


def glue(x, thresh=-16, ratio=2.2, attack=.015, release=.18):
    """Gentle bus compression."""
    lvl = np.sqrt(lfilter([1 - math.exp(-1 / (.02 * SR))], [1, -math.exp(-1 / (.02 * SR))], (x ** 2).mean(1)) + 1e-12)
    over = np.maximum(0, 20 * np.log10(lvl) - thresh) * (1 - 1 / ratio)
    g = _follow(over, math.exp(-1 / (attack * SR)), math.exp(-1 / (release * SR)))
    return x * 10 ** (-g / 20)[:, None]


@njit(cache=True)
def _follow(x, a, r):
    y = np.zeros_like(x); s = 0.0
    for i in range(len(x)):
        c = a if x[i] > s else r
        s = c * s + (1 - c) * x[i]; y[i] = s
    return y


def limit(x, ceiling=-1.2, look=.004, release=.09):
    c = 10 ** (ceiling / 20); n = int(look * SR)
    pk = np.abs(x).max(1); need = np.maximum(1.0, pk / c)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    need = maximum_filter1d(need, 2 * n + 1)
    g = _follow(20 * np.log10(need), 0.0, math.exp(-1 / (release * SR)))
    g = uniform_filter1d(g, n)
    return np.clip(x * 10 ** (-g / 20)[:, None], -c, c)
