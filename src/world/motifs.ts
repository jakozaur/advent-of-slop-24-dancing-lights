import * as THREE from 'three';
import type { Feature } from './castle';

/** Folk ornaments the projectors use, drawn once into a 2 x 2 atlas: Koniakow lace, a Lowicz cut-out star, roosters, a kontusz-sash carnation. */
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
const ring = (g: Ctx, n: number, off: number, f: (i: number) => void): void => { for (let i = 0; i < n; i++) { g.save(); g.rotate(((i + off) / n) * TAU); f(i); g.restore(); } };
const dot = (g: Ctx, x: number, y: number, r: number): void => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const loop = (g: Ctx, x: number, y: number, r: number): void => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
/** Leaf from radius a to b, half-width w, pointing outwards along -y. */
function leaf(g: Ctx, a: number, b: number, w: number, fat = 0.45): void { const m = a + (b - a) * fat; g.beginPath(); g.moveTo(0, -a); g.bezierCurveTo(w * 1.2, -m + (m - a) * 0.4, w * 1.1, -m - (b - m) * 0.3, 0, -b); g.bezierCurveTo(-w * 1.1, -m - (b - m) * 0.3, -w * 1.2, -m + (m - a) * 0.4, 0, -a); g.closePath(); }
const scallop = (g: Ctx, n: number, r: number, k: number): void => { g.beginPath(); for (let i = 0; i <= n * 12; i++) { const a = (i / (n * 12)) * TAU, q = r + k * Math.abs(Math.sin((a * n) / 2)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); };

function lace(g: Ctx): void {
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 3.4;
  loop(g, 0, 0, 10); ring(g, 8, 0, () => { leaf(g, 12, 58, 13); g.stroke(); dot(g, 0, -40, 3.4); }); loop(g, 0, 0, 64); ring(g, 24, 0, () => loop(g, 0, -73, 7)); loop(g, 0, 0, 83);
  ring(g, 8, 0.5, () => { g.lineWidth = 4; leaf(g, 86, 156, 26); g.stroke(); g.lineWidth = 2.4; leaf(g, 96, 138, 14); g.stroke(); g.beginPath(); g.moveTo(0, -88); g.lineTo(0, -150); g.stroke(); });
  ring(g, 8, 0, () => { for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; dot(g, Math.cos(a) * 9, -126 + Math.sin(a) * 9, 4.4); } loop(g, 0, -126, 4); g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -86); g.lineTo(0, -112); g.moveTo(0, -140); g.lineTo(0, -160); g.stroke(); });
  g.lineWidth = 3.4; loop(g, 0, 0, 162); loop(g, 0, 0, 168); ring(g, 32, 0, () => { g.beginPath(); g.arc(0, -168, 15, Math.PI, TAU); g.stroke(); });
  ring(g, 16, 0.5, () => { for (let k = -3; k <= 3; k++) { g.save(); g.translate(0, -182); g.rotate(k * 0.29); g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -42); g.stroke(); loop(g, 0, -47, 4.6); g.restore(); } g.lineWidth = 3; g.beginPath(); g.arc(0, -182, 30, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); });
}
function star(g: Ctx): void {
  g.fillStyle = '#0a0a12'; scallop(g, 16, 214, 24);
  const rows: [number, number, number, number, number, string][] = [[16, 0.5, 140, 232, 21, '#e8142c'], [16, 0.5, 158, 214, 12, '#ffd21f'], [16, 0.5, 170, 198, 6, '#0b7d3b'], [16, 0, 132, 206, 12, '#17a14d'], [8, 0, 84, 176, 34, '#1b4fd1'], [8, 0, 96, 160, 23, '#ffffff'], [8, 0, 104, 148, 14, '#e8142c'], [8, 0.5, 66, 150, 24, '#ff5fa2'], [8, 0.5, 78, 134, 14, '#ffd21f']];
  for (const [n, o, a, b, w, c] of rows) { g.fillStyle = c; ring(g, n, o, () => { leaf(g, a, b, w, 0.58); g.fill(); }); }
  g.fillStyle = '#fff'; ring(g, 32, 0.5, () => dot(g, 0, -226, 4)); ring(g, 16, 0, () => dot(g, 0, -216, 6)); g.fillStyle = '#17a14d'; scallop(g, 12, 58, 12); g.fillStyle = '#ffd21f'; scallop(g, 12, 44, 10); g.fillStyle = '#e8142c'; scallop(g, 8, 26, 10); g.fillStyle = '#fff'; dot(g, 0, 0, 12); ring(g, 12, 0.5, () => dot(g, 0, -57, 3.4));
}
function rooster(g: Ctx): void {
  const tail = ['#17a14d', '#ffd21f', '#e8142c', '#1b4fd1', '#ff5fa2', '#ffd21f', '#17a14d'];
  tail.forEach((c, i) => { const a = -2.95 + i * 0.27, r = 92 - Math.abs(i - 2.4) * 6; g.strokeStyle = c; g.lineCap = 'round'; g.lineWidth = 13; g.beginPath(); g.moveTo(66, 116); g.quadraticCurveTo(66 + Math.cos(a) * r * 0.75, 116 + Math.sin(a) * r * 1.05, 62 + Math.cos(a - 0.45) * r * 1.02, 128 + Math.sin(a - 0.45) * r); g.stroke(); g.fillStyle = '#fff'; dot(g, 62 + Math.cos(a - 0.45) * r * 1.02, 128 + Math.sin(a - 0.45) * r, 3.6); });
  g.strokeStyle = '#ffb21f'; g.lineWidth = 6; for (const x of [106, 128]) { g.beginPath(); g.moveTo(x, 168); g.lineTo(x + 2, 206); g.moveTo(x - 12, 212); g.lineTo(x + 2, 206); g.lineTo(x + 18, 212); g.stroke(); }
  g.fillStyle = '#e8142c'; for (const [x, y, r] of [[150, 44, 9], [163, 37, 10], [177, 42, 9]] as const) dot(g, x, y, r); g.beginPath(); g.ellipse(187, 88, 7, 13, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffb21f'; g.beginPath(); g.moveTo(184, 56); g.lineTo(208, 67); g.lineTo(184, 74); g.closePath(); g.fill();
  const body = (k: number, c: string) => { g.save(); g.translate(116, 118); g.scale(k, k); g.translate(-116, -118); g.fillStyle = c; g.beginPath(); g.moveTo(188, 64); g.bezierCurveTo(184, 38, 150, 38, 146, 62); g.bezierCurveTo(143, 88, 126, 98, 102, 101); g.bezierCurveTo(82, 104, 64, 102, 48, 88); g.bezierCurveTo(50, 124, 68, 170, 112, 176); g.bezierCurveTo(152, 180, 184, 152, 186, 112); g.bezierCurveTo(188, 92, 190, 80, 188, 64); g.closePath(); g.fill(); g.restore(); };
  body(1, '#e8142c'); body(0.86, '#0a0a12'); body(0.78, '#1b4fd1');
  const wing = (k: number, c: string) => { g.save(); g.translate(112, 136); g.scale(k, k); g.fillStyle = c; g.beginPath(); g.moveTo(44, -18); g.bezierCurveTo(48, 22, 6, 34, -46, 4); g.bezierCurveTo(-30, -2, -20, -14, -6, -20); g.bezierCurveTo(12, -28, 34, -28, 44, -18); g.closePath(); g.fill(); g.restore(); }; wing(1, '#ffd21f'); wing(0.78, '#17a14d'); wing(0.54, '#fff');
  g.fillStyle = '#ffd21f'; for (const [x, y] of [[156, 96], [160, 112], [156, 128], [147, 143]] as const) dot(g, x, y, 5); g.fillStyle = '#fff'; dot(g, 169, 60, 6); g.fillStyle = '#0a0a12'; dot(g, 170, 60, 2.8);
}
function roosters(g: Ctx): void {
  // flowering tree with a rooster on either side
  g.save(); g.translate(256, 0); g.strokeStyle = '#17a14d'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 470); g.lineTo(0, 120); g.stroke();
  for (const [y, w] of [[400, 60], [330, 74], [250, 62], [180, 44]] as const) for (const s of [-1, 1]) { g.lineWidth = 6; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * w * 0.4, y - 40, s * w, y - 34); g.stroke(); g.save(); g.translate(s * w, y - 34); g.fillStyle = '#e8142c'; scallop(g, 6, 11, 5); g.fillStyle = '#ffd21f'; dot(g, 0, 0, 6); g.restore(); g.save(); g.translate(s * w * 0.45, y - 24); g.rotate(s * 0.7); g.fillStyle = '#17a14d'; leaf(g, 0, 30, 9); g.fill(); g.restore(); }
  g.translate(0, 92); g.fillStyle = '#1b4fd1'; scallop(g, 8, 34, 14); g.fillStyle = '#ff5fa2'; scallop(g, 8, 24, 10); g.fillStyle = '#ffd21f'; dot(g, 0, 0, 14); g.fillStyle = '#fff'; ring(g, 8, 0.5, () => dot(g, 0, -40, 4)); g.restore();
  for (const s of [1, -1]) { g.save(); g.translate(256, 206); g.scale(s, 1); g.translate(-262, 0); g.scale(1.06, 1.06); rooster(g); g.restore(); }
  g.fillStyle = '#e8142c'; for (let i = 0; i < 15; i++) { g.save(); g.translate(32 + i * 32, 476); g.rotate(Math.PI); g.fillStyle = i % 2 ? '#e8142c' : '#ffd21f'; leaf(g, -14, 18, 12); g.fill(); g.restore(); }
}
function carnation(g: Ctx): void {
  // gold in red, inner drawing in green: the shader colours them
  const flower = (x: number, y: number, k: number, a: number) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.fillStyle = '#f00'; for (let i = -3; i <= 3; i++) { g.save(); g.rotate(i * 0.36); leaf(g, 6, 92 - Math.abs(i) * 7, 21, 0.72); g.fill(); g.restore(); } g.fillStyle = '#0f0'; for (let i = -2; i <= 2; i++) { g.save(); g.rotate(i * 0.36); leaf(g, 20, 70 - Math.abs(i) * 5, 8, 0.7); g.fill(); g.restore(); } g.fillStyle = '#f00'; g.beginPath(); g.ellipse(0, 8, 20, 26, 0, 0, TAU); g.fill(); g.fillStyle = '#0f0'; g.beginPath(); g.ellipse(0, 8, 10, 15, 0, 0, TAU); g.fill(); g.restore(); };
  g.strokeStyle = '#f00'; g.lineCap = 'round'; for (const s of [-1, 1]) { g.lineWidth = 9; g.beginPath(); g.moveTo(256, 500); g.bezierCurveTo(256 + s * 30, 420, 256 + s * 170, 440, 256 + s * 176, 330); g.stroke(); g.beginPath(); g.moveTo(256, 470); g.bezierCurveTo(256 + s * 60, 380, 256 + s * 40, 330, 256 + s * 92, 300); g.stroke(); for (const [x, y, r, k] of [[120, 420, 1.2, 1], [176, 372, 0.2, 0.9], [60, 350, 0.9, 0.9], [34, 420, 0.5, 0.8]] as const) { g.save(); g.translate(256 + s * x, y); g.rotate(s * r); g.scale(k, k); g.fillStyle = '#f00'; leaf(g, 0, 58, 17); g.fill(); g.fillStyle = '#0f0'; leaf(g, 10, 46, 6); g.fill(); g.restore(); } flower(256 + s * 176, 316, 0.72, s * 0.3); }
  g.lineWidth = 10; g.beginPath(); g.moveTo(256, 506); g.lineTo(256, 210); g.stroke(); flower(256, 196, 1.55, 0);
}
/** 1024 px atlas: (0,0) lace, (1,0) star, (0,1) roosters, (1,1) carnation; v runs up. */
export function motifAtlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d'); if (!g) throw new Error('motifs: no 2D canvas');
  const cell = (cx: number, cy: number, centred: boolean, f: (g: Ctx) => void) => { g.save(); g.beginPath(); g.rect(cx * 512 + 4, cy * 512 + 4, 504, 504); g.clip(); g.translate(cx * 512 + (centred ? 256 : 0), cy * 512 + (centred ? 256 : 0)); f(g); g.restore(); };
  cell(0, 1, true, lace); cell(1, 1, true, star); cell(0, 0, false, roosters); cell(1, 0, false, carnation);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t;
}

