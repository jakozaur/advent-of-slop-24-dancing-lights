import * as THREE from 'three';
import { material, mulberry, reflected, spriteMaterial } from '../gl/shared';
import { prism } from './ground';
import { Frame, Shell } from './shell';
import { FOUNTAIN, groundY, PIT, STAIR, TREE, yLow, type City, type V2, type V3 } from './site';

/** Street furniture as one mesh (colour + emission per vertex) and every small bulb in the square as one point cloud. */
export const BULB = { garland: 0, ornament: 1, fairy: 2, net: 3, topstar: 4, present: 5 } as const;
export const P = {
  /** x: how far up the tree is lit, y: level, z: pattern 0 steady, 1 spiral, 2 sparkle, 3 bands, w: top star */
  uTree: { value: new THREE.Vector4(0, 1, 0, 0) }, uTreeA: { value: new THREE.Color(1, 0.72, 0.42) }, uTreeB: { value: new THREE.Color(0.75, 0.85, 1) }, uFairy: { value: 1 }, uPt2: { value: 0 }, uSign: { value: 1 },
};
class Bulbs { p: number[] = []; c: number[] = []; k: number[] = []; add(x: number, y: number, z: number, r: number, g: number, b: number, kind: number, phase: number, h = 0): void { this.p.push(x, y, z); this.c.push(r, g, b, kind); this.k.push(phase, h); } }

const RED: V3 = [1, 0.06, 0.05], ICE: V3 = [0.62, 0.82, 1], WARM: V3 = [1, 0.66, 0.32], WHITE: V3 = [1, 0.93, 0.82];
export const treeR = (y: number): number => 2.95 * Math.max(0, 1 - (y - 1.3) / 14.4) ** 0.93 + 0.08;
export const TREE_Y = yLow(TREE.x, TREE.z);
/** Globe lamps round the square, from OpenStreetMap; the ones across town are only points. */
export function lampList(c: City): V3[] { const out: V3[] = []; for (let i = 0; i < c.lamps.length / 2; i++) { const x = c.lamps[i * 2]! / 20, z = c.lamps[i * 2 + 1]! / 20; if (Math.hypot(x, z) < 60) out.push([x, groundY(x, z), z]); } return out; }

