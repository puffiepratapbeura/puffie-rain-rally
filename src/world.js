// 世界：地形、樹林、草、圍籬、里程牌。以 60 m 分塊，依車輛位置啟用。
import * as THREE from 'three';
import { rng, lerp, clamp, smooth, noise2 } from './math.js';
import { COMMON } from './glsl.js';
import { DS, HALF } from './track.js';
import { boughTex, leafTex, grassTex, fernTex, wireTex } from './textures.js';

const mat = (U, vs, fs, extra = {}, own = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...own }, vertexShader: vs, fragmentShader: COMMON + fs, ...extra });

// ---------- 幾何工具 ----------
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, c) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(...c); return this.p.length / 3 - 1; }
  build() {
    const g = new THREE.BufferGeometry(); const f = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('aX', f(this.c, 2)); g.setIndex(this.i); return g;
  }
  // 摺成 V 形的葉片：base 起點、dir 方向、side 橫向、up 法線
  card(b, dir, side, up, L, W, ao0, ao1, fold, nrm) {
    const at = (t, s) => { const dr = -.22 * L * t * t; return [0, 1, 2].map(k => b[k] + dir[k] * L * t + side[k] * W * s + up[k] * fold * W * Math.abs(s) + (k === 1 ? dr : 0)); };
    const id = []; for (const t of [0, .5, 1]) for (const s of [-.5, 0, .5]) { const p = at(t, s); id.push(this.v(p, nrm(p), [s + .5, t], [lerp(ao0, ao1, t), t])); }
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const a = id[r * 3 + c], d = id[r * 3 + c + 1], e = id[r * 3 + 3 + c], f = id[r * 3 + 4 + c]; this.i.push(a, d, f, a, f, e); }
  }
  trunk(H, r, bend = 0) {
    const N = 7, M = 6; let base = this.p.length / 3;
    for (let j = 0; j <= M; j++) for (let k = 0; k <= N; k++) { const a = k / N * 6.2832, t = j / M, rr = r * (1 - t * .88) * (j === 0 ? 1.45 : 1); this.v([Math.cos(a) * rr + bend * t * t, H * t - (j ? 0 : .5), Math.sin(a) * rr], [Math.cos(a), 0, Math.sin(a)], [-1 - k / N, H * t], [.75, 0]); }
    for (let j = 0; j < M; j++) for (let k = 0; k < N; k++) { const a = base + j * (N + 1) + k, b = a + N + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

function conifer(seed, { base = .08, rad = .24, levels = 21, per = 6, sag = .1, H = 1 }) {
  const R = rng(seed), G = new Geo(); const S = 14; G.trunk(S * .97, .17);
  for (let l = 0; l < levels; l++) {
    const t = l / (levels - 1), y = S * lerp(base, .985, Math.pow(t, .92)), r = S * rad * Math.pow(1 - t, .78) * lerp(.78, 1.12, R()) + .32, n = Math.max(3, Math.round(per * (1 - t * .45)));
    for (let k = 0; k < n; k++) {
      const a = (k + R() * .7 + l * .5) / n * 6.2832, el = lerp(-sag - .12, .55, Math.pow(t, 1.5)) + lerp(-.12, .12, R()), ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(el), se = Math.sin(el);
      const dir = [ca * ce, se, sa * ce], tw = lerp(-.4, .4, R()), sd0 = [-sa, 0, ca], up0 = [-ca * se, ce, -sa * se], c = Math.cos(tw), s = Math.sin(tw);
      const side = sd0.map((q, i) => q * c + up0[i] * s), up = up0.map((q, i) => q * c - sd0[i] * s), L = r * lerp(.8, 1.15, R());
      G.card([ca * .05, y + lerp(-.2, .2, R()), sa * .05], dir, side, up, L, L * lerp(.72, .95, R()), .22 + .3 * t, lerp(.72, 1, t), -.18, p => norm([p[0] * .8, .55 + .35 * t, p[2] * .8]));
    }
  }
  return { geo: G.build(), H: S, W: S * rad * 2.5 };
}
function broad(seed, { S, trunk, n, r, squash = 1 }) {
  const R = rng(seed), G = new Geo(); if (trunk) G.trunk(S * .75, S * .013 + .015, S * .04); const cy = trunk ? S * .62 : S * .34;
  for (let i = 0; i < n; i++) {
    const u = R() * 2 - 1, a = R() * 6.2832, q = Math.sqrt(1 - u * u), rr = r * Math.cbrt(lerp(.12, 1, R())), d = [Math.cos(a) * q, u * squash, Math.sin(a) * q];
    const b = [d[0] * rr * .62, cy + d[1] * rr * .62, d[2] * rr * .62], dir = norm([d[0] + lerp(-.4, .4, R()), d[1] + .35, d[2] + lerp(-.4, .4, R())]);
    let side = norm([dir[2], lerp(-.4, .4, R()), -dir[0]]); const up = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]], L = r * lerp(.55, .85, R()), ao = lerp(.35, 1, clamp((b[1] / S) * .8 + rr / r * .3));
    G.card(b, dir, side, up, L, L, ao * .6, ao, .15, p => norm([p[0], (p[1] - cy) * .8 + r * .45, p[2]]));
  }
  return { geo: G.build(), H: S, W: r * 2.7 };
}
function clump(tw, H, planes, tilt) {
  const G = new Geo();
  for (let k = 0; k < planes; k++) { const a = k / planes * 3.1416 + .3, c = Math.cos(a), s = Math.sin(a); const lean = tilt * (k % 2 ? 1 : -1);
    const id = []; for (const [x, y] of [[-.5, 0], [.5, 0], [-.5, 1], [.5, 1]]) id.push(G.v([c * x * tw - s * lean * y, y * H, s * x * tw + c * lean * y], [-s * .15, 1, c * .15], [x + .5, y], [lerp(.35, 1, y), y])); G.i.push(id[0], id[1], id[3], id[0], id[3], id[2]); }
  return { geo: G.build(), H, W: tw };
}
function fern() { const G = new Geo(), R = rng(5); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + R() * .5, e = lerp(.5, .95, R()), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; G.card([0, 0, 0], d, [-Math.sin(a), 0, Math.cos(a)], [0, 1, 0], lerp(.7, 1.1, R()), .5, .4, 1, -.1, () => [0, 1, 0]); } return { geo: G.build(), H: 1, W: 2 }; }

