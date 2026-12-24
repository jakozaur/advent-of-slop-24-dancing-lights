"""Dancing Lights: four Polish carols set as four national dances. Renders the soundtrack and the cue sheet.

    SSO=".../Sonatina Symphonic Orchestra" python show.py <out dir>                           score.json for the whole evening, and its sound
    SSO=".../Sonatina Symphonic Orchestra" python show.py <out dir> ../../src/show/cut.json   medley.mp3, the ninety seconds that the page plays

Melodies are traditional (public domain), checked against the notation on Polish Wikipedia:
Lulajze, Jezuniu / Przybiezeli do Betlejem / Dzisiaj w Betlejem / Bog sie rodzi. The arrangement is new.
"""
import base64, itertools, json, re, subprocess, sys
from engine import *

OUT = sys.argv[1]; CUT = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else None
S = 'Strings - Notation/'; B = 'Brass - Notation/'; W = 'Woodwinds - Notation/'; P = 'Percussion/'


# ---------------------------------------------------------------- time, notes, chords
class Tempo:
    def __init__(self, t0, points):
        """points: (beat, bpm), linear in between."""
        self.t0 = t0; self.end = points[-1][0]
        self.b = np.linspace(-4, self.end + 8, int((self.end + 12) * 96))
        bpm = np.interp(self.b, *zip(*points)); d = np.diff(self.b) * 60 / bpm[:-1]
        c = np.concatenate([[0], np.cumsum(d)]); self.c = c - np.interp(0, self.b, c) + t0

    def __call__(self, beat): return float(np.interp(beat, self.b, self.c))


def line(text, start=0.0, up=0):
    """'a4 1, a4 .5, r 1 | ...' -> [(beat, dur, midi)]"""
    out, b = [], start
    for tok in re.split(r'[,|]', text):
        if not tok.strip(): continue
        n, d = tok.split(); d = float(d)
        if n != 'r': out.append((b, d, midi(n) + up))
        b += d
    return out


def shift(notes, beats=0.0, up=0): return [(b + beats, d, m + up) for b, d, m in notes]


Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'sus': (0, 5, 7), '7sus': (0, 5, 7, 10), '9': (0, 4, 10, 14), 'add9': (0, 4, 7, 14), '5': (0, 7)}


def chords(text, start=0.0, up=0):
    """'F 3 | Bb 3 | C7/E 1.5' -> [(beat, dur, pitch classes, bass pc, root pc)]"""
    out, b = [], start
    for tok in re.split(r'[,|]', text):
        if not tok.strip(): continue
        n, d = tok.split(); d = float(d); body, _, bass = n.partition('/')
        m = re.fullmatch(r'([A-G][#b]?)(.*)', body); r = (midi(m[1].lower() + '4') + up) % 12
        lo = (midi(bass.lower() + '4') + up) % 12 if bass else r
        out.append((b, d, [(r + i) % 12 for i in Q[m[2]]], lo, r)); b += d
    return out


def voices(ch, ranges):
    """Voice-lead chord tones through the given ranges with the least movement. Returns one line per range."""
    prev = [(a + b) / 2 for a, b in ranges]; lines = [[] for _ in ranges]
    for b, d, pcs, lo, root in ch:
        opts = [[m for m in range(a, z + 1) if m % 12 in pcs] for a, z in ranges]; best = None
        for c in itertools.product(*opts):
            if any(c[i] >= c[i + 1] for i in range(len(c) - 1)): continue
            have = {m % 12 for m in c}
            cost = sum(abs(x - y) for x, y in zip(c, prev)) + 7 * (pcs[1] not in have) + 3 * (pcs[0] not in have) + 4 * (len(pcs) > 3 and pcs[3] not in have)
            cost += sum(2 for i in range(len(c) - 1) if c[i + 1] - c[i] < 3) + 1.5 * (len(c) - len(have))
            if best is None or cost < best[0]: best = (cost, c)
        prev = best[1]
        for l, m in zip(lines, best[1]): l.append((b, d, m))
    return lines


def tie(l):
    """Join repeated notes in a pad line."""
    out = []
    for b, d, m in l:
        if out and out[-1][2] == m and abs(out[-1][0] + out[-1][1] - b) < 1e-6 and out[-1][1] < 6: out[-1] = (out[-1][0], out[-1][1] + d, m)
        else: out.append((b, d, m))
    return out


def bass(ch, lo=33, pattern=None):
    """Roots (or the written bass) near `lo`; pattern = [(beat in chord, dur, 0 root / 1 fifth)]."""
    out = []
    for b, d, pcs, lp, root in ch:
        r = lo + (lp - lo) % 12; f = lo + (pcs[2] - lo) % 12
        for q, qd, w in pattern or [(0, d, 0)]:
            if q < d - 1e-6: out.append((b + q, min(qd, d - q), f if w else r))
    return out


# ---------------------------------------------------------------- the carols
LUL_A = line('a4 1,a4 1,a4 1|bb4 1,bb4 1.5,a4 .5|g4 1,g4 1,g4 1|bb4 1,a4 2|f4 1,f4 1,f4 1|g4 1,g4 1.5,f4 .5|e4 1,d4 1,e4 1|g4 1,f4 2')
LUL_B = line('c5 1,c5 1,c5 1|d5 1,d5 1.5,c5 .5|bb4 1,bb4 1,d5 1|d5 1,c5 2|a4 1,a4 1,a4 1|bb4 1,bb4 1.5,a4 .5|g4 1,c5 1.5,bb4 .5|bb4 1,a4 2')
LUL_AC = 'F 3|Bb 3|C7/E 3|C7 1,F 2|Dm 3|Gm 3|C7 3|C7 1,F 2'
LUL_BC = 'F 3|Bb 3|Gm7 3|C9 1,C7 2|F/A 3|Bb 3|C7 3|C7 1,F 2'
PRZ_A = line('eb4 .5,d4 .5,eb4 .5,f4 .5|g4 .5,f4 .5,g4 .5,ab4 .5|bb4 1,c5 1|bb4 2')
PRZ_B = line('eb5 1,bb4 .5,bb4 .5|c5 .5,bb4 .5,ab4 .5,g4 .5|ab4 1,ab4 .5,ab4 .5|bb4 .5,ab4 .5,g4 .5,f4 .5|g4 1,ab4 1|bb4 2|g4 1,f4 1|eb4 2')
PRZ_AC = 'Eb 2|Eb 2|Eb/G 1,Ab 1|Bb 2'
PRZ_BC = 'Eb 2|Ab 1,Eb/G 1|Fm 2|Bb7 2|Eb 1,Ab 1|Bb 2|Eb/Bb 1,Bb7 1|Eb 2'
DZI_A = line('g4 1,g4 .5,d4 .5,g4 .5,a4 .5|b4 1,b4 .5,a4 .5,b4 .5,c5 .5|d5 .5,e5 .5,d5 1,c5 1|b4 1,a4 2')
DZI_B = line('d5 1,d5 .5,c5 .5,b4 .5,a4 .5|g4 1,g4 .5,d4 .5,g4 .5,b4 .5|d5 1,d5 .5,c5 .5,b4 .5,a4 .5|g4 1,g4 .5,d4 .5,g4 .5,b4 .5|'
             'c5 .5,e5 .5,d5 .5,c5 .5,b4 .5,c5 .5|c5 .5,e5 .5,d5 .5,c5 .5,b4 .5,c5 .5|d5 .5,d5 .5,e5 1,d5 1|c5 1,b4 1,a4 1|g4 3')
