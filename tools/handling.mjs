// 手感測試：模擬只有「按／不按」且有 0.15 秒反應延遲的鍵盤玩家。node tools/handling.mjs <賽段 0-2>
import { buildTrack, STAGES } from '../src/track.js'; import { createCar, autopilot } from '../src/car.js';
const st = STAGES[+process.argv[2]], t = buildTrack(st);
for (const sk of [.6, .75, .85]) { const c = createCar(t); c.place(t.start); let T = 0, off = 0, outs = 0, md = 0, q = [], cur = { steer: 0, gas: 0, brake: 0, hand: 0 }, i = 0;
  while (c.s < t.finish && T < 260) { if (i++ % 6 === 0) { const L = .15, p = { ...c, x: c.x - Math.sin(c.psi) * c.u * L, z: c.z - Math.cos(c.psi) * c.u * L, psi: c.psi + c.r * L, s: c.s + c.u * L }, a = autopilot(p, t, sk); q.push({ steer: Math.abs(a.steer) > .3 ? Math.sign(a.steer) : 0, gas: a.gas > .3 ? 1 : 0, brake: a.brake > .3 ? 1 : 0, hand: 0 }); if (q.length > 3) cur = q.shift(); } c.step(1 / 120, cur); T += 1 / 120; md = Math.max(md, Math.abs(c.d)); if (Math.abs(c.d) > 3.6) off += 1 / 120; if (Math.abs(c.d) > 9) { outs++; const s = c.s; c.place(s); T += 3; } }
  console.log(st.id, 'skill', sk, c.s >= t.finish ? '完賽' : '未完賽', T.toFixed(1), 's 最大偏移', md.toFixed(1), 'm 出界', off.toFixed(1), 's 衝出', outs, '次'); }