export function makeProps(c: City, sign: THREE.Texture): THREE.Object3D[] {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], b = new Bulbs(), r = mulberry(24);
  const paint = (f: () => void, rgb: V3, e = 0) => { const n = pos.length / 3; f(); for (let i = n; i < pos.length / 3; i++) col.push(...rgb, e); };
  const shell = (rgb: V3, e: number, f: (s: Shell) => void) => { const s = new Shell(); f(s); for (let i = 0; i < s.P.length; i++) { pos.push(s.P[i]!); nor.push(s.N[i]!); } for (let i = 0; i < s.P.length / 3; i++) col.push(...rgb, e); };
  const tube = (a: V3, d: V3, ra: number, rb: number, n: number) => { // tapered prism between two points
    const D = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]).normalize(), X = new THREE.Vector3(Math.abs(D.y) < 0.9 ? 0 : 1, Math.abs(D.y) < 0.9 ? 1 : 0, 0).cross(D).normalize(), Y = D.clone().cross(X);
    for (let i = 0; i < n; i++) { const t0 = (i / n) * 6.2832, t1 = ((i + 1) / n) * 6.2832, q = (t: number, e: V3, R: number): V3 => [e[0] + (X.x * Math.cos(t) + Y.x * Math.sin(t)) * R, e[1] + (X.y * Math.cos(t) + Y.y * Math.sin(t)) * R, e[2] + (X.z * Math.cos(t) + Y.z * Math.sin(t)) * R], m = (t: number): V3 => [X.x * Math.cos(t) + Y.x * Math.sin(t), X.y * Math.cos(t) + Y.y * Math.sin(t), X.z * Math.cos(t) + Y.z * Math.sin(t)];
      const A = q(t0, a, ra), B = q(t1, a, ra), C = q(t1, d, rb), E = q(t0, d, rb), n0 = m(t0), n1 = m(t1); pos.push(...A, ...B, ...C, ...A, ...C, ...E); nor.push(...n0, ...n1, ...n1, ...n0, ...n1, ...n0); } };
  const ball = (c0: V3, R: number, n = 10) => { const g = new THREE.SphereGeometry(R, n, Math.round(n * 0.7)).toNonIndexed(), p = g.getAttribute('position'), m = g.getAttribute('normal'); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + c0[0], p.getY(i) + c0[1], p.getZ(i) + c0[2]); nor.push(m.getX(i), m.getY(i), m.getZ(i)); } };

  // lamps
  for (const [x, y, z] of lampList(c)) { paint(() => { tube([x, y - 0.2, z], [x, y + 0.7, z], 0.13, 0.09, 8); tube([x, y + 0.7, z], [x, y + 4.15, z], 0.055, 0.045, 6); tube([x, y + 4.1, z], [x, y + 4.2, z], 0.15, 0.15, 8); }, [0.03, 0.035, 0.04]); paint(() => ball([x, y + 4.46, z], 0.29, 14), [1, 0.62, 0.27], 1); }

  // the tree: a dark core, layers of twigs, garlands, stars, presents, the round base with the town's name
  const tx = TREE.x, tz = TREE.z, ty = TREE_Y;
  paint(() => tube([tx, ty + 1.2, tz], [tx, ty + 15.4, tz], 2.35, 0.04, 20), [0.012, 0.022, 0.014]);
  paint(() => {
    for (let y = 1.35; y < 15.3; y += 0.235) { const R = treeR(y), n = Math.max(5, Math.round((6.2832 * R) / 0.235)); for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.8 + (Math.round(y / 0.235) % 2) * 0.5) / n) * 6.2832, l = 0.42 + r() * 0.24, lift = 0.10 - r() * 0.32, ca = Math.cos(a), sa = Math.sin(a), R0 = R - 0.4, w = 0.1 + r() * 0.05, up = r() * 0.6 - 0.3, e: V3 = [tx + ca * (R0 + l), ty + y + lift, tz + sa * (R0 + l)], s: V3 = [tx + ca * R0, ty + y, tz + sa * R0], m: V3 = [(e[0] + s[0]) / 2, (e[1] + s[1]) / 2, (e[2] + s[2]) / 2];
      for (const [px, py, pz] of [[-sa, up, ca], [ca * 0.1, 1, sa * 0.1]] as V3[]) { pos.push(...s, m[0] + px * w, m[1] + py * w, m[2] + pz * w, ...e, ...s, ...e, m[0] - px * w, m[1] - py * w, m[2] - pz * w); for (let k = 0; k < 6; k++) nor.push(ca * 0.85, 0.5, sa * 0.85); } } }
  }, [0.028, 0.062, 0.034], -1);
  for (let i = 0; i < 3300; i++) {
    const u = r(), y = 1.4 + 13.8 * (1 - Math.sqrt(1 - u * 0.985)), a = r() * 6.2832, R = treeR(y) - 0.16 + r() * 0.3, w = r(), k = w < 0.62 ? 0 : 1; b.add(tx + Math.cos(a) * R, ty + y, tz + Math.sin(a) * R, k, 0.3 + r() * r() * 1.6, a, BULB.garland, r(), y / 15.2); }
  for (let i = 0; i < 30; i++) { const u = (i + 0.7) / 31, y = 2.3 + 11 * (1 - Math.sqrt(1 - u * 0.97)), a = i * 2.39996 + 0.4, R = treeR(y) + 0.16, s = 0.5 - 0.2 * (y / 15), cl = i % 3 === 0 ? RED : i % 3 === 1 ? WHITE : RED, ca = Math.cos(a), sa = Math.sin(a); // five-pointed star outlines
    for (let k = 0; k < 40; k++) { const seg = Math.floor(k / 4), f = (k % 4) / 4, pt = (j: number): V2 => { const q = (j / 10) * 6.2832 + Math.PI / 2, m = j % 2 ? 0.45 : 1; return [Math.cos(q) * s * m, Math.sin(q) * s * m]; }, A = pt(seg), B = pt(seg + 1), px = A[0] + (B[0] - A[0]) * f, py = A[1] + (B[1] - A[1]) * f; b.add(tx + ca * R - sa * px, ty + y + py, tz + sa * R + ca * px, ...cl, BULB.ornament, i / 30, y / 15.2); } }
  for (let j = 0; j < 8; j++) for (let k = 1; k <= 11; k++) { const q = (j / 8) * 6.2832, l = (j % 2 ? 0.72 : 1.05) * (k / 11), x = Math.cos(q) * l, y = Math.sin(q) * l; for (const [cx, cz] of [[1, 0], [0.15, 1]] as V2[]) b.add(tx + x * cx, ty + 16.35 + y, tz + x * cz, ...ICE, BULB.topstar, j / 8, k / 11); }
  paint(() => tube([tx, ty + 15.2, tz], [tx, ty + 16.3, tz], 0.03, 0.02, 5), [0.1, 0.1, 0.1]);
  paint(() => { const ring: V2[] = Array.from({ length: 40 }, (_, i): V2 => [tx + Math.cos((i / 40) * 6.2832) * TREE.r, tz + Math.sin((i / 40) * 6.2832) * TREE.r]); prism(pos, nor, ring, () => ty + 1.08, 1.6); }, [0.34, 0.34, 0.33]);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832 + 0.2, R = 3.05, s = 0.42 + r() * 0.34, h = s * (1.5 + r() * 0.9), cx = tx + Math.cos(a) * R, cz = tz + Math.sin(a) * R, cl = i % 2 ? RED : ICE, th = r() * 1.5, cs = Math.cos(th), sn = Math.sin(th), at = (u: number, v: number, y: number): V3 => [cx + u * cs - v * sn, ty + 1.1 + y, cz + u * sn + v * cs], line = (A: V3, B: V3, n: number, cc = cl) => { for (let k = 0; k <= n; k++) { const f = k / n; b.add(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f, ...cc, BULB.present, i / 9, 0.1); } };
    const q = s / 2, co: V2[] = [[-q, -q], [q, -q], [q, q], [-q, q]]; co.forEach((p, k) => { const e = co[(k + 1) % 4]!; line(at(p[0], p[1], 0), at(e[0], e[1], 0), 7); line(at(p[0], p[1], h), at(e[0], e[1], h), 7); line(at(p[0], p[1], 0), at(p[0], p[1], h), 13); line(at((p[0] + e[0]) / 2, (p[1] + e[1]) / 2, 0), at((p[0] + e[0]) / 2, (p[1] + e[1]) / 2, h), 13, WHITE); });
    for (const sg of [-1, 1]) for (let k = 0; k <= 12; k++) { const t = (k / 12) * Math.PI, w = Math.sin(t) * 0.34 * sg * s * 1.5, y = h + Math.sin(t * 0.5) ** 2 * 0.1 + (1 - Math.cos(t)) * 0.17 * s * 1.6; const p = at(w, w * 0.3, y); b.add(p[0], p[1], p[2], ...WHITE, BULB.present, i / 9, 0.1); }
    paint(() => { const f = new Frame([at(-q, 0, 0)[0], at(-q, 0, 0)[2]], [at(q, 0, 0)[0], at(q, 0, 0)[2]]); const S0 = new Shell(); S0.box(f, 0.02, s - 0.02, ty + 1.1, ty + 1.1 + h, -q + 0.02, q - 0.02, 0); pos.push(...S0.P); nor.push(...S0.N); }, [cl[0] * 0.05 + 0.02, cl[1] * 0.05 + 0.02, cl[2] * 0.05 + 0.02]); }

  // fountain of the three children: basin, spiral wall
  const fy = yLow(FOUNTAIN.x, FOUNTAIN.z), arc = (R: number, a0: number, a1: number, n: number, y0: (f: number) => number, y1: (f: number) => number, th: number, rgb: V3) => paint(() => { for (let i = 0; i < n; i++) { const f0 = i / n, f1 = (i + 1) / n, A = a0 + (a1 - a0) * f0, B = a0 + (a1 - a0) * f1, p = (q: number, R2: number): V2 => [FOUNTAIN.x + Math.cos(q) * R2, FOUNTAIN.z + Math.sin(q) * R2]; prism(pos, nor, [p(A, R), p(B, R), p(B, R - th), p(A, R - th)], () => fy + (y1(f0) + y1(f1)) / 2, (y1(f0) + y1(f1)) / 2 - y0(f0) + 0.4); } }, rgb);
  arc(FOUNTAIN.r, 0, 6.2832, 44, () => 0, () => 0.72, 0.36, [0.17, 0.075, 0.06]); arc(FOUNTAIN.r + 0.9, 0.1, 3.5, 34, () => 0, (f) => 1 + 1.5 * Math.sin(Math.min(1, f * 1.15) * Math.PI * 0.62), 0.42, [0.18, 0.075, 0.058]);
  paint(() => { const ring: V2[] = Array.from({ length: 24 }, (_, i): V2 => [FOUNTAIN.x + Math.cos((i / 24) * 6.2832) * 2.6, FOUNTAIN.z + Math.sin((i / 24) * 6.2832) * 2.6]); prism(pos, nor, ring, () => fy + 0.34, 0.5); }, [0.30, 0.33, 0.38]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.2832 + 0.5, x = FOUNTAIN.x + Math.cos(a) * 0.55, z = FOUNTAIN.z + Math.sin(a) * 0.55; paint(() => { tube([x, fy + 0.3, z], [x, fy + 0.95, z], 0.2, 0.17, 8); tube([x, fy + 0.95, z], [x + Math.cos(a) * 0.06, fy + 1.4, z + Math.sin(a) * 0.06], 0.17, 0.12, 8); ball([x + Math.cos(a) * 0.08, fy + 1.55, z + Math.sin(a) * 0.08], 0.14); tube([x, fy + 1.3, z], [x - Math.sin(a) * 0.45, fy + 1.55, z + Math.cos(a) * 0.45], 0.05, 0.04, 5); }, [0.10, 0.075, 0.05]); }

  // underpass walls with nets of lights, the lawn stairs to the castle gate
  PIT.forEach((a, i) => { if (i === 0) return; const d = PIT[(i + 1) % 4]!, f = new Frame(d, a); shell([0.30, 0.25, 0.21], 0, (s) => s.box(f, -0.1, f.len + 0.1, yLow(a[0], a[1]) - 4.4, yLow(a[0], a[1]) + 0.95, 0, 0.36, 0)); const n = Math.round(f.len / 0.17); for (let k = 0; k <= n; k++) { const u = (k / n) * f.len, top = yLow(a[0], a[1]) + 0.98, m = 2 + Math.floor(r() * 6); for (let j = 0; j < m; j++) { const p = f.at(u, top - j * 0.17, j ? -0.05 : 0.18); b.add(p[0], p[1], p[2], ...(k % 5 === 0 ? ICE : WARM), BULB.net, r(), 0); } } });
  paint(() => { const { a: A, ex, ez, len, half, tread, y0, rise, top } = STAIR, q = (s: number, w: number): V2 => [A[0] + ex * s - ez * w, A[1] + ez * s + ex * w];
    for (let i = 0; i * tread < len; i++) { const s0 = i * tread, s1 = Math.min(len, s0 + tread), y = Math.min(top, y0 + rise * (i + 1)); prism(pos, nor, [q(s0, -half), q(s1, -half), q(s1, half), q(s0, half)], () => y, 1.2); }
    for (const w of [-half - 0.32, half]) prism(pos, nor, [q(-0.3, w), q(len, w), q(len, w + 0.32), q(-0.3, w + 0.32)], (x, z) => Math.min(top, y0 + (rise / tread) * ((x - A[0]) * ex + (z - A[1]) * ez)) + 0.42, 1.8); }, [0.24, 0.23, 0.22]);

  // bare trees with fairy lights
  const bark: V3 = [0.055, 0.045, 0.038], grow = (p: V3, d: THREE.Vector3, len: number, rad: number, depth: number) => { const e: V3 = [p[0] + d.x * len, p[1] + d.y * len, p[2] + d.z * len]; tube(p, e, rad, rad * 0.68, depth > 3 ? 5 : 3); if (depth < 5 && r() < 0.8) for (let k = 0; k < (depth < 2 ? 3 : 2); k++) { const f = r(); b.add(p[0] + (e[0] - p[0]) * f, p[1] + (e[1] - p[1]) * f + 0.02, p[2] + (e[2] - p[2]) * f, ...(r() < 0.82 ? WARM : r() < 0.5 ? RED : ICE), BULB.fairy, r(), 0); }
    if (depth <= 0) return; const n = depth > 4 ? 4 : r() < 0.4 ? 3 : 2; for (let i = 0; i < n; i++) { const q = new THREE.Vector3(r() - 0.5, r() * 0.55 - 0.05, r() - 0.5).normalize().multiplyScalar(depth > 4 ? 0.62 : 0.75).add(d).normalize(); grow(e, q, len * (0.62 + r() * 0.24), rad * 0.62, depth - 1); } };
  const trees: [number, number, number][] = [[-12, -12, 1], [-5, -12, 0.95], [25.4, -9, 0.75], [25.8, -4, 0.75], [26.2, 1, 0.75], [26.6, 6, 0.75], [27, 11, 0.75], [-2.6, 41, 1.35], [25, 44.5, 1.1]];
  for (const [x, z, k] of trees) paint(() => grow([x, groundY(x, z) - 0.2, z], new THREE.Vector3(r() * 0.06, 1, r() * 0.06).normalize(), 2.0 * k, 0.13 * k, 5), bark);

  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 4));
  const mesh = new THREE.Mesh(g, material(/* glsl */ `in vec3 position,normal; in vec4 aC; out vec3 vP,vN; flat out vec4 vC; void main(){ vP=position; vN=normal; vC=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    /* glsl */ `in vec3 vP,vN; flat in vec4 vC; uniform vec4 uTree; uniform vec3 uTreeA,uTreeB; void main(){ CLIP(vP); vec3 n=normalize(vN); if(vC.a>-.5&&!gl_FrontFacing) n=-n; vec3 alb=vC.rgb; vec3 rad=alb*ambient(vP,n);
    if(vC.a>.5){ float l=lampAt(vP.xz); alb=vec3(.50,.50,.48); rad=vC.rgb*l*3.2+alb*ambient(vP,n)*(1.-l*.8); } else if(vC.a<-.5){ float h=(vP.y-${TREE_Y.toFixed(3)})/15.2; float on=smoothstep(uTree.x+.02,uTree.x-.06,h)*uTree.y; alb*=.7+.8*texture(uNoise,vP.xy*.7+vP.z).r; rad=alb*(ambient(vP,n)+mix(uTreeA,uTreeB,.35)*on*1.15*(.35+.9*texture(uNoise,vP.xy*.31+vP.z*.2).g)); }
    put(rad,alb,n,0.); }`, P, { side: THREE.DoubleSide }));
  mesh.frustumCulled = false; reflected(mesh);

  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); bg.setAttribute('aC', new THREE.Float32BufferAttribute(b.c, 4)); bg.setAttribute('aK', new THREE.Float32BufferAttribute(b.k, 2));
  const bulbs = new THREE.Points(bg, spriteMaterial(/* glsl */ `in vec3 position; in vec4 aC; in vec2 aK; uniform vec4 uTree; uniform vec3 uTreeA,uTreeB; uniform float uFairy,uPt2; out vec3 vC; out float vZ;
void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; vZ=-v.z; vec3 c=aC.rgb; float size=.055,k=1.; float ph=aK.x,h=aK.y; int kd=int(aC.w+.5);
  if(kd==0){ float an=aC.b; float on=smoothstep(uTree.x+.015,uTree.x-.015,h); on*=1.+3.*exp(-pow((h-uTree.x)*22.,2.))*step(uTree.x,1.05); float tw=.55+.45*sin(uTime*(1.4+ph*2.6)+ph*50.);
    float sp=pow(.5+.5*sin(an*2.+h*26.-uPt2*3.1416),5.), sk=step(.80,fract(ph*7.+floor(uPt2*2.+ph*3.)*.618)), bd=pow(.5+.5*sin(h*22.-uPt2*6.2832),4.); float m=uTree.z; float pat=m<1.?mix(tw,.25+1.9*sp,m):m<2.?mix(.25+1.9*sp,.3+2.2*sk,m-1.):mix(.3+2.2*sk,.25+1.8*bd,m-2.); 
    c=mix(uTreeA,uTreeB,aC.r)*aC.g*pat*on*uTree.y; k=1.25; }
  else if(kd==1||kd==5){ float on=smoothstep(uTree.x+.02,uTree.x-.02,h)*uTree.y; k=on*(1.+.35*sin(uPt2*3.1416+ph*6.28)); size=kd==5?.05:.05; k*=kd==5?1.1:1.5; }
  else if(kd==2){ k=uFairy*(.7+.3*sin(uTime*(1.+ph*2.)+ph*40.))*1.1; size=.05; }
  else if(kd==3){ k=uFairy*(.55+.45*sin(uTime*1.7+ph*30.))*.9; size=.045; }
  else { k=uTree.w*(1.5-.6*h)*1.6; size=.075; }
  float px=size*uPx/max(.5,vZ); float s=clamp(px*3.2,1.7,46.); gl_PointSize=s; float e=min(1.,px*px*10./(s*s)); vC=c*k*(2.4*e+.10*step(e,.999)); if(v.z>-.2||dot(vC,vC)<1e-6) gl_Position=vec4(2.,2.,2.,1.); }`,
    /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); oRad=vec4(vC*(exp(-d*9.)*1.6+exp(-d*2.8)*.24)*step(d,1.)*softDepth(vZ),1.); }`, P));
  bulbs.frustumCulled = false; reflected(bulbs);

  // the town's name in neon round the base of the tree
  const sg = new THREE.CylinderGeometry(TREE.r + 0.05, TREE.r + 0.05, 1.0, 40, 1, true, 0, Math.PI * 0.62), grp: THREE.Object3D[] = [];
  for (const a of [Math.PI * 0.69 + 0.25, -Math.PI * 0.31 + 0.1]) { const m = new THREE.Mesh(sg, spriteMaterial(/* glsl */ `in vec3 position; in vec2 uv; out vec2 vUv; out float vZ; void main(){ vUv=uv; vec4 v=viewMatrix*modelMatrix*vec4(position,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`,
    /* glsl */ `in vec2 vUv; in float vZ; uniform sampler2D uTex; uniform float uSign; void main(){ vec4 t=texture(uTex,vUv); oRad=vec4((vec3(1.,.95,.86)*t.r*2.4+vec3(1.,.72,.38)*t.g*.55)*uSign*softDepth(vZ),1.); }`, { ...P, uTex: { value: sign } }, { side: THREE.FrontSide }));
    m.position.set(tx, ty + 0.55, tz); m.rotation.y = a; m.frustumCulled = false; reflected(m); grp.push(m); }
  return [mesh, bulbs, ...grp];
}

/** Neon lettering: r = tube, g = halo. */
export function signTexture(text: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 256; const g = cv.getContext('2d'); if (!g) throw new Error('sign: no 2D canvas');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1536, 256); g.font = '190px Lobster'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width; g.translate(768, 128); g.scale(Math.min(1, 1480 / w), 1);
  g.globalCompositeOperation = 'lighter'; g.shadowColor = '#0f0'; g.shadowBlur = 26; g.fillStyle = '#0a0'; g.fillText(text, 0, 4); g.shadowBlur = 0; g.fillStyle = '#f00'; g.fillText(text, 0, 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t;
}
