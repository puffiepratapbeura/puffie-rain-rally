// 自駕配速測試（獎牌時間的依據）：node tools/pace.mjs <賽段 0-2>
import {buildTrack,STAGES} from '../src/track.js'; import {createCar,autopilot} from '../src/car.js';
const st=STAGES[+process.argv[2]],t=buildTrack(st),o=[];
for(const sk of [0.7,0.9,1.05,1.2]){const c=createCar(t);c.place(t.start);let T=0,mx=0,m=0,off=0;while(c.s<t.finish&&T<230&&off<600){c.step(1/120,autopilot(c,t,sk));T+=1/120;mx=Math.max(mx,c.u);m=Math.max(m,Math.abs(c.d));if(Math.abs(c.d)>3.4)off++}
o.push([st.id,'skill',sk,c.s>=t.finish?'OK':'FAIL@'+(c.s|0),'T',T.toFixed(1),'vmax',(mx*3.6)|0,'maxd',m.toFixed(1),'offs',(off/120).toFixed(1)].join(' '))}
console.log(o.join('\n'))
