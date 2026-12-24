/*
 * The pages for the eye → png/*.png. Real candles, the app's own drawing code: today's src/ and its copies with the plan's changes (lib/changes.mjs).
 *   node tools/pictures.mjs <the folder of tools/models.mjs> <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> [before-after,timeline,…]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, MOMENTS, local } from '../lib/moments.mjs';
import { page } from './server.mjs';
const [, , data, fontDir, which] = process.argv, only = which?.split(','), read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f)));
const fonts = path.join(fontDir, 'node_modules/@fontsource'), face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const Q = read('measure.json'), live = read('live.json'), day = read('day.json'), closes = JSON.parse(fs.readFileSync(path.join(data, 'closes.json')));
const bn = (x) => String(x).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]), clock = (at) => { const [h, m] = local(at).split(':'); return bn(`${+h % 12 || 12}:${m}`); };
const css = (w) => `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0c10;color:#eef0f4;font:16px/1.6 IN,NB,sans-serif;width:${w}px;padding:26px}
h1{font-size:28px;margin:0 0 6px;line-height:1.4}h2{font-size:20px;margin:0 0 10px;font-weight:600;line-height:1.45}h3{font-size:17px;margin:0 0 4px;font-weight:600;line-height:1.5}.sub{color:#a9afbc;font-size:16.5px;margin:0 0 18px}
.card{background:#15171d;border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:18px;margin:0 0 18px}canvas{display:block;border-radius:8px}.row{display:flex;gap:18px;align-items:flex-start}.grid{display:grid;gap:14px 18px}
p{margin:0 0 6px;color:#ccd1db}p b,td b{color:#fff;font-weight:600}.say{font-size:14.5px;line-height:1.55;color:#aab0bd;margin:8px 0 0}.good::before{content:'+ ';color:#53d3a2;font-weight:700}.bad::before{content:'− ';color:#ff8a96;font-weight:700}
.tag{display:inline-block;background:#1f6f54;color:#eafff6;border-radius:6px;padding:1px 10px;font-size:14px;margin-left:10px;vertical-align:3px}.was{color:#ffb0b8}.is{color:#7fe3bd}
table{border-collapse:collapse;width:100%}td,th{padding:8px 10px;text-align:left;border-bottom:1px solid rgba(255,255,255,.08);font-size:16px;font-weight:400;color:#ccd1db}th{color:#a9afbc;font-weight:600}`;
const cv = (o, w) => `<canvas data-o='${JSON.stringify(o)}' style="width:${w}px"></canvas>`;
const at = (id) => MOMENTS.find((m) => m.id === id);

/* 1. the user's own moments, now and with the plan */
const STORY = [
  ['shot1', 'ছবি ১', 'SIDE আর CANDLE এখনো বাকি, সেটা নামসহ লেখা। Main সত্যিই ঝুঁকিতে, তাই নতুনটিতেও Main অ্যাম্বার।'],
  ['shot2', 'ছবি ২', 'চলতি candle এভাবে বন্ধ হলে চারটি ঘরই তৈরি। তাই দাগ কাটা ঘর আর <b>IF IT CLOSES</b>।'],
  ['setup', 'এক candle পরে', 'আগে: "SETUP CANCELLED"। নতুন: <b>BUY SETUP</b>, POWER অর্ধেক (৭ পয়েন্ট, লাগে ৮)।'],
  ['after', 'আরও এক candle পরে', 'দাম নামেনি, তবু আগে "TOO DEEP"। নতুনটিতে সেটআপ বহাল, "৫ মিনিট আগে"।'],
  ['shot4', 'ছবি ৪', 'আগে চূড়া ভুলে গিয়ে "WAIT PULLBACK"। নতুনটিতে চূড়া মনে আছে, চারটি ঘরই তৈরি।'],
  ['shot3', 'ছবি ৩', 'এখানে নতুনটিও সেটআপ বলে না: POWER কম, candle-ও নেই। তবে কী বাকি তা লেখা।'],
];
const beforeAfter = () => `<h1>আপনার ছবির মুহূর্তগুলো: এখন আর নতুন</h1><p class="sub">২৪ ডিসেম্বর ২০২৬, আপনার ঘড়িতে। আসল candle, অ্যাপের নিজের আঁকার কোড। বাঁয়ে এখনকার অ্যাপ, ডানে নকশা B।</p>
${STORY.map(([id, name, say]) => `<div class="card"><h2>${clock(at(id).at)} · ${name}</h2><div class="row"><div><h3 class="was">এখন</h3>${cv({ k: 'pip', m: id, look: 'now' }, 640)}</div><div><h3 class="is">নতুন</h3>${cv({ k: 'pip', m: id, look: 'B' }, 640)}</div></div><p style="margin-top:12px">${say}</p></div>`).join('')}`;

