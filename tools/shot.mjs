// 截圖：node tools/shot.mjs <前綴> '<JSON 步驟>'，步驟 = [{n:名稱, js:執行內容, wait:毫秒}]
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
const req = createRequire(path.resolve('../freeride-descent-host/package.json')); const { chromium } = req('playwright');
const [pre, steps, url = 'http://127.0.0.1:5180/', vp = '1600x900'] = process.argv.slice(2), [w, h] = vp.split('x').map(Number); fs.mkdirSync('.shots', { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: w, height: h } }); const errs = [];
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && errs.length < 6) errs.push(m.text().slice(0, 1400)); }); p.on('pageerror', e => errs.push('PAGE ' + e.stack?.slice(0, 600)));
try { const t0 = Date.now(); await p.goto(url); await p.waitForFunction('window.__rl', null, { timeout: 40000 }); console.log('load', Date.now() - t0, 'ms'); for (const s of JSON.parse(steps)) { const r = s.js ? await p.evaluate(s.js) : null; await p.waitForTimeout(s.wait ?? 300); if (s.n) await p.screenshot({ path: `.shots/${pre}-${s.n}.jpg`, type: 'jpeg', quality: 88 }); if (r != null) console.log(s.n || '', JSON.stringify(r)); } } catch (e) { console.log('FAIL', e.message.slice(0, 300)); }
console.log(errs.join('\n---\n')); await b.close();
