import * as THREE from 'three';
import { material, mulberry, reflected, REFLECTED, spriteMaterial } from '../gl/shared';
import { FLOOR, FOUNTAIN, groundY, inside, PIT, STEPS, stepS, TREE, type V3 } from './site';

/** The people. One low-poly figure in a winter coat, placed 2,300 times; every one holds a candle and wears a light on the wrist. */
export interface Crowd { people: THREE.Mesh; /** those round the floor, once more, only for the reflection in it */ mirror: THREE.Mesh; candles: THREE.Points; bands: THREE.Points; hands: V3[]; count: number }
export const W = {
  /** x: candles lit up to this rank, y: candle level, z: arms raised, w: jump */
  uCr: { value: new THREE.Vector4(0, 1, 0, 0) }, uBeatC: { value: 0 }, /** wristbands: x level, y pattern, z phase, w width */ uBand: { value: new THREE.Vector4(0, 0, 0, 0) }, uBa: { value: new THREE.Color(1, 0, 0) }, uBb: { value: new THREE.Color(0, 0, 1) }, uCandleLit: { value: 0 },
};
/** Polonaise aisle, kept clear: the same way the procession walks. */
const AISLE: [number, number][] = [[12.7, 57.2], [15.6, 52.5], [18.5, 47.6], [24.6, 36.8], [24.9, 30], [22.6, 20.5], [22.3, 11.5], [19.2, 4.6], [13.5, 2.6]];
const toAisle = (x: number, z: number): number => { let m = 1e9; for (let i = 0; i < AISLE.length - 1; i++) { const [ax, az] = AISLE[i]!, [bx, bz] = AISLE[i + 1]!, dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };

function place(max: number): { x: number; y: number; z: number; h: number; s: number }[] {
  const r = mulberry(1312), out: { x: number; y: number; z: number; h: number; s: number }[] = [], cell = new Map<number, [number, number][]>(), key = (x: number, z: number) => Math.floor(x + 100) * 1000 + Math.floor(z + 100);
  const free = (x: number, z: number, d: number) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b] of cell.get(key(x + i, z + j)) ?? []) if (Math.hypot(a - x, b - z) < d) return false; return true; };
  const lamps: [number, number][] = [[-7, 23], [-2, 23], [3, 23], [8, 22], [13, 22], [18, 21], [25, 14], [24, 8], [24, 3], [24, -2], [23, -7], [23, -12], [-12, -12], [-5, -12], [3, -13]];
  for (let k = 0; k < 90000 && out.length < max; k++) {
    let x: number, z: number, dens = 1; const w = r();
    if (w < 0.62) { x = -21 + r() * 46; z = -25 + r() * 45; } else if (w < 0.86) { x = -21 + r() * 48; z = 18 + r() * 15; } else { x = -8 + r() * 34; z = 35 + r() * 18; dens = 0.42; }
    const f = Math.hypot(x - FLOOR.x, z - FLOOR.z); if (f < FLOOR.r + 1.35) continue; if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.r + 0.6 || Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + 1.6) continue;
    if (inside(PIT, x, z) || (x > 9.6 && x < 21.4 && z > -25.5 && z < -11.4)) continue; if (toAisle(x, z) < 1.75) continue; if (f < 11.6 && Math.abs(((((Math.atan2(z - FLOOR.z, x - FLOOR.x) - 0.6) / (Math.PI / 6)) % 1) + 1.5) % 1 - 0.5) * 5.4 < 0.8) continue; if (x < -20.6 || x > 27 || z < -24.6) continue; if (lamps.some(([a, b]) => Math.hypot(a - x, b - z) < 0.55)) continue; if (z > 33.5 && (z > 51 - 0.2 * x || x < -9 || (x > 4.5 && x < 21))) continue;
    dens *= f < 14 ? 1 : f < 20 ? 0.86 : 0.55; if (r() > dens) continue; const s = r() < 0.13 ? 0.62 + r() * 0.16 : 0.92 + r() * 0.17; if (!free(x, z, 0.5 + 0.35 * Math.max(0, f - 13) / 20)) continue;
    // on the steps people line up along a tread
    if (z < STEPS.south && stepS(x, z) > 0.2 && x < 17.5) { const q = stepS(x, z), t = 0.34, d = (Math.floor(q / t) + 0.55) * t - q; x += -STEPS.dz * d; z += STEPS.dx * d; }
    const y = groundY(x, z), up = z > 30; const h = Math.atan2((up ? 6 : FLOOR.x) - x, (up ? 62 : FLOOR.z) - z) + (r() - 0.5) * 0.7 + (f > 24 && !up ? 0.0 : 0); const l = cell.get(key(x, z)); if (l) l.push([x, z]); else cell.set(key(x, z), [[x, z]]); out.push({ x, y, z, h, s });
  }
  return out;
}

