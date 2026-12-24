import { clamp, Clock, easeIO, knots, lin, mix, smooth, type SectionId } from './score';
import { FLOOR, groundY } from '../world/site';

/**
 * Who dances where. Everything is a function of show time: a couple is a path, two headings and a hold; the feet are planted at
 * the step times and swing between them, knees and elbows are solved, the skirt answers to how fast its owner turns.
 * Output: one texture row of bone matrices per dancer, read by the performers' mesh and by the drones that draw the giants.
 */
export const BONE = { pelvis: 0, chest: 1, head: 2, lua: 3, lfa: 4, rua: 5, rfa: 6, lth: 7, lsh: 8, lft: 9, rth: 10, rsh: 11, rft: 12, skirt: 13, misc: 14 } as const;
export const COUPLES = 12, ROWS = 40, COLS = 48;
/** Rows: 0-23 the couples on the square (man even, woman odd), 24-25 the giants, 26-33 the giant procession, 38 rigid things drones carry. */
export const GIANT = 24, PROCESSION = 26, RIG = 38;
export const bones = new Float32Array(ROWS * COLS * 4);

type V = [number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const TAU = Math.PI * 2, wrap = (a: number): number => a - TAU * Math.round(a / TAU), turnTo = (a: number, b: number, k: number): number => a + wrap(b - a) * k;

/** A couple at one moment: centre in world metres, partners in body metres relative to it, headings (0 = south, east = +90 degrees). */
interface Couple { x: number; z: number; mx: number; mz: number; mh: number; wx: number; wz: number; wh: number }
function couple(x: number, z: number, travel: number, phi: number, closed: number, gap = 0.29, near = 0.2): Couple {
  const rx = -Math.cos(travel), rz = Math.sin(travel), ex = Math.sin(phi), ez = Math.cos(phi), ox = mix(rx * gap, ex * near, closed), oz = mix(rz * gap, ez * near, closed);
  return { x, z, mx: -ox, mz: -oz, mh: turnTo(travel, phi, closed), wx: ox, wz: oz, wh: turnTo(travel, phi + Math.PI, closed) };
}
interface Style { step: number; swing: number; bob: number; hop: number; lift: number; lean: number; flare: number; /* holds, weights sum to 1 */ closed: number; waist: number; side: number; polon: number; arch: number; wave: number; bow: number }
const S0: Style = { step: 1, swing: 0.07, bob: 0, hop: 0, lift: 0, lean: 0, flare: 0.1, closed: 0, waist: 0, side: 0, polon: 0, arch: 0, wave: 0, bow: 0 };

/** Procession from the castle gate, down the lawn stairs, past the tree and on to the floor: [x, z]. */
const ROUTE: [number, number][] = [[12.7, 57.2], [15.6, 52.5], [18.5, 47.6], [24.6, 36.8], [24.9, 30], [22.6, 20.5], [22.3, 11.5], [19.2, 4.6], [13.5, 2.6]];
const RLEN = ROUTE.reduce<number[]>((a, p, i) => { a.push(i ? a[i - 1]! + Math.hypot(p[0] - ROUTE[i - 1]![0], p[1] - ROUTE[i - 1]![1]) : 0); return a; }, []), RSUM = RLEN[RLEN.length - 1]!;
const CIRC = 7, A_IN = Math.atan2(2.6 - FLOOR.z, 13.5 - FLOOR.x);
function route(s: number): { x: number; z: number; h: number } {
  if (s <= RSUM) { const c = Math.max(0, s); let i = 0; while (i < RLEN.length - 2 && c > RLEN[i + 1]!) i++; const p = (q: number): V => { let k = 0; const w = clamp(q, 0, RSUM); while (k < RLEN.length - 2 && w > RLEN[k + 1]!) k++; const f = (w - RLEN[k]!) / (RLEN[k + 1]! - RLEN[k]!), a = ROUTE[k]!, b = ROUTE[k + 1]!; return [mix(a[0], b[0], f), 0, mix(a[1], b[1], f)]; }, a = p(c - 1.6), b = p(c), d = p(c + 1.6), x = (a[0] + b[0] + d[0]) / 3, z = (a[2] + b[2] + d[2]) / 3; void i; return { x, z, h: Math.atan2(d[0] - a[0], d[2] - a[2]) }; }
  // counter-clockwise round the floor, easing in from the entry point
  const u = s - RSUM, r = mix(Math.hypot(13.5 - FLOOR.x, 2.6 - FLOOR.z), CIRC, smooth(0, 9, u)), a = A_IN - u / CIRC; return { x: FLOOR.x + Math.cos(a) * r, z: FLOOR.z + Math.sin(a) * r, h: Math.PI - a };
}

const enter = (i: number): number => (i === 0 ? 23 : 35 + i * 1.05);
/** Head of the polonaise, in metres along the route: at beat 0, and per beat. */
const HEAD0 = 36.5, PACE = 0.8;
/** Couple i on the square at beat b of a section. */
export function onSquare(id: SectionId, b: number, i: number): Couple {
  const at = (r: number, a: number): [number, number] => [FLOOR.x + Math.cos(a) * r, FLOOR.z + Math.sin(a) * r], slot = (i / COUPLES) * TAU;
  if (id === 'prolog' || id === 'kujawiak') {
    const q = id === 'prolog' ? -20 : b, e = enter(i), k = easeIO((q - e) / 7), r = i === 0 ? 0.3 : mix(10.4, 6.5, k), a = slot + 0.6 - (Math.max(0, q - e) / 3) * (TAU / 26), [x, z] = at(r, a), inward = Math.atan2(FLOOR.x - x, FLOOR.z - z), c = smooth(e + 4, e + 8, q), phi = slot * 2 - (Math.max(0, q - e) * TAU) / 9;
    const p = couple(x, z, mix(0, Math.PI - a, 0) + inward, phi, c); const u = (q - e - 9) / 24, f = (u - Math.floor(u)) * 24, sp = u > 0 ? easeIO((f - 15) / 3.2) * smooth(24, 23, f) : 0; if (sp > 0 && f < 22) p.wh -= TAU * easeIO((f - 15) / 3.2); return p;
  }
  if (id === 'krakowiak') {
    // promenade, back the other way, turn as a couple, a star in and out; then all of it again, wilder
    const w = 0.112, a = slot + 0.6 - 0.9 - w * lin(b, [[0, 0], [4, 2], [12, 10], [20, 2], [36, 5], [52, 21], [60, 30], [68, 21], [84, 24], [100, 42], [102, 42]]), r0 = knots(b, [[0, 6.5], [4, 6.7], [36, 6.7], [40, 3.9], [44, 6.9], [48, 3.9], [52, 6.8], [84, 6.8], [88, 4.2], [92, 7], [96, 4.2], [100, 6.9]]), r = i === 0 ? mix(0.3, r0, easeIO(b / 4)) : r0, [x, z] = at(r, a);
    const back = lin(b, [[11.6, 0], [12.6, 1], [19.6, 1], [20.6, 0], [59.6, 0], [60.6, 1], [67.6, 1], [68.6, 0]]), c = lin(b, [[0, 1], [2.5, 0], [20, 0], [21, 1], [35, 1], [36, 0], [68, 0], [69, 1], [83, 1], [84, 0]]), spin = (TAU / 4) * lin(b, [[20, 0], [27.5, 7.5], [28.5, 7.5], [36, 0], [68, 0], [75.5, 9], [76.5, 9], [84, 0]]);
    return couple(x, z, Math.PI - a + back * Math.PI, Math.PI - a + Math.PI / 2 - spin, c, 0.29, 0.19);
  }
  if (id === 'oberek' || id === 'pause') {
    const q = id === 'pause' ? 165 : Math.min(b, 165), inner = i % 3 === 0, m = easeIO((q - 87) / 9), lap = Math.max(0, q - 9) / 3, a0 = slot + 0.6 - 0.9 - 0.112 * 42, r = inner ? mix(6.7, 2.55, m) : 6.7 + 0.25 * Math.sin(q * 0.35 + i), a = a0 - (TAU / 20) * lap + (inner ? (TAU / 9) * Math.max(0, q - 87) / 3 * smooth(87, 96, q) : 0), [x, z] = at(r, a);
    return couple(x, z, Math.PI - a, Math.PI - a + Math.PI / 2 - (TAU / 3) * knotsUp(q), smooth(4, 9, q), 0.29, 0.17);
  }
  if (id === 'polonez') {
    const q = clamp(b, 0, 117.5), lead = HEAD0 + q * PACE, gap = mix(2.35, (TAU * CIRC) / COUPLES, smooth(46, 68, q)), p = route(lead - i * gap); const flow = q > 84 ? 1.35 * Math.sin(((q - 84) / 12) * Math.PI) ** 2 * (i % 2 ? 1 : -0.25) * smooth(117, 111, q) : 0, dx = FLOOR.x - p.x, dz = FLOOR.z - p.z, l = Math.hypot(dx, dz) || 1;
    const out = smooth(114, 118, b), c = couple(p.x + (dx / l) * flow, p.z + (dz / l) * flow, turnTo(p.h, Math.atan2(dx, dz), out), 0, 0, 0.34); return c;
  }
  const e = route(HEAD0 + 117.5 * PACE - i * ((TAU * CIRC) / COUPLES)), h = Math.atan2(FLOOR.x - e.x, FLOOR.z - e.z); return couple(e.x, e.z, h, 0, 0, 0.3);
}
/** Whirl of the oberek in beats: winds up during the four-bar introduction, then a full turn every bar. */
const knotsUp = (q: number): number => (q < 9 ? 0 : q < 15 ? ((q - 9) * (q - 9)) / 12 : q - 12);

/** How they dance at beat b. */
export function styleAt(id: SectionId, b: number, i: number, giant = false): Style {
  const s = { ...S0 };
  if (id === 'prolog') return s;
  if (id === 'kujawiak') {
    const e = giant ? 50 : enter(i), on = smooth(e + 3, e + 7, b), u = (b - e - 9) / 24, f = (u - Math.floor(u)) * 24, ar = u > 0 ? smooth(14, 15.2, f) * smooth(19.4, 18.2, f) : 0;
    s.closed = on * (1 - ar); s.arch = ar; s.polon = (1 - on) * smooth(e, e + 1, b) * 0.6; s.bob = 0.026 + 0.032 * (0.5 + 0.5 * Math.cos((b / 3) * TAU)); s.swing = 0.055; s.lean = 0.045 * Math.sin((b / 6) * TAU); s.flare = 0.16; return s;
  }
  if (id === 'krakowiak') {
    const c = lin(b, [[0, 1], [2.5, 0], [20, 0], [21, 1], [35, 1], [36, 0], [68, 0], [69, 1], [83, 1], [84, 0]]), wild = b > 52 ? 1 : 0; s.step = 0.5; s.swing = 0.12 + 0.05 * wild; s.closed = c * 0.35; s.waist = c * 0.65; s.side = 1 - c; s.wave = (1 - c) * (0.75 + 0.25 * wild) + c * 0.2; const p = b - Math.floor(b); s.hop = (0.05 + 0.05 * wild) * Math.sin(p * Math.PI) ** 2; s.bob = 0.05 * (1 - Math.sin(p * Math.PI)); s.lean = 0.07 * Math.sin(b * Math.PI * 0.5); s.flare = 0.24; const k = b - Math.floor(b / 8) * 8; if (k > 6.8 && b > 4) s.hop += 0.2 * Math.sin(clamp((k - 6.8) / 1.2) * Math.PI); if (b > 100) { s.wave = 1; s.hop = 0; s.side = 1; s.closed = s.waist = 0; } return s;
  }
  if (id === 'oberek' || id === 'pause') {
    const q = Math.min(b, 165), c = smooth(4, 9, q); s.waist = c; s.side = 1 - c; s.swing = 0.1; s.bob = 0.03 + 0.05 * (0.5 + 0.5 * Math.cos((q / 3) * TAU)); s.hop = 0.05 * Math.max(0, Math.sin((q / 3) * TAU)); s.lean = 0.05; s.flare = 0.3; const u = (q - 12) / 24, f = (u - Math.floor(u)) * 24; if (u > 0 && f > 18 && f < 21 && (i + Math.floor(u)) % 2 === 0) s.lift = 0.42 * Math.sin(((f - 18) / 3) * Math.PI) ** 2; if (q > 162) { s.wave = smooth(162, 165, q); s.lean = 0.14 * smooth(163, 165, q); } return s;
  }
  if (id === 'polonez') {
    // the dance's own accent: knees give on the "and" before one
    const p = (b / 3 - Math.floor(b / 3)) * 3, d = Math.exp(-((((p + 1.5) % 3) - 1.55) ** 2) / 0.09); s.polon = 1; s.bob = 0.018 + 0.085 * d; s.swing = 0.06; s.flare = 0.24; const ar = smooth(60, 62, b) * smooth(84, 82, b) * (i % 2); s.arch = ar * 0.0; s.bow = smooth(118.6, 120.4, b) * smooth(124.5, 122.6, b); if (b > 117) { s.step = 1e3; s.bob = 0.01; } return s;
  }
  const w = smooth(0.5, 2.5, b); s.polon = 1 - w; s.side = w; s.wave = w * 0.95; s.lean = 0.05 * w * Math.sin(b * Math.PI * 0.5); s.bob = 0.02 * w * (1 + Math.sin(b * Math.PI)); s.step = 1e3; s.flare = 0.2; return s; // they wave
}

const HIP = 0.9, THIGH = 0.43, SHIN = 0.42, UPPER = 0.285, FORE = 0.3;
function write(row: number, b: number, X: V, Y: V, Z: V, o: V, s: number): void { const k = (row * COLS + b * 3) * 4; for (let i = 0; i < 3; i++) { bones[k + i * 4] = X[i]! * s; bones[k + i * 4 + 1] = Y[i]! * s; bones[k + i * 4 + 2] = Z[i]! * s; bones[k + i * 4 + 3] = o[i]!; } }
/** Two-bone solve: joint position for a limb from a to t bending towards `pole`. */
function joint(a: V, t: V, l1: number, l2: number, pole: V): [V, V] {
  let d = sub(t, a), l = Math.hypot(...d); const mx = (l1 + l2) * 0.998, mn = Math.abs(l1 - l2) * 1.02 + 0.01; if (l > mx || l < mn) { const k = clamp(l, mn, mx) / (l || 1); d = [d[0] * k, d[1] * k, d[2] * k]; l = Math.hypot(...d); }
  const u = norm(d), c = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), h = l1 * Math.sqrt(1 - c * c); let p = sub(pole, u.map((x) => x * dot(pole, u)) as V); if (Math.hypot(...p) < 1e-3) p = [0, 0, 1]; p = norm(p); return [add(add(a, u, l1 * c), p, h), add(a, d)];
}
/** Bone hanging from a to b, `fwd` towards the front of the limb. */
function limb(row: number, b: number, a: V, e: V, fwd: V, o: V, s: number): void { const Y = norm(sub(a, e)), X = norm(cross(Y, fwd)), Z = cross(X, Y); write(row, b, X, Y, Z, add(o, a, s), s); }

