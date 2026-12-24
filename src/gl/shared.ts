import * as THREE from 'three';

/** Uniforms every material can use. One object per name, shared by reference. */
export const U = {
  /** Seconds that always run: flames, cloth, haze. */
  uTime: { value: 0 },
  /** Seconds of the show: what the cues are written against. */
  uShow: { value: 0 },
  uCurves: { value: null as THREE.Texture | null },
  uNoise: { value: null as THREE.Texture | null },
  uNoise3: { value: null as THREE.Data3DTexture | null },
  uSkyAmb: { value: new THREE.Color() },
  uGroundAmb: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uGlowPos: { value: new THREE.Vector3(3, 9, 6) },
  uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
  uMoonCol: { value: new THREE.Color() },
  /** Street lights: level, and two rings running out from the castle: off inside the first, on again inside the second. */
  uLamps: { value: 1 },
  uLampR: { value: new THREE.Vector2(-100, -100) },
  uCityLit: { value: 0.3 },
  /** Ring of light running out over the city: radius, width, strength. */
  uWave: { value: new THREE.Vector4(0, 60, 0, 0) },
  uWaveCol: { value: new THREE.Color(1, 0.7, 0.35) },
  uRefl: { value: null as THREE.Texture | null },
  uReflVP: { value: new THREE.Matrix4() },
  uReflPass: { value: 0 },
  uPlane: { value: 0.12 },
  /** Main pass: soft depth test against the G-buffer for sprites. x: on/off, yz: 1/size. */
  uDepth: { value: null as THREE.Texture | null },
  uDepthOn: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uNearFar: { value: new THREE.Vector2(0.3, 40000) },
  uPx: { value: 1 },
};
export type Uniforms = Record<string, THREE.IUniform>;

