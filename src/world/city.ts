import * as THREE from 'three';
import { material, mulberry, reflected, spriteMaterial } from '../gl/shared';
import { groundY, type City } from './site';

/** 1,145 surveyed buildings (LoD2) with procedural facades, the rest of the town as lights, and the Beskid skyline. */
const WALL_FS = /* glsl */ `
in vec3 vP; flat in vec3 vN; in vec4 vA; flat in vec4 vB; /* u, height, seed, roof | wall width, eave height, near, - */
vec3 wallCol(float s){ float h=hash1(s+2.); vec3 c=h<.24?vec3(.62,.53,.40):h<.42?vec3(.66,.58,.36):h<.56?vec3(.55,.52,.48):h<.70?vec3(.58,.44,.36):h<.84?vec3(.60,.60,.55):vec3(.45,.47,.48); return c*(.75+.4*hash1(s+9.)); }
void main(){
  CLIP(vP); vec3 n=normalize(vN); vec3 amb=ambient(vP,n); float seed=vA.z; float dist=length(vP-cameraPosition); float wv=wave(vP.xz);
  if(vA.w<.5){ /* roof: old snow, thinner on the steep ones */
    float tn=texture(uNoise,vP.xz*.021+seed).r, t2=texture(uNoise,vP.xz*.15).g; float steep=1.-n.y; float sn=smoothstep(.30,.52,tn*.55+t2*.35+.22-steep*.55);
    vec3 tile=hash1(seed+4.)<.5?vec3(.17,.075,.05):vec3(.075,.078,.085); float rows=.85+.15*smoothstep(.2,.8,fract(vP.y*3.1)); vec3 alb=mix(tile*rows,vec3(.68,.72,.79),sn);
    put(alb*(amb+uWaveCol*wv*.10)*.9,alb,n,0.); return; }
  float u=vA.x,h=vA.y,W=vB.x,H=vB.y; vec3 alb=wallCol(seed); float gf=H>7.?4.1:3.1, fh=3.35; vec3 rad=vec3(0.); float grime=.82+.25*texture(uNoise,vec2(u*.03+seed,h*.05)).r; alb*=grime;
  float fw=max(fwidth(u),fwidth(h)); float lodk=smoothstep(.9,.28,fw);
  float cols=max(1.,floor(W/2.75)), cw=W/cols; float ci=floor(u/cw), cx=(fract(u/cw)-.5)*cw; float fl=floor((h-gf)/fh), fy=h-gf-fl*fh-fh*.5; bool up=h>gf&&h<H-.7&&gf+(fl+1.)*fh<H+.3;
  float id=hash1(seed*7.3+ci*1.71+fl*13.1+dot(floor(n.xz*3.),vec2(3.1,5.7))); float lit=step(1.-uCityLit*(H>15.?1.05:.85),id); lit=max(lit,step(.35,wv*2.)*step(.15,id));
  vec3 wc=mix(vec3(1.,.60,.27),vec3(1.,.80,.55),fract(id*37.)); if(fract(id*91.)>.93) wc=vec3(.45,.62,1.); wc*=.35+1.1*fract(id*57.);
  vec3 V=normalize(vP-cameraPosition); vec3 R=reflect(V,n); vec3 refl=mix(uGroundAmb,uSkyAmb,sat(R.y*2.+.45))*(.35+.65*pow(1.-abs(dot(V,n)),3.))+uGlow*.05; float near=vB.z; float stone=near*step(.45,hash1(seed*13.));
  alb*=1.-.30*smoothstep(.05+fw,.0,abs(fract(h/.46)-.5)*.46-.0)*step(h,gf-.3)*near*lodk;
  if(up&&W>1.9){
    vec2 q=abs(vec2(cx,fy)); vec2 hw=vec2(.52,.86); float e=fw*.7; float win=smoothstep(hw.x+e,hw.x-e,q.x)*smoothstep(hw.y+e,hw.y-e,q.y); float trim=smoothstep(hw.x+.17+e,hw.x+.17-e,q.x)*smoothstep(hw.y+.2+e,hw.y+.2-e,q.y)-win;
    float mull=max(smoothstep(.05+e,.05-e,q.x),smoothstep(.045+e,.045-e,abs(fy-.28))); mull=max(mull,max(smoothstep(hw.x-.07-e,hw.x-.07+e,q.x),smoothstep(hw.y-.07-e,hw.y-.07+e,q.y))); float cur=.55+.45*smoothstep(.1,.5,q.x)+.25*sin(cx*40.)*step(fract(id*17.),.5);
    /* hood moulds: a gable or a flat ledge over the piano nobile, a sill with snow under every window */
    float hood=0.; if(stone>.5&&fl<1.5){ float t=fy-hw.y-.26; float g=fl<.5?max(0.,.34-abs(cx)*.42):.10; hood=step(0.,t)*smoothstep(g+e,g-e,t)*smoothstep(hw.x+.30+e,hw.x+.30-e,q.x); }
    float sill=smoothstep(.055+e,.055-e,abs(fy+hw.y+.25))*smoothstep(hw.x+.26+e,hw.x+.26-e,q.x); float shade=smoothstep(.34,.0,-(fy+hw.y+.31))*step(fy,-hw.y-.31)*smoothstep(hw.x+.3,hw.x,q.x);
    alb=mix(alb,alb*1.28+.05,max(trim,hood)*lodk); alb=mix(alb,vec3(.62,.66,.74),sill*lodk*.8); alb*=1.-.28*shade*lodk; alb=mix(alb,mix(vec3(.02,.024,.03),vec3(.40,.38,.34),mull),win*lodk);
    rad+=refl*win*(1.-mull)*lodk*(1.-lit);
    rad+=wc*lit*mix(.10,win*(1.-mull*.9)*cur*(.7+.5*smoothstep(-.8,.8,fy)),lodk)*(.75+.8*wv);
    /* a string of lights on some sills */
    if(fract(id*23.)>.86) rad+=lodk*smoothstep(.07,.0,abs(fy+1.03))*step(q.x,.62)*smoothstep(.35,.0,abs(fract(cx*5.)-.5))*hsv(floor(cx*5.)*.21+seed,.75,1.3);
  } else if(h<gf&&h>0.&&near>.5&&W>2.4){ /* shop fronts round the square */
    float sw=W/max(1.,floor(W/3.9)); float si=floor(u/sw); float sx=(fract(u/sw)-.5)*sw; float hs=hash1(seed*3.+si*1.7); vec2 q=abs(vec2(sx,h-1.62)); float door=step(.82,hs); float ww=door>.5?.62:sw*.37; float arch=stone>.5?1.45-pow(q.x/ww,2.)*.0:1.4; float win=smoothstep(ww+fw,ww-fw,q.x)*smoothstep(arch+fw,arch-fw,q.y); float fr=smoothstep(ww+.12+fw,ww+.12-fw,q.x)*smoothstep(arch+.12+fw,arch+.12-fw,q.y)-win; float mul=max(smoothstep(.04+fw,.03,abs(fract(sx/1.15+.5)-.5)*1.15),smoothstep(.04+fw,.03,abs(h-2.55)));
    float open=step(.28,hs); vec3 sc=mix(vec3(1.,.70,.40),hsv(hash1(seed+si*3.),.5,1.),.20); alb=mix(alb,alb*.4,fr); alb=mix(alb,vec3(.025),win); float goods=texture(uNoise,vec2(u*.23,h*.31)+seed).g; float shelf=smoothstep(.06,.0,abs(fract(h*1.3)-.5))*step(h,2.2);
    rad+=(1.-mul*.85)*win*(open*sc*(.20+.62*goods*goods+.14*shelf)*(.35+uCityLit*1.2)+(1.-open)*refl); float sg=hash1(seed*11.+si); float sign=smoothstep(.20+fw,.20-fw,abs(h-3.42))*smoothstep(sw*.36,sw*.36-.06,abs(sx))*step(.42,sg)*open; alb=mix(alb,vec3(.03),sign); float gl=smoothstep(.10,.03,abs(h-3.42))*smoothstep(.55,.75,texture(uNoise,vec2(sx*.55+sg*9.,.37)).a)*sign; rad+=gl*mix(vec3(1.,.78,.5),hsv(sg,.75,1.),step(.6,fract(sg*7.)))*1.1; }
  /* cornice, string courses, corner stones, soot */
  float dt=H-h; alb*=1.-.42*smoothstep(.10+fw,.0,abs(dt-.62))-.22*smoothstep(.55,.62,dt)*smoothstep(1.7,.6,dt)*.8-.25*smoothstep(.08,.0,abs(h-gf)); alb+=.045*smoothstep(.34,.30,dt)+.05*smoothstep(.12+fw,.06,abs(h-gf-.16)); alb=mix(alb,vec3(.6,.64,.72),smoothstep(.10+fw,.02,abs(dt-.03))*.8);
  if(stone>.5&&W>5.){ float qx=min(u,W-u); float qy=fract(h/.62); float ln=mod(floor(h/.62),2.)<1.?.62:.38; alb=mix(alb,alb*1.2+.03,step(qx,ln)*smoothstep(.0,.08,qy)*lodk); } alb*=1.-.35*smoothstep(.07+fw,.03,abs(min(u,W-u)-.16))*near*lodk;
  /* street light creeps up the walls */
  float sl=exp(-max(h,0.)*.21)*(.35+.65*texture(uNoise,vP.xz*.013).g); rad+=alb*vec3(1.,.56,.22)*sl*.16*lampAt(vP.xz)*(vB.z>.5?.7:1.);
  /* light chains under the eaves of the square */
  if(vB.z>.5){ float e=abs(h-H+.42); float dots=smoothstep(.16,.03,abs(fract(u*2.2)-.5))*smoothstep(.10+fw,.02,e); dots=mix(smoothstep(.2+fw,.0,e)*.22,dots,smoothstep(.22,.08,fw)); rad+=vec3(1.,.74,.40)*dots*1.6*(.25+lampAt(vP.xz)*.75)*(.75+.25*sin(uTime*2.+floor(u*2.2)*2.4)); }
  rad+=alb*(amb+uWaveCol*wv*.35);
  put(rad*smoothstep(1400.,300.,dist),alb,n,0.);
}`;

