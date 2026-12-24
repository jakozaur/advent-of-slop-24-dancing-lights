import * as THREE from 'three';
import type { V2, V3 } from './site';

/** Geometry kit for the castle and the street furniture. Every vertex carries D = (material, id, u, v) and E = (width, height, arched, spare). */
export class Frame {
  readonly len: number; readonly tx: number; readonly tz: number; readonly nx: number; readonly nz: number;
  /** From a to b with the outside on the left hand of (b - a) seen from above with north up: walk the plan clockwise. */
  constructor(readonly a: V2, readonly b: V2) { this.len = Math.hypot(b[0] - a[0], b[1] - a[1]); this.tx = (b[0] - a[0]) / this.len; this.tz = (b[1] - a[1]) / this.len; this.nx = this.tz; this.nz = -this.tx; }
  at(u: number, y: number, o = 0): V3 { return [this.a[0] + this.tx * u + this.nx * o, y, this.a[1] + this.tz * u + this.nz * o]; }
  dir(u: number, y: number, o: number): V3 { return [this.tx * u + this.nx * o, y, this.tz * u + this.nz * o]; }
}
export interface Opening { u: number; w: number; y0: number; y1: number; arch?: boolean; depth?: number; id?: number; back?: number; round?: boolean }

export class Shell {
  P: number[] = []; N: number[] = []; D: number[] = []; E: number[] = [];

