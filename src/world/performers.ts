import * as THREE from 'three';
import { material, reflected } from '../gl/shared';
import { BONE, bones, COLS, COUPLES, ROWS } from '../show/dance';

/** Bodies for the dancers: lofted limbs on rigid bones, plus skirts, coat tails and ribbons whose shape the shader works out from the spin. */
export const SOFT = { skirt: 20, coat: 21, ribbon: 22 } as const;
export const PART = { skin: 0, hair: 1, shirt: 2, vest: 3, trousers: 4, boots: 5, hat: 6, skirt: 7, wreath: 8, ribbon: 9, coat: 10, belt: 11, beads: 12, feather: 13 } as const;
export const boneTex = new THREE.DataTexture(bones, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType);
export const D = { uBones: { value: boneTex }, uLed: { value: 1 }, uLa: { value: new THREE.Color(1, 0.2, 0.2) }, uLb: { value: new THREE.Color(1, 0.7, 0.3) }, uLc: { value: new THREE.Color(1, 1, 1) }, uBeatP: { value: 0 }, /** 0 Kujawy, 1 Kraków, 2 Łowicz, 3 the nobleman's kontusz and the long gown */ uDress: { value: 0 }, uCoat: { value: 0.34 } };

/** World position of a point on dancer `row`: b < 20 rides a bone, otherwise p = (angle, down, -) on cloth. */
export const DANCER = /* glsl */ `
uniform highp sampler2D uBones; uniform float uCoat;
vec4 bx(int row,int c){ return texelFetch(uBones,ivec2(c,row),0); }
vec3 onBone(int row,int b,vec3 p){ vec4 q=vec4(p,1.); return vec3(dot(bx(row,b*3),q),dot(bx(row,b*3+1),q),dot(bx(row,b*3+2),q)); }
vec3 cloth(float a,float v,vec4 s,float L,float r0,float folds,float t){
  float A=mix(.24,1.30,s.x)*(.62+.38*v); float r=r0+L*v*sin(A), y=-L*v*cos(A); a-=s.y*v*v; float fo=sin(a*folds+1.6*sin(a*3.)); r+=fo*.050*v*(1.-s.x*.6)*L; y+=(fo*.035+.055*sin(a*2.-s.y*9.+t*7.)+.03*sin(a*5.+t*11.))*v*v*s.x*L; vec3 p=vec3(cos(a)*r,y,sin(a)*r); p.xz+=s.zw*v*v*1.6; return p; }
vec3 soft(int row,int b,vec3 p,float t){
  vec4 s=bx(row,${BONE.skirt * 3}); if(b==${SOFT.skirt}) { vec3 q=cloth(p.x,p.y,s,.80,.125,9.,t); q.z*=mix(.8,1.,min(1.,p.y*2.)); return onBone(row,0,q+vec3(0.,.13,0.)); } if(b==${SOFT.coat}) { vec3 q=cloth(p.x,p.y,vec4(s.x*.34,s.y*.6,s.zw*.5),uCoat,.162,6.,t); q.z*=mix(.76,1.,min(1.,p.y*2.)); return onBone(row,0,q+vec3(0.,.135,0.)); }
  /* ribbon: p = (which, along, across) */ float k=(p.x-2.)*.34, fl=mix(.16,1.36,s.x), l=.78*p.y; float az=PI*1.5+k-s.y*p.y*2.2; float th=fl*(.55+.45*p.y)+.05*sin(p.y*6.+p.x*2.+t*6.); vec3 d=vec3(cos(az)*sin(th),-cos(th),sin(az)*sin(th)); vec3 side=vec3(-sin(az),0.,cos(az)); vec3 q=vec3(k*.06,.15,-.10)+d*l+side*(p.z*.045+.035*sin(p.y*9.-t*8.+p.x)*p.y); q.xz+=s.zw*p.y; return onBone(row,2,q); }
vec3 dancer(int row,int b,vec3 p,float t){ return b<20?onBone(row,b,p):soft(row,b,p,t); }
/* cloth goes over a knee, never the knee through the cloth: legs keep inside the cone of skirt or coat */
vec3 tuck(int row,vec3 p,bool woman){
  vec4 s=bx(row,${BONE.skirt * 3}); float L=woman?.80:uCoat, r0=woman?.125:.150; if(!woman) s=vec4(s.x*.34,s.y*.6,s.zw*.5); vec4 X=bx(row,0),Y=bx(row,1),Z=bx(row,2); vec3 o=vec3(X.w,Y.w,Z.w); mat3 M=mat3(vec3(X.x,Y.x,Z.x),vec3(X.y,Y.y,Z.y),vec3(X.z,Y.z,Z.z)); vec3 l=transpose(M)*(p-o)/dot(M[1],M[1]);
  float y=.13-l.y, A0=mix(.24,1.30,s.x), v=clamp(y/(L*cos(A0*.85)),0.,1.6), w=min(v,1.); float R=r0+L*w*sin(A0*(.62+.38*w))-.055+max(0.,v-1.)*L*2.2; vec2 c=s.zw*w*w*1.6, d=l.xz-c; float m=length(d); if(m>R) l.xz=c+d*R/m; return o+M*l; }
`;

