/*
 * The pictures of step 1, from data/audit-*.json and the real M5 candles (dark, for a phone's width):
 *   png/01-summary.png    which trend each line follows · with and without a trend · what the number says
 *   png/02-examples.png   three typical stretches (their numbers are the median ones, not the worst): true trend against the lines
 *   node mockups/adx-v2/tools/pictures.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}>
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, load } from '../lib/candles.js';
import { engineNets } from '../lib/engine.js';
import { atrRef, measureTruth, truthOf } from '../lib/truth.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const fonts = path.join(process.argv[2] ?? '.', 'node_modules/@fontsource'), face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = `${[400, 600, 700].map((w) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${w}-normal.woff2`, w, 'NB') + face('inter', `inter-latin-${w}-normal.woff2`, w, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#efefef;font:15px/1.5 IN,NB,sans-serif;width:720px;padding:22px}
h1{font-size:22px;margin:0 0 4px}.sub{color:#9c9c9c;font-size:14px;margin:0 0 16px}
.card{background:#191919;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:16px 16px 12px;margin:0 0 14px}
h2{font-size:17px;margin:0 0 2px}.note{color:#9c9c9c;font-size:13.5px;margin:0 0 8px}
.key{display:flex;gap:16px;font-size:13.5px;color:#9c9c9c;margin:4px 0 2px;flex-wrap:wrap}.key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
svg{display:block;width:100%}text{font-family:IN,NB,sans-serif;fill:#9c9c9c;font-size:13px}.v{fill:#efefef;font-weight:600;paint-order:stroke;stroke:#191919;stroke-width:4px;stroke-linejoin:round}`;
const BLUE = '#338ced', ORANGE = '#e76624', AQUA = '#00a888', GRID = '#303030', AXIS = '#474747', BULL = '#12b5a0', BEAR = '#ff5c5c', FLAT = '#5b5b5b';
const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const key = (rows) => `<div class="key">${rows.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;
const A = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/audit-M5.json'))), D = ['micro', 'middle', 'main'], NAME = { micro: 'Micro', middle: 'Middle', main: 'Main' };

/** Lines over the five sizes. */
function sizes() {
  const S = ['3', '7', '12', '26', '110'], W = 654, H = 250, x = (i) => 60 + i * 128, y = (v) => 26 + ((58 - v) / 24) * 176, col = { micro: BLUE, middle: ORANGE, main: AQUA };
  let g = [35, 40, 45, 50, 55].map((v) => `<line x1="44" x2="${W - 40}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/><text x="38" y="${y(v) + 4}" text-anchor="end">${bn(v)}</text>`).join('');
  S.forEach((s, i) => { g += `<text x="${x(i)}" y="${H - 22}" text-anchor="middle" class="v">${bn(s)}</text>`; });
  g += `<text x="${x(1)}" y="${H - 4}" text-anchor="middle">চাওয়া Micro</text><text x="${x(3)}" y="${H - 4}" text-anchor="middle">চাওয়া Middle</text><text x="${x(4)}" y="${H - 4}" text-anchor="middle">চাওয়া Main</text>`;
  for (const d of D) {
    const v = S.map((s) => A.matrix[d][s].balanced), best = v.indexOf(Math.max(...v));
    g += `<polyline points="${v.map((q, i) => `${x(i)},${y(q)}`).join(' ')}" fill="none" stroke="${col[d]}" stroke-width="2" stroke-linejoin="round"/>`;
    v.forEach((q, i) => { g += `<circle cx="${x(i)}" cy="${y(q)}" r="${i === best ? 6 : 4}" fill="${col[d]}" stroke="#191919" stroke-width="2"/>`; });
    g += `<text class="v" x="${x(best)}" y="${y(v[best]) - 12}" text-anchor="middle">${NAME[d]} এখানে সেরা</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
/** Two bars a group. */
function bars(groups, max, colors) {
  const W = 654, H = 196, x = (i) => 120 + i * 207, y = (v) => 22 + (1 - v / max) * 138;
  let g = [0, 25, 50, 75].filter((v) => v <= max).map((v) => `<line x1="44" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? GRID : AXIS}"/><text x="38" y="${y(v) + 4}" text-anchor="end">${bn(v)}%</text>`).join('');
  groups.forEach(({ name, v }, i) => {
    v.forEach((q, j) => { const a = x(i) + (j ? 1 : -45), b = y(q), w = 44; g += `<path d="M${a} ${y(0)}V${b + 4}q0-4 4-4h${w - 8}q4 0 4 4V${y(0)}Z" fill="${colors[j]}"/><text class="v" x="${a + w / 2}" y="${b - 6}" text-anchor="middle">${bn(Math.round(q))}</text>`; });
    g += `<text x="${x(i)}" y="${H - 14}" text-anchor="middle" class="v">${name}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
const summary = `<h1>বর্তমান ADX ইঞ্জিন: মূল তিনটি ফল</h1><p class="sub">M5, ডিসেম্বর ২০২৪ থেকে মে ২০২৬, প্রায় ১.৫৬ লাখ আসল ক্যান্ডেল। M1 ও M15-এ ছবিটি একই।</p>
<div class="card"><h2>১. এখনকার Main আসলে আপনার চাওয়া Middle</h2><p class="note">নিচে: আসল ট্রেন্ডের মাপ (ক্যান্ডেল)। ওপরে: ঐ মাপের ট্রেন্ড ও Sideways ঠিক ধরার গড় নম্বর (%)।</p>${key([[BLUE, 'Micro লাইন'], [ORANGE, 'Middle লাইন'], [AQUA, 'Main লাইন']])}${sizes()}</div>
<div class="card"><h2>২. ট্রেন্ড না থাকলেও লাইন একই রকম জ্বলে</h2><p class="note">কত % সময় লাইন কোনো দিক দেখায়। "ট্রেন্ডহীন" = একই ক্যান্ডেল, এলোমেলোভাবে উল্টানো।</p>${key([[BLUE, 'আসল BTC'], [ORANGE, 'ট্রেন্ডহীন ক্যান্ডেল']])}${bars(D.map((d) => ({ name: NAME[d], v: [A.stable[d].sided, A.noise[d].stable.sided] })), 88, [BLUE, ORANGE])}</div>
<div class="card" style="margin:0"><h2>৩. শক্তির সংখ্যা এখনকার অবস্থা বলে, সামনের নয়</h2><p class="note">Main লাইন, সংখ্যা যত বড়।</p>${key([[BLUE, 'আসল ট্রেন্ড সত্যিই চলছিল'], [ORANGE, 'পরের ১১০ ক্যান্ডেলে দাম সেদিকে গেছে']])}${bars(A.strength.main.map((r, i) => ({ name: ['১৫–৩৪', '৩৫–৫৯', '৬০+'][i], v: [r.trueTrend, r.wentItsWay] })), 92, [BLUE, ORANGE])}</div>`;

// the examples
const k = load('M5'), ref = atrRef(k), yard = measureTruth(k, ref), T = Object.fromEntries(D.map((d) => [d, truthOf(k, ref, yard[d]).side])), N = await engineNets('M5');
const side = (i, j) => { const v = N[3 * i + j]; return v >= 15 ? 1 : v <= -15 ? -1 : 0; }, tone = (s) => (s > 0 ? BULL : s < 0 ? BEAR : FLAT);
function example(a, b, from, to) {
  const W = 654, H = 344, n = b - a + 1, left = 96, w = (W - left - 4) / n, x = (i) => left + (i - a) * w, cs = Array.from({ length: n }, (_, q) => a + q);
  const hi = Math.max(...cs.map((i) => k.h[i])), lo = Math.min(...cs.map((i) => k.l[i])), y = (p) => 8 + ((hi - p) / (hi - lo)) * 190;
  let g = `<rect x="${x(from)}" y="4" width="${(to - from + 1) * w}" height="198" fill="${tone(T.main[from])}" opacity=".13"/>`;
  for (const i of cs) { const c = k.c[i] >= k.o[i] ? '#8f8f8f' : '#565656', m = x(i) + w / 2, t = y(Math.max(k.o[i], k.c[i])), h = Math.max(1, Math.abs(y(k.o[i]) - y(k.c[i]))); g += `<path d="M${m} ${y(k.h[i])}V${y(k.l[i])}" stroke="${c}"/><rect x="${m - w * 0.36}" y="${t}" width="${w * 0.72}" height="${h}" fill="${c}"/>`; }
  const strip = (label, yy, of, h) => { g += `<text x="${left - 8}" y="${yy + h / 2 + 4.5}" text-anchor="end" class="v">${label}</text>`; for (let i = a; i <= b;) { let e = i; while (e < b && of(e + 1) === of(i)) e++; const s = of(i), hh = s ? h : 4; g += `<rect x="${x(i)}" y="${yy + (h - hh) / 2}" width="${Math.max(0.8, (e - i + 1) * w - 0.8)}" height="${hh}" rx="1.5" fill="${tone(s)}"/>`; i = e + 1; } };
  strip('আসল Main', 212, (i) => T.main[i], 20);
  strip('Main লাইন', 236, (i) => side(i, 2), 20);
  strip('আসল Middle', 268, (i) => T.middle[i], 13); strip('Middle লাইন', 285, (i) => side(i, 1), 13);
  strip('আসল Micro', 311, (i) => T.micro[i], 13); strip('Micro লাইন', 328, (i) => side(i, 0), 13);
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
const day = (i) => bn(new Date(k.t[i]).toISOString().slice(0, 10).split('-').reverse().join('-'));
const lost = (a, b, d) => { let c = 0, on = 0; for (let i = a; i <= b; i++) { if (side(i, 2) === d) on++; else if (side(i - 1, 2) === d) c++; } return [c, Math.round((100 * on) / (b - a + 1))]; };
const started = (a, b) => { let c = 0, on = 0; for (let i = a; i <= b; i++) { const s = side(i, 2); if (s) on++; if (s && s !== side(i - 1, 2)) c++; } return [c, Math.round((100 * on) / (b - a + 1))]; };
const cases = [['একটি আসল uptrend', 121459, 121583, 1], ['একটি আসল downtrend', 88538, 88643, -1], ['একটি আসল Sideways', 106238, 106329, 0]];
const examples = `<h1>আসল ট্রেন্ড বনাম এখনকার লাইন (M5)</h1><p class="sub">এগুলো সবচেয়ে খারাপ নয়, একদম সাধারণ উদাহরণ (সংখ্যাগুলো median)। "আসল" মানে পরে পেছনে তাকিয়ে মাপা।</p>${key([[BULL, 'Bullish'], [BEAR, 'Bearish'], [FLAT, 'দিক নেই / Sideways']])}<div style="height:10px"></div>
${cases.map(([name, a, b, d], q) => { const [c, on] = d ? lost(a, b, d) : started(a, b); return `<div class="card"${q === 2 ? ' style="margin:0"' : ''}><h2>${name}</h2><p class="note">${day(a)}, ${bn(b - a + 1)} ক্যান্ডেল। ${d ? `Main লাইন ঠিক দিকে ছিল মাত্র ${bn(on)}% সময়, মাঝপথে ${bn(c)} বার হারিয়েছে।` : `ট্রেন্ড নেই, তবু Main লাইন ${bn(on)}% সময় দিক দেখিয়েছে, ${bn(c)} বার নতুন করে শুরু হয়েছে।`}</p>${example(a - 18, b + 18, a, b)}</div>`; }).join('')}`;

const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
for (const [name, body] of [['01-summary', summary], ['02-examples', examples]]) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, `png/${name}.png`), fullPage: true });
}
await browser.close();