export const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
uniform mat4 projectionMatrix, viewMatrix, modelMatrix; uniform vec3 cameraPosition;
uniform float uTime, uShow, uLamps, uCityLit, uReflPass, uPlane, uDepthOn, uPx;
uniform vec3 uSkyAmb, uGroundAmb, uGlow, uGlowPos, uMoonDir, uMoonCol, uWaveCol; uniform vec4 uWave; uniform vec2 uLampR;
uniform sampler2D uNoise, uCurves, uRefl, uDepth; uniform sampler3D uNoise3; uniform mat4 uReflVP; uniform vec2 uRes, uNearFar;
#define PI 3.14159265
float hash1(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 hash3(float n){ return fract(sin(vec3(n,n+1.7,n+3.1)*vec3(127.1,311.7,74.7))*43758.5453); }
vec3 hsv(float h,float s,float v){ return v*mix(vec3(1.),clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.),s); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float sat(float x){ return clamp(x,0.,1.); }
/* cue curve c at show time t, sampled at 30 Hz: see show/curves.ts */
float curve(int c,float t){ float f=clamp(t*30.,0.,8190.); int i=int(f); ivec2 p=ivec2(i%1024,i/1024+c*8), q=ivec2((i+1)%1024,(i+1)/1024+c*8);
  return mix(texelFetch(uCurves,p,0).r,texelFetch(uCurves,q,0).r,fract(f)); }
/* soft light every surface gets: sky, bounce from the ground, moon, and the show itself */
vec3 ambient(vec3 p,vec3 n){
  vec3 a=mix(uGroundAmb,uSkyAmb,n.y*.5+.5); vec3 L=uGlowPos-p; float d2=dot(L,L);
  a+=uGlow*(max(dot(n,L)/sqrt(d2),0.)*.75+.25)*700./(700.+d2);
  return a+uMoonCol*max(dot(n,uMoonDir),0.);
}
float lampAt(vec2 xz){ float d=length(xz-vec2(5.,60.)); return uLamps*mix(1.,.04,smoothstep(uLampR.x+12.,uLampR.x-12.,d)*(1.-smoothstep(uLampR.y+12.,uLampR.y-12.,d))); }
float wave(vec2 xz){ float d=(length(xz-vec2(5.,60.))-uWave.x)/uWave.y; return uWave.z*exp(-d*d); }
`;

export const FRAG_OUT = /* glsl */ `
layout(location=0) out vec4 oRad; layout(location=1) out vec4 oAlb; layout(location=2) out vec4 oNor;
void put(vec3 rad,vec3 alb,vec3 n,float wet){ oRad=vec4(rad,1.); oAlb=vec4(alb,wet); oNor=vec4(n*.5+.5,1.); }
#define CLIP(p) if(uReflPass>.5&&p.y<uPlane-.02) discard
`;

/** Depth test and size limits for additive sprites. */
export const SPRITE_FRAG = /* glsl */ `
float linZ(float d){ return uNearFar.x*uNearFar.y/(uNearFar.y-d*(uNearFar.y-uNearFar.x)); }
float softDepth(float z){ if(uDepthOn<.5) return 1.; return smoothstep(-.05,.12,(linZ(texture(uDepth,gl_FragCoord.xy/uRes).r)-z)/max(1.,z*.012)); }
`;

export function material(vs: string, fs: string, uniforms: Uniforms = {}, opt: Partial<THREE.ShaderMaterialParameters> = {}): THREE.RawShaderMaterial {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: HEAD + vs, fragmentShader: HEAD + FRAG_OUT + fs, uniforms: { ...U, ...uniforms }, ...opt,
  });
}

/** Additive sprite material: one output, no depth write, soft-tested against the G-buffer in the main pass. */
export function spriteMaterial(vs: string, fs: string, uniforms: Uniforms = {}, opt: Partial<THREE.ShaderMaterialParameters> = {}): THREE.RawShaderMaterial {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: HEAD + vs, fragmentShader: HEAD + SPRITE_FRAG + 'layout(location=0) out vec4 oRad;\n' + fs, uniforms: { ...U, ...uniforms },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, ...opt,
  });
}

/** Layer 1 is what the wet ground reflects. */
export const REFLECTED = 1;
export function reflected<T extends THREE.Object3D>(o: T): T { o.layers.enable(REFLECTED); return o; }

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Tileable value-noise textures: 2D RGBA (four independent octave sums) and 3D for haze. */
export function makeNoise(): void {
  const S = 256, r = mulberry(5), out = new Uint8Array(S * S * 4);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(S * S); let amp = 1, tot = 0;
    for (let o = 0, n = 8; o < 5; o++, n *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: n * n }, r); tot += amp;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * n, v = (y / S) * n, i = Math.floor(u), j = Math.floor(v); let f = u - i, h = v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h);
        const i1 = (i + 1) % n, j1 = (j + 1) % n, a = g[j * n + i]!, b = g[j * n + i1]!, d = g[j1 * n + i]!, e = g[j1 * n + i1]!;
        acc[y * S + x]! += amp * (a + (b - a) * f + (d - a) * h + (a - b - d + e) * f * h);
      }
    }
    for (let i = 0; i < S * S; i++) out[i * 4 + c] = Math.min(255, Math.max(0, ((acc[i]! / tot - 0.5) * 1.7 + 0.5) * 255));
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  U.uNoise.value = t;
  const N = 32, v = new Uint8Array(N * N * N), g1 = Float32Array.from({ length: 512 }, r), g2 = Float32Array.from({ length: 4096 }, r);
  const tri = (g: Float32Array, n: number, x: number, y: number, z: number): number => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (q: number) => q * q * (3 - 2 * q), a = s(x - i), b = s(y - j), c = s(z - k); let o = 0;
    for (let q = 0; q < 8; q++) { const X = q & 1, Y = (q >> 1) & 1, Z = q >> 2; o += g[((i + X) % n) + ((j + Y) % n) * n + ((k + Z) % n) * n * n]! * (X ? a : 1 - a) * (Y ? b : 1 - b) * (Z ? c : 1 - c); }
    return o;
  };
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) v[x + y * N + z * N * N] = 255 * Math.min(1, Math.max(0, (tri(g1, 8, x / 4, y / 4, z / 4) * 0.65 + tri(g2, 16, x / 2, y / 2, z / 2) * 0.35 - 0.5) * 1.6 + 0.5));
  const t3 = new THREE.Data3DTexture(v, N, N, N); t3.format = THREE.RedFormat; t3.wrapS = t3.wrapT = t3.wrapR = THREE.RepeatWrapping; t3.minFilter = t3.magFilter = THREE.LinearFilter; t3.unpackAlignment = 1; t3.needsUpdate = true;
  U.uNoise3.value = t3;
}
