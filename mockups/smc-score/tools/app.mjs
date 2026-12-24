/* The app as it is now against the chosen mockup (E) and against the app before it: node mockups/smc-score/tools/app.mjs
 *  1. a model without the score: the app's picture is what it was, pixel for pixel;  2. with it: the very pixels of mockup E, every moment and shape;
 *  3. wide pictures: not one pixel above the bottom line differs from the picture before (the chart, the engines' lines). */
import { page } from './server.mjs';
const p = await page(`<!doctype html><meta charset="utf-8"><script type="module">import { start, moments, paint, frameOf } from '/mockups/smc-score/lib/scene.js'; import { drawPip as was } from '/was/pipDraw.js'; import { drawPip as now } from '/now/pipDraw.js'; await start();
const px = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, el = (f) => Object.assign(document.createElement('canvas'), f ? { width: f.width, height: f.height } : {}), differ = (a, b, to = a.length) => { let n = 0; for (let i = 0; i < to; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
const out = { before: [0, 0], mockup: [0, 0], above: [0, 0], charts: {} };
for (const m of Object.values(moments)) for (const size of ['wide', 'tall']) for (const css of [200, 260, 300]) for (const live of [true, false]) for (const grow of size === 'tall' ? [true, false] : [false]) {
  const f = frameOf(size, css, 'E', grow), M = { ...m.model, live }, a = el(f), b = el(f), c = el(f), d = el(); delete M.score;
  const L0 = was(a.getContext('2d'), M, f); now(b.getContext('2d'), M, f); const L1 = now(c.getContext('2d'), { ...M, score: m.score }, f); paint(d, m, 'E', { size, css, grow, live });
  out.before[0]++; if (differ(px(a), px(b))) out.before[1]++; out.mockup[0]++; if (d.width !== c.width || d.height !== c.height || differ(px(c), px(d))) out.mockup[1]++;
  if (size === 'wide') { out.above[0]++; if (differ(px(a), px(c), (Math.floor(L1.smc.y) - 1) * f.width * 4)) out.above[1]++; } out.charts[size + (grow ? ' (taller picture)' : '')] = [frameOf(size, css, 'E', false).height, Math.round(was(el(f).getContext('2d'), M, frameOf(size, css, 'E', false)).chart.h), f.height, Math.round(L1.chart.h)]; }
window.out = out; window.ready = true;</script>`), out = await p.page.evaluate(() => window.out); await p.close();
console.log(`without the score, the picture before: ${out.before[0]} pictures, ${out.before[1]} different`); console.log(`with it, mockup E: ${out.mockup[0]} pictures, ${out.mockup[1]} different`); console.log(`wide, above the bottom line: ${out.above[0]} pictures, ${out.above[1]} different`);
for (const [k, [h0, c0, h1, c1]] of Object.entries(out.charts)) console.log(`${k}: picture ${h0} → ${h1} px high, its chart ${c0} → ${c1}`); if (out.before[1] || out.mockup[1] || out.above[1]) process.exitCode = 1;