interface Body { h: number; up: V; L: V; F: V; pelvis: V; chest: V; cL: V; cF: V; cU: V; neck: V; shL: V; shR: V }
function torso(p: V, h: number, y: number, lean: number, roll: number, twist: number, bow: number): Body {
  const F: V = [Math.sin(h), 0, Math.cos(h)], L: V = [Math.cos(h), 0, -Math.sin(h)], up = norm([F[0] * lean + L[0] * roll, 1, F[2] * lean + L[2] * roll]), pelvis: V = [p[0] - F[0] * bow * 0.12, y, p[2] - F[2] * bow * 0.12];
  const th = h + twist, f2: V = [Math.sin(th), 0, Math.cos(th)], l2: V = [Math.cos(th), 0, -Math.sin(th)], cu = norm([up[0] + f2[0] * (0.03 + bow * 1.1) + l2[0] * roll * 0.6, up[1], up[2] + f2[2] * (0.03 + bow * 1.1) + l2[2] * roll * 0.6]), cL = norm(cross(cu, f2)), cF = cross(cL, cu);
  const chest = add(pelvis, up, 0.12), neck = add(chest, cu, 0.42), sh = (k: number): V => add(add(chest, cu, 0.355), cL, k * 0.185); return { h, up, L, F, pelvis, chest, cL, cF, cU: cu, neck, shL: sh(1), shR: sh(-1) };
}

