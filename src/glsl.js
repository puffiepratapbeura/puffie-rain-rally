// 世界著色共用區塊：天空、霧、環境光、車燈。所有世界材質輸出 MRT：顏色 + (法線xz, 反射率, 粗糙度)
export const COMMON = /* glsl */`
precision highp float;
uniform vec3 uCam, uSkyT, uSkyH, uFogC, uLampP, uLampD;
uniform float uFogD, uTime, uLamp, uMode, uSunAz;
uniform sampler2D uNoise;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oAux;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uSkyH,uSkyT,pow(h,.55));
  float az=dot(normalize(d.xz+1e-5),vec2(sin(uSunAz),-cos(uSunAz)));
  return c*(1.+.16*az*(1.-h));
}
vec3 skyFull(vec3 d){
  vec3 c=skyBase(d);
  vec2 p=d.xz/(max(d.y,0.)+.22);
  float n=texture(uNoise,p*.075+uTime*.0006).r*.6+texture(uNoise,p*.21-uTime*.0009).g*.4;
  c*=mix(1.,.42+1.12*smoothstep(.2,.85,n),smoothstep(.02,.3,d.y));
  // 遠山：兩層被霧吃掉的稜線
  float a=atan(d.x,-d.z)/6.28318;
  float r1=.035+.085*texture(uNoise,vec2(a*2.,.31)).r+.012*texture(uNoise,vec2(a*18.,.7)).g;
  float r2=.005+.07*texture(uNoise,vec2(a*3.,.62)).g+.016*texture(uNoise,vec2(a*40.,.2)).r;
  c=mix(c,mix(uFogC,uFogC*vec3(.66,.74,.78),.42),smoothstep(r1+.004,r1-.004,d.y));
  c=mix(c,mix(uFogC,uFogC*vec3(.42,.52,.5),.5),smoothstep(r2+.003,r2-.003,d.y));
  c=mix(uFogC,c,smoothstep(-.03,.03,d.y));
  return c;
}
float fogT(vec3 wp){ float d=distance(wp,uCam); float m=texture(uNoise,wp.xz*.004+uTime*.004).r; return exp(-pow(d*uFogD*(.72+.55*m),1.18)); }
vec3 fogCol(vec3 wp){ return mix(uFogC,skyBase(normalize(wp-uCam)+vec3(0,.05,0)),.35); }
vec3 ambient(vec3 n){
  vec3 up=mix(uSkyH,uSkyT,.6);
  vec3 g=up*vec3(.16,.155,.11);
  return mix(g,up,pow(clamp(n.y*.5+.5,0.,1.),1.35));
}
vec3 lamp(vec3 wp,vec3 n){
  if(uLamp<.01) return vec3(0);
  vec3 L=wp-uLampP; float d=length(L); L/=d;
  float c=dot(L,uLampD), cone=smoothstep(.80,.985,c)*.45+smoothstep(.955,.998,c)*1.7;
  return uLamp*vec3(1.,.9,.72)*cone*(clamp(dot(n,-L),0.,1.)*.75+.25)*300./(d*d+260.)*exp(-d*uFogD*1.4);
}
vec3 lampFog(vec3 wp){
  if(uLamp<.01) return vec3(0);
  vec3 L=normalize(wp-uLampP); float c=dot(L,uLampD); return uLamp*vec3(1.,.9,.74)*(smoothstep(.86,1.,c)*.075)*min(1.,distance(wp,uCam)/30.);
}
void emit(vec3 c,vec3 n,float refl,float rough,vec3 wp,float a){
  float t=fogT(wp);
  if(uMode>.5){ // 拆解檢視：素模
    vec3 k=vec3(.20,.30,.38)*(.25+.95*pow(n.y*.5+.5,1.3)); c=k; refl*=.6; }
  oCol=vec4(mix(fogCol(wp),c,t)+lampFog(wp),a);
  oAux=vec4(n.xz*.5+.5,refl*t,rough);
}
`;

