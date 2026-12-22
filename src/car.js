// 車輛動力學：單軌模型 + 非線性輪胎 + 摩擦圓，四輪驅動。固定 120 Hz。
import { clamp, lerp, damp, noise2, smooth } from './math.js';
const M = 1210, IZ = 1650, A = 1.18, B = 1.28, G = 9.81, WR = 0.31;
const GEAR = [0, 13.2, 9.3, 6.95, 5.45, 4.4, 3.65], IDLE = 1400, RED = 7600;
const torque = r => 440 * (0.55 + 0.45 * smooth(1500, 3800, r)) * (1 - 0.35 * smooth(6000, 8200, r));

// 最大前輪轉角：剛好略超過該車速的抓地極限，鍵盤按到底也不會瞬間打滑
export const maxSteer = v => Math.min(0.56, 2.46 * 10.5 / Math.max(v * v, 1) + 0.055);

export function createCar(track) {
  const c = {
    x: 0, y: 0, z: 0, psi: 0, u: 0, v: 0, r: 0, vy: 0, steer: 0, gear: 1, rpm: IDLE, throttle: 0, brake: 0, hand: 0,
    pitch: 0, roll: 0, pv: 0, rv: 0, s: 0, d: 0, i: 0, slip: 0, surface: 0, shiftT: 0, shiftCount: 0, hit: 0, hits: 0, bump: 0, air: 0, land: 0, heave: 0, hv: 0, ax: 0, ay: 0,
  };
  c.place = s => {
    const p = track.at(s); Object.assign(c, { x: p.x, z: p.z, psi: p.psi, u: 0, v: 0, r: 0, vy: 0, steer: 0, gear: 1, rpm: IDLE, throttle: 0, pitch: 0, roll: 0, pv: 0, rv: 0, heave: 0, hv: 0, shiftT: 0, air: 0 });
    const q = track.near(c.x, c.z, Math.round(s / 2)); c.i = q.i; c.s = q.s; c.d = q.d; c.y = track.height(c.x, c.z, q);
    const g = ground(); c.pitch = g.pitch; c.roll = g.roll;
  };
  function ground() {
    const fx = -Math.sin(c.psi), fz = -Math.cos(c.psi), lx = -Math.cos(c.psi), lz = Math.sin(c.psi);
    const h = (a, b) => { const px = c.x + fx * a + lx * b, pz = c.z + fz * a + lz * b; return track.height(px, pz, track.near(px, pz, c.i, 5)); };
    const f = (h(1.2, .7) + h(1.2, -.7)) / 2, b = (h(-1.2, .7) + h(-1.2, -.7)) / 2, l = (h(1.2, .7) + h(-1.2, .7)) / 2, r = (h(1.2, -.7) + h(-1.2, -.7)) / 2;
    return { y: (f + b) / 2, pitch: Math.atan((f - b) / 2.4), roll: Math.atan((l - r) / 1.4) };  // roll>0：左側較高（右傾）
  }
  c.step = (dt, inp, trunks) => {
    const q = track.near(c.x, c.z, c.i, 8); c.i = q.i; c.s = q.s; c.d = q.d;
    const ad = Math.abs(q.d), g = ground();
    c.surface = ad < 3.05 ? 0 : ad < 4.0 ? 1 : 2;
    const wet = track.st.rain, mu = lerp(lerp(1.06 - 0.06 * wet, 0.78, smooth(2.9, 3.4, ad)), 0.56, smooth(3.9, 4.8, ad));
    const speed = Math.hypot(c.u, c.v);
    // 垂直方向
    c.vy -= G * dt; c.y += c.vy * dt;
    const gy = g.y, gv = (gy - (c.gy ?? gy)) / dt; c.gy = gy;
    if (c.y <= gy + 0.004) {
      if (c.air > 0.12) c.land = clamp(-c.vy + gv, 0, 8);
      c.y = gy; c.vy = Math.max(c.vy, clamp(gv, -12, 12)); c.air = 0;
    } else c.air += dt;
    const grip = c.air > 0.05 ? 0.05 : 1;
    // 轉向：高速收斂轉角，並依側滑角給少量反打輔助
    const beta = speed > 4 ? Math.atan2(c.v, Math.abs(c.u)) : 0;
    const max = maxSteer(speed);
    const target = clamp(inp.steer * max + (c.u > 6 ? Math.sign(beta) * Math.max(0, Math.abs(beta) - 0.075) * 0.8 : 0), -0.6, 0.6);
    c.steer = damp(c.steer, target, inp.analog ? 14 : inp.steer ? 7 : 12, dt);
    c.throttle = damp(c.throttle, inp.gas, 12, dt); c.brake = damp(c.brake, inp.brake, 14, dt); c.hand = inp.hand;
    // 引擎與自排序列變速箱
    const reverse = c.gear < 0;
    if (!reverse && inp.brake > 0.5 && inp.gas < 0.1 && c.u < 0.6 && c.u > -1) { c.gear = -1; }
    else if (reverse && (inp.gas > 0.1) ) c.gear = 1;
    const ratio = c.gear < 0 ? 13 : GEAR[c.gear];
    const wheelRpm = Math.abs(c.u) / WR * ratio * 9.549;
    const spin = c.gear === 1 ? 2600 * c.throttle * (1 - smooth(0, 9, c.u)) : 0;
    c.rpm = damp(c.rpm, clamp(Math.max(wheelRpm, IDLE) + spin, IDLE, RED + 250), 22, dt);
    c.shiftT -= dt;
    if (c.gear > 0 && c.shiftT <= -0.18) {
      if (wheelRpm > 7050 && c.gear < 6) { c.gear++; c.shiftT = 0.09; c.shiftCount++; }
      else if (c.gear > 1 && Math.abs(c.u) / WR * GEAR[c.gear - 1] * 9.549 < (c.brake > .3 ? 6300 : 5300)) { c.gear--; c.shiftT = 0.07; c.shiftCount++; }
    }
    let drive = 0, braking = 0;
    if (c.shiftT <= 0) {
      if (c.gear < 0) drive = -Math.min(1, inp.brake) * 5200 * (1 - smooth(5, 9, -c.u));
      else { drive = c.throttle * torque(c.rpm) * ratio / WR * 0.86; if (wheelRpm > RED) drive = 0; drive -= (1 - c.throttle) * 55 * ratio * smooth(2, 8, c.u); }
    }
    if (c.gear > 0) braking = c.brake * 15500;
    else if (inp.gas > 0.1) braking = 9000;
    if (inp.hold) braking = 20000;
    const load = clamp(c.ax * M * 0.5 / (A + B), -2600, 2600);
    const Nf = (M * G * B / (A + B) - load) * grip, Nr = (M * G * A / (A + B) + load) * grip;
    const dirU = clamp(c.u * 2, -1, 1);
    let Fxf = drive * 0.42 - braking * 0.62 * dirU, Fxr = drive * 0.58 - braking * 0.38 * dirU;
    if (c.hand) Fxr = -mu * Nr * 0.75 * dirU;
    const Ff = mu * Nf + 1, Fr = mu * Nr + 1;
    c.wheelspin = Math.max(0, Math.abs(Fxf + Fxr) / (Ff + Fr) - 0.85);
    const den = Math.max(Math.abs(c.u), 2.5);
    const af = c.steer * (c.u >= 0 ? 1 : -1) - Math.atan2(c.v + A * c.r, den), ar = -Math.atan2(c.v - B * c.r, den);
    const mf = a => Math.sin(1.42 * Math.atan(9.5 * a));
    // 循跡／ABS 輔助：側向用掉越多抓地力，縱向就留越少；手煞車不受限
    const capF = Ff * lerp(.94, .42, Math.abs(mf(af))), capR = Fr * (c.hand ? .96 : lerp(.92, .36, Math.abs(mf(ar))));
    Fxf = clamp(Fxf, -capF, capF); Fxr = clamp(Fxr, -capR, capR);
    const Fyf = Ff * mf(af) * Math.sqrt(Math.max(0.2, 1 - (Fxf / Ff) ** 2));
    const Fyr = Fr * mf(ar) * Math.sqrt(Math.max(0.2, 1 - (Fxr / Fr) ** 2)) * (c.hand ? 0.42 : 1.06);
    const roll = c.surface === 2 ? 1500 : c.surface === 1 ? 420 : 170;
    const drag = 0.62 * c.u * Math.abs(c.u) + roll * clamp(c.u, -1, 1);
    const cs = Math.cos(c.steer), ss = Math.sin(c.steer);
    let au = (Fxr + Fxf * cs - Fyf * ss - drag) / M, av = (Fyf * cs + Fyr + Fxf * ss) / M;
    c.ax = damp(c.ax, au, 9, dt); c.ay = damp(c.ay, av, 9, dt);
    au -= G * Math.sin(g.pitch) * grip; av -= G * Math.sin(g.roll) * grip;
    if (inp.hold) { c.u = c.v = c.r = 0; }
    else {
      c.u += (au + c.v * c.r) * dt; c.v += (av - c.u * c.r) * dt;
      c.r += ((A * (Fyf * cs + Fxf * ss) - B * Fyr) / IZ - c.r * 0.55 - (c.hand || speed < 6 ? 0 : 3.2 * (c.r - clamp(c.u * Math.tan(c.steer) / (A + B), -mu * 9 / speed, mu * 9 / speed)) * smooth(.04, .16, Math.abs(beta)))) * dt;
    }
    if (speed < 4) { // 低速時用運動學，避免輪胎模型抖動
      const w = 1 - smooth(1.5, 4, speed), k = 1 - Math.exp(-14 * dt * w);
      c.r = lerp(c.r, c.u * Math.tan(c.steer) / (A + B), k); c.v = lerp(c.v, c.r * B, k);
      if (Math.abs(c.u) < 0.12 && Math.abs(drive) < 10) c.u = 0;
    }
    c.slip = Math.abs(beta) * smooth(4, 12, speed) + (c.hand ? 0.2 : 0);
    const sp = Math.sin(c.psi), cp = Math.cos(c.psi);
    let vx = -sp * c.u - cp * c.v, vz = -cp * c.u + sp * c.v;
    c.x += vx * dt; c.z += vz * dt; c.psi += c.r * dt;
    // 樹幹與石頭碰撞：前後兩個圓
    c.hit = 0;
    if (trunks && ad > 3.6) for (const o of [1.15, -1.15]) {
      const px = c.x - Math.sin(c.psi) * o, pz = c.z - Math.cos(c.psi) * o;
      for (let k = 0; k < trunks.length; k += 3) {
        const dx = px - trunks[k], dz = pz - trunks[k + 1], R = 0.86 + trunks[k + 2], dd = dx * dx + dz * dz;
        if (dd < R * R) {
          const l = Math.sqrt(dd) || 1, nx = dx / l, nz = dz / l; c.x += nx * (R - l); c.z += nz * (R - l);
          vx = -Math.sin(c.psi) * c.u - Math.cos(c.psi) * c.v; vz = -Math.cos(c.psi) * c.u + Math.sin(c.psi) * c.v;
          const vn = vx * nx + vz * nz;
          if (vn < 0) {
            c.hit = Math.max(c.hit, -vn); vx = (vx - 1.25 * vn * nx) * .86; vz = (vz - 1.25 * vn * nz) * .86;
            c.r += clamp((nx * Math.cos(c.psi) - nz * Math.sin(c.psi)) * vn * o * 0.06, -1.5, 1.5);
            const S = Math.sin(c.psi), C = Math.cos(c.psi); c.u = -S * vx - C * vz; c.v = -C * vx + S * vz;
          }
        }
      }
    }
    if (ad > 44) { const back = Math.sign(q.d), rx = Math.cos(q.psi), rz = -Math.sin(q.psi); c.x -= back * rx * .05; c.z -= back * rz * .05; c.u *= .985; c.v *= .985; }
    // 車身姿態
    const rough = c.surface === 2 ? 1 : c.surface === 1 ? 0.45 : 0.16;
    const w = c.s * 0.9; c.bump = rough * noise2(w * 1.7, 3) * clamp(speed / 18);
    const tp = (c.air > .05 ? c.pitch - .1 * dt : g.pitch) + c.ax * 0.0062 + c.bump * 0.012, tr = g.roll + c.ay * 0.0085 + rough * noise2(w, 40) * 0.016 * clamp(speed / 18);
    c.pv += ((tp - c.pitch) * 190 - c.pv * 17) * dt; c.pitch += c.pv * dt;
    c.rv += ((tr - c.roll) * 170 - c.rv * 16) * dt; c.roll += c.rv * dt;
    c.hv += ((c.bump * 0.035 - c.heave) * 420 - c.hv * 22) * dt - c.land * 0.09; c.heave = clamp(c.heave + c.hv * dt, -.12, .1);
    c.speed = speed; c.grade = g;
  };
  return c;
}

