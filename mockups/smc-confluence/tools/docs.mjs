/*
 * node mockups/smc-confluence/tools/docs.mjs : SMC Confluence as the app itself draws it (src/), at real moments of February – May 2026 (.data/moments.json) → docs/pip-smc-confluence.png.
 * The list by touch is the app's own too (src/ui/smcCard.js), at the moment of the 10/10.
 */
import fs from 'node:fs'; import { page } from './server.mjs'; import { AT, listAt } from './list.mjs';
const F = '/mockups/smc-confluence/.data/fonts/node_modules/@fontsource/', face = (dir, file, w, n) => `@font-face{font-family:${n};font-weight:${w};src:url(${F}${dir}/files/${file})}`, list = listAt(AT.ten);
const html = `<!doctype html><html lang="bn"><meta charset="utf-8"><style>${[400, 600, 700].map((w) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${w}-normal.woff2`, w, 'NB') + face('inter', `inter-latin-${w}-normal.woff2`, w, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0f16;color:#e8edf7;font:16px/1.5 IN,NB,sans-serif}#s{padding:26px;width:1280px}figure{margin:0}figcaption{margin:0 0 6px;color:#aab4c6;font-size:15px}b{color:#fff}canvas{display:block;width:100%;border-radius:10px}.g{display:grid;gap:18px;margin-bottom:22px}
.list{position:relative;border:1px solid #242a36;border-radius:12px;overflow:hidden}.list .smc-card{position:static;overflow:visible}h2,h3{margin:0}</style><div id="s"></div>
<script type="module">import * as S from '/mockups/smc-confluence/lib/scene.js'; import { smcList, SmcCard } from '/src/ui/smcCard.js'; await S.start(); const s = document.getElementById('s'), el = (t, h, k) => { const e = document.createElement(t); if (h) e.innerHTML = h; if (k) e.className = k; return e; };
const fig = (t, draw) => { const f = el('figure', '<figcaption>' + t + '</figcaption>'), cv = el('canvas'); draw(cv); f.append(cv); return f; }, grid = (cols, align, ...x) => { const g = el('div', '', 'g'); g.style.gridTemplateColumns = cols; g.style.alignItems = align; g.append(...x); return g; }, near = (id, at, w, h) => (cv) => S.part(cv, id, 'APP', 'wide', { at, w, h, z: 4 });
new SmcCard({ el: el('div'), touch: el('div') }); // (brings its styles)
window.docs = () => { const { a, features } = ${JSON.stringify(list)}, panel = el('div', '', 'list'), card = el('section', '', 'smc-card'); card.append(...smcList(a, features)); panel.append(card);
  s.append(grid('1fr 1fr', 'start', fig('<b>ভাসমান উইন্ডো, 10/10:</b> ফলক চার্টের বাঁয়ে নিচে, বাকি সব তার নিচের ফাঁকে ও বাঁয়ের ফিতায়', (c) => S.paint(c, 'ten', 'APP')), fig('<b>সাধারণ সময় (NO TRADE):</b> চার্টে কিছু নেই, শুধু ফিতায় 2/10 ও 51%', (c) => S.paint(c, 'none', 'APP'))),
    grid('1fr 1fr', 'start', fig('<b>নতুন সংকেত:</b> বাঁয়ে দুই % ও 9/10; ফলক; নিচে দশ ঘর (খালিটির নাম TIME)', near('ssell', [0, 0.594], 9.4, 2)), fig('<b>একই সারির ডান মাথা:</b> ✕ বাতিলের দাম, ◎ লক্ষ্যের দাম; ওপরে Zone-এর বন্ধনী', near('ssell', [1, 0.594], 9.4, 2)),
      fig('<b>ARMED:</b> 7 স্তর হয়েছে, M1 ঘোরার অপেক্ষা', near('armed', [0, 0.594], 9.4, 2)), fig('<b>RUNNING:</b> সংকেত চলছে, ফলক নেই; ম্লান লেখা ফাঁকে', near('run', [0, 0.594], 9.4, 2))),
    grid('390px 1fr', 'start', fig('<b>পেজের চার্ট:</b> জায়গা বেশি, তাই দশ স্তরের নামই থাকে', (c) => S.paint(c, 'sbuy', 'APP', 'board')), (() => { const f = el('figure', '<figcaption><b>পেজের চার্টে SMC-র অংশে টোকা দিলে</b> (10/10-এর মুহূর্ত; নিচে আরও আছে ৫৩টি ফিচার)</figcaption>'); panel.style.height = '588px'; f.append(panel); return f; })())); };
window.ready = true;</script>`;
const { pg, close } = await page(html, { viewport: { width: 1330, height: 900 }, deviceScaleFactor: 1.5 }); await pg.evaluate(() => window.docs()); const to = process.argv[2] ?? new URL('../../../docs/pip-smc-confluence.png', import.meta.url).pathname; await pg.locator('#s').screenshot({ path: to }); console.log(to, fs.statSync(to).size); await close();
