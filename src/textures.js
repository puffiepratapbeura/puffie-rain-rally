import * as THREE from 'three';
import { rng, lerp, clamp } from './math.js';
import { TEXGEN } from './glsl.js';

export function bakeTiles(renderer) {
  const cam = new THREE.Camera(), sc = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ uniforms: { uKind: { value: 0 } }, fragmentShader: TEXGEN, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0,1);}', depthTest: false });
  sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
  const out = {};
  ['noise', 'asphalt', 'gravel', 'ground', 'leather'].forEach((k, i) => {
    const sz = i ? 1024 : 512, rt = new THREE.WebGLRenderTarget(sz, sz, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, depthBuffer: false });
    m.uniforms.uKind.value = i; renderer.setRenderTarget(rt); renderer.render(sc, cam); out[k] = rt.texture;
  });
  renderer.setRenderTarget(null); return out;
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t;
}
const col = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// 針葉枝：底部中央為枝基，往上為枝梢
export const boughTex = (seed, dead) => canvas(512, 512, (g, W, H) => {
  const R = rng(seed); g.lineCap = 'round';
  const needles = (x0, y0, x1, y1, len, dens) => {
    const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < L * dens; i++) {
      const t = R(), x = lerp(x0, x1, t), y = lerp(y0, y1, t), s = R() < .5 ? -1 : 1, b = a + s * lerp(.35, 1.0, R()), l = len * lerp(.5, 1.1, R()) * (1 - t * .35), v = clamp(R() * .7 + t * .4);
      g.strokeStyle = col(lerp(26, 104, v * v), lerp(44, 134, v), lerp(24, 70, v * v)); g.lineWidth = lerp(1.2, 2.4, R());
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke();
    }
  };
  const twig = (x, y, a, L, dep) => {
    const x1 = x + Math.cos(a) * L, y1 = y + Math.sin(a) * L;
    g.strokeStyle = dead ? col(92, 84, 72) : col(62, 46, 32); g.lineWidth = Math.max(1, L * .02); g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
    if (dep < 1) { const n = Math.floor(L / 21); for (let i = 1; i < n; i++) { const t = i / n, s = i % 2 ? 1 : -1; if (dead && R() < .5) continue; twig(lerp(x, x1, t), lerp(y, y1, t), a + s * lerp(.6, .95, R()), L * .34 * (1 - t * .7) * lerp(.6, 1.15, R()), dep + 1); } }
    if (!dead) needles(x, y, x1, y1, 15, dep ? 1.5 : 1.1);
  };
  g.strokeStyle = dead ? col(100, 92, 80) : col(70, 52, 36); g.lineWidth = 7; g.beginPath(); g.moveTo(W / 2, H); g.quadraticCurveTo(W / 2 + 8, H / 2, W / 2, 24); g.stroke();
  const n = dead ? 13 : 25;
  for (let i = 0; i < n; i++) { const t = i / n, y = lerp(H - 14, 40, t), s = i % 2 ? 1 : -1; twig(W / 2, y, -Math.PI / 2 + s * lerp(1.05, .62, t) * lerp(.85, 1.15, R()), lerp(212, 46, Math.pow(t, .85)) * lerp(.72, 1.06, R()) * (t < .1 ? .75 : 1), 0); }
  if (!dead) needles(W / 2, H * .8, W / 2, 20, 20, 1.6);
});

// 闊葉簇
export const leafTex = seed => canvas(512, 512, (g, W, H) => {
  const R = rng(seed); g.lineCap = 'round';
  const leaf = (x, y, a, l) => {
    const v = R(), warm = R() < .16; g.save(); g.translate(x, y); g.rotate(a); g.scale(1, lerp(.45, 1, R()));
    g.fillStyle = warm ? col(lerp(120, 190, v), lerp(96, 140, v), 44) : col(lerp(44, 128, v * v), lerp(64, 146, v), lerp(26, 60, v));
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, -l * .42, l, 0); g.quadraticCurveTo(l * .5, l * .42, 0, 0); g.fill();
    g.strokeStyle = 'rgba(255,255,220,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * .9, 0); g.stroke(); g.restore();
  };
  const br = (x, y, a, L, d) => {
    const x1 = x + Math.cos(a) * L, y1 = y + Math.sin(a) * L; g.strokeStyle = col(66, 50, 38); g.lineWidth = Math.max(1, L * .025); g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
    if (d < 3) for (let i = 0; i < 5; i++) { const t = lerp(.3, 1, R()); br(lerp(x, x1, t), lerp(y, y1, t), a + lerp(-1.1, 1.1, R()), L * lerp(.42, .68, R()), d + 1); }
    if (d > 0) for (let i = 0; i < 6; i++) { const t = R(); leaf(lerp(x, x1, t), lerp(y, y1, t), a + lerp(-1.4, 1.4, R()), lerp(15, 30, R())); }
  };
  for (let i = 0; i < 5; i++) br(W / 2, H - 6, -Math.PI / 2 + lerp(-.75, .75, i / 4), lerp(150, 200, R()), 0);
});

export const grassTex = seed => canvas(512, 256, (g, W, H) => {
  const R = rng(seed); g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = W / 2 + (R() + R() - 1) * W * .36, lean = (x - W / 2) * .35 + lerp(-50, 50, R()), h = lerp(70, 238, R()) * lerp(.6, 1.05, R()), v = R(), dry = R() < .55;
    const w = lerp(1.0, 2.6, R()), c = dry ? [lerp(110, 205, v), lerp(88, 172, v), lerp(48, 104, v)] : [lerp(50, 118, v), lerp(66, 138, v), lerp(26, 58, v)];
    const gr = g.createLinearGradient(0, H, 0, H - h); gr.addColorStop(0, col(c[0] * .3, c[1] * .3, c[2] * .3)); gr.addColorStop(.6, col(...c)); gr.addColorStop(1, col(c[0] * 1.1, c[1] * 1.05, c[2]));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, H); g.quadraticCurveTo(x, H - h * .6, x + lean, H - h); g.quadraticCurveTo(x + w * 1.2, H - h * .55, x + w, H); g.fill();
    if (dry && R() < .2) { g.fillStyle = col(150, 118, 74); for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(x + lean * (1 - k * .02) + lerp(-3, 3, R()), H - h + k * 3.5, 2, 3.4, 0, 0, 7); g.fill(); } }
  }
});

// 蕨
export const fernTex = seed => canvas(256, 512, (g, W, H) => {
  const R = rng(seed);
  for (let i = 0; i < 34; i++) {
    const t = i / 34, y = lerp(H - 40, 12, t), L = 118 * Math.sin(Math.PI * Math.pow(1 - t, .8) * .92 + .05);
    for (const s of [-1, 1]) { const a = -.35; for (let k = 0; k < L / 5; k++) { const q = k * 5 / L, v = R(); g.fillStyle = col(lerp(104, 168, v), lerp(82, 134, v), lerp(40, 66, v)); g.beginPath(); g.ellipse(W / 2 + s * k * 5, y + a * k * 5 * .6, 5, 8 * (1 - q) + 2, 0, 0, 7); g.fill(); } }
  }
  g.strokeStyle = col(110, 70, 36); g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 10); g.stroke();
});

export const wireTex = () => canvas(256, 256, (g, W, H) => {
  g.strokeStyle = 'rgba(120,124,122,1)'; const ys = [10, 70, 118, 158, 194, 226]; g.lineWidth = 2.6; for (const y of ys) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.lineWidth = 1.8; for (let x = 16; x < W; x += 32) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x, 226); g.stroke(); }
});
