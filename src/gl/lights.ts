import * as THREE from 'three';
import { HEAD, U } from './shared';

/**
 * Every lamp in the show: cones (moving heads, searchlights) and points (globes, glows). Each is one instanced prism.
 * One draw gives both what the haze shows (closed-form integral of the beam along the view ray) and what the beam
 * lands on (irradiance from G-buffer depth and normal), at reduced resolution.
 */
export const MAX_LIGHTS = 360;
const VS = /* glsl */ `
in vec3 position; in vec4 aPos, aDir, aCol, aPar; /* pos+r0, dir+length, rgb+slope, volume, surface, type, gobo */
out vec3 vW; flat out vec4 fPos, fDir, fCol, fPar;
void main(){
  vec3 D=aDir.xyz, X=normalize(abs(D.y)<.9?cross(D,vec3(0,1,0)):cross(D,vec3(1,0,0))), Y=cross(D,X);
  float L=aDir.w, s=position.z, r=(aPos.w+aCol.w*s*L)*(aPar.z<.5?2.4:1.18)+.02; vec3 o=aPos.xyz;
  if(aPar.z>.5){ o-=D*L; L*=2.; r=aDir.w*1.18; }
  vec3 w=o+D*s*L+(X*position.x+Y*position.y)*r; vW=w; fPos=aPos; fDir=aDir; fCol=aCol; fPar=aPar;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}`;
const FS = /* glsl */ `
layout(location=0) out vec4 oVol; layout(location=1) out vec4 oIrr;
in vec3 vW; flat in vec4 fPos, fDir, fCol, fPar;
uniform sampler2D uD, uN; uniform vec2 uSize; uniform mat4 uInvVP; uniform float uHaze, uSurf;
float erfa(float x){ float t=1./(1.+.3275911*abs(x)); float y=1.-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*exp(-x*x); return sign(x)*y; }
float haze(vec3 p){ return .62+.95*texture(uNoise3,p*vec3(.021,.034,.021)+vec3(uTime*.012,-uTime*.006,uTime*.009)).r*(.42+.5*texture(uNoise3,p*.043-vec3(uTime*.02,0.,uTime*.011)).r); }
void main(){
  vec2 uv=gl_FragCoord.xy/uSize; float dz=texture(uD,uv).r; vec4 q=uInvVP*vec4(uv*2.-1.,dz*2.-1.,1.); vec3 P=q.xyz/q.w;
  vec3 O=cameraPosition, V=normalize(vW-O); float tz=dz>=1.?1e6:length(P-O); vec3 vol=vec3(0.), irr=vec3(0.), C=fCol.rgb;
  vec3 N=texture(uN,uv).xyz*2.-1.; bool hit=dz<1.&&uSurf>.5&&dot(N,N)>.2;
  if(fPar.z<.5){ /* cone */
    vec3 D=fDir.xyz, w=O-fPos.xyz; float a=dot(V,D), b=max(1.-a*a,1e-4), dv=dot(w,V), dd=dot(w,D), L=fDir.w;
    float t=(a*dd-dv)/b, s=(dd-a*dv)/b; t=clamp(t,0.,1e5); s=clamp(dot(w+V*t,D),0.,L); t=max(0.,dot(fPos.xyz+D*s-O,V));
    vec3 m=w+V*t-D*s; float sg=(fPos.w+fCol.w*s)*.62, sn=sqrt(b), d2=dot(m,m);
    float k=sn/(sg*1.4142), win=.5*(erfa((tz-t)*k)-erfa(-t*k));
    float g=.42, ph=(1.-g*g)/pow(1.+g*g-2.*g*dot(D,-V),1.5);
    float I=exp(-d2/(2.*sg*sg))/(2.5*sg*max(sn,.035))*win*ph*exp(-s*.0062)*smoothstep(L,L*.6,s);
    /* a beam that sweeps over the lens would flash the whole picture: it dims as it comes close */
    float cs=clamp(dd,0.,L); vec3 cm=w-D*cs; float cR=fPos.w+fCol.w*cs, near=smoothstep(cR*1.1,cR*2.+5.5,length(cm));
    vol=C*I*fPar.x*uHaze*haze(fPos.xyz+D*s)*(1.+2.5*exp(-s*.9))*near;
    if(hit){ vec3 e=P-fPos.xyz; float ps=dot(e,D), R=fPos.w+fCol.w*ps; if(ps>0.&&ps<L+2.){ vec3 q=e-D*ps; float r=length(q)/R; float m=smoothstep(1.12,.72,r);
      if(fPar.w>.5){ vec3 X=normalize(abs(D.y)<.9?cross(D,vec3(0,1,0)):cross(D,vec3(1,0,0))), Y=cross(D,X); float an=atan(dot(q,Y),dot(q,X))+uTime*.5*(fPar.w>1.5?-1.:1.);
        float f=fPar.w>2.5?6.:8., st=abs(fract(an/6.2832*f)-.5)*2.; m*=smoothstep(.0,.18,1.05*pow(st,.8)+.12-r)+.9*smoothstep(.06,.0,abs(r-.86))+.8*smoothstep(.05,.0,abs(r-.3)); }
      irr=C*m*fPar.y/(R*R+.02)*(max(dot(N,-D),0.)*.9+.1)*exp(-ps*.002); } }
  } else { /* point */
    float R=fDir.w; vec3 w=fPos.xyz-O; float t=clamp(dot(w,V),0.,1e5); float d=length(w-V*t)+fPos.w*.5; float f=1.-sat(d/R); f*=f;
    vol=C*fPar.x*uHaze*f/d*max(0.,atan((min(tz,t+R)-t)/d)+atan(min(t,R)/d))*.32;
    if(hit){ vec3 l=fPos.xyz-P; float d2=dot(l,l), x=d2/(R*R); if(x<1.){ float wn=(1.-x*x); irr=C*fPar.y*wn*wn/(d2+fPos.w*fPos.w+.04)*(max(dot(N,l)/sqrt(d2),0.)*.8+.2); } }
  }
  oVol=vec4(vol,1.); oIrr=vec4(irr,1.);
}`;

