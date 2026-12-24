import * as THREE from 'three';
import { material, reflected } from '../gl/shared';
import { PROJECTION, PJ } from './projection';
import { Frame, Shell, type Opening } from './shell';
import { dtm, FACADE, FRONT, TOWER, TURRET, type City, type V2, type V3 } from './site';

/**
 * The Sulkowski Castle, north front modelled from photographs on the surveyed footprint: octagonal turret, five bays over an
 * arcade, crenellated tower. The other sides get regular windows; the roof is the surveyed one.
 */
export interface Feature { q: number; y0: number; y1: number; w: number; arch: boolean; round: boolean; id: number }
/** Openings on the front in projection coordinates (metres from the tower's west corner), for the facade map. */
export const FEATURES: Feature[] = [];
/** Window numbers the music plays: 0-4 arched, 5-9 attic (both left to right as seen from the square), 10 tower, 11 oculus, 12-14 belfry, 15-22 turret, 23-27 arcade. */
export const KEYS = 28;
export const toFront = (x: number, z: number): number => (x - FRONT.x) * FRONT.tx + (z - FRONT.z) * FRONT.tz;

const BACK: V2[] = [[23.47, 63.17], [21.97, 72.34], [28.11, 73.67], [25.27, 84.16], [22.58, 92.35], [20.25, 98.77], [21.33, 99.09], [20.38, 101.59], [22.09, 102.34], [20.31, 106.85], [18.72, 106.15], [17.78, 108.26], [12.97, 116.71], [5.79, 112.5], [5.21, 113.6], [-0.15, 110.05], [-10.91, 102.55], [-15.47, 99.05], [-19.88, 94.67], [-14.98, 86.08], [-17.55, 85.41], [-15.45, 76.37], [-17.35, 75.94], [-16.41, 71.82], [-14.57, 72.27], [-11.9, 61.2]];
const COURT: V2[] = [[9.75, 98.79], [16.87, 77.82], [0.12, 74.87], [-3.17, 89.65]];
export const BAYS = [2.17, 5.6, 9.42, 13.2, 17.15];
export const turretPath = (r: number): V2[] => Array.from({ length: 8 }, (_, k): V2 => { const a = ((-127.5 + k * 45) * Math.PI) / 180; return [TURRET.x + Math.cos(a) * r, TURRET.z + Math.sin(a) * r]; });
const CORNICE: V2[] = [[0, 21.7], [0.13, 21.78], [0.13, 22.5], [0.5, 22.58], [0.62, 22.72], [0.62, 23.02], [0.74, 23.14], [0.74, 23.42], [0, 23.6]], CMAT = [3, 3, 2, 2, 2, 2, 2, 4];

