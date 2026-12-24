import type * as THREE from 'three';
import { groundY } from './site';

/** One-metre height field of everything solid round the square. It stops the beams and keeps the cameras out of the walls. */
const R = 150, N = 2 * R + 1, H = new Float32Array(N * N);
export function groundHeights(): void { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = groundY(i - R, j - R); }
/** Raise the field to the triangles of a mesh, seen from above. */
export function addHeights(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count, at = (k: number) => (ix ? ix.getX(k) : k);
  for (let t = 0; t < n; t += 3) {
    const a = at(t), b = at(t + 1), c = at(t + 2), ax = p.getX(a) + R, az = p.getZ(a) + R, bx = p.getX(b) + R, bz = p.getZ(b) + R, cx = p.getX(c) + R, cz = p.getZ(c) + R, d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(d) < 1e-3) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(N - 1, Math.ceil(Math.max(az, bz, cz))); if (x1 < 0 || z1 < 0 || x0 >= N || z0 >= N) continue; const ya = p.getY(a), yb = p.getY(b), yc = p.getY(c);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const u = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / d, v = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / d; if (u < -0.02 || v < -0.02 || u + v > 1.02) continue; const y = ya + (yb - ya) * u + (yc - ya) * v, k = j * N + i; if (y > H[k]!) H[k] = y; }
  }
}
export function solidY(x: number, z: number): number { const i = Math.round(x) + R, j = Math.round(z) + R; return i < 0 || j < 0 || i >= N || j >= N ? 0 : H[j * N + i]!; }
/** Distance along a ray to the first solid thing, at most `max`. */
export function reach(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, from = 1.6): number {
  for (let s = from; s < max; s += 0.8) { if (oy + dy * s > 42 && dy > 0) return max; if (oy + dy * s < solidY(ox + dx * s, oz + dz * s)) { let a = s - 0.8, b = s; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (oy + dy * m < solidY(ox + dx * m, oz + dz * m)) b = m; else a = m; } return b; } } return max;
}
