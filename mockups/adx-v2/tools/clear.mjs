/*
 * Do the lines keep clear of the candles, the names, the floating line, the words and each other? Every design at every 7th
 * M5 candle of 2026-12-11 … 19, in three PiP shapes
 * (and how much of the chart's height the candles keep: tall %, how far Main's line is from them: away %). node …/clear.mjs [step] → data/clear.json (needs playwright;
 * one browser page a design, side by side)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from '../lib/server.mjs';
const step = Number(process.argv[2] ?? 7);
const html = `<!doctype html><script type="module">
import { paint, momentOf } from '/mockups/adx-v2/design/draw.js';
import { CANDLE_BODY } from '/src/ui/pipDraw.js';
const M5 = 300_000, a = Date.parse('2026-12-11T00:00Z'), b = Date.parse('2026-12-19T10:00Z');
window.run = async (d, shape, step) => {
  const L = d === 'now' ? null : await import('/mockups/adx-v2/design/lines.js?d=' + d) , DEPTHS = L?.DEPTHS, cv = document.createElement('canvas'), q = { pictures: 0, errors: 0, samples: 0, body: 0, bodyPics: 0, wick: 0, names: 0, strip: 0, near: 0, pairs: 0, order: 0, words: 0, wordHit: 0, worst: null, tall: 0, away: 0, mains: 0 };
  for (let T = a; T < b; T += step * M5) {
    let words = []; const c = cv.getContext('2d'); if (!c.seen) { const f = c.fillText.bind(c); c.seen = 1; c.fillText = (s, x, y, ...z) => { if (/CHoCH|BOS/.test(s)) { const w = c.measureText(s).width, h = parseFloat(c.font.split(' ')[1]) * 0.36, x0 = c.textAlign === 'right' ? x - w : c.textAlign === 'center' ? x - w / 2 : x; c.words.push({ s, x0, x1: x0 + w, y0: y - h, y1: y + h }); } return f(s, x, y, ...z); }; }
    c.words = words; try { await paint(cv, d, T, { shape }); } catch (e) { q.errors++; q.worst ??= String(e.stack); continue; }
    { const { py, area, list } = globalThis.seenChart; q.tall += (py(Math.min(...list.map((x) => x.l))) - py(Math.max(...list.map((x) => x.h)))) / area.h; if (!L) { q.pictures++; continue; } }
    const { at, plan, py } = L.adxPlace.seen, { slot, area, strip, line } = plan.G, unit = plan.unit, half = slot * CANDLE_BODY / 2, pts = plan.points, hits = new Set(); q.pictures++; let bad = 0, ys = pts.map(() => ({}));
    for (const { d: depth, lane, pts: P } of at) for (let k = 0; k < P.length; k++) {
      if (depth === 'main' && P[k].t?.side && P[k].t.kind === 'line') { q.mains++; q.away += Math.abs(P[k].y - py(lane > 0 ? pts[k].b.l : pts[k].b.h)) / area.h; }
      if (P[k].t) (ys[k][lane] ??= []).push([DEPTHS.indexOf(depth), P[k].y, P[k].t.w * unit]);
      const n = P[k + 1]; if (!P[k].t || !n?.t || n.cut || n.t.kind === 'dots') continue;
      for (let s = 0; s <= 8; s++) { const z = L.between(P, k, s / 8), w = n.t.w * unit / 2, near = s < 4 ? pts[k] : pts[k + 1]; if (z.x < area.x || z.x > plan.G.right) continue; q.samples++;
        const top = py(Math.max(near.b.o, near.b.c)), bot = py(Math.min(near.b.o, near.b.c)); if (Math.abs(z.x - near.x) < half && z.y + w > top + 1 && z.y - w < bot - 1) { q.body++; bad++; } else if (Math.abs(z.x - near.x) < 3 && z.y + w > py(near.b.h) + 1 && z.y - w < py(near.b.l) - 1) q.wick++;
        if (z.x < area.x + plan.legend.widest && z.y - w < area.y + 0.32 * line) q.names++; if (z.y + w > area.y + area.h - strip + 1) q.strip++;
        words.forEach((o, i) => { if (z.x > o.x0 && z.x < o.x1 && z.y + w > o.y0 && z.y - w < o.y1 && n.t.kind !== 'none') hits.add(i); }); }
    }
    for (const y of ys) for (const lane of [1, -1]) { const o = (y[lane] ?? []).sort((m, n) => m[0] - n[0]); for (let i = 1; i < o.length; i++) { q.pairs++; const gap = lane * (o[i][1] - o[i - 1][1]); if (gap <= 0) q.order++; else if (gap < (o[i][2] + o[i - 1][2]) / 2 + 1) q.near++; } }
    if (bad) { q.bodyPics++; if (!q.worst || bad > q.worst[1]) q.worst = [new Date(T).toISOString().slice(5, 16), bad]; } q.words += words.length; q.wordHit += hits.size;
  }
  q.tall = +(100 * q.tall / q.pictures).toFixed(1); q.away = q.mains ? +(100 * q.away / q.mains).toFixed(1) : null; return q;
};
window.ready = true;
</script>`;
const out = {}, shapes = ['16:9', '1:1', '9:16'];
await Promise.all(['now', ...'ABCDE'].map(async (d) => {
  const p = await page(html); out[d] = {};
  for (const s of shapes) out[d][s] = await p.page.evaluate(([d, s, n]) => window.run(d, s, n), [d, s, step]);
  await p.close();
}));
for (const d of ['now', ...'ABCDE']) for (const s of shapes) console.log(d, s, JSON.stringify(out[d][s]));
fs.writeFileSync(path.join(ROOT, 'data/clear.json'), JSON.stringify({ step, designs: Object.fromEntries(['now', ...'ABCDE'].map((d) => [d, out[d]])) }));