/** Exact squared distance transform of a binary mask, one pass per axis (Felzenszwalb and Huttenlocher). */
function edt(f: Float32Array, w: number, h: number): Float32Array {
  const m = Math.max(w, h), v = new Int32Array(m), z = new Float32Array(m + 1), d = new Float32Array(m), l = new Float32Array(m);
  const pass = (n: number, get: (i: number) => number, set: (i: number, x: number) => void) => {
    for (let i = 0; i < n; i++) l[i] = get(i); let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) { let s: number; do { const r = v[k]!; s = (l[q]! + q * q - (l[r]! + r * r)) / (2 * q - 2 * r); } while (s <= z[k]! && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1]! < q) k++; const r = v[k]!; d[q] = (q - r) * (q - r) + l[r]!; } for (let i = 0; i < n; i++) set(i, d[i]!);
  };
  for (let x = 0; x < w; x++) pass(h, (i) => f[i * w + x]!, (i, q) => { f[i * w + x] = q; }); for (let y = 0; y < h; y++) pass(w, (i) => f[y * w + i]!, (i, q) => { f[y * w + i] = q; }); return f;
}
/** The front as the projectors know it. 37 x 27 m from y = 5.5: r distance to the nearest architectural line, g glazing, b distance to the nearest window, a wall. */
export const MAP = { w: 37, h: 27, y: 5.5 };
export function facadeMap(feats: Feature[]): THREE.DataTexture {
  const S = 28, W = MAP.w * S, H = MAP.h * S, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); if (!g) throw new Error('facade map: no 2D canvas'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.setTransform(S, 0, 0, -S, 0, H + MAP.y * S); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 0.09; return g; };
  const lines = mk(), wins = mk(), shape = (g: Ctx, f: Feature, grow = 0) => { const r = f.w / 2 + grow, y0 = f.y0 - (grow ? grow * 0.6 : 0), y1 = f.y1 + grow; g.beginPath(); if (f.round) g.ellipse(f.q, (f.y0 + f.y1) / 2, r, (f.y1 - f.y0) / 2 + grow, 0, 0, TAU); else if (f.arch) { const k = (f.y1 - f.y0) - f.w / 2, sp = f.y0 + k; g.moveTo(f.q - r, y0); g.lineTo(f.q - r, sp); g.ellipse(f.q, sp, r, r, 0, Math.PI, 0, true); g.lineTo(f.q + r, y0); g.closePath(); } else g.rect(f.q - r, y0, r * 2, y1 - y0); };
  for (const f of feats) { shape(wins, f); wins.fill(); shape(lines, f); lines.stroke(); if (f.id < 23) { shape(lines, f, 0.4); lines.stroke(); } }
  const seg = (x0: number, y0: number, x1: number, y1: number) => { lines.beginPath(); lines.moveTo(x0, y0); lines.lineTo(x1, y1); lines.stroke(); };
  for (const y of [11.6, 21.8, 22.6, 23.4]) seg(9.2, y, 29.5, y); for (const y of [22.2, 23.0, 23.45, 24.4]) seg(-0.6, y, 9.9, y); for (const y of [29.3, 30.0, 30.95]) seg(0.6, y, 8.8, y);
  for (const [x, a, b] of [[0.03, 5.5, 22.2], [9.27, 5.5, 22.2], [0.95, 24.4, 29.3], [8.35, 24.4, 29.3], [29.5, 5.5, 23.9], [32.1, 5.5, 23.9], [35.6, 5.5, 23.9]] as const) seg(x, a, x, b); for (const y of [11.6, 17.4, 23.1, 23.9, 24.6]) seg(29.5, y, 36.4, y);
  for (let i = 0; i < 9; i++) lines.strokeRect(0.55 + i * 0.93, 30.95, 0.58, 0.75); for (let y = 5.8; y < 22; y += 1.06) { seg(0.03, y, 1.1, y); seg(8.2, y, 9.27, y); }
  const read = (g: Ctx) => g.getImageData(0, 0, W, H).data, a = read(lines), b = read(wins), n = W * H, fa = new Float32Array(n), fb = new Float32Array(n);
  for (let i = 0; i < n; i++) { fa[i] = a[i * 4]! > 100 ? 0 : 1e9; fb[i] = b[i * 4]! > 100 ? 0 : 1e9; } edt(fa, W, H); edt(fb, W, H);
  const out = new Uint8Array(n * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, o = ((H - 1 - y) * W + x) * 4; out[o] = Math.min(255, (Math.sqrt(fa[i]!) / S / 3) * 255); out[o + 1] = b[i * 4]!; out[o + 2] = Math.min(255, (Math.sqrt(fb[i]!) / S / 5) * 255); out[o + 3] = 255; }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
