import * as THREE from 'three';
import { mulberry, reflected, spriteMaterial } from '../gl/shared';
import { BONE, GIANT, PROCESSION, RIG } from '../show/dance';
import { D, DANCER, PART, person, SOFT, type BodyMesh } from '../world/performers';
import type { V3 } from '../world/site';

/**
 * 3,072 drones. A formation is a list of targets: a fixed point, or a point on a dancer's body or on a rigid part, so the same
 * poses that move the couples on the square move the giants in the sky. The shader blends each drone between two formations.
 */
export const N = 3072;
export const FORM = { hands: 0, giants: 1, maluch: 2, star: 3, procession: 4, text: 5, vortex: 6, crown: 7, text2: 8 } as const;
const F = 9;
/** Rigid parts: car body, front and rear wheels, star, vortex, crown. */
export const PARTS = { car: 0, front: 1, rear: 2, star: 3, vortex: 4, crown: 5, text: 6 } as const;
const data = new Float32Array(N * F * 2 * 4), tex = new THREE.DataTexture(data, N, F * 2, THREE.RGBAFormat, THREE.FloatType);
type Dot = { p: V3; row: number; bone: number; c: V3; s: number };
const HEX: Record<string, V3> = { red: [1, 0.03, 0.05], gold: [1, 0.58, 0.1], white: [1, 0.9, 0.76], blue: [0.07, 0.2, 1], green: [0.04, 0.85, 0.22], pink: [1, 0.13, 0.42], skin: [1, 0.62, 0.36], ice: [0.55, 0.78, 1], amber: [1, 0.4, 0.05], black: [0, 0, 0] };
const c = (k: string): V3 => HEX[k]!;