DZI_AC = 'G 3|G/B 3|G/D 1,D7 2|G 1,D 2'
DZI_BC = 'D7 3|G 3|D7 3|G 3|C 3|Am7 3|G/D 3|D7 3|G 3'
BOG_A = line('eb4 .5,eb5 .5,eb5 1,d5 .5,c5 .5|c5 .5,c5 .5,c5 1,bb4 .5,ab4 .5|g4 .5,bb4 .5,eb5 .5,bb4 .5,ab4 .5,g4 .5|g4 1,f4 2')
BOG_B1 = line('ab4 1.5,f4 .5,g4 .5,ab4 .5|bb4 .5,bb4 .5,g4 1,bb4 1|ab4 1.5,f4 .5,g4 .5,ab4 .5|bb4 .5,bb4 .5,g4 1,bb4 1')
BOG_B2 = line('ab4 1.5,f4 .5,g4 .5,ab4 .5|bb4 .5,bb4 .5,g4 1,bb4 1|ab4 1.5,f4 .5,g4 .5,ab4 .5|bb4 .5,d4 .5,f4 1,eb4 1')
BOG_AC = 'Eb 2,Cm 1|Ab 3|Eb 2,Cm 1|Eb/Bb 1,Bb 2'
BOG_BC1 = 'Bb7 3|Eb 3|Bb7/D 3|Eb 3'
BOG_BC2 = 'Ab 3|Eb/G 3|Fm7 2,Bb7 1|Bb7 2,Eb 1'
BOG_BC2D = 'Ab 3|Eb/G 3|Fm7 2,Bb7 1|Bb7 2,Cm 1'

# ---------------------------------------------------------------- instruments
I = dict(
    v1=Sampler(S + '1st Violins Sustain.sfz', .05, .3), v2=Sampler(S + '2nd Violins Sustain.sfz', .06, .3), va=Sampler(S + 'Violas Sustain.sfz', .07, .32),
    vc=Sampler(S + 'Celli Sustain.sfz', .06, .32), cb=Sampler(S + 'Basses Sustain.sfz', .06, .3), trem=Sampler(S + '1st Violins Tremolo.sfz', .5, .8),
    v1s=Sampler(S + '1st Violins Staccato.sfz', 0, .16), v2s=Sampler(S + '2nd Violins Staccato.sfz', 0, .16), vas=Sampler(S + 'Violas Staccato.sfz', 0, .16),
    vcs=Sampler(S + 'Celli Staccato.sfz', 0, .18), cbs=Sampler(S + 'Basses Staccato.sfz', 0, .18), cbp=Sampler(S + 'Basses Pizzicato.sfz', 0, .5), vcp=Sampler(S + 'Celli Pizzicato.sfz', 0, .4),
    solo=Sampler(S + 'Violin Solo 1 Sustain.sfz', .05, .22), fid=Sampler(S + 'Violin Solo 1 Spiccato.sfz', 0, .14), cello=Sampler(S + 'Cello Solo Sustain.sfz', .06, .3),
    hn=Sampler(B + 'Horns Sustain.sfz', .04, .3), hns=Sampler(B + 'Horns Staccato.sfz', 0, .15), tp=Sampler(B + 'Trumpets Sustain.sfz', .015, .16), tps=Sampler(B + 'Trumpets Staccato.sfz', 0, .12),
    tb=Sampler(B + 'Trombones Sustain.sfz', .03, .22), tbs=Sampler(B + 'Trombones Staccato.sfz', 0, .15), tu=Sampler(B + 'Tuba Sustain.sfz', .03, .2), tus=Sampler(B + 'Tuba Staccato.sfz', 0, .16),
    cl=Sampler(W + 'Clarinet Solo Sustain.sfz', .015, .1), fl=Sampler(W + 'Flutes Sustain.sfz', .03, .15), fls=Sampler(W + 'Flutes Staccato.sfz', 0, .12), pic=Sampler(W + 'Piccolo Solo Sustain.sfz', .015, .1),
    ob=Sampler(W + 'Oboes Sustain.sfz', .03, .15), ch=Sampler('Chorus - Notation/Mixed Chorus.sfz', .14, .5, bright=(2600, 3.2), offset=40000),
    cel=Sampler(P + 'Celeste.sfz', 0, 1.6, bright=None), glk=Sampler(P + 'Glockenspiel.sfz', 0, 1.4, bright=None), bell=Sampler(P + 'Chimes.sfz', 0, 4.0, bright=None),
    cro=Sampler(P + 'Crotales.sfz', 0, 5.0, bright=None), harp=Sampler('Concert Harp.sfz', 0, 1.6, bright=(1800, 4)),
    o8=Sampler('Organ/Great - Open Diapason 8ft.sfz', .03, .3, bright=None), o4=Sampler('Organ/Great - Principal 4ft.sfz', .03, .3, bright=None), o2=Sampler('Organ/Great - Fifteenth 2ft.sfz', .03, .3, bright=None),
    oped=Sampler('Organ/Pedal - Bourdon 16ft.sfz', .04, .35, bright=None),
    acc=Accordion(), timp=Timpani('f'), timr=Timpani('roll'), timc=Timpani('cresc'),
    bd=OneShot('bass_drum-f.wav'), bdp=OneShot('bass_drum-p.wav'), sn=OneShot('snare-lh-mf.wav', 'snare-rh-mf.wav'), snf=OneShot('snare-lh-ff.wav', 'snare-rh-ff.wav'),
    pia=OneShot('piatti.wav'), cyr=OneShot('cymbal_roll-a-f.wav'), tam=OneShot('tambourine-hit-f.wav', 'tambourine-hit-mf.wav'), tamr=OneShot('tambourine-roll.wav'), tri=OneShot('triangle-opn-rr1.flac', 'triangle-opn-rr2.flac'),
    sle=OneShot('sleigh_bells-mf.wav'), slf=OneShot('sleigh_bells-f.wav'), cas=OneShot('castanets-rr1.wav', 'castanets-rr2.wav'), bar=OneShot('bar_chimes-a.wav'), gong=OneShot('tamtam-a.wav'),
    lead=SuperSaw(7, 14, (1500, 6800), .5, .005, .5, .75, .1), stab=SuperSaw(7, 22, (500, 5200), .16, .004, .22, .35, .1), pad=SuperSaw(7, 18, (900, 1700), 2.0, .35, 1.5, .85, .45),
    syn=SuperSaw(3, 7, (160, 1500), .11, .004, .2, .55, .05, sub=.8, q=1.1), arp=SuperSaw(3, 9, (700, 5600), .09, .002, .12, .1, .07))

