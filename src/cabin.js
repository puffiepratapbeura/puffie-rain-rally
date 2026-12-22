// 座艙與車手。座標：x 右、y 上、-z 前，原點在車底中央。全部為程序建模。
import * as THREE from 'three';
import { clamp, lerp, damp, noise2 } from './math.js';
import { meshSDF, smin, smax, ell, cap, rbox } from './sdf.js';
import { glassPoint, GW, GH, PIV, LEN } from './glass.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createCabin(renderer, tiles, glass, shared) {
  const scene = new THREE.Scene(), root = new THREE.Group(); scene.add(root);
  // 環境：黑盒子配上擋風玻璃與側窗的亮面
  { const e = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), new THREE.MeshBasicMaterial({ color: 0x5a6266, side: THREE.BackSide })); e.add(box); const pn = (w, h, x, y, z, ry, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; e.add(m); }; pn(3.6, 1.1, 0, .95, -2.6, 0, [5, 5.5, 5.8]); pn(3.8, .5, 0, .15, -2.6, 0, [1.0, 1.05, .85]); pn(2.6, .9, -2.7, .8, -.3, 1.57, [2.2, 2.5, 2.4]); pn(2.6, .9, 2.7, .8, -.3, 1.57, [2.2, 2.5, 2.4]);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(e, .02).texture; pm.dispose(); }
  const key = new THREE.DirectionalLight(0xdfeaf0, 1.1); key.position.set(.55, 2.6, -2.3); key.target.position.set(-.1, .8, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: .5, far: 5 }); key.shadow.radius = 6; key.shadow.bias = -.0008; key.shadow.normalBias = .006; scene.add(key, key.target);
  const lea = tiles.leather; const std = (c, r, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: r, metalness: m, ...o });
  const lt = (rep, k) => { const t = lea.clone(); t.needsUpdate = false; return { normalMap: lea, normalScale: new THREE.Vector2(k, k) }; };
  const M = {
    dash: std([.019, .020, .022], .60, 0, lt(1, .55)), black: std([.012, .013, .014], .45), trim: std([.02, .021, .023], .75, 0, lt(1, .3)), cage: std([.035, .038, .042], .34, .2), metal: std([.42, .43, .45], .3, 1), alu: std([.18, .19, .20], .42, .8), roof: std([.026, .027, .028], .95),
    suit: std([.030, .036, .046], .86, 0, lt(1, .5)), glove: std([.34, .33, .31], .82, 0, lt(1, .75)), strap: std([.62, .13, .025], .7), wheel: std([.016, .016, .017], .88, 0, lt(1, .8)), yellow: std([.80, .50, .04], .7), red: std([.55, .02, .015], .35), white: std([.6, .6, .57], .5), helmet: new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: 1, clearcoatRoughness: .06 }), wiper: std([.012, .012, .013], .5, .3),
  };
  const mk = (g, m, p, r, par = root, sh = true) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); o.castShadow = o.receiveShadow = sh; par.add(o); return o; };
  const tube = (pts, r, m, seg = 24, par = root, closed = false) => mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', .35), seg, r, 12, closed), m, 0, 0, par);
  const quad = (a, b, c, d, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 3, 0, 3, 3, 0, 3], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); const mm = m.clone(); mm.side = THREE.DoubleSide; return mk(g, mm); };

  // 背景世界畫面 + 玻璃
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tW: shared.tWorld }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D tW;varying vec2 vU;void main(){gl_FragColor=vec4(textureLod(tW,vU,0.).rgb,1.);}' })); bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);
  glass.meshes.forEach(m => root.add(m));

  // ---- 車體 ----
  for (const s of [-1, 1]) {
    const e = s < 0 ? 0 : 1, a = glassPoint(e, 0), b = glassPoint(e, 1);
    tube([a.clone().add(V(s * .012, -.05, .0)), a.clone().lerp(b, .5).add(V(s * .012, 0, 0)), b.clone().add(V(s * .012, .02, .01))], .026, M.trim);
    tube([V(s * .60, .3, -.62), V(s * .60, .88, -.64), V(s * .545, 1.415, -.33), V(s * .525, 1.44, .1), V(s * .525, 1.44, .62), V(s * .56, .9, .70), V(s * .58, .2, .72)], .021, M.cage, 60);
    tube([V(s * .60, .40, -.60), V(s * .61, .62, .05), V(s * .58, .86, .68)], .019, M.cage); tube([V(s * .60, .82, -.60), V(s * .61, .60, .05), V(s * .58, .36, .68)], .019, M.cage);
    quad([s * .715, .2, -.95], [s * .715, .2, .75], [s * .705, .905, .75], [s * .705, .905, -.95], M.trim); mk(new THREE.BoxGeometry(.05, .03, 1.3), M.dash, [s * .69, .905, -.15]);
    quad([s * .61, 1.45, -.47], [s * .61, 1.45, .8], [s * .50, 1.505, .8], [s * .50, 1.505, -.47], M.roof); tube([V(s * .705, .88, .43), V(s * .61, 1.475, .43)], .04, M.trim); quad([s * .71, .2, .43], [s * .71, .2, 1.3], [s * .60, 1.49, 1.3], [s * .60, 1.49, .43], M.roof);
    tube([glassPoint(e, 0).add(V(s * .02, -.03, .02)), V(s * .705, .905, -.72)], .03, M.trim);
  }
  quad([-.62, 1.50, -.42], [.62, 1.50, -.42], [.62, 1.505, 1.3], [-.62, 1.505, 1.3], M.roof); quad([-.64, 1.468, -.56], [.64, 1.468, -.56], [.62, 1.505, -.40], [-.62, 1.505, -.40], M.roof); quad([-.64, 1.468, -.56], [.64, 1.468, -.56], [.64, 1.60, -.56], [-.64, 1.60, -.56], M.roof); tube([V(-.545, 1.425, -.33), V(0, 1.448, -.39), V(.545, 1.425, -.33)], .021, M.cage); tube([glassPoint(0, 1), glassPoint(.5, 1), glassPoint(1, 1)].map(p => p.add(V(0, .005, .005))), .02, M.trim); quad([-.8, .1, 1.3], [.8, .1, 1.3], [.8, 1.55, 1.3], [-.8, 1.55, 1.3], M.roof); quad([-.75, .2, -1], [.75, .2, -1], [.75, .2, 1.3], [-.75, .2, 1.3], M.roof);
  tube([V(-.52, 1.44, .1), V(.52, 1.44, .62)], .018, M.cage); tube([V(-.52, 1.44, .62), V(.52, 1.44, .62)], .021, M.cage);
  // 後視鏡
  mk(new THREE.CapsuleGeometry(.019, .13, 6, 16).rotateZ(Math.PI / 2).scale(1, 1.15, .5), M.black, [.03, 1.405, -.42], [.12, -.15, 0]); tube([V(.03, 1.41, -.43), V(.03, 1.475, -.46)], .008, M.black, 6);
  // 儀表台：截面沿 x 掃出
  { const pf = [[-.88, .955], [-.78, .962], [-.66, .962], [-.54, .957], [-.47, .948], [-.425, .930], [-.402, .905], [-.398, .87], [-.41, .80], [-.425, .72], [-.45, .64], [-.50, .56], [-.6, .5]]; const c = new THREE.CatmullRomCurve3(pf.map(q => V(0, q[1], q[0]))).getPoints(48), nx = 40, P = [], U = [], I = [];
    for (let i = 0; i <= nx; i++) { const x = lerp(-.71, .71, i / nx), hood = Math.exp(-(((x + .38) / .17) ** 4)) * .035, scoop = .02 * (1 - (x / .71) ** 2); c.forEach((q, j) => { const t = j / 48; P.push(x, q.y + hood * Math.exp(-(((q.z + .45) / .09) ** 2)), q.z - scoop); U.push(x * 5, t * 4); }); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < 48; j++) { const a = i * 49 + j, b = a + 49; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = M.dash.clone(); m.side = THREE.DoubleSide; mk(g, m);
    const sg = new THREE.CapsuleGeometry(.0011, .007, 2, 6).rotateZ(Math.PI / 2), st = new THREE.InstancedMesh(sg, std([.16, .16, .15], .8), 124), mt = new THREE.Matrix4(); for (let i = 0; i < 124; i++) { const x = lerp(-.14, .69, i / 123); mt.makeTranslation(x, .9505, -.487 - .02 * (1 - (x / .71) ** 2)); st.setMatrixAt(i, mt); } root.add(st); }
  // 中控面板
  const con = new THREE.Group(); con.position.set(.0, .735, -.345); con.rotation.set(-.30, -.12, 0); root.add(con);
  { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 340; const g = cv.getContext('2d'); g.fillStyle = '#1b1d20'; g.fillRect(0, 0, 256, 340); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .05})`; g.fillRect(Math.random() * 256, Math.random() * 340, 1.5, 1.5); } g.strokeStyle = '#54585c'; g.lineWidth = 2; g.strokeRect(8, 8, 240, 324); g.fillStyle = '#c9ccc8'; g.font = '700 13px Bahnschrift,Arial'; g.textAlign = 'center'; [['FUEL', 48, 88], ['FAN', 128, 88], ['KILL', 206, 100]].forEach(q => g.fillText(...q)); ['IGN', 'PMP1', 'PMP2', 'LAMP', 'FOG', 'WIPE', 'DEMIST', 'INT'].forEach((t, i) => g.fillText(t, 42 + (i % 4) * 58, 190 + (i >> 2) * 74)); g.fillText('STAGE     ROAD', 128, 322);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mk(new THREE.BoxGeometry(.215, .285, .03), M.black, [0, 0, -.017], 0, con); mk(new THREE.PlaneGeometry(.205, .272), new THREE.MeshStandardMaterial({ map: t, roughness: .5, metalness: .3 }), [0, 0, .0005], 0, con);
    const X = p => (p / 256 - .5) * .205, Y = p => (.5 - p / 340) * .272; for (const x of [48, 128]) { mk(new THREE.CylinderGeometry(.013, .015, .016, 20), M.black, [X(x), Y(54), .008], [1.57, 0, 0], con); mk(new THREE.BoxGeometry(.003, .012, .003), M.white, [X(x), Y(48), .017], 0, con); }
    mk(new THREE.CylinderGeometry(.017, .017, .012, 24), M.yellow, [X(206), Y(54), .004], [1.57, 0, 0], con); mk(new THREE.CylinderGeometry(.013, .014, .02, 24), M.red, [X(206), Y(54), .014], [1.57, 0, 0], con);
    for (let i = 0; i < 8; i++) { const x = X(42 + (i % 4) * 58), y = Y(150 + (i >> 2) * 74); mk(new THREE.CylinderGeometry(.0065, .0065, .006, 6), M.metal, [x, y, .003], [1.57, 0, 0], con); mk(new THREE.CapsuleGeometry(.0026, .015, 4, 8), M.metal, [x, y + (i % 3 ? .006 : -.006), .013], [i % 3 ? .9 : 2.2, 0, 0], con); }
    const l1 = mk(new THREE.SphereGeometry(.004, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, .25, .05) }), [X(20), Y(24), .003], 0, con, false); l1; mk(new THREE.SphereGeometry(.004, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(.1, 1.2, .25) }), [X(236), Y(24), .003], 0, con, false); for (const sx of [-1, 1]) for (const sy of [-1, 1]) mk(new THREE.CylinderGeometry(.004, .004, .004, 6), M.metal, [sx * .096, sy * .129, .002], [1.57, 0, 0], con); }
  tube([V(-.1, .58, -.42), V(.02, .50, -.2), V(.05, .3, .0)], .035, M.trim);
  // 副手側：拉環、出風口、標牌
  { const ring = tube([V(.245, .872, -.392), V(.24, .80, -.375), V(.285, .745, -.372), V(.335, .775, -.375), V(.335, .855, -.388), V(.30, .885, -.394)], .0065, M.white, 40, root, true); ring; const vt = new THREE.Group(); vt.position.set(.52, .825, -.392); vt.rotation.x = -.1; root.add(vt); mk(new THREE.BoxGeometry(.15, .085, .02), M.black, [0, 0, 0], 0, vt); for (let i = 0; i < 6; i++) mk(new THREE.BoxGeometry(.132, .004, .018), M.trim, [0, -.03 + i * .012, .012], [.5, 0, 0], vt); mk(new THREE.BoxGeometry(.008, .07, .02), M.alu, [.01, 0, .014], 0, vt); mk(new THREE.BoxGeometry(.06, .022, .004), M.alu, [.17, .86, -.392], [-.05, 0, 0]); }

  // ---- 方向盤 ----
  const col = new THREE.Group(); col.position.set(-.38, .905, -.245); col.rotation.x = -.30; root.add(col); const spin = new THREE.Group(); col.add(spin); const RR = .165;
  { const g = new THREE.TorusGeometry(RR, .0150, 20, 96); g.scale(1, 1, 1.12); mk(g, M.wheel, 0, 0, spin); mk(new THREE.TorusGeometry(RR, .0157, 20, 12, .16), M.yellow, 0, [0, 0, Math.PI / 2 - .08], spin);
    for (const a of [0, Math.PI, -Math.PI / 2]) { const sh = new THREE.Shape(); sh.moveTo(.02, -.022); sh.lineTo(.155, -.016); sh.lineTo(.155, .016); sh.lineTo(.02, .022); const h1 = new THREE.Path(); h1.absellipse(.082, 0, .024, .0075, 0, 6.3); sh.holes.push(h1); mk(new THREE.ExtrudeGeometry(sh, { depth: .005, bevelSize: .0015, bevelThickness: .0015, bevelSegments: 2 }), M.black, [0, 0, -.012], [0, 0, a], spin); }
    mk(new THREE.CylinderGeometry(.044, .05, .02, 40), M.black, [0, 0, -.004], [1.57, 0, 0], spin); mk(new THREE.CylinderGeometry(.024, .024, .008, 32), M.alu, [0, 0, .010], [1.57, 0, 0], spin); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; mk(new THREE.CylinderGeometry(.0035, .0035, .004, 6), M.metal, [Math.cos(a) * .034, Math.sin(a) * .034, .007], [1.57, 0, 0], spin); }
    [[-.058, .021, M.red], [.058, .021, M.yellow], [-.062, -.02, M.white], [.062, -.02, M.alu]].forEach(([x, y, m]) => { mk(new THREE.CylinderGeometry(.0105, .0105, .012, 20), M.black, [x, y, .0], [1.57, 0, 0], spin); mk(new THREE.CylinderGeometry(.0075, .008, .008, 20), m, [x, y, .008], [1.57, 0, 0], spin); });
    mk(new THREE.CylinderGeometry(.032, .036, .22, 24), M.black, [0, 0, -.13], [1.57, 0, 0], col); }
  const dcv = document.createElement('canvas'); dcv.width = 320; dcv.height = 190; const dg = dcv.getContext('2d'), dtx = new THREE.CanvasTexture(dcv); dtx.colorSpace = THREE.SRGBColorSpace; const dmat = new THREE.MeshBasicMaterial({ map: dtx }); dmat.color.setScalar(.75);
  mk(new THREE.BoxGeometry(.105, .066, .016), M.black, [0, .078, .012], [-.1, 0, 0], col); mk(new THREE.PlaneGeometry(.094, .056), dmat, [0, .078, .0212], [-.1, 0, 0], col, false);
  let dkey = ''; const display = (gear, kmh, rpm) => { const b = Math.round(clamp((rpm - 1500) / 6100) * 14), k = gear + '|' + kmh + '|' + b; if (k === dkey) return; dkey = k; dg.fillStyle = '#0a1016'; dg.fillRect(0, 0, 320, 190); for (let i = 0; i < 14; i++) { dg.fillStyle = i < b ? (i > 11 ? '#ff4030' : i > 8 ? '#ffc21c' : '#49d36c') : '#1a242c'; dg.fillRect(10 + i * 21.6, 10, 17, 22); } dg.fillStyle = '#f4f7f8'; dg.textBaseline = 'middle'; dg.textAlign = 'center'; dg.font = '700 142px Bahnschrift,Arial'; dg.fillText(gear, 92, 122); dg.textAlign = 'right'; dg.font = '700 62px Bahnschrift,Arial'; dg.fillText(kmh, 304, 92); dg.fillStyle = '#7fa4b8'; dg.font = '600 25px Bahnschrift,Arial'; dg.fillText('km/h', 304, 134); dg.fillText(Math.round(rpm / 100) * 100, 304, 166); dtx.needsUpdate = true; };

  // ---- 車手 ----
  const HX = -.38;
  const wr = (x, y, z) => .0045 * noise2(x * 19 + z * 7, y * 34 + z * 12) + .002 * noise2(x * 55, y * 60 + z * 30);
  const body = (x, y, z) => { let d = ell(x, y, z, HX, .80, .22, .185, .27, .135); d = smin(d, cap(x, y, z, [HX - .15, 1.0, .235], [HX + .15, 1.0, .235], .078), .1); d = smin(d, cap(x, y, z, [HX, 1.0, .225], [HX, 1.12, .185], .062), .05); d = smin(d, ell(x, y, z, HX, .56, .20, .19, .13, .17), .1); for (const s of [-1, 1]) { d = smin(d, cap(x, y, z, [HX + s * .09, .53, .16], [HX + s * .13, .66, -.27], .085, .066), .05); d = smin(d, cap(x, y, z, [HX + s * .13, .66, -.27], [HX + s * .10, .32, -.55], .064, .05), .03); } return d + wr(x, y, z); };
  mk(meshSDF(body, [-.68, .27, -.64], [-.08, 1.2, .46], .0125), M.suit);
  const strap = (x, y, z) => { const b = ell(x, y, z, HX, .80, .22, .185, .27, .135), s2 = smin(b, cap(x, y, z, [HX - .15, 1.0, .235], [HX + .15, 1.0, .235], .078), .1); const xx = Math.abs(x - HX) - lerp(.045, .085, clamp((y - .65) / .4)); return smax(smax(s2 - .011, Math.abs(xx) - .025, .006), .62 - y, .01); };
  mk(meshSDF(strap, [-.54, .6, .02], [-.22, 1.12, .36], .0065), M.strap); mk(new THREE.CylinderGeometry(.026, .026, .014, 24), M.metal, [HX, .665, .082], [1.45, 0, 0]);
  mk(meshSDF((x, y, z) => smin(rbox(x, y, z, HX, .74, .405, .235, .34, .045, .04), smin(rbox(x, y, z, HX - .215, .72, .32, .03, .25, .12, .028), rbox(x, y, z, HX + .215, .72, .32, .03, .25, .12, .028), .02), .05), [-.68, .36, .16], [-.08, 1.12, .48], .014), M.trim);
  const head = new THREE.Group(); head.position.set(HX, 1.175, .165); root.add(head);
  { const shell = (x, y, z) => { let d = ell(x, y, z, 0, .012, .005, .128, .138, .155); d = smax(d, -(y + .145), .03); d = smin(d, rbox(x, y, z, 0, -.078, -.100, .062, .030, .050, .028), .09); const open = smax(smax(Math.abs(y - .014) - .050, z + .035, .02), -ell(x, y, z, 0, .012, .005, .106, .118, .128), .01); d = smax(d, -open, .008);
      const pz = z + .16, py = y - .100 - .28 * Math.max(0, -pz) + x * x * 1.6; return smin(d, smax(smax(Math.abs(py) - .004, Math.abs(pz + .005) - .062, .01), Math.abs(x) - .092 + Math.max(0, -pz) * .4, .02), .012); };
    M.helmet.onBeforeCompile = q => { // 塗裝用物件座標逐像素計算，色塊邊緣才會乾淨
      q.vertexShader = 'varying vec3 vOP;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;');
      q.fragmentShader = 'varying vec3 vOP;\n' + q.fragmentShader.replace('#include <color_fragment>', `vec3 o=vOP; float st=o.y*.9+o.z*.55, aw=fwidth(st)+1e-5;
        #define SP(a,b) (smoothstep(a-aw,a+aw,st)*(1.-smoothstep(b-aw,b+aw,st)))
        vec3 hc=mix(vec3(.018,.030,.045),vec3(.60,.60,.57),smoothstep(.038-aw,.038+aw,st)); hc=mix(hc,vec3(.74,.19,.015),SP(-.012,.022)); hc=mix(hc,vec3(.62,.61,.58),SP(.028,.033));
        float pk=smoothstep(.088,.092,o.y)*(1.-smoothstep(-.137,-.133,o.z)); hc=mix(hc,vec3(.018,.02,.024),pk); diffuseColor.rgb*=hc;`); };
    mk(meshSDF(shell, [-.16, -.16, -.25], [.16, .18, .19], .0036), M.helmet, 0, 0, head);
    const vg = new THREE.SphereGeometry(1, 48, 24, -Math.PI * .96, Math.PI * .92, Math.PI * .345, Math.PI * .27); vg.scale(.1265, .138, .152); vg.translate(0, .012, .003);
    const vm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tW: shared.tWorld, uVP: shared.uVP, uC2W: shared.uC2W, uSky: shared.uSky, uFor: shared.uForest, uS: shared.uDist, uNoise: shared.uNoise, uCamL: shared.uCamL }, vertexShader: 'varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
      // 面罩：把車內視線反射出去，落在車窗開口才看得到外面的世界
      fragmentShader: `varying vec3 vP,vN; uniform sampler2D tW,uNoise; uniform mat4 uVP; uniform mat3 uC2W; uniform vec3 uSky,uCamL; uniform float uFor,uS;
      void main(){ vec3 V=normalize(vP-uCamL),n=normalize(vN); if(dot(n,V)>0.)n=-n; vec3 r=reflect(V,n); float F=.06+.94*pow(1.-max(dot(-V,n),0.),4.);
        float open=0.; if(r.z<-.05){ float t=(-.6-vP.z)/r.z; vec3 q=vP+r*t; open=smoothstep(.62,.56,abs(q.x))*smoothstep(.96,1.0,q.y)*smoothstep(1.37,1.33,q.y); } if(abs(r.x)>.1){ float t=(sign(r.x)*.68-vP.x)/r.x; vec3 q=vP+r*t; open=max(open,smoothstep(.92,.95,q.y)*smoothstep(1.36,1.3,q.y)*smoothstep(-.72,-.64,q.z)*smoothstep(.42,.36,q.z)); }
        vec3 w=uC2W*r; float az=atan(w.x,-w.z); float tr=texture2D(uNoise,vec2(az*.5+uS*.004*sign(r.x),.3)).r*.5+texture2D(uNoise,vec2(az*2.3+uS*.018*sign(r.x),.7)).g*.35; vec3 e=mix(vec3(.05,.065,.04),uSky,smoothstep(-.03,.05,w.y-tr*uFor*.75+.12)); e=mix(vec3(.16,.17,.17)*uSky,e,smoothstep(-.12,-.02,w.y));
        vec4 p=uVP*vec4(w*60.,0.)+uVP[3]*0.; vec2 s=p.xy/max(p.w,.01)*.5+.5; float on=step(.01,p.w)*smoothstep(0.,.08,s.x)*smoothstep(1.,.92,s.x)*smoothstep(0.,.08,s.y)*smoothstep(1.,.92,s.y); e=mix(e,textureLod(tW,clamp(s,0.,1.),3.).rgb,on);
        gl_FragColor=vec4(vec3(.006,.007,.009)+e*open*F*.95+vec3(.02,.022,.024)*F,1.); }` });
    mk(vg, vm, 0, 0, head, false); for (const s of [-1, 1]) mk(new THREE.CylinderGeometry(.017, .017, .008, 24), M.black, [s * .127, .018, -.015], [0, 0, 1.57], head); }
  // 手套
  const hand = (x, y, z) => { let d = rbox(x * .86 - z * .5 + .001, y, x * .5 + z * .86, .022, -.002, .036, .0165, .041, .036, .015); const ys = [.034, .0115, -.011, -.032], rr = [.0112, .0118, .0114, .0100]; for (let i = 0; i < 4; i++) { const Y = ys[i], e = i === 3 ? .003 : 0; let f = cap(x, y, z, [.046 - e, Y, .014], [.036 - e, Y * 1.03, -.026], rr[i] * 1.06, rr[i]); f = smin(f, cap(x, y, z, [.036 - e, Y * 1.03, -.026], [.002, Y * 1.02, -.0335], rr[i]), .005); f = smin(f, cap(x, y, z, [.002, Y * 1.02, -.0335], [-.0245, Y, -.012], rr[i], rr[i] * .9), .005); d = smin(d, f, .0065); } d = smin(d, smin(cap(x, y, z, [.034, .022, .046], [.012, .048, .030], .0165, .0135), cap(x, y, z, [.012, .048, .030], [-.010, .064, .015], .0132, .0108), .006), .012); d = smin(d, cap(x, y, z, [.036, -.018, .056], [.052, -.05, .105], .0265, .030), .024); const kn = Math.hypot(x - .052, z + .004) - .008; d = smin(d, Math.max(kn, Math.abs(y) - .037), .008); return smax(d + .0011 * noise2(x * 190 + z * 90, y * 150), (y * .55 - z * .84) * -1 - .118, .004); };
  const hg = meshSDF(hand, [-.045, -.09, -.055], [.095, .085, .15], .0031, (x, y, z) => { const seam = Math.abs(z * .84 - y * .55 - .088) < .009; return seam ? [.10, .10, .11] : [1, 1, 1]; }); M.glove.vertexColors = true;
  const hands = [-1, 1].map(s => { const pv = new THREE.Group(); spin.add(pv); const m = mk(hg, M.glove, 0, 0, pv); if (s < 0) { m.scale.x = -1; } return { pv, s, m }; });
  const place = (h, ang) => { h.pv.position.set(Math.cos(ang) * RR, Math.sin(ang) * RR, 0); h.pv.rotation.z = h.s > 0 ? ang : ang - Math.PI; };
  place(hands[0], Math.PI * .955); place(hands[1], Math.PI * .045);
  // 手臂：每格更新的彎管
  const NS = 34, NR = 18, arms = [-1, 1].map(s => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * (NR + 1) * 3), 3)); const uv = [], I = []; for (let i = 0; i < NS; i++) for (let j = 0; j <= NR; j++) uv.push(j / NR * 2, i / NS * 5); for (let i = 0; i < NS - 1; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); const mm = M.suit.clone(); mm.side = THREE.DoubleSide; const m = mk(g, mm); m.frustumCulled = false; return { s, g }; });
  const tA = V(0, 0, 0), wpt = V(0, 0, 0), cdir = V(0, 0, 0);
  function updateArms() {
    root.updateMatrixWorld(true);
    hands.forEach((h, k) => {
      const S = V(HX + h.s * .175, .985, .225); wpt.set(.049 * h.s, -.046, .096).applyMatrix4(h.pv.matrixWorld); cdir.set(.058 * h.s, -.085, .165).applyMatrix4(h.pv.matrixWorld); // 袖口方向
      const W = wpt.clone(), ax = W.clone().sub(S), L = ax.length(), l1 = .30, l2 = .275, D = Math.min(L, l1 + l2 - .005); ax.normalize(); const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a)); const pole = V(h.s * .55, -1, .1); pole.addScaledVector(ax, -pole.dot(ax)).normalize(); const E = S.clone().addScaledVector(ax, a).addScaledVector(pole, hgt);
      const pre = cdir.clone().lerp(W.clone().lerp(E, .28), .55), cv = new THREE.CatmullRomCurve3([S.clone().add(V(-h.s * .05, .0, .0)), S, S.clone().lerp(E, .5), E.clone().lerp(S, .10), E.clone().lerp(W, .14), E.clone().lerp(W, .55), pre, W], false, 'centripetal'), P = arms[k].g.attributes.position; let nrm = V(0, 0, 0), pt = null;
      for (let i = 0; i < NS; i++) { const t = i / (NS - 1), p = cv.getPoint(t), tg = cv.getTangent(t); if (!pt) nrm.set(0, 1, 0).addScaledVector(tg, -tg.y).normalize(); else nrm.addScaledVector(tg, -nrm.dot(tg)).normalize(); pt = tg; const bi = tA.crossVectors(tg, nrm).clone(); let r = lerp(.074, .040, Math.pow(t, .8)); const el = Math.exp(-(((t - .52) / .13) ** 2));
        for (let j = 0; j <= NR; j++) { const an = (j % NR) / NR * 6.28318, ca = Math.cos(an), sa = Math.sin(an), w = 1 + .055 * Math.sin(t * 74 + Math.sin(an) * 1.6 + k) * (.35 + el) + .07 * noise2(t * 15 + k * 9, Math.cos(an) * 1.7 + 4); const q = r * w; P.setXYZ(i * (NR + 1) + j, p.x + (nrm.x * ca + bi.x * sa) * q, p.y + (nrm.y * ca + bi.y * sa) * q, p.z + (nrm.z * ca + bi.z * sa) * q); } }
      P.needsUpdate = true; arms[k].g.computeVertexNormals(); const N = arms[k].g.attributes.normal; for (let i = 0; i < NS; i++) { const a = i * (NR + 1), b = a + NR, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    });
  }
  // ---- 雨刷 ----
  const wiper = new THREE.Group(); root.add(wiper); const blade = mk(new THREE.BoxGeometry(.007, 1, .014), M.wiper, 0, 0, wiper), arm = mk(new THREE.BoxGeometry(.011, 1, .010), M.wiper, 0, 0, wiper), cl = mk(new THREE.BoxGeometry(.02, .03, .016), M.wiper, 0, 0, wiper);
  const g2 = (r, a, off) => glassPoint((PIV[0] + Math.sin(a) * r) / GW + .5, (PIV[1] + Math.cos(a) * r) / GH, off); const seg = (m, a, b) => { m.position.copy(a).add(b).multiplyScalar(.5); m.scale.y = a.distanceTo(b); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); };

  const st = { yaw: 0, pitch: 0, roll: 0, wheel: 0, lit: 1 };
  return {
    scene, root, key, M, headPos: V(HX, 1.19, .06),
    setDriver(v) { head.visible = v; },
    update(dt, car, look, light, clay, ambientT) {
      const w = clamp(car.steer * 3.6, -1.75, 1.75); st.wheel = damp(st.wheel, w, 26, dt); spin.rotation.z = st.wheel;
      const over = Math.max(0, Math.abs(st.wheel) - 1.0) * Math.sign(st.wheel); place(hands[0], Math.PI * .955 - over * .8); place(hands[1], Math.PI * .045 - over * .8);
      st.yaw = damp(st.yaw, clamp(look, -.62, .62), 5, dt); st.pitch = damp(st.pitch, clamp(car.ax * -.006, -.09, .09), 6, dt); st.roll = damp(st.roll, clamp(car.ay * .014, -.14, .14), 6, dt);
      head.rotation.set(st.pitch - .03, st.yaw, st.roll * -1, 'YXZ'); head.position.set(HX - car.ay * .0014 , 1.175 - car.heave * .25, .165 + clamp(car.ax * -.0012, -.012, .02));
      updateArms(); display(car.gear < 0 ? 'R' : car.gear, Math.round(Math.abs(car.u) * 3.6), car.rpm);
      const a = glass.angle, lean = clamp(-glass.vel * .004, -.03, .03); seg(blade, g2(.10, a + lean * .4, -.012), g2(LEN, a + lean, -.012)); seg(arm, g2(-.02, a, -.024), g2(.34, a + lean * .4, -.026)); cl.position.copy(g2(.34, a + lean * .4, -.02)); cl.quaternion.copy(blade.quaternion);
      st.lit = damp(st.lit, light, 3, dt); key.intensity = 1.0 * st.lit; scene.environmentIntensity = 1.35 * st.lit; glass.dash.value = .022 * st.lit; key.color.copy(ambientT);
      scene.overrideMaterial = null;
    },
    st,
  };
}