// ---------- 著色器 ----------
const VEG_VS = /* glsl */`
in vec4 iA,iB; in vec2 aX; uniform float uTime,uSway; uniform vec3 uCam; out vec3 vW,vN; out vec2 vU,vX; out float vT; flat out float vS;
void main(){ float c=cos(iA.w),s=sin(iA.w); mat3 r=mat3(c,0,-s,0,1,0,s,0,c);
  vec3 p=r*(position*vec3(iB.y,iB.x,iB.y)); vec3 w=iA.xyz+p; float h=p.y;
  w.xz+=uSway*(vec2(sin(uTime*1.7+iA.x*.3+h*.4),cos(uTime*1.3+iA.z*.3+h*.5))*h*.02+vec2(sin(uTime*6.+w.x*3.+w.y*2.),cos(uTime*5.+w.z*3.))*.02*aX.y);
  vW=w; vN=r*normal; vU=uv; vX=aX; vT=iB.z; vS=iB.w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const VEG_FS = /* glsl */`
in vec3 vW,vN; in vec2 vU,vX; in float vT; flat in float vS; uniform sampler2D tMap; uniform vec3 uTintA,uTintB; uniform float uCut,uBake,uTrans,uCov;
void main(){ vec3 alb; float a=1.; vec3 n=normalize(vN);
  if(vU.x<-.5){ float b=texture(uNoise,vec2(vU.x*1.5,vU.y*.12)).a*texture(uNoise,vec2(vU.x*3.,vU.y*.5)).b*2.6; alb=mix(vec3(.045,.036,.028),vec3(.17,.15,.13),b); alb=mix(alb,vec3(.07,.09,.035),.5*smoothstep(.5,.7,texture(uNoise,vW.xy*.2).r)); }
  else { vec4 t=texture(tMap,vU); vec2 dx=dFdx(vU)*512.,dy=dFdy(vU)*512.; float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
    a=t.a*(1.+lod*uCov); alb=pow(t.rgb/max(t.a,.02),vec3(2.2)); a=clamp((a-uCut)/max(fwidth(a),.08)+.5,0.,1.); if(a<.04)discard;
    alb*=mix(uTintA,uTintB,vT)*(.8+.4*fract(vS*7.7)); }
  float ao=vX.x; 
  if(uBake>.5){ oCol=vec4(alb*ao*mix(vec3(.45,.5,.42),vec3(1.),n.y*.5+.5)*a,a); oAux=vec4(n.xz*.5+.5,0.,1.); return; }
  vec3 V=normalize(uCam-vW); vec3 L=ambient(n)*ao*ao*(vU.x<-.5?1.:.62+.62*vX.y); float tr=uTrans*pow(clamp(-dot(V,vec3(0,.3,0))+.5,0.,1.),2.);
  vec3 c=alb*(L*1.15+tr*uSkyH*ao)+alb*lamp(vW,-normalize(vW-uLampP))*ao*1.6;
  c+=uSkyT*.018*pow(1.-abs(dot(n,V)),4.)*ao; // 濕葉邊緣高光
  emit(c,n,0.,1.,vW,a); }`;
const IMP_VS = /* glsl */`
in vec4 iA,iB; uniform vec3 uCam; uniform vec2 uSize; out vec3 vW; out vec2 vU; out float vT; flat out float vS;
void main(){ vec2 d=normalize(uCam.xz-iA.xz); vec3 r=vec3(d.y,0,-d.x); vec3 w=iA.xyz+r*(position.x*uSize.x*iB.y*(iB.w>.5?1.:-1.))+vec3(0,(position.y+.5)*uSize.y*iB.x,0); vW=w; vU=uv; vT=iB.z; vS=iB.w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const IMP_FS = /* glsl */`
in vec3 vW; in vec2 vU; in float vT; flat in float vS; uniform sampler2D tMap; uniform vec3 uTintA,uTintB;
void main(){ vec4 t=texture(tMap,vU); vec2 dx=dFdx(vU)*512.,dy=dFdy(vU)*1024.; float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); float a=clamp((t.a*(1.+lod*.25)-.4)/max(fwidth(t.a),.08)+.5,0.,1.); if(a<.04)discard;
  vec3 c=t.rgb/max(t.a,.02)*mix(uTintA,uTintB,vT)*(.8+.4*fract(vS*7.7)); vec3 n=normalize(vec3(0,1,0)); c*=mix(uSkyH,uSkyT,.6)*1.05+lamp(vW,-normalize(vW-uLampP))*1.6; emit(c,n,0.,1.,vW,a); }`;

const TER_VS = /* glsl */`in vec3 aR; out vec3 vW,vN,vR; void main(){ vW=position; vN=normal; vR=aR; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const TER_FS = /* glsl */`
in vec3 vW,vN,vR; uniform sampler2D tA,tG,tE; uniform float uRain; uniform vec2 uLine;
void main(){ vec3 n=normalize(vN); float d=vR.x,ad=abs(d),s=vR.y,F=vR.z; vec2 p=vW.xz;
  vec4 nz=texture(uNoise,p*.018),n2=texture(uNoise,p*.11),n3=texture(uNoise,p*.55);
  float edge=${HALF.toFixed(1)}+(n2.r-.5)*.75+(n3.g-.5)*.4;
  vec4 A=texture(tA,p*.42),A2=texture(tA,p*.071+.3),G=texture(tG,p*.45),E=texture(tE,p*.23),E2=texture(tE,p*.047+.5);
  float cam=distance(vW,uCam);
  // 柏油：補丁、裂縫、胎痕
  vec3 asp=mix(A.rgb,A2.rgb,.35)*.62; float patch_=smoothstep(.56,.6,nz.g+.1*n3.r); asp*=mix(1.,.72,patch_);
  float crack=smoothstep(.018,.0,abs(n2.b-.5))*smoothstep(.45,.62,nz.r); asp*=1.-.6*crack;
  float rut=exp(-pow((ad-.82)/.42,2.)); asp*=1.-.18*rut;
  float shed=smoothstep(.25,1.,ad/edge)*smoothstep(.45,.75,n2.g+.25*n3.a); asp=mix(asp,vec3(.13,.10,.065)*(.6+.8*G.a),shed*.55); // 沖刷泥沙
  float leaves=smoothstep(.70,.76,texture(uNoise,p*2.3).b)*smoothstep(.5,.75,nz.b+F*.2)*smoothstep(.2,1.,ad/edge+.3); asp=mix(asp,vec3(.30,.16,.05),leaves*.7);
  vec3 grav=G.rgb*vec3(.62,.58,.52);
  vec3 gr=mix(E.rgb,E2.rgb,.4); gr=mix(gr,gr*vec3(.55,.45,.36),F*smoothstep(5.,12.,ad));
  float mr=smoothstep(edge+.10,edge-.12,ad), mg=smoothstep(4.6+(n2.a-.5)*1.6,3.7+(n3.r-.5)*.8,ad);
  vec3 alb=mix(gr,grav,mg); alb=mix(alb,asp,mr);
  if(abs(s-uLine.x)<.18||abs(s-uLine.y)<.18) alb=mix(alb,vec3(.7),mr*smoothstep(.35,.6,n3.r+.2));
  // 積水：車轍、低窪與路緣
  float low=smoothstep(.50,.68,nz.a*.45+n2.a*.35+n2.r*.2+.17*rut+.05*uRain+.10*smoothstep(2.1,2.9,ad)-.04);
  float puddle=mr*low, pg=mg*(1.-mr)*smoothstep(.56,.70,n2.g*.6+nz.r*.4+.04*uRain);
  float w=max(puddle,pg*.9);
  alb*=mix(1.,.55,w)*mix(.8,.62,mr);
  // 法線擾動：骨材 + 雨滴漣漪
  vec2 g=vec2(texture(tA,p*.42+vec2(.0016,0)).a-A.a,texture(tA,p*.42+vec2(0,.0016)).a-A.a);
  float fade=1./(1.+cam*.09); vec2 b=g*.55*(1.-w)*fade*mr+(n3.rg-.5)*.05*(1.-w)*mr;
  vec2 rp=p*3.1; vec2 ri=floor(rp),rf=fract(rp)-.5; vec4 rn=texture(uNoise,(ri+.5)*.137); float ph=fract(uTime*1.6+rn.r*9.+rn.g*5.); float rd=length(rf-(rn.ba-.5)*.5);
  float ring=sin((rd-ph*.45)*46.)*smoothstep(.09,.0,abs(rd-ph*.45))*(1.-ph); b+=normalize(rf+1e-4)*ring*.20*fade*w*min(uRain,1.4); b+=(texture(uNoise,p*.9+uTime*.12).rg-.5)*.035*w;
  vec3 N=normalize(n+vec3(b.x,0,b.y));
  vec3 V=normalize(uCam-vW); float fr=.022+.978*pow(1.-clamp(dot(mix(n,N,.5),V),0.,1.),5.);
  float film=mr*(.52+.22*n2.g+.12*rut)*(1.-shed*.5)*(1.-leaves*.7); float refl=fr*mix(film,1.,w)+ (1.-mr)*mg*.10*fr; float rough=mix(.62,.05,w);
  float ao=mix(1.,.30,F*smoothstep(6.,17.,ad))*mix(1.,.72,F*smoothstep(3.,7.,ad)); 
  vec3 c=alb*(ambient(N)*ao+lamp(vW,N)*1.2);
  emit(c,N,refl,rough,vW,1.); }`;
const SOLID_VS = /* glsl */`in vec4 iA,iB; in vec3 iC; out vec3 vW,vN,vL,vC; void main(){ float c=cos(iA.w),s=sin(iA.w); mat3 r=mat3(c,0,-s,0,1,0,s,0,c); vec3 p=position*iB.xyz; p.x+=p.y*iB.w; vL=p; vC=iC; vW=iA.xyz+r*p; vN=r*normal; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const SOLID_FS = /* glsl */`in vec3 vW,vN,vL,vC; void main(){ vec3 n=normalize(vN); float b=texture(uNoise,vec2(vL.x+vL.z,vL.y*.15)*1.7).a; vec3 a=vC*(.45+b); a=mix(a,vec3(.10,.13,.05),.5*smoothstep(.5,.7,texture(uNoise,vW.xz*.6+vW.y).r)*clamp(n.y+.6,0.,1.)); vec3 c=a*(ambient(n)*.9+lamp(vW,n)); emit(c,n,.02,.6,vW,1.); }`;
const SIGN_FS = /* glsl */`in vec3 vW,vN; in vec2 vU; uniform sampler2D tMap; void main(){ vec4 t=texture(tMap,vU); float a=t.a; if(a<.3)discard; vec3 n=normalize(gl_FrontFacing?vN:-vN); vec3 c=pow(t.rgb/max(a,.01),vec3(2.2)); if(!gl_FrontFacing)c=vec3(.12); emit(c*(ambient(n)*1.1+lamp(vW,n)*2.),n,.0,1.,vW,a); }`;
const SIGN_VS = /* glsl */`out vec3 vW,vN; out vec2 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; vU=uv; gl_Position=projectionMatrix*viewMatrix*w; }`;

export function createWorldKit(renderer, tiles) {
  const U = {
    uCam: { value: new THREE.Vector3() }, uSkyT: { value: new THREE.Color() }, uSkyH: { value: new THREE.Color() }, uFogC: { value: new THREE.Color() }, uFogD: { value: .005 }, uTime: { value: 0 }, uLamp: { value: 0 },
    uLampP: { value: new THREE.Vector3() }, uLampD: { value: new THREE.Vector3(0, 0, -1) }, uMode: { value: 0 }, uSunAz: { value: .5 }, uNoise: { value: tiles.noise },
  };
  const DSIDE = { side: THREE.DoubleSide, alphaToCoverage: true };
  const veg = (tex, A, B, o = {}) => mat(U, VEG_VS, VEG_FS, DSIDE, { tMap: { value: tex }, uTintA: { value: new THREE.Color(...A) }, uTintB: { value: new THREE.Color(...B) }, uCov: { value: o.cov ?? .2 }, uCut: { value: .38 }, uBake: { value: 0 }, uSway: { value: o.sway ?? 1 }, uTrans: { value: o.trans ?? .1 } });
  const bough = boughTex(3), bough2 = boughTex(11), leaves = leafTex(4), leaves2 = leafTex(9), dead = boughTex(21, true);
  const K = {
    spruce: { ...conifer(1, { rad: .21, levels: 23, per: 7 }), mat: veg(bough, [.84, .94, .86], [1.32, 1.24, .92], { cov: .12 }) },
    spruceB: { ...conifer(2, { rad: .17, levels: 21, per: 6, sag: .22, base: .2 }), mat: veg(bough2, [.74, .84, .8], [1.1, 1.08, .84], { cov: .12 }) },
    pine: { ...conifer(3, { rad: .17, levels: 13, per: 6, base: .5, sag: 0 }), mat: veg(bough2, [.85, 1.05, .88], [1.35, 1.32, .9], { cov: .12 }) },
    snag: { ...conifer(7, { rad: .15, levels: 14, per: 5, base: .12, sag: .05 }), mat: veg(dead, [.7, .66, .6], [1, .95, .85]) },
    birch: { ...broad(4, { S: 8, trunk: true, n: 110, r: 2.3, squash: 1.35 }), mat: veg(leaves, [.72, .85, .5], [1.7, 1.08, .36], { trans: .35 }) },
    bush: { ...broad(5, { S: 2.2, trunk: false, n: 46, r: 1.15 }), mat: veg(leaves2, [.6, .78, .45], [1.3, .86, .36], { trans: .25 }) },
    fern: { ...fern(), mat: veg(fernTex(2), [.34, .52, .30], [.62, .56, .46], { trans: .25 }) },
    grass: { ...clump(1.25, .72, 3, .12), mat: veg(grassTex(6), [.40, .55, .34], [.98, .92, .82], { trans: .3 }) },
  };
  // 遠景用的樹木貼片
  const oc = new THREE.OrthographicCamera(-1, 1, 1, 0, -50, 50);
  for (const k of ['spruce', 'spruceB', 'pine', 'snag', 'birch', 'bush']) {
    const v = K[k], rt = new THREE.WebGLRenderTarget(512, 1024, { count: 2, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    const g = v.geo.clone(); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, .4]), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0, 0]), 4));
    const ig = new THREE.InstancedBufferGeometry().copy(g); ig.instanceCount = 1;
    const sc = new THREE.Scene(), me = new THREE.Mesh(ig, v.mat); me.frustumCulled = false; sc.add(me);
    oc.left = -v.W / 2; oc.right = v.W / 2; oc.top = v.H * 1.06; oc.bottom = 0; oc.position.set(0, 0, 0); oc.updateProjectionMatrix();
    const mu = v.mat.uniforms, ta = mu.uTintA.value.clone(), sw = mu.uSway.value; mu.uTintA.value.set(1, 1, 1); mu.uBake.value = 1; mu.uSway.value = 0; v.mat.alphaToCoverage = false; const pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha(); renderer.setClearColor(0, 0);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, oc); renderer.setRenderTarget(null); renderer.setClearColor(pc, pa);
    mu.uTintA.value.copy(ta); mu.uBake.value = 0; mu.uSway.value = sw; v.mat.alphaToCoverage = true; v.mat.needsUpdate = true;
    v.imp = mat(U, IMP_VS, IMP_FS, DSIDE, { tMap: { value: rt.texture }, uTintA: mu.uTintA, uTintB: mu.uTintB, uSize: { value: new THREE.Vector2(v.W, v.H * 1.06) } });
  }
  const terrain = mat(U, TER_VS, TER_FS, {}, { tA: { value: tiles.asphalt }, tG: { value: tiles.gravel }, tE: { value: tiles.ground }, uRain: { value: 1 }, uLine: { value: new THREE.Vector2(-99, -99) } });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat(U, `out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`, `in vec3 vD; void main(){ vec3 d=normalize(vD); oCol=vec4(skyFull(d)+lampFog(uCam+d*200.)*.6,1.); if(uMode>.5)oCol.rgb=vec3(.022,.04,.055); oAux=vec4(.5,.5,0.,1.); }`, { side: THREE.BackSide, depthWrite: false }));
  sky.frustumCulled = false; sky.renderOrder = 10;
  return { U, K, terrain, sky, solid: mat(U, SOLID_VS, SOLID_FS), wire: tex => mat(U, SIGN_VS, SIGN_FS, DSIDE, { tMap: { value: tex } }), wireTex: wireTex() };
}