  /** Convex planar face; `n` only fixes which way it faces. */
  face(p: V3[], n: V3, mat: number, id = 0, uv?: V2[], e: [number, number, number, number] = [0, 0, 0, 0]): void {
    const a = p[0]!, b = p[1]!, c = p[2]!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as V3, v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as V3;
    let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; const l = Math.hypot(x, y, z); if (l < 1e-9) return; const s = x * n[0] + y * n[1] + z * n[2] < 0 ? -1 : 1; x *= s / l; y *= s / l; z *= s / l;
    for (let i = 1; i < p.length - 1; i++) for (const k of s > 0 ? [0, i, i + 1] : [0, i + 1, i]) { const q = p[k]!, t = uv?.[k] ?? [q[0] * Math.abs(z) + q[2] * Math.abs(x), q[1]]; this.P.push(...q); this.N.push(x, y, z); this.D.push(mat, id, t[0], t[1]); this.E.push(...e); }
  }
  rect(f: Frame, u0: number, u1: number, y0: number, y1: number, o: number, mat: number, id = 0): void { if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return; this.face([f.at(u0, y0, o), f.at(u1, y0, o), f.at(u1, y1, o), f.at(u0, y1, o)], f.dir(0, 0, 1), mat, id, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]); }
  box(f: Frame, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, mat: number, id = 0): void {
    this.rect(f, u0, u1, y0, y1, o1, mat, id);
    this.face([f.at(u0, y0, o0), f.at(u0, y0, o1), f.at(u0, y1, o1), f.at(u0, y1, o0)], f.dir(-1, 0, 0), mat, id); this.face([f.at(u1, y0, o0), f.at(u1, y0, o1), f.at(u1, y1, o1), f.at(u1, y1, o0)], f.dir(1, 0, 0), mat, id);
    this.face([f.at(u0, y1, o0), f.at(u1, y1, o0), f.at(u1, y1, o1), f.at(u0, y1, o1)], [0, 1, 0], mat, id); this.face([f.at(u0, y0, o0), f.at(u1, y0, o0), f.at(u1, y0, o1), f.at(u0, y0, o1)], [0, -1, 0], mat, id);
  }
  /** Wall with openings that do not overlap along u. */
  wall(f: Frame, u0: number, u1: number, y0: number, y1: number, opens: Opening[], mat: number, o = 0): void {
    const K = 10; let u = u0;
    for (const w of [...opens].sort((a, b) => a.u - b.u)) {
      const a = w.u - w.w / 2, b = w.u + w.w / 2, d = w.depth ?? 0.34, r = w.w / 2, spring = w.arch ? w.y1 - r : w.y1, back = w.back ?? 5, id = w.id ?? 0; this.rect(f, u, a, y0, y1, o, mat); u = b;
      const e: [number, number, number, number] = [w.w, w.y1 - w.y0, w.arch ? 1 : w.round ? 2 : 0, 0];
      if (w.round) { // oculus
        const c = (w.y0 + w.y1) / 2, M = 20, pt = (i: number, R: number, q: number) => { const t = (i / M) * Math.PI * 2; return f.at(w.u + Math.cos(t) * R, c + Math.sin(t) * R, q); };
        for (let i = 0; i < M; i++) {
          const t0 = (i / M) * Math.PI * 2, t1 = ((i + 1) / M) * Math.PI * 2, sq = (t: number): V2 => { const k = 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))); return [w.u + Math.cos(t) * r * k, c + Math.sin(t) * r * k]; }, s0 = sq(t0), s1 = sq(t1), i0: V2 = [w.u + Math.cos(t0) * r, c + Math.sin(t0) * r], i1: V2 = [w.u + Math.cos(t1) * r, c + Math.sin(t1) * r];
          this.face([f.at(...i0, o), f.at(...i1, o), f.at(...s1, o), f.at(...s0, o)], f.dir(0, 0, 1), mat, 0, [i0, i1, s1, s0]);
          this.face([pt(i, r, o), pt(i + 1, r, o), pt(i + 1, r, o - d), pt(i, r, o - d)], f.dir(-Math.cos((t0 + t1) / 2), -Math.sin((t0 + t1) / 2), 0), 2);
          this.face([f.at(w.u, c, o - d), pt(i, r, o - d), pt(i + 1, r, o - d)], f.dir(0, 0, 1), back, id, [[0, r], [Math.cos(t0) * r, r + Math.sin(t0) * r], [Math.cos(t1) * r, r + Math.sin(t1) * r]], e);
        }
        this.rect(f, a, b, y0, w.y0, o, mat); this.rect(f, a, b, w.y1, y1, o, mat); continue;
      }
      this.rect(f, a, b, y0, w.y0, o, mat);
      this.face([f.at(a, w.y0, o), f.at(b, w.y0, o), f.at(b, w.y0, o - d), f.at(a, w.y0, o - d)], [0, 1, 0], 2);
      this.face([f.at(a, w.y0, o), f.at(a, spring, o), f.at(a, spring, o - d), f.at(a, w.y0, o - d)], f.dir(1, 0, 0), d > 1 ? 0 : 2); this.face([f.at(b, w.y0, o), f.at(b, spring, o), f.at(b, spring, o - d), f.at(b, w.y0, o - d)], f.dir(-1, 0, 0), d > 1 ? 0 : 2);
      const arc = (i: number): V2 => { if (!w.arch) return [a + ((b - a) * i) / K, w.y1]; const t = Math.PI * (1 - i / K); return [w.u + Math.cos(t) * r, spring + Math.sin(t) * r]; }, n = w.arch ? K : 1, at = (i: number) => arc(w.arch ? i : i * K);
      for (let i = 0; i < n; i++) {
        const p = at(i), q = at(i + 1), m = f.dir(-(p[0] + q[0] - 2 * w.u), w.arch ? -(p[1] + q[1] - 2 * spring) : -1, 0);
        this.face([f.at(p[0], p[1], o), f.at(q[0], q[1], o), f.at(q[0], y1, o), f.at(p[0], y1, o)], f.dir(0, 0, 1), mat, 0, [p, q, [q[0], y1], [p[0], y1]]);
        this.face([f.at(p[0], p[1], o), f.at(q[0], q[1], o), f.at(q[0], q[1], o - d), f.at(p[0], p[1], o - d)], m, d > 1 ? 0 : 2);
        this.face([f.at(p[0], w.y0, o - d), f.at(q[0], w.y0, o - d), f.at(q[0], q[1], o - d), f.at(p[0], p[1], o - d)], f.dir(0, 0, 1), back, id, [[p[0] - w.u, 0], [q[0] - w.u, 0], [q[0] - w.u, q[1] - w.y0], [p[0] - w.u, p[1] - w.y0]], e);
      }
    }
    this.rect(f, u, u1, y0, y1, o, mat);
  }
  /** Raised moulding round an opening: jambs and arch (or lintel). */
  trim(f: Frame, w: Opening, band: number, out: number, mat = 2, legs = true, o = 0): void {
    const r = w.w / 2, spring = w.arch ? w.y1 - r : w.y1, K = 12;
    if (w.round) { this.ring(f, w.u, (w.y0 + w.y1) / 2, r, r + band, 0, Math.PI * 2, 22, out, mat, o); return; }
    if (legs) { this.box(f, w.u - r - band, w.u - r, w.y0, spring, o, o + out, mat); this.box(f, w.u + r, w.u + r + band, w.y0, spring, o, o + out, mat); }
    if (w.arch) this.ring(f, w.u, spring, r, r + band, 0, Math.PI, K, out, mat, o); else this.box(f, w.u - r - band * 1.4, w.u + r + band * 1.4, w.y1, w.y1 + band * 1.1, o, o + out * 1.6, mat);
  }
  ring(f: Frame, cu: number, cy: number, r0: number, r1: number, t0: number, t1: number, K: number, out: number, mat: number, o = 0): void {
    const p = (t: number, r: number, q: number) => f.at(cu + Math.cos(t) * r, cy + Math.sin(t) * r, q);
    for (let i = 0; i < K; i++) { const a = t0 + ((t1 - t0) * i) / K, b = t0 + ((t1 - t0) * (i + 1)) / K, m = (a + b) / 2; this.face([p(a, r0, o + out), p(b, r0, o + out), p(b, r1, o + out), p(a, r1, o + out)], f.dir(0, 0, 1), mat);
      this.face([p(a, r1, o), p(b, r1, o), p(b, r1, o + out), p(a, r1, o + out)], f.dir(Math.cos(m), Math.sin(m), 0), mat); this.face([p(a, r0, o), p(b, r0, o), p(b, r0, o + out), p(a, r0, o + out)], f.dir(-Math.cos(m), -Math.sin(m), 0), mat); }
  }
  /** Offset points of a path along its mitres. */
  static offset(path: V2[], closed: boolean, o: number): V2[] {
    const n = path.length, nm = (i: number, j: number): V2 => { const a = path[i]!, b = path[j]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    return path.map((p, i) => { const a = closed || i > 0 ? nm((i + n - 1) % n, i) : nm(i, i + 1), b = closed || i < n - 1 ? nm(i, (i + 1) % n) : a, k = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + ((a[0] + b[0]) / k) * o, p[1] + ((a[1] + b[1]) / k) * o]; });
  }
  /** Moulding with the given (outward, y) profile swept along a plan path. mats[i] belongs to the strip between profile points i and i+1. */
  sweep(path: V2[], closed: boolean, profile: V2[], mats: number[]): void {
    const rows = profile.map(([o]) => Shell.offset(path, closed, o)), n = path.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n, a = path[i]!, b = path[j]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) continue; const nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
      for (let k = 0; k < profile.length - 1; k++) { const y0 = profile[k]![1], y1 = profile[k + 1]![1], dOut = profile[k + 1]![0] - profile[k]![0], p = rows[k]![i]!, q = rows[k]![j]!, r = rows[k + 1]![j]!, s = rows[k + 1]![i]!;
        this.face([[p[0], y0, p[1]], [q[0], y0, q[1]], [r[0], y1, r[1]], [s[0], y1, s[1]]], [nx * (y1 - y0), -dOut, nz * (y1 - y0)], mats[k] ?? mats[0]!, 0, [[0, y0], [l, y0], [l, y1], [0, y1]]); } }
  }
  /** Row of small blocks under a cornice. */
  brackets(path: V2[], closed: boolean, y0: number, y1: number, out: number, w: number, step: number, mat: number): void {
    for (let i = 0; i < (closed ? path.length : path.length - 1); i++) { const f = new Frame(path[i]!, path[(i + 1) % path.length]!); if (f.len < 0.8) continue; const n = Math.max(1, Math.round(f.len / step)); for (let k = 0; k < n; k++) { const u = ((k + 0.5) * f.len) / n; this.box(f, u - w / 2, u + w / 2, y0, y1, 0, out, mat); } }
  }
  balustrade(path: V2[], closed: boolean, y: number, h: number, mat: number, rail: number): void {
    for (let i = 0; i < (closed ? path.length : path.length - 1); i++) {
      const f = new Frame(path[i]!, path[(i + 1) % path.length]!); if (f.len < 0.5) continue; const bays = Math.max(1, Math.round(f.len / 2.4)), L = f.len / bays;
      for (let b = 0; b <= bays; b++) this.box(f, b * L - 0.17, b * L + 0.17, y, y + h + 0.06, -0.17, 0.17, rail);
      this.box(f, 0, f.len, y + h - 0.14, y + h, -0.14, 0.14, rail); this.box(f, 0, f.len, y, y + 0.12, -0.13, 0.13, rail);
      for (let b = 0; b < bays; b++) { const n = Math.round((L - 0.4) / 0.27); for (let k = 0; k < n; k++) { const u = b * L + 0.2 + ((k + 0.5) * (L - 0.4)) / n; this.box(f, u - 0.045, u + 0.045, y + 0.12, y + h - 0.14, -0.045, 0.045, mat); this.box(f, u - 0.075, u + 0.075, y + 0.24, y + 0.24 + h * 0.3, -0.075, 0.075, mat); } }
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(this.D, 4)); g.setAttribute('aE', new THREE.Float32BufferAttribute(this.E, 4)); return g;
  }
}
