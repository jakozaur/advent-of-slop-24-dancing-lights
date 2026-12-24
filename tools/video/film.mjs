// The 90-second film: draws the show frame by frame in headless Chrome, 1920 by 1080 at 60 fps, and joins it with the medley.
//
//     pnpm build && node tools/video/film.mjs <medley.wav> <out dir>
//
// Needs Chrome and ffmpeg. Writes dancing-lights-90s.mp4 and .jpg, which are kept in public/, and dancing-lights-90s-master.mp4
// for uploads. cut.json lists the pieces in beats of their section; tools/music/show.py reads the same file for the sound. The
// first frame alone is the thumbnail, so that players and feeds show the car.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', LINK = 'https://jakozaur.github.io/advent-of-slop-24-dancing-lights/';
const [wav, out] = process.argv.slice(2), here = import.meta.dirname, dist = resolve(here, '../../dist'), cut = JSON.parse(readFileSync(join(here, 'cut.json'), 'utf8'));
if (!wav || !out) throw new Error('usage: node film.mjs <medley.wav> <out dir>');
if (!existsSync(join(dist, 'index.html'))) throw new Error(`${dist} is empty: run pnpm build first`);
mkdirSync(out, { recursive: true }); const raw = join(out, 'film.h264'), sink = openSync(raw, 'w');

// --- the page, and a place to send the pictures
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (q, r) => {
  if (q.method === 'POST') { for await (const part of q) writeSync(sink, part); r.end(); return; }
  const file = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!file.startsWith(dist) || !existsSync(file)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(r);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

// --- Chrome over its own protocol
const profile = mkdtempSync(join(tmpdir(), 'film-')), chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const address = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) ok(m[0]); }); chrome.on('exit', (c) => no(new Error(`Chrome left with code ${c}: ${s.slice(-400)}`))); });
const ws = new WebSocket(address), waiting = new Map(); let id = 0; await new Promise((ok) => ws.addEventListener('open', ok, { once: true }));
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); });
const send = (method, params, sessionId) => new Promise((ok, no) => { waiting.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const run = async (f, ...args) => { const r = await send('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };

/** In the page. Drawn at 2880 by 1620 and scaled down, which keeps the small lamps from shimmering. */
async function film(cut, link) {
  const W = 1920, H = 1080, FPS = 60, clock = window.engine.clock, at = (s) => { const [id, b] = s.split(' '); return clock.time(id, Number(b)); };
  const scene = document.querySelector('canvas'), page = new OffscreenCanvas(W, H), g = page.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; await Promise.all(['500 96px "Brygada 1918"', '400 34px Lato'].map((f) => document.fonts.load(f, 'Dancing lights')));
  let T0 = 0; const pieces = cut.pieces.map((p) => { const a = at(p.from), z = p.to ? at(p.to) : a + cut.length - T0, q = { a, T0 }; T0 += z - a; return q; }), last = pieces.at(-1), title = last.T0 + at(cut.title) - last.a, ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const parts = []; let failed = null, posted = Promise.resolve(); const post = () => { const body = new Blob(parts.splice(0)); posted = posted.then(() => fetch('/', { method: 'POST', body })); return posted; };
  const enc = new VideoEncoder({ output: (c) => { const u = new Uint8Array(c.byteLength); c.copyTo(u); parts.push(u); }, error: (e) => { failed = e; } });
  enc.configure({ codec: 'avc1.640033', width: W, height: H, bitrate: 120e6, framerate: FPS, avc: { format: 'annexb' } });
  for (let i = 0; i < cut.length * FPS; i++) {
    const T = i / FPS; let k = pieces.length - 1; while (T < pieces[k].T0 - 1e-6) k--;
    window.draw(i ? pieces[k].a + T - pieces[k].T0 : at(cut.thumbnail)); g.drawImage(scene, 0, 0, W, H);
    const on = ease((T - title) / 0.8), dark = ease((T - cut.length + 1) / 0.9);
    if (on) {
      g.globalAlpha = on; const s = g.createLinearGradient(0, H * 0.62, 0, H); s.addColorStop(0, 'rgb(8 10 20 / 0)'); s.addColorStop(0.55, 'rgb(8 10 20 / .72)'); s.addColorStop(1, 'rgb(8 10 20 / .9)'); g.fillStyle = s; g.fillRect(0, H * 0.62, W, H);
      g.textAlign = 'center'; g.fillStyle = '#fff3dc'; g.font = '500 96px "Brygada 1918"'; g.fillText('Dancing lights', W / 2, 936); g.fillStyle = '#ffc56b'; g.font = '400 34px Lato'; g.fillText(link.replace(/^https:\/\/|\/$/g, ''), W / 2, 1000); g.globalAlpha = 1;
    }
    if (dark) { g.fillStyle = `rgb(0 0 0 / ${dark})`; g.fillRect(0, 0, W, H); }
    const f = new VideoFrame(page, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: i < 2 || i % FPS === 0 }); f.close(); if (failed) throw failed;
    while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 1)); if (i % 120 === 119) await post();
  }
  await enc.flush(); await post(); return pieces.length;
}
try {
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1.5, mobile: false }, sessionId); await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/?still&clean&tier=0` }, sessionId);
  for (let n = 0; (await run(() => document.title)) !== 'ready'; n++) { if (n > 240) throw new Error('the page did not get ready within a minute'); await new Promise((r) => setTimeout(r, 250)); }
  const t = Date.now(); await run(film, cut, LINK); console.log(`drawn in ${((Date.now() - t) / 1000).toFixed(0)} s`);
} finally { ws.close(); chrome.removeAllListeners('exit'); chrome.kill(); server.close(); }
await new Promise((r) => setTimeout(r, 500)); rmSync(profile, { recursive: true, force: true, maxRetries: 5 });

// --- files: the thumbnail, a master, and a copy small enough for git
const name = join(out, 'dancing-lights-90s'), ffmpeg = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' }), film60 = ['-r', '60', '-i', raw], both = [...film60, '-i', wav, '-map', '0:v', '-map', '1:a'], x264 = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'];
const small = [...x264, '-preset', 'slower', '-b:v', '4100k', '-maxrate', '9M', '-bufsize', '18M', '-aq-mode', '3', '-passlogfile', join(out, 'pass')];
ffmpeg(...film60, '-frames:v', '1', '-update', '1', '-q:v', '2', `${name}.jpg`);
ffmpeg(...both, ...x264, '-preset', 'slow', '-crf', '17', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', `${name}-master.mp4`);
ffmpeg(...film60, ...small, '-pass', '1', '-f', 'null', '/dev/null'); ffmpeg(...both, ...small, '-pass', '2', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', `${name}.mp4`);
for (const f of ['film.h264', 'pass-0.log', 'pass-0.log.mbtree']) rmSync(join(out, f), { force: true });
for (const f of ['.jpg', '.mp4', '-master.mp4']) console.log(`${name}${f}: ${(statSync(name + f).size / 1e6).toFixed(1)} MB`);