/** Pose one couple into two rows. `at` gives the couple at any beat; y0 the ground; s the size of the bodies. */
function poseCouple(row: number, at: (b: number) => Couple, b: number, st: Style, s: number, ground: (x: number, z: number) => number, secPerBeat: number, led: number, hue: number): void {
  const c = at(b), k = Math.floor(b / st.step), u = b / st.step - k, still = st.step > 100, feet = (woman: boolean): [V, V] => {
    const plant = (j: number): V => { const q = still ? c : at((j + 0.5) * st.step), left = ((j % 2) + 2) % 2 === 0 ? 1 : -1, h = woman ? q.wh : q.mh, bx = woman ? q.wx : q.mx, bz = woman ? q.wz : q.mz, w = woman ? 0.075 : 0.095, x = q.x + (bx + Math.cos(h) * w * left) * s, z = q.z + (bz - Math.sin(h) * w * left) * s; return [x, ground(x, z), z]; };
    const a = plant(k), from = plant(k - 1), to = plant(k + 1), v = easeIO(u * 1.04), sw: V = [mix(from[0], to[0], v), mix(from[1], to[1], v) + (still ? 0 : Math.sin(Math.PI * u) * st.swing * s), mix(from[2], to[2], v)]; return ((k % 2) + 2) % 2 === 0 ? [a, sw] : [sw, a];
  };
  const gy = ground(c.x, c.z), O: V = [c.x, gy, c.z], rel = (p: V): V => [(p[0] - O[0]) / s, (p[1] - O[1]) / s, (p[2] - O[2]) / s], d = 0.12, m1 = at(b - d), m2 = at(b + d), vx = (m2.x - m1.x) / (2 * d * secPerBeat), vz = (m2.z - m1.z) / (2 * d * secPerBeat);
  const spin = (q: number, w: boolean): number => { const p = at(q - 0.07), n = at(q + 0.07); return wrap(w ? n.wh - p.wh : n.mh - p.mh) / (0.14 * secPerBeat); }, omega = (w: boolean): number => (spin(b, w) + spin(b - 0.22 / secPerBeat, w) + spin(b - 0.42 / secPerBeat, w)) / 3;
  const body = (woman: boolean): Body => { const bx = woman ? c.wx : c.mx, bz = woman ? c.wz : c.mz, h = woman ? c.wh : c.mh, own = woman ? 0.06 : 0; const lean = clamp((vx * Math.sin(h) + vz * Math.cos(h)) * 0.03, -0.12, 0.12) + (woman ? -1 : 1) * st.waist * -0.05 - (woman ? st.lean * st.waist : 0), roll = st.lean * (woman ? -1 : 1) * (1 - st.waist); return torso([bx, 0, bz], h, HIP - own * 0.5 - st.bob - st.bow * 0.2 + st.hop + (woman ? st.lift : 0), lean, roll, (woman ? -1 : 1) * (st.side * 0.28 + st.polon * 0.1), st.bow); };
  const M = body(false), W = body(true), mid: V = [(M.chest[0] + W.chest[0]) / 2, 0, (M.chest[2] + W.chest[2]) / 2];
  // where the hands go, hold by hold
  const blend = (list: [number, V][], rest: V): V => { let o: V = [0, 0, 0], t = 0; for (const [w, p] of list) if (w > 1e-3) { o = add(o, p, w); t += w; } const r = Math.max(0, 1 - t); return add(lerp([0, 0, 0], o, 1), rest, r).map((x) => x / Math.max(1, t + r)) as V; };
  const hang = (B: Body, k: number): V => add(add(add(B.chest, B.cL, 0.25 * k), B.cU, -0.16), B.cF, 0.06), hip = (B: Body, k: number): V => add(add(B.pelvis, B.L, 0.20 * k), B.up, 0.12), sway = Math.sin(b * Math.PI);
  const joined = add(add(mid, M.cL, 0.62), [0, 1, 0], M.chest[1] + 0.24), top: V = add([W.neck[0], 0, W.neck[2]], [0, 1, 0], W.neck[1] + 0.42), front = add(add(mid, lerp(M.F, W.F, 0.5), 0.42), [0, 1, 0], (M.chest[1] + W.chest[1]) / 2 + 0.12);
  const waistOf = (B: Body, k: number): V => add(add(add(B.chest, B.cL, 0.13 * k), B.cU, 0.02), B.cF, -0.02), backOf = add(add(W.chest, W.cU, 0.22), W.cF, -0.12), shoulderOf = (B: Body, k: number): V => add(add(add(B.chest, B.cU, 0.38), B.cL, 0.17 * k), B.cF, 0.04);
  const up = (B: Body, k: number, a: number): V => add(add(add(B.shL, sub(B.shR, B.shL), k > 0 ? 0 : 1), B.cL, k * (0.2 + 0.1 * a * sway)), B.cU, 0.50);
  const free = 1 - st.wave, mL = blend([[st.closed, joined], [st.waist * free, waistOf(W, -1)], [st.waist * st.wave, up(M, 1, 1)], [st.arch, top], [st.side * st.wave, up(M, 1, 1)], [st.side * free, hip(M, 1)], [st.polon, add(add(hip(M, 1), M.L, 0.12), M.F, -0.02)]], hang(M, 1)), mR = blend([[st.closed, backOf], [st.waist, waistOf(W, 1)], [st.arch, hip(M, -1)], [st.side, add(waistOf(W, -1), W.cF, -0.1)], [st.polon, front]], hang(M, -1));
  const wL = blend([[st.closed, shoulderOf(M, -1)], [st.waist, shoulderOf(M, -1)], [st.arch, add(hip(W, 1), W.L, 0.16)], [st.side, shoulderOf(M, -1)], [st.polon, front]], hang(W, 1)), wR = blend([[st.closed, joined], [st.waist, shoulderOf(M, 1)], [st.arch, top], [st.side * st.wave * 0.6, up(W, -1, -1)], [st.side * (1 - st.wave * 0.6), add(hip(W, -1), W.L, -0.14)], [st.polon, add(add(hip(W, -1), W.L, -0.2), W.up, -0.14)]], hang(W, -1));
  for (const w of [false, true]) {
    const B = w ? W : M, r = row + (w ? 1 : 0), o = w ? O : O, wr = (bone: number, X: V, Y: V, Z: V, p: V) => write(r, bone, X, Y, Z, add(o, p, s), s);
    wr(BONE.pelvis, norm(cross(B.up, B.F)), B.up, cross(norm(cross(B.up, B.F)), B.up), B.pelvis); wr(BONE.chest, B.cL, B.cU, B.cF, B.chest);
    const other = w ? M : W, look = sub(other.neck, B.neck), lookH = Math.atan2(look[0], look[2]), want = turnTo(B.h, lookH, 0.55 * (st.closed + st.waist + st.arch) + 0.32 * (st.side + st.polon)), hh = B.h + clamp(wrap(want - B.h), -0.9, 0.9), hf: V = [Math.sin(hh), -0.02 - st.bow * 0.7 + st.arch * 0.1, Math.cos(hh)], hu = norm([B.cU[0] * 0.5, 1, B.cU[2] * 0.5]), hx = norm(cross(hu, hf)); wr(BONE.head, hx, norm(cross(cross(hx, hu), hx)), cross(hx, hu), B.neck);
    const [fl, fr] = feet(w), air = w ? st.lift : 0, hipP = (q: number): V => add(add(B.pelvis, B.L, q * 0.09), B.up, -0.04);
    for (const [q, f, a, e, t] of [[1, fl, BONE.lth, BONE.lsh, BONE.lft], [-1, fr, BONE.rth, BONE.rsh, BONE.rft]] as [number, V, number, number, number][]) { const H = hipP(q), g = rel(f); let ankle: V = [g[0], g[1] + 0.075 + st.hop * 0.85, g[2]]; if (air > 0) ankle = lerp(ankle, add(add(H, B.up, -0.8), B.F, -0.16 + q * 0.06), clamp(air * 4)); const [kn, an] = joint(H, ankle, THIGH, SHIN, add(B.F, B.L, q * 0.18)); limb(r, a, H, kn, B.F, o, s); limb(r, e, kn, an, B.F, o, s); const toe = clamp((an[1] - g[1] - 0.075) * 3, 0, 0.8), Z = norm(add(B.F, [0, -1, 0], toe)), X = norm(cross([0, 1, 0], Z)); wr(t, X, cross(Z, X), Z, an); }
    for (const [q, sh, hand, a, e] of [[1, B.shL, w ? wL : mL, BONE.lua, BONE.lfa], [-1, B.shR, w ? wR : mR, BONE.rua, BONE.rfa]] as [number, V, V, number, number][]) { const pole = add(add([0, -0.8, 0], B.cL, q * 0.75), B.cF, -0.35), [el, ha] = joint(sh, hand, UPPER, FORE, pole); limb(r, a, sh, el, B.cF, o, s); limb(r, e, el, ha, B.cF, o, s); }
    const om = omega(w), fl0 = 1 - Math.exp(-((om / 5.4) ** 2)), ff = clamp(st.flare * (w ? 1 : 0.6) + fl0 * (w ? 0.92 : 0.75) + (w ? st.lift * 0.5 : 0) + st.hop * 0.6, 0, 1), F = B.F, k2 = (r * COLS + BONE.skirt * 3) * 4, side = Math.sin((b / (st.step > 100 ? 4 : st.step * 2)) * TAU) * 0.035 * (still ? 0.2 : 1);
    bones[k2] = ff; bones[k2 + 1] = clamp(om * 0.085, -0.85, 0.85); bones[k2 + 2] = clamp(-(vx * B.L[0] + vz * B.L[2]) * 0.055, -0.16, 0.16) / Math.max(1, s * 0.12) + side; bones[k2 + 3] = clamp(-(vx * F[0] + vz * F[2]) * 0.055, -0.16, 0.16) / Math.max(1, s * 0.12); bones[k2 + 4] = led; bones[k2 + 5] = hue; bones[k2 + 6] = w ? 1 : 0; bones[k2 + 7] = s;
  }
}

