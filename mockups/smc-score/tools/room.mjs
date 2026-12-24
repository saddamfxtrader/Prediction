/* The room each design takes, measured as it is drawn: node tools/room.mjs → data/room.json. Sizes in CSS px of the floating window. */
import fs from 'node:fs';
import { page } from './server.mjs';
const p = await page(`<!doctype html><meta charset="utf-8"><script type="module">import { start, moments, paint, DESIGNS } from '/mockups/smc-score/lib/scene.js'; import { pictureFrame } from '/src/ui/videoPip.js'; await start(); const out = [];
const cv = document.createElement('canvas'), m = moments.bull;
for (const size of ['wide', 'tall']) for (const css of [200, 260, 300]) { const now = paint(cv, m, null, { size, css }), W = cv.width, k = css / W;
  for (const d of Object.keys(DESIGNS)) { const all = Object.values(moments).filter((x) => x.id !== 'noData').map((x) => paint(cv, x, d, { size, css })), r = all[0], s = all.flatMap((x) => x.took.sizes);
    out.push({ size, css, d, own: r.took.own, panel: Math.round(r.took.panel), six: +r.took.six.toFixed(3), sixNow: +Math.min(1, now.L.smc.w / (r.took.six ? 1e9 : 1)).toFixed(3), numPx: [Math.min(...s), Math.max(...s)].map((x) => +(x * k).toFixed(1)), agePx: +(0.46 * 0.72 * r.L.line * r.took.six * k).toFixed(1), agePxNow: +(0.46 * 0.72 * r.L.line * k).toFixed(1), chart: [Math.round(now.L.chart.h), Math.round(r.L.chart.h)] }); } }
window.out = out; window.ready = true;</script>`), out = await p.page.evaluate(() => window.out); await p.close();
fs.writeFileSync(new URL('../data/room.json', import.meta.url), JSON.stringify(out, null, 1));
for (const x of out) console.log(x.size, x.css, x.d, x.own ? 'own row' : 'in line', `panel ${x.panel}px`, `six ×${x.six}`, `percent ${x.numPx.join('–')} css px`, `age ${x.agePxNow} → ${x.agePx}`, `chart ${x.chart.join(' → ')} px`);
