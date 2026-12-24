import * as THREE from 'three';
import { material } from '../gl/shared';
import { FLOOR, FOUNTAIN, inside, inWedge, PIT, RISE, soilY, stepRise, STEPS, stepS, TREAD, yLow, type V2 } from './site';

/** The square: wet granite slabs with dark bands, the steps, the streets round it and snow on the grass. */
export const G = {
  uMask: { value: null as THREE.Texture | null }, uFloor: { value: new THREE.Vector4(FLOOR.x, FLOOR.z, FLOOR.r, 0) }, uRingA: { value: new THREE.Color() }, uRingB: { value: new THREE.Color() }, uRing: { value: new THREE.Vector4(0, 0, 0, 0) }, uWet: { value: 1 }, uSnowCover: { value: 0 },
};
const FS = /* glsl */ `
in vec3 vP,vN; uniform sampler2D uMask; uniform vec4 uFloor,uRing; uniform vec3 uRingA,uRingB; uniform float uWet,uSnowCover;
float aaLine(float d,float w,float f){ return smoothstep(w+f,w-f*.2,abs(d)); }
vec3 mirror(vec3 p,vec3 nn,float rough){
  vec4 q=uReflVP*vec4(p.x,uPlane,p.z,1.); vec2 uv=q.xy/q.w*.5+.5; uv+=nn.xz*vec2(.10,.16); vec3 c=vec3(0.); float w=0.; float j=hash2(gl_FragCoord.xy)*.9;
  for(int i=0;i<6;i++){ float k=(float(i)+j)/6.; float o=k*k*rough*.20; float g=1.-k*.72; c+=min(textureLod(uRefl,clamp(uv+vec2((j-.45)*rough*.012,o),.001,.999),1.+rough*3.4*(.35+k)).rgb,vec3(14.))*g; w+=g; }
  return c/w;
}
void main(){
  vec3 p=vP; vec3 n=normalize(vN); vec3 V=normalize(cameraPosition-p); float dist=length(cameraPosition-p); vec2 uv=(p.xz+256.)/512.; bool onmap=all(greaterThan(uv,vec2(.002)))&&all(lessThan(uv,vec2(.998)));
  vec3 mk=onmap?texture(uMask,uv).rgb:vec3(0.); float n1=texture(uNoise,p.xz*.031).r, n2=texture(uNoise,p.xz*.17).g, n3=texture(uNoise,p.xz*.9).b;
  float sq=smoothstep(-25.5,-23.,p.x)*smoothstep(28.,26.,p.x)*smoothstep(-28.,-25.,p.z)*smoothstep(33.5-.12*p.x,31.-.12*p.x,p.z);
  float pave=max(sq,mk.g), asph=mk.r*(1.-sq), grass=mk.b*(1.-pave)*(1.-asph); vec3 alb=vec3(.085,.085,.09); float rough=.75, wet=.35; vec3 nn=vec3(0.); float fw=max(length(fwidth(p.xz)),.004);
  if(pave>.01){
    /* granite slabs, 0.57 m, rotated 3.5 degrees, with a dark band every 5.1 m */
    vec2 q=rot(.061)*p.xz; vec2 g=q/.57; vec2 id=floor(g), f=fract(g)-.5; vec2 bq=abs(mod(q+vec2(1.6,.9),5.13)-2.565); float band=max(smoothstep(.285+fw,.285-fw,bq.x),smoothstep(.285+fw,.285-fw,bq.y));
    float joint=max(aaLine(.5-abs(f.x),.013,fw/.57),aaLine(.5-abs(f.y),.013,fw/.57))*smoothstep(.35,.05,fw); float h=hash2(id); vec3 st=mix(vec3(.265,.255,.24),vec3(.085,.088,.098),band)*(.82+.36*h)*(.85+.3*n3);
    st*=1.-.55*joint; st*=.62+.38*(1.-uWet); alb=mix(alb,st,pave); nn=(vec3(hash2(id+7.),0.,hash2(id+13.))-.5)*.045+vec3(n3-.5,0.,n2-.5)*.03; float puddle=smoothstep(.50,.66,n1*.75+n2*.25); rough=mix(.42+.25*h,.05,puddle); nn*=1.-puddle*.9; wet=mix(.62,1.,puddle);
  }
  if(asph>.01){ vec3 a=vec3(.045,.047,.052)*(.8+.5*n3); float puddle=smoothstep(.55,.7,n1); alb=mix(alb,a,asph); rough=mix(rough,mix(.6,.12,puddle),asph); wet=mix(wet,.7,asph); nn=mix(nn,vec3(n3-.5,0.,n2-.5)*.07,asph); }
#ifdef STEP
  /* the steps: a pale worn edge on every tread, dark risers; none inside the fountain */
  if(length(p.xz-vec2(FX,FZ))<3.5) discard; float s=-(p.x-SX)*SDZ+(p.z-SZ)*SDX, q=s<5.6?s:s-5.6; if(s>-.02&&q<TR*(s<5.6?8.:9.)){ if(n.y>.5) alb=mix(alb,vec3(.36,.35,.33)*(.8+.4*n3),.85*smoothstep(.062+fw,.062-fw,fract(q/TR+.001)*TR)*smoothstep(.25,.04,fw)); else alb=vec3(.10,.10,.105)*(.8+.4*n3); }
#endif
  /* snow: thick on grass and corners, trodden away where people walk */
  float sn=max(grass*smoothstep(.12,.42,n1*.6+n2*.4+.12),(1.-pave)*(1.-asph)*smoothstep(.42,.60,n1*.7+n2*.3)); sn=max(sn,pave*(1.-sq)*smoothstep(.62,.72,n1*.6+n2*.4)*.8);
  float fd=length(p.xz-uFloor.xy); sn=max(sn,uSnowCover*smoothstep(.55-.35*uSnowCover,.75-.25*uSnowCover,n1*.45+n2*.35+n3*.2)*(.35+.65*smoothstep(uFloor.z-1.,uFloor.z+3.,fd)));
  vec3 snow=vec3(.66,.70,.78)*(.86+.2*n3); if(grass>.2) alb=mix(alb,vec3(.045,.055,.03)*(.6+n3),grass); alb=mix(alb,snow,sn); rough=mix(rough,1.,sn); wet*=1.-sn;
  float spark=sn*step(.986,hash2(floor(p.xz*46.)))*pow(max(0.,sin(dot(V,vec3(31.,47.,23.))+hash2(floor(p.xz*46.)+3.)*40.)),12.)*smoothstep(26.,5.,dist);
  vec3 amb=ambient(p,n); vec3 rad=alb*amb+snow*spark*(amb*5.+.02);
  /* street lamps outside the lit volume of the scene */
  float far=smoothstep(70.,150.,length(p.xz)); rad+=alb*vec3(1.,.56,.22)*far*(asph*1.1+.25)*lampAt(p.xz)*(.25+.75*n1)*(.55+wave(p.xz)*3.)*smoothstep(330.,240.,length(p.xz));
  /* mirror */
  float flatk=smoothstep(1.4,.35,abs(p.y-uPlane-(yL(p.xz)-uPlane)))*smoothstep(3.2,1.,abs(p.y-uPlane)); float fr=.035+.965*pow(1.-max(dot(V,vec3(0.,1.,0.)),0.),4.5); 
  if(wet>.02&&uReflPass<.5&&dist<170.){ vec3 m=mirror(p,nn,rough); rad+=m*fr*wet*flatk*uWet*mix(1.35,.8,rough); }
  /* the dance floor: rings of light set in the paving */
  if(uRing.x+uRing.y>.001&&fd<uFloor.z+4.){ float a=atan(p.z-uFloor.y,p.x-uFloor.x); float r1=aaLine(fd-uFloor.z,.032,fw), r2=aaLine(fd-uFloor.z-.42,.02,fw), r3=aaLine(fd-uFloor.z*.5,.018,fw); float dash=.55+.45*smoothstep(-.2,.2,sin(a*48.+uTime*uRing.w*6.));
    float run=pow(.5+.5*cos(a*3.-uTime*uRing.w*2.2),4.); rad+=(uRingA*(r1*(.7+1.6*run)+r3*.5)+uRingB*r2*dash)*uRing.x*4.; rad+=alb*(uRingA+uRingB)*uRing.x*(.55/(1.+pow(abs(fd-uFloor.z)*1.7,2.)));
    float pt=fd/uFloor.z; if(pt<1.&&uRing.y>.001){ /* star rosette laid into the floor */ float k=8., an=abs(fract(a/6.2832*k+uTime*.02)-.5)*2.; float st=aaLine(pt-mix(.52,.93,an),.0036,fw/uFloor.z)+aaLine(pt-mix(.80,.36,an),.003,fw/uFloor.z)*.7+aaLine(pt-.22,.0036,fw/uFloor.z); rad+=mix(uRingB,uRingA,pt)*st*uRing.y*2.4; } }
  put(rad,alb*(1.-.35*wet),n,wet);
}`.replace('yL(p.xz)', '(.15-.012*p.x+.014*p.z)');

