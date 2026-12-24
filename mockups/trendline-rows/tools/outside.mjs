/*
 * Pixel for pixel: does any design change anything outside its rows' own place (the letters' box, and a quarter of a letter around it for the dark rim and the tips of the marks)? Every moment of data/moments.json, the window in three shapes and the dashboard, against the app's own unpatched
 * pipDraw.js; and the frame drawn next on the same canvas without the rows, against the app drawn twice (is every canvas setting given back?; its rounded corners alone differ a little the second time). → data/outside.json   ROWS_DATA=… node tools/outside.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from './server.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/moments.json'))).map((m) => m.id);
const html = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { start, models, paint, frameOf, gridOf, drawRows } from '/mockups/trendline-rows/lib/scene.js'; import { drawPip as now } from '/src/ui/pipDraw.js'; import { drawPip as was } from '/was/pipDraw.js'; await start();
const DASH = { width: 1040, height: 1654, base: 1654, radius: 26.25, view: { offset: 0 } }, px = (cv) => new Uint32Array(cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data.buffer);
window.go = (id) => { const m = models[id], out = { pictures: 0, unpatched: 0, appTwice: 0, outside: 0, next: 0, priceColumn: 0, changed: 0, far: 0, where: {} };
  for (const shape of ['16:9', '1:1', '9:16', 'dash']) { const f = shape === 'dash' ? DASH : frameOf(shape, 300), model = shape === 'dash' ? m.board : m.model, make = () => Object.assign(document.createElement('canvas'), { width: f.width, height: f.height });
    const c0 = make(); c0.getContext('2d', { willReadFrequently: true }); was(c0.getContext('2d'), model, f); const a = px(c0); const c1 = make(); c1.getContext('2d', { willReadFrequently: true }); now(c1.getContext('2d'), model, f); const b = px(c1); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) out.unpatched++;
    now(c1.getContext('2d'), model, f); const twice = px(c1); for (let i = 0; i < a.length; i++) if (a[i] !== twice[i]) out.appTwice++;
    for (const d of 'ABCDE') { const cv = make(), c = cv.getContext('2d', { willReadFrequently: true }); let box, G; globalThis.ROWS_DRAW = (cc, g) => { G = gridOf(cc, g); box = drawRows(cc, d, m.rows, G); }; now(c, model, f); globalThis.ROWS_DRAW = null; const p = px(cv), w = f.width, r = 0.26 * G.s; out.pictures++;
      for (let i = 0; i < p.length; i++) if (p[i] !== a[i]) { const x = i % w, y = (i / w) | 0; out.changed++; const o = Math.max(box.x0 - r - x - 1, x - box.x1 - r, box.y0 - r - y - 1, y - box.y1 - r); if (o > 0) { out.outside++; out.far = Math.max(out.far, o); const n = d + ' ' + (o === box.x0 - r - x - 1 ? 'left' : o === x - box.x1 - r ? 'right' : o === box.y0 - r - y - 1 ? 'top' : 'bottom'); out.where[n] = (out.where[n] ?? 0) + 1; } if (x >= G.right) out.priceColumn++; }
      now(c, model, f); const q = px(cv); for (let i = 0; i < q.length; i++) if (q[i] !== twice[i]) out.next++; } }
  return out; }; window.ready = true;</script>`;
const all = await Promise.all([0, 1, 2, 3].map(async (k) => { const p = await page(html, { extra: { data: process.env.ROWS_DATA } }), xs = []; for (const id of ids.filter((_, i) => i % 4 === k)) xs.push(await p.page.evaluate((x) => window.go(x), id)); await p.close(); return xs; }));
const sum = all.flat().reduce((a, x) => { for (const k in x) if (k === 'where') { a.where ??= {}; for (const n in x.where) a.where[n] = (a.where[n] ?? 0) + x.where[n]; } else a[k] = k === 'far' ? Math.max(a[k] ?? 0, x[k]) : (a[k] ?? 0) + x[k]; return a; }, {}); fs.writeFileSync(path.join(ROOT, 'data/outside.json'), JSON.stringify(sum, null, 1)); console.log(sum);
