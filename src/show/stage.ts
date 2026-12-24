import * as THREE from 'three';
import { U } from '../gl/shared';
import type { Lights } from '../gl/lights';
import type { Grade } from '../gl/pipeline';
import { C } from '../world/castle';
import { LOOK, PJ } from '../world/projection';
import { G } from '../world/ground';
import { S, setClock, T0 } from '../world/sky';
import { P, TREE_Y } from '../world/props';
import { FLOOR, TREE, type V3 } from '../world/site';
import { boneTex, D } from '../world/performers';
import { W } from '../world/crowd';
import { DRONE, type Drones, FORM, PARTS } from '../fx/drones';
import { CURVE, PAPER, SNOW } from '../fx/particles';
import { COUPLES, onSquare, pose, rig, ROOF } from './dance';
import { Rig } from './rig';
import { C3, lightPlot, starAt } from './cues';
import { clamp, type Clock, easeIO, lin, mix, pulse, smooth } from './score';

const TAU = Math.PI * 2, c = (k: string): V3 => C3[k]!, set = (u: THREE.Color, v: V3, k = 1): void => { u.setRGB(v[0] * k, v[1] * k, v[2] * k); };
/** Windows from low to high, left to right as the square sees them: the castle as a keyboard. */
const KEYBOARD = [23, 24, 25, 27, 15, 16, 17, 18, 0, 1, 2, 3, 4, 19, 20, 21, 22, 10, 5, 6, 7, 8, 9, 11, 12, 13, 14];
type Morph = [t0: number, t1: number, from: number, to: number];

/** The whole show as a function of time: give it a second, it sets every light, curtain and body on the square. */
export class Stage {
  readonly rig: Rig; readonly grade: Grade = { exposure: 1.6, bloom: 0.35, fade: 1, saturation: 1.05, haze: 1, lift: new THREE.Color(0, 0, 0) };
  private morphs: Morph[]; private waves: [number, number, number, V3][]; private volleys: number[]; readonly end: number;
  /** Where the drones are and what colour they throw on the town. */
  readonly glow = { p: new THREE.Vector3(), c: new THREE.Color(), k: 0 };
  /** Words from a visitor: seconds since they were sent up. The new words go to the other of two slots, so the old can turn into them. */
  write: { a: number } | null = null; private slot: number = FORM.text; private old: number = FORM.text2;
  /** Calm mode: no pulsing on the beat, slower beams. */
  calm = false;

  constructor(readonly clock: Clock, private lights: Lights, private lamps: V3[]) {
    const k = clock, K = (b: number) => k.time('kujawiak', b), R = (b: number) => k.time('krakowiak', b), O = (b: number) => k.time('oberek', b), Z = (b: number) => k.time('polonez', b), E = (b: number) => k.time('epilog', b), F = FORM;
    this.rig = new Rig(lightPlot(clock)); this.end = clock.s.duration;
    this.morphs = [[K(44), K(57), F.hands, F.giants], [R(-2), R(8), F.giants, F.maluch], [R(46), R(55), F.maluch, F.giants], [O(40), O(63), F.giants, F.vortex], [Z(2), Z(15), F.vortex, F.crown], [Z(53), Z(66), F.crown, F.procession], [Z(104), Z(116), F.procession, F.star], [E(-1.5), E(6), F.star, F.text]];
    this.waves = [...clock.s.bell.slice(0, 3).map(([t]): [number, number, number, V3] => [t, 95, 0.35, c('amber')]), [K(48), 70, 0.5, c('ice')], [R(52), 150, 1.1, c('gold')], [R(84), 150, 0.8, c('pink')], [O(90), 170, 1.1, c('red')], [Z(60), 110, 1.3, c('gold')], [Z(72), 95, 1.2, c('gold')], [Z(84), 110, 1.0, c('red')], [Z(96), 110, 1.0, c('gold')], [Z(120), 140, 1.4, c('white')], [Z(123), 140, 1.4, c('gold')]];
    this.volleys = [R(52), R(84), O(90), Z(60), Z(120)]; this.curves();
  }