function figure(): THREE.BufferGeometry {
  // parts: 0 legs, 1 coat, 2 scarf, 3 face, 4 hat, 5 right arm (candle), 6 left arm (wristband), 7 pompom
  const P: number[] = [], N: number[] = [], K: number[] = [], ix: number[] = []; const loft = (part: number, rings: [number, number, number, number, number][], seg: number) => { const s = P.length / 3; rings.forEach(([y, rx, rz, cx, cz], j) => { const a = rings[Math.max(0, j - 1)]!, c = rings[Math.min(rings.length - 1, j + 1)]!, sl = -((c[1] - a[1]) / (c[0] - a[0] || 1e-3)); for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2, l = Math.hypot(1, sl); P.push(cx + Math.cos(t) * rx, y, cz + Math.sin(t) * rz); N.push(Math.cos(t) / l, sl / l, Math.sin(t) / l); K.push(part, y); } }); const up = rings[rings.length - 1]![0] > rings[0]![0]; for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = s + j * seg + i, b = s + j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; if (up) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); } };
  for (const q of [-1, 1]) loft(0, [[0, 0.075, 0.12, 0.095 * q, 0.03], [0.1, 0.065, 0.075, 0.095 * q, 0], [0.62, 0.085, 0.09, 0.09 * q, 0]], 6);
  loft(1, [[0.52, 0.215, 0.165, 0, 0], [0.95, 0.19, 0.145, 0, 0], [1.28, 0.215, 0.15, 0, 0], [1.42, 0.17, 0.12, 0, 0], [1.49, 0.07, 0.07, 0, 0]], 8); loft(2, [[1.40, 0.10, 0.10, 0, 0.01], [1.45, 0.115, 0.115, 0, 0.01], [1.51, 0.09, 0.09, 0, 0.01]], 8);
  loft(3, [[1.48, 0.06, 0.07, 0, 0.01], [1.55, 0.082, 0.098, 0, 0.01], [1.65, 0.086, 0.105, 0, 0.005]], 8); loft(4, [[1.63, 0.098, 0.115, 0, 0], [1.68, 0.102, 0.119, 0, 0], [1.76, 0.08, 0.095, 0, -0.01], [1.81, 0.02, 0.02, 0, -0.01]], 8); loft(7, [[1.79, 0.03, 0.03, 0, -0.01], [1.825, 0.045, 0.045, 0, -0.01], [1.86, 0.012, 0.012, 0, -0.01]], 6);
  for (const [part, x] of [[5, -0.24], [6, 0.24]] as const) loft(part, [[0, 0.056, 0.058, x, 0], [-0.21, 0.050, 0.051, x, 0], [-0.25, 0.049, 0.049, x, 0], [-0.29, 0.048, 0.047, x, 0], [-0.33, 0.047, 0.046, x, 0], [-0.37, 0.046, 0.046, x, 0], [-0.515, 0.040, 0.040, x, 0], [-0.52, 0.036, 0.05, x, 0], [-0.575, 0.034, 0.058, x, 0], [-0.63, 0.026, 0.044, x, 0], [-0.655, 0, 0, x, 0]], 6);
  loft(8, [[-0.05, 0.013, 0.013, 0, 0], [0.105, 0.013, 0.013, 0, 0], [0.108, 0, 0, 0, 0]], 6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(ix); return g;
}
/** Shared motion: where a point of person (pos, heading, size, seed) is now. Arms hang from the shoulder and bend forward to hold the candle, or go up. */
const MOVE = /* glsl */ `
uniform vec4 uCr; uniform float uBeatC; float gTh=0.; /* how far the arm is bent forward here, for the normals */
vec3 arm(vec3 p,float side,float lift){ /* p.y runs 0..-.6 down the arm */ float t=-p.y; float a=mix(.35,2.75+.2*side,lift), b=mix(1.75,.25,lift); const float e=.22,w=.13; /* straight, an elbow bent along an arc, straight */ float k=clamp((t-e)/w,0.,1.), th=a+b*k; vec2 o=vec2(sin(a),-cos(a))*min(t,e)+w/b*vec2(cos(a)-cos(th),sin(a)-sin(th))+vec2(sin(th),-cos(th))*max(0.,t-e-w); gTh=th; vec2 q=o+vec2(cos(th),sin(th))*p.z; return vec3(p.x*(1.-.30*(1.-lift)*smoothstep(.2,.6,t))+side*lift*.05,1.36+q.y,q.x); }
vec3 body(vec3 p,vec4 at,vec4 mo,float part,out float lift){ /* at = xyz + heading, mo = size, seed, rank, -; part 8: something upright in the right hand */
  vec3 held=p; bool up=part>7.5; if(up){ part=5.; p=vec3(-.21,-.61,0.); }
  float sd=mo.y; float ph=uBeatC*PI; float keen=.4+.6*fract(sd*7.3); lift=clamp(uCr.z*1.5-fract(sd*3.7)*.5,0.,1.); if(part>4.5&&part<6.5) p=arm(p,part<5.5?-1.:1.,part<5.5?lift*step(.35,fract(sd*11.)):lift*step(.12,fract(sd*17.))); if(up) p+=held;
  p*=mo.x; float sw=sin(ph*.5+sd*1.2)*.035*keen; p.x+=sw*p.y; p.z+=.02*sin(ph+sd*6.)*p.y*keen; if(lift>.0&&part>4.5&&part<6.5) p.x+=lift*.14*sin(ph*.5+sd*.6)*max(0.,p.y-1.3); p.y+=uCr.w*abs(sin(ph+floor(sd*3.)*.12))*.16*step(.3,fract(sd*5.));
  float c=cos(at.w),s=sin(at.w); return at.xyz+vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); }
`;