export function makeCity(c: City): THREE.Object3D[] {
  const nb = c.poly[c.poly.length - 2]! + 1, base = new Float32Array(nb).fill(1e9), top = new Float32Array(nb).fill(-1e9), cx = new Float32Array(nb), cz = new Float32Array(nb), cn = new Float32Array(nb);
  let v = 0; const np = c.poly.length / 2;
  for (let p = 0; p < np; p++) {
    const b = c.poly[p * 2]!, k = c.poly[p * 2 + 1]!, n = k >> 1;
    for (let i = 0; i < n; i++, v++) { const y = c.vert[v * 3 + 1]! / 50; if (k & 1) { if (y < base[b]!) base[b] = y; } else if (y < 1e8 && y > top[b]!) top[b] = y; cx[b]! += c.vert[v * 3]! / 50; cz[b]! += c.vert[v * 3 + 2]! / 50; cn[b]! += 1; }
  }
  const P: number[] = [], N: number[] = [], A: number[] = [], B: number[] = [], ix: number[] = []; v = 0;
  const contour: THREE.Vector2[] = [];
  for (let p = 0; p < np; p++) {
    const b = c.poly[p * 2]!, k = c.poly[p * 2 + 1]!, n = k >> 1, wall = k & 1, q: number[] = [];
    for (let i = 0; i < n; i++, v++) q.push(c.vert[v * 3]! / 50, c.vert[v * 3 + 1]! / 50, c.vert[v * 3 + 2]! / 50);
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, x0 = q[i * 3]!, y0 = q[i * 3 + 1]!, z0 = q[i * 3 + 2]!, x1 = q[j * 3]!, y1 = q[j * 3 + 1]!, z1 = q[j * 3 + 2]!; nx += (y0 - y1) * (z0 + z1); ny += (z0 - z1) * (x0 + x1); nz += (x0 - x1) * (y0 + y1); }
    const l = Math.hypot(nx, ny, nz); if (l < 1e-4) continue; nx /= l; ny /= l; nz /= l;
    if (!wall && ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    // wall tangent, extents and eave height
    const tl = Math.hypot(nx, nz) || 1, tx = -nz / tl, tz = nx / tl; let u0 = 1e9, u1 = -1e9, ymax = -1e9;
    for (let i = 0; i < n; i++) { const u = q[i * 3]! * tx + q[i * 3 + 2]! * tz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); ymax = Math.max(ymax, q[i * 3 + 1]!); }
    const s = P.length / 3, mx = cx[b]! / cn[b]!, mz = cz[b]! / cn[b]!, near = Math.hypot(mx - 4, mz - 5) < 78 ? 1 : 0;
    // heights count from the pavement in front of each wall, not from the lowest corner of the building
    let wx = 0, wz = 0; for (let i = 0; i < n; i++) { wx += q[i * 3]! / n; wz += q[i * 3 + 2]! / n; } const foot = wall && Math.abs(wx) < 310 && Math.abs(wz) < 310 ? Math.max(base[b]!, groundY(wx + nx * 1.5, wz + nz * 1.5)) : base[b]!;
    contour.length = 0;
    for (let i = 0; i < n; i++) {
      const x = q[i * 3]!, y = q[i * 3 + 1]!, z = q[i * 3 + 2]!; P.push(x, wall && y < base[b]! + 0.5 ? y - 2.5 : y, z); N.push(nx, ny, nz); A.push(x * tx + z * tz - u0, (wall && y < base[b]! + 0.5 ? y - 2.5 : y) - foot, b * 1.37 + 3, wall); B.push(u1 - u0, ymax - foot, near, 0);
      contour.push(wall ? new THREE.Vector2(x * tx + z * tz, y) : new THREE.Vector2(x, -z));
    }
    for (const t of THREE.ShapeUtils.triangulateShape(contour, [])) ix.push(s + t[0]!, s + t[1]!, s + t[2]!);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(ix);
  const city = new THREE.Mesh(g, material(/* glsl */ `in vec3 position,normal; in vec4 aA,aB; out vec3 vP; flat out vec3 vN; out vec4 vA; flat out vec4 vB; void main(){ vP=position; vN=normal; vA=aA; vB=aB; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, WALL_FS, {}, { side: THREE.DoubleSide }));
  city.frustumCulled = false; reflected(city);
  return [city, farTerrain(c)];
}

function farTerrain(c: City): THREE.Mesh {
  // 160 m grid out to 24 km; the hole in the middle is the surveyed ground
  const n = 300, P = new Float32Array(n * n * 3), ix: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = -24000 + (48000 * i) / (n - 1), z = -24000 + (48000 * j) / (n - 1), d = Math.hypot(x, z); P[k * 3] = x; P[k * 3 + 1] = c.far[k]! / 10 - (d < 900 ? 9 : 2) - (d * d) / 1.7e7; P[k * 3 + 2] = z; }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const k = j * n + i, x = -24000 + (48000 * (i + 0.5)) / (n - 1), z = -24000 + (48000 * (j + 0.5)) / (n - 1); if (Math.abs(x) < 240 && Math.abs(z) < 240) continue; ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material(/* glsl */ `in vec3 position,normal; out vec3 vP,vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, /* glsl */ `in vec3 vP,vN; uniform float uTwF;
void main(){ vec3 n=normalize(vN); float d=length(vP.xz); float tn=texture(uNoise,vP.xz*.00023).r, t2=texture(uNoise,vP.xz*.0017).g; float snow=smoothstep(.25,.75,(vP.y-140.)/700.+tn*.5+t2*.25); vec3 alb=mix(vec3(.022,.028,.030),vec3(.30,.33,.39),snow*.75);
  vec3 c=alb*(mix(uGroundAmb,uSkyAmb,n.y*.5+.5)*1.1+uMoonCol*max(dot(n,uMoonDir),0.)*1.6); 
  float town=smoothstep(7500.,900.,d)*smoothstep(260.,20.,vP.y); c+=vec3(1.,.55,.24)*town*(.006+.022*smoothstep(.45,.8,t2))*(.6+wave(vP.xz)*3.);
  vec3 fog=uSkyAmb*.42+vec3(.006,.0055,.007); c=mix(c,fog,1.-exp(-d*.000062)); put(c,vec3(0.),n,0.); }`, { uTwF: { value: 1 } }));
  m.frustumCulled = false; return m;
}