  private nozzles = new Float32Array(0);
  /** When were the spark nozzles open? One row block per nozzle group, 30 samples a second. */
  private curves(): void {
    const n = 4, a = new Float32Array(1024 * 8 * n), k = this.clock, R = (b: number) => k.time('krakowiak', b), O = (b: number) => k.time('oberek', b), Z = (b: number) => k.time('polonez', b), E = (b: number) => k.time('epilog', b);
    const gate = (t: number, list: [number, number, number][]): number => list.reduce((m, [x, y, v]) => Math.max(m, t >= x && t < y ? v * Math.min(1, (t - x) * 6) : 0), 0);
    const fire: Record<number, [number, number, number][]> = {
      [CURVE.ring]: [[R(52), R(57), 1], [R(84), R(88), 0.9], [R(100), R(101.5), 1], [O(90), O(99), 1], [O(120), O(126), 0.8], [O(150), O(164.5), 0.75], [Z(60), Z(69), 0.95], [Z(84), Z(87), 0.7], [Z(120), Z(122), 0.95], [Z(123), Z(127), 1]],
      [CURVE.cornice]: [[Z(60), Z(71), 0.85], [Z(96), Z(105), 0.8], [Z(120), Z(127.5), 1]], [CURVE.tower]: [[R(52), R(56), 0.8], [O(90), O(102), 1], [O(144), O(164.5), 1], [Z(60), Z(66), 1], [Z(120), Z(128), 1]], [CURVE.water]: [[k.time('kujawiak', 2), k.time('pause', 0), 0.9], [Z(0), E(8), 0.9]] };
    for (let q = 0; q < n; q++) for (let i = 0; i < 8192; i++) a[q * 8192 + i] = gate(i / 30, fire[q]!);
    this.nozzles = a; const t = new THREE.DataTexture(a, 1024, 8 * n, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; U.uCurves.value = t;
  }

  /** New words for the sky; false if they draw nothing. */
  say(d: Drones, text: string): boolean { const next = this.slot === FORM.text ? FORM.text2 : FORM.text; if (!d.text(text, next)) return false; this.old = this.slot; this.slot = next; return true; }

  /** Section and beat at t; past the end the last section runs on. */
  where(t: number): { id: string; b: number } { const s = this.clock.at(t); return { id: s.id, b: this.clock.beat(s.id, t) }; }

  /** t: show time for the cues. live: a clock that never stops, for things that breathe while the show stands still. */
  update(t: number, live: number, started: boolean): void {
    const k = this.clock, s = k.at(t), id = s.id, b = k.beat(id, t), sc = k.s, T = (q: Parameters<Clock['time']>[0], x: number) => k.time(q, x), K = (x: number) => T('kujawiak', x), R = (x: number) => T('krakowiak', x), O = (x: number) => T('oberek', x), Z = (x: number) => T('polonez', x), E = (x: number) => T('epilog', x);
    const soft = this.calm ? 0.25 : 1, kick = pulse(sc.kick, t, 0.16) * soft, stomp = pulse(sc.stomp, t, 0.18) * soft, crash = pulse(sc.crash, t, 0.9) * soft, dead = t >= O(165) && t < Z(0), bar = Math.floor(b / s.bar) * s.bar, down = Math.exp(-(b - bar) * (id === 'oberek' ? 1.1 : 1.6)) * soft, lv = (stem: string) => k.env(stem, t);
    U.uTime.value = live; U.uShow.value = t;
    // --- sky and town
    setClock(T0 + 60e3 * lin(t, [[0, 0], [9.4, 7], [55, 31], [103, 50], [149, 66], [238, 90], [257, 96]])); S.uStars.value = smooth(1, 26, t) * (1 + 9 * smooth(O(165) + 0.05, O(165) + 1.3, t) * smooth(Z(3), Z(0), t));
    const lit = started ? smooth(0.15, 1.6, t) : 0, starHit = pulse([O(165) + 1.15, O(165) + 1.9], t, 0.7), glowStar = 0.3 + lit * 1.0 + (started ? 2.6 * Math.exp(-Math.max(0, t - 0.5) / 0.9) * smooth(0.1, 0.5, t) : 0) + starHit * 3.2 + 1.6 * smooth(Z(104), Z(120), t) * smooth(E(12), E(4), t) + (this.calm ? 0 : lv('star') * 0.8); S.uStarGlow.value = glowStar;
    const L0 = lin(t, [[1.875, -30], [3.5, 80], [4.375, 80], [6.0, 330], [6.875, 330], [9.6, 3600]]), L1 = lin(t, [[Z(105), -30], [Z(112), 260], [Z(124), 3600]]); U.uLampR.value.set(t < Z(125) ? L0 : -100, L1); U.uLamps.value = 1;
    U.uCityLit.value = lin(t, [[0, 0.3], [55, 0.46], [150, 0.55], [Z(60), 0.62], [Z(108), 0.8], [Z(125), 0.9]]);
    { let w = -1; this.waves.forEach((q, i) => { if (q[0] <= t && (w < 0 || q[0] > this.waves[w]![0])) w = i; }); if (w >= 0) { const [t0, sp, st, col] = this.waves[w]!, a = t - t0; U.uWave.value.set(a * sp, 26 + a * sp * 0.16, st * Math.exp(-a / 3.6), 0); set(U.uWaveCol.value, col); } else U.uWave.value.z = 0; }
    // --- castle: floodlight, windows, projection
    const flood = id === 'prolog' ? 0.42 * (started ? smooth(7.4, 2.4, t) : 1) : id === 'epilog' ? mix(0.12, 0.34, smooth(0, 8, b)) : id === 'polonez' ? 0.05 + 0.16 * smooth(0, 9, b) * smooth(16, 12, b) + 0.12 * smooth(108, 118, b) + crash * 0.12 : id === 'oberek' ? 0.05 + 0.05 * down : 0.05;
    const fcol = id === 'prolog' || id === 'epilog' ? ([1, 0.68, 0.38] as V3) : id === 'kujawiak' ? c('blue') : id === 'krakowiak' ? c('pink') : id === 'polonez' ? c('gold') : c('red'); set(C.uUp.value, fcol, dead ? 0 : flood); set(C.uUpTop.value, id === 'polonez' ? c('crimson') : fcol, dead ? 0 : flood * (id === 'polonez' ? 2.4 : 1.3));
    this.windows(t, id, b, dead);
    const w = PJ.uPj.value; w.fill(0); let on = 1, ph = b, g = 1, spin = 0, beat = kick, A = c('blue'), B = c('gold'), Q = c('white');
    if (id === 'prolog') on = 0;
    else if (id === 'kujawiak') { const wv = smooth(24, 30, b); w[LOOK.outline] = mix(1.15, 0.35, wv) * smooth(-0.5, 2, b); w[LOOK.weave] = 0.95 * smooth(23.5, 25, b); g = b < 24 ? b / 20 : clamp((b - 23) / 21); ph = b * 0.5; beat = down * 0.5; on = smooth(72.6, 69.5, b); if (b < 24) { B = [1, 0.62, 0.24]; } else B = [1, 0.6, 0.2]; }
    else if (id === 'krakowiak') {
      const pop = (x: number) => easeIO((b - x) / 1.2); beat = Math.max(stomp * 0.8, kick);
      if (b < 4) { w[LOOK.cutout] = 1; const n = Math.floor(b); g = 0.25 * n + 0.25 * easeIO((b - n) * 2.5); on = 0.55 + 0.7 * Math.exp(-(b - n) * 1.8); A = c('red'); }
      else if (b < 20) { w[LOOK.cutout] = 1.1; spin = b * 0.12; A = [[0.1, 0.1, 0.8], [0.8, 0.05, 0.1]][Math.floor((b - 4) / 8) % 2] as V3; }
      else if (b < 36) w[LOOK.skirt] = 0.95; else if (b < 52) { const bricks = b >= 44; w[bricks ? LOOK.bricks : LOOK.cutout] = 1.05; spin = -b * 0.16; A = bricks ? c('red') : [0.02, 0.4, 0.12]; B = c('gold'); Q = c('white'); on = b > 51.75 ? 0.05 : 1; g = b < 44 ? pop(36) : 1; }
      else if (b < 68) w[LOOK.skirt] = 1.15; else if (b < 84) { w[LOOK.cutout] = 1.2; spin = b * 0.26; A = [[0.8, 0.05, 0.1], [0.1, 0.1, 0.8]][Math.floor((b - 68) / 4) % 2] as V3; g = 0.6 + 0.4 * pop(68); }
      else { const sk = Math.floor((b - 84) / 4) % 2 === 0; w[sk ? LOOK.skirt : LOOK.cutout] = 1.2; spin = b * 0.26; A = c('red'); if (b > 100) on = 1.5 * Math.exp(-(b - 100) * 0.9); } }
    else if (id === 'oberek') { const turn = b < 90 ? b / 12 : 7.5 + (b - 90) / 8; spin = turn; A = c('crimson'); B = c('gold'); Q = c('white'); ph = b; beat = down * 0.9; if (b < 12) { w[LOOK.ripple] = 1; w[LOOK.outline] = 0.25; A = c('red'); B = c('red'); Q = c('amber'); } else { const alt = b < 90 && Math.floor((b - 12) / 24) % 2 === 1; w[LOOK.whirl] = alt ? 0.55 : 1.05; if (alt) { w[LOOK.ripple] = 0.9; B = c('gold'); Q = c('red'); } if (b >= 90) { w[LOOK.whirl] = 1.3; if (Math.floor((b - 90) / 24) % 2 === 1) A = c('blue'); } } }
    else if (dead) on = 0;
    else if (id === 'polonez') { A = c('crimson'); B = c('gold'); Q = c('white'); ph = b; beat = down * 0.6;
      if (b < 13) { w[LOOK.outline] = 1.2; g = b / 11; } else if (b < 36) { w[LOOK.sash] = 0.95 * smooth(12.5, 16, b) * smooth(36.5, 34.5, b); w[LOOK.outline] = 1.2 * smooth(16, 12.5, b); } else if (b < 48) { w[LOOK.glass] = 0.42 * smooth(35.5, 38, b); w[LOOK.outline] = 0.3; } else if (b < 60) { w[LOOK.sash] = 1.0 * smooth(47.5, 50, b); w[LOOK.glass] = 0.42 * smooth(50, 47.5, b); on = 1 + 0.25 * smooth(52, 60, b); }
      else if (b < 84) w[LOOK.glass] = 1.35; else if (b < 96) { w[LOOK.sash] = 1.15; w[LOOK.outline] = 0.4; } else if (b < 108) w[LOOK.glass] = 1.35; else { w[LOOK.glass] = 1.2 * smooth(116, 109, b); w[LOOK.outline] = 1.5 * smooth(108, 115, b); on = 1 + crash * 0.8; } }
    else { w[LOOK.snow] = 0.85 * smooth(0, 5, b); w[LOOK.outline] = 1.2 * smooth(3, 0, b) + 0.22; A = c('blue'); B = c('gold'); ph = b; beat = 0; }
    PJ.uPjOn.value = on; PJ.uPt.value.set(ph, beat, clamp(g), spin); set(PJ.uCa.value, A); set(PJ.uCb.value, B); set(PJ.uCc.value, Q);
    // --- tree, fairy lights, paving
    const fill = started ? 1.12 * easeIO((t - 7.2) / 2.3) : 0; P.uTree.value.set(fill, dead ? 0 : id === 'kujawiak' ? mix(1, 0.5, smooth(1, 8, b)) : id === 'prolog' ? 1 : 0.72, id === 'krakowiak' ? 1 : id === 'oberek' ? 1.4 : id === 'polonez' ? (b > 60 ? 3 : 1) : 0, dead ? 0 : smooth(9.0, 9.7, t)); P.uPt2.value = id === 'krakowiak' ? b * 0.5 : b / 3;
    const [ta, tb] = id === 'krakowiak' ? [c('gold'), c('pink')] : id === 'oberek' ? [c('amber'), c('red')] : id === 'polonez' ? [[1, 0.66, 0.3] as V3, c('red')] : [[1, 0.72, 0.42] as V3, [0.75, 0.85, 1] as V3]; set(P.uTreeA.value, ta); set(P.uTreeB.value, tb);
    P.uFairy.value = dead ? 0 : lin(t, [[4, 1], [7, 0.12], [R(0), 0.12], [R(4), 0.6], [O(0), 0.6], [O(10), 0.35], [Z(0), 0.2], [Z(60), 0.7], [E(0), 0.9]]); P.uSign.value = dead ? 0 : started ? lin(t, [[4, 1], [7, 0.25], [R(0), 0.35], [Z(110), 0.6], [E(4), 1]]) : 1;
    const ring = dead ? 0 : id === 'prolog' ? 0 : id === 'kujawiak' ? 0.10 + 0.22 * smooth(18, 30, b) : id === 'krakowiak' ? 0.5 + 0.35 * beat : id === 'oberek' ? 0.45 + 0.4 * down : id === 'polonez' ? mix(0.2, 0.55, smooth(12, 60, b)) + 0.25 * down : 0.16 * smooth(12, 4, b);
    G.uRing.value.set(ring, dead ? 0 : id === 'krakowiak' ? 0.35 : id === 'oberek' ? 0.4 : id === 'polonez' ? 0.4 : id === 'kujawiak' ? 0.16 : 0.1, 0, this.calm ? 0.15 : id === 'oberek' ? 1.4 : id === 'krakowiak' ? 0.8 : 0.3);
    const [ra, rb] = id === 'kujawiak' ? [c('gold'), c('blue')] : id === 'krakowiak' ? [c('red'), c('gold')] : id === 'oberek' ? [c('red'), c('amber')] : [c('gold'), c('crimson')]; set(G.uRingA.value, ra); set(G.uRingB.value, rb);
    const snow = lin(t, [[Z(100), 0], [Z(119.9), 0.15], [Z(120), 0.55], [E(2), 1]]); SNOW.uSnow.value = snow; G.uSnowCover.value = lin(t, [[Z(104), 0], [E(0), 0.12], [this.end, 0.72]]); C.uSnowRoof.value = lin(t, [[Z(104), 0.35], [this.end, 0.95]]); G.uWet.value = 1 - 0.35 * G.uSnowCover.value;
    // --- people
    const cand = started ? lin(t, [[K(0), 0], [K(23), 1.1]]) : 0, dimC = id === 'krakowiak' ? 0.45 : id === 'oberek' ? 0.32 : id === 'polonez' ? mix(0.8, 0.55, smooth(56, 60, b)) : 1; W.uCandleLit.value = clamp(cand) * dimC;
    const arms = id === 'krakowiak' ? 0.9 * smooth(50, 53, b) * smooth(102, 100.5, b) : id === 'oberek' ? 0.95 * smooth(87, 91, b) : dead ? 0.95 * smooth(1.8, 0.4, t - O(165)) : id === 'polonez' ? 0.75 * smooth(59, 62, b) * smooth(82, 78, b) + 0.9 * smooth(118, 120.5, b) : 0.5 * smooth(2, 0, b) * (id === 'epilog' ? 1 : 0), jump = (id === 'krakowiak' ? 0.9 * smooth(51, 53, b) * smooth(101, 100, b) : id === 'oberek' ? 0.75 * smooth(89, 91, b) : 0) * soft;
    W.uCr.value.set(cand, dimC, arms, jump); W.uBeatC.value = id === 'krakowiak' ? b : id === 'oberek' ? b / 3 + 200 : id === 'polonez' ? b / 1.5 + 400 : b / 1.5;
    const band = dead || id === 'prolog' || id === 'kujawiak' ? 0 : id === 'krakowiak' ? 0.85 * smooth(3, 5, b) + 0.5 * kick : id === 'oberek' ? 0.75 + 0.4 * down : id === 'polonez' ? 0.35 * smooth(2, 12, b) + 0.5 * smooth(58, 61, b) : 0.55 * smooth(8, 0, b), pat = id === 'krakowiak' ? (b < 20 ? 4 : b < 36 ? 1 : b < 52 ? 0 : b < 68 ? 4 : b < 84 ? 1 : 3) : id === 'oberek' ? (b < 90 ? 2 : 3) : id === 'polonez' ? (b < 60 ? 0 : b < 84 ? 2 : 0) : 0;
    W.uBand.value.set(band * (this.calm ? 0.7 : 1), this.calm ? 0 : pat, id === 'krakowiak' ? (pat === 0 ? b * 0.5 : b) : id === 'oberek' ? b / 3 : b / 6, 0); const [ba, bb] = id === 'krakowiak' ? (b < 36 ? [c('red'), c('white')] : b < 68 ? [c('gold'), c('blue')] : [c('pink'), c('green')]) : id === 'oberek' ? [c('red'), c('gold')] : [c('gold'), c('crimson')]; set(W.uBa.value, ba); set(W.uBb.value, bb);
    const ledK = dead ? 0 : id === 'polonez' ? lin(b, [[0, 0.25], [4, 0.8]]) : id === 'epilog' ? 0.75 : 1, [la, lb, lc] = id === 'kujawiak' ? [c('ice'), c('gold'), c('white')] : id === 'krakowiak' ? [c('red'), c('gold'), c('white')] : id === 'oberek' ? [c('red'), c('gold'), c('white')] : [c('gold'), c('red'), c('white')]; D.uLed.value = 1; set(D.uLa.value, la); set(D.uLb.value, lb); set(D.uLc.value, lc); D.uBeatP.value = b; D.uDress.value = id === 'prolog' || id === 'kujawiak' ? 0 : id === 'krakowiak' ? 1 : id === 'polonez' || id === 'epilog' ? 3 : 2; D.uCoat.value = D.uDress.value === 3 ? 0.68 : 0.34;
    // --- drones
    const giants = (t > K(43) && t < R(9)) || (t > R(45) && t < O(64)), proc = t > Z(52) && t < Z(117); pose(k, t, ledK, giants, proc); this.parts(t, live, id, b); boneTex.needsUpdate = true;
    { let m = this.morphs[0]!; for (const q of this.morphs) if (t >= q[0]) m = q; let x = clamp((t - m[0]) / (m[1] - m[0])), from = m[2], to = m[3] === FORM.text ? this.slot : m[3]; let lvl = t < K(43.5) || dead ? 0 : id === 'kujawiak' ? smooth(43.5, 45, b) * smooth(73, 70, b) + (b > 70 ? 0.4 * smooth(70, 72, b) : 0) : t < Z(0) ? 1 : id === 'polonez' ? smooth(1.5, 9, b) * mix(1, 0.55, smooth(35, 38, b) * smooth(50, 46, b)) : 1;
      const w = this.write; if (w) { const main = x > 0.5 ? to : from; if (w.a < 12.5) { from = main === this.slot ? this.old : main; to = this.slot; x = clamp(w.a / 3.6); lvl = Math.max(lvl, smooth(0, 1, w.a)); } else { from = this.slot; to = main; x = clamp((w.a - 12.5) / 3.4); lvl = Math.max(lvl, smooth(16, 14.4, w.a)); } }
      DRONE.uFa.value = from; DRONE.uFb.value = to; DRONE.uMix.value = x; const bright = (f: number) => (f === this.slot || f === this.old ? 0.25 : f === FORM.procession ? 0.95 : 0.7);
      DRONE.uDr.value.set(lvl * mix(bright(from), bright(to), x), 0.35 * (id === 'oberek' ? down : kick) + crash * 0.5, id === 'epilog' ? 0.25 : 0.12, id === 'polonez' && b > 60 ? 0.25 : id === 'oberek' ? 0.4 : 0.1); DRONE.uTint.value.set(1, 0.8, 0.4, id === 'polonez' && b < 60 ? 0.25 : 0); this.drones(id, b, lvl); }
    this.volley(t);
    // --- lamps with a body: street globes, tree, dancers, sparks, drones
    const l = this.lights, words = this.write ? smooth(0.3, 2.5, this.write.a) * smooth(14.6, 12.6, this.write.a) : 0; l.begin(); this.rig.update(t, (from, q) => k.beat(k.at(from).id, q), l, (this.calm ? 0.8 : 1) * (1 - 0.72 * words)); // the beams bow to a visitor's words
    for (const [x, y, z] of this.lamps) { const d = Math.hypot(x - 5, z - 60), off = smooth(U.uLampR.value.x + 12, U.uLampR.value.x - 12, d) * (1 - smooth(L1 + 12, L1 - 12, d)), q = 9 * mix(1, 0.04, off); l.point(x, y + 4.46, z, 13, 0.35, q, q * 0.56, q * 0.22, 0.014, 1); }
    if (fill > 0 && !dead) for (const [i, h] of [3.5, 7.5, 11.5].entries()) { const q = 5 * smooth(0.1 + i * 0.25, 0.4 + i * 0.25, fill) * P.uTree.value.y; l.point(TREE.x, TREE_Y + h, TREE.z, 15, 2.2, mix(ta[0], tb[0], 0.3) * q, mix(ta[1], tb[1], 0.3) * q, mix(ta[2], tb[2], 0.3) * q, 0.05, 1); }
    if (!dead && id !== 'prolog') for (let i = 0; i < COUPLES; i++) { const o = onSquare(id, b, i), v = bonesLed(i), q = v * (id === 'kujawiak' ? 0.8 : 1.1), col = [la, lb, lc][i % 3]!; if (q > 0.02) l.point(o.x, 0.55, o.z, 4.2, 0.5, (col[0] + 0.25) * q, (col[1] + 0.2) * q, (col[2] + 0.15) * q, 0.05, 1); }
    for (const [i, x, y, z, r, q] of [[CURVE.ring, FLOOR.x - 9, 1.8, FLOOR.z, 16, 18], [CURVE.ring, FLOOR.x + 9, 1.8, FLOOR.z, 16, 18], [CURVE.cornice, 5, 14, 46, 26, 34], [CURVE.cornice, 14, 14, 48, 26, 34], [CURVE.tower, -6.2, 35, 53, 22, 40]] as [number, number, number, number, number, number][]) { const v = this.curve(i, t - 0.25); if (v > 0.01) l.point(x, y, z, r, 3, q * v, q * v * 0.62, q * v * 0.24, 0.012, 1); }
    if (this.glow.k > 0.01) { const q = this.glow, a = q.k; l.point(q.p.x, q.p.y, q.p.z, 95, 9, q.c.r * a, q.c.g * a, q.c.b * a, 0.007, 0.6); }
    const cl = clamp(cand) * dimC; if (cl > 0.02) for (const [x, z] of [[-13, -8], [-8, 24], [8, 26], [19, -6], [2, -18]] as const) l.point(x, 3.2, z, 17, 4, 5.5 * cl, 2.6 * cl, 0.8 * cl, 0.05, 1);
    l.end();
    // --- soft light everything gets from the show, and the picture
    const amb = dead ? 0 : id === 'prolog' ? 0 : id === 'kujawiak' ? 0.012 + 0.022 * smooth(24, 50, b) : id === 'krakowiak' ? 0.05 + 0.03 * kick : id === 'oberek' ? 0.05 + 0.03 * down : id === 'polonez' ? 0.04 + 0.05 * smooth(58, 61, b) : 0.03, ac = id === 'kujawiak' ? ([0.35, 0.5, 1] as V3) : id === 'krakowiak' ? ([1, 0.55, 0.4] as V3) : id === 'oberek' ? ([1, 0.28, 0.14] as V3) : ([1, 0.66, 0.36] as V3);
    set(U.uGlow.value, ac, amb); set(S.uSkyTint.value, ac, amb * 1.4); set(SNOW.uSnowCol.value, [0.5, 0.56, 0.68]);
    const e = this.grade; e.exposure = lin(t, [[0, 1.75], [K(0), 1.8], [K(48), 1.6], [R(0), 1.45], [O(0), 1.4], [O(165), 1.4], [O(165) + 0.4, 2.3], [Z(0), 1.9], [Z(56), 1.55], [Z(62), 1.35], [Z(120), 1.35], [E(4), 1.6]]); e.haze = id === 'prolog' ? 0.7 : id === 'kujawiak' ? 0.95 : id === 'oberek' ? 1.15 : 1; e.bloom = 0.24; e.saturation = 1.06; e.fade = 1;
  }

  private curve(i: number, t: number): number { return this.nozzles[i * 8192 + Math.floor(clamp(t * 30, 0, 8191))]!; }
  private volley(t: number): void { let k = -1; this.volleys.forEach((v, i) => { if (v <= t) k = i; }); PAPER.uShot.value.set(k < 0 ? 1e3 : t - this.volleys[k]!, k + 1); }

  /** Notes of the melody light the windows, low notes low on the wall. */
  private windows(t: number, id: string, b: number, dead: boolean): void {
    const w = C.uWin.value, m = this.clock.s.melody, room = dead ? 0 : id === 'prolog' ? 0.5 * smooth(8.5, 6, t) : id === 'epilog' ? 0.2 + 0.5 * smooth(0, 6, b) : id === 'kujawiak' ? 0.03 : 0.02; w.fill(room); if (dead) { set(C.uWinCol.value, c('gold')); return; }
    const amp = id === 'kujawiak' ? (b < 24 ? 1.9 : 1.1) : id === 'polonez' ? 1.5 : 1.2; let lo = 0, hi = m.length; while (lo < hi) { const q = (lo + hi) >> 1; if (m[q]![0] <= t) lo = q + 1; else hi = q; }
    for (let i = lo - 1; i >= 0 && i > lo - 14; i--) { const [t0, d, p] = m[i]!, a = t - t0, v = Math.min(1, a / 0.03) * Math.exp(-a / (0.18 + d * 0.8)); if (v < 0.02) continue; const x = clamp((p - 61) / 30) * (KEYBOARD.length - 1), q = KEYBOARD[Math.round(x)]!; w[q] = Math.max(w[q]!, amp * v); }
    if (id === 'polonez') { const gate = smooth(-0.5, 5, b) * smooth(40, 24, b); w[26] = Math.max(w[26]!, 2.4 * gate); w[25] = Math.max(w[25]!, 1.1 * gate); w[27] = Math.max(w[27]!, 1.1 * gate); }
    set(C.uWinCol.value, id === 'kujawiak' ? [1, 0.7, 0.36] : id === 'krakowiak' ? [1, 0.78, 0.4] : id === 'oberek' ? [1, 0.45, 0.14] : [1, 0.68, 0.32]);
  }

  /** Rigid things the drones ride on. */
  private parts(t: number, live: number, id: string, b: number): void {
    const place = (k: number, yaw: number, sc: number, o: V3, pitch = 0) => { const cy = Math.cos(yaw) * sc, sy = Math.sin(yaw) * sc, cp = Math.cos(pitch), sp = Math.sin(pitch); rig(k, [cy * cp, sc * sp, -sy * cp], [-cy * sp, sc * cp, sy * sp], [sy, 0, cy], o); };
    if (id === 'krakowiak' || id === 'kujawiak') { const q = this.car(b), n = this.car(b + 0.15), yaw = Math.atan2(-(n[2] - q[2]), n[0] - q[0]), pitch = clamp((n[1] - q[1]) / Math.hypot(n[0] - q[0], n[2] - q[2]), -0.3, 0.3) * 0.7, sc = 12, fx = Math.cos(yaw), fz = -Math.sin(yaw); place(PARTS.car, yaw, sc, q, pitch); const roll = -(b * 7.4); for (const [k, x] of [[PARTS.front, 0.93], [PARTS.rear, -0.93]] as const) { const o: V3 = [q[0] + fx * x * sc, q[1] + 0.33 * sc + x * sc * Math.sin(pitch), q[2] + fz * x * sc], cr = Math.cos(roll) * sc, sr = Math.sin(roll) * sc; rig(k, [fx * cr, sr, fz * cr], [-fx * sr, cr, -fz * sr], [-fz * sc, 0, fx * sc], o); } }
    if (id === 'oberek' || id === 'pause' || id === 'polonez') { const q = id === 'oberek' ? b : 165, turn = q < 90 ? q / 26 : 3.462 + (q - 90) / 21, gr = 0.62 + 0.5 * smooth(60, 110, q) + 0.05 * Math.sin(q * 0.5); const a = -turn * TAU, tilt = 0.24 * Math.sin(q * 0.05), cx = Math.cos(a) * gr, sx = Math.sin(a) * gr; rig(PARTS.vortex, [cx, sx * tilt, -sx], [0, gr, 0], [sx, cx * tilt, cx], [5, 46, 66]); const cr = b * 0.045; if (id === 'polonez') place(PARTS.crown, cr, 1.0, [4, 33 + 1.2 * Math.sin(b * 0.35), 76]); }
    place(PARTS.star, 0.0 + 0.12 * Math.sin(live * 0.3), 1.0, starAt()); place(PARTS.text, 0, 1, [4.5, 46.5 + 0.6 * Math.sin(live * 0.5), 74]);
  }
  /** The Maluch drives a figure round the castle and hops with the drum. */
  car(b: number): V3 { const q = clamp(b, 0, 56), a = -0.5 * Math.PI + 1.15 - ((q - 4) / 44) * TAU, hop = 2 * Math.abs(Math.sin((b * Math.PI) / 2)) * smooth(3, 6, b); return [5 + Math.cos(a) * 34, 31 + 5 * (0.5 - 0.5 * Math.sin(a)) + hop, 74 + Math.sin(a) * 27]; }

  private drones(id: string, b: number, lvl: number): void {
    const g = this.glow, f = DRONE.uFb.value, x = DRONE.uMix.value; let p: V3 = [ROOF.x, 46, 78], col: V3 = [1, 0.62, 0.5], k = 500;
    if (f === FORM.maluch || (f === FORM.giants && id === 'krakowiak' && x < 0.5)) { p = this.car(b); p = [p[0], p[1] + 8, p[2]]; col = [1, 0.18, 0.14]; } else if (f === FORM.vortex) { p = [5, 46, 66]; col = [1, 0.32, 0.16]; k = 700; } else if (f === FORM.crown) { p = [4, 40, 74]; col = [1, 0.62, 0.26]; } else if (f === FORM.procession) { p = [5, 40, 60]; col = [1, 0.5, 0.36]; k = 450; } else if (f === FORM.star) { p = [4, 60, 50]; col = [1, 0.85, 0.62]; k = 900; } else if (f === FORM.text || f === FORM.text2) { p = [4.5, 46, 70]; col = [1, 0.84, 0.66]; k = 300; }
    g.p.set(...p); g.c.setRGB(...col); g.k = k * lvl * (f === FORM.giants && id === 'kujawiak' ? x : 1) * (1 + 0.4 * DRONE.uDr.value.y);
  }
}
import { bones, BONE, COLS } from './dance';
const bonesLed = (i: number): number => bones[(i * 2 * COLS + BONE.skirt * 3) * 4 + 4]!;
