/* Every picture of the mockups: node tools/pictures.mjs <folder with @fontsource/{noto-sans-bengali,inter}> → png/. The app's own drawing (src/ui/pipDraw.js) on real candles, only the last line changed. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { page, css, ROOT } from './server.mjs';
import { ABOUT, BEST } from '../lib/about.mjs';
const fonts = process.argv[2], W = 1400, IDS = ['bull', 'bear', 'evenMuch', 'evenLittle', 'failedBos', 'failedChoch', 'whipsaw', 'noData'], png = (f) => path.join(ROOT, 'png', f);
const cv = (o, w) => `<canvas data-o='${JSON.stringify(o)}' style="width:${w}px"></canvas>`, cell = (o, w) => `<div><p class="of" data-m="${o.m}"></p>${cv(o, w)}</div>`;
const client = `import { start, moments, paint, foot } from '/mockups/smc-score/lib/scene.js'; await start();
for (const el of document.querySelectorAll('canvas[data-o]')) { const { m, d, full, ...o } = JSON.parse(el.dataset.o); (full ? paint : foot)(el, moments[m], d, o); }
for (const el of document.querySelectorAll('[data-m]')) { const m = moments[el.dataset.m], s = m.score; el.innerHTML = '<b>' + m.say + '</b> · ' + m.at.slice(5, 16).replace('T', ' ') + ' UTC · ' + (s.bullPct == null ? 'স্কোর নেই, তাই —' : '▼ ' + s.bearPct + '% ▲ ' + s.bullPct + '% · Strength ' + s.strength.toFixed(0)); }
window.full = (m, d, o) => { const el = document.createElement('canvas'); paint(el, moments[m], d, o); return el.toDataURL(); }; await new Promise((r) => setTimeout(r, 150)); window.ready = true;`;
const wrap = (body) => `<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css(W)}.box{background:#15171d;border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:16px 18px;margin:0 0 6px}.box p{margin:0 0 4px}.g{color:#7fe0b5}.b{color:#ffb3bd}</style><body>${body}<script type="module">${client}</script></body></html>`;
const one = (d) => { const A = ABOUT[d]; return wrap(`<h1>${d} · ${NAME[d]}${d === BEST ? ' (আমার সুপারিশ)' : ''}</h1><p class="sub">${A.idea}</p><div class="box">${A.good.map((x) => `<p class="g">+ ${x}</p>`).join('')}${A.bad.map((x) => `<p class="b">− ${x}</p>`).join('')}</div>
<h2>চওড়া ছবি (1280×862), নিচের অংশ, আটটি অবস্থা</h2><div class="grid" style="grid-template-columns:repeat(2,1fr)">${IDS.map((m) => cell({ m, d, size: 'wide', css: 300, lines: 1.86 }, 663)).join('')}</div>
<h2>ফোনের লম্বা ছবি (720×1280), নিচের অংশ, আটটি অবস্থা</h2><div class="grid" style="grid-template-columns:repeat(2,1fr)">${IDS.map((m) => cell({ m, d, size: 'tall', css: 260, lines: 2.62 }, 663)).join('')}</div>
<h2>পুরো PiP</h2><div class="row"><div><p class="of">1280×862</p>${cv({ m: 'failedBos', d, full: 1, size: 'wide' }, 880)}</div><div><p class="of">720×1280</p>${cv({ m: 'failedBos', d, full: 1, size: 'tall', css: 260 }, 430)}</div></div>
<h2>ফোনের আসল মাপ (এই ছবি 50%-এ দেখলে)</h2><div class="row"><div><p class="of">300 px জানালা</p>${cv({ m: 'bull', d, full: 1, size: 'wide', css: 300 }, 300)}</div><div><p class="of">200 px জানালা</p>${cv({ m: 'bull', d, full: 1, size: 'wide', css: 200 }, 200)}</div><div><p class="of">লম্বা, 260 px</p>${cv({ m: 'bull', d, full: 1, size: 'tall', css: 260 }, 260)}</div><div><p class="of">লম্বা, 200 px</p>${cv({ m: 'bull', d, full: 1, size: 'tall', css: 200 }, 200)}</div></div>`); };
const NAME = { A: 'ভরা কার্ড', B: 'টানাটানির বার', C: 'স্তূপ', D: 'বড় বিজয়ী', E: 'দুই কার্ড + প্রমাণের বার' };
const compare = () => { const ids = ['bull', 'evenMuch', 'evenLittle', 'failedChoch'], rows = [[null, 'এখন যা আছে'], ...Object.keys(ABOUT).map((d) => [d, `${d} · ${NAME[d]}${d === BEST ? ' (সুপারিশ)' : ''}`])];
  return wrap(`<h1>পাঁচটি নকশা পাশাপাশি</h1><p class="sub">আসল BTC/USDT candle, অ্যাপের নিজের আঁকার কোড, শুধু শেষ লাইনটি বদলানো। % এসেছে প্রস্তাবিত স্কোর থেকে।</p><h2>চওড়া ছবি</h2><div class="grid" style="grid-template-columns:repeat(2,1fr)">${['evenMuch', 'evenLittle'].map((m) => `<p class="of" data-m="${m}"></p>`).join('')}${rows.map(([d, n]) => ['evenMuch', 'evenLittle'].map((m) => `<div><p class="of">${n}</p>${cv({ m, d, size: 'wide', css: 300, lines: 0.92 }, 663)}</div>`).join('')).join('')}</div>
<div class="grid" style="grid-template-columns:repeat(2,1fr);margin-top:22px">${['bull', 'failedChoch'].map((m) => `<p class="of" data-m="${m}"></p>`).join('')}${rows.map(([d, n]) => ['bull', 'failedChoch'].map((m) => `<div><p class="of">${n}</p>${cv({ m, d, size: 'wide', css: 300, lines: 0.92 }, 663)}</div>`).join('')).join('')}</div>
<h2>ফোনের লম্বা ছবি</h2><div class="grid" style="grid-template-columns:repeat(2,1fr)">${['bull', 'evenLittle'].map((m) => `<p class="of" data-m="${m}"></p>`).join('')}${rows.map(([d, n]) => ['bull', 'evenLittle'].map((m) => `<div><p class="of">${n}</p>${cv({ m, d, size: 'tall', css: 260, lines: 1.72 }, 663)}</div>`).join('')).join('')}</div>`); void ids; };
const shoot = async (html, file) => { const p = await page(html, { fonts, viewport: { width: W, height: 700 }, deviceScaleFactor: 2 }); await p.page.screenshot({ path: file, fullPage: true }); await p.close(); };
fs.mkdirSync(png('full'), { recursive: true });
await Promise.all([...Object.keys(ABOUT).map((d) => shoot(one(d), png(`${d}.png`))), shoot(compare(), png('compare.png'))]);
const p = await page(wrap(''), { fonts }), save = async (m, d, o, f) => fs.writeFileSync(png(`full/${f}.png`), Buffer.from((await p.page.evaluate(([a, b, c]) => window.full(a, b, c), [m, d, o])).split(',')[1], 'base64'));
for (const d of Object.keys(ABOUT)) { await save('failedBos', d, { size: 'wide', css: 300 }, `${d}-1280x862`); await save('failedBos', d, { size: 'tall', css: 260 }, `${d}-720x1280`); }
await save('failedBos', null, { size: 'wide', css: 300 }, 'now-1280x862'); await save('failedBos', null, { size: 'tall', css: 260 }, 'now-720x1280'); await p.close();
const small = path.join(ROOT, '../flow-force/tools/small.py'), all = [...['A', 'B', 'C', 'D', 'E', 'compare'].map((x) => `${x}.png`), ...fs.readdirSync(png('full')).map((x) => `full/${x}`)].map(png);
for (const f of all) execFileSync('python3', [small, f]); console.log(all.map((f) => `${path.relative(ROOT, f)} ${(fs.statSync(f).size / 1024).toFixed(0)} kB`).join('\n'));