/** Windows of the far town, real street lights, the gondola on Szyndzielnia and the ski slope on Dębowiec. */
export function makeTownLights(c: City): THREE.Points {
  const nh = c.homes.length / 3, ns = c.street.length / 4, nl = c.lift.length / 4, n = nh + ns + nl, P = new Float32Array(n * 3), A = new Float32Array(n * 4), r = mulberry(11); let k = 0;
  const put = (x: number, y: number, z: number, cr: number, cg: number, cb: number, kind: number) => { const d2 = (x * x + z * z) / 1.7e7; P.set([x, y - d2, z], k * 3); A.set([cr, cg, cb, kind], k * 4); k++; };
  for (let i = 0; i < nh; i++) { const w = r(), b = 0.25 + r() * r() * 1.3; put(c.homes[i * 3]! / 4 + (r() - 0.5) * 9, c.homes[i * 3 + 1]! / 10 - 2.5 - r() * 3, c.homes[i * 3 + 2]! / 4 + (r() - 0.5) * 9, b, b * (0.55 + 0.3 * w), b * (0.22 + 0.45 * w * w), 0); }
  for (let i = 0; i < ns; i++) { const cl = c.street[i * 4 + 3]!, b = 0.9 + cl * 0.55, led = r() < 0.35; put(c.street[i * 4]! / 4, c.street[i * 4 + 1]! / 10, c.street[i * 4 + 2]! / 4, b, b * (led ? 0.86 : 0.52), b * (led ? 0.72 : 0.17), 1); }
  for (let i = 0; i < nl; i++) { const s = c.lift[i * 4 + 3]!; put(c.lift[i * 4]! / 2, c.lift[i * 4 + 1]! / 10, c.lift[i * 4 + 2]! / 2, s ? 7 : 3, s ? 7.4 : 3.1, s ? 8 : 3.4, 2 + s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(A, 4));
  const m = new THREE.Points(g, spriteMaterial(/* glsl */ `in vec3 position; in vec4 aC; out vec3 vC; out float vZ;
void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float d=length(v.xyz); vZ=-v.z; float r=hash1(position.x*.37+position.z); float w=wave(position.xz);
  float on=aC.w<.5?step(r,uCityLit*1.5+.12+w):aC.w<1.5?lampAt(position.xz):1.; float size=aC.w<.5?.55:aC.w<1.5?1.1:3.2; float px=size*uPx/d; float s=max(px*2.6,1.5); gl_PointSize=min(s,40.);
  float e=min(1.,px*px*6./(s*s)*4.); float tw=1.+.25*sin(uTime*(2.+r*3.)+r*40.)*smoothstep(1500.,6000.,d); vC=aC.rgb*on*tw*(.22+.9*e)*exp(-d*.00011)*(1.+w*3.5); vC=mix(vC,uWaveCol*length(vC)*.9,min(1.,w)*.7); if(on<.01||v.z>0.) gl_Position=vec4(2.,2.,2.,1.); }`,
    /* glsl */ `in vec3 vC; in float vZ; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); oRad=vec4(vC*exp(-d*3.4)*1.5*softDepth(vZ),1.); }`));
  m.frustumCulled = false; return m;
}