# ---------------------------------------------------------------- timeline
prolog = Tempo(0, [(0, 96), (15, 96)])
kuj = Tempo(prolog(15), [(0, 90), (24, 94), (48, 97), (69, 97), (72, 80)])
kra = Tempo(kuj(72), [(0, 128), (102, 128)])
obe = Tempo(kra(102), [(0, 208), (90, 210), (156, 236), (168, 240)])
pol = Tempo(obe(165) + 2.7, [(0, 92), (60, 92), (61, 95), (108, 95), (114, 84), (119, 62), (120, 66), (129, 66)])
epi = Tempo(pol(129), [(0, 74), (9, 70), (12, 54)])
END = epi(12) + 7.5

# joins of the medley: beats at the end that lose the old harmony, seconds for held notes to let go
JOINS = dict(plain=(0, .09), swell=(0, .3), claps=(0, .09), lift=(0, .09), turn=(1, .05), rise=(0, .09), melt=(0, 1.8))
pieces = []
if CUT:
    where = lambda s: (dict(prolog=prolog, kujawiak=kuj, krakowiak=kra, oberek=obe, polonez=pol, epilog=epi)[s.split()[0]], float(s.split()[1])); left = CUT['length']
    for p in CUT['pieces']:
        T, b = where(p['from']); a = T(b); hush, rel = JOINS[p.get('join', 'plain')]
        if 'to' in p: T, b = where(p['to']); z = T(b); h = T(b - hush)
        else: z = h = a + left
        pieces.append((a, z, h, rel)); left -= z - a
mix = Mix(END + .5, pieces)
log = {'melody': [], 'kick': [], 'clap': [], 'crash': [], 'bell': [], 'stomp': []}


def play(part, tempo, notes, inst, vel=80, legato=1.0, human=.006, accent=None, shape=None, tag=None, grace=0.0):
    """Render notes; vel may be a function of the beat. accent = {beat in bar: factor}, shape = bar length."""
    for b, d, m in notes:
        v = vel(b) if callable(vel) else vel
        if accent: v *= accent.get(round(b % shape, 2), 1.0)
        v *= 1 + rng.normal() * .035
        t = tempo(b); dur = tempo(b + d) - t
        if grace and rng.random() < grace and d >= .5:
            mix.add(part, t - .055, I[inst].note(m + 2, .05, v * .8), .05)
        mix.add(part, t + rng.normal() * human, I[inst].note(m, max(.05, dur * legato), v), dur)
        if tag: log[tag].append([round(t, 3), round(dur, 3), m])


def hits(part, tempo, beats, inst, vel=90, tag=None):
    for b in beats:
        b, v = b if isinstance(b, tuple) else (b, vel)
        t = tempo(b); y = inst(v) if callable(inst) else I[inst].note(vel=v)
        mix.add(part, t, y)
        if tag: log[tag].append(round(t, 3))


def roll(part, tempo, b0, b1, inst, v0, v1, step=.125):
    n = int((b1 - b0) / step)
    for i in range(n): mix.add(part, tempo(b0 + i * step) + rng.normal() * .003, I[inst].note(vel=v0 + (v1 - v0) * (i / n) ** 1.6))


def ramp(b0, v0, b1, v1): return lambda b: v0 + (v1 - v0) * min(1, max(0, (b - b0) / (b1 - b0)))


# ================================================================ prologue: the first star
w = (0, kuj(3))
mix.part('p.star', -24, w, .9, stem='star'); mix.part('p.air', -37, w, .7, stem='strings'); mix.part('p.bell', -33, w, 1.2, stem='bells'); mix.part('p.harp', -30, w, .6, stem='harp'); mix.part('p.choir', -34, w, .8, stem='choir')
play('p.star', prolog, [(0, 3, 96), (.02, 3, 89), (3, 2, 93), (4.5, 2, 96), (7.5, 2, 101), (9, 3, 96)], 'cel', 62, human=0)
play('p.star', prolog, [(0, 6, 96)], 'cro', 58, human=0)
play('p.air', prolog, [(0, 15, 77), (0, 15, 84), (6, 9, 89)], 'trem', ramp(0, 40, 15, 62))
play('p.bell', prolog, [(3, 3, 53), (7, 3, 53), (11, 3, 53)], 'bell', 70, tag='bell')
play('p.choir', prolog, [(9, 6, 53), (9, 6, 60), (9, 6, 65), (12, 3, 69)], 'ch', ramp(9, 40, 15, 70))
g = [m for m in range(48, 97) if m % 12 in (5, 7, 9, 0, 2)]
play('p.harp', prolog, [(12 + 2.8 * i / len(g), .4, m) for i, m in enumerate(g)], 'harp', ramp(12, 45, 15, 85), human=.002)
mix.add('p.harp', prolog(12), I['bar'].note(vel=40))

# ================================================================ I. kujawiak: Lulajze, Jezuniu (F major)
w = (kuj(0) - .5, kuj(72) + 5)
part = lambda n, l, send=.3, **k: mix.part('k.' + n, l, w, send, **k)
part('box', -20, .55, stem='star'); part('harp', -26, .45, stem='harp'); part('solo', -20.5, .5, stem='lead', pan=-.15); part('v1', -18.5, .45, stem='strings', pan=-.35); part('v2', -22, .45, stem='strings', pan=.1)
part('pad', -27, .5, stem='strings'); part('cello', -23.5, .4, stem='lead', pan=.35); part('low', -25, .3, stem='bass'); part('choir', -25, .75, stem='choir'); part('horn', -26, .5, stem='brass', pan=.3); part('perc', -29, .5, stem='bells'); part('swell', -24, .4, stem='fx')
A, B1, B2 = LUL_A, shift(LUL_B, 24), shift(LUL_B, 48); hA, hB1, hB2 = chords(LUL_AC), chords(LUL_BC, 24), chords(LUL_BC, 48)
play('k.box', kuj, shift(A, 0, 12), 'cel', 72, tag='melody', human=.008); play('k.box', kuj, [(b, d, m + 24) for b, d, m in A if b % 3 == 0], 'cel', 40)
play('k.box', kuj, shift(B1, 0, 12), 'cel', 46)
harp = []
for h in (hA, hB1, hB2):
    for b, d, pcs, lo, r in h:
        rt = 41 + (lo - 41) % 12; tones = [rt] + [m for m in range(rt + 7, rt + 32) if m % 12 in pcs]
        idx = [0, 1, 2, 3, 4, 3] if h is not hB2 else [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]
        st = 3 / len(idx); harp += [(b + i * st, 1.2, tones[min(k, len(tones) - 1)]) for i, k in enumerate(idx) if i * st < d - 1e-6]