/** The giants' stage: feet on the castle roof. */
export const ROOF = { x: 4, y: 29.4, z: 80, s: 22 };
/** Everything about the giant pair at beat b. */
function giants(id: SectionId, b: number): Couple {
  const { x, z } = ROOF; if (id === 'kujawiak') { const p = couple(x + 6 * Math.sin((b - 50) * 0.13), z, Math.PI, Math.PI / 2 + 0.5 - (Math.max(0, b - 52) * TAU) / 12, smooth(55, 59, b)); return p; }
  if (id === 'krakowiak') { const c = lin(b, [[0, 1], [2.5, 0], [20, 0], [21, 1], [35, 1], [36, 0], [68, 0], [69, 1], [83, 1], [84, 0]]), dx = lin(b, [[4, 0], [12, -9], [20, 9], [36, 0], [44, 9], [52, -2], [60, -9], [68, 9], [84, 0], [100, 0]]), dir = lin(b, [[3, 0], [4, 1], [11.5, 1], [12.5, -1], [19.5, -1], [20.5, 0], [36, 0], [37, -1], [43.5, -1], [44.5, 1], [51.5, 1], [52.5, 1], [59.5, 1], [60.5, -1], [67.5, -1], [68.5, 0]]), spin = (TAU / 4) * lin(b, [[20, 0], [27.5, 5], [28.5, 5], [36, 0], [68, 0], [75.5, 7], [76.5, 7], [84, 0]]); return couple(x + dx, z, Math.PI + dir * 0.95, Math.PI / 2 + 0.4 - spin, c, 0.33, 0.2); }
  if (id === 'oberek' || id === 'pause') { const q = Math.min(b, 165); return couple(x + 7 * Math.sin(q * 0.1) * smooth(9, 20, q), z, Math.PI, Math.PI / 2 + 0.4 - (TAU / 3) * knotsUp(q) * 0.5, smooth(3, 8, q), 0.33, 0.18); }
  if (id === 'polonez') return couple(x, z, Math.PI - 0.0, Math.PI / 2, 0, 0.36); return couple(x, z, Math.PI, Math.PI / 2, 0, 0.36);
}
/** Four giant couples pace round the castle in the polonaise. */
export const LAP = { x: 5, z: 80, rx: 42, rz: 46, y: 28.5, s: 16.5 };
function procession(b: number, i: number): Couple { const a = 0.5 * Math.PI + 0.35 + (i / 4) * TAU - ((b - 60) / 48) * TAU * 0.62, x = LAP.x + Math.cos(a) * LAP.rx, z = LAP.z + Math.sin(a) * LAP.rz; return couple(x, z, Math.atan2(Math.sin(a) * LAP.rx, -Math.cos(a) * LAP.rz), 0, 0, 0.36); }