function signTex(draw, w = 256, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = 8; return t; }

export function buildWorld(kit, track) {
  const scene = new THREE.Scene(), { st } = track, R = rng(st.seed + 77), chunks = [], CL = 60, disposables = [];
  scene.matrixWorldAutoUpdate = true; scene.add(kit.sky);
  kit.terrain.uniforms.uRain.value = st.rain; kit.terrain.uniforms.uLine.value.set(track.start + 3, track.finish);
  // ---- 地形 ----
  const off = [0, .8, 1.7, 2.6, 3.3, 3.9, 4.6, 5.5, 7, 9, 12, 16, 22, 30, 42, 60, 88, 130], cols = [...off.slice(1).reverse().map(x => -x), ...off], nc = cols.length;
  const step = 3, rows = Math.floor(track.length / step) + 1, P = new Float32Array(rows * nc * 3), N = new Float32Array(rows * nc * 3), Q = new Float32Array(rows * nc * 3);
  const lim = new Float32Array(rows).map((_, r) => { let m = 0; for (let a = -24; a <= 24; a += 6) m = Math.max(m, Math.abs(track.at(r * step + a).k)); return .92 / Math.max(m, .001); });
  for (let r = 0; r < rows; r++) {
    const s = r * step, c = track.at(s), rx = Math.cos(c.psi), rz = -Math.sin(c.psi);
    for (let j = 0; j < nc; j++) {
      let d = cols[j]; if (d * c.k < 0) d = Math.sign(d) * Math.min(Math.abs(d), lim[r]);
      const x = c.x + rx * d, z = c.z + rz * d, q = Math.abs(d) < 3.5 ? { i: Math.round(s / DS), s, d, y: c.y, k: c.k, psi: c.psi } : track.near(x, z, Math.round(s / DS), 45), o = (r * nc + j) * 3;
      P[o] = x; P[o + 1] = track.height(x, z, q); P[o + 2] = z; Q[o] = q.d; Q[o + 1] = s; Q[o + 2] = track.forest(q.s, Math.sign(d) || 1);
    }
  }
  for (let r = 0; r < rows; r++) for (let j = 0; j < nc; j++) {
    const a = (r * nc + Math.max(0, j - 1)) * 3, b = (r * nc + Math.min(nc - 1, j + 1)) * 3, c = (Math.max(0, r - 1) * nc + j) * 3, d = (Math.min(rows - 1, r + 1) * nc + j) * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (y < 0) { x = -x; y = -y; z = -z; } const l = Math.hypot(x, y, z), o = (r * nc + j) * 3; if (l < 1e-6) { N[o + 1] = 1; } else { N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; }
  }
  const pa = new THREE.BufferAttribute(P, 3), na = new THREE.BufferAttribute(N, 3), qa = new THREE.BufferAttribute(Q, 3);
  const total = Math.ceil(track.length / CL);
  const inst = (geo, A, B) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4; disposables.push(g); return g; };
  const plane = new THREE.PlaneGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), rock = new THREE.IcosahedronGeometry(1, 3), log = new THREE.CylinderGeometry(1, 1, 1, 10).rotateZ(Math.PI / 2);
  { const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + .32 * noise2(x * 1.6 + 4, z * 1.6 + y * 1.3) + .12 * noise2(x * 5, z * 5 + y * 4); p.setXYZ(i, x * f, y * f, z * f); } rock.computeVertexNormals(); }
  const wireMat = kit.wire(kit.wireTex);
  const pos = (s, d) => { const c = track.at(s), x = c.x + Math.cos(c.psi) * d, z = c.z - Math.sin(c.psi) * d; return { x, z, psi: c.psi, q: track.near(x, z, Math.round(s / DS), 70) }; };

  for (let c = 0; c < total; c++) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; const s0 = c * CL, ce = track.at(s0 + CL / 2), sphere = new THREE.Sphere(new THREE.Vector3(ce.x, ce.y + 6, ce.z), 78);
    const add = (geo, m, r = 78) => { const me = new THREE.Mesh(geo, m); me.matrixAutoUpdate = false; geo.boundingSphere = r === 78 ? sphere : new THREE.Sphere(sphere.center, r); g.add(me); return me; };
    // 地形索引
    const I = [], r0 = Math.floor(s0 / step), r1 = Math.min(rows - 1, Math.floor((s0 + CL) / step)); for (let r = r0; r < r1; r++) for (let j = 0; j < nc - 1; j++) { const a = r * nc + j, b = a + nc; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', pa); tg.setAttribute('normal', na); tg.setAttribute('aR', qa); tg.setIndex(I); disposables.push(tg); const tm = add(tg, kit.terrain, 150); tm.renderOrder = -5;
    // 植被
    const L = {}, trunks = []; const put = (k, p, y, rot, sy, sx, tint) => { const o = L[k] ??= [[], []]; o[0].push(p.x, y, p.z, rot); o[1].push(sy, sx, clamp(tint), R()); };
    for (const side of [-1, 1]) {
      for (let i = 0; i < 260; i++) { // 喬木
        const s = s0 + R() * CL, F = track.forest(s, side), d = 6.3 + Math.pow(R(), 1.35) * 52; if (R() > F * F * 1.05 + .012) continue;
        const p = pos(s, side * d), ad = Math.abs(p.q.d); if (ad < 5.9 + R()) continue;
        const y = track.height(p.x, p.z, p.q) - .15, zone = noise2(s / 70, side * 9 + st.seed), r = R(); const big = lerp(.75, 1.35, R()) * lerp(.85, 1.1, smooth(6, 20, ad));
        const kind = r < .07 ? 'snag' : r < .16 + .14 * smooth(14, 6, ad) ? 'birch' : zone > .15 ? 'pine' : r < .62 ? 'spruce' : 'spruceB';
        const k = kind === 'birch' ? big * .85 : big; put(kind, p, y, R() * 6.28, k, k * lerp(.85, 1.2, R()), kind === 'birch' ? R() * st.autumn * 1.6 : R() * .6);
        if (ad < 22) trunks.push(p.x, p.z, kind === 'birch' ? .1 : .2 * k);
      }
      for (let i = 0; i < 95; i++) { // 灌木與小樹
        const s = s0 + R() * CL, d = 5.2 + Math.pow(R(), 1.6) * 22, n = noise2(s / 26, side * 5 + d * .06 + st.seed); if (R() > .30 + .8 * n) continue; const p = pos(s, side * d), ad = Math.abs(p.q.d); if (ad < 5) continue; const y = track.height(p.x, p.z, p.q) - .08;
        if (R() < .18) put('spruce', p, y, R() * 6.28, lerp(.1, .3, R()), lerp(.16, .36, R()), R()); else { const k = lerp(.4, 1.25, R()) * lerp(.65, 1, smooth(5, 9, ad)); put('bush', p, y, R() * 6.28, k, k * lerp(.9, 1.4, R()), Math.pow(R(), 1.3) * st.autumn * 1.7); }
      }
      for (let i = 0; i < 130; i++) { const s = s0 + R() * CL, d = 5.2 + Math.pow(R(), 1.4) * 17, n = noise2(s / 19, side * 11 + d * .1); if (R() > .35 + n) continue; const p = pos(s, side * d); if (Math.abs(p.q.d) < 4.7) continue; const k = lerp(.55, 1.15, R()); put('fern', p, track.height(p.x, p.z, p.q) - .05, R() * 6.28, k, k, R() * .6 + st.autumn * .4); }
      for (let i = 0; i < 1500; i++) { const s = s0 + R() * CL, d = 3.65 + Math.pow(R(), 1.5) * 13, n = noise2(s / 7, side * 13 + d * .3); if (R() > .82 + n * .6) continue; const p = pos(s, side * d), ad = Math.abs(p.q.d); if (ad < 3.55) continue; const k = lerp(.3, 1.2, smooth(3.6, 5.4, ad)) * lerp(.6, 1.2, R()); put('grass', p, track.height(p.x, p.z, p.q) - .04, R() * 6.28, k, k * lerp(.9, 1.3, R()), .5 + .7 * noise2(s / 33, side * 17 + d * .05) + (R() - .5) * .4 + (st.autumn - .4) * .5); }
    }
    const near = new THREE.Group(), far = new THREE.Group(), small = new THREE.Group(); g.add(near, far, small);
    let grass = null;
    for (const k in L) { const v = kit.K[k], [A, B] = L[k], m = add(inst(v.geo, A, B), v.mat); if (v.imp && k !== 'bush') { near.add(m); far.add(add(inst(plane, A, B), v.imp)); } else if (k === 'bush') { near.add(m); far.add(add(inst(plane, A, B), v.imp)); } else { small.add(m); if (k === 'grass') grass = { g: m.geometry, n: A.length / 4 }; } }
    // 石頭、原木、圍籬、反光柱
    const S = { box: [[], [], []], rock: [[], [], []], log: [[], [], []] }, solid = (k, x, y, z, rot, a, b, cc, sh, col) => { S[k][0].push(x, y, z, rot); S[k][1].push(a, b, cc, sh); S[k][2].push(...col); };
    for (let i = 0; i < 9; i++) { const s = s0 + R() * CL, side = R() < .5 ? -1 : 1, d = 5.4 + R() * 12, p = pos(s, side * d); if (Math.abs(p.q.d) < 5.1 || R() < .4) continue; const k = lerp(.2, .85, R() * R()); solid('rock', p.x, track.height(p.x, p.z, p.q) + k * .1, p.z, R() * 6.28, k * 1.3, k * .8, k, 0, [.26, .26, .25]); if (k > .4) trunks.push(p.x, p.z, k * .8); }
    if (R() < .22 && c > 2) { const s = s0 + 30, side = R() < .5 ? -1 : 1, p = pos(s, side * 7.2); if (Math.abs(p.q.d) > 6.6) { const y = track.height(p.x, p.z, p.q); for (let r = 0; r < 4; r++) for (let k = 0; k < 6 - r; k++) { const o = (k - (5 - r) / 2) * .46; solid('log', p.x + Math.cos(p.psi) * o, y + .2 + r * .39, p.z - Math.sin(p.psi) * o, p.psi + Math.PI / 2, 4.6 + R() * .5, .23, .23, 0, [.30, .20, .12]); } for (const o of [-1.6, 0, 1.6]) trunks.push(p.x - Math.sin(p.psi) * o, p.z - Math.cos(p.psi) * o, 1.0); } }
    const W = new Geo();
    for (const side of [-1, 1]) {
      let prev = null; for (let s = s0; s <= s0 + CL + .1; s += 4) {
        const F = track.forest(s, side), on = F < .5 && noise2(s / 210, side * 31 + st.seed) > -.3; if (!on) { prev = null; continue; }
        const p = pos(s, side * 6.1); if (Math.abs(p.q.d) < 5.6) { prev = null; continue; } const y = track.height(p.x, p.z, p.q); p.y = y;
        const tall = s % 40 < 1; if (s < s0 + CL) { solid('box', p.x, y - .2, p.z, p.psi, .10, tall ? 1.75 : 1.45, .10, lerp(-.06, .06, R()), [.25, .22, .18]); trunks.push(p.x, p.z, .02); }
        if (prev) { const n = [Math.cos(p.psi), .3, -Math.sin(p.psi)], a = W.v([prev.x, prev.y + .05, prev.z], n, [0, 0], [1, 0]), b = W.v([p.x, y + .05, p.z], n, [4, 0], [1, 0]), e = W.v([p.x, y + 1.2, p.z], n, [4, 1], [1, 0]), f = W.v([prev.x, prev.y + 1.2, prev.z], n, [0, 1], [1, 0]); W.i.push(a, b, e, a, e, f); }
        prev = p;
      }
    }
    if (W.i.length) { const wg = W.build(); kit.wireTex.wrapS = THREE.RepeatWrapping; disposables.push(wg); small.add(add(wg, wireMat)); }
    for (const k in S) if (S[k][0].length) { const ge = inst({ box, rock, log }[k], S[k][0], S[k][1]); ge.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(S[k][2]), 3)); add(ge, kit.solid); }
    scene.add(g); chunks.push({ g, near, far, small, grass, trunks: new Float32Array(trunks), s: s0 + CL / 2 });
  }
  // ---- 標誌：起點、終點、彎道箭頭 ----
  const board = (s, d, w, h, y0, tex, turn = 0) => {
    const p = pos(s, d), y = track.height(p.x, p.z, p.q), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), kit.wire(tex)); m.position.set(p.x, y + y0 + h / 2, p.z); m.rotation.y = p.psi + turn; m.frustumCulled = true; scene.add(m); disposables.push(m.geometry, m.material);
    const post = inst(box, [p.x + Math.sin(p.psi) * -.05, y - .3, p.z - Math.cos(p.psi) * .05, p.psi], [.07, y0 + h * .9 + .3, .07, 0]); post.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array([.3, .3, .3]), 3)); post.boundingSphere = new THREE.Sphere(m.position.clone(), 4); scene.add(new THREE.Mesh(post, kit.solid));
  };
  const disc = (bg, draw) => signTex((g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20); draw(g, w, h); });
  const flag = (g, w, h) => { const n = 6, a = 26, ox = w / 2 - a * 3, oy = h / 2 - a * 2.2; for (let y = 0; y < 4; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(ox + x * a, oy + y * a, a, a); } };
  const go = (g, w, h) => { g.fillStyle = '#fff'; g.font = '900 150px Bahnschrift,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('S', w / 2, h / 2 + 8); };
  for (const sd of [-4.7, 4.7]) { board(track.start + 3, sd, .9, .9, .7, disc('#b5261b', go)); board(track.finish - 100, sd, .9, .9, .7, disc('#d8a012', flag)); board(track.finish, sd, .9, .9, .7, disc('#b5261b', flag)); }
  const arrow = [1, -1].map(dir => signTex((g, w, h) => { g.fillStyle = '#e6b41e'; g.fillRect(0, 0, w, h); g.fillStyle = '#14161a'; for (let i = -1; i < 4; i++) { const x = i * 100 + 20; g.beginPath(); const X = q => dir > 0 ? w - q : q; g.moveTo(X(x), 0); g.lineTo(X(x + 48), 0); g.lineTo(X(x + 98), h / 2); g.lineTo(X(x + 48), h); g.lineTo(X(x), h); g.lineTo(X(x + 50), h / 2); g.fill(); } }, 384, 128));
  for (const n of track.notes) if (!n.crest && n.sev <= 3) { const mid = lerp(n.s, n.end, .55); board(mid, n.dir * 5.3, 1.5, .5, .7, arrow[n.dir > 0 ? 0 : 1], -n.dir * .9); }

  const trunkBuf = [];
  return {
    scene, chunks,
    trunksNear(s) { const i = Math.floor(s / CL); trunkBuf.length = 0; if (this._i !== i) { this._i = i; const a = []; for (let k = i - 1; k <= i + 1; k++) if (chunks[k]) a.push(...chunks[k].trunks); this._t = new Float32Array(a); } return this._t; },
    update(s, q) { for (const c of chunks) { const d = c.s - s, on = d > -75 && d < q.view; c.g.visible = on; if (!on) continue; const nr = d < q.lod; c.near.visible = nr; c.far.visible = !nr; c.small.visible = d < q.small; if (c.grass) c.grass.g.instanceCount = Math.floor(c.grass.n * q.grass * clamp(1.25 - d / 260, .22, 1)); } },
    dispose() { scene.remove(kit.sky); disposables.forEach(d => d.dispose()); },
  };
}