play('k.harp', kuj, harp, 'harp', lambda b: 62 if b < 48 else 78, accent={0.0: 1.15}, shape=3)
play('k.solo', kuj, B1, 'solo', 82, 1.04, tag='melody'); play('k.v1', kuj, shift(B2, 0, 12), 'v1', ramp(48, 84, 70, 104), 1.05, tag='melody'); play('k.v2', kuj, B2, 'v2', ramp(48, 80, 70, 100), 1.05)
for l in voices(hA[4:] + hB1 + hB2, [(48, 60), (53, 67), (60, 74)]): play('k.pad', kuj, tie(l), 'va', lambda b: 48 if b < 24 else 60 if b < 48 else 82, 1.03)
cm = line('a3 2,c4 1|d4 2,bb3 1|g3 2,bb3 1|e4 1,d4 1,c4 1|f3 1,a3 1,c4 1|d4 2,f4 1|e4 1.5,d4 .5,c4 1|c4 1,a3 1,f3 1', 24)
play('k.cello', kuj, cm, 'cello', 74, 1.03); play('k.cello', kuj, shift(cm, 24), 'vc', 88, 1.03)
play('k.low', kuj, bass(hA[4:] + hB1, 34, [(0, 1, 0)]), 'cbp', 74); play('k.low', kuj, bass(hB2, 34), 'cb', 82); play('k.low', kuj, bass(hB2, 41), 'vc', 70)
for l in voices(hB1 + hB2, [(43, 53), (50, 60), (57, 67)]): play('k.choir', kuj, tie(l), 'ch', lambda b: 52 if b < 48 else 86)
play('k.choir', kuj, B2, 'ch', 92, 1.1)
for l in voices(hB2, [(48, 60), (55, 67)]): play('k.horn', kuj, tie(l), 'hn', ramp(48, 58, 70, 92))
hits('k.perc', kuj, [(b, 50) for b in range(24, 72, 6)], 'tri'); play('k.perc', kuj, [(b, d, m) for b, d, m in shift(B2, 0, 0) if b % 3 == 0], 'glk', 62)
play('k.swell', kuj, [(66, 6, 41)], 'timc', 90, human=0); mix.add('k.swell', kuj(72) - 3.4, I['cyr'].note(vel=70)); mix.add('k.swell', kuj(66), riser(kuj(72) - kuj(66)) * .35)