/** Even cover of a set of candidates: keep picking the point farthest from everything picked so far. */
function spread(q: Dot[], n: number, world: (d: Dot) => V3): Dot[] {
  if (q.length <= n) return q; const P = q.map(world), d = new Float32Array(q.length).fill(1e9), out: Dot[] = []; let i = 0;
  for (let k = 0; k < n; k++) { out.push(q[i]!); const a = P[i]!; let m = -1, b = 0; for (let j = 0; j < q.length; j++) { const e = P[j]!, w = (e[0] - a[0]) ** 2 + (e[1] - a[1]) ** 2 + (e[2] - a[2]) ** 2; if (w < d[j]!) d[j] = w; if (d[j]! > m) { m = d[j]!; b = j; } } i = b; } return out;
}
/** Rest pose, only to judge distances. */
const REST: Record<number, V3> = { [BONE.pelvis]: [0, 0.9, 0], [BONE.chest]: [0, 1.02, 0], [BONE.head]: [0, 1.44, 0], [BONE.lua]: [0.3, 1.37, 0], [BONE.lfa]: [0.42, 1.1, 0], [BONE.rua]: [-0.3, 1.37, 0], [BONE.rfa]: [-0.42, 1.1, 0], [BONE.lth]: [0.12, 0.86, 0], [BONE.lsh]: [0.12, 0.43, 0], [BONE.lft]: [0.12, 0.07, 0], [BONE.rth]: [-0.12, 0.86, 0], [BONE.rsh]: [-0.12, 0.43, 0], [BONE.rft]: [-0.12, 0.07, 0] };
function bodyDots(woman: boolean, row: number, n: number, hoops: number[], r: () => number): Dot[] {
  const m: BodyMesh = person(woman), cand: Dot[] = [], colour = (part: number, u: number, v: number): [V3, number] => {
    switch (part) {
      case PART.skin: return [c('skin'), 0.8]; case PART.hair: return [c('amber'), 0.45]; case PART.shirt: return [c('white'), 0.9]; case PART.vest: return [woman ? c('green') : c('blue'), 1.15]; case PART.belt: return [c('gold'), 1.2];
      case PART.trousers: return [Math.floor(u * 8) % 2 ? c('white') : c('red'), 1]; case PART.boots: return [woman ? c('red') : c('gold'), 1]; case PART.hat: return [v < 0.4 ? c('white') : c('red'), 1.3]; case PART.wreath: return [[c('red'), c('gold'), c('pink'), c('white')][Math.floor(u * 12) % 4]!, 1.4]; case PART.beads: return [c('red'), 1.3]; case PART.feather: return [c('green'), 1.4]; default: return [c('white'), 1]; } };
  let area = 0; const tris: [number, number][] = []; for (let i = 0; i < m.ix.length; i += 3) { const a = m.ix[i]!, b = m.b[a]!; if (b >= 20 || (woman && b === BONE.pelvis) || (woman && (b === BONE.lth || b === BONE.rth))) continue; const P = [0, 1, 2].map((k) => { const j = m.ix[i + k]!; return new THREE.Vector3(m.p[j * 3], m.p[j * 3 + 1], m.p[j * 3 + 2]); }), s = P[1]!.sub(P[0]!).cross(P[2]!.sub(P[0]!)).length() / 2, part = m.u[a * 3 + 2]!; area += s * (part === PART.skin || part === PART.hat || part === PART.wreath || part === PART.feather ? 1.8 : 1); tris.push([area, i]); }
  const soft: Dot[] = []; const cols = ['red', 'gold', 'white', 'green', 'red', 'blue', 'pink'];
  if (woman) { hoops.forEach((k, h) => { const v = (h + 1.2) / (hoops.length + 0.2); for (let i = 0; i < k; i++) soft.push({ p: [((i + (h % 2) * 0.5) / k) * Math.PI * 2, v, 0], row, bone: SOFT.skirt, c: c(cols[(hoops.length - 1 - h) % 7]!), s: h === hoops.length - 1 ? 1.25 : 0.95 }); });
    const ribs = Math.round(n * 0.09), nr = 5; for (let q = 0; q < nr; q++) for (let j = 0; j < ribs / nr; j++) soft.push({ p: [q, (j + 0.8) / (ribs / nr), 0], row, bone: SOFT.ribbon, c: c(['red', 'gold', 'blue', 'green', 'pink'][q]!), s: 1 }); }
  else { const k = Math.round(n * 0.1); for (const v of [1, 0.55]) for (let i = 0; i < k; i++) soft.push({ p: [((i + 0.5) / k) * Math.PI * 2, v, 0], row, bone: SOFT.coat, c: v === 1 ? c('gold') : c('blue'), s: 1.1 }); }
  const want = n - soft.length; for (let k = 0; k < Math.min(9000, want * 9); k++) { const x = r() * area; let lo = 0, hi = tris.length - 1; while (lo < hi) { const q = (lo + hi) >> 1; if (tris[q]![0] < x) lo = q + 1; else hi = q; } const i = tris[lo]![1]; let a = r(), b = r(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const j = [0, 1, 2].map((q) => m.ix[i + q]!), w = [1 - a - b, a, b], pt = [0, 1, 2].map((q) => w[0]! * m.p[j[0]! * 3 + q]! + w[1]! * m.p[j[1]! * 3 + q]! + w[2]! * m.p[j[2]! * 3 + q]!) as V3, [cc, s] = colour(m.u[j[0]! * 3 + 2]!, m.u[j[0]! * 3]!, m.u[j[0]! * 3 + 1]!); cand.push({ p: pt, row, bone: m.b[j[0]!]!, c: cc, s }); }
  return [...soft, ...spread(cand, want, (d) => { const o = REST[d.bone]!; return [o[0] + d.p[0], o[1] + d.p[1], o[2] + d.p[2]]; })];
}

/** Fiat 126p, "Maluch", in metres: x forward, y up, z to its left. */
function maluch(): Dot[] {
  const out: Dot[] = [], prof: [number, number, number][] = [[1.5, 0.36, 0.62], [1.53, 0.6, 0.64], [1.47, 0.78, 0.62], [1.05, 0.86, 0.6], [0.74, 0.91, 0.58], [0.5, 1.1, 0.53], [0.26, 1.28, 0.49], [-0.1, 1.33, 0.48], [-0.5, 1.33, 0.48], [-0.78, 1.24, 0.5], [-1.02, 1.04, 0.54], [-1.24, 0.87, 0.58], [-1.45, 0.82, 0.6], [-1.53, 0.66, 0.62], [-1.5, 0.36, 0.62]];
  const add = (x: number, y: number, z: number, k: string, s = 1, bone: number = PARTS.car) => out.push({ p: [x, y, z], row: RIG, bone, c: c(k), s }), H = 0.7; const seg = (pts: [number, number, number][], step: number, k: string, s = 1) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i]!, b = pts[i + 1]!, n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / step)); for (let q = 0; q < n; q++) { const f = q / n; add(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, k, s); } } };
  for (const g of [1, -1]) {
    seg(prof.map(([x, y, w]): V3 => [x, y, w * g]), 0.062, 'red', 1.15); seg([[-1.5, 0.36, 0.64 * g], [-1.22, 0.36, H * g]], 0.07, 'red'); seg([[-0.62, 0.34, H * g], [0.6, 0.34, H * g]], 0.07, 'red'); seg([[1.24, 0.36, H * g], [1.5, 0.36, 0.64 * g]], 0.07, 'red');
    for (const wx of [0.93, -0.93]) for (let i = 0; i < 13; i++) { const a = (i / 12) * Math.PI; add(wx + Math.cos(a) * 0.33, 0.33 + Math.sin(a) * 0.33, H * g, 'red'); }
    for (let y = 0.44; y < 0.86; y += 0.105) for (let x = -1.42; x <= 1.42; x += 0.105) { if (Math.hypot(x - 0.93, y - 0.33) < 0.37 || Math.hypot(x + 0.93, y - 0.33) < 0.37) continue; add(x, y, (H + 0.02) * g, 'red', 0.62); }
    seg([[0.58, 0.93, 0.62 * g], [0.24, 1.21, 0.53 * g], [-0.14, 1.24, 0.53 * g], [-0.14, 0.93, 0.62 * g], [0.58, 0.93, 0.62 * g]], 0.052, 'ice', 1.05); seg([[-0.22, 0.93, 0.62 * g], [-0.22, 1.24, 0.53 * g], [-0.6, 1.23, 0.53 * g], [-0.92, 0.95, 0.61 * g], [-0.22, 0.93, 0.62 * g]], 0.052, 'ice', 1.05); seg([[-0.18, 0.9, H * g], [-0.18, 0.4, H * g]], 0.07, 'gold', 0.8);
    for (const [wx, b] of [[0.93, PARTS.front], [-0.93, PARTS.rear]] as const) { void wx; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; add(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.68 * g, 'white', 0.85, b); } for (let q = 0; q < 5; q++) for (const l of [0.07, 0.14, 0.2]) { const a = (q / 5) * Math.PI * 2; add(Math.cos(a) * l, Math.sin(a) * l, 0.69 * g, 'gold', 1, b); } }
    for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2; add(1.55, 0.62 + Math.sin(a) * 0.1, (0.44 + Math.cos(a) * 0.1) * g, 'white', 2); add(1.55, 0.62 + Math.sin(a) * 0.045, (0.44 + Math.cos(a) * 0.045) * g, 'white', 2.6); } for (let i = 0; i < 6; i++) add(-1.56, 0.55 + (i % 2) * 0.06, (0.38 + 0.05 * i) * g, 'amber', 2);
  }
  for (const [x0, y0] of prof.slice(1, 14)) { const w = prof.find((p) => p[0] === x0 && p[1] === y0)![2]; seg([[x0, y0, -w], [x0, y0, w]], 0.105, x0 > 0.2 && x0 < 0.8 ? 'ice' : 'red', 0.75); } seg([[1.6, 0.4, -0.66], [1.6, 0.4, 0.66]], 0.05, 'white', 1.1); seg([[-1.6, 0.4, -0.66], [-1.6, 0.4, 0.66]], 0.05, 'white', 1.1);
  // the Christmas tree on the roof rack, trunk forward
  for (const z of [-0.4, 0.4]) seg([[0.2, 1.42, z], [-0.7, 1.42, z]], 0.07, 'gold', 0.9); for (let i = 0; i < 330; i++) { const f = Math.sqrt(1 - ((i + 0.5) / 330) * 0.985), R = 0.36 * f, a = i * 2.39996; add(0.62 - 1.95 * (1 - f), 1.78 + Math.sin(a) * R * 0.95, Math.cos(a) * R, i % 9 === 0 ? 'gold' : i % 13 === 0 ? 'red' : 'green', i % 9 === 0 ? 1.8 : 0.9); } for (let i = 0; i < 10; i++) add(-1.42 + 0.09 * Math.cos(i * 0.628), 1.78 + 0.09 * Math.sin(i * 0.628), 0, 'white', 2);
  return out;
}
function starForm(): Dot[] {
  const out: Dot[] = [], add = (x: number, y: number, z: number, k: string, s: number) => out.push({ p: [x, y, z], row: RIG, bone: PARTS.star, c: c(k), s });
  for (let i = 0; i < 300; i++) { const u = 1 - (2 * (i + 0.5)) / 300, a = i * 2.39996, r = 4.2 * Math.sqrt(1 - u * u); add(Math.cos(a) * r, u * 4.2, Math.sin(a) * r, 'white', 1.7); }
  const rays = 14; for (let q = 0; q < rays; q++) { const main = q < 8, a = main ? (q / 8) * Math.PI * 2 : 0, L = main ? (q === 6 ? 34 : q % 2 ? 17 : 25) : 19, dir: V3 = main ? [Math.cos(a), Math.sin(a), 0] : q < 10 ? [0, 0, q === 8 ? 1 : -1] : [Math.cos(((q - 10) / 4) * Math.PI * 2 + 0.785) * 0.72, 0.0, Math.sin(((q - 10) / 4) * Math.PI * 2 + 0.785) * 0.72], X = new THREE.Vector3(...dir).normalize(), Y = new THREE.Vector3(0.3, 0.2, 1).cross(X).normalize(), Z = X.clone().cross(Y); const n = main ? (q % 2 ? 150 : 210) : 130;
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, w = 2.6 * (1 - f) ** 1.25, t = i * 2.39996; add(X.x * (3.6 + f * L) + (Y.x * Math.cos(t) + Z.x * Math.sin(t)) * w, X.y * (3.6 + f * L) + (Y.y * Math.cos(t) + Z.y * Math.sin(t)) * w, X.z * (3.6 + f * L) + (Y.z * Math.cos(t) + Z.z * Math.sin(t)) * w, f < 0.35 ? 'white' : f < 0.7 ? 'gold' : 'ice', 1.35 - 0.5 * f); } }
  return out;
}
function vortexForm(r: () => number): Dot[] {
  const out: Dot[] = []; for (let i = 0; i < N; i++) { const arm = i % 5, f = ((i / N) * 1.0 + r() * 0.012) % 1, R = 15 + 37 * f ** 0.8, a = (arm / 5) * Math.PI * 2 + f * 5.2, w = (r() - 0.5) * 3.2 * (0.4 + f); out.push({ p: [Math.cos(a) * R + w * Math.cos(a), 10 * Math.sin(f * 9) * (1 - f) + 22 * (1 - f) ** 2 + (r() - 0.5) * 2.5, Math.sin(a) * R + w * Math.sin(a)], row: RIG, bone: PARTS.vortex, c: c(['red', 'gold', 'pink', 'amber', 'white'][arm]!), s: 1.1 }); } return out;
}
function crownForm(): Dot[] {
  // rings that hang over the castle like a lit chandelier
  const out: Dot[] = [], rings: [number, number, number, string][] = [[34, 0, 900, 'gold'], [27, 7, 700, 'white'], [20, 13, 560, 'red'], [13, 18, 420, 'gold'], [6, 22, 220, 'white']]; for (const [R, y, n, k] of rings) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push({ p: [Math.cos(a) * R, y + 1.6 * Math.abs(Math.sin(a * 12)), Math.sin(a) * R], row: RIG, bone: PARTS.crown, c: c(i % 25 === 0 ? 'red' : k), s: i % 25 === 0 ? 2 : 1 }); } return out;
}
/** Text on a vertical plane facing the square; the drones it does not need twinkle round it. Null if the text leaves no ink. */
function textForm(text: string, r: () => number): Dot[] | null {
  const lines = text.split('\n').slice(0, 2), W = 1400, H = 300 * lines.length, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); if (!g) throw new Error('text: no 2D canvas'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let size = 250; g.font = `${size}px Lobster, serif`;
  size *= Math.min(1.05, ...lines.map((l) => 1300 / Math.max(1, g.measureText(l).width))); g.font = `${size}px Lobster, serif`; lines.forEach((l, i) => g.fillText(l, W / 2, 300 * i + 160)); const px = g.getImageData(0, 0, W, H).data; let ink = 0; for (let i = 3; i < px.length; i += 4) if (px[i]! > 128) ink++; if (ink < 40) return null;
  const budget = N - 380; let step = Math.max(1, Math.sqrt(ink / budget / 0.866)), pts: V3[] = []; for (let tries = 0; tries < 12; tries++) { pts = []; for (let y = 0, j = 0; y < H; y += step * 0.866, j++) for (let x = (j % 2) * step * 0.5; x < W; x += step) if (px[(Math.floor(y) * W + Math.floor(x)) * 4 + 3]! > 128) pts.push([x, y, j]); if (pts.length <= budget) break; step *= 1.03; }
  const K = 98 / 1300, out: Dot[] = pts.map(([x, y]) => ({ p: [-(x - W / 2) * K, (H / 2 - y) * K + (lines.length - 1) * 9, 0] as V3, row: RIG, bone: PARTS.text, c: [1, 0.72, 0.36] as V3, s: 1.25 }));
  while (out.length < N) { const a = r() * Math.PI * 2, R = 1 + r() * 0.7; out.push({ p: [Math.cos(a) * 46 * R, Math.sin(a) * (12 + 9 * lines.length) * R, (r() - 0.5) * 18], row: RIG, bone: PARTS.text, c: c(['ice', 'white', 'gold'][Math.floor(r() * 3)]!), s: 0.75 }); } return out;
}

