import { clamp } from './math.js';
export function createInput(on) {
  const k = {}, touch = { steer: 0, gas: 0, brake: 0, hand: 0, used: false }; let pb = [];
  const map = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'g', KeyW: 'g', ArrowDown: 'b', KeyS: 'b', Space: 'h' };
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const m = map[e.code]; if (m) { k[m] = 1; if (!(e.target instanceof HTMLButtonElement) ) e.preventDefault(); } if (!e.repeat) on(e.code, e); });
  addEventListener('keyup', e => { const m = map[e.code]; if (m) k[m] = 0; }); addEventListener('blur', () => { for (const q in k) k[q] = 0; on('blur'); });
  document.querySelectorAll('[data-t]').forEach(b => { const t = b.dataset.t, s = v => e => { e.preventDefault(); touch.used = true; if (t === 'l') touch.steer = -v; else if (t === 'r') touch.steer = v; else touch[t] = v; }; b.addEventListener('pointerdown', s(1)); ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, s(0))); });
  return () => {
    let steer = (k.l ? 1 : 0) - (k.r ? 1 : 0) - touch.steer, gas = Math.max(k.g || 0, touch.gas), brake = Math.max(k.b || 0, touch.brake), hand = k.h || touch.hand ? 1 : 0, analog = false;
    const p = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected && q.mapping === 'standard');
    if (p) { const x = p.axes[0], a = Math.abs(x) < .08 ? 0 : (x - Math.sign(x) * .08) / .92; if (a) { steer = -Math.sign(a) * Math.pow(Math.abs(a), 1.4); analog = true; } gas = Math.max(gas, p.buttons[7].value); brake = Math.max(brake, p.buttons[6].value); hand = hand || p.buttons[0].pressed ? 1 : 0; [[9, 'Escape'], [3, 'KeyC'], [8, 'KeyR']].forEach(([i, c]) => { const d = p.buttons[i]?.pressed; if (d && !pb[i]) on(c); pb[i] = d; }); }
    return { steer: clamp(steer, -1, 1), gas, brake, hand, analog };
  };
}
