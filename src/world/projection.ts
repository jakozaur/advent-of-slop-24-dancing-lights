import * as THREE from 'three';
import { FRONT } from './site';

/** What the projectors on the square throw at the castle. Ten looks, mixed by weight; all in metres on the front. */
export const LOOK = { outline: 0, weave: 1, cutout: 2, skirt: 3, whirl: 4, glass: 5, sash: 6, ripple: 7, bricks: 8, snow: 9 } as const;
export const PJ = {
  uPjOn: { value: 0 }, uPj: { value: new Float32Array(10) }, uMap: { value: null as THREE.Texture | null }, uMotif: { value: null as THREE.Texture | null },
  /** x: phase in beats, y: pulse on the beat, z: growth 0..1, w: spin angle */
  uPt: { value: new THREE.Vector4() }, uCa: { value: new THREE.Color() }, uCb: { value: new THREE.Color() }, uCc: { value: new THREE.Color() },
};
export const PROJECTION = /* glsl */ `
uniform float uPjOn,uPj[10]; uniform sampler2D uMap,uMotif; uniform vec4 uPt; uniform vec3 uCa,uCb,uCc;
const vec2 FO=vec2(${FRONT.x.toFixed(4)},${FRONT.z.toFixed(4)}), FT=vec2(${FRONT.tx.toFixed(4)},${FRONT.tz.toFixed(4)});
vec3 folk(float i){ i=mod(i,6.); return i<1.?vec3(1.,.03,.06):i<2.?vec3(1.,.62,.02):i<3.?vec3(.02,.55,.14):i<4.?vec3(.04,.13,.95):i<5.?vec3(1.,.13,.42):vec3(1.,.92,.8); }
vec4 cell(vec2 uv,vec2 c){ if(any(lessThan(uv,vec2(.004)))||any(greaterThan(uv,vec2(.996)))) return vec4(0.); vec2 g=(uv+c)*.5; return textureGrad(uMotif,g,dFdx(uv)*.5,dFdy(uv)*.5); }
vec4 stamp(vec2 q,vec2 at,float size,float ang,vec2 c){ return cell(rot(ang)*(q-at)/size+.5,c); }
vec3 weave(vec2 q,float g,float fw){
  float s=.58; vec2 c=q/s, id=floor(c), f=fract(c)-.5; float over=mod(id.x+id.y,2.)*2.-1.; float hx=hash1(id.x+3.), hy=hash1(id.y+91.); float X=37.-q.x;
  float wx=sqrt(max(0.,1.-pow(f.x/.44,2.))), wy=sqrt(max(0.,1.-pow(f.y/.44,2.))); float up=smoothstep(0.,.06,g*1.5-(q.y-5.5)/27.-hx*.45), sh=smoothstep(0.,.05,g*1.9-.55-(mod(id.y,2.)<1.?X:37.-X)/37.-hy*.35);
  /* a pattern is woven in: lace, read at one sample per crossing */
  vec2 m=(id+.5)*s; float mot=max(stamp(m,vec2(19.2,14.8),13.2,0.,vec2(0.)).a,max(stamp(m,vec2(4.65,16.6),8.4,0.,vec2(0.)).a,stamp(m,vec2(32.8,16.6),8.4,0.,vec2(0.)).a)); 
  float pa=.55+.45*cos(f.y*PI)*over, pb=.55-.45*cos(f.x*PI)*over; float run=pow(.5+.5*sin(q.y*.42-uPt.x*2.1+hx*41.),10.), run2=pow(.5+.5*sin(X*.33-uPt.x*2.1+hy*37.),10.);
  vec3 ground=mix(uCa*.55,uCa*vec3(.6,.75,1.),hx), gold=uCb*1.7; vec3 warp=mix(ground,uCa*1.2,run)*wx*pa*up, weft=mix(ground*.8,gold,smoothstep(.25,.6,mot))*(1.+run2*1.6)*wy*pb*sh;
  float lod=smoothstep(.30,.12,fw/s); vec3 far=(ground*.35*(up+sh)*.5+gold*mot*.6*sh); return mix(far,warp*.55+weft*.95,lod);
}
vec3 cutout(vec2 q){
  float P=uPt.x, k=1.+.07*uPt.y; vec3 bg=mix(uCa*.10,uCa*.42,.5+.5*sin(q.x*.7+q.y*.5+P*.8))*.55; vec3 c=bg; vec4 m;
  float g=smoothstep(0.,1.,uPt.z);
  m=stamp(q,vec2(19.2,14.6),13.6*k*g+.001,uPt.w*.5,vec2(1.,0.)); c=mix(c,m.rgb*1.15,m.a);
  for(int s=-1;s<=1;s+=2){ float x=19.2+float(s)*10.6; if(s<0) x=10.9; else x=27.4; m=stamp(vec2(q.x,q.y),vec2(x,14.2),9.8*k*g+.001,0.,vec2(0.,1.)); c=mix(c,m.rgb*1.15,m.a); }
  m=stamp(q,vec2(4.65,15.4),8.2*k*g+.001,-uPt.w*.7,vec2(1.,0.)); c=mix(c,m.rgb*1.15,m.a); m=stamp(q,vec2(4.65,26.6),5.*k*g+.001,uPt.w,vec2(1.,0.)); c=mix(c,m.rgb*1.15,m.a); m=stamp(q,vec2(32.9,17.6),7.*k*g+.001,-uPt.w,vec2(1.,0.)); c=mix(c,m.rgb*1.15,m.a);
  /* borders: a row of petals under the cornice and over the arcade */
  float y=q.y; for(int i=0;i<2;i++){ float yy=i==0?21.1:11.2; float x=q.x/1.05+float(i)*.5; float id=floor(x); vec2 f=vec2(fract(x)-.5,(y-yy)/.95); float d=length(vec2(f.x*2.2,f.y*1.4+abs(f.x))); c=mix(c,folk(id+floor(P))*1.1,smoothstep(.62,.5,d)*step(abs(f.y),.8)*g); }
  return c;
}
vec3 skirt(vec2 q){
  /* striped wool: folds sway like a skirt, a hem of flowers runs along the bottom */
  float X=37.-q.x, P=uPt.x; float sw=sin(P*PI*.5+q.y*.12)*(23.5-q.y)*.055; float x=(X+sw*3.)*(1.+.02*(23.-q.y)); float st=x/.62; float id=floor(st), f=fract(st); float k=mod(id,7.); vec3 c=k<1.?folk(0.):k<2.?folk(5.):k<3.?folk(0.):k<4.?folk(2.):k<5.?folk(1.):k<6.?folk(0.):folk(3.);
  c*=.72+.28*smoothstep(.0,.12,f)*smoothstep(1.,.88,f); float fold=.62+.38*sin(x*1.35+sin(P*PI*.5)*1.6); c*=mix(.35,1.15,fold)*(.72+.45*uPt.y);
  for(int i=0;i<3;i++){ float yy=i==0?10.2:i==1?17.95:21.; float u=x/1.7+float(i)*.37; float n=floor(u); vec2 p=vec2(fract(u)-.5,(q.y-yy)/1.7); float r=length(p), a=atan(p.y,p.x)+P*.6*(mod(n,2.)*2.-1.); float pet=.20+.10*cos(a*5.); c=mix(c,vec3(0.),smoothstep(.40,.36,r)*.75); c=mix(c,folk(n*2.+float(i)),smoothstep(pet+.03,pet,r)); c=mix(c,vec3(1.,.8,.1),smoothstep(.09,.07,r)); }
  return c;
}
vec3 whirl(vec2 q){
  vec2 c=vec2(18.5,15.5); vec2 d=vec2(37.-q.x,q.y)-vec2(37.-c.x,c.y); float r=length(d), a=atan(d.y,d.x); float S=uPt.w; float b=fract(a/6.2832*8.+S+r*.035*(1.+.6*sin(uPt.x*.26))); float id=floor(mod(a/6.2832*8.+S+r*.035,8.));
  vec3 col=mix(uCa,uCb,smoothstep(.48,.52,b)); col=mix(col,uCc,smoothstep(.06,.0,abs(b-.5))+smoothstep(.05,.0,min(b,1.-b))); float ring=smoothstep(.72,1.,sin(r*1.5-uPt.x*PI*.6667)); col=mix(col*.55,uCc*1.35,ring*.75);
  float dots=smoothstep(.32,.26,length(vec2(fract(a/6.2832*24.+S*1.5)-.5,fract(r/2.1-uPt.x/3.)-.5)*vec2(r*.26,1.))); col=mix(col,vec3(1.,.95,.8),dots*.8*step(3.,r)); return col*(.62+.6*uPt.y)*(.75+.25*sin(id));
}
vec3 glass(vec2 q,vec4 m,float fw){
  /* stained glass in lead, lit from behind by a slow sun */
  vec2 p=q/vec2(1.35,1.75), i=floor(p), f=p-i; float d1=9.,d2=9.; vec2 best=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), o=vec2(hash2(i+g),hash2(i+g+31.))*.8+.1; float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; best=i+g; } else if(d<d2) d2=d; }
  float h=hash2(best+5.); vec3 c=h<.26?vec3(.95,.03,.07):h<.48?vec3(.03,.10,.92):h<.70?vec3(1.,.50,.05):h<.82?vec3(.02,.42,.20):h<.92?vec3(.42,.04,.62):vec3(1.,.86,.62);
  vec2 sun=vec2(18.5+13.*sin(uPt.x*.10),19.+4.*cos(uPt.x*.13)); float l=.42+1.15*exp(-length(q-sun)*.115)+.35*uPt.y; l*=.72+.5*hash2(best+floor(uPt.x/3.)*vec2(3.,7.)); float lead=smoothstep(.055+fw*.5,.02,(d2-d1)*.62); lead=max(lead,smoothstep(.13+fw,.07,m.r*3.)); return mix(c*l,vec3(1.,.74,.32)*.10,lead);
}
vec3 sash(vec2 q){
  /* a kontusz sash unrolls along the walls: carnations between striped bands */
  float x=(37.-q.x)+uPt.x*.55; float y=q.y-5.5; float row=floor(y/6.2); vec2 u=vec2(fract(x/5.6+row*.5),fract(y/6.2)); vec2 uv=vec2(u.x,u.y*1.16-.05); vec4 m=cell(clamp(uv,.005,.995),vec2(1.,1.)); float g=smoothstep(.3,.6,m.a)*step(uv.y,.99)*step(.01,uv.y);
  float sh=.72+.5*pow(.5+.5*sin(q.x*.55-uPt.x*1.05+q.y*.23),3.); vec3 gold=uCb*(sh+uPt.y*.35), red=uCa*(.30+.12*sin(q.x*3.1)*sin(q.y*3.1)); vec3 c=mix(red,gold,g*step(m.g,.5)); c=mix(c,uCa*1.3,g*step(.5,m.g)); float b=smoothstep(.055,.045,min(u.y,1.-u.y)); float w=smoothstep(.4,.6,.5+.5*sin(x*5.)); return mix(c,mix(gold,uCc*.9,w),b);
}
vec3 bricks(vec2 q){
  /* blocks slide in and out of the wall on the beat */
  vec2 s=vec2(2.1,1.05), g=q/s; g.x+=.5*mod(floor(g.y),2.); vec2 id=floor(g), f=(fract(g)-.5)*s; float h=hash2(id+floor(uPt.x*.5)*vec2(17.,5.)), d=max(0.,sin((uPt.x+h*2.)*PI))*step(.42,h); vec2 e=s*.5-abs(f); float ed=min(e.x,e.y);
  float lit=step(f.x,-s.x*.5+.22*d)*1.+step(s.y*.5-.22*d,f.y)*.8, sh=step(s.x*.5-.3*d,f.x)+step(f.y,-s.y*.5+.3*d); vec3 c=mix(uCa*.35,mix(uCb,uCc,hash2(id+9.)),d); return c*(.55+.55*lit)*(1.-.75*min(sh,1.))*smoothstep(.0,.05,ed);
}
vec3 show(vec2 q,float fw){
  if(q.x<-1.5||q.x>38.) return vec3(0.); vec4 m=texture(uMap,vec2(q.x/37.,(q.y-5.5)/27.)); vec3 c=vec3(0.); float X=37.-q.x;
  if(uPj[0]>.002){ float d=m.r*3.; float l=smoothstep(.085+fw,.03,d)+.22*exp(-d*4.5); float run=pow(.5+.5*sin((X*.55+q.y)*.42-uPt.x*1.05),8.); c+=uPj[0]*uCb*l*(.40+run*2.6+uPt.y*.5)*smoothstep(0.,.05,uPt.z*1.15-(q.y-5.5)/27.); }
  if(uPj[1]>.002) c+=uPj[1]*weave(q,uPt.z,fw);
  if(uPj[2]>.002) c+=uPj[2]*cutout(q);
  if(uPj[3]>.002) c+=uPj[3]*skirt(q);
  if(uPj[4]>.002) c+=uPj[4]*whirl(q);
  if(uPj[5]>.002) c+=uPj[5]*glass(q,m,fw);
  if(uPj[6]>.002) c+=uPj[6]*sash(q);
  if(uPj[7]>.002){ float d=m.b*5.; /* a ring a bar */ float w=fract(uPt.x/6.); float r1=exp(-pow((d-w*4.6)*4.5,2.))*(1.-w), v=fract(uPt.x/6.+.5), r2=exp(-pow((d-v*4.6)*4.5,2.))*(1.-v); c+=uPj[7]*(uCb*r1+uCc*r2)*2.4*step(.001,d); }
  if(uPj[8]>.002) c+=uPj[8]*bricks(q);
  if(uPj[9]>.002){ vec3 a=vec3(0.); for(int i=0;i<3;i++){ float k=float(i), s=1.4+k*1.1; vec2 p=vec2(q.x+sin(uPt.x*.12+k*2.+q.y*.12)*.7,q.y+uPt.x*(.24+.1*k))/s; vec2 id=floor(p); vec2 f=fract(p)-.5-(vec2(hash2(id+k*7.),hash2(id+k*7.+3.))-.5)*.5; vec4 z=cell(rot(uPt.x*.1+hash2(id)*6.)*f*2.3+.5,vec2(0.)); a+=vec3(.75,.85,1.)*z.a*step(.45,hash2(id+k*11.))*(1.-.22*k); } c+=uPj[9]*(a*.85+uCa*.12); }
  return c*uPjOn;
}
`;
