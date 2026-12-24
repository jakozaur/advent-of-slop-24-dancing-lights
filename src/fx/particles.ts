import * as THREE from 'three';
import { mulberry, reflected, spriteMaterial } from '../gl/shared';
import { FACADE, FLOOR, FOUNTAIN, groundY, TOWER, yLow } from '../world/site';

/**
 * Sparks, paper and snow. Nothing is simulated step by step: every particle works out from the show time when it was last born, asks the
 * cue curve whether its nozzle was open at that moment, and falls from there. So the show can be scrubbed.
 */
/** Rows of the cue-curve texture. */
export const CURVE = { ring: 0, cornice: 1, tower: 2, water: 3 } as const;
const G = { uWarm: { value: 1 } };
export function makeSparks(k = 1): THREE.Points {
  // kinds: 0 fountains round the floor, 1 curtain from the cornice, 2 tower top, 3 the fountain of the children (water made of light)
  const pos: number[] = [], par: number[] = [], r = mulberry(99), add = (kind: number, n: number, p: () => [number, number, number], s: () => number) => { for (let i = 0; i < n * k; i++) { pos.push(...p()); par.push(kind, r(), r(), s()); } };
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, x = FLOOR.x + Math.cos(a) * 9.45, z = FLOOR.z + Math.sin(a) * 9.45, y = groundY(x, z) + 0.15; add(0, 190, () => [x, y, z], () => i / 16); }
  const { a, b } = FACADE; add(1, 3600, () => { const f = r(); return [a[0] + (b[0] - a[0]) * f + 0.17 * 1.0, 23.5, a[1] + (b[1] - a[1]) * f - 0.95]; }, () => r());
  const { nw, ne, sw, se } = TOWER; for (const [p, q] of [[nw, ne], [ne, se], [se, sw], [sw, nw]] as const) for (const f of [0.15, 0.5, 0.85]) add(2, 130, () => [p[0] + (q[0] - p[0]) * f, 31.7, p[1] + (q[1] - p[1]) * f], () => f);
  for (let i = 0; i < 14; i++) { const an = (i / 14) * Math.PI * 2, x = FOUNTAIN.x + Math.cos(an) * 1.9, z = FOUNTAIN.z + Math.sin(an) * 1.9; add(3, 70, () => [x, yLow(x, z) + 0.4, z], () => an); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(par, 4));
  const m = new THREE.Points(g, spriteMaterial(/* glsl */ `in vec3 position; in vec4 aS; uniform float uWarm; out vec3 vC; out float vZ;
void main(){ int k=int(aS.x+.5); float T=k==0?1.15:k==1?2.1:k==2?1.5:1.3; float n=floor(uShow/T+aS.y), age=(uShow/T+aS.y-n)*T, born=uShow-age; vec3 h=hash3(aS.z*91.+n*7.31+aS.y*13.); float lv=born<0.?0.:curve(k,born); vec3 v; vec3 p=position; float lum,life=T; vec3 c;
  if(k==0){ float a=h.x*6.2832, sp=.55*sqrt(h.y); v=vec3(cos(a)*sp,(5.4+2.2*h.z)*(.55+.45*lv),sin(a)*sp); p+=v*(1.-exp(-age*1.1))/1.1+vec3(0.,-4.2*age*age*.72,0.); life=.55+.6*h.y; }
  else if(k==1){ v=vec3((h.x-.5)*.5,-.4*h.y,-.3-.6*h.z); p+=v*age+vec3(0.,-3.9*age*age,0.)+vec3(.12*sin(age*9.+h.x*30.),0.,0.); life=1.25+.85*h.y; }
  else if(k==2){ float a=h.x*6.2832; v=vec3(cos(a)*(1.2+2.2*h.y),6.5+3.*h.z,sin(a)*(1.2+2.2*h.y)); p+=v*(1.-exp(-age*.9))/.9+vec3(0.,-3.6*age*age,0.); life=.8+.7*h.y; }
  else { vec2 d=normalize(vec2(${FOUNTAIN.x.toFixed(2)},${FOUNTAIN.z.toFixed(2)})-position.xz); float hh=.8+.35*sin(uTime*1.6+aS.w*2.); v=vec3(d.x*1.15,4.7*hh,d.y*1.15); p+=v*age+vec3(0.,-4.4*age*age,0.)+(h-.5)*.12; life=T; }
  float q=age/life; float on=step(h.x*.98+.01,lv)*step(q,1.); float tw=.55+.45*sin(uTime*37.+h.y*90.); vec3 hot=mix(vec3(1.,.93,.72),vec3(1.,.42,.09),smoothstep(.25,1.,q)); c=k==3?mix(vec3(.35,.65,1.),vec3(1.,.95,.8),h.z*h.z):hot; lum=k==3?.9*(1.-q*.6):(1.-q)*(1.-q)*3.4*tw+.3*(1.-q);
  float gy=.13; if(p.y<gy&&k<3){ p.y=gy; lum*=.35; } vec4 w=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*w; vZ=-w.z; float px=.045*uPx/max(.5,vZ); float s=clamp(px*3.2,1.8,34.); gl_PointSize=s; float e=min(1.,px*px*12./(s*s)); vC=c*lum*on*uWarm*(2.2*e+.34*step(e,.999)); if(on<.5||w.z>-.4) gl_Position=vec4(2.,2.,2.,1.); }`,
    /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); oRad=vec4(vC*(exp(-d*9.)*1.6+exp(-d*3.)*.22)*step(d,1.)*softDepth(vZ),1.); }`, G)); m.frustumCulled = false; return reflected(m);
}
/** Paper cuttings shot over the crowd: they catch the light as they turn over. x: seconds since the last volley, y: its number. */
export const PAPER = { uShot: { value: new THREE.Vector2(1e3, 0) } };
export function makePaper(n = 2600): THREE.Points {
  const r = mulberry(41), par = new Float32Array(n * 4), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = ((i % 8) / 8) * Math.PI * 2 + 0.3; pos.set([FLOOR.x + Math.cos(a) * 9.6, 0.6, FLOOR.z + Math.sin(a) * 9.6], i * 3); par.set([r(), r(), r(), a], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(par, 4));
  const m = new THREE.Points(g, spriteMaterial(/* glsl */ `in vec3 position; in vec4 aS; uniform vec2 uShot; out vec3 vC; out float vZ,vF;
