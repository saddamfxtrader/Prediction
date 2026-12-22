/* Real moments drawn by the app, with the box as it is now (look 0) and in the three looks → <out>/<moment>-<look>-<shape>.png (whole picture) and data about the box.   node shots.mjs <out> */
import fs from 'node:fs'; import path from 'node:path'; import { page } from '../lib/server.mjs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
export const MOMENTS = { 'bear-plain': '12-10T01:00', 'bear-hint': '12-10T01:45', 'bear-sure': '12-10T01:55', 'bull-plain': '12-12T00:50', 'bull-hint': '12-12T01:05', 'bull-sure': '12-12T01:35', wait: '12-10T12:00' };
const p = await page(`<!doctype html><body><script type="module">
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as app from '/src/ui/pipDraw.js';
const sim = makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json()), kept = new Map();
window.shot = (T, s, look) => { const f = frameOf(s); if (!kept.has(T)) { const { after, running } = modelsAt(sim, T, 3), x = sim.candle(T); kept.set(T, { ...after, chart: app.chartOf(x.recent, running, 'M5', x.ranges, after.chart.left, x.smc), adx: sim.adxAt(T, running) }); }
  const m = kept.get(T), cv = document.createElement('canvas'); cv.width = f.width; cv.height = f.height; let box = null; globalThis.hintLook = look; globalThis.hintSeen = (b) => { box = b; };
  app.drawPip(cv.getContext('2d'), m, { width: f.width, height: f.height, radius: f.radius, base: f.base }); return { url: cv.toDataURL(), bias: m.trend.bias, box, w: f.width, h: f.height }; };
window.ready = true;
</script>`), seen = {};
for (const [id, t] of Object.entries(MOMENTS)) for (const s of ['16:9', '1:1', '9:16']) for (const look of [0, 1, 2, 3]) {
  if (s !== '16:9' && !id.endsWith('hint')) continue;
  const r = await p.page.evaluate(([T, s, l]) => window.shot(T, s, l), [Date.parse(`2026-${t}Z`), s, look]), name = `${id}-${look}-${s.replace(':', 'x')}`;
  fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(r.url.split(',')[1], 'base64')); seen[name] = { t, bias: r.bias, box: r.box, w: r.w, h: r.h };
}
await p.close(); fs.writeFileSync(path.join(out, 'seen.json'), JSON.stringify(seen, null, 1)); for (const [k, v] of Object.entries(seen)) if (k.includes('-2-')) console.log(k, JSON.stringify(v.bias), v.w, v.h, Math.round(v.box.u));