# ================================================================ II. krakowiak: Przybiezeli do Betlejem (F, then G major)
w = (kra(0) - .3, kra(102) + 4)
part = lambda n, l, send=.2, **k: mix.part('r.' + n, l, w, send, **k)
part('fid', -19, .2, stem='lead', pan=-.35); part('clar', -20.5, .2, stem='lead', pan=.35); part('acc', -23.5, .12, stem='chords', pan=.15); part('bass', -21, .08, stem='bass'); part('hand', -24, .2, stem='hands'); part('tamb', -29, .18, stem='hands', pan=.4)
part('flute', -23.5, .3, stem='lead', pan=.2); part('horn', -25, .35, stem='brass'); part('kick', -17.5, .02, stem='kick'); part('sub', -21, .02, stem='bass', duck=.85, hp=32); part('stab', -21.5, .22, stem='chords', duck=.75, hp=130)
part('lead', -20.5, .3, stem='lead', duck=.35, hp=200); part('tpt', -20, .3, stem='brass'); part('str', -21.5, .35, stem='strings'); part('choir', -23.5, .5, stem='choir'); part('hat', -30, .05, stem='hands'); part('snare', -24, .15, stem='hands'); part('cym', -25, .35, stem='fx'); part('fx', -25, .3, stem='fx')
i0 = 4; T1, T2 = 2, 4  # transpositions from E flat
def aabb(a, b, start, up, la, lb): return shift(a, start, up) + shift(a, start + la, up) + shift(b, start + 2 * la, up) + shift(b, start + 2 * la + lb, up)
def aabbc(a, b, start, up, la, lb): return chords(a, start, up) + chords(a, start + la, up) + chords(b, start + 2 * la, up) + chords(b, start + 2 * la + lb, up)
m1, m2 = aabb(PRZ_A, PRZ_B, i0, T1, 8, 16), aabb(PRZ_A, PRZ_B, i0 + 48, T2, 8, 16)
h1, h2 = aabbc(PRZ_AC, PRZ_BC, i0, T1, 8, 16), aabbc(PRZ_AC, PRZ_BC, i0 + 48, T2, 8, 16)
ac2 = {0.0: 1.12, 1.0: 1.0, .5: .88, 1.5: .92}
play('r.fid', kra, shift(m1, 0, 12), 'fid', 92, .9, accent=ac2, shape=2, tag='melody', grace=.28); play('r.fid', kra, [n for n in m1 if n[1] >= 1], 'solo', 78, .95)
play('r.clar', kra, m1, 'cl', 88, .92, accent=ac2, shape=2, grace=.2)
third = lambda notes, key: [(b, d, next(x for x in range(m + 3, m + 6) if (x - key) % 12 in (0, 2, 4, 5, 7, 9, 11))) for b, d, m in notes]
play('r.flute', kra, shift(third([n for n in m1 if n[0] >= i0 + 8], 5), 0, 12), 'fl', 74, .85)
intro = [(b, d, pcs, lo, r) for b, d, pcs, lo, r in chords('F 2|C7 2')]
for b, d, pcs, lo, r in intro + h1:
    v = [m for m in range(58, 74) if m % 12 in pcs][:3]
    q = b
    while q < b + d - 1e-6:
        sync = int(q // 2) % 2 == 1 and d >= 2
        for o, dd in ([(.5, .9), (1.5, .4)] if sync else [(.5, .32), (1.5, .32)]):
            if o < d or (o - 1 < d and d < 2): play('r.acc', kra, [(q + (o if d >= 2 else .5), dd, m) for m in v], 'acc', 78, human=.004)
            if d < 2: break
        q += 2
play('r.bass', kra, bass(intro + h1, 34, [(0, .8, 0), (1, .8, 1)]), 'cbp', 96); play('r.bass', kra, bass(intro + h1, 34, [(0, .5, 0), (1, .5, 1)]), 'tus', 62)
hits('r.hand', kra, [(b, 100 if b % 2 == 0 else 74) for b in range(0, i0 + 48)], stomp, tag='stomp')
hits('r.hand', kra, [(b, 82) for b in np.arange(.5, i0 + 48, 1) if b > 2] + [(q + x, 100) for q in (18, 34, 50) for x in (0, .5, 1)], clap, tag='clap')
hits('r.tamb', kra, [(b, 88 if b % 1 else 60) for b in np.arange(0, i0 + 48, .5)], 'tam')
for l in voices(h1[12:], [(53, 62), (60, 69)]): play('r.horn', kra, l, 'hn', 80, .9)
c0 = i0 + 48; c1 = c0 + 48  # the drop
roll('r.snare', kra, c0 - 4, c0, 'sn', 34, 104, .25); mix.add('r.fx', kra(c0 - 8), riser(kra(c0) - kra(c0 - 8))); mix.add('r.fx', kra(c0), boom(100)); hits('r.cym', kra, [(c0, 104), (c0 + 16, 88), (c0 + 32, 92), (c1, 110)], 'pia', tag='crash')
hits('r.kick', kra, [b for b in range(c0, c1) if b != c1 - 1] + [c1], kick, 100, tag='kick'); hits('r.hand', kra, list(range(c0 + 1, c1, 2)) + [c1 - .5], clap, 100, tag='clap')
hits('r.hat', kra, [(b, 100 if b % 1 else 55) for b in np.arange(c0, c1, .5)], lambda v: hat(v, v > 90)); hits('r.tamb', kra, [(b, 64) for b in np.arange(c0, c1, .5)], 'slf')
play('r.sub', kra, [(b + q, dd, m) for b, d, m in bass(h2, 31) for q, dd in ((0, .4), (.5, .9), (1.5, .4)) if q < d], 'syn', 100, .95, human=0)
for b, d, pcs, lo, r in h2:
    v = [m for m in range(55, 80) if m % 12 in pcs]
    for q, dd in ((0, .35), (.5, .8), (1.5, .35)):
        if q < d: play('r.stab', kra, [(b + q, dd, m) for m in v[:6]], 'stab', 100, human=0)
play('r.lead', kra, shift(m2, 0, 12), 'lead', 92, .92, human=0, tag='melody'); play('r.tpt', kra, m2, 'tp', 96, .85, accent=ac2, shape=2); play('r.fid', kra, shift(m2, 0, 12), 'v1s', 100, .9)
for l in voices(h2, [(67, 79), (74, 86)]): play('r.str', kra, tie(l), 'v2', 92, 1.0)
play('r.flute', kra, shift(m2[len(m2) // 2:], 0, 24), 'pic', 78, .85)
for l in voices(h2[12:], [(50, 60), (57, 67), (64, 74)]): play('r.choir', kra, l, 'ch', 96)
end = [(c1, .6, m) for m in (43, 55, 62, 67, 71, 79)]; play('r.tpt', kra, end[2:], 'tps', 110); play('r.stab', kra, end, 'stab', 110, human=0); play('r.bass', kra, end[:2], 'tus', 110)

# ================================================================ III. oberek: Dzisiaj w Betlejem (G, then A major, faster and faster)
w = (obe(0) - .3, obe(165) + 3)
part = lambda n, l, send=.2, **k: mix.part('o.' + n, l, w, send, **k)
part('fid', -18.5, .2, stem='lead', pan=-.3); part('drone', -25, .2, stem='strings', pan=-.3); part('clar', -20.5, .2, stem='lead', pan=.35); part('acc', -22, .12, stem='chords', pan=.15); part('bass', -20.5, .08, stem='bass'); part('hand', -23.5, .2, stem='hands'); part('tamb', -29, .15, stem='hands', pan=.4)
part('flute', -22.5, .3, stem='lead', pan=.2); part('kick', -18, .02, stem='kick'); part('sub', -20.5, .02, stem='bass', duck=.7, hp=32); part('arp', -25, .3, stem='chords', duck=.6, hp=250); part('stab', -22.5, .2, stem='chords', duck=.6, hp=140)
part('lead', -21, .3, stem='lead', duck=.3, hp=200); part('tpt', -20, .3, stem='brass'); part('horn', -23, .35, stem='brass'); part('str', -22.5, .35, stem='strings'); part('choir', -23.5, .5, stem='choir'); part('cym', -25, .3, stem='fx'); part('fx', -23, .35, stem='fx'); part('snare', -25, .15, stem='hands')
m1, m2 = aabb(DZI_A, DZI_B, 12, 0, 12, 27), aabb(DZI_A, DZI_B, 90, 2, 12, 27); h0 = chords('G 3|G 3|D7 3|D7 3'); h1, h2 = aabbc(DZI_AC, DZI_BC, 12, 0, 12, 27), aabbc(DZI_AC, DZI_BC, 90, 2, 12, 27)
h2 = h2[:-1]; m2 = m2[:-1]
ac3 = {0.0: 1.12, 1.0: .92, 2.0: 1.04}
play('o.fid', obe, line('d5 .5,g5 .5,b5 .5,g5 .5,d5 .5,b4 .5|g4 .5,b4 .5,d5 .5,g5 .5,b5 .5,g5 .5|a5 .5,f#5 .5,d5 .5,a4 .5,c5 .5,d5 .5|e5 .5,f#5 .5,g5 .5,a5 .5,b5 .5,c6 .5'), 'fid', 96, .9)
play('o.fid', obe, shift(m1, 0, 12), 'fid', 98, .9, accent=ac3, shape=3, tag='melody', grace=.3); play('o.clar', obe, m1, 'cl', 92, .9, accent=ac3, shape=3, grace=.22)
play('o.drone', obe, [(b, 3, m) for b in range(0, 90, 3) for m in ((55, 62) if b < 36 else (62, 67))], 'v2s', 84); play('o.flute', obe, shift(m1[len(DZI_A):], 0, 12), 'fl', 80, .85)
def oompah(h, v):
    for b, d, pcs, lo, r in h:
        c = [m for m in range(59, 75) if m % 12 in pcs][:3]
        for q in (1, 2):
            if b % 3 <= q < b % 3 + d: play('o.acc', obe, [(b - b % 3 + q, .42, m) for m in c], 'acc', v * (1.1 if (b // 3) % 2 == q - 1 else .9), human=.004)
oompah(h0 + h1, 86); oompah(h2, 90)
play('o.bass', obe, bass(h0 + h1, 31, [(0, .9, 0)]), 'cbp', 104); play('o.bass', obe, bass(h0 + h1, 31, [(0, .6, 0)]), 'tus', 74)
hits('o.hand', obe, [(b, 104) for b in range(0, 90, 3)], stomp, tag='stomp'); hits('o.hand', obe, [(b + q, 78) for b in range(36, 90, 3) for q in (1, 2)] + [(b, 100) for b in (21, 22, 33, 34, 87, 88, 89)], clap, tag='clap')
hits('o.tamb', obe, [(b, 84 if b % 3 else 56) for b in range(0, 90)] + [(b, 90 if b % 3 else 60) for b in range(90, 165)], 'tam'); hits('o.tamb', obe, [(b + q, 70) for b in range(0, 90, 6) for q in (4, 4.5, 5)], 'cas')
roll('o.snare', obe, 84, 90, 'sn', 30, 104, .25); mix.add('o.fx', obe(78), riser(obe(90) - obe(78)) * .8); mix.add('o.fx', obe(90), boom(95)); hits('o.cym', obe, [(90, 104), (114, 92), (141, 98)], 'pia', tag='crash')
hits('o.kick', obe, [b for b in range(90, 165, 3)] + [b + 1.5 for b in range(114, 162, 3)], kick, 100, tag='kick'); hits('o.hand', obe, [(b + q, 96) for b in range(90, 162, 3) for q in (1, 2)], clap, tag='clap')
play('o.sub', obe, [(b + q, .85, m + (12 if q else 0)) for b, d, m in bass(h2, 33) for q in range(int(d))], 'syn', 98, .8, human=0)
for b, d, pcs, lo, r in h2:
    v = [m for m in range(69, 94) if m % 12 in pcs]; n = int(d * 2)
    play('o.arp', obe, [(b + i * .5, .4, v[(i * 2 + int(b)) % len(v)]) for i in range(n)], 'arp', 92, human=0)
    play('o.stab', obe, [(b, .7, m) for m in range(57, 77) if m % 12 in pcs], 'stab', 100, human=0)
play('o.lead', obe, shift(m2, 0, 12), 'lead', 94, .9, human=0, tag='melody'); play('o.fid', obe, shift(m2, 0, 12), 'v1s', 104, .9); play('o.tpt', obe, m2, 'tp', 98, .85, accent=ac3, shape=3); play('o.flute', obe, shift(m2[len(m2) // 3:], 0, 24), 'pic', 80, .85)
for l in voices(h2, [(50, 62), (57, 69)]): play('o.horn', obe, tie(l), 'hn', 90, .95)
for l in voices(h2, [(64, 76), (71, 83)]): play('o.str', obe, tie(l), 'v2', 94)
for l in voices(h2[8:], [(48, 60), (55, 67), (64, 74)]): play('o.choir', obe, tie(l), 'ch', 98)
run = [(162 + i * .25, .25, m) for i, m in enumerate([57, 59, 61, 62, 64, 66, 68, 69, 71, 73, 74, 76])]
play('o.fid', obe, shift(run, 0, 12), 'v1s', 108, human=0); play('o.lead', obe, shift(run, 0, 12), 'lead', 100, human=0); play('o.tpt', obe, run[:12:2], 'tps', 100); mix.add('o.fx', obe(150), riser(obe(165) - obe(150)))
stop = [(165, .22, m) for m in (45, 57, 64, 69, 73, 76, 81)]; play('o.tpt', obe, stop[2:], 'tps', 118, human=0); play('o.stab', obe, stop, 'stab', 116, human=0); play('o.bass', obe, stop[:2], 'tus', 116, human=0)
mix.add('o.fx', obe(165), boom(110)); hits('o.cym', obe, [(165, 112)], 'pia', tag='crash'); hits('o.kick', obe, [165], lambda v: kick(v, True), 110, tag='kick')

# one star in the dark
w = (obe(165), pol(12)); mix.part('x.star', -27, w, 1.0, stem='star'); t0 = Tempo(obe(165) + 1.15, [(0, 60), (4, 60)])
play('x.star', t0, [(0, 2, 98 + bool(CUT)), (.75, 2, 93 + bool(CUT))], 'cel', 60, human=0)  # the medley goes straight to E flat

# ================================================================ IV. polonaise: Bog sie rodzi (D, then E flat major)
w = (pol(0) - 1.5, pol(129) + 7)
part = lambda n, l, send=.35, **k: mix.part('z.' + n, l, w, send, **k)
part('snare', -25, .3, stem='snare'); part('timp', -21.5, .35, stem='timp'); part('rhy', -25, .3, stem='chords'); part('choirS', -18.5, .6, stem='choir'); part('choirL', -22, .6, stem='choir'); part('v1', -20, .4, stem='strings', pan=-.35); part('v2', -23, .4, stem='strings', pan=.15)
part('desc', -22, .35, stem='lead', pan=-.25); part('pad', -26.5, .45, stem='strings'); part('horn', -22, .45, stem='brass', pan=.25); part('tpt', -19, .4, stem='brass', pan=-.1); part('tbn', -22, .35, stem='brass', pan=.3); part('low', -21.5, .25, stem='bass'); part('sub', -24, .02, stem='bass', hp=30)
part('organ', -23, .5, stem='organ'); part('ped', -25, .3, stem='organ'); part('bell', -23, .7, stem='bells'); part('glk', -27, .5, stem='bells'); part('cym', -23.5, .45, stem='fx'); part('fx', -26, .4, stem='fx'); part('syn', -26.5, .35, stem='chords', hp=180); part('ob', -23, .4, stem='lead', pan=.2); part('drum', -21, .25, stem='kick')
D1, D2 = -1, 0
m1 = shift(BOG_A, 12, D1) + shift(BOG_A, 24, D1) + shift(BOG_B1, 36, D1) + shift(BOG_B2, 48, D1); m2 = shift(BOG_A, 60, D2) + shift(BOG_A, 72, D2) + shift(BOG_B1, 84, D2) + shift(BOG_B2[:-1], 96, D2) + [(107, 1, midi('eb4'))]
co = shift(BOG_B2, 108, D2); co = co[:-1] + [(119, 1, midi('eb4'))]
h0 = chords('D 3|A7 3|D 3|A7 3'); h1 = chords(BOG_AC, 12, D1) + chords(BOG_AC, 24, D1) + chords(BOG_BC1, 36, D1) + chords(BOG_BC2, 48, D1); h2 = chords(BOG_AC, 60, D2) + chords(BOG_AC, 72, D2) + chords(BOG_BC1, 84, D2) + chords(BOG_BC2D, 96, D2)
hc = chords('Ab 3|Eb/G 3|Fm7 2,Bb7sus 1|Bb7 2,Eb 1|Ab/Eb 3|Eb 6', 108, D2)
pat = [(0, .5, 1.15), (.5, .25, .8), (.75, .25, .85), (1, .5, 1.0), (1.5, .5, .9), (2, .5, 1.02), (2.5, .5, .92)]; cad = [(0, .25, 1.1), (.25, .25, .8), (.5, .25, .9), (.75, .25, .8), (1, .5, 1.05), (1.5, .5, .95), (2, 1, 1.1)]
def dyn(b): return 62 + 12 * min(1, b / 12) if b < 36 else 66 if b < 48 else 82 if b < 60 else 104 if b < 120 else 96
for bar in range(40):
    b = bar * 3; hh = [h for h in h0 + h1 + h2 + hc if h[0] <= b + 1e-6 < h[0] + h[1] or b < h[0] < b + 3]; p_ = cad if bar % 4 == 3 and bar < 38 else pat
    if bar >= 38: p_ = pat[:4]
    for q, d, a in p_:
        t = pol(b + q); mix.add('z.snare', t + rng.normal() * .002, I['snf' if dyn(b) > 95 else 'sn'].note(vel=dyn(b) * a * .95))
        pcs = [h for h in hh if h[0] <= b + q + 1e-6][-1][2]
        for m in [m for m in range(55, 70) if m % 12 in pcs][:3]: mix.add('z.rhy', t + rng.normal() * .004, I['vas' if m < 62 else 'v2s'].note(m, .18, dyn(b) * a))
        if b >= 60 and b < 114 and q in (0, 1, 2):
            for m in [m for m in range(48, 62) if m % 12 in pcs][:2]: mix.add('z.tbn', t, I['tbs'].note(m, .2, 88 * a))
lowline = bass(h0 + h1, 38); play('z.low', pol, bass(h0 + h1, 38, [(0, 1.4, 0), (1.5, .5, 0), (2, 1, 1)]), 'vcs', dyn); play('z.low', pol, bass(h0 + h1, 26 + 4), 'cb', dyn); play('z.low', pol, bass(h2 + hc, 38), 'vc', 104); play('z.low', pol, bass(h2 + hc, 30), 'cb', 104); play('z.low', pol, bass(h2 + hc, 30), 'tu', 92, .95)
play('z.sub', pol, bass(h2 + hc, 29), 'syn', 70, .98, human=0)
tq = lambda b, d, pcs, lo, r: 38 + (r - 38) % 12
play('z.timp', pol, [(b, .6, 38 + (h[4] - 38) % 12) for h in h0 + h1 + h2 for b in [h[0]]] + [(h[0] + 2, .4, 38 + (h[4] - 38) % 12) for h in h2 if h[1] >= 3], 'timp', dyn, human=.002)
play('z.timp', pol, [(9, 3, 45), (57.5, 2.5, 46)], 'timc', 84, human=0); play('z.timp', pol, [(120, 6, 39)], 'timr', 104, human=0)
hits('z.drum', pol, [(b, 66) for b in range(12, 60, 6)] + [(b, 100) for b in range(60, 120, 3)] + [(120, 110), (123, 110)], 'bd', tag='kick')
play('z.horn', pol, line('d4 1.5,a3 .5,d4 1|e4 1.5,c#4 .5,a3 1|d4 1,f#4 1,a4 1|g4 1,e4 2'), 'hn', 84)
play('z.choirS', pol, m1 + m2, 'ch', lambda b: 86 if b < 36 else 62 if b < 48 else 90 if b < 60 else 112, 1.12, tag='melody'); play('z.choirS', pol, co, 'ch', 114, 1.1, tag='melody')
for l in voices(h1 + h2 + hc, [(45, 55), (52, 62), (57, 67)]): play('z.choirL', pol, tie(l), 'ch', lambda b: 78 if b < 36 else 58 if b < 48 else 84 if b < 60 else 106)
play('z.v1', pol, [n for n in m1 if n[0] < 36 or n[0] >= 48], 'v1', dyn, 1.03); play('z.v1', pol, shift(m2 + co, 0, 12), 'v1', 108, 1.03); play('z.ob', pol, [n for n in shift(m1, 0, 12) if 36 <= n[0] < 60], 'ob', 80, 1.0)
for l in voices(h1 + h2 + hc, [(55, 67), (62, 74)]): play('z.pad', pol, tie(l), 'va', dyn, 1.02)
for l in voices(h1[8:] + h2 + hc, [(48, 60), (55, 67)]): play('z.horn', pol, tie(l), 'hn', lambda b: 60 if b < 48 else 78 if b < 60 else 100)
play('z.tpt', pol, line('d5 .5,d5 .25,d5 .25,d5 .5,f#5 .5,a5 1', 21) + line('e5 .5,e5 .25,e5 .25,a4 .5,c#5 .5,e5 1', 33), 'tps', 84); play('z.tpt', pol, m2 + co, 'tp', 108, .95)
play('z.tpt', pol, line('bb4 .5,bb4 .25,bb4 .25,bb4 .5,d5 .5,f5 1', 69) + line('bb4 .5,bb4 .25,bb4 .25,d5 .5,f5 .5,bb5 1', 81), 'tps', 112)
sc = lambda root: [m for m in range(60, 100) if (m - root) % 12 in (0, 2, 4, 5, 7, 9, 11)]
def descant(h, key, top=91):
    out = []; ladder = sc(key); cur = ladder.index(min(ladder, key=lambda m: abs(m - 82))); up = -1
    for b, d, pcs, lo, r in h:
        for k in range(int(d)):
            goal = [i for i, m in enumerate(ladder) if m % 12 in pcs and 74 <= m <= top]
            near = min(goal, key=lambda i: abs(i - (cur + 3 * up)) + 5 * (i == cur)); path = np.linspace(cur, near, 5)[:4].round().astype(int)
            if abs(near - cur) < 3: path = [cur, cur + 1, cur, cur - 1]
            out += [(b + k + j * .25, .25, ladder[min(max(i, 0), len(ladder) - 1)]) for j, i in enumerate(path)]; cur = near
            up = -up if cur > goal[-2] or cur < goal[1] else up
    return out
play('z.desc', pol, descant(h2[:-1], 3), 'v1s', 88, 1.1, human=.003); play('z.desc', pol, [n for n in shift(m2, 0, 24) if n[0] >= 84 and n[2] < 100], 'pic', 84, .95)
for i in ('o8', 'o4'):
    play('z.organ', pol, shift(m2 + co, 0, 0), i, 90, 1.0, human=0)
    for l in voices(h2 + hc, [(50, 62), (57, 67)]): play('z.organ', pol, tie(l), i, 82, human=0)
play('z.organ', pol, [n for n in m2 + co if n[0] >= 84], 'o2', 70, human=0); play('z.ped', pol, bass(h2 + hc, 36), 'oped', 100, human=0)
for l in voices(h2 + hc, [(60, 72), (65, 79), (70, 84)]): play('z.syn', pol, tie(l), 'pad', 92, human=0)
hits('z.cym', pol, [(60, 112), (72, 98), (84, 104), (96, 100), (108, 112), (120, 116)], 'pia', tag='crash'); mix.add('z.cym', pol(60) - 3.3, I['cyr'].note(vel=88)); mix.add('z.cym', pol(120) - 3.3, I['cyr'].note(vel=96)); mix.add('z.fx', pol(54), riser(pol(60) - pol(54)) * .5); mix.add('z.fx', pol(60), boom(100)); mix.add('z.fx', pol(120), I['gong'].note(vel=80)); mix.add('z.fx', pol(120), boom(110))
play('z.bell', pol, [(b, 3, m) for b, m in ((0, 50), (6, 50), (12, 50), (24, 50))], 'bell', 66, tag='bell'); play('z.bell', pol, [(b, 3, 51 + 12 * (i % 2)) for i, b in enumerate(range(60, 108, 6))], 'bell', 92, tag='bell')
peal = [75, 74, 72, 70, 68, 67, 65, 63]; play('z.bell', pol, [(108 + i * .75, 2, peal[i % 8] - 12) for i in range(16)] + [(120 + i * .5, 2, peal[(i * 3) % 8] - 12) for i in range(12)], 'bell', 84, tag='bell'); play('z.glk', pol, [(b, d, m) for b, d, m in m2 + co if d >= .5 and b % 1 == 0], 'glk', 74)
fin = [(123, 6, m) for m in (51, 58, 63, 67, 70, 75, 79)]; play('z.choirS', pol, [(120, 3, 72), (123, 6, 70), (123, 6, 75), (123, 6, 79)], 'ch', 112); play('z.tpt', pol, [(120, 3, 72), (123, 5, 75), (123, 5, 70), (123, 5, 79)], 'tp', 104); play('z.v1', pol, [(120, 3, 84), (123, 6, 87), (123, 6, 91)], 'v1', 104); hits('z.cym', pol, [(123, 112)], 'pia', tag='crash')

# ================================================================ epilogue: the lights go home
w = (epi(0) - 1, END); part = lambda n, l, send=.5, **k: mix.part('e.' + n, l, w, send, **k)
part('box', -25, .7, stem='star'); part('pad', -33, .7, stem='strings'); part('harp', -31, .6, stem='harp'); part('bell', -37, 1.2, stem='bells')
last = [(b - 12, d, m - 2 + 12) for b, d, m in LUL_B if b >= 12]; hl = chords('F/A 3|Bb 3|C7 3|C7 1,F 2', 0, -2)
play('e.box', epi, last, 'cel', 66, tag='melody'); play('e.box', epi, [(12, 4, 91), (12, 4, 87)], 'cel', 48); play('e.box', epi, [(12, 5, 99)], 'cro', 40)
for l in voices(hl, [(51, 63), (58, 70), (67, 79)]): play('e.pad', epi, tie(l), 'va', 48, 1.1)
play('e.pad', epi, [(9.9, 5, 51), (9.9, 5, 58), (9.9, 5, 67)], 'va', 40)
for b, d, pcs, lo, r in hl:
    rt = 39 + (lo - 39) % 12; tn = [rt] + [m for m in range(rt + 7, rt + 32) if m % 12 in pcs]; play('e.harp', epi, [(b + i * .5, 1.2, tn[min(k, len(tn) - 1)]) for i, k in enumerate([0, 1, 2, 3, 4, 3][:int(d * 2)])], 'harp', 52)
play('e.bell', epi, [(3, 4, 51), (9, 4, 51)], 'bell', 56, tag='bell')

# ================================================================ the medley: a first star, and a bridge at every join
if CUT:
    state = rng.bit_generator.state; q = 60 / 128; mix.put('p.star', 0, I['cel'].note(96, 2.5, 62)); mix.put('p.star', 0, I['cro'].note(96, 5, 58))
    for p, (a, z, _, _, at) in zip(CUT['pieces'], mix.pieces):
        T = at + z - a; join = p.get('join', 'plain')
        if join == 'swell':  # the music box gives way to the whole orchestra, on C
            mix.put('k.swell', T - 1.85, I['cyr'].note(vel=70)); mix.put('k.swell', T - 2.1, I['timc'].note(48, 2.1, 84)); mix.put('k.swell', T - 1.9, riser(1.9) * .35)
            for i, m in enumerate(g): mix.put('k.harp', T - 1.3 + 1.3 * i / len(g), I['harp'].note(m, .4, 50 + 2 * i))
        if join in ('claps', 'lift'):
            for x in (2, 1.5, 1): mix.put('r.hand', T - x * q, clap(100))
        if join == 'lift': mix.put('r.fx', T - 4 * q, riser(8 * q))  # up to the drop, four beats after the join
        if join == 'turn':  # D, E7, A: the krakowiak ends on the way to the oberek
            t = T - q
            for x in (0, .5):
                mix.put('r.sub', t + x * q, I['syn'].note(40, .4 * q, 100)); mix.put('r.bass', t + x * q, I['tus'].note(40, .4 * q, 80))
                for m in (56, 59, 62, 64, 68, 71): mix.put('r.stab', t + x * q, I['stab'].note(m, .35 * q, 100))
            for i, m in enumerate((74, 76, 78, 80)):
                mix.put('r.lead', t + i * q / 4, I['lead'].note(m, .22 * q, 96)); mix.put('r.fid', t + i * q / 4, I['v1s'].note(m, .22 * q, 106)); mix.put('r.tpt', t + i * q / 4, I['tps'].note(m - 12, .2 * q, 104))
            for i in range(16): mix.put('r.snare', T - 2 * q + i * q / 8, I['sn'].note(vel=34 + 70 * (i / 16) ** 1.6))
            mix.put('r.fx', T - 4 * q, riser(4 * q) * .8)
        if join == 'rise':  # out of the silence, on B flat
            for n, y in (('z.cym', I['cyr'].note(vel=88)[int(.75 * SR):]), ('z.timp', I['timc'].note(46, 2.1, 84)[SR:])):  # both recordings, from 1.1 s before their peak
                k = int(.4 * SR); y[:k] *= np.linspace(0, 1, k)[:, None] ** 2; mix.put(n, T - 1.1, y)
            mix.put('z.fx', T - 1.1, riser(1.1) * .5)
    rng.bit_generator.state = state  # and the same hall as in the show

# ================================================================ master, files, cue sheet
out, report = mix.finish(log['kick'])
for r in report: print('  %-9s %6.1f -> %5.1f  peak %.2f' % r)
# air: the orchestral samples are darker than the dance band, so the slow movements get more top
when = np.arange(len(out)) / SR
air = np.interp(mix.source(when) if CUT else when, [0, kuj(0), kuj(70), kra(0), obe(165), pol(0), pol(58), pol(60), pol(126), epi(0)], [.3, .45, .6, .12, .12, .6, .75, .95, .95, .35])
out += sosfilt(butter(1, 4200, 'high', fs=SR, output='sos'), out, axis=0) * air[:, None]
out = glue(out * 10 ** ((-16 - mix.meter.integrated_loudness(out)) / 20))
for _ in range(2): out = limit(out * 10 ** ((-14 - mix.meter.integrated_loudness(out)) / 20))
fade = int((1.6 if CUT else 3) * SR); out[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5
print('LUFS', round(mix.meter.integrated_loudness(out), 1), 'peak dB', round(20 * np.log10(np.abs(out).max()), 2), 'length', round(len(out) / SR, 2))
name = OUT + ('/medley' if CUT else '/show'); sf.write(name + '.wav', out, SR, subtype='PCM_24')
subprocess.run(['lame', '--quiet', '--cbr', '-b', '160', '-q', '0', '-m', 'j', name + '.wav', name + '.mp3'], check=True)  # constant bit rate: seeking stays exact
if CUT: sys.exit()

FPS = 30; n = int(len(out) / SR * FPS); hop = SR // FPS; names = ['star', 'strings', 'lead', 'brass', 'choir', 'bass', 'chords', 'hands', 'bells', 'fx']
env = []
for k in names:
    e = np.array([np.sqrt((mix.stems[k][i * hop:(i + 1) * hop] ** 2).mean() + 1e-12) for i in range(n)]); e = e / np.percentile(e[e > 1e-4], 98); env.append(np.clip(e, 0, 1) ** .7)
beats = lambda T, a, b: [round(T(x), 3) for x in range(a, b + 1)]
sheet = dict(duration=round(len(out) / SR, 3), fps=FPS, stems=names, env=base64.b64encode((np.array(env) * 255).round().astype(np.uint8).tobytes()).decode(),
    sections=[
        dict(id='prolog', bar=3, beats=beats(prolog, 0, 15)), dict(id='kujawiak', bar=3, beats=beats(kuj, 0, 72)), dict(id='krakowiak', bar=2, beats=beats(kra, 0, 102)),
        dict(id='oberek', bar=3, beats=beats(obe, 0, 165)), dict(id='pause', bar=3, beats=[round(obe(165), 3), round(pol(0), 3)]), dict(id='polonez', bar=3, beats=beats(pol, 0, 129)), dict(id='epilog', bar=3, beats=beats(epi, 0, 12))],
    **{k: sorted(v) for k, v in log.items()})
json.dump(sheet, open(OUT + '/score.json', 'w'), separators=(',', ':'))
for s in sheet['sections']: print(s['id'], s['beats'][0], s['beats'][-1])
