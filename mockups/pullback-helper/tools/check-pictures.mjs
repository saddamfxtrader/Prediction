/*
 * Nothing but what the plan names changes in the picture: every moment in three window shapes and on the dashboard, today's app beside A, B and C → data/check-pictures.json.
 *   other  px that differ outside the chart, the RSI, the trend and the FLOW line (the top line, the E / I line)                                      → 0
 *   flow   px of the FLOW line that differ where both RSI lines speak of the same part of the same dip                                                → 0
 *   flowSays  moments where FLOW speaks of another part, because the plan did not forget the dip (it always follows the RSI line)
 *   chart  px of the chart that differ when the ADX lines and their names are left out                                                                → 0
 *   moved  filled boxes (the candles, the columns) whose place differs, with the ADX lines there                                                      → 0
 *   next   px that differ in today's own picture drawn on a canvas right after one of the plan's (nothing is left behind)                             → 0
 *   nextOwn  the same after one of today's own (what the app does already)
 *   node tools/check-pictures.mjs <the folder of tools/models.mjs>
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/moments.mjs';
import { page } from './server.mjs';
const html = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { start, models, pip, LOOKS, modelOf } from '/mockups/pullback-helper/lib/scene.js'; await start();
const DASH = { frame: { width: 1040, height: 1654, base: 1654, radius: 26.25 }, view: { offset: 0 } }, out = { pictures: 0, other: 0, chart: 0, moved: 0, flow: 0, flowSays: [], next: 0, nextOwn: 0, rows: 0 };
const draw = (look, m, o) => { const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }), boxes = [], f = c.fillRect; c.fillRect = function (...a) { boxes.push(a.map((x) => x.toFixed(2)).join()); return f.apply(this, a); }; const L = pip(cv, look, m, o); c.fillRect = f; return { cv, L, boxes, px: new Uint32Array(c.getImageData(0, 0, cv.width, cv.height).data.buffer) }; };
const differ = (a, b, keep) => { let n = 0; const w = a.cv.width; for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i] && keep(i % w, Math.floor(i / w))) n++; return n; };
const inside = (r, y, e) => y >= r.y - e && y < r.y + r.h + e;
for (const id of Object.keys(models)) for (const o of [{ shape: '16:9' }, { shape: '1:1' }, { shape: '9:16' }, DASH]) {
  const board = o === DASH, was = modelOf(id, 'now', board), is = modelOf(id, 'B', board), a = draw('now', was, o), bare = draw('now', { ...was, adx: null }, o);
  for (const look of ['A', 'B', 'C']) {
    const b = draw(look, is, o), L = a.L; out.pictures++;
    out.other += differ(a, b, (x, y) => !(y >= L.chart.y - 1 && y < L.chart.y + L.chart.h + 1) && !inside(L.rows[1], y, 2) && !inside(L.rows[2], y, 2) && !inside(L.rows[3], y, 0));
    if (was.flow.kind === is.flow.kind) out.flow += differ(a, b, (x, y) => inside(L.rows[3], y, 0) && !inside(L.rows[2], y, 2)); else if (!out.flowSays.includes(id)) out.flowSays.push(id);
    out.rows += differ(a, b, (x, y) => inside(L.rows[2], y, 0));
    out.chart += differ(bare, draw(look, { ...is, adx: null }, o), (x, y) => y < L.chart.y + L.chart.h + 1);
    const cut = (l) => l.filter((q) => +q.split(',')[1] < L.chart.y + L.chart.h).join(';'); if (!cut(a.boxes).length || cut(a.boxes) !== cut(b.boxes)) out.moved++;
    const f = board ? { ...DASH.frame, view: DASH.view } : { width: b.cv.width, height: b.cv.height, base: undefined, radius: 0 }, shot = (cv) => { LOOKS.now.drawPip(cv.getContext('2d'), was, f); return new Uint32Array(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data.buffer); };
    const alone = shot(Object.assign(document.createElement('canvas'), { width: b.cv.width, height: b.cv.height })), again = shot(b.cv), own = shot(a.cv);
    for (let i = 0; i < alone.length; i++) { if (alone[i] !== again[i]) out.next++; if (alone[i] !== own[i]) out.nextOwn++; }
  } }
window.out = out; window.ready = true;</script>`;
const p = await page(html, { data: process.argv[2] }), out = await p.page.evaluate(() => window.out); await p.close();
fs.writeFileSync(path.join(ROOT, 'data/check-pictures.json'), JSON.stringify(out, null, 1)); console.log(out);
