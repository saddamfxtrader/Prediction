/*
 * Step 4: do the app's own lines (src/ui/adxDraw.js) keep clear of the candles, the names, the floating line, the CHoCH / BOS words and each
 * other? The app's picture at every `step`-th M5 candle of 2026-12-11 … 19 (kept candles), in three window shapes, and the dashboard's
 * whole history zoomed out (board). node …/app-clear.mjs [step] → prints, data/app-clear.json (needs playwright; one browser page a shape, side by side)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from '../lib/server.mjs';
const step = Number(process.argv[2] ?? 7);
const html = `<!doctype html><script type="module">
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as app from '/src/ui/pipDraw.js';
import { adxBetween } from '/src/ui/adxDraw.js';
const sim = makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json()), M5 = 300_000, a = Date.parse('2026-12-11T00:00Z'), b = Date.parse('2026-12-19T10:00Z'), DEPTHS = ['micro', 'middle', 'main'];
window.run = async (shape, step) => {
  const board = shape === 'board', cv = document.createElement('canvas'), c = cv.getContext('2d'), fill = c.fillText.bind(c); let words = [];
  c.fillText = (s, x, y, ...z) => { if (/CHoCH|BOS/.test(s)) { const w = c.measureText(s).width, h = parseFloat(c.font.split(' ')[1]) * 0.36, x0 = c.textAlign === 'right' ? x - w : c.textAlign === 'center' ? x - w / 2 : x; words.push({ x0, x1: x0 + w, y0: y - h, y1: y + h }); } return fill(s, x, y, ...z); };
  const q = { pictures: 0, samples: 0, body: 0, wick: 0, names: 0, strip: 0, touch: 0, order: 0, pairs: 0, words: 0, wordHit: 0, wordBody: 0, by: { micro: 0, middle: 0, main: 0 }, tall: 0, ms: 0, worst: null };
  for (let T = a; T < b; T += step * M5) {
    const f = frameOf(board ? '1:1' : shape), { after, running } = modelsAt(sim, T, 3), x = sim.candle(T); cv.width = f.width; cv.height = f.height; words = [];
    const model = { ...after, chart: app.chartOf(board ? x.done : x.recent, running, 'M5', x.ranges, after.chart.left, x.smc), adx: sim.adxAt(T, running) }, t0 = performance.now();
    app.drawPip(c, model, { width: f.width, height: f.height, radius: f.radius, base: f.base, view: board ? { offset: 0, slot: 9 } : undefined }); q.ms += performance.now() - t0;
    const { py, area, list, slot, right } = globalThis.seenChart; q.pictures++; q.tall += (py(Math.min(...list.map((z) => z.l))) - py(Math.max(...list.map((z) => z.h)))) / area.h; q.words += words.length;
    const { at, plan } = globalThis.seenAdx, { strip, line } = plan.G, { unit, points } = plan, half = slot * app.CANDLE_BODY / 2, hits = new Set(), ys = points.map(() => ({})); let bad = 0;
    for (const { d, lane, pts } of at) for (let k = 0; k < pts.length; k++) {
      if (pts[k].t) (ys[k][lane] ??= []).push([DEPTHS.indexOf(d), pts[k].y, pts[k].t.w * unit]);
      const n = pts[k + 1]; if (!pts[k].t || !n?.t || n.cut || n.t.kind === 'dots') continue;
      for (let s = 0; s <= 8; s++) {
        const z = adxBetween(pts, k, s / 8), w = n.t.w * unit / 2, near = points[s < 4 ? k : k + 1]; if (z.x < area.x || z.x > right) continue; q.samples++;
        const top = py(Math.max(near.b.o, near.b.c)), bot = py(Math.min(near.b.o, near.b.c)), off = Math.abs(z.x - near.x);
        if (off < half && z.y + w > top + 1 && z.y - w < bot - 1) { q.body++; bad++; } else if (off < 3 && z.y + w > py(near.b.h) + 1 && z.y - w < py(near.b.l) - 1) q.wick++;
        if (z.x < area.x + plan.legend.widest && z.y - w < area.y + 0.32 * line) q.names++; if (z.y + w > area.y + area.h - strip + 1) q.strip++;
        words.forEach((o, i) => { if (z.x > o.x0 && z.x < o.x1 && z.y + w > o.y0 && z.y - w < o.y1 && n.t.kind !== 'none') { if (!hits.has(i)) q.by[d]++; hits.add(i); } });
      }
    }
    for (const o of words) { let on = 0; points.forEach(({ x, b: k }) => { const dx = Math.min(o.x1, x + half) - Math.max(o.x0, x - half), dy = Math.min(o.y1, py(Math.min(k.o, k.c))) - Math.max(o.y0, py(Math.max(k.o, k.c))); if (dx > 0 && dy > 0) on += dx * dy; }); if (on > 0.15 * (o.x1 - o.x0) * (o.y1 - o.y0)) q.wordBody++; }
    for (const y of ys) for (const lane of [1, -1]) { const o = (y[lane] ?? []).sort((m, n) => m[0] - n[0]); for (let i = 1; i < o.length; i++) { q.pairs++; const gap = lane * (o[i][1] - o[i - 1][1]); if (gap <= 0) q.order++; else if (gap < (o[i][2] + o[i - 1][2]) / 2 + 1) q.touch++; } }
    q.wordHit += hits.size; if (bad && (!q.worst || bad > q.worst[1])) q.worst = [new Date(T).toISOString().slice(5, 16), bad];
  }
  q.tall = +(100 * q.tall / q.pictures).toFixed(1); q.ms = +(q.ms / q.pictures).toFixed(2); q.wordShare = +(100 * q.wordHit / q.words).toFixed(1); return q;
};
window.ready = true;
</script>`;
const out = {};
await Promise.all(['16:9', '1:1', '9:16', 'board'].map(async (s) => { const p = await page(html, { seen: true }); out[s] = await p.page.evaluate(([s, n]) => window.run(s, n), [s, step]); await p.close(); }));
for (const s of ['16:9', '1:1', '9:16', 'board']) console.log(s, JSON.stringify(out[s]));
if (!process.argv[3]) fs.writeFileSync(path.join(ROOT, 'data/app-clear.json'), JSON.stringify({ step, ...out }));