export function castleGeometry(c: City): THREE.BufferGeometry {
  const s = new Shell(), feat = (f: Frame, o: Opening) => { const p = f.at(o.u, 0); FEATURES.push({ q: toFront(p[0], p[2]), y0: o.y0, y1: o.y1, w: o.w * Math.abs(f.tx * FRONT.tx + f.tz * FRONT.tz), arch: !!o.arch, round: !!o.round, id: o.id ?? 99 }); };
  // --- main front
  const n = new Frame(FACADE.a, FACADE.b), L = n.len, W = [1.82, 2.63, 2.53, 2.65, 1.7];
  const ground: Opening[] = BAYS.map((u, i) => ({ u, w: W[i]!, y0: 6.1, y1: i === 0 ? 9.9 : 10.65, arch: true, depth: i < 3 ? 2 : i === 3 ? 1.1 : 0.3, back: i < 3 ? 11 : i === 3 ? 7 : 0, id: 23 + i }));
  s.wall(n, 0, L, 3.6, 11.6, ground, 1);
  for (const g of ground) { feat(n, g); s.trim(n, g, 0.34, 0.06, 2, false); s.box(n, g.u - 0.16, g.u + 0.16, g.y1 - 0.05, g.y1 + 0.62, 0, 0.13, 2); }
  const first: Opening[] = BAYS.map((u, i) => ({ u, w: 1.78, y0: 12.15, y1: 17.3, arch: true, id: 4 - i })), attic: Opening[] = BAYS.map((u, i) => ({ u, w: 1.62, y0: 19.35, y1: 20.55, id: 9 - i }));
  s.wall(n, 0, L, 11.6, 18.6, first, 0); s.wall(n, 0, L, 18.6, 21.7, attic, 0);
  for (const o of first) { feat(n, o); s.trim(n, o, 0.2, 0.07); const q = { ...o, w: o.w + 0.72, y1: o.y1 + 0.36, y0: 15.2 }; s.trim(n, q, 0.17, 0.13, 2, false); for (const d of [-1, 1]) s.box(n, o.u + d * 1.34 - 0.17, o.u + d * 1.34 + 0.17, 15.98, 16.2, 0, 0.16, 2); }
  for (const o of attic) { feat(n, o); const r = 0.17, h = o.w / 2; s.box(n, o.u - h - r, o.u + h + r, o.y1, o.y1 + r, 0, 0.07, 2); s.box(n, o.u - h - r, o.u + h + r, o.y0 - r, o.y0, 0, 0.09, 2); s.box(n, o.u - h - r, o.u - h, o.y0, o.y1, 0, 0.07, 2); s.box(n, o.u + h, o.u + h + r, o.y0, o.y1, 0, 0.07, 2); }
  const front: V2[] = [FACADE.a, FACADE.b]; s.sweep(front, false, CORNICE, CMAT); s.brackets(front, false, 21.86, 22.52, 0.44, 0.24, 0.62, 3);
  s.box(n, 0, L, 11.5, 11.82, 0, 1.05, 2); s.brackets(front, false, 11.0, 11.5, 0.75, 0.26, 3.75 / 2, 2); s.rect(n, 0, L, 11.82, 12.92, 0.98, 6); s.box(n, 0, L, 12.88, 12.95, 0.94, 1.02, 13);
  s.face([n.at(0, 23.58, 0.5), n.at(L, 23.58, 0.5), n.at(L, 24.16, -2.8), n.at(0, 24.16, -2.8)], [0, 1, 0], 4);
  // --- tower
  const T: V2[] = [TOWER.nw, TOWER.ne, TOWER.se, TOWER.sw];
  T.forEach((a, k) => {
    const f = new Frame(a, T[(k + 1) % 4]!), m = f.len / 2, show = k === 0 || k === 3; s.rect(f, 0, f.len, 3.6, 11.7, 0, 0);
    const win: Opening = { u: m, w: 1.28, y0: 13.35, y1: 16.6, arch: true, id: k === 0 ? 10 : 40 }, eye: Opening = { u: m, w: 1.3, y0: 19.45, y1: 20.75, round: true, id: k === 0 ? 11 : 41 };
    s.wall(f, 0, f.len, 11.7, 18.6, show ? [win] : [], 0); s.wall(f, 0, f.len, 18.6, 22.2, show ? [eye] : [], 0);
    if (show) {
      if (k === 0) { feat(f, win); feat(f, eye); }
      s.trim(f, win, 0.24, 0.1); s.box(f, m - 1.15, m + 1.15, 17.25, 17.5, 0, 0.32, 2); s.trim(f, eye, 0.2, 0.09);
      s.box(f, m - 1.5, m + 1.5, 12.7, 13.0, 0, 1.15, 2); for (const d of [-1.05, 1.05]) s.box(f, m + d - 0.14, m + d + 0.14, 12.0, 12.7, 0, 0.8, 2);
      const b: V2[] = [f.at(m + 1.4, 0, 0.1), f.at(m + 1.4, 0, 1.03), f.at(m - 1.4, 0, 1.03), f.at(m - 1.4, 0, 0.1)].map((p): V2 => [p[0], p[2]]).reverse(); s.balustrade(b, false, 13.0, 0.85, 3, 2);
      for (let i = 0, y = 4.6; y < 22; i++, y += 0.53) { const q = i % 2 ? 1.15 : 0.78; s.box(f, 0, q, y, y + 0.47, 0, 0.07, 2); s.box(f, f.len - (i % 2 ? 0.78 : 1.15), f.len, y, y + 0.47, 0, 0.07, 2); }
    }
  });
  s.sweep(T, true, [[0, 22.1], [0.12, 22.2], [0.12, 22.9], [0.55, 22.98], [0.72, 23.1], [0.72, 23.42], [0, 23.46]], [3, 3, 2, 2, 2, 2]); s.brackets(T, true, 22.3, 22.92, 0.5, 0.25, 0.6, 3); s.balustrade(Shell.offset(T, true, 0.48), true, 23.44, 0.95, 3, 3);
  const top = Shell.offset(T, true, -0.95);
  top.forEach((a, k) => {
    const f = new Frame(a, top[(k + 1) % 4]!), m = f.len / 2, o: Opening[] = [-1.2, 0, 1.2].map((d, i) => ({ u: m + d, w: 0.8, y0: 25.0, y1: 27.0, arch: true, id: k === 0 ? 14 - i : 42 }));
    s.wall(f, 0, f.len, 23.4, 29.3, o, 0); for (const w of o) { if (k === 0) feat(f, w); s.trim(f, w, 0.15, 0.08); } s.box(f, m - 1.95, m + 1.95, 24.8, 24.97, 0, 0.14, 2);
    s.box(f, 0, 0.55, 23.4, 29.2, 0, 0.09, 2); s.box(f, f.len - 0.55, f.len, 23.4, 29.2, 0, 0.09, 2); s.box(f, 0.55, f.len - 0.55, 28.75, 29.2, 0, 0.09, 2);
    const na = 13, st = (f.len - 1.1) / na; for (let i = 0; i < na; i++) s.ring(f, 0.55 + (i + 0.5) * st, 28.6, st * 0.33, st * 0.5, 0, Math.PI, 6, 0.09, 2);
  });
  s.sweep(top, true, [[0, 29.2], [0.1, 29.25], [0.1, 29.95], [0.55, 30.02], [0.62, 30.12], [0.62, 30.95], [0.22, 30.95], [0.22, 30.4]], [3, 3, 2, 2, 2, 10, 2]); s.brackets(top, true, 29.36, 29.98, 0.5, 0.22, 0.5, 3);
  const par = Shell.offset(top, true, 0.62); par.forEach((a, k) => { const f = new Frame(a, par[(k + 1) % 4]!), nm = 9, st = f.len / nm; for (let i = 0; i < nm; i++) { const u = i * st + (i === 0 ? 0 : st * 0.2), e = (i + 1) * st - (i === nm - 1 ? 0 : st * 0.2); s.box(f, u, e, 30.95, 31.7, -0.4, 0, 2); s.face([f.at(u, 31.705, -0.4), f.at(e, 31.705, -0.4), f.at(e, 31.705, 0), f.at(u, 31.705, 0)], [0, 1, 0], 10); } });
  const apex: V3 = [-6.2, 32.7, 56.73]; const rim = Shell.offset(top, true, 0.25); rim.forEach((a, k) => { const b = rim[(k + 1) % 4]!; s.face([[a[0], 30.42, a[1]], [b[0], 30.42, b[1]], apex], [0, 1, 0], 4); });
  s.box(new Frame([-6.24, 56.73], [-6.16, 56.73]), 0, 0.08, 32.6, 41, -0.04, 0.04, 13);
  // --- turret
  const tb = turretPath(TURRET.r + 0.14), tp = turretPath(TURRET.r); s.sweep(tb, true, [[0, 2.6], [0, 11.45], [0.18, 11.55], [0.18, 11.85], [-0.14, 11.98]], [1, 2, 2, 2]); s.sweep(tp, true, [[0, 17.2], [0.16, 17.28], [0.16, 17.58], [0, 17.66]], [2, 2, 2]);
  tp.forEach((a, k) => {
    const f = new Frame(a, tp[(k + 1) % 8]!), m = f.len / 2, vis = k <= 3 || k === 7; const kk = [1, 0, 2, 3][k] ?? 3;
    const lo: Opening = { u: m, w: 1.12, y0: 13.0, y1: 15.7, id: k < 4 ? 15 + kk : 43 }, hi: Opening = { u: m, w: 1.12, y0: 18.75, y1: 21.3, id: k < 4 ? 19 + kk : 43 };
    s.wall(f, 0, f.len, 11.9, 17.4, vis ? [lo] : [], 0); s.wall(f, 0, f.len, 17.4, 23.1, vis ? [hi] : [], 0);
    if (vis) for (const o of [lo, hi]) { s.trim(f, o, 0.15, 0.07); s.box(f, m - 0.8, m + 0.8, o.y0 - 0.16, o.y0, 0, 0.14, 2); if (k < 3 || k === 7) feat(f, o); }
  });
  s.sweep(tp, true, [[0, 22.9], [0.08, 23.0], [0.08, 23.85], [0.55, 23.95], [0.68, 24.08], [0.68, 24.62], [0.2, 24.8]], [2, 2, 2, 2, 2, 4]); s.brackets(tp, true, 23.1, 23.9, 0.48, 0.2, 0.46, 2);
  const te = Shell.offset(tp, true, 0.3); te.forEach((a, k) => { const b = te[(k + 1) % 8]!; s.face([[a[0], 24.76, a[1]], [b[0], 24.76, b[1]], [TURRET.x, 26.35, TURRET.z]], [0, 1, 0], 4); });
  s.box(new Frame([TURRET.x - 0.05, TURRET.z], [TURRET.x + 0.05, TURRET.z]), 0, 0.1, 26.2, 29.4, -0.05, 0.05, 13); s.box(new Frame([TURRET.x - 0.18, TURRET.z], [TURRET.x + 0.18, TURRET.z]), 0, 0.36, 26.3, 26.7, -0.18, 0.18, 13);
  // --- the other sides
  for (let i = 0; i < BACK.length - 1; i++) {
    const f = new Frame(BACK[i]!, BACK[i + 1]!), nw = f.len < 2.4 ? 0 : Math.max(1, Math.floor(f.len / 3.3)), at = (k: number) => ((k + 0.5) * f.len) / nw, id = 50 + i * 8, mk = (w: number, y0: number, y1: number, q: number): Opening[] => Array.from({ length: nw }, (_, k) => ({ u: at(k), w, y0, y1, id: id + k + q * 131 }));
    const a = mk(1.15, 8.1, 10.1, 0), b = mk(1.25, 13.0, 15.8, 1), d = mk(1.15, 18.4, 20.3, 2); s.wall(f, 0, f.len, -1.5, 11.6, a, 0); s.wall(f, 0, f.len, 11.6, 17.4, b, 0); s.wall(f, 0, f.len, 17.4, 21.7, d, 0); for (const o of [...a, ...b, ...d]) s.trim(f, o, 0.16, 0.06);
    if (f.len > 4) for (let y = 5, j = 0; y < 21.4; y += 0.56, j++) { const q = j % 2 ? 0.95 : 0.65; s.box(f, 0, q, y, y + 0.5, 0, 0.05, 2); s.box(f, f.len - q, f.len, y, y + 0.5, 0, 0.05, 2); }
  }
  s.sweep(BACK, false, CORNICE, CMAT); s.brackets(BACK, false, 21.86, 22.52, 0.42, 0.24, 0.8, 3); s.sweep(BACK, false, [[0, 11.45], [0.1, 11.5], [0.1, 11.75], [0, 11.8]], [2, 2, 2]);
  // courtyard, roof, chimneys
  COURT.forEach((a, i) => { const f = new Frame(a, COURT[(i + 1) % 4]!), nw = Math.floor(f.len / 3), o: Opening[] = Array.from({ length: nw }, (_, k) => ({ u: ((k + 0.5) * f.len) / nw, w: 1.1, y0: 16.5, y1: 18.8, id: 300 + i * 9 + k })); s.wall(f, 0, f.len, 12.5, 23, o, 0); });
  s.face(COURT.map((p): V3 => [p[0], 13.2, p[1]]), [0, 1, 0], 12);
  let v = 0; for (const m of c.rpoly) { const p: V3[] = [], flat: THREE.Vector2[] = []; for (let i = 0; i < m; i++, v++) { const q: V3 = [c.rvert[v * 3]! / 50, c.rvert[v * 3 + 1]! / 50 + 0.25, c.rvert[v * 3 + 2]! / 50]; p.push(q); flat.push(new THREE.Vector2(q[0], -q[2])); } for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) s.face([p[t[0]!]!, p[t[1]!]!, p[t[2]!]!], [0, 1, 0], 4); }
  for (const [x, z, h] of [[3.6, 66.4, 28.4], [12.8, 69.2, 28.6], [17.4, 63.4, 26.6], [-8.4, 74, 28.4], [-10, 82, 28.6], [21.4, 78, 28.6], [18, 90, 28.4], [2, 101, 28.4]] as V3[]) { const f = new Frame([x - 0.5, z], [x + 0.5, z]); s.box(f, 0, 1, 22.5, h, -0.42, 0.42, 9); s.box(f, -0.1, 1.1, h, h + 0.22, -0.52, 0.52, 9); s.face([f.at(-0.1, h + 0.23, -0.52), f.at(1.1, h + 0.23, -0.52), f.at(1.1, h + 0.23, 0.52), f.at(-0.1, h + 0.23, 0.52)], [0, 1, 0], 10); }
  // terrace at the foot of the tower, brick wall over Zamkowa street
  const ter: V2[] = [[-15.2, 58.6], [-11.6, 46.4], [0.9, 50], [0.3, 54.2]]; s.sweep(ter, false, [[0, 3.2], [0, 6.45], [0.14, 6.5], [0.14, 6.78], [-0.2, 6.8]], [8, 2, 2, 2]); s.face(ter.map((p): V3 => [p[0], 6.79, p[1]]), [0, 1, 0], 8); s.balustrade(ter, false, 6.8, 0.95, 3, 2);
  const wallE: V2[] = [[24.6, 47.2], [29.2, 47.4], [32.6, 56], [34, 67.5], [30.4, 73.2], [29.4, 84], [26.6, 94]]; s.sweep(wallE, false, [[0, -1.6], [0, 5.1], [0.12, 5.15], [0.12, 5.4], [-0.35, 5.42]], [9, 2, 2, 10]); s.sweep(wallE, false, [[-0.1, 5.4], [-0.1, 6.45]], [6]);
  void dtm; return s.geometry();
}