export function makeGround(mask: THREE.Texture): THREE.Object3D[] {
  mask.flipY = false; mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping; mask.minFilter = THREE.LinearMipmapLinearFilter; mask.anisotropy = 4; mask.needsUpdate = true; G.uMask.value = mask;
  // 1 m cells round the square, 8 m at the rim
  const ax: number[] = []; for (let v = -320; v <= 320;) { ax.push(v); const d = Math.abs(v + (v < 0 ? 1 : 0)); v += d < 36 ? 1 : d < 72 ? 2 : d < 136 ? 4 : 8; }
  const n = ax.length, P: number[] = [], ix: number[] = [];
  for (const z of ax) for (const x of ax) P.push(x, inWedge(x, z) ? yLow(x, z) - 0.6 : soilY(x, z), z);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const x = (ax[i]! + ax[i + 1]!) / 2, z = (ax[j]! + ax[j + 1]!) / 2, k = j * n + i; const c: V2[] = [[ax[i]!, ax[j]!], [ax[i + 1]!, ax[j]!], [ax[i + 1]!, ax[j + 1]!], [ax[i]!, ax[j + 1]!]];
    if (x < 6 || x > 24 || z < -28 || z > -9 || !(c.some((q) => inside(PIT, q[0], q[1])) || PIT.some((q) => q[0] > c[0]![0] && q[0] < c[1]![0] && q[1] > c[0]![1] && q[1] < c[2]![1]) || inside(PIT, x, z))) { ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); continue; }
    // a cell the stairwell cuts: keep what lies outside, one edge at a time
    let rest = c; PIT.forEach((a, e) => { const b = PIT[(e + 1) % 4]!, nx = b[1] - a[1], nz = -(b[0] - a[0]), d = nx * a[0] + nz * a[1], out = clip(rest, nx, nz, d); rest = clip(rest, -nx, -nz, -d); if (out.length < 3) return; const v = P.length / 3; for (const q of out) P.push(q[0], soilY(q[0], q[1]), q[1]); for (let t = 1; t < out.length - 1; t++) ix.push(v, v + t + 1, v + t); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  const VS = /* glsl */ `in vec3 position,normal; out vec3 vP,vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, ground = new THREE.Mesh(g, material(VS, FS, G)); ground.frustumCulled = false;
  const k = (x: number) => x.toFixed(4), steps = new THREE.Mesh(stepsGeometry(), material(VS, `#define STEP\n#define FX ${k(FOUNTAIN.x)}\n#define FZ ${k(FOUNTAIN.z)}\n#define SX ${k(STEPS.x)}\n#define SZ ${k(STEPS.z)}\n#define SDX ${k(STEPS.dx)}\n#define SDZ ${k(STEPS.dz)}\n#define TR ${k(TREAD)}\n${FS}`, G)); steps.frustumCulled = false;
  return [ground, steps];
}

/** Part of polygon p on the side where a*x + b*z >= c. */
export function clip(p: V2[], a: number, b: number, c: number): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < p.length; i++) { const P = p[i]!, Q = p[(i + 1) % p.length]!, u = a * P[0] + b * P[1] - c, v = a * Q[0] + b * Q[1] - c; if (u >= 0) out.push(P); if (u >= 0 !== v >= 0) { const t = u / (u - v); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); } }
  return out;
}
/** Vertical prism over a convex polygon: top at y(x,z), sides down by `deep`. */
export function prism(P: number[], N: number[], poly: V2[], y: (x: number, z: number) => number, deep: number): void {
  let area = 0; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]!; area += a[0] * b[1] - b[0] * a[1]; }); const q = area > 0 ? [...poly].reverse() : poly;
  for (let i = 1; i < q.length - 1; i++) for (const k of [0, i, i + 1]) { const v = q[k]!; P.push(v[0], y(v[0], v[1]), v[1]); N.push(0, 1, 0); }
  for (let i = 0; i < q.length; i++) { const a = q[i]!, b = q[(i + 1) % q.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue; const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, ya = y(a[0], a[1]), yb = y(b[0], b[1]);
    P.push(a[0], ya, a[1], a[0], ya - deep, a[1], b[0], yb - deep, b[1], a[0], ya, a[1], b[0], yb - deep, b[1], b[0], yb, b[1]); for (let k = 0; k < 6; k++) N.push(nx, 0, nz); }
}

