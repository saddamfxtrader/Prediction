/*
 * The pictures of the CONFIRMED mockup: the app's own drawing with design/confirmCard.js and confirmLines.js in the place of its card and lines (src/ is not changed),
 * at the moments of data/confirmed-moments.json.
 *   png/16-confirm-looks.png the three looks · 17-confirm-moments.png look 2 (or argument 4) at four moments · 18-confirm-days.png two days by lot
 *   node …/pictures-confirm.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> [16,17,18] [look]
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, MS, load, rng } from '../lib/candles.js';
import { setup } from '../lib/setup.js';
import { page } from '../lib/server.mjs';
import { swings } from './confirm.mjs';
import { SWING, BACK, YOUNG } from '../lib/confirmed.js';
const fonts = path.join(process.argv[2] ?? '.', 'node_modules/@fontsource'), only = process.argv[3]?.split(','), look = process.argv[4] ?? '1', face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = (w) => `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#efefef;font:15px/1.5 IN,NB,sans-serif;width:${w}px;padding:22px}
h1{font-size:22px;margin:0 0 4px}.sub{color:#9c9c9c;font-size:14px;margin:0 0 16px}
.card{background:#191919;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px;margin:0 0 14px}
h2{font-size:17px;margin:0 0 2px}.note{color:#b4b4b4;font-size:14px;margin:0 0 10px}canvas,svg{display:block;border-radius:8px}canvas+canvas{margin-top:10px}`;
const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/confirmed-moments.json'))).pick, bn = (s) => String(s).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]), when = (id) => { const d = new Date(M[id].t); return bn(`${d.getUTCDate()} ডিসেম্বর, ${d.toISOString().slice(11, 16)} UTC`); };
const cv = (m, w, l = look, s = '16:9', row = '') => `<canvas data-m="${m}" data-w="${w}" data-l="${l}" data-s="${s}" data-row="${row}"></canvas>`;
const LOOK = { 1: ['মকআপ ১: লেখা একই, নিচে "✓ CONFIRMED"', 'BULL SIDE ONLY লেখাটি থাকে, বাক্স পুরো রঙে ভরে যায়, কারণের জায়গায় ✓ CONFIRMED।'], 2: ['মকআপ ২: লেখাই বদলে "BULL CONFIRMED"', 'দুটি টিক আর নতুন লেখা; নিচে আগের মতো কারণ থাকে।'], 3: ['মকআপ ৩: ডানে গোল টিক', 'লেখা ও কারণ দুটোই আগের মতো; শুধু ভরাট রং আর গোল টিক যোগ হয়।'] };
const SEE = { bull: ['BULL, CONFIRMED', 'বাক্স ভরাট। যে গভীরতা নিজে নিশ্চিত, তার তীরে সাদা কিনারা আর chart-এর লাইনের মাঝে সাদা দাগ।'], bear: ['BEAR, CONFIRMED', 'একই নিয়ম, উল্টো দিকে।'], plain: ['দিক আছে, কিন্তু নিশ্চিত নয়', 'এটি এখনকার অ্যাপের মতোই দেখায়: হালকা বাক্স, টিক নেই।'], wait: ['WAIT', 'বদলায়নি।'] };

/** Two days of the Validation part, drawn by lot: price, the card, and what the first yardstick says looking back. */
function days() {
  const S = setup('M5', { second: true }), { k, ref, n = k.n } = S, st = (tf) => { const z = fs.readFileSync(path.join(ROOT, `.data/state-${tf}.i8`)); return new Int8Array(z.buffer, z.byteOffset, z.length); }, X = st('M5'), Y = st('M15'), o = load('M15'), w = swings(k, ref, SWING.M5.main), r = rng(23), [a, b] = S.P.val[0];
  const q15 = (i) => { const t = Math.floor((k.t[i] + MS.M5) / MS.M15) * MS.M15 - MS.M15; let lo = 0, hi = o.n; while (lo < hi) { const m = (lo + hi) >> 1; if (o.t[m] <= t) lo = m + 1; else hi = m; } return Y[12 * (lo - 1) + 8]; };
  const card = (i) => { const s = X[12 * i + 8]; if (!s || q15(i) === -s || Math.abs(X[12 * i + 10]) === 7 || X[12 * i + 4] === -s) return 0; return Math.abs(X[12 * i + 9]) === 3 && Math.abs(X[12 * i + 10]) !== 6 && w.dir[i] === s && w.back[i] < BACK && w.age[i] <= YOUNG * 110 ? 2 * s : s; };
  const W = 936, H = 210, INK = { 1: '#2f8f82', 2: '#53d3c2', [-1]: '#a8524f', [-2]: '#ff8a80', 0: '#3a3a3a' };
  return [0, 1].map(() => {
    const i0 = a + Math.floor(r() * ((b - a) / 288 - 2)) * 288, x = (i) => 2 + ((W - 4) * (i - i0)) / 576, I = Array.from({ length: 576 }, (_, j) => i0 + j), hi = Math.max(...I.map((i) => k.h[i])), lo = Math.min(...I.map((i) => k.l[i])), y = (p) => 8 + ((H - 16) * (hi - p)) / (hi - lo);
    const strip = (f, top, h) => { let out = '', from = i0; for (let i = i0 + 1; i <= i0 + 576; i++) if (i === i0 + 576 || f(i) !== f(from)) { out += `<rect x="${x(from).toFixed(1)}" y="${top}" width="${(x(i) - x(from)).toFixed(1)}" height="${h}" fill="${INK[f(from)]}"/>`; from = i; } return out; };
    const price = `<path d="${I.map((i, j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)} ${y(k.c[i]).toFixed(1)}`).join('')}" fill="none" stroke="#efefef" stroke-width="1.6"/>`, d = (i) => new Date(k.t[i]).toISOString().slice(0, 10);
    const said = I.filter((i) => Math.abs(card(i)) === 2), good = said.filter((i) => S.truth.main[i] === Math.sign(card(i))).length;
    return `<div class="card"><h2>${bn(d(i0))} থেকে ২ দিন (UTC)</h2><p class="note">CONFIRMED ছিল ${bn(Math.round((100 * said.length) / 576))}% সময়${said.length ? `; তার ${bn(Math.round((100 * good) / said.length))}% ঠিক (প্রথম মাপকাঠি)` : ''}।</p><svg width="${W}" height="${H + 62}">${price}<text x="2" y="${H + 12}" fill="#b4b4b4" font-size="12">কার্ড</text>${strip(card, H + 16, 16)}<text x="2" y="${H + 46}" fill="#b4b4b4" font-size="12">পরে পেছনে তাকিয়ে আসল Main</text>${strip((i) => 2 * S.truth.main[i], H + 50, 10)}</svg></div>`;
  }).join('');
}
const pages = {
  16: [720, 'png/16-confirm-looks.png', () => `<h1>CONFIRMED: তিন মকআপ</h1><p class="sub">আসল BTCUSDT, একই দুই মুহূর্ত (${when('bull')} ও ${when('bear')})। অ্যাপের কোড বদলানো হয়নি।</p><div class="card"><h2>এখনকার অ্যাপ</h2><p class="note">নিশ্চিত হোক বা না হোক, একই রকম দেখায়।</p>${cv('bull', 646, 0, '16:9', 1)}${cv('bear', 646, 0, '16:9', 1)}</div>${[1, 2, 3].map((l) => `<div class="card"><h2>${LOOK[l][0]}</h2><p class="note">${LOOK[l][1]}</p>${cv('bull', 646, l, '16:9', 1)}${cv('bear', 646, l, '16:9', 1)}</div>`).join('')}`],
  17: [720, 'png/17-confirm-moments.png', () => `<h1>মকআপ ${bn(look)}, পুরো ছবিতে</h1><p class="sub">মুহূর্তগুলো লটারি করে নেওয়া, বেছে সুন্দরটি নয়।</p>${Object.keys(SEE).map((m) => `<div class="card"><h2>${SEE[m][0]}</h2><p class="note">${SEE[m][1]} ${when(m)}।</p>${cv(m, 646)}</div>`).join('')}<div class="card"><h2>PiP-এর অন্য দুই আকারে</h2><p class="note">বর্গাকার ও লম্বা।</p><div style="display:flex;gap:14px;align-items:flex-start">${cv('bull', 352, look, '1:1')}${cv('bull', 280, look, '9:16').replace('<canvas', '<canvas style="margin-top:0"')}</div></div>`],
  18: [1010, 'png/18-confirm-days.png', () => `<h1>কার্ড সময় ধরে কেমন চলে</h1><p class="sub">লটারি করে নেওয়া দুই জায়গা, যাচাইয়ের ডেটা থেকে। উজ্জ্বল সবুজ বা লাল: CONFIRMED। গাঢ় সবুজ বা লাল: শুধু SIDE ONLY। ধূসর: WAIT (নিচের দাগে Sideways)।</p>${days()}`],
};
await Promise.all(Object.entries(pages).filter(([id]) => !only || only.includes(id)).map(async ([, [w, file, body]]) => {
  const p = await page(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css(w)}</style><body>${body()}<script type="module">
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import { trendHistory } from '/src/analyzers/trend.js';
import { confirm } from '/mockups/adx-v2/lib/confirmed.js';
import { trendOf } from '/mockups/adx-v2/design/confirmCard.js';
import * as app from '/src/ui/pipDraw.js';
import * as mock from '/mockups/adx-v2/confirmed/pipDraw.js';
const M = ${JSON.stringify(M)}, list = [...document.querySelectorAll('canvas')], sim = list.length && makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json()), MS = { M1: 6e4, M5: 3e5, M15: 9e5 };
await document.fonts.ready; window.said = [];
for (const cv of list) {
  const { m, w, l, s, row } = cv.dataset, T = M[m].t, f = frameOf(s), { after, running } = modelsAt(sim, T, 3), x = sim.candle(T), adx = sim.adxAt(T, running), now = T + 18e4;
  const c1 = sim.finished('M1', now), c15 = sim.finished('M15', now), h1 = trendHistory(c1, 'M1').rows, h15 = trendHistory(c15, 'M15').rows, side = (rows, tf, my) => { const at = new Map(rows.map((r) => [r.t, r.main.side])); return (t) => at.get(Math.floor((t + MS[my]) / MS[tf]) * MS[tf] - MS[tf]) ?? 0; };
  const r15 = confirm(c15, h15, 'M15'), r5 = confirm(x.done, adx.rows, 'M5', side(h15, 'M15', 'M5')), r1 = confirm(c1, h1, 'M1', side(adx.rows, 'M5', 'M1'));
  globalThis.confirmLook = Number(l) || 1;
  const on = l !== '0', view = on ? mock : app, model = { ...after, chart: app.chartOf(x.recent, running, 'M5', x.ranges, after.chart.left, x.smc), adx: on ? { ...adx, rows: r5 } : adx, ...(on ? { trend: trendOf({ M1: r1.at(-1), M5: r5.at(-1), M15: r15.at(-1) }) } : {}) };
  const big = row ? document.createElement('canvas') : cv; big.width = f.width; big.height = f.height;
  view.drawPip(big.getContext('2d'), model, { width: f.width, height: f.height, radius: f.radius, base: f.base });
  if (row) { const cut = f.height * 0.822, hh = f.height * 0.098; cv.width = f.width; cv.height = hh; cv.getContext('2d').drawImage(big, 0, cut, f.width, hh, 0, 0, f.width, hh); }
  cv.style.width = w + 'px'; window.said.push([m, l, model.trend.bias, Object.fromEntries(['M1', 'M5', 'M15'].map((id) => [id, ['micro', 'middle', 'main'].map((d) => (model.trend[id][d].sure ? 1 : 0)).join('')]))]);
}
window.ready = true;
</script></body></html>`, { viewport: { width: w, height: 400 }, deviceScaleFactor: 2 });
  console.log(file, JSON.stringify(await p.page.evaluate(() => window.said))); await p.page.screenshot({ path: path.join(ROOT, file), fullPage: true });
  await p.close();
}));