/* 2. the afternoon close by close */
const STATE = { none: ['', '#23262f', '#9aa1b1'], waiting: ['WAIT PULLBACK', '#33363f', '#c3c9d6'], pullback: ['PULLBACK RUNS', '#173a33', '#8fd9bd'], setup: ['BUY SETUP', '#23c08c', '#04120f'], entry: ['BUY ENTRY', '#ffffff', '#04120f'], cancelled: ['✕', '#5a3b13', '#ffd27a'], running: ['MOMENTUM', '#173a33', '#8fd9bd'], weak: ['WEAK', '#5a3b13', '#ffd27a'] };
const candles = (list, { w, h, cw, x0 = 0, pad = 14 }) => { const hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l)), y = (p) => pad + ((hi - p) / (hi - lo)) * (h - 2 * pad), x = (i) => x0 + (i + 0.5) * cw;
  return { x, y, svg: list.map((b, i) => { const up = b.c >= b.o, c = up ? '#26c48f' : '#ff5a6b'; return `<rect x="${x(i) - 0.6}" y="${y(b.h)}" width="1.2" height="${Math.max(1, y(b.l) - y(b.h))}" fill="${c}"/><rect x="${x(i) - 0.36 * cw}" y="${y(Math.max(b.o, b.c))}" width="${0.72 * cw}" height="${Math.max(1, Math.abs(y(b.o) - y(b.c)))}" fill="${c}"/>`; }).join('') }; };
