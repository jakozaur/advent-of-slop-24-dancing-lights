import * as THREE from 'three';
import { material, reflected, spriteMaterial, U } from '../gl/shared';
import type { City } from './site';

const RAD = Math.PI / 180, LAT = 49.8219 * RAD, LON = 19.0444;
/** Local sidereal time in radians for a Unix time in ms (GMST, good to a second or so). */
export function sidereal(ms: number): number { const d = ms / 864e5 + 2440587.5 - 2451545; return (((280.46061837 + 360.98564736629 * d + LON) % 360) + 360) % 360 * RAD; }
/** Unit vector in local axes for right ascension and declination. */
export function skyDir(ra: number, dec: number, lst: number, out = new THREE.Vector3()): THREE.Vector3 {
  const H = lst - ra, cd = Math.cos(dec), sd = Math.sin(dec), cl = Math.cos(LAT), sl = Math.sin(LAT);
  return out.set(-cd * Math.sin(H), sl * sd + cl * cd * Math.cos(H), -(cl * sd - sl * cd * Math.cos(H)));
}
/** 24 December 2026, JPL DE421 through Skyfield. */
export const SATURN = { ra: 8.4225 * RAD, dec: 0.9275 * RAD };
const MOON = { ra0: 103.045 * RAD, dec0: 25.446 * RAD, ra1: 104.259 * RAD, dec1: 25.392 * RAD };
const SUN = { ra: 273.112 * RAD, dec: -23.408 * RAD };
export const T0 = Date.UTC(2026, 11, 24, 15, 24), T1 = Date.UTC(2026, 11, 24, 17, 0);

export const S = {
  uSun: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3() }, uTw: { value: 1 }, uLst: { value: 0 }, uStars: { value: 0 },
  uSat: { value: new THREE.Vector3() }, uStarGlow: { value: 1 }, uSkyTint: { value: new THREE.Color(0, 0, 0) },
};

export function setClock(ms: number): void {
  const l = sidereal(ms), k = (ms - T0) / (T1 - T0);
  S.uLst.value = l; skyDir(SATURN.ra, SATURN.dec, l, S.uSat.value);
  skyDir(MOON.ra0 + (MOON.ra1 - MOON.ra0) * k, MOON.dec0 + (MOON.dec1 - MOON.dec0) * k, l, S.uMoonPos.value);
  skyDir(SUN.ra, SUN.dec, l, S.uSun.value);
  const alt = Math.asin(S.uSun.value.y) / RAD; S.uTw.value = Math.min(1, Math.max(0, (alt + 18) / 12.1));
  U.uMoonDir.value.copy(S.uMoonPos.value).setY(Math.max(0.34, S.uMoonPos.value.y)).normalize();
  const m = Math.min(1, Math.max(0, S.uMoonPos.value.y / 0.2)); U.uMoonCol.value.setRGB(0.02, 0.026, 0.042).multiplyScalar(0.25 + m);
  const tw = S.uTw.value ** 1.4;
  U.uSkyAmb.value.setRGB(0.010 + 0.05 * tw, 0.013 + 0.075 * tw, 0.026 + 0.155 * tw); U.uGroundAmb.value.setRGB(0.008 + 0.022 * tw, 0.007 + 0.026 * tw, 0.008 + 0.04 * tw);
}

const SKY = /* glsl */ `
in vec3 vDir; uniform vec3 uSun,uMoonPos,uSkyTint; uniform float uTw,uStars;
void main(){
  vec3 d=normalize(vDir); float y=max(d.y,0.), tw=uTw*uTw;
  vec3 zen=mix(vec3(.0028,.0042,.0105),vec3(.020,.045,.135),tw), hor=mix(vec3(.0085,.0095,.017),vec3(.105,.135,.23),tw);
  vec3 c=mix(hor,zen,1.-exp(-y*3.2));
  float s=max(dot(normalize(d.xz+1e-5),normalize(uSun.xz)),0.); c+=uTw*(pow(s,5.)*exp(-y*7.5)*vec3(.62,.24,.075)+pow(s,2.)*exp(-y*4.)*vec3(.10,.045,.055));
  c+=exp(-y*8.5)*vec3(.040,.025,.014)*(.4+uCityLit);
  /* thin high cloud, lit by twilight, the Moon and the town */
  vec2 q=d.xz/(d.y+.16); float n=texture(uNoise,q*.055+vec2(uTime*.00035,0.)).r*.6+texture(uNoise,q*.16-vec2(uTime*.0005,0.)).g*.4; float cl=smoothstep(.52,.86,n)*smoothstep(.02,.22,d.y);
  float md=max(dot(d,normalize(uMoonPos)),0.);
  c+=cl*(mix(vec3(.010,.009,.012),vec3(.09,.075,.10),tw)+vec3(.05,.055,.065)*pow(md,14.)+uSkyTint*.10);
  float r=acos(clamp(md,-1.,1.)); float disc=smoothstep(.0118,.0108,r); vec3 mt=normalize(uMoonPos); vec2 mq=vec2(dot(d,normalize(cross(mt,vec3(0,1,0)))),d.y-mt.y)/.0112;
  float mare=texture(uNoise,mq*.09+.31).r; c+=disc*vec3(1.5,1.38,1.16)*(.55+.75*mare)*(1.-.25*dot(mq,mq)); c+=(vec3(.10,.095,.085)*exp(-r*22.)+vec3(.016,.017,.021)*exp(-r*5.))*smoothstep(-.02,.06,uMoonPos.y);
  c+=uSkyTint*exp(-y*2.2)*.05;
  oRad=vec4(c,1.); oAlb=vec4(0.); oNor=vec4(.5,.5,.5,0.);
}`;

