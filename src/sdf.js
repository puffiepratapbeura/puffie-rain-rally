// 有號距離場 → 網格（surface nets）。用來做手套、安全帽、身體這類有機形體。
import * as THREE from 'three';
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, a, b, c) => { x -= cx; y -= cy; z -= cz; const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / a / a, y / b / b, z / c / c); return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
export const cap = (x, y, z, a, b, r, r2 = r) => { const ax = x - a[0], ay = y - a[1], az = z - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]; const t = Math.min(1, Math.max(0, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(ax - bx * t, ay - by * t, az - bz * t) - (r + (r2 - r) * t); };
export const rbox = (x, y, z, cx, cy, cz, hx, hy, hz, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };

export function meshSDF(f, lo, hi, cell, color) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[id(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const idx = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], C = [], UV = [], I = [];
  const c8 = []; for (let c = 0; c < 8; c++) c8.push([c & 1, (c >> 1) & 1, c >> 2]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = c8.map(o => V[id(i + o[0], j + o[1], k + o[2])]); let m = 0; v.forEach((q, c) => { if (q < 0) m |= 1 << c; }); if (!m || m === 255) continue;
    let s = [0, 0, 0], ct = 0; for (let a = 0; a < 8; a++) for (const b of [a | 1, a | 2, a | 4]) if (b !== a && (v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); for (let q = 0; q < 3; q++) s[q] += c8[a][q] + (c8[b][q] - c8[a][q]) * t; ct++; }
    const p = [lo[0] + (i + s[0] / ct) * cell, lo[1] + (j + s[1] / ct) * cell, lo[2] + (k + s[2] / ct) * cell], e = cell * .4;
    const g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1;
    idx[id(i, j, k)] = P.length / 3; P.push(...p); N.push(g[0] / l, g[1] / l, g[2] / l); UV.push((p[0] + p[2]) * 6, (p[1] + p[2] * .5) * 6); if (color) C.push(...color(p[0], p[1], p[2]));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[id(i, j, k)] < 0; const q = (p0, p1, p2, p3, fl) => { if (p0 < 0 || p1 < 0 || p2 < 0 || p3 < 0) return; fl ? I.push(p0, p1, p2, p0, p2, p3) : I.push(p0, p2, p1, p0, p3, p2); };
    if (a !== V[id(i + 1, j, k)] < 0) q(idx[id(i, j - 1, k - 1)], idx[id(i, j, k - 1)], idx[id(i, j, k)], idx[id(i, j - 1, k)], a);
    if (a !== V[id(i, j + 1, k)] < 0) q(idx[id(i - 1, j, k - 1)], idx[id(i - 1, j, k)], idx[id(i, j, k)], idx[id(i, j, k - 1)], a);
    if (a !== V[id(i, j, k + 1)] < 0) q(idx[id(i - 1, j - 1, k)], idx[id(i, j - 1, k)], idx[id(i, j, k)], idx[id(i - 1, j, k)], a);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
