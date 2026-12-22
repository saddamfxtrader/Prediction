/*
 * The app before and now at the same real moments, each drawn by its own src/ files → png/1-before-after.png, png/2-one-trend.png, docs/pip-adx.png.
 *   node picture.mjs <folder with node_modules/@fontsource/{noto-sans-bengali,inter}> <a checkout of the version before (c356171)>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), repo = path.resolve(here, '../..'), [fontDir, before] = process.argv.slice(2), fonts = path.join(fontDir, 'node_modules/@fontsource');
const { page } = await import(path.join(repo, 'mockups/adx-v2/lib/server.mjs')), old = await import(path.join(before, 'mockups/adx-v2/lib/server.mjs'));
/** The app's floating window of a version at some moments, as data URLs. */
async function shots(open, list) {
  const p = await open(`<!doctype html><body><script type="module">
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as app from '/src/ui/pipDraw.js';
const sim = makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json());
window.shot = (T, s) => { const f = frameOf(s), { after, running } = modelsAt(sim, T, 3), x = sim.candle(T), cv = document.createElement('canvas'); cv.width = f.width; cv.height = f.height;
  app.drawPip(cv.getContext('2d'), { ...after, chart: app.chartOf(x.recent, running, 'M5', x.ranges, after.chart.left, x.smc), adx: sim.adxAt(T, running) }, { width: f.width, height: f.height, radius: f.radius, base: f.base });
  return { url: cv.toDataURL(), bias: after.trend.bias }; };
window.ready = true;
</script>`), out = {};
  for (const [t, s = '16:9'] of list) out[`${t} ${s}`] = await p.page.evaluate(([T, s]) => window.shot(T, s), [Date.parse(`2026-${t}Z`), s]);
  await p.close(); return out;
}
const PAIRS = [['12-15T05:40', 'শুধু নতুন নিয়মে CONFIRMED', 'দাম সোজা নামছে। আগের নিয়ম এই পুরো নামায় একবারও জ্বলেনি।'], ['12-09T12:00', 'দিক আছে, কিন্তু নিশ্চয়তা কম', 'আগে দুই রকম দিক একই দেখাত। এখন সংখ্যাই বলে এটি এখনো দুর্বল।']];
const TREND = ['12-10T01:00', '12-10T01:30', '12-10T01:45', '12-10T01:55'];
const [was, now] = await Promise.all([shots(old.page, PAIRS.map((x) => [x[0]])), shots(page, [...PAIRS.map((x) => [x[0]]), ...TREND.map((t) => [t]), ['12-15T05:40', '1:1'], ['12-15T05:40', '9:16']])]);
for (const [k, v] of Object.entries(now)) console.log(k, JSON.stringify(was[k]?.bias ?? null), '→', JSON.stringify(v.bias));
const face = (dir, f, w, name) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, dir, 'files', f)).toString('base64')})}`;
const css = `${[400, 600, 700].map((x) => face('noto-sans-bengali', `noto-sans-bengali-bengali-${x}-normal.woff2`, x, 'NB') + face('inter', `inter-latin-${x}-normal.woff2`, x, 'IN')).join('')}
*{box-sizing:border-box}body{margin:0;background:#0b0b0b;color:#efefef;font:15px/1.5 IN,NB,sans-serif;padding:22px}h1{font-size:23px;margin:0 0 14px}h2{font-size:18px;margin:0}.note{color:#b4b4b4;margin:0 0 10px}
.card{background:#191919;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px;margin:0 0 14px}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}img{display:block;width:100%;border-radius:8px}b{display:block;margin:0 0 5px;color:#b4b4b4}.now{color:#53d3c2}`;
const bn = (s) => s.replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]), hour = (t) => `${bn(String(Number(t.slice(3, 5))))} ডিসেম্বর, ${bn(t.slice(6))} UTC`;
const { chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright'), browser = await chromium.launch();
async function sheet(file, w, body) { const pg = await browser.newPage({ viewport: { width: w, height: 400 }, deviceScaleFactor: 1.5 }); await pg.setContent(`<!doctype html><html lang="bn"><meta charset="utf-8"><style>${css}</style><body>${body}`); await pg.evaluate(() => document.fonts.ready); await pg.screenshot({ path: file, fullPage: true }); await pg.close(); console.log('wrote', file); }
fs.mkdirSync(path.join(here, 'png'), { recursive: true });
const img = (o, t, s = '16:9') => `<img src="${o[`${t} ${s}`].url}">`;
await sheet(path.join(here, 'png/1-before-after.png'), 1180, `<h1>আগে ও পরে, একই মুহূর্ত</h1>${PAIRS.map(([t, h, n]) => `<div class="card"><h2>${h}</h2><p class="note">${n} (${hour(t)})</p><div class="two"><div><b>আগে</b>${img(was, t)}</div><div><b class="now">এখন</b>${img(now, t)}</div></div></div>`).join('')}`);
await sheet(path.join(here, 'png/2-one-trend.png'), 1180, `<h1>একটি ট্রেন্ডে নিশ্চয়তা কীভাবে বাড়ে</h1><div class="two">${TREND.map((t) => `<div><b class="now">${hour(t)}</b>${img(now, t)}</div>`).join('')}</div>`);
fs.writeFileSync(path.join(process.env.SHAPES ?? here, 'shapes.json'), JSON.stringify([now['12-15T05:40 1:1'].url, now['12-15T05:40 9:16'].url]));
await browser.close();
