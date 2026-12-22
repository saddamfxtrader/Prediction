/*
 * The pictures of step 4: the app before (before/pipDraw.js with the old engine's numbers) and the app now (its own src/ files, not a mockup),
 * at the same real moments (data/moments.json), the rest of the picture the same.
 *   png/13-before-after.png · 14-app-now.png · 15-side-by-side.png (the pull request's) · docs/pip-adx.png (the README's)
 *   node mockups/adx-v2/tools/pictures4.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> [13,14,15,docs]
 * (the ones kept in png/ were reduced to 256 colours afterwards)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from '../lib/server.mjs';
const fonts = path.join(process.argv[2] ?? '.', 'node_modules/@fontsource'), only = process.argv[3]?.split(','), face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = (w) => `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#efefef;font:15px/1.5 IN,NB,sans-serif;width:${w}px;padding:22px}
h1{font-size:22px;margin:0 0 4px}.sub{color:#9c9c9c;font-size:14px;margin:0 0 16px}
.card{background:#191919;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px;margin:0 0 14px}
h2{font-size:17px;margin:0 0 2px}.note{color:#b4b4b4;font-size:14px;margin:0 0 10px}canvas{display:block;border-radius:8px}
.b{display:block;font-size:14px;margin:0 0 5px;color:#b4b4b4}.b+canvas{margin-bottom:12px}.now{color:#53d3c2;font-weight:600}`;
const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/moments.json')));
const SEE = {
  down: ['Downtrend', 'আগে তিন লাইনই candle-এর নিচে থাকত, দিক বুঝতে রং দেখতে হতো। এখন bearish লাইন candle-এর উপরে।'],
  pullback: ['Pullback', 'Main ও Middle নিচে (▲) রয়ে গেছে, শুধু Micro উপরে গেছে (▼): uptrend-এর ভেতরে সাময়িক নামা।'],
  change: ['ট্রেন্ড বদল', 'উপরের bearish লাইন হলুদ হয়ে ফাঁপা বৃত্তে শেষ, নিচে ভরাট বিন্দু দিয়ে bullish শুরু।'],
  flat: ['Sideways', 'এখন Main চিকন ধূসর, কার্ড বলে WAIT।'],
};
const when = (id) => { const d = new Date(M[id].t); return `${d.getUTCDate()} ডিসেম্বর, ${d.toISOString().slice(11, 16)} UTC`.replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]); };
const cv = (d, m, w, shape = '16:9') => `<canvas data-d="${d}" data-m="${m}" data-w="${w}" data-s="${shape}"></canvas>`;
const pages = {
  13: [720, path.join(ROOT, 'png/13-before-after.png'), `<h1>আগে ও পরে</h1><p class="sub">একই মুহূর্ত, আসল BTCUSDT ডেটা। বদলেছে শুধু ADX লাইন আর তার কার্ড (নিচ থেকে দ্বিতীয় লাইন)।</p>${Object.keys(SEE).map((m) => `<div class="card"><h2>${SEE[m][0]}</h2><p class="note">${SEE[m][1]} (${when(m)})</p><span class="b">আগে</span>${cv('was', m, 646)}<span class="b now">এখন</span>${cv('now', m, 646)}</div>`).join('')}`],
  14: [720, path.join(ROOT, 'png/14-app-now.png'), `<h1>এখনকার অ্যাপ</h1><p class="sub">FAST CHANGE-এর মুহূর্ত (${when('fast')}): PiP-এর তিন আকারে।</p>${cv('now', 'fast', 676)}<div style="display:flex;gap:14px;margin-top:14px">${cv('now', 'fast', 372, '1:1')}${cv('now', 'fast', 290, '9:16')}</div>`],
  15: [1180, path.join(ROOT, 'png/15-side-by-side.png'), `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px"><b class="b" style="font-size:18px">আগে</b><b class="b now" style="font-size:18px">এখন</b>${['down', 'pullback', 'change'].map((m) => `<div style="grid-column:1/3;margin-bottom:-8px"><h2>${SEE[m][0]}</h2><span class="note">${when(m)}</span></div>${cv('was', m, 561)}${cv('now', m, 561)}`).join('')}</div>`],
  docs: [640, path.join(ROOT, '../../docs/pip-adx.png'), null],
};
await Promise.all(Object.entries(pages).filter(([id]) => !only || only.includes(id)).map(async ([id, [w, file, body]]) => {
  const p = await page(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css(w)}${body ? '' : 'body{padding:0}canvas{border-radius:0}'}</style><body>${body ?? cv('now', 'pullback', 640)}<script type="module">
import { paint, momentOf } from '/mockups/adx-v2/design/draw.js';
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as app from '/src/ui/pipDraw.js';
const M = ${JSON.stringify(M)}, sim = makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json());
await document.fonts.ready;
for (const cv of document.querySelectorAll('canvas')) {
  const { d, m, w, s } = cv.dataset, T = M[m].t;
  if (d === 'was') { await paint(cv, 'now', T, { css: Number(w), shape: s }); continue; }
  const f = frameOf(s), { after, running } = modelsAt(sim, T, 3), x = sim.candle(T);
  cv.width = f.width; cv.height = f.height; cv.style.width = w + 'px';
  app.drawPip(cv.getContext('2d'), { ...after, chart: app.chartOf(x.recent, running, 'M5', x.ranges, after.chart.left, x.smc), adx: sim.adxAt(T, running) }, { width: f.width, height: f.height, radius: f.radius, base: f.base });
}
window.ready = true;
</script></body></html>`, { viewport: { width: w, height: 400 }, deviceScaleFactor: 2 });
  if (body) await p.page.screenshot({ path: file, fullPage: true }); else await (await p.page.$('canvas')).screenshot({ path: file });
  await p.close(); console.log('wrote', path.relative(path.join(ROOT, '../..'), file));
}));