/** Fill the whole table for show time t. led = brightness of the costumes. */
export function pose(clock: Clock, t: number, led: number, needGiants: boolean, needProcession: boolean): void {
  const sec = clock.at(t), id = sec.id, b = clock.beat(id, t), bi = clamp(Math.floor(b), 0, sec.beats.length - 2), spb = id === 'pause' ? 0.27 : sec.beats[bi + 1]! - sec.beats[bi]!;
  for (let i = 0; i < COUPLES; i++) { const on = id === 'prolog' ? 0 : id === 'kujawiak' ? smooth(enter(i) - 0.5, enter(i) + 3, b) : 1; poseCouple(i * 2, (q) => onSquare(id, q, i), id === 'pause' ? 165 : b, styleAt(id, b, i), 1.16, groundY, spb, led * on, i / COUPLES); }
  if (needGiants) { const roof = () => ROOF.y; const rowSt = styleAt(id, b, 0, true); rowSt.step = id === 'krakowiak' ? 1 : id === 'oberek' ? 1.5 : rowSt.step; poseCouple(GIANT, (q) => giants(id, q), id === 'pause' ? 165 : b, rowSt, ROOF.s, roof, spb, 1, 0); }
  if (needProcession) for (let i = 0; i < 4; i++) poseCouple(PROCESSION + i * 2, (q) => procession(q, i), b, { ...styleAt('polonez', Math.min(b, 116), i), step: 1 }, LAP.s, () => LAP.y, spb, 1, i / 4);
}
/** Rigid transforms the drones ride on: bone k of row RIG. Column vectors and origin. */
export function rig(k: number, X: V, Y: V, Z: V, o: V): void { write(RIG, k, X, Y, Z, o, 1); }