type Ring = [number, number, number, number?, number?];
export class BodyMesh {
  p: number[] = []; n: number[] = []; b: number[] = []; u: number[] = []; ix: number[] = [];
  loft(bone: number, part: number, rings: Ring[], seg = 12, sq = 2): void {
    const s = this.p.length / 3, R = rings.length;
    for (let j = 0; j < R; j++) { const [y, rx, rz, cx = 0, cz = 0] = rings[j]!, a = rings[Math.max(0, j - 1)]!, c = rings[Math.min(R - 1, j + 1)]!, sl = -((c[1] + c[2] - a[1] - a[2]) / 2) / (c[0] - a[0] || 1e-3);
      for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), k = 1 / (Math.abs(ct) ** sq + Math.abs(st) ** sq) ** (1 / sq); this.p.push(cx + ct * k * rx, y, cz + st * k * rz); const nl = Math.hypot(ct / (rx + 1e-3), st / (rz + 1e-3)), nx = ct / (rx + 1e-3) / nl, nz = st / (rz + 1e-3) / nl, l = Math.hypot(1, sl); this.n.push(nx / l, sl / l, nz / l); this.b.push(bone); this.u.push(i / seg, j / (R - 1), part); } }
    const flip = rings[R - 1]![0] < rings[0]![0]; for (let j = 0; j < R - 1; j++) for (let i = 0; i < seg; i++) { const a = s + j * (seg + 1) + i, c = a + seg + 1; if (flip) this.ix.push(a, a + 1, c, a + 1, c + 1, c); else this.ix.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  grid(kind: number, part: number, nu: number, nv: number, f: (i: number, j: number) => [number, number, number]): void {
    const s = this.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { this.p.push(...f(i, j)); this.n.push(0, 1, 0); this.b.push(kind); this.u.push(i / nu, j / nv, part); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = s + j * (nu + 1) + i; this.ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
  }
  geometry(rows: Float32Array): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 3)); g.setIndex(this.ix); g.setAttribute('aRow', new THREE.InstancedBufferAttribute(rows, 1)); g.instanceCount = rows.length; return g;
  }
}
const TAU = Math.PI * 2, B = BONE, T = PART;
export function person(woman: boolean): BodyMesh {
  const m = new BodyMesh(), k = woman ? 0.86 : 1;
  m.loft(B.pelvis, woman ? T.skirt : T.trousers, [[-0.15, 0.10 * k, 0.09], [-0.06, 0.145 * k, 0.11 * k], [0.05, 0.135 * k, 0.10 * k], [0.13, 0.12 * k, 0.09 * k]]);
  if (woman) m.loft(B.chest, T.vest, [[-0.02, 0.108, 0.088], [0.05, 0.105, 0.085], [0.17, 0.132, 0.105, 0, 0.01], [0.25, 0.148, 0.122, 0, 0.018], [0.33, 0.152, 0.098], [0.385, 0.09, 0.07], [0.41, 0.05, 0.05]], 16);
  else m.loft(B.chest, T.vest, [[-0.03, 0.15, 0.105], [0.08, 0.158, 0.112], [0.22, 0.186, 0.124], [0.32, 0.19, 0.115], [0.385, 0.12, 0.085], [0.42, 0.06, 0.06]], 16);
  m.loft(B.chest, T.belt, [[0.0, 0.156 * (woman ? 0.72 : 1), 0.112 * (woman ? 0.82 : 1)], [0.055, 0.158 * (woman ? 0.72 : 1), 0.114 * (woman ? 0.82 : 1)]], 16);
  m.loft(B.head, T.skin, [[-0.05, 0.05, 0.05], [0.03, 0.047, 0.05], [0.055, 0.05, 0.062, 0, 0.012], [0.09, 0.07, 0.088, 0, 0.008], [0.15, 0.08, 0.1], [0.2, 0.076, 0.096], [0.245, 0.055, 0.07], [0.268, 0.012, 0.014]], 14);
  if (woman) {
    m.loft(B.head, T.hair, [[0.045, 0.06, 0.05, 0, -0.05], [0.12, 0.088, 0.088, 0, -0.022], [0.2, 0.088, 0.1, 0, -0.012], [0.25, 0.062, 0.076, 0, -0.008], [0.28, 0.012, 0.012]], 12); m.loft(B.head, T.wreath, [[0.182, 0.098, 0.108], [0.2, 0.128, 0.138], [0.232, 0.128, 0.138], [0.25, 0.094, 0.104]], 18);
    m.loft(B.chest, T.beads, [[0.345, 0.105, 0.09, 0, 0.012], [0.372, 0.112, 0.098, 0, 0.012], [0.4, 0.07, 0.07, 0, 0.008]], 14);
    m.grid(SOFT.skirt, T.skirt, 60, 12, (i, j) => [(i / 60) * TAU, j / 12, 0]); for (let r = 0; r < 5; r++) m.grid(SOFT.ribbon, T.ribbon, 1, 10, (i, j) => [r, j / 10, i - 0.5]);
  } else {
    m.loft(B.head, T.hair, [[0.07, 0.07, 0.05, 0, -0.045], [0.14, 0.086, 0.09, 0, -0.018], [0.21, 0.085, 0.1, 0, -0.006]], 12); m.loft(B.head, T.hat, [[0.195, 0.1, 0.112], [0.2, 0.112, 0.124], [0.235, 0.112, 0.124], [0.238, 0.094, 0.104], [0.3, 0.122, 0.128], [0.312, 0.118, 0.124], [0.315, 0.002, 0.002]], 16, 4);
    for (const [y, z, h] of [[0.24, 0.02, 0.34], [0.24, -0.03, 0.27]] as const) m.loft(B.head, T.feather, [[y, 0.004, 0.012, -0.105, z], [y + h * 0.5, 0.004, 0.034, -0.125, z - 0.05], [y + h * 0.85, 0.004, 0.05, -0.115, z - 0.12], [y + h, 0.002, 0.012, -0.1, z - 0.16]], 6);
    m.grid(SOFT.coat, T.coat, 40, 6, (i, j) => [(i / 40) * TAU, j / 6, 0]);
  }
  for (const [a, f] of [[B.lua, B.lfa], [B.rua, B.rfa]] as const) {
    if (woman) { m.loft(a, T.shirt, [[0.035, 0.04, 0.04], [0, 0.075, 0.075], [-0.07, 0.1, 0.1], [-0.15, 0.1, 0.1], [-0.22, 0.066, 0.066], [-0.245, 0.044, 0.044], [-0.285, 0.036, 0.036]]); m.loft(f, T.skin, [[0.01, 0.036, 0.036], [-0.12, 0.034, 0.036], [-0.215, 0.024, 0.027], [-0.25, 0.03, 0.02], [-0.3, 0.036, 0.016], [-0.34, 0.016, 0.01]], 9); }
    else { m.loft(a, T.shirt, [[0.04, 0.05, 0.05], [0, 0.068, 0.068], [-0.12, 0.066, 0.066], [-0.285, 0.052, 0.052]]); m.loft(f, T.shirt, [[0.015, 0.052, 0.052], [-0.1, 0.056, 0.056], [-0.2, 0.048, 0.048], [-0.235, 0.034, 0.034]], 10); m.loft(f, T.skin, [[-0.225, 0.028, 0.03], [-0.27, 0.04, 0.022], [-0.31, 0.038, 0.018], [-0.35, 0.018, 0.012]], 9); }
  }
  for (const [a, f, t] of [[B.lth, B.lsh, B.lft], [B.rth, B.rsh, B.rft]] as const) {
    const w = woman ? 0.86 : 1; m.loft(a, woman ? T.skin : T.trousers, [[0.05, 0.05, 0.05], [0, 0.084 * w, 0.088 * w], [-0.2, 0.076 * w, 0.08 * w], [-0.43, 0.054 * w, 0.058 * w]], 10); m.loft(f, T.boots, [[0.03, 0.05, 0.052], [0.0, 0.064 * w, 0.068 * w], [-0.13, 0.062 * w, 0.07 * w, 0, -0.008], [-0.32, 0.044, 0.05], [-0.42, 0.042, 0.052]], 10);
    m.loft(t, T.boots, [[-0.076, 0.036, 0.115, 0, 0.052], [-0.06, 0.044, 0.125, 0, 0.052], [-0.03, 0.042, 0.105, 0, 0.04], [0.015, 0.04, 0.052, 0, 0.0]], 12);
  }
  return m;
}