export const TEXGEN = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uKind;
vec3 h3(vec2 p){ vec3 q=vec3(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)),dot(p,vec2(419.2,371.9))); return fract(sin(q)*43758.5453); }
float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  #define H(o) h3(mod(i+o,per)).x
  return mix(mix(H(vec2(0,0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y); }
float fb(vec2 u,float per,int o){ float a=.5,s=0.,t=0.; for(int i=0;i<8;i++){ if(i>=o)break; s+=a*vn(u*per+float(i)*17.*0.,per); t+=a; a*=.5; per*=2.; } return s/t; }
vec3 wor(vec2 u,float per){ vec2 p=u*per,i=floor(p),f=fract(p); float d1=9.,d2=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec3 r=h3(mod(i+g,per)); float d=length(g+r.xy*.9-f); if(d<d1){d2=d1;d1=d;id=r.z;}else if(d<d2)d2=d; }
  return vec3(d1,d2,id); }
void main(){ vec2 u=vUv; vec4 o=vec4(0,0,0,1);
  if(uKind<.5){ o=vec4(fb(u,4.,6),fb(u+.37,5.,6),fb(u+.71,8.,5),fb(u+.13,16.,5)); }
  else if(uKind<1.5){ // 柏油骨材
    vec3 w=wor(u,110.),w2=wor(u+.3,58.); float n=fb(u,6.,6);
    float st=smoothstep(.55,.1,w.x); float big=smoothstep(.34,.12,w2.x)*step(.55,w2.z);
    vec3 c=mix(vec3(.10,.105,.11),vec3(.30,.30,.295)*(.5+.8*w.z),st*.75); c=mix(c,vec3(.40,.38,.35)*(.4+.8*w2.z),big*.6);
    c*=.7+.6*n; o=vec4(c,st*.6+big*.4); }
  else if(uKind<2.5){ // 碎石
    vec3 w=wor(u,34.),w2=wor(u+.41,80.); float n=fb(u,5.,6);
    float s=smoothstep(.02,.28,w.y-w.x),s2=smoothstep(.02,.25,w2.y-w2.x);
    vec3 a=mix(vec3(.42,.36,.29),vec3(.36,.36,.36),w.z)*(.45+.75*fract(w.z*7.3)); vec3 b=mix(vec3(.36,.29,.21),vec3(.3,.28,.26),w2.z)*(.5+.6*fract(w2.z*5.1));
    float k=step(.45,w.z); o=vec4(mix(b*s2,a*(.35+.65*s),k*s)*(.6+.7*n)+vec3(.05,.036,.022),mix(s2*.4,s,k)); }
  else if(uKind<3.5){ // 草地底 / 落葉腐土
    float n=fb(u,6.,7),m=fb(u+.5,9.,6),f=fb(vec2(u.x,u.y)+.2,64.,3); vec3 w=wor(u,46.);
    vec3 c=mix(vec3(.13,.10,.055),vec3(.13,.15,.045),smoothstep(.35,.65,n)); c=mix(c,vec3(.34,.25,.12),smoothstep(.52,.75,m)*.7);
    c=mix(c,vec3(.42,.24,.07)*(.5+w.z),smoothstep(.22,.12,w.x)*step(.72,w.z)); o=vec4(c*(.45+1.1*f),f); }
  else { // 皮革皺紋高度（rgb=法線）
    float e=1./1024.; 
    #define HT(p) (smoothstep(.0,.22,wor(p,70.).y-wor(p,70.).x)*.8+fb(p,120.,3)*.5+fb(p,14.,3)*.5)
    float a=HT(u),b=HT(u+vec2(e,0)),c=HT(u+vec2(0,e)); vec3 n=normalize(vec3((a-b)*1.6,(a-c)*1.6,1.)); o=vec4(n*.5+.5,1.); }
  gl_FragColor=o; }`;
