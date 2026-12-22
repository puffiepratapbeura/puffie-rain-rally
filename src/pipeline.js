// 渲染管線：世界(MRT) → 螢幕空間反射 → 動態模糊 → 座艙合成 → 泛光 → 調色
import * as THREE from 'three';
const VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
export function createPipeline(renderer, shared, U) {
  const HF = THREE.HalfFloatType, tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(), cam = new THREE.Camera(); tri.frustumCulled = false; sc.add(tri);
  const pass = (m, rt) => { tri.material = m; renderer.setRenderTarget(rt); renderer.render(sc, cam); };
  const sm = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });
  let W = 0, H = 0, rtW, rtS, rtB, rtC, bl = [];
  const ssr = sm({ tC: { value: null }, tA: { value: null }, tZ: { value: null }, uP: { value: new THREE.Matrix4() }, uIP: { value: new THREE.Matrix4() }, uV: { value: new THREE.Matrix3() }, uIV: { value: new THREE.Matrix3() }, uSkyT: U.uSkyT, uSkyH: U.uSkyH, uFogC: U.uFogC, uMode: U.uMode, uFr: { value: 0 } }, `
    varying vec2 vU; uniform sampler2D tC,tA,tZ; uniform mat4 uP,uIP; uniform mat3 uV,uIV; uniform vec3 uSkyT,uSkyH,uFogC; uniform float uMode,uFr;
    vec3 vp(vec2 u,float z){ vec4 p=uIP*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; }
    float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){ vec3 c=textureLod(tC,vU,0.).rgb; vec4 a=textureLod(tA,vU,0.); float z=textureLod(tZ,vU,0.).r;
      if(a.z>.004&&z<1.){ vec3 P=vp(vU,z); vec2 q=a.xy*2.-1.; vec3 N=vec3(q.x,sqrt(max(0.,1.-dot(q,q))),q.y); vec3 V=normalize(P); vec3 acc=vec3(0); float j=ign(gl_FragCoord.xy+uFr*5.588);
        for(int k=0;k<3;k++){ float jj=fract(j+float(k)*.381); vec3 n=normalize(uV*normalize(N+uIV*vec3(0.,0.,(jj-.35))*a.w*.20)); vec3 r=reflect(V,n); vec3 wr=uIV*r; if(wr.y<.01){wr.y=.01;r=normalize(uV*wr);} 
          vec3 e=mix(uSkyH,uSkyT,pow(max(wr.y,0.),.55)); e=mix(uFogC*.8,e,smoothstep(.0,.22,wr.y)); float t=.35+.5*jj; bool hit=false; vec2 hu=vec2(0); vec2 lastU=vU; bool on=true;
          for(int i=0;i<18;i++){ vec3 p=P+r*t; if(p.z>-.2)break; vec4 h=uP*vec4(p,1.); vec2 u=h.xy/h.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.){on=false;break;} lastU=u; float zz=textureLod(tZ,u,0.).r; float sz=zz>=1.?-1e5:vp(u,zz).z; float dz=sz-p.z; if(dz>.02&&dz<.6+t*.55){hit=true;hu=u;break;} t*=1.42; }
          vec3 s; if(hit)s=textureLod(tC,hu,1.+a.w*4.).rgb; else { float zz=textureLod(tZ,lastU,0.).r; vec3 l=textureLod(tC,clamp(lastU,vec2(.01),vec2(.99)),2.+a.w*4.).rgb; s=on?(zz>=1.?l:mix(e,l,.35)):mix(l,e,.45); }
          acc+=min(s,vec3(6.)); }
        c+=acc/3.*a.z; }
      if(uMode>1.5){ float fz=1.-smoothstep(0.,1.,z); c=uMode<2.5? vec3(a.x,1.-abs(a.x-.5)-abs(a.y-.5),a.y)*.8*(z<1.?1.:.1) : mix(vec3(.01,.02,.03),vec3(1.2,.95,.62),clamp(a.z*2.2,0.,1.)); }
      gl_FragColor=vec4(c,1.); }`);
  const mb = sm({ tC: { value: null }, tZ: { value: null }, uM: { value: new THREE.Matrix4() }, uS: { value: .5 }, uAs: { value: 1 } }, `
    varying vec2 vU; uniform sampler2D tC,tZ; uniform mat4 uM; uniform float uS,uAs; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void main(){ float z=textureLod(tZ,vU,0.).r; vec4 p=uM*vec4(vec3(vU,z)*2.-1.,1.); vec2 v=(vU-(p.xy/p.w*.5+.5))*uS; float l=length(v*vec2(uAs,1.)); v*=min(1.,.085/max(l,1e-5)); if(l<.0008){gl_FragColor=vec4(textureLod(tC,vU,0.).rgb,1.);return;}
      float j=ign(gl_FragCoord.xy)-.5; vec3 c=vec3(0); float w=0.; for(int i=0;i<14;i++){ float t=(float(i)+.5+j)/14.-.5; vec2 u=vU+v*t; vec3 s=textureLod(tC,clamp(u,.001,.999),0.).rgb; c+=s; w+=1.; } gl_FragColor=vec4(c/w,1.); }`);
  const down = sm({ tC: { value: null }, uT: { value: new THREE.Vector2() }, uK: { value: 0 } }, 'varying vec2 vU; uniform sampler2D tC; uniform vec2 uT; uniform float uK; vec3 f(vec2 o){vec3 c=min(texture2D(tC,vU+o*uT).rgb,vec3(12.)); if(uK>.5){float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,1.7,l);} return c;} void main(){ gl_FragColor=vec4((f(vec2(0))*4.+f(vec2(1,1))+f(vec2(-1,1))+f(vec2(1,-1))+f(vec2(-1,-1)))/8.,1.); }');
  const up = sm({ tC: { value: null }, uT: { value: new THREE.Vector2() } }, 'varying vec2 vU; uniform sampler2D tC; uniform vec2 uT; void main(){ vec3 c=vec3(0); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=texture2D(tC,vU+vec2(x,y)*uT*1.4).rgb*w; } gl_FragColor=vec4(c/16.,1.); }'); up.blending = THREE.CustomBlending; up.blendSrc = up.blendDst = THREE.OneFactor; up.transparent = true;
  const fin = sm({ tC: { value: null }, tB: { value: null }, uE: { value: 1 }, uTime: U.uTime, uAs: { value: 1 }, uFade: { value: 0 }, uHit: { value: 0 }, uCool: { value: 0 } }, `
    varying vec2 vU; uniform sampler2D tC,tB; uniform float uE,uTime,uAs,uFade,uHit,uCool; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 tm(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 d=vU-.5; float r=dot(d*vec2(uAs,1.),d*vec2(uAs,1.)); vec2 ca=d*r*(.0035+uHit*.02); vec3 c=vec3(texture2D(tC,vU+ca).r,texture2D(tC,vU).g,texture2D(tC,vU-ca).b); c+=texture2D(tB,vU).rgb*.055; c*=uE*(1.-.38*smoothstep(.1,1.05,r)); 
      c=tm(c*.82); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.90); c*=mix(vec3(.93,1.0,1.045),vec3(1.025,1.,.965),smoothstep(.05,.8,l)); c=max(c,0.); c=mix(12.92*c,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); c=mix(c,c*c*(3.-2.*c),.22);
      c+=(h(gl_FragCoord.xy+fract(uTime)*311.)-.5)*.022*(1.-.5*l); c*=1.-uFade; gl_FragColor=vec4(c,1.); }`);
  // 空中雨絲
  const N = 1500, rg = new THREE.InstancedBufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); { const a = new Float32Array(N * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); rg.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 3)); }
  const rm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uCam: U.uCam, uVel: { value: new THREE.Vector3() }, uTime: U.uTime, uSkyH: U.uSkyH, uA: { value: 1 }, uAs: { value: 1 }, uOff: { value: new THREE.Vector3() } }, vertexShader: `attribute vec3 iR; uniform vec3 uCam,uVel,uOff; uniform float uAs; varying float vA; varying vec2 vQ; const vec3 B=vec3(22.,12.,22.);
    void main(){ vec3 p=mod(iR*B-uOff,B)-B*.5+uCam; vec3 rel=vec3(1.2,-9.,.4)-uVel; vec4 a=projectionMatrix*viewMatrix*vec4(p,1.),b=projectionMatrix*viewMatrix*vec4(p-rel*.011,1.); if(a.w<.8||b.w<.8){gl_Position=vec4(2.,2.,2.,1.);return;} vec2 A=a.xy/a.w,C=b.xy/b.w; vec2 d=normalize((C-A)*vec2(uAs,1.)+1e-5); vec2 n=vec2(-d.y/uAs,d.x)*max(.0011,.0032/a.w); vec4 q=position.y>.5?b:a; vec2 s=mix(A,C,position.y)+n*position.x; vQ=position.xy; vA=smoothstep(12.,5.,a.w)*smoothstep(.8,2.5,a.w); gl_Position=vec4(s,0.,1.); }`, fragmentShader: 'varying float vA; varying vec2 vQ; uniform vec3 uSkyH; uniform float uA; void main(){ gl_FragColor=vec4(uSkyH*1.1,vA*uA*.17*(1.-vQ.x*vQ.x)*smoothstep(0.,.3,vQ.y)*smoothstep(1.,.7,vQ.y)); }' });
  const rain = new THREE.Mesh(rg, rm); rain.frustumCulled = false; const rs = new THREE.Scene(); rs.add(rain);
  const prev = new THREE.Matrix4(), vpM = new THREE.Matrix4(), tmp = new THREE.Matrix4(); let has = false, fr = 0;

  return {
    fin: fin.uniforms, rm: rm.uniforms, cut() { has = false; },
    resize(w, h, samples) {
      W = w; H = h; [rtW, rtS, rtB, rtC, ...bl].forEach(t => t && t.dispose()); const mip = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
      rtW = new THREE.WebGLRenderTarget(w, h, { count: 2, type: HF, samples }); Object.assign(rtW.textures[0], mip); rtW.textures[1].minFilter = rtW.textures[1].magFilter = THREE.NearestFilter; rtW.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      rtS = new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false }); rtB = new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, ...mip }); rtC = new THREE.WebGLRenderTarget(w, h, { type: HF, samples });
      bl = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bl.push(new THREE.WebGLRenderTarget(a, b, { type: HF, depthBuffer: false })); }
      shared.tWorld.value = rtB.texture; shared.uRes.value.set(w, h); fin.uniforms.uAs.value = mb.uniforms.uAs.value = rm.uniforms.uAs.value = w / h; has = false;
    },
    render(world, wc, cabin, cc, dt, showCabin) {
      fr = (fr + 1) % 64; wc.updateMatrixWorld(); vpM.multiplyMatrices(wc.projectionMatrix, wc.matrixWorldInverse); shared.uVP.value.copy(vpM);
      renderer.setRenderTarget(rtW); renderer.clear(); renderer.render(world, wc);
      const s = ssr.uniforms; s.tC.value = rtW.textures[0]; s.tA.value = rtW.textures[1]; s.tZ.value = rtW.depthTexture; s.uP.value.copy(wc.projectionMatrix); s.uIP.value.copy(wc.projectionMatrixInverse); s.uV.value.setFromMatrix4(wc.matrixWorldInverse); s.uIV.value.setFromMatrix4(wc.matrixWorld); s.uFr.value = fr; pass(ssr, rtS);
      const m = mb.uniforms; m.tC.value = rtS.texture; m.tZ.value = rtW.depthTexture; if (!has) { prev.copy(vpM); has = true; } m.uM.value.multiplyMatrices(prev, tmp.copy(vpM).invert()); m.uS.value = Math.min(1.2, .0105 / Math.max(dt, .002)); pass(mb, rtB); prev.copy(vpM);
      const ac = renderer.autoClear; renderer.autoClear = false; if (rm.uniforms.uA.value > 0) { renderer.setRenderTarget(rtB); renderer.render(rs, wc); }
      renderer.setRenderTarget(rtC); renderer.clear(); cabin.root.visible = showCabin; renderer.render(cabin.scene, cc);
      let src = rtC.texture; for (let i = 0; i < bl.length; i++) { down.uniforms.tC.value = src; down.uniforms.uK.value = i ? 0 : 1; down.uniforms.uT.value.set(1 / bl[i].width, 1 / bl[i].height).multiplyScalar(.75); pass(down, bl[i]); src = bl[i].texture; }
      for (let i = bl.length - 1; i > 0; i--) { up.uniforms.tC.value = bl[i].texture; up.uniforms.uT.value.set(1 / bl[i].width, 1 / bl[i].height); pass(up, bl[i - 1]); }
      fin.uniforms.tC.value = rtC.texture; fin.uniforms.tB.value = bl[0].texture; pass(fin, null); renderer.autoClear = ac;
    },
  };
}