const timeline = () => {
  const L = closes.filter((x) => x.t > Date.parse('2026-12-24T06:00Z') && x.t <= Date.parse('2026-12-24T10:40Z')), cw = 21.4, x0 = 108, w = x0 + cw * L.length + 14, H = 300, g = candles(L.map((x) => x.bar), { w, h: H, cw, x0 });
  const seg = (f) => { const out = []; L.forEach((x, i) => { const v = f(x); if (out.at(-1)?.v === v) out.at(-1).n++; else out.push({ v, i, n: 1 }); }); return out; };
  const strip = (y, name, f) => `<text x="0" y="${y + 21}" fill="#a9afbc" font-size="14.5">${name}</text>${seg(f).map(({ v, i, n }) => { const [word, bg, ink] = STATE[v], W = n * cw - 2; return `<rect x="${x0 + i * cw + 1}" y="${y}" width="${W}" height="31" rx="5" fill="${bg}"/>${word.length * 8.6 < W ? `<text x="${x0 + i * cw + 1 + W / 2}" y="${y + 20.5}" fill="${ink}" font-size="12.5" font-weight="700" text-anchor="middle">${word}</text>` : ''}`; }).join('')}`;
  const amber = (y, name, f) => `<text x="0" y="${y + 17}" fill="#a9afbc" font-size="14.5">${name}</text>${L.map((x, i) => `<rect x="${x0 + i * cw + 1}" y="${y}" width="${cw - 2}" height="22" rx="4" fill="${f(x) ? '#f5b83d' : '#23262f'}"/>`).join('')}`;
  const amb = (x) => ['micro', 'middle', 'main'].some((d) => ['weakening', 'ending'].includes(x.trend[d].phase)), risk = (x) => x.trend.main.risk, n = (f) => bn(L.filter(f).length);
  const shots = [['shot1', '১', '2026-12-24T06:55Z'], ['shot2', '২', '2026-12-24T07:05Z'], ['shot4', '৪', '2026-12-24T07:25Z'], ['shot3', '৩', '2026-12-24T10:40Z']].map(([, k, t]) => { const i = L.findIndex((x) => x.t === Date.parse(t)); return `<line x1="${g.x(i)}" x2="${g.x(i)}" y1="24" y2="${H + 182}" stroke="#7f8aa3" stroke-width="1" stroke-dasharray="3 4"/><rect x="${g.x(i) - 20}" y="2" width="40" height="22" rx="5" fill="#2b2f3a"/><text x="${g.x(i)}" y="18" fill="#fff" font-size="12" text-anchor="middle">ছবি ${k}</text>`; }).join('');
  return `<h1>২৪ ডিসেম্বর, দুপুর ১২টা থেকে ৪:৪০: প্রতি candle-এ অ্যাপ কী বলত</h1><p class="sub">প্রতিটি ঘর একটি ৫ মিনিটের candle বন্ধ হওয়ার পরের কথা। সময় আপনার ঘড়িতে।</p>
<div class="card"><svg width="${w}" height="${H + 214}" style="display:block;font-family:IN,NB">${shots}<g transform="translate(0,20)">${g.svg}</g>
${strip(H + 30, 'এখন', (x) => x.now.state)}${strip(H + 67, 'নতুন', (x) => x.plan.state)}${amber(H + 118, 'এখন', amb)}${amber(H + 146, 'নতুন', risk)}<text x="${x0}" y="${H + 113}" fill="#a9afbc" font-size="13.5">লাইনের অ্যাম্বার সতর্কতা</text>
${L.map((x, i) => (x.t % 1_800_000 ? '' : `<text x="${g.x(i)}" y="${H + 204}" fill="#a9afbc" font-size="13" text-anchor="middle">${clock(x.t)}</text>`)).join('')}</svg><p class="say" style="margin-top:12px">${[['#23c08c', 'BUY SETUP'], ['#173a33', 'PULLBACK RUNS'], ['#33363f', 'WAIT PULLBACK'], ['#5a3b13', '✕ SETUP CANCELLED'], ['#f5b83d', 'অ্যাম্বার সতর্কতা']].map(([c, t]) => `<span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${c};vertical-align:-2px;margin:0 7px 0 0"></span>${t}<span style="margin-right:24px"></span>`).join('')}</p></div>
<div class="row"><div class="card" style="flex:1"><h2>RSI লাইন</h2><p>এখন: চার ঘর একবারও ভরেনি, আর ১:১৫-এ "বাতিল" (✕)।</p><p>নতুন: দুপুর ১২:১৫-এ আর ১:১০ থেকে ২:১০ পর্যন্ত <b>BUY SETUP</b>।</p><p>১২:১৫-এর সেটআপের পরে দাম একটু উঠে অনেকটা নেমেছিল। তাই SETUP মানেই ঢোকা নয়।</p></div><div class="card" style="flex:1"><h2>সতর্কতা</h2><p>এখন: ${bn(L.length)}টি candle-এর ${n(amb)}টিতে কোনো না কোনো লাইন অ্যাম্বার।</p><p>নতুন: ${n(risk)}টিতে, যখন Main সত্যিই দুর্বল ছিল।</p></div><div class="card" style="flex:1"><h2>যা বদলায় না</h2><p>২:১৫-এর পর দাম ধীরে আরও উঠেছে, কিন্তু POWER কম ছিল। তাই নতুনটিও সেটআপ বলেনি। ওই ধরনের চলা আপনাকেই চার্টে ধরতে হবে।</p></div></div>`;
};

/* 3. the three looks */
const ABOUT = {
  A: ['শুধু দরকারি বদল', 'এখনকার চেহারাই, শুধু SETUP যোগ আর CANDLE ঠিক করা।', ['সবচেয়ে কম বদল, নতুন কিছু শিখতে হয় না', 'RSI-এর তিনটি সংখ্যা থেকে যায়'], ['কী বাকি তা নিজে খুঁজতে হয়', 'POWER অর্ধেক না পুরো, শব্দ না পড়লে বোঝা যায় না']],
  B: ['কী বাকি, নাম ধরে', 'অবস্থার নিচে বাকি ঘরের নাম, আর সেই ঘরগুলোর চারপাশে সাদা দাগ।', ['এক নজরে বোঝা যায় কীসের অপেক্ষা', 'POWER ফোনের সিগন্যালের মতো: ১, ২ বা ৩ দাগ'], ['Pullback চলার সময় RSI-এর সংখ্যা তিনটি দেখা যায় না']],
  C: ['চাকা', 'বাঁ পাশে চার ভাগের চাকা, একেক ঘর তৈরি হলে একেক ভাগ ভরে।', ['কয়টি তৈরি তা শব্দ ছাড়াই বোঝা যায়'], ['কোন ভাগ কোন ঘর তা মনে রাখতে হয়', 'ছোট PiP জানালায় ভাগগুলো আলাদা করা কঠিন', 'এতেও RSI-এর সংখ্যা থাকে না']],
};
const SHOW = [['low', 'একটি ঘর বাকি'], ['shot1', 'দুটি ঘর বাকি'], ['shot2', 'candle বন্ধ হলে তৈরি'], ['setup', 'চারটিই তৈরি, POWER অর্ধেক'], ['sell', 'SELL-এর দিকে তৈরি'], ['entry', 'পুরো Entry (আগের মতোই)']];
const designs = () => `<h1>তিনটি নকশা পাশাপাশি</h1><p class="sub">নিয়ম তিনটিতেই এক, শুধু দেখানোর ধরন আলাদা। সব মুহূর্ত আসল।</p>
<div class="card"><div class="grid" style="grid-template-columns:1fr">${SHOW.map(([m, t]) => `<div><h3>${t}</h3><div class="grid" style="grid-template-columns:44px 1fr;gap:6px 10px;align-items:center">${['now', 'A', 'B', 'C'].map((l) => `<span style="color:${l === 'now' ? '#ffb0b8' : l === 'B' ? '#7fe3bd' : '#a9afbc'};font-weight:600">${l === 'now' ? 'এখন' : l}</span>${cv({ k: 'rsi', m, look: l }, 860)}`).join('')}</div></div>`).join('')}</div></div>
<div class="grid" style="grid-template-columns:repeat(3,1fr)">${Object.entries(ABOUT).map(([l, [n, t, g, b]]) => `<div class="card" style="margin:0${l === 'B' ? ';border-color:#2f8f70;background:#14211e' : ''}"><h2>${l}: ${n}${l === 'B' ? '<br><span class="tag" style="margin:4px 0 0">আমার সুপারিশ</span>' : ''}</h2><p>${t}</p>${g.map((x) => `<p class="good">${x}</p>`).join('')}${b.map((x) => `<p class="bad">${x}</p>`).join('')}</div>`).join('')}</div>`;

/* 4. how to read it */
const READ = [
  ['shot3', 'Pullback চলছে, কিছু বাকি', 'নিচে লেখা <b>NEEDS …</b>: কোন ঘরগুলো বাকি। সাদা দাগের ঘরগুলোই সেগুলো।', 'অপেক্ষা'],
  ['shot2', 'চলতি candle বন্ধ হলে তৈরি', 'দাগ কাটা ঘর, ফাঁপা চোখ, <b>IF IT CLOSES</b>। Candle বন্ধের আগে এটা বদলাতে পারে।', 'বন্ধ হওয়া পর্যন্ত অপেক্ষা'],
  ['setup', 'SETUP: চারটি ঘর তৈরি, POWER অর্ধেক', 'চোখের চিহ্ন মানে "নিজে দেখুন"। দাম কোন দিকে যাবে তা এটা বলে না।', 'চার্ট দেখে সিদ্ধান্ত আপনার'],
  ['after', 'SETUP একটু আগের', 'সর্বোচ্চ ১৫ মিনিট থাকে। দাম নতুন তলা বানালে, বা SIDE সরে গেলে, আগেই উঠে যায়। পরের candle-ও ঠিক থাকলে সময় আবার শুরু হয়।', 'সুযোগ এখনো আছে কি না দেখুন'],
  ['entry', 'ENTRY: পুরো POWER', 'ভরা ত্রিভুজ, উজ্জ্বল ঘর। নিয়ম আগের মতোই, দিনে প্রায় ১টি।', 'এটাও সংকেত, নিশ্চয়তা নয়'],
];
const learn = () => `<h1>নতুন RSI লাইন পড়ার নিয়ম (নকশা B)</h1><p class="sub">একবার পড়লেই চলবে।</p>
${READ.map(([m, t, say, act]) => `<div class="card">${cv({ k: 'rsi', m, look: 'B' }, 1016)}<div class="row" style="margin-top:12px"><div style="flex:1.7"><h3>${t}</h3><p>${say}</p></div><div style="flex:1;border-left:2px solid #2f8f70;padding-left:14px"><p style="color:#a9afbc;margin:0">আপনার কাজ</p><p><b>${act}</b></p></div></div></div>`).join('')}
<div class="card"><h2>চারটি ঘর</h2><table><tr><td><b>SIDE</b></td><td>ট্রেন্ড কার্ড আর বড় কাঠামো (E) একই দিকে</td></tr><tr><td><b>DIP</b></td><td>চূড়া থেকে দাম অন্তত ১ ATR ফিরেছে</td></tr><tr><td><b>POWER</b></td><td>১ দাগ LOW · ২ দাগ HALF (SETUP-এর জন্য যথেষ্ট) · ৩ দাগ ENOUGH (ENTRY-র জন্য যথেষ্ট)</td></tr><tr><td><b>CANDLE</b></td><td>শেষ candle আপনার দিকে ঠিকমতো বন্ধ হয়েছে, অন্য ঘর যা-ই বলুক</td></tr></table></div>`;

/* 5. the calm lines */
const row = (t, f) => `<tr><td>${t}</td><td class="was">${bn(f('now'))}</td><td class="is">${bn(f('plan'))}</td></tr>`;
const lines = () => `<h1>লাইনের সতর্কতা: অ্যাম্বারের একটাই মানে</h1><p class="sub">নতুন নিয়ম: <b style="color:#f5b83d">অ্যাম্বার = Main সত্যিই ঝুঁকিতে।</b> সাধারণ pullback-এ Micro আর Middle নিজের রঙেই থাকে, শুধু সরু হয়।</p>
${[['setup', 'সাধারণ pullback: এখন অ্যাম্বার, নতুনটিতে শান্ত', 'কার্ড বলছে BULL SIDE ONLY, Main-এর জোর ৭৩। এখনকার অ্যাপ তবু অ্যাম্বার দেখায়। নতুনটিতে শুধু আগের ঝুঁকির জায়গাটুকু অ্যাম্বার।'], ['shot1', 'সত্যিকারের ঝুঁকি: দুটিতেই অ্যাম্বার', 'Middle উল্টো দিকে, Main-এর জোর ৩৯। এখানে সতর্কতা দরকার, তাই নতুনটিও চুপ থাকে না, বরং রংটা আরও পরিষ্কার।']].map(([m, t, s]) => `<div class="card"><h2>${t}</h2><div class="row">${['now', 'B'].map((l) => `<div><h3 class="${l === 'now' ? 'was' : 'is'}">${l === 'now' ? 'এখন' : 'নতুন'}</h3>${cv({ k: 'chart', m, look: l }, 640)}<div style="height:8px"></div>${cv({ k: 'trend', m, look: l }, 640)}</div>`).join('')}</div><p style="margin-top:12px">${s}</p></div>`).join('')}
<div class="card"><h2>কতটা শান্ত, আর তার দাম</h2><table><tr><th>২০২১ থেকে নভেম্বর ২০২৫-এর candle-এ মাপা</th><th>এখন</th><th>নতুন</th></tr>
${row('দিক ঠিক থাকা অবস্থায় সতর্কতা থাকে', (k) => `${Math.round(Q.learn.warns[k])}% সময়ে`)}${row('Main শেষ হওয়ার আগে সতর্ক করেছে', (k) => `${Math.round(Q.learn.ends[k].told)}% বার`)}${row('কত আগে (মাঝামাঝি)', (k) => `${5 * Q.learn.ends[k].before} মিনিট`)}${row('এক ট্রেন্ডে আলাদা সতর্কতা', (k) => `${Q.learn.ends[k].perTrend.toFixed(1)} বার`)}</table><p class="say">দাম: সতর্কতা সাধারণত ৫ থেকে ১০ মিনিট পরে আসে। আগে বলেছিলাম ঝিকমিক একটু বাড়বে; একটি ছাড়ার সীমা যোগ করায় সেটা আর বাড়ে না।</p></div>`;

/* 6. an ordinary day, right and wrong alike */
const typical = () => { const B = day.bars.map(([t, o, h, l, c]) => ({ t, o, h, l, c })), cw = 4.55, w = 8 + cw * B.length, H = 430, g = candles(B, { w, h: H, cw, x0: 4, pad: 44 }), at = (t) => B.findIndex((b) => b.t === t), q = Q.learn.setup.of100;
  const mark = (s) => { const i = at(s.t), up = s.dir > 0, y = up ? g.y(B[i].l) + 15 : g.y(B[i].h) - 15, c = s.win > 0 ? '#3bd6a0' : s.win < 0 ? '#ff7a88' : '#c3c9d6'; return `<path d="M${g.x(i)} ${y - (up ? 8 : -8)}l6 ${up ? 11 : -11}h-12z" fill="#0b0c10" stroke="${c}" stroke-width="2"/><text x="${g.x(i)}" y="${y + (up ? 22 : -13)}" fill="${c}" font-size="16" font-weight="700" text-anchor="middle">${s.win > 0 ? '✓' : s.win < 0 ? '✗' : '–'}</text>`; };
  return `<h1>একটি সাধারণ দিন: SETUP ঠিকও হয়, ভুলও হয়</h1><p class="sub">${bn(new Date(day.day).getUTCDate())} মে ২০২৬ (UTC দিন)। বাছাইয়ের নিয়ম: যেদিন SETUP সংখ্যা স্বাভাবিক, আর ঠিক-ভুল প্রায় সমান, তেমন সবচেয়ে নতুন দিন।</p>
<div class="card"><svg width="${w}" height="${H}" style="display:block;font-family:IN,NB">${g.svg}${day.setups.map(mark).join('')}</svg><p class="say">▲ BUY SETUP, ▼ SELL SETUP। ✓ = ৩০ মিনিটের মধ্যে দাম আগে ১ ATR পক্ষে গেছে, ✗ = আগে ১ ATR বিপক্ষে।</p></div>
<div class="row"><div class="card" style="flex:1.2"><h2>১০০টি SETUP-এ</h2><svg width="560" height="44" style="font-family:IN,NB">${[[q[0], '#1f9e74', 'ঠিক'], [q[1], '#c9485a', 'ভুল'], [q[2], '#4a5060', 'কোনোটাই না']].reduce((a, [n, c, t]) => { const W = 5.6 * n; a.s += `<rect x="${a.x}" width="${W - 3}" height="44" rx="6" fill="${c}"/><text x="${a.x + (W - 3) / 2}" y="28" fill="#fff" font-size="${n < 20 ? 13 : 16}" text-anchor="middle">${n < 20 ? bn(n) : `${bn(n)} ${t}`}</text>`; a.x += W; return a; }, { s: '', x: 0 }).s}</svg><p class="say">২০২১ থেকে নভেম্বর ২০২৫, ${bn(Q.learn.setup.n.toLocaleString('en-US'))}টি SETUP। শেষের ধূসর অংশ: কোনোটাই না। খরচ (fee, spread) ধরা নেই।</p></div>
<div class="card" style="flex:1"><h2>মানে কী</h2><p>শুধু SETUP দেখে ঢুকলে তা মুদ্রা ছোঁড়ার মতো। এর কাজ একটাই: ঠিক সময়ে আপনাকে চার্টে তাকাতে বলা।</p><p>দিনে সাধারণত <b>${bn(Q.learn.setupDay.median)}টি</b> নতুন SETUP আসে, বেশির ভাগ দিন ${bn(Q.learn.setupDay.low)} থেকে ${bn(Q.learn.setupDay.high)}টি।</p></div></div>`; };

/* 7. at the phone's own size */
const phone = () => `<h1>ফোনের আসল মাপে (নকশা B)</h1><p class="sub">ছবিটি ১০০% মাপে দেখলে ফোনে ঠিক এমনই দেখাবে।</p>
<div class="row"><div><div class="card"><h3>PiP জানালা, ৩০০ px চওড়া</h3>${cv({ k: 'pip', m: 'setup', look: 'B' }, 300)}<div style="height:12px"></div>${cv({ k: 'pip', m: 'shot1', look: 'B' }, 300)}</div><div class="card"><h3>সবচেয়ে ছোট, ২০০ px</h3>${cv({ k: 'pip', m: 'setup', look: 'B', css: 200 }, 200)}<p class="say" style="width:300px">ছোট লেখা (NEEDS, CHECK CHART) এখানে পড়া কঠিন, এখনকার RSI সংখ্যার মতোই। রং, চোখ আর দাগ তবু বোঝা যায়।</p></div></div>
<div class="card"><h3>লম্বা জানালা, ২২৫ px</h3>${cv({ k: 'pip', m: 'setup', look: 'B', shape: '9:16', css: 225 }, 225)}</div>
<div class="card"><h3>ড্যাশবোর্ড, ৪১২ px ফোনে</h3>${cv({ k: 'dash', m: 'setup', look: 'B' }, 396)}</div></div>`;

const PAGES = { 'before-after': [1376, beforeAfter], timeline: [1402, timeline], designs: [1000, designs], learn: [1104, learn], lines: [1386, lines], day: [1408, typical], phone: [1120, phone] };
const client = `import { start, models, pip, part, rsiBox, trendBox, chartBox, modelOf } from '/mockups/pullback-helper/lib/scene.js'; await start();
for (const el of document.querySelectorAll('canvas[data-o]')) { const o = JSON.parse(el.dataset.o), m = modelOf(o.m, o.look, o.k === 'dash');
  if (o.k === 'pip') pip(el, o.look, m, { shape: o.shape ?? '16:9', css: o.css ?? 300 });
  else if (o.k === 'dash') pip(el, o.look, m, { frame: { width: 1040, height: 1654, base: 1654, radius: 26.25 }, view: { offset: 0 } });
  else part(el, o.look, m, { rsi: rsiBox, trend: trendBox, chart: chartBox }[o.k], { scale: o.k === 'rsi' ? 1.7 : 1 }); }
await new Promise((r) => setTimeout(r, 150)); window.ready = true;`;
const run = promisify(execFile), jobs = Object.entries(PAGES).filter(([id]) => !only || only.includes(id));
await Promise.all(jobs.map(async ([id, [w, body]]) => {
  const p = await page(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css(w)}</style><body>${body()}<script type="module">${client}</script></body></html>`, { data, viewport: { width: w, height: 600 }, deviceScaleFactor: 2 });
  const out = path.join(ROOT, 'png', `${id}.png`), wide = await p.page.evaluate(() => document.documentElement.scrollWidth); await p.page.screenshot({ path: out, fullPage: true }); await p.close(); if (wide > w) console.log(`${id}: ${wide - w} px too wide`);
  process.stdout.write((await run('python3', [path.join(ROOT, '../flow-force/tools/small.py'), out])).stdout);
}));
