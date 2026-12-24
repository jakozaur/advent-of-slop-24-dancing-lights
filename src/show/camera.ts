import { S } from '../world/sky';
import { FLOOR, type V3 } from '../world/site';
import { solidY } from '../world/heights';
import { onSquare, ROOF } from './dance';
import { clamp, type Clock, easeIO, mix, smooth, type SectionId } from './score';

/** The director: one camera, cut on the bar lines. */
/** air: how much of the haze this lens sees; the crane shots fly through the beams and stop it down. */
export interface View { p: V3; q: V3; fov: number; roll: number; air?: number }
type Shot = { t0: number; t1: number; f: (u: number, b: number, t: number) => View };
const L = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], TAU = Math.PI * 2, soft = (u: number): number => mix(u, easeIO(u), 0.55);

export class Director {
  private shots: Shot[] = [];
  constructor(private clock: Clock, private car: (b: number) => V3) {
    const cut = (id: SectionId, b0: number, b1: number, f: Shot['f']) => this.shots.push({ t0: clock.time(id, b0), t1: clock.time(id, b1), f });
    const move = (p0: V3, p1: V3, q0: V3, q1: V3, f0: number, f1 = f0, r0 = 0, r1 = 0): Shot['f'] => (u) => { const k = soft(u); return { p: L(p0, p1, k), q: L(q0, q1, k), fov: mix(f0, f1, k), roll: mix(r0, r1, k) }; };
    /** Round a point: radius, height, bearing (0 = east, +90 degrees = south). */
    const orbit = (c: V3, r0: number, r1: number, y0: number, y1: number, a0: number, a1: number, fov: number): Shot['f'] => (u) => { const a = mix(a0, a1, u), r = mix(r0, r1, u); return { p: [c[0] + Math.cos(a) * r, mix(y0, y1, u), c[2] + Math.sin(a) * r], q: c, fov, roll: 0 }; };
    const thin = (k: number, f: Shot['f']): Shot['f'] => (u, b, t) => ({ ...f(u, b, t), air: k });
    /** From the middle of the floor, turning with couple i. */
    const inside = (id: SectionId, i: number, y: number, fov: number, back = 1.6, qy = 1.18): Shot['f'] => (_u, b) => { const p = onSquare(id, b, i), dx = p.x - FLOOR.x, dz = p.z - FLOOR.z, l = Math.hypot(dx, dz) || 1; return { p: [FLOOR.x - (dx / l) * back, y, FLOOR.z - (dz / l) * back], q: [p.x, qy, p.z], fov, roll: 0 }; };
    /** The people round the floor, seen from it. a: bearing, as in orbit. */
    const faces = (a0: number, a1: number, r: number, y: number, fov: number): Shot['f'] => (u) => { const a = mix(a0, a1, soft(u)), c = Math.cos(a), s = Math.sin(a); return { p: [FLOOR.x + c * r, y, FLOOR.z + s * r], q: [FLOOR.x + c * 13, y - 0.15, FLOOR.z + s * 13], fov, roll: 0 }; };
    /** Walking backwards in front of couple i. */
    const lead = (id: SectionId, i: number, dist: number, y: number, fov: number, off = 0.35): Shot['f'] => (_u, b) => { const p = onSquare(id, b, i), n = onSquare(id, b + 0.6, i), m = onSquare(id, b - 0.6, i), h = Math.atan2(n.x - m.x, n.z - m.z) + off; return { p: [p.x + Math.sin(h) * dist, y, p.z + Math.cos(h) * dist], q: [p.x, 1.22, p.z], fov, roll: 0 }; };
    const above = (y0: number, y1: number, fov: number, r0: number, r1: number): Shot['f'] => (u) => ({ p: [FLOOR.x, mix(y0, y1, u), FLOOR.z - 0.02], q: [FLOOR.x, 0, FLOOR.z], fov, roll: mix(r0, r1, u) });
    // --- prologue: the star, the lamps go out, the tree
    cut('prolog', 0, 5.5, move([1.6, 3.6, -20.8], [1.8, 3.9, -20.0], [6.4, 20.5, 60], [20, 31, 53], 60, 56));
    cut('prolog', 5.5, 11, move([72, 66, -74], [58, 60, -62], [6, 6, 26], [6, 4, 22], 50));
    cut('prolog', 11, 15, move([6.4, 2.5, 0.8], [5.2, 3.4, -1.6], [16.4, 6.4, 11], [16.6, 10.4, 11], 58));
    // --- I. Kujawiak
    cut('kujawiak', 0, 9, (u) => { const k = easeIO((u - 0.12) / 0.88); return { p: L([-3.5, 1.66, 3.92], [1.6, 3.1, 0.4], k), q: L([-5.75, 1.5, 4.72], [-9, 2.1, 6.4], k), fov: mix(30, 54, k), roll: 0 }; });
    cut('kujawiak', 9, 18, move([-19.5, 12.5, -21], [-14.5, 13.5, -23], [7, 5, 28], [7, 8, 34], 57));
    cut('kujawiak', 18, 24, move([1.5, 5.2, 17], [7, 6.6, 22], [8, 14.4, 56], [8.6, 15.2, 56], 60));
    cut('kujawiak', 24, 34.5, orbit([3, 1.18, -1.5], 5.4, 4.0, 1.35, 1.75, -0.35, -1.55, 42));
    cut('kujawiak', 34.5, 42, move([-8.2, 2.3, -8.6], [-9.4, 7.8, -8.8], [4.5, 2.2, 5], [6.5, 12, 48], 56));
    cut('kujawiak', 42, 49.5, move([1.2, 2.05, -14.4], [1.6, 2.6, -16.6], [2.4, 5, 14], [4.4, 36, 62], 60, 64));
    cut('kujawiak', 49.5, 58.5, move([-1, 3.9, -23.5], [1.2, 5.6, -19], [5, 25, 70], [4.6, 29, 72], 62));
    cut('kujawiak', 58.5, 66, thin(0.6, orbit([4, 43, ROOF.z], 64, 56, 56, 40, -0.35, -1.35, 50)));
    cut('kujawiak', 66, 72.6, move([-3.6, 0.72, -7.4], [-2.2, 0.62, -7.0], [5.2, 13, 58], [5.0, 17, 60], 68));
    // --- II. Krakowiak
    cut('krakowiak', 0, 2, move([7.6, 7, 27], [7.7, 7.4, 29], [8.3, 15, 56], [8.4, 15.2, 56], 56)); cut('krakowiak', 2, 4, move([-6, 9, 27], [-6, 9.6, 29], [-3.4, 19, 56], [-3.2, 19.6, 56], 48));
    cut('krakowiak', 4, 12, move([13.5, 4.6, -22.5], [8.5, 5.6, -21], [3.5, 21, 62], [4.5, 21, 62], 64)); cut('krakowiak', 12, 20, inside('krakowiak', 2, 1.45, 44));
    cut('krakowiak', 20, 28, (u, b) => { const q = this.car(b), a = mix(-2.5, -1.5, u); return { p: [q[0] + Math.cos(a) * 46, mix(33, 44, u), q[2] + Math.sin(a) * 46], q: [q[0], q[1] + 8, q[2]], fov: 52, roll: 0 }; });
    cut('krakowiak', 28, 36, above(17, 14.5, 58, 0.2, 1.5)); cut('krakowiak', 36, 42, move([24, 8.5, -19.5], [19, 8, -21.5], [1, 9, 34], [3, 11, 40], 60)); cut('krakowiak', 42, 48, inside('krakowiak', 5, 0.85, 50, 2.2));
    cut('krakowiak', 48, 52, move([5.5, 10.5, -25.5], [4.4, 7.4, -22.5], [3, 3, 0], [3, 4, 4], 58, 46));
    cut('krakowiak', 52, 60, move([2.6, 4.6, -25], [3, 7.6, -17.5], [4, 23, 66], [4, 27, 70], 74, 64)); cut('krakowiak', 60, 64, move([-12.6, 2.9, 3.4], [-12.2, 3.1, 1.2], [-1, 2.2, -9], [-1, 2.2, -10], 44));
    cut('krakowiak', 64, 72, thin(0.2, orbit([4, 45, ROOF.z], 64, 56, 42, 54, -2.75, -1.7, 54))); cut('krakowiak', 72, 78, faces(2.5, 2.8, 8.2, 1.95, 52)); cut('krakowiak', 78, 84, move([6, 8, 16], [10, 11.5, 25], [8, 15, 56], [8.6, 16, 56], 62));
    cut('krakowiak', 84, 90, thin(0.35, move([56, 58, -50], [44, 52, -46], [4, 12, 40], [4, 14, 44], 52))); cut('krakowiak', 90, 95, move([-4.2, 0.7, -7], [-3.2, 0.62, -7.2], [5.4, 14, 58], [5.2, 16, 58], 70)); cut('krakowiak', 95, 102, move([-9.5, 5.4, -21.5], [-4.5, 8.4, -17], [5, 19, 60], [4.6, 22, 62], 64));
    // --- III. Oberek
    cut('oberek', 0, 12, above(25, 21, 42, 0, 0.9)); cut('oberek', 12, 27, inside('oberek', 1, 1.35, 46)); cut('oberek', 27, 42, move([-12.5, 4.2, -19.5], [-8, 6.4, -21.5], [4.4, 22, 62], [4.4, 25, 64], 64)); cut('oberek', 42, 57, move([3, 1.9, -10.6], [3.2, 2.5, -9.7], [4.4, 34, 52], [5, 44, 50], 76));
    cut('oberek', 57, 69, move([17, 9.4, 22], [6, 12, 24], [8, 15.4, 56], [8.4, 16.4, 56], 58)); cut('oberek', 69, 81, move([13.8, 3.1, -13.4], [15.6, 3.4, -10.6], [1, 3.6, 6], [0, 4.4, 8], 52)); cut('oberek', 81, 90, orbit([FLOOR.x, 1.4, FLOOR.z], 9.7, 9.3, 2.6, 3.3, -2.3, -0.9, 56));
    cut('oberek', 90, 108, move([3, 4.4, -24.5], [3, 13.5, -25.3], [4, 25, 62], [4.6, 29, 64], 72, 70)); cut('oberek', 108, 123, (u) => { const a = mix(-2.5, -1.0, u); return { p: [5 + Math.cos(a) * 118, mix(88, 72, u), 64 + Math.sin(a) * 118], q: [5, 36, 62], fov: 46, roll: 0, air: 0.2 }; });
    cut('oberek', 123, 135, inside('oberek', 3, 0.5, 58, 0.7, 0.72)); cut('oberek', 135, 147, orbit([FLOOR.x, 1.6, FLOOR.z], 9.0, 8.8, 1.1, 1.8, 0.4, -1.9, 62)); cut('oberek', 147, 165, move([2, 3.4, -19.5], [3, 2.3, -10.4], [4.2, 20, 58], [4.8, 27, 60], 68, 60));
    cut('pause', 0, 1, (u) => { const s = S.uSat.value, k = easeIO(u * 1.05), p: V3 = [3, 2.3, -10.4], q: V3 = [p[0] + s.x * 80, p[1] + s.y * 80 - 6, p[2] + s.z * 80]; return { p, q: L([4.8, 27, 60], q, k), fov: mix(60, 52, k), roll: 0 }; });
    // --- IV. Polonaise
    cut('polonez', 0, 12, move([23.2, 2.45, 13.4], [22.5, 2.3, 10.4], [20.3, 5.4, 40], [20.0, 6.6, 40], 46, 52)); cut('polonez', 12, 24, move([31.5, 7.4, 30], [30.5, 4.2, 19], [18.5, 4, 40], [22.4, 1.4, 17], 50)); cut('polonez', 24, 36, move([14.2, 1.7, -0.6], [9.4, 1.8, -2.4], [21, 1.6, 7.6], [14.4, 1.5, 2.6], 44, 46));
    cut('polonez', 36, 42, lead('polonez', 0, 3.1, 1.5, 40)); cut('polonez', 42, 48, inside('polonez', 3, 1.55, 40, 2.6)); cut('polonez', 48, 60, move([1.6, 1.95, -12.2], [3, 14, -25], [4.4, 2.4, 6], [4.8, 21, 60], 54, 64));
    cut('polonez', 60, 72, move([1.6, 7.4, -25.3], [4, 5.4, -20.5], [4.4, 23, 62], [4.8, 28, 66], 72, 68)); cut('polonez', 72, 84, (u) => { const a = mix(-2.15, -1.15, u), r = mix(150, 118, u); return { p: [5 + Math.cos(a) * r, mix(104, 76, u), 60 + Math.sin(a) * r], q: [5, 20, 66], fov: 48, roll: 0, air: 0.35 }; });
    cut('polonez', 84, 90, above(20, 16.5, 56, -0.4, 0.5)); cut('polonez', 90, 96, move([-1.5, 8.6, 26], [5.5, 10.6, 28], [7.4, 15, 56], [8.6, 15.8, 56], 58)); cut('polonez', 96, 102, thin(0.4, move([66, 40, -34], [54, 48, -30], [7, 36, 62], [5, 40, 66], 52))); cut('polonez', 102, 108, move([0.6, 0.62, -4.6], [1.7, 0.6, -4.2], [5.6, 14, 58], [5.0, 19, 60], 72));
    const up = (k: number): V3 => { const s = S.uSat.value; return [3 + s.x * 90, 3 + s.y * 90 - k, -20 + s.z * 90]; };
    cut('polonez', 108, 120, (u) => { const k = soft(u); return { p: L([2.2, 5.4, -24], [2.8, 3.6, -19], k), q: L([4.8, 25, 60], up(17), k), fov: mix(62, 72, k), roll: 0 }; });
    cut('polonez', 120, 129, thin(0.8, move([3.2, 58, -74], [3.2, 66, -88], [4.4, 38, 40], [4.4, 38, 44], 62)));
    // --- epilogue
    cut('epilog', 0, 5, move([1.4, 3.7, -15.6], [1.9, 3.3, -13.4], [5.4, 11.4, 52], [5, 17, 54], 58)); cut('epilog', 5, 24, move([0.6, 4.4, -22.4], [2.2, 7.6, -25.3], [4.4, 26, 60], [4.4, 26.5, 60], 69));
  }

  /** `calm` holds the wide shots and never cuts closer than a section. */
  at(t: number, calm = false): View {
    const s = this.shots; let i = 0; while (i < s.length - 1 && s[i + 1]!.t0 <= t) i++;
    if (calm) { const w = [this.wide(t)]; return w[0]!; }
    const q = s[i]!; return q.f(clamp((t - q.t0) / (q.t1 - q.t0)), this.clock.beat(this.clock.at(t).id, t), t);
  }
  /** One slow crane move for the whole evening. */
  wide(t: number): View { const u = t / 256, a = Math.sin(u * TAU * 1.5); return { p: [2 + 4 * a, 5.6 + 1.6 * Math.sin(u * TAU * 2), -22.5], q: [4.5, 21 + 3 * smooth(100, 230, t), 60], fov: 64, roll: 0 }; }
  /** Shot list for the checks: is the camera ever inside something? */
  *walk(step = 0.1): Generator<{ t: number; v: View; clear: number }> { for (let t = 0; t < 257; t += step) { const v = this.at(t); yield { t, v, clear: v.p[1] - solidY(v.p[0], v.p[2]) }; } }
}
