// 擋風玻璃：CPU 模擬大水珠 + GPU 累積的細水珠貼圖，雨刷掃過的扇形會被擦除。
import * as THREE from 'three';
import { clamp, lerp, rng } from './math.js';
export const GW = 1.24, GH = .61; // 玻璃平面公尺尺寸
const BL = [-.66, .965, -.80], TL = [-.575, 1.475, -.45];
export function glassPoint(u, v, off = 0) {
  const hw = lerp(.66, .575, v), b = 1 - (2 * u - 1) ** 2;
  return new THREE.Vector3((2 * u - 1) * hw, lerp(BL[1], TL[1], v) + .012 * b * v + off * .64, lerp(BL[2], TL[2], v) - .085 * b + off * .77);
}
export const PIV = [.03, -.045], LEN = .60, RIN = .07;
const MAXP = 700;
export function createGlass(shared) {
  const RT = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
  const fine = RT(1536, 704), dyn = RT(1536, 704), side = RT(1024, 768), R = rng(99);
  const cam = new THREE.OrthographicCamera(-GW / 2, GW / 2, GH, 0, -1, 1);
  const pts = () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(MAXP * 4), 4)); g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uPx: { value: 1536 / GW } },
      vertexShader: 'attribute vec4 aS; varying vec4 vS; uniform float uPx; void main(){ vS=aS; gl_Position=projectionMatrix*vec4(position,1.); gl_PointSize=max(2.,aS.x*2.*uPx*max(1.,aS.y)); }',
      fragmentShader: `varying vec4 vS; void main(){ vec2 p=(gl_PointCoord*2.-1.)*vec2(1.,-1.)*max(1.,vS.y); p.y/=vS.y; float a=atan(p.y,p.x); float r=length(p)*(1.+.13*sin(a*2.+vS.z)+.08*sin(a*3.+vS.z*2.)); float k=smoothstep(1.,.78,r); if(k<.01)discard; vec2 n=p*(.45+.55*r); gl_FragColor=vec4(n*.5+.5,sqrt(max(0.,1.-r*r))*vS.w,k); }`,
    });
    const o = new THREE.Points(g, m); o.frustumCulled = false; const s = new THREE.Scene(); s.add(o); return { g, s, p: g.attributes.position.array, a: g.attributes.aS.array, n: 0,
      add(x, y, r, st, w) { if (this.n >= MAXP) return; const i = this.n++; this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.a[i * 4] = r; this.a[i * 4 + 1] = st; this.a[i * 4 + 2] = x * 911 + r * 9e4; this.a[i * 4 + 3] = w; },
      flush() { g.setDrawRange(0, this.n); g.attributes.position.needsUpdate = g.attributes.aS.needsUpdate = true; } };
  };
  const pf = pts(), pd = pts(), CLR = new THREE.Color(.5, .5, 0);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3)); { const I = []; for (let i = 0; i < 12; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } wg.setIndex(I); }
  const wm = new THREE.Mesh(wg, new THREE.ShaderMaterial({ depthTest: false, side: THREE.DoubleSide, blending: THREE.NoBlending, vertexShader: 'void main(){gl_Position=projectionMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.5,.5,0.,0.);}' })); wm.frustumCulled = false; const ws = new THREE.Scene(); ws.add(wm);
  const drops = []; let first = true, acc = 0, accB = 0; const S = { angle: 1.25, prev: 1.25, t: 0, on: 1, wipeDir: 1, sweep: 0 };
  const clear = (r, rt) => { r.setRenderTarget(rt); const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(CLR, 0); r.clear(); r.setClearColor(c, a); };

  // 玻璃網格
  const surf = (fn, nx, ny) => { const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const q = fn(uv.getX(i), uv.getY(i)); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); return g; };
  const gmat = (fineT, dynT, main) => new THREE.ShaderMaterial({
    depthWrite: false, side: THREE.DoubleSide, uniforms: { tW: shared.tWorld, uRes: shared.uRes, tF: { value: fineT }, tD: { value: dynT }, uAng: { value: 0 }, uMain: { value: main ? 1 : 0 }, uNoise: shared.uNoise, uDash: { value: .02 }, uLampI: shared.uLampI, uClay: shared.uClay, uTime: shared.uTime },
    vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tW,tF,tD,uNoise; uniform vec2 uRes; uniform float uMain,uDash,uAng,uLampI,uClay,uTime; varying vec2 vU; varying vec3 vP;
    void main(){ vec2 s=gl_FragCoord.xy/uRes; if(uClay>.5){ gl_FragColor=vec4(textureLod(tW,s,0.).rgb,1.); return; }
      vec4 f=texture2D(tF,vU),d=texture2D(tD,vU); vec4 w=mix(f,d,d.a); vec2 n=w.rg*2.-1.; float k=clamp(max(f.a,d.a),0.,1.), h=w.b;
      vec2 q=(vU-vec2(.5,0.))*vec2(${GW},${GH})-vec2(${PIV[0]},${PIV[1]}); float r=length(q); float arc=texture2D(uNoise,vec2(r*7.,.13)).a*.6+texture2D(uNoise,vec2(r*23.,.63+atan(q.x,q.y)*.05)).b*.4; float in_=smoothstep(${LEN},${(LEN - .02).toFixed(3)},r)*uMain;
      float smear=in_*smoothstep(.5,.8,arc); vec2 os=vec2(texture2D(uNoise,vU*vec2(3.,2.)).r-.5,texture2D(uNoise,vU*vec2(2.,3.)+.4).g-.5)*.004;
      float haze=(1.-in_)*.9*uMain+(1.-uMain)*.6; 
      vec3 base=textureLod(tW,s+os,haze+smear*.7).rgb; 
      vec3 ref=textureLod(tW,clamp(s-n*(.055+.05*h)*vec2(.7,1.)+vec2(0.,.012),.002,.998),1.2).rgb; ref*=mix(.62,1.12,smoothstep(-.9,.7,-n.y*.0+n.y))*mix(1.,.55,smoothstep(.6,1.,length(n))); ref+=pow(max(0.,1.-length(n-vec2(-.25,.45))*2.2),3.)*.25*base;
      vec3 c=mix(base,ref,k); 
      c+=(smear*.030+.012+.02*texture2D(uNoise,vU*1.3).a*(1.-in_))*textureLod(tW,vec2(.6,.75),7.).rgb; // 水膜散光
      // 儀表台倒影：玻璃下半部的微弱反光帶
      float refl=smoothstep(.0,.55,vU.y)*smoothstep(1.,.5,vU.y); c+=vec3(.55,.6,.63)*uDash*refl*(.35+.65*smoothstep(.47,.5,fract(vU.x*3.+.1*sin(vU.y*9.))))*uMain;
      float e=min(min(vU.x*${GW},(1.-vU.x)*${GW}),min(vU.y*${GH},(1.-vU.y)*${GH})); float dots=smoothstep(.30,.42,length(fract(vU*vec2(${GW},${GH})*170.)-.5)+ (e-.012)*22.); c*=mix(mix(1.,smoothstep(.006,.010,e)*mix(dots,1.,smoothstep(.014,.024,e)),uMain),1.,0.);
      c*=mix(1.,.10,smoothstep(.935,.955,vU.y)*uMain*(1.-smoothstep(.985,.99,vU.y)*0.));
      gl_FragColor=vec4(c,1.); }`,
  });
  const main = new THREE.Mesh(surf(glassPoint, 24, 12), gmat(fine.texture, dyn.texture, true)); main.renderOrder = -9; main.frustumCulled = false;
  const sideP = sx => (u, v) => new THREE.Vector3(sx * lerp(.70, .59, v), lerp(.90, 1.45, v), lerp(lerp(-.76, .42, u), lerp(-.40, .42, u), v));
  const smat = gmat(side.texture, side.texture, false), left = new THREE.Mesh(surf(sideP(-1), 8, 8), smat), right = new THREE.Mesh(surf(sideP(1), 8, 8), smat); left.renderOrder = right.renderOrder = -8; left.frustumCulled = right.frustumCulled = false;

  S.meshes = [main, left, right]; S.dash = main.material.uniforms.uDash;
  S.update = (r, dt, speed, rain, air) => {
    const old = r.autoClear; r.autoClear = false;
    pf.n = pd.n = 0;
    if (first) {
      clear(r, fine); clear(r, side); for (let k = 0; k < 5; k++) { pf.n = 0; for (let i = 0; i < MAXP; i++) pf.add((R() - .5) * GW, R() * GH, lerp(.0006, .0042, R() ** 4), lerp(1, 1.5, R()), .7); pf.flush(); r.setRenderTarget(side); r.render(pf.s, cam); r.setRenderTarget(fine); r.render(pf.s, cam); } first = false; pf.n = 0;
    }
    // 雨刷：速度越快、雨越大擦越快
    const per = lerp(1.5, 1.02, clamp(rain * .5 + speed / 80)); S.t += dt / per; S.prev = S.angle; S.angle = Math.cos(S.t * Math.PI * 2 / 1) * 1.24; S.vel = (S.angle - S.prev) / Math.max(dt, 1e-3);
    const amt = rain * (1 + speed / 14);
    acc += dt * 1150 * amt; while (acc > 1) { acc--; pf.add((R() - .5) * GW, R() * GH, lerp(.0005, .0023, R() ** 3), lerp(1, 1.35, R()), .6); if (pf.n >= MAXP) { acc = 0; break; } }
    accB += dt * 62 * amt; while (accB > 1) { accB--; if (drops.length < 260) drops.push({ x: (R() - .5) * GW, y: R() * GH, r: lerp(.0022, .0058, R() ** 2.2), v: 0, st: lerp(1, 1.25, R()), th: lerp(.0042, .0078, R()), tr: 0 }); }
    const a0 = Math.min(S.angle, S.prev) - .015, a1 = Math.max(S.angle, S.prev) + .015, lift = clamp((speed - 14) / 24, -.6, 1.4);
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.r += dt * .00022 * amt;
      if (d.r > d.th) { d.v = lerp(d.v, lift * .42 + (R() - .5) * .3, .12); } else d.v *= .9;
      d.y += d.v * dt; d.x += Math.sign(d.x) * Math.abs(d.v) * .22 * dt + (R() - .5) * Math.abs(d.v) * .012; d.tr += Math.abs(d.v) * dt;
      if (d.tr > .006) { d.tr = 0; d.r *= .985; pf.add(d.x + (R() - .5) * .002, d.y - Math.sign(d.v) * d.r, lerp(.0008, .0021, R()), 1.3, .6); }
      const qx = d.x - PIV[0], qy = d.y - PIV[1], rr = Math.hypot(qx, qy), an = Math.atan2(qx, qy);
      if (d.y < -.01 || d.y > GH + .01 || Math.abs(d.x) > GW / 2 || (rr > RIN && rr < LEN && an > a0 && an < a1)) { drops.splice(i, 1); continue; }
      pd.add(d.x, d.y, d.r, d.st * (1 + Math.min(1.1, Math.abs(d.v) * 3.2)), 1);
    }
    pf.flush(); pd.flush();
    const p = wg.attributes.position; for (let i = 0; i <= 12; i++) { const a = lerp(a0, a1, i / 12), s = Math.sin(a), c = Math.cos(a); p.setXYZ(i * 2, PIV[0] + s * RIN, PIV[1] + c * RIN, 0); p.setXYZ(i * 2 + 1, PIV[0] + s * LEN, PIV[1] + c * LEN, 0); } p.needsUpdate = true;
    r.setRenderTarget(fine); r.render(pf.s, cam); r.render(ws, cam);
    clear(r, dyn); r.render(pd.s, cam); r.autoClear = old;
  };
  S.reset = () => { first = true; drops.length = 0; };
  return S;
}
