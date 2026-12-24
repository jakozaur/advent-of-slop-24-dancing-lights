import * as THREE from 'three';
import { HEAD, REFLECTED, U } from './shared';
import type { Lights } from './lights';

const FULL_VS = /* glsl */ `in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const COMP = /* glsl */ `
in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uRad,uAlb,uD,uVol,uIrr; uniform vec2 uSize,uLow; uniform float uLightOn;
float lz(float d){ return uNearFar.x*uNearFar.y/(uNearFar.y-d*(uNearFar.y-uNearFar.x)); }
void main(){
  vec4 rad=texture(uRad,vUv), alb=texture(uAlb,vUv); float z=lz(texture(uD,vUv).r); vec3 vol=vec3(0.),irr=vec3(0.);
  if(uLightOn>.5){
    vec2 p=vUv*uLow-.5, b=floor(p), f=p-b; float W=0.;
    for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 c=(b+vec2(i,j)+.5)/uLow; float zi=lz(texture(uD,c).r);
      float w=((i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)+.02)*(1./(.02+abs(zi-z)/z)); vol+=texture(uVol,c).rgb*w; irr+=texture(uIrr,c).rgb*w; W+=w; }
    vol/=W; irr/=W;
  }
  o=vec4(rad.rgb+irr*alb.rgb+vol,1.);
}`;
const REFL = /* glsl */ `in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uRad,uAlb,uVol,uIrr; void main(){ vec4 a=texture(uAlb,vUv); o=vec4(texture(uRad,vUv).rgb+texture(uVol,vUv).rgb+texture(uIrr,vUv).rgb*a.rgb,1.); }`;
const DOWN = /* glsl */ `in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uT; uniform vec2 uTx; uniform float uFirst;
vec3 s(float x,float y){ return min(texture(uT,vUv+uTx*vec2(x,y)).rgb,vec3(60.)); }
float kar(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))*.35); }
void main(){ vec3 a=s(-1.,-1.),b=s(1.,-1.),c=s(-1.,1.),d=s(1.,1.),e=s(0.,0.),f=s(-2.,0.),g=s(2.,0.),h=s(0.,-2.),i=s(0.,2.),j=s(-2.,-2.),k=s(2.,-2.),l=s(-2.,2.),m=s(2.,2.);
  vec3 q0=(a+b+c+d)*.25,q1=(j+f+h+e)*.25,q2=(f+l+e+i)*.25,q3=(h+e+k+g)*.25,q4=(e+i+g+m)*.25;
  if(uFirst>.5){ float w0=.5*kar(q0),w1=.125*kar(q1),w2=.125*kar(q2),w3=.125*kar(q3),w4=.125*kar(q4); o=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.); }
  else o=vec4(q0*.5+(q1+q2+q3+q4)*.125,1.); }`;
const UP = /* glsl */ `in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uT; uniform vec2 uTx; uniform float uK;
void main(){ vec3 c=texture(uT,vUv).rgb*4.; vec2 t=uTx; 
  c+=(texture(uT,vUv+vec2(t.x,0.)).rgb+texture(uT,vUv-vec2(t.x,0.)).rgb+texture(uT,vUv+vec2(0.,t.y)).rgb+texture(uT,vUv-vec2(0.,t.y)).rgb)*2.;
  c+=texture(uT,vUv+t).rgb+texture(uT,vUv-t).rgb+texture(uT,vUv+vec2(t.x,-t.y)).rgb+texture(uT,vUv+vec2(-t.x,t.y)).rgb; o=vec4(c/16.*uK,1.); }`;
const TONE = /* glsl */ `in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uT,uB; uniform float uExp,uBloom,uFade,uSat,uVig,uGrain; uniform vec2 uSize; uniform vec3 uLift;
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; v=a/b;
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
void main(){
  vec3 c=texture(uT,vUv).rgb; vec3 b=texture(uB,vUv).rgb; c=c+b*uBloom; c*=uExp;
  vec2 q=(vUv-.5)*vec2(min(uSize.x/uSize.y,1.6),1.); c*=mix(1.,1./pow(1.+dot(q,q)*.9,2.),uVig);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,uSat))+uLift;
  c=aces(c*1.35); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(hash2(gl_FragCoord.xy+fract(uTime*7.31)*617.)-.5)*uGrain*(1.-.6*l/(l+.3)); o=vec4(c*uFade,dot(c,vec3(.299,.587,.114)));
}`;
const FXAA = /* glsl */ `in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uT; uniform vec2 uTx;
void main(){ vec4 m=texture(uT,vUv); float M=m.a,N=textureOffset(uT,vUv,ivec2(0,1)).a,S=textureOffset(uT,vUv,ivec2(0,-1)).a,E=textureOffset(uT,vUv,ivec2(1,0)).a,W=textureOffset(uT,vUv,ivec2(-1,0)).a;
  float mx=max(M,max(max(N,S),max(E,W))),mn=min(M,min(min(N,S),min(E,W))),r=mx-mn; if(r<max(.035,mx*.11)){ o=vec4(m.rgb,1.); return; }
  float NW=textureOffset(uT,vUv,ivec2(-1,1)).a,NE=textureOffset(uT,vUv,ivec2(1,1)).a,SW=textureOffset(uT,vUv,ivec2(-1,-1)).a,SE=textureOffset(uT,vUv,ivec2(1,-1)).a;
  float sub=sat(abs((2.*(N+S+E+W)+NW+NE+SW+SE)/12.-M)/r); sub=smoothstep(0.,1.,sub); sub=sub*sub*.6;
  float eh=abs(N+S-2.*M)*2.+abs(NE+SE-2.*E)+abs(NW+SW-2.*W), ev=abs(E+W-2.*M)*2.+abs(NE+NW-2.*N)+abs(SE+SW-2.*S); bool hz=eh>=ev;
  float p=hz?N:E,n=hz?S:W,gp=abs(p-M),gn=abs(n-M); float st=hz?uTx.y:uTx.x,ol,g; if(gp<gn){ st=-st; ol=n; g=gn; } else { ol=p; g=gp; }
  vec2 uv=vUv,es=hz?vec2(uTx.x,0.):vec2(0.,uTx.y); if(hz) uv.y+=st*.5; else uv.x+=st*.5; float el=(M+ol)*.5,gt=g*.25; vec2 a=uv+es,b=uv-es; float da=0.,db=0.; bool fa=false,fb=false; float k=1.;
  for(int i=0;i<9;i++){ if(!fa){ da=texture(uT,a).a-el; fa=abs(da)>=gt; } if(!fb){ db=texture(uT,b).a-el; fb=abs(db)>=gt; } if(fa&&fb) break; k=i<3?1.:i<6?2.:4.; if(!fa) a+=es*k; if(!fb) b-=es*k; }
  float pa=hz?a.x-vUv.x:a.y-vUv.y,pb=hz?vUv.x-b.x:vUv.y-b.y; float sd=min(pa,pb); bool ds=(pa<=pb?da:db)>=0.; float e=(ds==(M-el>=0.))?0.:.5-sd/(pa+pb);
  float f=max(e,sub); if(hz) uv=vUv+vec2(0.,st*f); else uv=vUv+vec2(st*f,0.); o=vec4(texture(uT,uv).rgb,1.); }`;

export interface Quality { scale: number; samples: number; light: number; refl: number; }
export interface Grade { exposure: number; bloom: number; fade: number; saturation: number; haze: number; lift: THREE.Color }

export class Pipeline {
  readonly main = new THREE.Scene(); readonly fx = new THREE.Scene();
  private quad = new THREE.Mesh(new THREE.BufferGeometry(), undefined as unknown as THREE.Material); private fs = new THREE.Scene(); private cam = new THREE.OrthographicCamera();
  private g!: THREE.WebGLRenderTarget; private light!: THREE.WebGLRenderTarget; private hdr!: THREE.WebGLRenderTarget; private ldr!: THREE.WebGLRenderTarget;
  private rg!: THREE.WebGLRenderTarget; private rl!: THREE.WebGLRenderTarget; private refl!: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = [];
  private mComp; private mRefl; private mDown; private mUp; private mTone; private mFxaa; private rcam = new THREE.PerspectiveCamera(); private vp = new THREE.Matrix4();
  w = 0; h = 0; q: Quality = { scale: 1, samples: 4, light: 2, refl: 2 }; private dirty = true;

  constructor(readonly r: THREE.WebGLRenderer, readonly lights: Lights) {
    this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad.frustumCulled = false; this.fs.add(this.quad);
    const m = (fs: string, u: THREE.ShaderMaterialParameters['uniforms'], add = false) => new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: HEAD + FULL_VS, fragmentShader: HEAD + fs, uniforms: { ...U, ...u }, depthTest: false, depthWrite: false,
      ...(add ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : { blending: THREE.NoBlending }) });
    const t = () => ({ value: null as THREE.Texture | null }), v2 = () => ({ value: new THREE.Vector2() }), f = (x = 0) => ({ value: x });
    this.mComp = m(COMP, { uRad: t(), uAlb: t(), uD: t(), uVol: t(), uIrr: t(), uSize: v2(), uLow: v2(), uLightOn: f(1) });
    this.mRefl = m(REFL, { uRad: t(), uAlb: t(), uVol: t(), uIrr: t() });
    this.mDown = m(DOWN, { uT: t(), uTx: v2(), uFirst: f() }); this.mUp = m(UP, { uT: t(), uTx: v2(), uK: f(1) }, true);
    this.mTone = m(TONE, { uT: t(), uB: t(), uExp: f(1), uBloom: f(0.1), uFade: f(1), uSat: f(1), uVig: f(1), uGrain: f(0.018), uSize: v2(), uLift: { value: new THREE.Color() } });
    this.mFxaa = m(FXAA, { uT: t(), uTx: v2() });
  }

  resize(w: number, h: number, q: Quality): void {
    if (w === this.w && h === this.h && q.scale === this.q.scale && q.samples === this.q.samples && q.light === this.q.light && q.refl === this.q.refl && !this.dirty) return;
    for (const t of [this.g, this.light, this.hdr, this.ldr, this.rg, this.rl, this.refl, ...this.mips]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.w = w; this.h = h; this.q = { ...q }; this.dirty = false;
    const HF = THREE.HalfFloatType, half = (x: number, y: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(x)), Math.max(2, Math.round(y)), { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
    const gbuf = (x: number, y: number, samples: number) => {
      const t = half(x, y, { count: 3, samples, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      for (const i of [1, 2]) t.textures[i]!.type = THREE.UnsignedByteType;
      t.depthTexture = new THREE.DepthTexture(t.width, t.height, THREE.UnsignedIntType); return t;
    };
    const W = w * q.scale, H = h * q.scale;
    this.g = gbuf(W, H, q.samples); this.light = half(W / q.light, H / q.light, { count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.hdr = half(W, H); this.ldr = half(W, H, { type: THREE.UnsignedByteType });
    this.rg = gbuf(W / q.refl, H / q.refl, 0); this.rl = half(W / q.refl / 1.5, H / q.refl / 1.5, { count: 2 });
    this.refl = half(W / q.refl, H / q.refl, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.mips = []; let bw = W / 2, bh = H / 2; for (let i = 0; i < 7 && Math.min(bw, bh) > 6; i++, bw /= 2, bh /= 2) this.mips.push(half(bw, bh));
  }

  private pass(m: THREE.RawShaderMaterial, t: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.fs, this.cam); }

  private lightPass(cam: THREE.PerspectiveCamera, g: THREE.WebGLRenderTarget, out: THREE.WebGLRenderTarget, haze: number): void {
    const u = this.lights.mat.uniforms; u.uD!.value = g.depthTexture; u.uN!.value = g.textures[2]; (u.uSize!.value as THREE.Vector2).set(out.width, out.height); u.uHaze!.value = haze;
    (u.uInvVP!.value as THREE.Matrix4).copy(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).invert();
    this.r.setRenderTarget(out); this.r.clear(); this.r.render(this.lights.scene, cam);
  }

  /** Additive points over a finished picture, tested against the depth of the surfaces it was made from. */
  private sprites(cam: THREE.PerspectiveCamera, g: THREE.WebGLRenderTarget, out: THREE.WebGLRenderTarget): void {
    U.uDepth.value = g.depthTexture; U.uDepthOn.value = 1; U.uRes.value.set(out.width, out.height); this.r.setRenderTarget(out); this.r.render(this.fx, cam); U.uDepthOn.value = 0; U.uDepth.value = null;
  }

  render(cam: THREE.PerspectiveCamera, gr: Grade): void {
    const r = this.r; r.autoClear = false; cam.updateMatrixWorld(); U.uNearFar.value.set(cam.near, cam.far);
    // 1. what the wet ground sees: the same scene from the mirrored camera
    const rc = this.rcam, P = U.uPlane.value; rc.fov = cam.fov; rc.aspect = cam.aspect; rc.near = cam.near; rc.far = cam.far;
    const e = cam.matrixWorld.elements, f = new THREE.Vector3(-e[8]!, e[9]!, -e[10]!);
    rc.position.set(cam.position.x, 2 * P - cam.position.y, cam.position.z); rc.up.set(e[4]!, -e[5]!, e[6]!).negate(); rc.lookAt(f.add(rc.position)); rc.updateProjectionMatrix(); rc.updateMatrixWorld(); rc.layers.set(REFLECTED);
    U.uReflPass.value = 1; U.uDepthOn.value = 0; U.uPx.value = this.rg.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    r.setRenderTarget(this.rg); r.clear(); U.uRefl.value = null; r.render(this.main, rc);
    this.lightPass(rc, this.rg, this.rl, gr.haze);
    const ur = this.mRefl.uniforms; ur.uRad!.value = this.rg.textures[0]; ur.uAlb!.value = this.rg.textures[1]; ur.uVol!.value = this.rl.textures[0]; ur.uIrr!.value = this.rl.textures[1]; this.pass(this.mRefl, this.refl);
    this.sprites(rc, this.rg, this.refl);
    U.uRefl.value = this.refl.texture; U.uReflVP.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
    // 2. surfaces
    U.uReflPass.value = 0; U.uPx.value = this.g.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    r.setRenderTarget(this.g); r.clear(); r.render(this.main, cam);
    // 3. lamps: haze and surfaces
    this.lightPass(cam, this.g, this.light, gr.haze);
    const uc = this.mComp.uniforms; uc.uRad!.value = this.g.textures[0]; uc.uAlb!.value = this.g.textures[1]; uc.uD!.value = this.g.depthTexture; uc.uVol!.value = this.light.textures[0]; uc.uIrr!.value = this.light.textures[1];
    (uc.uLow!.value as THREE.Vector2).set(this.light.width, this.light.height); this.pass(this.mComp, this.hdr);
    // 4. sprites
    this.sprites(cam, this.g, this.hdr);
    // 5. bloom
    let src: THREE.WebGLRenderTarget = this.hdr; const ud = this.mDown.uniforms, uu = this.mUp.uniforms;
    this.mips.forEach((m, i) => { ud.uT!.value = src.texture; (ud.uTx!.value as THREE.Vector2).set(1 / src.width, 1 / src.height); ud.uFirst!.value = i ? 0 : 1; this.pass(this.mDown, m); src = m; });
    const k = [0.75, 0.8, 0.85, 0.9, 0.95, 1];
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]!; uu.uT!.value = s.texture; (uu.uTx!.value as THREE.Vector2).set(1 / s.width, 1 / s.height); uu.uK!.value = k[i - 1] ?? 1; this.pass(this.mUp, this.mips[i - 1]!); }
    // 6. grade
    const ut = this.mTone.uniforms; ut.uT!.value = this.hdr.texture; ut.uB!.value = this.mips[0]!.texture; ut.uExp!.value = gr.exposure; ut.uBloom!.value = gr.bloom / this.mips.length; ut.uFade!.value = gr.fade; ut.uSat!.value = gr.saturation;
    (ut.uSize!.value as THREE.Vector2).set(this.w, this.h); (ut.uLift!.value as THREE.Color).copy(gr.lift); this.pass(this.mTone, this.ldr);
    this.mFxaa.uniforms.uT!.value = this.ldr.texture; (this.mFxaa.uniforms.uTx!.value as THREE.Vector2).set(1 / this.ldr.width, 1 / this.ldr.height); this.pass(this.mFxaa, null);
  }
}