function stepsGeometry(): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], { x, z, dx, dz, south } = STEPS;
  const wedge: V2[] = [[x, z], [18.2, z + ((18.2 - x) * dz) / dx], [18.2, south], [x, south]], bounds: number[] = [0];
  for (let i = 1; i <= 8; i++) bounds.push(i * TREAD); for (let i = 0; i <= 9; i++) bounds.push(5.6 + i * TREAD); bounds.push(14);
  for (let i = 0; i < bounds.length - 1; i++) {
    const s0 = bounds[i]!, s1 = bounds[i + 1]!; if (s1 - s0 < 1e-3) continue;
    // s = -(X-x)*dz + (Z-z)*dx  ->  -dz*X + dx*Z >= s0 + (-dz*x + dx*z)
    const k = -dz * x + dx * z; let p = clip(wedge, -dz, dx, s0 + k); p = clip(p, dz, -dx, -(s1 + k)); if (p.length < 3) continue; const h = stepRise((s0 + s1) / 2);
    prism(P, N, p, (a, b) => Math.min(yLow(a, b) + h, Math.max(yLow(a, b), 2.45 - 0.073 * a)), 1.4);
  }
  // underpass: treads going down to the north
  const [a, b] = [PIT[0]!, PIT[1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ex = (b[0] - a[0]) / l, ez = (b[1] - a[1]) / l, nx = ez, nz = -ex, k0 = nx * a[0] + nz * a[1], y0 = yLow(14, -14);
  for (let i = 0; i < 26; i++) { let p = clip(PIT, nx, nz, k0 + i * TREAD); p = clip(p, -nx, -nz, -(k0 + (i === 25 ? 30 : i + 1) * TREAD)); if (p.length < 3) continue; const y = y0 - RISE * (i + 1); prism(P, N, p, () => y, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
