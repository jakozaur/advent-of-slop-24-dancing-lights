import * as THREE from 'three';
import { material, reflected, spriteMaterial } from '../gl/shared';
import type { Lights } from '../gl/lights';
import { FACADE, FLOOR, groundY, TOWER, TURRET, type V3 } from '../world/site';
import { reach, solidY } from '../world/heights';
import { clamp, easeIO, mix, smooth } from './score';

/** Sixty moving heads. A cue says, for every lamp of a group, where it points, how bright and in what colour; the rig blends from cue to cue. */
export type Group = 'floor' | 'cornice' | 'tower' | 'turret' | 'search' | 'west' | 'east';
export interface Head { g: Group; i: number; n: number; /** place in the group, 0..1 */ u: number; x: number; y: number; z: number; /** bearing from the middle of the floor */ a: number; size: number; len: number }
/** Unit direction, colour (already scaled), haze and surface strength, spread = tan of the half angle, gobo, how far the beam carries. */
export interface Aim { d: V3; c: V3; vol: number; surf: number; w: number; gobo: number; len?: number }
export type Look = (h: Head, b: number, t: number) => Aim | null;
export interface Cue { t: number; fade: number; look: Look }

export const unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** az 0 = north, towards the square; positive to the east. Elevation in radians. */
export const azel = (az: number, el: number): V3 => [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
export const at = (h: Head, p: V3): V3 => unit(p[0] - h.x, p[1] - h.y, p[2] - h.z);
export const scale = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const slerp = (a: V3, b: V3, k: number): V3 => { const c = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1); if (c > 0.9995) return unit(...blend(a, b, k)); if (c < -0.999) { const u: V3 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], q = a[0] * u[0] + a[1] * u[1] + a[2] * u[2], m = unit(u[0] - a[0] * q, u[1] - a[1] * q, u[2] - a[2] * q); return k < 0.5 ? slerp(a, m, k * 2) : slerp(m, b, k * 2 - 1); } const w = Math.acos(c), s = Math.sin(w), p = Math.sin((1 - k) * w) / s, q = Math.sin(k * w) / s; return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]; };

function layout(): Head[] {
  const out: Head[] = [], add = (g: Group, list: V3[], size: number, len: number) => list.forEach((p, i) => out.push({ g, i, n: list.length, u: list.length > 1 ? i / (list.length - 1) : 0.5, x: p[0], y: p[1], z: p[2], a: Math.atan2(p[2] - FLOOR.z, p[0] - FLOOR.x), size, len }));
  add('floor', Array.from({ length: 16 }, (_, i): V3 => { const a = ((i + 0.5) / 16) * Math.PI * 2, x = FLOOR.x + Math.cos(a) * 9.45, z = FLOOR.z + Math.sin(a) * 9.45; return [x, groundY(x, z) + 0.55, z]; }), 1, 420);
  const { a, b } = FACADE; add('cornice', Array.from({ length: 14 }, (_, i): V3 => { const f = (i + 0.5) / 14; return [mix(a[0], b[0], f), 24.45, mix(a[1], b[1], f) - 0.1]; }), 1, 420);
  const { nw, ne, sw, se } = TOWER, q = (p: readonly [number, number], r: readonly [number, number], f: number): V3 => [mix(p[0], r[0], f), 32.25, mix(p[1], r[1], f)]; add('tower', [q(nw, ne, 0.14), q(nw, ne, 0.5), q(nw, ne, 0.86), q(se, sw, 0.14), q(se, sw, 0.5), q(se, sw, 0.86)].map(([x, y, z]): V3 => [mix(x, -6.2, 0.1), y, mix(z, 56.7, 0.1)]), 1.15, 420);
  add('turret', [-0.9, 0.9].map((d): V3 => [TURRET.x + d * 2.2, 25.5, TURRET.z - 2.2]), 1.15, 420);
  add('search', [[-34, 104], [-22, 118], [34, 118], [42, 100]].map(([x, z]): V3 => [x!, solidY(x!, z!) + 1, z!]), 2.4, 700);
  // along the eaves that face the square
  const eave = (x0: number, dx: number, z: number): V3 => { let x = x0; for (let k = 0; k < 40 && solidY(x, z) < 12; k++) x += dx; return [x + dx * 0.8, solidY(x + dx, z) + 0.6, z]; };
  add('west', Array.from({ length: 8 }, (_, i) => eave(-17, -0.5, mix(-9, 22, i / 7))), 1.1, 420); add('east', Array.from({ length: 8 }, (_, i) => eave(37, 0.5, mix(-19, 5, i / 7))), 1.1, 420); return out;
}

