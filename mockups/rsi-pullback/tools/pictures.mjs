/*
 * The mockups: png/0-before.png, png/A.png … E.png, png/compare.png, png/phone.png. Real candles, the app's own drawPip and ChartBoard; only the RSI line is another.
 *   node pictures.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> [before,A,…,compare,phone]
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from './server.mjs';
const fonts = path.join(process.argv[2], 'node_modules/@fontsource'), only = process.argv[3]?.split(','), face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = (w) => `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
${fs.readFileSync(path.join(ROOT, '../../styles.css'), 'utf8').split('\n').filter((l) => l.startsWith('.board')).join('\n')}
*{box-sizing:border-box}body{margin:0;background:#0b0c10;color:#eef0f4;font:15px/1.55 IN,NB,sans-serif;width:${w}px;padding:24px}
h1{font-size:23px;margin:0 0 4px}h2{font-size:16px;margin:0 0 8px;font-weight:600}.sub{color:#a3a9b6;font-size:14.5px;margin:0 0 18px;max-width:900px}
.card{background:#15171d;border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:16px;margin:0 0 16px}
.two{display:flex;gap:18px;align-items:flex-start}canvas{display:block;border-radius:8px}.phone{width:412px;height:600px;margin-bottom:-84px}
.g{display:grid;grid-template-columns:118px 1fr 1fr;gap:8px 14px;align-items:center}.g b{font-weight:600;font-size:14px;color:#c9ced9}.g i{font-style:normal;color:#8d94a3;font-size:13px}
.good::before{content:'+ ';color:#53d3a2;font-weight:700}.bad::before{content:'− ';color:#ff8a96;font-weight:700}p{margin:0 0 4px;font-size:14.5px;color:#c9ced9}.tag{display:inline-block;background:#1f6f54;color:#eafff6;border-radius:6px;padding:1px 9px;font-size:13px;margin-left:8px}`;
export const ABOUT = {
  A: ['চেনা ঘর', 'আজকের লাইনই, শুধু বাঁ পাশের ঘরে নতুন ইঞ্জিনের কথা। M1, M5, M15-এর RSI আগের মতোই আছে।', 'চোখ অভ্যস্ত, নতুন কিছু শিখতে হয় না; তিন টাইমফ্রেমের RSI থাকে।', 'কোন ধাপে আছি, সেটা শুধু লেখা পড়ে বুঝতে হয়।'],
  B: ['চার ধাপের পথ', 'SIDE → DIP → ENTRY → RUN: সেটআপ এখন কোন ধাপে, আলো জ্বলা বিন্দু দেখেই বোঝা যায়।', 'এক নজরে "কতদূর এগোল" দেখা যায়; বাতিল হলে পথে ✕ পড়ে।', 'M1 আর M15-এর RSI সংখ্যা থাকে না।'],
  C: ['RSI-র আঁকা রেখা', 'শেষ ৩০ candle-এ RSI 7-এর রেখা, মাঝে ৫০-এর দাগ। pullback অংশ হলুদ, এন্ট্রির জায়গায় ত্রিভুজ।', 'মোমেন্টাম নামা আর ফেরা চোখে দেখা যায়, পড়তে হয় না।', 'ছোট পর্দায় রেখা খুব নিচু; কেন এন্ট্রি আসছে না, সেটা বলে না।'],
  D: ['চার প্রশ্নের তালিকা', 'দিক মিলেছে (SIDE)? pullback হয়েছে (DIP)? জোর যথেষ্ট (POWER)? candle বন্ধ হয়েছে (CANDLE)? প্রতিটার পাশে ✓ বা ফাঁকা গোল।', 'এন্ট্রি কেন আসেনি, সেটা সাথে সাথে দেখা যায়; ইঞ্জিনের নিয়মের হুবহু ছবি।', 'সবচেয়ে বেশি লেখা; M1 আর M15-এর RSI সংখ্যা থাকে না।'],
  E: ['এক বড় কথা', 'পুরো লাইন জুড়ে একটাই কথা। কিছু করার না থাকলে চুপচাপ, এন্ট্রি নিশ্চিত হলে পুরো ঘর রঙে ভরে যায়।', 'দূর থেকে, খুব ছোট PiP-তেও পড়া যায়; ভুল পড়ার সুযোগ কম।', 'বিস্তারিত সবচেয়ে কম; M1, M15 আর ধাপ দেখা যায় না।'],
};
const STATES = [['waiting', 'অপেক্ষা', 'দিক মিলেছে, pullback নেই'], ['pullback', 'Pullback চলছে', 'এন্ট্রি এখনো না'], ['developing', 'এন্ট্রি তৈরি হচ্ছে', 'candle বন্ধ হয়নি'], ['entry', 'এন্ট্রি নিশ্চিত', 'candle বন্ধ হয়েছে'], ['running', 'মোমেন্টাম চলছে', 'এন্ট্রির পরে'], ['weak', 'মোমেন্টাম দুর্বল', 'RSI 7 উল্টো দিকে'], ['cancelled', 'সেটআপ বাতিল', '']];
const cv = (kind, d, m, w, o = '') => `<canvas data-k="${kind}" data-d="${d}" data-m="${m}" data-w="${w}" data-o='${o}'></canvas>`, phone = (d, m) => `<div class="phone" data-k="dash" data-d="${d}" data-m="${m}"></div>`;
const grid = (d, w) => `<div class="g"><span></span><b>BUY দিকে</b><b>SELL দিকে</b>${STATES.map(([s, n, i]) => `<span><b>${n}</b><br><i>${i}</i></span>${cv('strip', d, `BUY ${s}`, w)}${cv('strip', d, `SELL ${s}`, w)}`).join('')}</div>`;
const pages = {
  before: ['0-before.png', 1110, `<h1>এখনকার অ্যাপ (আগে)</h1><p class="sub">আসল BTCUSDT candle, একই মুহূর্ত। RSI লাইন হলো candle-এর নিচে দ্বিতীয় লাইন (FLOW-এর ঠিক নিচে)।</p><div class="two"><div class="card"><h2>Dashboard (৪১২ px চওড়া ফোন)</h2>${phone('before', 'BUY entry')}</div><div class="card"><h2>PiP জানালা</h2>${cv('pip', 'before', 'BUY entry', 560)}<h2 style="margin-top:14px">PiP, ফোনের আসল মাপে (৩০০ px)</h2>${cv('pip', 'before', 'BUY entry', 300)}</div></div>`],
  ...Object.fromEntries(Object.entries(ABOUT).map(([d, [n, what, good, bad]]) => [d, [`${d}.png`, 1110, `<h1>নকশা ${d}: ${n}</h1><p class="sub">${what}</p><div class="two"><div class="card"><h2>Dashboard</h2>${phone(d, 'BUY entry')}</div><div class="card" style="flex:1"><h2>PiP জানালা: BUY এন্ট্রি নিশ্চিত</h2>${cv('pip', d, 'BUY entry', 560)}<h2 style="margin-top:14px">ফোনের আসল মাপে (৩০০ px): SELL, pullback চলছে</h2>${cv('pip', d, 'SELL pullback', 300)}</div></div><div class="card"><h2>প্রতিটি অবস্থা (PiP-এর RSI লাইন)</h2>${grid(d, 440)}</div><div class="card"><p class="good">${good}</p><p class="bad">${bad}</p></div>`]])),
  compare: ['compare.png', 1330, `<h1>পাঁচ নকশা পাশাপাশি</h1><p class="sub">একই আসল মুহূর্ত, একই আকার। উপরের FLOW লাইন আর নিচের কোনো লাইন এক pixel-ও বদলায়নি।</p>${['before', ...Object.keys(ABOUT)].map((d) => `<div class="card"><h2>${d === 'before' ? 'এখন যা আছে' : `${d}: ${ABOUT[d][0]}${d === 'D' ? '<span class="tag">আমার সুপারিশ</span>' : ''}`}</h2><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px 14px">${[['BUY pullback', 'Pullback চলছে (BUY)'], ['BUY entry', 'এন্ট্রি নিশ্চিত (BUY)'], ['SELL developing', 'এন্ট্রি তৈরি হচ্ছে (SELL)'], ['SELL entry', 'এন্ট্রি নিশ্চিত (SELL)'], ['SELL weak', 'মোমেন্টাম দুর্বল (SELL)'], ['BUY cancelled', 'সেটআপ বাতিল (BUY)']].map(([m, t]) => `<div><i style="font-style:normal;color:#8d94a3;font-size:13px">${t}</i>${cv('strip', d, m, 402)}</div>`).join('')}</div>${d === 'before' ? '' : `<div style="margin-top:10px"><p class="good">${ABOUT[d][2]}</p><p class="bad">${ABOUT[d][3]}</p></div>`}</div>`).join('')}`],
  phone: ['phone.png', 1010, `<h1>ফোনের আসল মাপে</h1><p class="sub">PiP জানালা ৩০০ px চওড়া; ফোনে যেমন ছোট দেখাবে।</p><div style="display:grid;grid-template-columns:repeat(3,300px);gap:20px">${['before', ...Object.keys(ABOUT)].map((d) => `<div><h2>${d === 'before' ? 'এখন' : `${d}: ${ABOUT[d][0]}`}</h2>${cv('pip', d, 'BUY entry', 300)}<div style="height:8px"></div>${cv('pip', d, 'SELL pullback', 300)}</div>`).join('')}</div>`],
};
const client = `import { start, pip, strip, dash } from '/mockups/rsi-pullback/design/scene.js';
await start(); for (const el of document.querySelectorAll('[data-k]')) { const { k, d, m, w, o } = el.dataset; if (k === 'pip') pip(el, d, m, +w); else if (k === 'strip') strip(el, d, m, +w, o ? JSON.parse(o) : {}); else dash(el, d, m); } await new Promise((r) => setTimeout(r, 300)); window.ready = true;`;
const jobs = Object.entries(pages).filter(([id]) => !only || only.includes(id));
await Promise.all([0, 1, 2, 3].map(async (q) => { for (const [id, [file, w, body]] of jobs.filter((_, i) => i % 4 === q)) {
  const p = await page(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css(w)}</style><body>${body}<script type="module">${client}</script></body></html>`, { viewport: { width: w, height: 600 }, deviceScaleFactor: 2 });
  await p.page.screenshot({ path: path.join(ROOT, 'png', file), fullPage: true }); await p.close(); console.log('wrote', file, id);
} }));