export function makeCrowd(max: number): Crowd {
  const q = place(max), n = q.length, at = new Float32Array(n * 4), mo = new Float32Array(n * 4), r = mulberry(5), hands: V3[] = [], src = [0, 1, 2].map((k) => { const a = k * 2.1 + 0.4; return [FLOOR.x + Math.cos(a) * 10, FLOOR.z + Math.sin(a) * 10] as const; });
  q.forEach((p, i) => { const seed = r(); at.set([p.x, p.y, p.z, p.h], i * 4); const rank = Math.min(1, Math.min(...src.map(([x, z]) => Math.hypot(p.x - x, p.z - z))) / 34 + r() * 0.05); mo.set([p.s, seed, rank, 0], i * 4); const f = 0.44 * p.s; hands.push([p.x + Math.sin(p.h) * f - Math.cos(p.h) * 0.2 * p.s, p.y + 1.42 * p.s, p.z + Math.cos(p.h) * f + Math.sin(p.h) * 0.2 * p.s]); });
  const g = new THREE.InstancedBufferGeometry(), f = figure(), near = q.map((p, i) => [Math.hypot(p.x - FLOOR.x, p.z - FLOOR.z), i] as const).filter(([d]) => d < 17).sort((a, b) => a[0] - b[0]).map(([, i]) => i); g.index = f.index; for (const k of ['position', 'normal', 'aK']) g.setAttribute(k, f.getAttribute(k)); const iat = new THREE.InstancedBufferAttribute(at, 4), imo = new THREE.InstancedBufferAttribute(mo, 4); g.setAttribute('aAt', iat); g.setAttribute('aMo', imo); g.instanceCount = n;
  const people = new THREE.Mesh(g, material(/* glsl */ `in vec3 position,normal; in vec2 aK; in vec4 aAt,aMo; out vec3 vP,vN; flat out vec4 vI; out vec2 vK; out vec3 vL;` + MOVE + /* glsl */ `
void main(){ float l; vec3 p=body(position,aAt,aMo,aK.x,l); float c=cos(aAt.w),s=sin(aAt.w); vec3 n=normal; n.yz=vec2(n.y*cos(gTh)+n.z*sin(gTh),n.z*cos(gTh)-n.y*sin(gTh)); vN=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); vP=p; vL=position; vK=vec2(aK.x,position.y); vI=vec4(aMo.y,aMo.z,aAt.w,aMo.x); gl_Position=length(aAt.xz-cameraPosition.xz)<1.05&&cameraPosition.y<aAt.y+3.4?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`,
    /* glsl */ `in vec3 vP,vN,vL; flat in vec4 vI; in vec2 vK; uniform vec4 uCr; uniform float uCandleLit; void main(){ CLIP(vP); vec3 n=normalize(vN); int k=int(vK.x+.5); float s=vI.x; float h=fract(s*13.7); vec3 coat=h<.3?vec3(.03,.035,.055):h<.5?vec3(.05,.05,.055):h<.62?vec3(.22,.05,.05):h<.72?vec3(.05,.10,.09):h<.82?vec3(.24,.19,.13):h<.90?vec3(.30,.17,.05):vec3(.16,.17,.22); float q=fract(s*29.3); vec3 acc=q<.2?vec3(.5,.05,.06):q<.4?vec3(.55,.52,.46):q<.55?vec3(.06,.12,.35):q<.7?vec3(.07,.25,.14):q<.85?vec3(.05,.05,.06):vec3(.48,.28,.06);
  vec3 alb=k==0?vec3(.03,.035,.05):k==1||k>4&&k<7?coat:k==2?acc:k==3?vec3(.50,.33,.25):k==4?mix(acc,vec3(.6,.57,.5),step(fract(vK.y*24.),.4)*step(.6,fract(s*41.))):vec3(.6,.57,.5); if(k==4&&fract(s*53.)<.22) alb=vec3(.12,.07,.04); if(k==7&&fract(s*61.)<.5) discard; if(k==8) alb=vec3(.60,.56,.46); if(k>4&&k<7&&vK.y<-.517) alb=fract(s*37.)<.55?acc:vec3(.12,.08,.06);
  if(k==3&&vL.z>.0){ float x=abs(vL.x); alb=mix(alb,vec3(.03,.02,.02),smoothstep(.0125,.008,length(vec2(x-.033,(vL.y-1.605)*.8)))); alb=mix(alb,vec3(.50,.10,.09),smoothstep(.006,.003,abs(vL.y-1.542-x*x*9.))*step(x,.030)); alb=mix(alb,vec3(.66,.26,.20),.5*smoothstep(.028,.0,length(vec2(x-.052,vL.y-1.57)))); }
  /* the candle in front warms the face, chest and hands */ float lit=step(vI.y,uCr.x)*uCr.y; vec3 fw=vec3(sin(vI.z),0.,cos(vI.z)); vec3 warm=vec3(1.,.52,.18)*lit*(k==8?1.6:k==3?.9:k==2||k==4?.45:k==1?.32*smoothstep(.7,1.35,vK.y):.4)*max(0.,dot(n,normalize(fw+vec3(0.,k==3?-.35:.1,0.)))); 
  put(alb*(ambient(vP,n)+warm*(.9+.12*sin(uTime*9.+s*60.))+vec3(1.,.5,.18)*uCandleLit*.05),alb,n,0.); }`, W));
  people.frustumCulled = false; const mg = new THREE.InstancedBufferGeometry(), sub = (a: Float32Array) => { const o = new Float32Array(near.length * 4); near.forEach((i, j) => o.set(a.subarray(i * 4, i * 4 + 4), j * 4)); return new THREE.InstancedBufferAttribute(o, 4); }; mg.index = f.index; for (const k of ['position', 'normal', 'aK']) mg.setAttribute(k, f.getAttribute(k)); mg.setAttribute('aAt', sub(at)); mg.setAttribute('aMo', sub(mo)); mg.instanceCount = near.length;
  const mirror = new THREE.Mesh(mg, people.material); mirror.frustumCulled = false; mirror.layers.set(REFLECTED);
  const pg = () => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); b.setAttribute('aAt', new THREE.BufferAttribute(at, 4)); b.setAttribute('aMo', new THREE.BufferAttribute(mo, 4)); return b; };
  const flame = /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; vec2 q=vec2(p.x*2.6,(p.y-.02)*1.5); float d=dot(p,p); oRad=vec4(vC*(exp(-dot(q,q)*9.)*1.9+exp(-d*3.2)*.16)*step(d,1.)*softDepth(vZ),1.); }`, disc = /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); oRad=vec4(vC*(exp(-d*9.)*1.5+exp(-d*2.8)*.24)*step(d,1.)*softDepth(vZ),1.); }`;
  const candles = new THREE.Points(pg(), spriteMaterial(/* glsl */ `in vec4 aAt,aMo; out vec3 vC; out float vZ;` + MOVE + /* glsl */ `
void main(){ float l; vec3 p=body(vec3(0.,.135,0.),aAt,aMo,8.,l); float on=smoothstep(aMo.z-.004,aMo.z+.01,uCr.x)*uCr.y; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; vZ=-v.z; float fl=.82+.18*sin(uTime*(8.+aMo.y*5.)+aMo.y*60.)*sin(uTime*3.1+aMo.y*20.); float px=.05*uPx/max(.4,vZ); float s=clamp(px*4.6,2.,64.); gl_PointSize=s; float e=min(1.,px*px*18./(s*s)); vC=vec3(1.,.52,.17)*on*fl*(2.6*e+.12*step(e,.999)); if(v.z>-.25||on<.01) gl_Position=vec4(2.,2.,2.,1.); }`, flame, W));
  const bands = new THREE.Points(pg(), spriteMaterial(/* glsl */ `in vec4 aAt,aMo; uniform vec4 uBand; uniform vec3 uBa,uBb; out vec3 vC; out float vZ;` + MOVE + /* glsl */ `
void main(){ float l; vec3 p=body(vec3(.24,-.46,0.),aAt,aMo,6.,l); vec2 d=aAt.xz-vec2(${FLOOR.x.toFixed(1)},${FLOOR.z.toFixed(1)}); float r=length(d),a=atan(d.y,d.x); float w; float ph=uBand.z; int m=int(uBand.y+.5);
  if(m==0) w=.5+.5*sin(r*.55-ph*3.1416); else if(m==1) w=step(.5,fract(a/6.2832*8.+ph*.25)); else if(m==2) w=pow(.5+.5*sin(a*2.+r*.22-ph*3.1416),2.); else if(m==3) w=step(.72,fract(aMo.y*17.+floor(ph*2.+aMo.y)*.618)); else w=step(.5,fract(floor((aAt.x+30.)/4.)*.5+floor(ph)*.5)); vec3 c=mix(uBa,uBb,m==1||m==4?w:fract(aMo.y*9.)<.5?w:1.-w); float k=uBand.x*(m==1||m==4?.8:.25+.95*w);
  vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; vZ=-v.z; float px=.05*uPx/max(.4,vZ); float s=clamp(px*4.,2.,50.); gl_PointSize=s; float e=min(1.,px*px*14./(s*s)); vC=c*k*(3.*e+.16*step(e,.999)); if(v.z>-.25||k<.01) gl_Position=vec4(2.,2.,2.,1.); }`, disc, W));
  for (const o of [candles, bands]) { o.frustumCulled = false; } reflected(candles); return { people, mirror, candles, bands, hands, count: n };
}