export function makeSky(c: City): { sky: THREE.Mesh; stars: THREE.Points; star: THREE.Points } {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sky = new THREE.Mesh(g, material(/* glsl */ `in vec3 position; out vec3 vDir; void main(){ mat4 iv=inverse(viewMatrix); vec2 p=position.xy; vDir=(iv*vec4(p.x/projectionMatrix[0][0],p.y/projectionMatrix[1][1],-1.,0.)).xyz; gl_Position=vec4(p,1.,1.); }`,
    SKY, S, { depthWrite: false, depthFunc: THREE.LessEqualDepth }));
  sky.frustumCulled = false; sky.renderOrder = -10;

  const n = c.stars.length / 4, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = (c.stars[i * 4]! / 180 + 180) * RAD; a[i * 4 + 1] = (c.stars[i * 4 + 1]! / 300) * RAD; a[i * 4 + 2] = c.stars[i * 4 + 2]! / 100; a[i * 4 + 3] = c.stars[i * 4 + 3]! / 100; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); sg.setAttribute('aStar', new THREE.BufferAttribute(a, 4));
  const stars = new THREE.Points(sg, spriteMaterial(/* glsl */ `
in vec4 aStar; uniform float uLst,uStars,uTw; out vec3 vC;
void main(){ float H=uLst-aStar.x, cd=cos(aStar.y), sd=sin(aStar.y); const float cl=.6452, sl=.7640; vec3 d=vec3(-cd*sin(H),sl*sd+cl*cd*cos(H),-(cl*sd-sl*cd*cos(H)));
  float m=aStar.z, f=pow(10.,-.4*(m-1.)); float lim=mix(5.2,1.2,uTw); float vis=smoothstep(lim+.6,lim-.6,m)*smoothstep(.01,.12,d.y);
  float tw=.8+.35*sin(uTime*(5.+fract(m*37.)*7.)+aStar.x*91.)*exp(-d.y*1.5);
  vec3 col=mix(vec3(.72,.82,1.),vec3(1.,.78,.55),clamp(aStar.w*.7+.1,0.,1.)); vC=col*f*vis*tw*uStars*.75;
  gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+d*30000.,1.); float s=1.6+1.5*sqrt(f); gl_PointSize=clamp(s*uPx/700.,1.4,7.);  vC*=1.6; if(vis<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
    /* glsl */ `in vec3 vC; void main(){ if(uDepthOn>.5&&texture(uDepth,gl_FragCoord.xy/uRes).r<1.) discard; vec2 p=gl_PointCoord*2.-1.; oRad=vec4(vC*exp(-dot(p,p)*3.2),1.); }`, S));
  stars.frustumCulled = false;

  // the first star: Saturn, brighter than life
  const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const star = new THREE.Points(og, spriteMaterial(/* glsl */ `uniform vec3 uSat; uniform float uStarGlow; out float vS; void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+uSat*30000.,1.); vS=min(uPx*(.10+.05*min(uStarGlow,6.)),420.); gl_PointSize=vS; }`,
    /* glsl */ `uniform float uStarGlow; in float vS; void main(){ if(uDepthOn>.5&&texture(uDepth,gl_FragCoord.xy/uRes).r<1.) discard; vec2 p=(gl_PointCoord*2.-1.); float r=length(p); float k=vS*.5;
  float core=exp(-pow(r*k/1.7,2.))*2.6, halo=.0045/(r*r+.006)*smoothstep(1.,.3,r); vec2 q=abs(p); float tw=.86+.14*sin(uTime*3.1)*sin(uTime*7.7+1.);
  float sp=(exp(-q.y*k*.62)*exp(-q.x*5.5)+exp(-q.x*k*.62)*exp(-q.y*4.2)); vec2 d=abs(rot(.7854)*p); float sd=exp(-d.y*k*.8)*exp(-d.x*11.)+exp(-d.x*k*.8)*exp(-d.y*11.);
  oRad=vec4(vec3(1.,.95,.84)*(core*(.5+uStarGlow)+halo*uStarGlow*.62+(sp*.85+sd*.4)*uStarGlow*.8*smoothstep(1.,.5,r))*tw,1.); }`, S));
  star.frustumCulled = false; for (const o of [sky, stars, star]) reflected(o);
  return { sky, stars, star };
}