export class Rig {
  readonly heads: Head[] = layout(); readonly mesh: THREE.Mesh; readonly lens: THREE.Points;
  private dir: THREE.InstancedBufferAttribute; private col: THREE.InstancedBufferAttribute; private pd: THREE.BufferAttribute; private pc: THREE.BufferAttribute;
  /** Someone holds the lights: every lamp that can turns to this point. */
  hold: { p: V3; k: number; c: V3 } | null = null;

  constructor(private cues: Cue[]) {
    const n = this.heads.length, g = new THREE.InstancedBufferGeometry(), P: number[] = [], N: number[] = [], K: number[] = [], ix: number[] = [];
    const ring = (part: number, rows: [number, number][], seg: number) => { const s = P.length / 3; rows.forEach(([y, r], j) => { for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2; P.push(Math.cos(t) * r, y, Math.sin(t) * r); const p = rows[Math.max(0, j - 1)]!, q = rows[Math.min(rows.length - 1, j + 1)]!, sl = -(q[1] - p[1]) / (q[0] - p[0] || 1e-3), l = Math.hypot(1, sl); N.push(Math.cos(t) / l, sl / l, Math.sin(t) / l); K.push(part); } }); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const a = s + j * seg + i, b = s + j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; ix.push(a, c, b, b, c, d); } };
    ring(0, [[-0.55, 0.26], [-0.36, 0.26], [-0.34, 0.12], [-0.2, 0.1]], 10); ring(1, [[-0.2, 0.02], [-0.19, 0.15], [0.02, 0.2], [0.24, 0.2], [0.25, 0.17]], 12); ring(2, [[0.235, 0.17], [0.236, 0.001]], 12);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(ix); g.instanceCount = n;
    const at = Float32Array.from(this.heads.flatMap((h) => [h.x, h.y, h.z, h.size])); this.dir = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aDir', this.dir); g.setAttribute('aCol', this.col);
    this.mesh = new THREE.Mesh(g, material(/* glsl */ `in vec3 position,normal,aDir,aCol; in float aK; in vec4 aAt; out vec3 vP,vN; flat out vec4 vC; void main(){ vec3 Y=normalize(aDir), X=normalize(abs(Y.y)<.95?cross(Y,vec3(0.,1.,0.)):cross(Y,vec3(1.,0.,0.))), Z=cross(X,Y); bool h=aK>.5; vec3 p=h?X*position.x+Y*position.y+Z*position.z:position; vN=h?X*normal.x+Y*normal.y+Z*normal.z:normal; vP=aAt.xyz+p*aAt.w; vC=vec4(aCol,aK); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      /* glsl */ `in vec3 vP,vN; flat in vec4 vC; void main(){ CLIP(vP); vec3 n=normalize(vN); vec3 alb=vec3(.022,.023,.026); put(alb*ambient(vP,n)+(vC.a>1.5?vC.rgb*7.:vC.rgb*.012),alb,n,0.); }`)); this.mesh.frustumCulled = false; reflected(this.mesh);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(this.heads.flatMap((h) => [h.x, h.y, h.z])), 3)); lg.setAttribute('aS', new THREE.BufferAttribute(Float32Array.from(this.heads, (h) => h.size), 1)); this.pd = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.pc = new THREE.BufferAttribute(new Float32Array(n * 3), 3); lg.setAttribute('aDir', this.pd); lg.setAttribute('aCol', this.pc);
    // the lens itself, and the burst when a lamp looks straight at you
    this.lens = new THREE.Points(lg, spriteMaterial(/* glsl */ `in vec3 position,aDir,aCol; in float aS; out vec3 vC; out float vZ,vB; void main(){ vec3 p=position+aDir*.3*aS, V=cameraPosition-p; float d=length(V), c=dot(V/d,aDir); vB=pow(max(c,0.),90.); float f=smoothstep(-.05,.6,c)*.35+pow(max(c,0.),9.)*.7+vB*1.6; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; vZ=-v.z-.8; float px=.42*aS*uPx/max(1.,d); gl_PointSize=clamp(px*(2.2+2.6*vB)+3.,3.,320.); vC=aCol*f; if(v.z>-.4||f<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      /* glsl */ `in vec3 vC; in float vZ,vB; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p); vec2 q=abs(p); float s=exp(-q.y*26.)*exp(-q.x*3.)*.8; oRad=vec4((vC*(exp(-r*r*16.)*3.+exp(-r*4.5)*.42+s*vB)+vec3(dot(vC,vec3(.4)))*exp(-r*r*50.)*2.)*smoothstep(1.,.7,r)*softDepth(vZ),1.); }`)); this.lens.frustumCulled = false; reflected(this.lens);
  }

  /** Set every lamp for show time t. `beat(from, t)`: t in beats of the section that holds `from`, so a cue keeps its own count while the next one fades in; `dim` is the master fader. */
  update(t: number, beat: (from: number, t: number) => number, lights: Lights, dim: number): void {
    const cs = this.cues; let k = 0; while (k < cs.length - 1 && cs[k + 1]!.t <= t) k++; const cue = cs[k]!, prev = k ? cs[k - 1]! : null, f = prev && cue.fade > 0 ? clamp((t - cue.t) / cue.fade) : 1, b = beat(cue.t, t), b0 = f < 1 ? beat(prev!.t, t) : 0, D = this.dir.array as Float32Array, C = this.col.array as Float32Array;
    this.heads.forEach((h, i) => {
      const A = cue.look(h, b, t), B = f < 1 ? prev!.look(h, b0, t) : null, far = A?.len ?? B?.len ?? h.len; let d: V3 = A?.d ?? B?.d ?? azel(0, 1.2), c: V3 = A ? A.c : [0, 0, 0], vol = A?.vol ?? B?.vol ?? 0, surf = A?.surf ?? B?.surf ?? 0, w = A?.w ?? B?.w ?? 0.02; const gobo = A?.gobo ?? B?.gobo ?? 0;
      if (f < 1) { const q = easeIO(f), way = A && B ? Math.acos(clamp(A.d[0] * B.d[0] + A.d[1] * B.d[1] + A.d[2] * B.d[2], -1, 1)) : 0; if (A && B) { vol = mix(B.vol, A.vol, f); surf = mix(B.surf, A.surf, f); w = mix(B.w, A.w, q); }
        // a long way in a short time is made in the dark, as on a real stage; short ways are swept
        if (A && B && way / cue.fade > 0.8) { d = f < 0.5 ? B.d : A.d; c = f < 0.5 ? scale(B.c, 1 - smooth(0, 0.45, f)) : scale(c, smooth(0.5, 1, f)); } else { if (A && B) d = slerp(B.d, A.d, q); c = blend(B ? B.c : [0, 0, 0], c, f); } }
      c = scale(c, dim); const H = this.hold; if (H && H.k > 0 && h.g !== 'search') { d = slerp(d, at(h, H.p), easeIO(H.k)); const top = Math.max(...c), own = top > 0.02 ? blend(scale(c, 1 / top), H.c, 0.3) : H.c; c = blend(c, own, H.k); vol = mix(vol, 1, H.k); surf = mix(surf, 1.3, H.k); w = mix(w, 0.022, H.k); }
      D.set(d, i * 3); C.set(c, i * 3); if (c[0] + c[1] + c[2] < 0.004) return; const L = reach(h.x, h.y, h.z, d[0], d[1], d[2], far, h.g === 'floor' ? 1.2 : 2.6);
      lights.cone(h.x + d[0] * 0.24 * h.size, h.y + d[1] * 0.24 * h.size, h.z + d[2] * 0.24 * h.size, d[0], d[1], d[2], L, 0.13 * h.size, w, c[0], c[1], c[2], vol, L < far ? surf : 0, L < far ? gobo : 0);
    });
    (this.pd.array as Float32Array).set(D); (this.pc.array as Float32Array).set(C); this.dir.needsUpdate = this.col.needsUpdate = this.pd.needsUpdate = this.pc.needsUpdate = true;
  }
}
