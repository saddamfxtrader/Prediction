/*
 * The pictures of step 3, every PiP drawn by the app's own pipDraw.js with a mockup's lines and card in it (dark, for a phone's width):
 *   png/05-compare.png · 06-language.png · 07-A.png … 10-D.png · 11-E.png · 12-phone.png (open at full width on a phone: real size)
 *   node mockups/adx-v2/tools/pictures3.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> [05,06,…]
 * (the ones kept in png/ were reduced to 256 colours afterwards)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from '../lib/server.mjs';
const fonts = path.join(process.argv[2] ?? '.', 'node_modules/@fontsource'), only = process.argv[3]?.split(','), face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = (w) => `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#efefef;font:15px/1.5 IN,NB,sans-serif;width:${w}px;padding:${w > 500 ? 22 : 14}px}
h1{font-size:22px;margin:0 0 4px}.sub{color:#9c9c9c;font-size:14px;margin:0 0 16px}
.card{background:#191919;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px 14px 14px;margin:0 0 14px}
h2{font-size:17px;margin:0 0 2px}.note{color:#b4b4b4;font-size:14px;margin:0 0 10px}canvas{display:block}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.grid b{display:block;font-size:14px;margin:0 0 5px}.good{color:#53d3c2}.bad{color:#ffb35c}
table{border-collapse:collapse;width:100%}td{padding:8px 6px;border-top:1px solid #303030;vertical-align:middle;font-size:14.5px}tr:first-child td{border-top:0}td:first-child{width:236px}svg{display:block}`;
const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/moments.json')));
const NAME = { now: 'এখনকার অ্যাপ', A: 'A · তিন পথ', B: 'B · স্থির লেন', C: 'C · কাছের রেল', D: 'D · রঙের ফিতা', E: '★ · আমার পছন্দ' };
const ABOUT = {
  A: ['প্রতিটি লাইন নিজের গতিতে নিজের পথে চলে: Micro candle-এর কাছে, Main সবচেয়ে দূরে ও ধীর। কার্ডে তিনটি চিহ্ন, নিচে তিনটির শক্তি।', 'তিনটি লাইন একদম আলাদা চেনা যায়।', 'বড় চালে Main দাম থেকে অনেক দূরে পড়ে যায়।'],
  B: ['লাইনগুলো দামের সঙ্গে নড়ে না। নিচে তিনটি bullish লেন, উপরে তিনটি bearish লেন। কার্ড এখনকারটির মতো: Main-এর শক্তি আর তিনটি দাগ।', 'সবচেয়ে পরিষ্কার। কোনো লাইন candle বা অন্য লাইনে মেশে না।', 'Candle এখনকার চেয়ে প্রায় ২০% চাপা হয়, আর লাইন দেখে দাম কোথায় বোঝা যায় না।'],
  C: ['তিনটি লাইন গায়ে গায়ে candle-এর পাশে চলে। এখনকার চেহারার সবচেয়ে কাছে। কার্ডে শক্তির ছোট সিঁড়ি।', 'লাইন সবসময় দামের কাছে থাকে।', 'তিনটি লাইন একসঙ্গে মিশে মোটা একটি দাগের মতো লাগে, ছোট PiP-এ আলাদা করা কঠিন।'],
  D: ['Main একটি রঙিন জমি, Middle একটি লাইন, Micro ছোট ছোট দাগ। কার্ডে একটি শব্দ আর তিনটি চিহ্ন।', 'তিনটির চেহারাই আলাদা, তাই গুলিয়ে যায় না।', 'Micro-র দাগ ছড়ানো লাগে, আর ছবিটি একটু ভারী।'],
  E: ['A-র আলাদা পথ, তবে Middle ও Main দামের আরও কাছে। উপরে নামের পাশে শক্তির নম্বর। কার্ডে তিনটি চিহ্ন, Main-এর শক্তি আর এক শব্দে অবস্থা।', 'তিনটি লাইন আলাদা থাকে, আর এক নজরে শক্তি ও অবস্থা দুটোই পড়া যায়।', 'A–D-র চেয়ে লেখা বেশি। CHoCH/BOS-এর প্রায় ৮% লেখা (16:9 মাপে) কোনো লাইনের উপর পড়ে।'],
};
const SEE = {
  up: ['Uptrend', 'লাইন candle-এর নিচে। Main হলুদ, মানে uptrend আছে কিন্তু জোর কমছে।'],
  down: ['Downtrend', 'তিনটিই ▼, লাইন candle-এর উপরে। M5 আর M15 একমত, তাই BEAR SIDE ONLY।'],
  pullback: ['Pullback', 'Micro উপরে চলে গেছে (▼), Main নিচেই আছে (▲)। অর্থাৎ uptrend-এর ভেতরে সাময়িক নামা।'],
  flat: ['Sideways', 'Main চিকন ধূসর। শেষ যে পাশে ছিল সেখানেই থাকে। কার্ডে WAIT, কারণ M5 SIDEWAYS।'],
  change: ['ট্রেন্ড বদল', 'উপরের লাইন হলুদ হয়ে ফাঁপা বৃত্তে শেষ, নিচে ভরাট বিন্দু দিয়ে নতুন শুরু। M15 উল্টো দিকে, তাই WAIT।'],
  fast: ['FAST CHANGE', 'এক candle-এ বড় উল্টো চাল: পুরোনো লাইন থেমে যায়, জোড়া তীর বসে, নতুন দিক শুরু হয়।'],
};
const when = (id) => { const d = new Date(M[id].t); return `${d.getUTCDate()} ডিসেম্বর, ${d.toISOString().slice(11, 16)} UTC`.replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]); };
const cv = (d, m, w, shape = '16:9') => `<canvas data-d="${d}" data-m="${m}" data-w="${w}" data-s="${shape}"></canvas>`;

function language() {
  const G = '#12b5a0', R = '#ff5c5c', W = '#f5b83d', N = '#8a93a6', bg = '#05070b', svg = (g) => `<svg width="210" height="46" style="background:${bg};border-radius:8px">${g}</svg>`, dots = (x0, n, y, c, r = 3) => Array.from({ length: n }, (_, i) => `<circle cx="${x0 + i * 13}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
  const ln = (x0, x1, w, c, y = 23, ex = '') => `<path d="M${x0} ${y}H${x1}" stroke="${c}" stroke-width="${w}" ${ex}/>`, ball = (x, c, y = 23) => `<circle cx="${x}" cy="${y}" r="10" fill="${bg}"/><circle cx="${x}" cy="${y}" r="7.5" fill="${c}"/>`, ring = (x, c, y = 23) => `<circle cx="${x}" cy="${y}" r="10" fill="${bg}"/><circle cx="${x}" cy="${y}" r="6.5" fill="none" stroke="${c}" stroke-width="3"/>`;
  const grad = (id, a, b) => `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="14" x2="196" y1="0" y2="0"><stop offset=".25" stop-color="${a}"/><stop offset=".8" stop-color="${b}"/></linearGradient></defs>`;
  const rows = [
    [svg(dots(20, 7, 23, G) + dots(111, 5, 23, G, 4.5)), '<b>ছোট বিন্দু</b>: তৈরি হচ্ছে, এখনো শুরু হয়নি'],
    [svg(ln(60, 196, 7, G) + ball(60, G) + dots(20, 3, 23, G)), '<b>ভরাট বিন্দু</b>: এখানে শুরু হলো (candle বন্ধ হওয়ার পরে)'],
    [svg(`<path d="M14 21L196 16V30L14 25Z" fill="${G}"/>`), '<b>মোটা হচ্ছে</b>: শক্তিশালী হচ্ছে'],
    [svg(`${grad('a', G, W)}<path d="M14 16L196 21V25L14 30Z" fill="url(#a)"/>`), '<b>হলুদ ও চিকন হচ্ছে</b>: দুর্বল হচ্ছে, শেষের দিকে'],
    [svg(ln(14, 120, 6, W) + ln(130, 196, 2, '#4a5060') + ring(125, G)), '<b>ফাঁপা বৃত্ত</b>: এখানে শেষ হলো'],
    [svg(ln(14, 196, 2, '#4a5060')), '<b>চিকন ধূসর</b>: Sideways। শেষ যে পাশে ছিল সেই পাশেই থাকে'],
    [svg(ln(14, 120, 7, R) + `<circle cx="150" cy="23" r="16" fill="${bg}" stroke="${G}" stroke-width="2.5"/><path d="M142 22l8-6 8 6M142 31l8-6 8 6" fill="none" stroke="${G}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`), '<b>জোড়া তীর</b>: FAST CHANGE, হঠাৎ বড় উল্টো চাল'],
    [svg(ln(14, 110, 7, G) + ln(114, 196, 7, G, 23, 'stroke-dasharray="7 6"')), '<b>ভাঙা দাগ</b>: চলতি candle, এখনো বদলাতে পারে'],
  ];
  const tri = (x, up, fill, st, dash = '') => `<path d="M${x} ${up ? 12 : 34}L${x + 13} ${up ? 34 : 12}H${x - 13}Z" fill="${fill}" stroke="${st}" stroke-width="3" stroke-linejoin="round" ${dash}/>`;
  const marks = [
    [svg(tri(70, 1, G, G) + tri(140, 0, R, R)), '<b>ভরাট ▲ ▼</b>: এই দিকে ট্রেন্ড আছে'],
    [svg(tri(70, 1, G, W) + tri(140, 0, R, W)), '<b>হলুদ ধার</b>: ট্রেন্ড আছে, দুর্বল হচ্ছে'],
    [svg(tri(70, 1, 'none', W) + tri(140, 0, 'none', W)), '<b>ফাঁপা হলুদ</b>: শেষ হচ্ছে'],
    [svg(tri(70, 1, 'none', G, 'stroke-dasharray="5 4"') + tri(140, 0, 'none', R, 'stroke-dasharray="5 4"')), '<b>ভাঙা রঙিন</b>: তৈরি হচ্ছে'],
    [svg(`<rect x="88" y="20" width="34" height="7" rx="3.5" fill="${N}"/>`), '<b>ছোট দাগ</b>: Sideways'],
  ], t = (r) => `<table>${r.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
  return `<h1>লাইন ও কার্ডের ভাষা</h1><p class="sub">পাঁচটি মকআপেই একই ভাষা। এগুলো বোঝানোর নমুনা, আসল ডেটা নয়। সবুজ = bullish (candle-এর নিচে), লাল = bearish (candle-এর উপরে)।</p><div class="card"><h2>চার্টের লাইন</h2>${t(rows)}</div><div class="card" style="margin:0"><h2>কার্ডের চিহ্ন (ছোট থেকে বড়: Micro, Middle, Main)</h2>${t(marks)}</div>`;
}
const grid = (m) => `<div class="card"><h2>${SEE[m][0]}</h2><p class="note">${SEE[m][1]} (${when(m)})</p><div class="grid">${['now', ...'ABCDE'].map((d) => `<div><b>${NAME[d]}</b>${cv(d, m, 310)}</div>`).join('')}</div></div>`;
const sheet = (d) => `<h1>${d === 'E' ? '★ মকআপ E · আমার পছন্দ' : `মকআপ ${NAME[d]}`}</h1><p class="sub">${ABOUT[d][0]}<br><span class="good">ভালো দিক:</span> ${ABOUT[d][1]}<br><span class="bad">দুর্বল দিক:</span> ${ABOUT[d][2]}</p>${Object.keys(SEE).map((m) => `<div class="card"><h2>${SEE[m][0]}</h2><p class="note">${SEE[m][1]} (${when(m)})</p>${cv(d, m, 646)}</div>`).join('')}<div class="card" style="margin:0"><h2>ফোনের PiP মাপে</h2><p class="note">Pullback ও ট্রেন্ড বদল, ২৬০ পিক্সেল চওড়ায়।</p><div class="grid">${cv(d, 'pullback', 260)}${cv(d, 'change', 260)}</div></div>`;
const pages = {
  '05-compare': [720, `<h1>একই মুহূর্তে সব মকআপ</h1><p class="sub">আসল BTCUSDT ডেটা, M5 চার্ট। RSI, FLOW, Breakout, CHoCH/BOS সব আগের মতোই; বদলেছে শুধু ADX লাইন আর তার কার্ড।</p>${grid('pullback')}${grid('change')}<div class="card" style="margin:0"><h2>কার্ডের পাঁচ রকম</h2><p class="note">Pullback মুহূর্তটির কার্ড, বড় করে। বাঁয়ে একটিই সিদ্ধান্ত, ডানে M1, M5, M15।</p>${[...'ABCDE'].map((d) => `<div style="display:flex;align-items:center;gap:10px;margin-top:8px"><b style="width:18px">${d === 'E' ? '★' : d}</b><canvas data-d="${d}" data-m="pullback" data-w="618" data-s="16:9" data-card="1"></canvas></div>`).join('')}</div>`],
  '06-language': [720, language()],
  ...Object.fromEntries([...'ABCDE'].map((d, i) => [`${String(7 + i).padStart(2, '0')}-${d}`, [720, sheet(d)]])),
  '12-phone': [390, `<h1 style="font-size:19px">ফোনে যত বড় দেখায়</h1><p class="sub">ছবিটি ফোনে পুরো চওড়ায় খুললে PiP-গুলো আসল মাপের (২৬০ পিক্সেল)। মুহূর্ত: pullback।</p>${['now', ...'ABCDE'].map((d) => `<div style="margin:0 0 14px"><b style="font-size:13px">${NAME[d]}</b><div style="margin-top:4px">${cv(d, 'pullback', 260)}</div></div>`).join('')}`],
};
await Promise.all(Object.entries(pages).filter(([id]) => !only || only.includes(id.slice(0, 2))).map(async ([id, [w, body]]) => {
  const p = await page(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css(w)}</style><body>${body}<script type="module">
import { paint } from '/mockups/adx-v2/design/draw.js';
const M = ${JSON.stringify(M)};
await document.fonts.ready;
for (const cv of document.querySelectorAll('canvas')) { const { d, m, w, s, card } = cv.dataset; await paint(cv, d, M[m].t, { css: Number(w), shape: s });
  if (card) { const { r, line, m: t } = globalThis.seenCard, k = t.a, src = document.createElement('canvas'), x = r.x * k + t.e, y = r.y * k + t.f; src.width = r.w * k; src.height = r.h * k; src.getContext('2d').drawImage(cv, x, y, src.width, src.height, 0, 0, src.width, src.height); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); } }
window.ready = true;
</script></body></html>`, { viewport: { width: w, height: 900 }, deviceScaleFactor: w < 500 ? 3 : 2 });
  await p.page.screenshot({ path: path.join(ROOT, `png/${id}.png`), fullPage: true }); await p.close();
}));
