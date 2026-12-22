/*
 * The pictures of step 2, from data/*.json and the real M5 candles (dark, for a phone's width):
 *   png/03-step2.png           what each layer gave · the recommended line against the present one · Main and CHoCH
 *   png/04-step2-examples.png  the same three typical stretches as in step 1: true trend, present line, recommended line
 *   node mockups/adx-v2/tools/pictures2.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}>
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from '../lib/candles.js';
import { bench, DEPTHS, TFS } from '../lib/research.js';
import { chosen } from '../lib/chosen.js';
import { engineNets } from '../lib/engine.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const fonts = path.join(process.argv[2] ?? '.', 'node_modules/@fontsource'), face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = `${[400, 600, 700].map((w) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${w}-normal.woff2`, w, 'NB') + face('inter', `inter-latin-${w}-normal.woff2`, w, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#efefef;font:15px/1.5 IN,NB,sans-serif;width:720px;padding:22px}
h1{font-size:22px;margin:0 0 4px}.sub{color:#9c9c9c;font-size:14px;margin:0 0 16px}
.card{background:#191919;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:16px 16px 12px;margin:0 0 14px}
h2{font-size:17px;margin:0 0 2px}.note{color:#9c9c9c;font-size:13.5px;margin:0 0 8px}
.key{display:flex;gap:16px;font-size:13.5px;color:#9c9c9c;margin:4px 0 2px;flex-wrap:wrap}.key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
svg{display:block;width:100%}text{font-family:IN,NB,sans-serif;fill:#9c9c9c;font-size:13px}.v{fill:#efefef;font-weight:600}`;
const BLUE = '#338ced', ORANGE = '#e76624', MUTE = '#5b5b5b', GRID = '#303030', AXIS = '#474747', BULL = '#12b5a0', BEAR = '#ff5c5c', FLAT = '#5b5b5b', NAME = { micro: 'Micro', middle: 'Middle', main: 'Main' };
const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]), read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f))), mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const key = (rows) => `<div class="key">${rows.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;
const C = Object.fromEntries(TFS.map((tf) => [tf, read(`chosen-${tf}.json`)])), J = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((l) => [l, read(`judge-${l}.json`)]));

/** The match after every layer, mean of the three timeframes: the kept ones in blue, what was tried on top of them in grey. */
function layers() {
  const W = 654, rows = [], best = (l, d, not = /^$/) => Math.max(...J[l][d].filter((o) => !not.test(o.id)).map((o) => mean(o.R.map((r) => r.match))));
  const names = [['present', 'এখনকার ইঞ্জিন'], ['1', 'Layer 1: নতুন মাপ + EMA slope'], ['2', 'Layer 2: শুরু-শেষের আলাদা সীমা'], ['3', '+ Sideways filter (সেরাটি)'], ['4', '+ ADX / R² / KAMA (সেরাটি)'], ['5', '+ CHoCH / BOS (সেরাটি)'], ['6', '+ অন্য টাইমফ্রেম (সেরাটি)'], ['7', '৪১টি তথ্য একসাথে, neural network']];
  const val = (id, d) => (id === 'present' ? mean(TFS.map((t) => C[t][d].old.match)) : id === '1' ? mean(J[1][d].find((o) => o.id === 'ema').R.map((r) => r.match)) : id === '2' ? mean(TFS.map((t) => C[t][d].new.match)) : id === '7' ? mean(J[7][d].find((o) => o.id.startsWith('ceiling')).R.map((r) => r.match)) : best(id, d));
  const col = 134, x0 = 252, h = 27; let g = '';
  DEPTHS.forEach((d, q) => { g += `<text class="v" x="${x0 + q * col}" y="14">${NAME[d]}</text>`; });
  names.forEach(([id, name], r) => { const y = 24 + r * h + (r > 2 ? 12 : 0); g += `<text x="${x0 - 10}" y="${y + 15}" text-anchor="end"${r < 3 ? ' class="v"' : ''}>${name}</text>`; DEPTHS.forEach((d, q) => { const v = val(id, d), w = (v / 65) * 92, a = x0 + q * col; g += `<path d="M${a} ${y + 2}h${w - 4}q4 0 4 4v9q0 4-4 4h${-(w - 4)}Z" fill="${id === 'present' ? ORANGE : r < 3 ? BLUE : MUTE}"/><text class="v" x="${a + w + 6}" y="${y + 15}">${bn(v.toFixed(0))}</text>`; }); rows.push(id); });
  const yy = 24 + 3 * h + 5; g += `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" stroke="${GRID}"/>`;
  return `<svg viewBox="0 0 ${W} ${24 + 8 * h + 16}">${g}</svg>`;
}
/** Two bars a group. */
function bars(groups, max, colors, unit = '%', digits = 0, ticks = [0, 25, 50, 75]) {
  const W = 654, H = 190, gap = (W - 60) / groups.length, x = (i) => 56 + gap * (i + 0.5), y = (v) => 22 + (1 - v / max) * 132;
  let g = ticks.filter((v) => v <= max).map((v) => `<line x1="44" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? GRID : AXIS}"/><text x="38" y="${y(v) + 4}" text-anchor="end">${bn(v)}${unit}</text>`).join('');
  groups.forEach(({ name, v }, i) => { v.forEach((q, j) => { const w = 44, a = x(i) + (j ? 1 : -45), b = Math.min(y(q), y(0) - 5); g += `<path d="M${a} ${y(0)}V${b + 4}q0-4 4-4h${w - 8}q4 0 4 4V${y(0)}Z" fill="${colors[j]}"/><text class="v" x="${a + w / 2}" y="${b - 6}" text-anchor="middle">${bn(q.toFixed(digits))}</text>`; }); g += `<text x="${x(i)}" y="${H - 14}" text-anchor="middle" class="v">${name}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
const M = (d, w, k) => mean(TFS.map((t) => C[t][d][w][k])), strong = read('strong.json');
const summary = `<h1>ধাপ ২: কোন Layer কতটা কাজে লাগল</h1><p class="sub">Validation (ডিসেম্বর ২০২৫ – মে ২০২৬), M1, M5 ও M15-এর গড়।</p>
<div class="card"><h2>১. টিকেছে শুধু প্রথম দুটি Layer</h2><p class="note">মিলের নম্বর: লাইন আর আসল ট্রেন্ড কতটা মেলে। ০ = আন্দাজ, ১০০ = নিখুঁত। Layer 2-র আসল লাভ স্থিরতায়: Main-এ নতুন দিক শুরু হয় ৬২% কম। ধূসরগুলো Layer 2-এর ওপর বসিয়ে দেখা। শেষেরটি এখানে এগিয়ে, কিন্তু আলাদা দ্বিতীয় মাপকাঠিতে পিছিয়ে, তাই বাদ।</p>${key([[ORANGE, 'এখনকার'], [BLUE, 'রাখার সুপারিশ'], [MUTE, 'পরীক্ষা করা, বাদ']])}${layers()}</div>
<div class="card"><h2>২. Main লাইন: এখনকার বনাম সুপারিশ</h2>${key([[ORANGE, 'এখনকার'], [BLUE, 'সুপারিশ']])}${bars([{ name: 'ঠিক দিকে', v: [M('main', 'old', 'right'), M('main', 'new', 'right')] }, { name: 'উল্টো দিকে', v: [M('main', 'old', 'wrong'), M('main', 'new', 'wrong')] }, { name: 'Sideways-এ মিথ্যা দিক', v: [M('main', 'old', 'false'), M('main', 'new', 'false')] }, { name: 'অক্ষত থাকা ট্রেন্ড', v: [M('main', 'old', 'unbroken'), M('main', 'new', 'unbroken')] }], 75, [ORANGE, BLUE])}</div>
<div class="card" style="margin:0"><h2>৩. Main "Strong" হলেও I CHoCH উল্টো দিকে থাকলে ভরসা কম</h2><p class="note">Main-এর শক্তি বেশি থাকার সময় কত % বার আসল Main ট্রেন্ড সত্যিই সেদিকে ছিল (Train + Validation)।</p>${key([[BLUE, 'I CHoCH একই দিকে'], [ORANGE, 'I CHoCH উল্টো দিকে']])}${bars(TFS.map((t) => ({ name: t, v: [strong[t].main.I.with, strong[t].main.I.against] })), 95, [BLUE, ORANGE])}</div>`;

// the examples of step 1 again
const S = bench('M5'), { k } = S, T = S.truth, N = await engineNets('M5'), L = Object.fromEntries(DEPTHS.map((d) => [d, chosen(S, d).side]));
const old = (j) => (i) => { const v = N[3 * i + j]; return v >= 15 ? 1 : v <= -15 ? -1 : 0; }, tone = (s) => (s > 0 ? BULL : s < 0 ? BEAR : FLAT);
function example(a, b, from, to) {
  const W = 654, H = 344, n = b - a + 1, left = 118, w = (W - left - 4) / n, x = (i) => left + (i - a) * w, cs = Array.from({ length: n }, (_, q) => a + q);
  const hi = Math.max(...cs.map((i) => k.h[i])), lo = Math.min(...cs.map((i) => k.l[i])), y = (p) => 8 + ((hi - p) / (hi - lo)) * 160;
  let g = `<rect x="${x(from)}" y="4" width="${(to - from + 1) * w}" height="168" fill="${tone(T.main[from])}" opacity=".13"/>`;
  for (const i of cs) { const c = k.c[i] >= k.o[i] ? '#8f8f8f' : '#565656', m = x(i) + w / 2, t = y(Math.max(k.o[i], k.c[i])), h = Math.max(1, Math.abs(y(k.o[i]) - y(k.c[i]))); g += `<path d="M${m} ${y(k.h[i])}V${y(k.l[i])}" stroke="${c}"/><rect x="${m - w * 0.36}" y="${t}" width="${w * 0.72}" height="${h}" fill="${c}"/>`; }
  const strip = (label, yy, of, h, strong) => { g += `<text x="${left - 8}" y="${yy + h / 2 + 4.5}" text-anchor="end"${strong ? ' class="v"' : ''}>${label}</text>`; for (let i = a; i <= b;) { let e = i; while (e < b && of(e + 1) === of(i)) e++; const s = of(i), hh = s ? h : 4; g += `<rect x="${x(i)}" y="${yy + (h - hh) / 2}" width="${Math.max(0.8, (e - i + 1) * w - 0.8)}" height="${hh}" rx="1.5" fill="${tone(s)}"/>`; i = e + 1; } };
  DEPTHS.slice().reverse().forEach((d, q) => { const y0 = 182 + q * 55, j = DEPTHS.indexOf(d); strip(`${NAME[d]}: আসল`, y0, (i) => T[d][i], 14); strip('এখনকার', y0 + 16, old(j), 14); strip('সুপারিশ', y0 + 32, (i) => L[d][i], 14, true); });
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
const day = (i) => bn(new Date(k.t[i]).toISOString().slice(0, 10).split('-').reverse().join('-')), share = (of, a, b, d) => { let on = 0, c = 0; for (let i = a; i <= b; i++) { const s = of(i); if (d ? s === d : s) on++; if (s && s !== of(i - 1)) c++; } return [Math.round((100 * on) / (b - a + 1)), c]; };
const cases = [['একটি আসল uptrend', 121459, 121583, 1], ['একটি আসল downtrend', 88538, 88643, -1], ['একটি আসল Sideways', 106238, 106329, 0]];
const examples = `<h1>একই তিনটি জায়গা, নতুন লাইনসহ (M5)</h1><p class="sub">ধাপ ১-এর ছবিতে যে তিনটি সাধারণ উদাহরণ ছিল, হুবহু সেগুলোই। "আসল" মানে পরে পেছনে তাকিয়ে মাপা।</p>${key([[BULL, 'Bullish'], [BEAR, 'Bearish'], [FLAT, 'দিক নেই / Sideways']])}<div style="height:10px"></div>
${cases.map(([name, a, b, d], q) => { const o = share(old(2), a, b, d), z = share((i) => L.main[i], a, b, d); return `<div class="card"${q === 2 ? ' style="margin:0"' : ''}><h2>${name}</h2><p class="note">${day(a)}, ${bn(b - a + 1)} ক্যান্ডেল। Main লাইন ${d ? 'ঠিক দিকে' : 'কোনো দিক দেখিয়েছে (মিথ্যা)'}: এখনকার ${bn(o[0])}% সময়, সুপারিশ ${bn(z[0])}%। দিক নতুন করে শুরু: ${bn(o[1])} বার বনাম ${bn(z[1])} বার।</p>${example(a - 18, b + 18, a, b)}</div>`; }).join('')}`;

const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
for (const [name, body] of [['03-step2', summary], ['04-step2-examples', examples]]) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, `png/${name}.png`), fullPage: true });
}
await browser.close();