const VS = /* glsl */ `
in vec3 position,normal,aU; in float aB,aRow; out vec3 vP,vN,vU; flat out vec4 vI; flat out float vK;
` + DANCER + /* glsl */ `
void main(){ int row=int(aRow+.5), b=int(aB+.5); vec3 p=dancer(row,b,position,uTime), n; if(b>=${BONE.lth}&&b<=${BONE.rft}) p=tuck(row,p,bx(row,${BONE.skirt * 3 + 1}).z>.5);
  if(b<20){ n=normalize(vec3(dot(bx(row,b*3).xyz,normal),dot(bx(row,b*3+1).xyz,normal),dot(bx(row,b*3+2).xyz,normal))); }
  else { float e=.03; vec3 d1=b==${SOFT.ribbon}?vec3(0.,0.,.5):vec3(e,0.,0.), d2=vec3(0.,e,0.); n=normalize(cross(dancer(row,b,position+d2,uTime)-p,dancer(row,b,position+d1,uTime)-p)); }
  vP=p; vN=n; vU=aU; vK=b==${BONE.head}?0.:1.; vec4 m=bx(row,${BONE.skirt * 3 + 1}); vI=vec4(m.x,m.y,m.z,b==${SOFT.ribbon}?position.x:0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const FS = /* glsl */ `