void main(){ float age=uShot.x-aS.x*.35; vec3 h=hash3(aS.y*77.+aS.z*13.+uShot.y*3.7); float a=aS.w+(h.x-.5)*1.7, sp=2.+9.*h.y; vec3 v=vec3(cos(a)*sp,13.+10.*h.z,sin(a)*sp); const float k=1.5; vec3 p=position+v*(1.-exp(-max(age,0.)*k))/k; float f=max(0.,age-.8); p.y-=f*(.95+.6*h.x); p.xz+=(vec2(sin(age*1.7+h.y*40.),cos(age*1.4+h.z*40.))*.55+vec2(.22,.10)*age)*min(1.,f);
  float flip=abs(sin(age*(4.+5.*h.x)+h.z*30.)); int c=int(floor(h.y*5.99)); vec3 col=c==0?vec3(1.,.05,.08):c==1?vec3(1.,.62,.05):c==2?vec3(.05,.7,.2):c==3?vec3(.1,.25,1.):c==4?vec3(1.,.2,.5):vec3(1.,.95,.85); float on=step(.0,age)*step(.16,p.y)*smoothstep(13.,11.,age);
  vec4 w=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*w; vZ=-w.z; float px=.085*uPx/max(.5,vZ); gl_PointSize=clamp(px,1.6,30.); vF=.35+.65*flip; vC=col*(.10+1.05*flip*flip)*on; if(on<.05||w.z>-.4) gl_Position=vec4(2.,2.,2.,1.); }`,
    /* glsl */ `in vec3 vC; in float vZ,vF; void main(){ vec2 p=gl_PointCoord*2.-1.; if(abs(p.y)>vF||abs(p.x)>.85) discard; oRad=vec4(vC*softDepth(vZ),1.); }`, PAPER)); m.frustumCulled = false; return m;
}
/** Snow in a box that travels with the camera. */
export const SNOW = { uSnow: { value: 0 }, uSnowCol: { value: new THREE.Color(0.5, 0.55, 0.65) } };
export function makeSnow(n = 7000): THREE.Points {
  const r = mulberry(12), p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([r(), r(), r()], i * 3); s.set([r(), i / n], i * 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  const m = new THREE.Points(g, spriteMaterial(/* glsl */ `in vec3 position; in vec2 aS; uniform float uSnow; uniform vec3 uSnowCol; out vec3 vC; out float vZ; void main(){ vec3 B=aS.x<.5?vec3(70.,46.,70.):vec3(26.,18.,26.); vec3 q=position*B; float f=.75+.5*fract(aS.x*7.); q.y-=uTime*f*1.15; q.xz+=vec2(sin(uTime*.6+aS.x*60.),cos(uTime*.5+aS.x*41.))*.55+vec2(uTime*.35,uTime*.12); vec3 c=cameraPosition; vec3 p=c+mod(q-c+B*.5,B)-B*.5; vec4 w=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*w; vZ=-w.z; float px=.044*uPx/max(.6,vZ); float s=clamp(px*2.,1.3,22.); gl_PointSize=s; float e=min(1.,px*px*4./(s*s)); float on=step(aS.y,uSnow)*step(.2,p.y); float ed=length((p-c)/B)*2.; vec3 L=uSkyAmb*1.6+uGlow*900./(900.+dot(p-uGlowPos,p-uGlowPos))+uSnowCol*.35; vC=L*on*(.85*e+.16)*smoothstep(1.,.75,ed); if(on<.5||w.z>-.5) gl_Position=vec4(2.,2.,2.,1.); }`,
    /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); oRad=vec4(vC*exp(-d*3.2)*step(d,1.)*softDepth(vZ),1.); }`, SNOW)); m.frustumCulled = false; return m;
}