// 自動駕駛：首頁展示與測試用
export function autopilot(car, track, skill = 1) {
  const sp = Math.max(car.u, 0), look = 6 + sp * 0.48, p = track.at(car.s + look);
  const k2 = track.at(car.s + look + 8).k, off = clamp(-k2 * 40, -1.0, 1.0);
  const tx = p.x + Math.cos(p.psi) * -off, tz = p.z - Math.sin(p.psi) * -off;
  const dx = tx - car.x, dz = tz - car.z;
  let e = Math.atan2(-dx, -dz) - car.psi; e = Math.atan2(Math.sin(e), Math.cos(e));
  const max = maxSteer(sp);
  let vt = 60;
  for (let a = 0; a < 130; a += 5) { const k = Math.abs(track.at(car.s + a).k); const vc = Math.sqrt(7.2 * skill / Math.max(k, 0.0012)); vt = Math.min(vt, Math.sqrt(vc * vc + 2 * 5.6 * skill * Math.max(0, a - 6))); }
  return { steer: clamp((2 * 2.46 * Math.sin(e) / look * 1.5 + p.k * sp * sp * 0.0016 + (car.d - off * .5) * 0.006 - (car.r - p.k * sp) * 0.02) / max, -1, 1), gas: sp < vt ? clamp((vt - sp) * .5) : 0, brake: sp > vt + 1 ? clamp((sp - vt) * 0.2) : 0, hand: 0, analog: true };
}
