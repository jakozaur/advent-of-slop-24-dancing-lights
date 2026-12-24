import { reach, solidY } from './world/heights';
import type { View } from './show/camera';
import type { V3 } from './world/site';

/** The visitor's own camera: look by dragging, move with keys, wheel or pinch. It walks over the town, not through it. */
export class FreeCamera {
  p: V3 = [0, 4, -20]; yaw = 0; pitch = 0; fov = 60; private v: V3 = [0, 0, 0]; private vy = 0; private vp = 0; private keys = new Set<string>(); private push = 0;
  from(v: View): void { this.p = [...v.p]; const d: V3 = [v.q[0] - v.p[0], v.q[1] - v.p[1], v.q[2] - v.p[2]], l = Math.hypot(...d) || 1; this.yaw = Math.atan2(d[0], d[2]); this.pitch = Math.max(-1.4, Math.min(1.4, Math.asin(d[1] / l))); this.fov = Math.max(48, Math.min(70, v.fov)); this.v = [0, 0, 0]; this.vy = this.vp = this.push = 0; }
  drag(dx: number, dy: number, h: number): void { const k = (this.fov * Math.PI) / 180 / h; this.yaw += dx * k; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * k)); this.vy = dx * k * 12; this.vp = dy * k * 12; }
  settle(): void { this.vy = this.vp = 0; }
  dolly(m: number): void { this.push += m; }
  key(code: string, down: boolean): boolean { if (!/^(Key[WASDEQ]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code)) return false; if (down) this.keys.add(code); else this.keys.delete(code); return true; }
  release(): void { this.keys.clear(); }
  get moving(): boolean { return this.keys.size > 0; }
  dir(): V3 { const c = Math.cos(this.pitch); return [Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c]; }
  step(dt: number): View {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0), f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), u = k('KeyE') - k('KeyQ'), sp = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 34 : 11) * (1 + Math.max(0, this.p[1] - 20) / 60), d = this.dir();
    const want: V3 = [(d[0] * f - Math.cos(this.yaw) * s) * sp, (d[1] * f + u) * sp, (d[2] * f + Math.sin(this.yaw) * s) * sp], e = 1 - Math.exp(-dt * 7); for (let i = 0; i < 3; i++) this.v[i]! += (want[i]! - this.v[i]!) * e;
    const go = this.push * (1 - Math.exp(-dt * 9)); this.push -= go; let n: V3 = [this.p[0] + this.v[0] * dt + d[0] * go, this.p[1] + this.v[1] * dt + d[1] * go, this.p[2] + this.v[2] * dt + d[2] * go];
    this.yaw += this.vy * dt; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + this.vp * dt)); const damp = Math.exp(-dt * 6); this.vy *= damp; this.vp *= damp;
    // walls stop you a metre off; low things and the ground lift you over them
    const top = Math.max(this.p[1], n[1]) + 0.1, cells = (x: number, z: number) => [solidY(x, z), solidY(x + 1, z), solidY(x - 1, z), solidY(x, z + 1), solidY(x, z - 1)], walls = (x: number, z: number) => cells(x, z).reduce((m, h, i) => m + (h > top ? (i ? 1 : 9) : 0), 0), now = walls(this.p[0], this.p[2]);
    if (walls(n[0], n[2]) > now) n = walls(n[0], this.p[2]) <= now ? [n[0], n[1], this.p[2]] : walls(this.p[0], n[2]) <= now ? [this.p[0], n[1], n[2]] : [this.p[0], n[1], this.p[2]];
    const low = cells(n[0], n[2]).filter((h) => h <= top), floor = low.length ? Math.max(...low) + 1.5 : this.p[1]; const r = Math.hypot(n[0] - 5, n[2] - 40); if (r > 420) { n[0] = 5 + ((n[0] - 5) * 420) / r; n[2] = 40 + ((n[2] - 40) * 420) / r; } n[1] = Math.min(240, Math.max(floor, n[1])); this.p = n;
    return { p: this.p, q: [n[0] + d[0] * 40, n[1] + d[1] * 40, n[2] + d[2] * 40], fov: this.fov, roll: 0 };
  }
}
/** Where a ray from the camera lands: a wall, the ground, or a point in the air. */
export function land(o: V3, d: V3): V3 { const l = reach(o[0], o[1], o[2], d[0], d[1], d[2], 130, 3); return [o[0] + d[0] * l, o[1] + d[1] * l, o[2] + d[2] * l]; }
/** Places to stand, in the order of the camera menu; the first is the director's cut. */
export const PLACES: (View | null)[] = [
  null, { p: [-1.5, 2.15, -19.2], q: [5, 23, 60], fov: 66, roll: 0 }, { p: [3, 1.75, -4.2], q: [5.2, 14.5, 40], fov: 68, roll: 0 }, { p: [8.6, 14.3, 54.4], q: [3, 2, -4], fov: 62, roll: 0 }, { p: [-6.2, 35.2, 56.7], q: [4, 2, -4], fov: 62, roll: 0 }, { p: [36, 44, -46], q: [4, 32, 50], fov: 62, roll: 0 },
];