export class Lights {
  n = 0;
  private data = new Float32Array(MAX_LIGHTS * 16);
  private ib = new THREE.InstancedInterleavedBuffer(this.data, 16);
  readonly mesh: THREE.Mesh; readonly mat: THREE.RawShaderMaterial; private geo = new THREE.InstancedBufferGeometry();
  readonly scene = new THREE.Scene();

  constructor() {
    const S = 8, p: number[] = [], ix: number[] = [], k = 1 / Math.cos(Math.PI / S);
    for (let j = 0; j < 2; j++) for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2; p.push(Math.cos(a) * k, Math.sin(a) * k, j); }
    for (let i = 0; i < S; i++) { const a = i, b = (i + 1) % S; ix.push(a, b, b + S, a, b + S, a + S); }
    for (let i = 1; i < S - 1; i++) { ix.push(0, i + 1, i, S, S + i, S + i + 1); }
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.geo.setIndex(ix);
    this.ib.setUsage(THREE.DynamicDrawUsage);
    ['aPos', 'aDir', 'aCol', 'aPar'].forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4)));
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: HEAD + VS, fragmentShader: HEAD + FS, side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { ...U, uD: { value: null }, uN: { value: null }, uSize: { value: new THREE.Vector2() }, uInvVP: { value: new THREE.Matrix4() }, uHaze: { value: 1 }, uSurf: { value: 1 } },
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.layers.enable(1); this.scene.add(this.mesh);
  }

  begin(): void { this.n = 0; }

  /** Cone from p along unit d: r0 lens radius, slope = tan(half angle), vol = strength in haze, surf = strength on surfaces. */
  cone(px: number, py: number, pz: number, dx: number, dy: number, dz: number, len: number, r0: number, slope: number, r: number, g: number, b: number, vol: number, surf: number, gobo = 0): void {
    if (this.n >= MAX_LIGHTS) throw new Error(`lights: more than ${MAX_LIGHTS}`);
    if (r + g + b < 1e-3) return;
    this.data.set([px, py, pz, r0, dx, dy, dz, len, r, g, b, slope, vol, surf, 0, gobo], this.n++ * 16);
  }

  point(px: number, py: number, pz: number, radius: number, size: number, r: number, g: number, b: number, vol: number, surf: number): void {
    if (this.n >= MAX_LIGHTS) throw new Error(`lights: more than ${MAX_LIGHTS}`);
    if (r + g + b < 1e-3) return;
    this.data.set([px, py, pz, size, 0, 1, 0, radius, r, g, b, 0, vol, surf, 1, 0], this.n++ * 16);
  }

  end(): void { this.geo.instanceCount = this.n; this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, this.n * 16); this.ib.needsUpdate = true; }
}