const FS = /* glsl */ `
in vec3 vP; flat in vec3 vN; in vec4 vD; flat in vec4 vE; uniform vec3 uUp,uUpTop,uWinCol; uniform float uWin[${KEYS}]; uniform float uSnowRoof;
` + PROJECTION + /* glsl */ `
float joints(vec2 p,vec2 s,float w,float f){ vec2 g=p/s; g.x+=.5*mod(floor(g.y),2.); vec2 q=abs(fract(g)-.5); return max(smoothstep(.5-(w+f)/s.x,.5-w*.4/s.x,q.x),smoothstep(.5-(w+f)/s.y,.5-w*.4/s.y,q.y)); }
void main(){
  CLIP(vP); vec3 p=vP, n=normalize(vN); int mat=int(vD.x+.5); int id=int(vD.y+.5); vec2 uv=vD.zw; float fw=max(max(fwidth(uv.x),fwidth(uv.y)),.002); vec3 amb=ambient(p,n), rad=vec3(0.), alb; float n1=texture(uNoise,uv*.11).r, n2=texture(uNoise,uv*.9).g; float screen=0.;
  float detail=smoothstep(.22,.05,fw);
  if(mat==5||mat==7){ /* glazing: local metres from the sill centre */
    float w=vE.x,h=vE.y,a=vE.z; vec2 q=uv; float r=w*.5; float spring=h-r; float arch=a>.5&&a<1.5?1.:0.; float bars=0.;
    if(a>1.5){ q.y-=r; float l=length(q); bars=max(smoothstep(.05+fw,.05,abs(q.x)),smoothstep(.05+fw,.05,abs(q.y))); bars=max(bars,smoothstep(.05+fw,.05,abs(l-r*.55))); bars=max(bars,smoothstep(r-.12-fw,r-.12,l)); }
    else { float nx=w>1.4?4.:2., ny=max(2.,floor((arch>.5?spring:h)/.62)); float cx=abs(fract(q.x/w*nx)-.5)/nx*w, cy=abs(fract(q.y/(arch>.5?spring:h)*ny)-.5)/ny*(arch>.5?spring:h); bars=max(smoothstep(w/nx*.5-.035-fw,w/nx*.5-.03,cx),smoothstep((arch>.5?spring:h)/ny*.5-.035-fw,(arch>.5?spring:h)/ny*.5-.03,cy)*step(q.y,arch>.5?spring:h));
      bars=max(bars,smoothstep(.075+fw,.07,abs(q.x))*step(1.,w)); bars=max(bars,smoothstep(r-.09-fw,r-.085,abs(q.x)));
      if(arch>.5&&q.y>spring){ vec2 e=vec2(q.x,q.y-spring); float an=atan(e.y,e.x)/PI*5.; bars=max(smoothstep(.04+fw,.035,(.5-abs(fract(an)-.5))*length(e)*.62),smoothstep(r-.1-fw,r-.095,length(e))); bars=max(bars,smoothstep(.05+fw,.045,abs(length(e)-r*.38))); }
      if(arch>.5) bars=max(bars,smoothstep(.07+fw,.065,abs(q.y-spring))); }
    if(mat==7){ alb=vec3(.10,.035,.015)*(.7+.6*texture(uNoise,uv*vec2(3.,.4)).r); float pn=max(smoothstep(.06,.03,abs(abs(uv.x)-.62)),smoothstep(.06,.03,abs(fract(uv.y/1.15)-.5)*1.15)); alb*=1.-.5*pn; if(uv.y>spring){ alb=vec3(.02); rad+=vec3(1.,.62,.28)*(1.-bars)*(.1+uWin[26]); } }
    else { float b=id<${KEYS}?uWin[id]:step(1.-uCityLit*.8,hash1(float(id)*1.7))*(.3+.6*hash1(float(id)*3.1)); vec3 wc=id<${KEYS}?uWinCol:mix(vec3(1.,.62,.28),vec3(1.,.82,.58),hash1(float(id)*5.3));
      float glow=(.55+.45*smoothstep(h,0.,q.y+(a>1.5?r:0.)))*(.8+.35*n1); alb=mix(vec3(.02,.025,.03),vec3(.30,.27,.22),bars); rad+=wc*b*glow*(1.-bars*.93); vec3 V=normalize(p-cameraPosition); vec3 R=reflect(V,n); rad+=(1.-bars)*mix(uGroundAmb,uSkyAmb,sat(R.y*2.+.5))*.35; }
    screen=.25; }
  else if(mat==6){ /* wrought iron: bars, rails and scrolls */
    vec2 g=vec2(fract(uv.x/.62)-.5,(uv.y-vD.w)*0.+fract((uv.y-.9)/1.1)); float y=g.y; float o=smoothstep(.018+fw,.012,abs(abs(g.x)-.5)*.62); vec2 c=vec2(g.x*.62,(y-.5)*1.1); float l=length(c-vec2(0.,.12)); o=max(o,smoothstep(.016+fw,.01,abs(l-.17))); o=max(o,smoothstep(.016+fw,.01,abs(length(c+vec2(0.,.23))-.13))); o=max(o,step(.955,y)+step(y,.05)); if(o<.45) discard; alb=vec3(.02); }
  else if(mat==4){ float seam=abs(fract((abs(n.x)>abs(n.z)?p.z:p.x)/.62)-.5)*.62; float sn=smoothstep(.44,.60,texture(uNoise,p.xz*.05).r*.6+texture(uNoise,p.xz*.22).g*.3+.24+uSnowRoof*.35-(1.-n.y)*.75); alb=mix(vec3(.10,.19,.165)*(.7+.6*n1),vec3(.66,.70,.78),sn); alb*=1.-.35*smoothstep(.035+fw,.02,seam)*(1.-sn*.6)*detail; }
  else if(mat==3){ alb=vec3(.42,.095,.045)*(.8+.4*n2); screen=.9; }
  else if(mat==9){ float j=joints(uv,vec2(.27,.085),.006,fw); alb=vec3(.27,.095,.06)*(.65+.7*hash2(floor(uv/vec2(.27,.085)+vec2(.5*mod(floor(uv.y/.085),2.),0.))))*(1.-.45*j*smoothstep(.06,.02,fw)); }
  else if(mat==10){ alb=vec3(.68,.72,.80); }
  else if(mat==13){ alb=vec3(.03); }
  else if(mat==12){ vec2 g=abs(fract(p.xz/1.6)-.5); float b=smoothstep(.44,.48,max(g.x,g.y)); alb=mix(vec3(.02),vec3(.2),b); rad+=(1.-b)*vec3(1.,.66,.34)*.22*(.4+uCityLit); }
  else if(mat==8){ float j=joints(uv,vec2(1.2,.5),.012,fw); alb=vec3(.40,.37,.32)*(.75+.4*n1)*(1.-.3*j*detail); screen=.8; }
  else { alb=mat==2?vec3(.80,.76,.67):vec3(.74,.68,.565); alb*=.86+.2*n1+.06*(n2-.5); screen=1.;
    if(mat==1){ float j=joints(uv,vec2(1.05,.46),.028,fw); alb*=1.-.5*j*detail; } else if(mat==0||mat==11){ float j=joints(uv,vec2(1.15,.52),.008,fw); alb*=1.-.13*j*detail; }
    /* rain streaks and soot under ledges */
    alb*=1.-.16*smoothstep(.45,.8,texture(uNoise,vec2(uv.x*.55,uv.y*.035)).b); if(mat==11){ int k=id-23; alb*=.8; rad+=alb*vec3(1.,.58,.25)*(.35+uWin[id]*1.6)*exp(-pow(length(uv-vec2(0.,2.7))*.55,2.)); } }
  /* floodlights at the foot of the walls and on the gallery */
  if(abs(n.y)<.75&&mat!=5&&mat!=7){ float h=p.y-5.8; float sc=.48+.52*pow(.5+.5*cos((dot(p.xz,vec2(FT.x,FT.y))-1.2)*6.2832/3.82),1.5); float tw=smoothstep(23.6,24.2,p.y)*step(p.x,1.); vec3 up=uUp*(exp(-max(h,0.)*.105)*sc*1.25+.10)*(1.-tw)+uUpTop*tw*exp(-(p.y-24.)*.16)*1.5; float und=max(0.,-n.y)*.6; rad+=alb*up*(.55+.45*abs(dot(n,vec3(FT.y,0.,-FT.x)))+und); }
  else if(n.y<-.7) rad+=alb*uUp*.5;
  rad+=alb*amb;
  /* the projectors on the square paint whatever faces them */
  if(screen>0.&&uPjOn>.001){ vec3 L=normalize(vec3(4.,7.,-16.)-p); float k=max(dot(n,L),0.); k=smoothstep(.0,.5,k)*step(p.z,74.); if(k>0.){ vec2 q=vec2(dot(p.xz-FO,FT),p.y); vec3 c=show(q,fw); rad+=alb*c*k*screen*1.35; } }
  put(rad,mat==5?vec3(.03):alb,n,0.);
}`;

export const C = {
  uUp: { value: new THREE.Color() }, uUpTop: { value: new THREE.Color() }, uWinCol: { value: new THREE.Color(1, 0.62, 0.28) }, uWin: { value: new Float32Array(KEYS) }, uSnowRoof: { value: 0 }, ...PJ,
};
export function makeCastle(c: City): THREE.Mesh {
  const m = new THREE.Mesh(castleGeometry(c), material(/* glsl */ `in vec3 position,normal; in vec4 aD,aE; out vec3 vP; flat out vec3 vN; out vec4 vD; flat out vec4 vE; void main(){ vP=position; vN=normal; vD=aD; vE=aE; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, FS, C, { side: THREE.DoubleSide }));
  m.frustumCulled = false; return reflected(m);
}