const DV = { uForm: { value: tex }, uFa: { value: 0 }, uFb: { value: 0 }, uMix: { value: 1 }, uDr: { value: new THREE.Vector4(1, 0, 0, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uSwirl: { value: 1 } };
/** x level, y pulse, z shimmer, w colour wave */
export const DRONE = DV;

export class Drones {
  readonly points: THREE.Points; private r = mulberry(77); private order: number[];
  constructor() {
    const g = new THREE.BufferGeometry(), id = new Float32Array(N * 3); for (let i = 0; i < N; i++) { id[i * 3] = i; id[i * 3 + 1] = this.r(); id[i * 3 + 2] = this.r(); } g.setAttribute('position', new THREE.BufferAttribute(id, 3));
    this.order = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j]!, this.order[i]!]; }
    this.points = new THREE.Points(g, spriteMaterial(/* glsl */ `in vec3 position; uniform sampler2D uForm; uniform float uFa,uFb,uMix,uSwirl; uniform vec4 uDr,uTint; out vec3 vC; out float vZ;
` + DANCER + /* glsl */ `
vec3 target(int f,int i,out vec4 col){ vec4 a=texelFetch(uForm,ivec2(i,f*2),0); col=texelFetch(uForm,ivec2(i,f*2+1),0); if(a.w<0.) return a.xyz; int k=int(a.w+.5); return dancer(k/32,k-(k/32)*32,a.xyz,uTime); }
void main(){ int i=int(position.x+.5); float r=position.y,q=position.z; vec4 ca,cb; vec3 a=target(int(uFa),i,ca), b=target(int(uFb),i,cb); float dl=.42*mix(r,clamp((max(a.y,b.y)-10.)/70.,0.,1.),.45); float m=clamp((uMix-dl)/(1.-.42),0.,1.); m=m*m*m*(m*(m*6.-15.)+10.);
  vec3 p=mix(a,b,m); float arc=4.*m*(1.-m); vec3 d=b-a; float L=length(d); p+=arc*uSwirl*(vec3(-d.z,0.,d.x)*.10*(r-.35)+vec3(0.,min(L*.10,9.)*(q-.2),0.)); p+=.16*vec3(sin(uTime*1.3+r*40.),sin(uTime*1.1+q*50.),cos(uTime*1.2+r*31.))*step(4.,p.y);
  vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; vZ=-v.z; vec4 c4=mix(ca,cb,smoothstep(.25,.75,m)); vec3 c=c4.rgb; c=mix(c,uTint.rgb*max(c.r,max(c.g,c.b)),uTint.a); float cw=pow(.5+.5*sin(p.y*.16-uTime*4.2+p.x*.05),6.); c*=1.+uDr.w*cw*2.; float sh=1.-uDr.z*.75*step(.5,fract(r*13.+uTime*(1.4+q)));
  float lum=uDr.x*(1.+uDr.y)*sh*c4.w; float size=.28; float px=size*uPx/max(1.,vZ); float s=clamp(px*3.4,2.1,60.); gl_PointSize=s; float e=min(1.,px*px*11./(s*s)); vC=c*lum*(3.6*e+.42*step(e,.999)); if(v.z>-.3||lum<.003) gl_Position=vec4(2.,2.,2.,1.); }`,
      /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); float core=exp(-d*13.); oRad=vec4((vC*(core*1.5+exp(-d*3.4)*.26)+vec3(dot(vC,vec3(.33)))*core*.30)*step(d,1.)*softDepth(vZ),1.); }`, { ...DV, ...D }));
    this.points.frustumCulled = false; reflected(this.points);
  }
  /** Give every drone a target in formation f. Which drone goes where is shuffled, except that spares fold back onto the list. */
  set(f: number, dots: Dot[], fixed = false): void {
    const n = dots.length; for (let i = 0; i < N; i++) { const spare = i >= n, d = dots[i % n]!, j = fixed ? i : this.order[i]!, a = (f * 2 * N + j) * 4, b = ((f * 2 + 1) * N + j) * 4; data.set([d.p[0], d.p[1], d.p[2], d.row < 0 ? -1 : d.row * 32 + d.bone], a); data.set([...d.c, spare ? d.s * 0.55 : d.s], b); } tex.needsUpdate = true;
  }
  build(hands: V3[]): void {
    const r = this.r; this.set(FORM.hands, Array.from({ length: N }, (_, i) => ({ p: hands[i % hands.length]!, row: -1, bone: 0, c: [1, 0.55, 0.2] as V3, s: i < hands.length ? 0.8 : 0.0 })), true);
    this.set(FORM.giants, [...bodyDots(true, GIANT + 1, 1772, [54, 74, 96, 116, 138, 162, 190], r), ...bodyDots(false, GIANT, 1300, [], r)]); this.set(FORM.maluch, maluch()); this.set(FORM.star, starForm()); this.set(FORM.vortex, vortexForm(r)); this.set(FORM.crown, crownForm());
    const w = bodyDots(true, 0, 440, [24, 34, 44, 54, 66], r), m = bodyDots(false, 0, 328, [], r), all: Dot[] = []; for (let i = 0; i < 4; i++) { for (const d of m) all.push({ ...d, row: PROCESSION + i * 2 }); for (const d of w) all.push({ ...d, row: PROCESSION + i * 2 + 1 }); } this.set(FORM.procession, all);
  }
  /** False if the text draws nothing; then the formation stays as it was. */
  text(text: string, slot: number = FORM.text): boolean { const dots = textForm(text, this.r); if (dots) this.set(slot, dots); return !!dots; }
}