in vec3 vP,vN,vU; flat in vec4 vI; flat in float vK; uniform float uLed,uBeatP,uDress; uniform vec3 uLa,uLb,uLc;
vec3 folk(float i){ i=mod(i,6.); return i<1.?vec3(1.,.03,.06):i<2.?vec3(1.,.62,.02):i<3.?vec3(.02,.55,.14):i<4.?vec3(.04,.13,.95):i<5.?vec3(1.,.13,.42):vec3(1.,.92,.8); }
/* a strip of light w wide, never thinner than a pixel but no brighter for it */
float strip(float d,float w,float f){ float W=max(w,f*.75); return smoothstep(W+f*.6,W-f*.4,abs(d))*min(1.,w*1.6/W); }
void main(){
  CLIP(vP); vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; int part=int(vU.z+.5); float u=vU.x, v=vU.y, hue=floor(vI.y*12.+.5); bool woman=vI.z>.5; int dress=int(uDress+.5); /* gown and kontusz colours, one per couple */ vec3 noble=mod(hue,4.)<1.?vec3(.42,.02,.05):mod(hue,4.)<2.?vec3(.03,.07,.30):mod(hue,4.)<3.?vec3(.02,.20,.10):vec3(.36,.16,.03), gown=mod(hue,4.)<1.?vec3(.62,.54,.40):mod(hue,4.)<2.?vec3(.55,.30,.30):mod(hue,4.)<3.?vec3(.34,.42,.55):vec3(.60,.50,.24); vec3 alb=vec3(.1), led=vec3(0.); float fu=fwidth(u), fv=max(fwidth(v),1e-4); if(fu>.5) fu=.002;
  vec3 A=mod(hue,3.)<1.?uLa:mod(hue,3.)<2.?uLb:uLc, Bc=mod(hue,3.)<1.?uLb:mod(hue,3.)<2.?uLc:uLa;
  if(part==0){ alb=vec3(.60,.38,.27); if(vK<.5&&fu<.03){ float x=abs(u-.25); float eye=length(vec2((x-.052)*1.9,(v-.60)*.72)); alb=mix(alb,vec3(.03,.02,.02),smoothstep(.022,.014,eye)); alb=mix(alb,vec3(.16,.09,.05),smoothstep(.010,.005,abs(v-.655+x*.06))*step(abs(x-.052),.026)); alb=mix(alb,vec3(.62,.10,.10),smoothstep(.014,.006,abs(v-.395-x*x*14.))*step(x,.040)); alb=mix(alb,vec3(.72,.28,.22),.45*smoothstep(.045,.0,length(vec2((x-.085)*1.5,(v-.47)*.8)))); } }
  else if(part==1){ alb=mod(hue,2.)<1.?vec3(.09,.05,.025):vec3(.28,.17,.07); }
  else if(part==2){ alb=dress==3?(woman?gown:noble):vec3(.60,.585,.565); led=uLc*(strip(v-.93,.03,fv)+.8*strip(v-.10,.03,fv))*.9; if(woman) led+=uLc*strip(fract(u*6.)-.5,.06,fu*6.)*.35; }
  else if(part==3){ alb=dress==3?(woman?gown:noble):woman?vec3(.05,.035,.06):dress==0?vec3(.05,.045,.05):dress==2?vec3(.02,.02,.025):vec3(.03,.06,.26); float f=abs(u-.25); led=A*(strip(f-(.06+.05*v),.010,fu)+strip(f-.012,.005,fu)*.7)*step(v,.93); led+=Bc*strip(v-.90,.02,fv)*.9; if(woman&&dress>0&&dress<3){ float r=length(vec2((fract(u*8.)-.5)*1.,(fract(v*4.)-.5)*1.)); alb=mix(alb,folk(floor(u*8.)+floor(v*4.)),smoothstep(.34,.28,r)); } else if(!woman&&dress==3){ alb=mix(alb,vec3(.55,.36,.08),smoothstep(.050+.004,.050-.004,f)*step(v,.95)); } else led+=A*strip(fract(u*2.)-.0,.008,fu)*.0; }
  else if(part==4){ float s=fract(u*8.); alb=dress==0?vec3(.035,.035,.05):dress==3?vec3(.22,.02,.03):dress==2?(s<.55?vec3(.62,.20,.02):s<.70?vec3(.03,.28,.08):s<.85?vec3(.60,.57,.50):vec3(.03)):mix(vec3(.62,.05,.06),vec3(.60,.58,.54),step(.62,s)); led=Bc*(strip(abs(u-.5)-.5,.014,fu)+strip(u-.5,.014,fu)); }
  else if(part==5){ alb=woman?vec3(.32,.03,.03):vec3(.035,.03,.03); led=A*strip(v-.12,.035,fv)*step(.02,v)*1.1; }
  else if(part==6){ alb=dress==0||dress==2?(v<.45?vec3(.025):v<.58?vec3(.50,.04,.05):vec3(.03)):dress==3?(v<.45?vec3(.20,.18,.16):noble*1.2):v<.45?vec3(.03):vec3(.55,.03,.05); led=uLc*strip(v-.42,.03,fv)*.8+A*strip(v-.80,.03,fv)*1.4; }
  else if(part==7){ /* skirt: hoops of light and radial seams on all; the cloth is the region's */
    vec3 base=folk(hue*2.+mod(floor(u*12.),2.)*2.); base=mix(base,vec3(.05,.03,.05),.25); float ap=smoothstep(.115,.105,abs(u-.25));
    vec2 fl=vec2(fract(u*16.)-.5,(v-.76)*3.4); float r=length(fl), a=atan(fl.y,fl.x); vec3 fc=folk(floor(u*16.)*2.+1.);
    if(dress==0){ /* Kujawy: one deep colour, ribbons above the hem, a lace apron */ vec3 g=mod(hue,3.)<1.?vec3(.03,.06,.24):mod(hue,3.)<2.?vec3(.02,.17,.09):vec3(.30,.02,.06); alb=mix(g,vec3(.60,.05,.06),step(abs(v-.70),.022)); alb=mix(alb,vec3(.60,.44,.10),step(abs(v-.78),.022)); alb=mix(alb,vec3(.55,.53,.50),step(abs(v-.86),.022)); float lace=step(v,.62+.02*cos(u*380.)); alb=mix(alb,vec3(.58,.56,.53)*(.8+.2*step(.35,length(fract(vec2(u*60.,v*16.))-.5))),smoothstep(.105,.095,abs(u-.25))*lace*step(.02,v)); r=9.; fc=vec3(0.); }
    else if(dress==1){ /* Kraków: roses all over a plain ground, a white apron */ vec3 g=mod(hue,4.)<1.?vec3(.45,.02,.04):mod(hue,4.)<2.?vec3(.03,.07,.30):mod(hue,4.)<3.?vec3(.02,.20,.09):vec3(.55,.52,.48); vec2 q=vec2(u*22.,v*6.); q.x+=.5*mod(floor(q.y),2.); vec2 e=fract(q)-.5; float id=floor(q.x)*3.+floor(q.y)*7., rr=length(e*vec2(1.,.9)), aa=atan(e.y,e.x); vec3 rose=mod(id,3.)<1.?vec3(.62,.07,.14):mod(id,3.)<2.?vec3(.62,.48,.10):vec3(.58,.52,.50); alb=g; alb=mix(alb,vec3(.03,.24,.07),smoothstep(.42,.36,rr+.10*cos(aa*3.+id))); alb=mix(alb,rose,smoothstep(.27,.21,rr+.03*cos(aa*5.))); alb=mix(alb,rose*.35,smoothstep(.10,.06,rr)); alb=mix(alb,vec3(.58,.56,.53),ap*step(v,.84)*step(.02,v)); alb=mix(alb,fc,smoothstep(.40,.34,r+.06*cos(a*5.))*step(.115,abs(u-.25))); }
    else if(dress==3){ /* a satin gown, gold at the hem */ float sc=.5+.5*cos(u*150.); alb=gown*(.86+.14*cos(u*6.2832*18.)); alb=mix(alb,vec3(.55,.36,.08),smoothstep(.03,.015,abs(v-.88-.035*sc))+step(.965,v)); r=9.; fc=vec3(0.); }
    else { /* Łowicz: striped wool, embroidered flowers */ alb=mix(base*.55,vec3(.62,.58,.52),step(.72,fract(u*24.))*step(v,.86)); alb=mix(alb,mix(vec3(.60,.20,.03),base*.5,step(.5,fract(u*60.))),ap*step(v,.88)*step(.02,v)); alb=mix(alb,fc,smoothstep(.40,.34,r+.06*cos(a*5.))); }
    led=A*strip(v-.975,.014,fv)*1.5+Bc*strip(v-.90,.008,fv)+uLc*strip(v-.62,.007,fv)*.8+A*strip(v-.34,.007,fv)*.6; float dash=step(.45,fract(u*48.+uBeatP*2.)); led*=mix(1.,.35+.9*dash,step(.85,v)*smoothstep(.02,.008,fu)); led+=Bc*strip(fract(u*12.)-.5,.045,fu*12.)*.50*smoothstep(.05,.3,v)*step(v,.9); led+=fc*strip(r-.30,.05,fwidth(r))*.55*step(fwidth(r),.12); }
  else if(part==8){ float c=floor(u*13.); float r=abs(fract(u*13.)-.5); alb=folk(c*1.+hue)*.7; led=folk(c+hue)*smoothstep(.5,.1,r)*.9; if(dress==0){ alb=vec3(.56,.05,.07); led=uLc*strip(v-.5,.10,fv)*.6; } else if(dress==3){ alb=vec3(.55,.38,.10); led=vec3(1.,.62,.2)*smoothstep(.5,.1,r)*.8; } }
  else if(part==9){ if(dress==0||dress==3) discard; vec3 c=folk(vI.w+hue); alb=c*.6; led=c*(.35+.9*strip(u-.5,.16,fu))*(1.05-.35*v); }
  else if(part==10){ if(dress==2) discard; alb=dress==3?noble:dress==0?vec3(.05,.045,.05):vec3(.03,.06,.26); if(dress==3) alb=mix(alb,vec3(.55,.36,.08),smoothstep(.030,.026,abs(u-.25))); led=A*strip(v-.965,.03,fv)*1.2+Bc*strip(v-.80,.014,fv)*.7+A*(strip(u-.235,.006,fu)+strip(u-.265,.006,fu)); }
  else if(part==11){ alb=vec3(.4,.25,.05); led=uLb*(.4+.6*step(.5,fract(u*22.)))*.8; }
  else if(part==12){ alb=vec3(.6,.02,.03); led=vec3(1.,.05,.08)*(.3+.7*smoothstep(.5,.2,abs(fract(u*22.)-.5)))*.6; }
  else { if(dress==0||dress==2) discard; if(dress==3){ alb=vec3(.6,.58,.54); led=uLc*.4; } else { alb=vec3(.05,.35,.30); } if(dress!=3) led=mix(vec3(.05,.9,.75),vec3(.1,.25,1.),v)*.6; }
  float on=vI.x*uLed; vec3 amb=ambient(vP,n); vec3 V=normalize(cameraPosition-vP); float rim=pow(1.-abs(dot(n,V)),3.);
  put(alb*amb+led*on*3.4+alb*(A+uLc*.3)*on*(.04+.35*rim),alb*.72,n,0.);
}`;
export function makePerformers(): THREE.Mesh[] {
  return [false, true].map((w) => { const rows = Float32Array.from({ length: COUPLES }, (_, i) => i * 2 + (w ? 1 : 0)), m = new THREE.Mesh(person(w).geometry(rows), material(VS, FS, D, { side: THREE.DoubleSide })); m.frustumCulled = false; return reflected(m); });
}
