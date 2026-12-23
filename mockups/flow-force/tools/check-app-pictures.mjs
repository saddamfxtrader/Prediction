/*
 * The app of now against the app before this work (tools/server.mjs), on real moments of May 2026: those of design/scene.js and random ones.   node tools/check-app-pictures.mjs [random moments] [seed]  → data/check-app-pictures.json
 *  1 every other engine's value is the same (each app's own code on the same candles)
 *  2 nothing outside the FLOW line's own box changes by one pixel, the RSI line under it included: in the floating window (four shapes), in the next picture on the same canvas, in the one after it that
 *    has no FLOW line, and on the dashboard's chart
 *  3 the FLOW line is the approved design C's, pixel for pixel (on spot alone, as the mockups were)
 *  4 with the futures added the words fit: the smallest text of the line, against its height; whose volume it is stands on it; the other side's colour nowhere
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { page } from './server.mjs';
const many = +(process.argv[2] ?? 60), first = +(process.argv[3] ?? 11), PAGES = 4, open = () => page(`<!doctype html><body><script type="module">
import * as scene from '/mockups/flow-force/design/scene.js'; import * as now from '/mockups/flow-force/design/now.js'; import { makeSim } from '/was/mockups/trendlines/lib/sim.js'; import { modelsAt } from '/was/mockups/doubles/lib/pictures.js'; import * as was from '/was/src/ui/pipDraw.js';
import { ChartBoard as WasBoard } from '/was/src/ui/chartBoard.js'; import { ChartBoard as NowBoard } from '/now/src/ui/chartBoard.js';
await scene.start(); await now.start(); window.k = { scene, now, was, modelsAt, a: makeSim(await (await fetch('/mockups/flow-force/.work/pictures.json')).json()), WasBoard, NowBoard }; window.ready = true;</script>`);
const run = ([many, first, part, parts]) => {
  const { scene, now, was, modelsAt, a, WasBoard, NowBoard } = window.k, app = now.app, bare = (x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c }), M5 = 300_000;
  const res = { moments: 0, 'other engines the same': 0, pictures: 0, 'pixels changed outside the FLOW line': 0, 'of them in the RSI line': 0, 'the next picture: outside': 0, 'the one without FLOW: left over': 0, boards: 0, 'boards: outside': 0, 'pictures of design C': 0, 'pixels off design C': 0, 'pictures without a source': 0, "pictures with the other side's colour": 0, small: [9, ''], says: {}, odd: [] };
  let seed = first; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), from = Date.parse('2026-05-02T00:00Z');
  const list = [...Object.entries(scene.MOMENTS).map(([n, [t, m, how]]) => [n, Date.parse(t), m, how]), ...Array.from({ length: many }, () => [null, from + Math.floor(rnd() * 27 * 288) * M5, 1 + Math.floor(rnd() * 4)])].filter((_, i) => i % parts === part);
  const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data, canvas = (f) => { const c = document.createElement('canvas'); if (f) { c.width = f.width; c.height = f.height; } return c; };
  const proto = CanvasRenderingContext2D.prototype, fill = proto.fillText; let texts = null; proto.fillText = function (s, x, y) { if (texts) texts.push([s, y, parseFloat(/([\d.]+)px/.exec(this.font)[1])]); return fill.apply(this, arguments); };
  const count = (A, B, w, box, rsi) => { let o = 0, i = 0, q2 = 0; const e = Math.ceil(0.03 * box.h) + 1; for (let q = 0; q < A.length; q += 4) if (A[q] !== B[q] || A[q + 1] !== B[q + 1] || A[q + 2] !== B[q + 2]) { const x = (q / 4) % w, y = Math.floor(q / 4 / w); if (y >= Math.floor(box.y) && y < Math.ceil(box.y + box.h) && x >= Math.floor(box.x) - e && x <= Math.ceil(box.x + box.w) + e) i++; else { o++; if (rsi && y >= Math.floor(rsi.y) && y < Math.ceil(rsi.y + rsi.h)) q2++; } } return [o, i, q2]; };
  for (const [name, T, m, how] of list) {
    const A = modelsAt(a, T, m), x = a.candle(T), rest = ({ flow, rsi, ...y }) => JSON.stringify(y), S = now.at(T, m, { how }), F = now.at(T, m, { src: 'both', how }); res.moments++;
    if (rest(A.after) === rest(S.B.after)) res['other engines the same']++; else if (res.odd.length < 5) res.odd.push(['model', T]);
    const modelA = { ...A.after, chart: was.chartOf(x.recent, A.running, 'M5', x.ranges, A.after.chart.left, x.smc), adx: a.adxAt(T, A.running), rsi: S.model.rsi };
    const key = `${F.model.flow.src} ${F.model.flow.kind} ${F.model.flow.word}${F.model.flow.dev ? ' so far' : ''}`; res.says[key] = (res.says[key] ?? 0) + 1;
    for (const [shape, w] of name ? [['16:9', 300], ['1:1', 300], ['9:16', 412], ['16:9', 412]] : [['16:9', 300]]) for (const N of [S, F]) {
      const c2 = canvas(); texts = []; const { f, L } = now.draw(c2, N.model, w, shape), said = texts; texts = null; const o = { width: f.width, height: f.height, radius: f.radius, base: f.base }, c1 = canvas(f), r = L.rows[3], q = L.rows[2]; was.drawPip(c1.getContext('2d'), modelA, o); res.pictures++;
      const [o1, , i1] = count(px(c1), px(c2), f.width, r, q); res['pixels changed outside the FLOW line'] += o1; res['of them in the RSI line'] += i1;
      const line = said.filter(([, y]) => y > r.y && y < r.y + r.h), at = N.model.flow; for (const [s, , size] of line) if (size / r.h < res.small[0]) res.small = [Math.round((1000 * size) / r.h) / 1000, s, shape, w]; if (!line.some(([s]) => s.startsWith(N.model.flow.src === 'both' ? 'SPOT+FUT ·' : 'SPOT ·'))) res['pictures without a source']++;
      { const B = px(c2); let red = 0, green = 0; for (let y = Math.floor(r.y); y < Math.ceil(r.y + r.h); y++) for (let z = 4 * y * f.width, e = z + 4 * f.width; z < e; z += 4) { if (B[z] > 150 && B[z + 1] < 110) red++; if (B[z + 1] > 150 && B[z] < 90) green++; } if ((at.dir >= 0 && red) || (at.dir <= 0 && green)) res["pictures with the other side's colour"]++; }
      if (name && N === S) { const c3 = canvas(); scene.pip(c3, 'C', name, w, shape); const [o3, i3] = count(px(c3), px(c2), f.width, r); res['pictures of design C']++; res['pixels off design C'] += o3 + i3; if (o3 + i3 && res.odd.length < 5) res.odd.push(['design', name, shape, w, o3, i3]); }
      // the same canvas goes on: the same picture once more, then one with no FLOW line (against a canvas that never had one, of either app; its second picture: the other lines leave a round line end to the next picture on their own)
      was.drawPip(c1.getContext('2d'), modelA, o); app.drawPip(c2.getContext('2d'), N.model, o); res['the next picture: outside'] += count(px(c1), px(c2), f.width, r)[0];
      const { flow, ...bareA } = modelA, { flow: g, ...bareN } = N.model, c4 = canvas(f), c5 = canvas(f); for (let z = 0; z < 2; z++) { app.drawPip(c4.getContext('2d'), bareN, o); was.drawPip(c5.getContext('2d'), bareA, o); } app.drawPip(c2.getContext('2d'), bareN, o); const P4 = px(c4); for (const P of [px(c2), px(c5)]) for (let z = 0; z < P.length; z += 4) if (P[z] !== P4[z] || P[z + 1] !== P4[z + 1] || P[z + 2] !== P4[z + 2]) res['the one without FLOW: left over']++;
    }
    if (name) { // the dashboard's chart, each app's own ChartBoard: its FLOW line's box is found from where the two differ, which must be one band as high as the line
      const shots = [[WasBoard, { ...modelA, chart: was.chartOf(x.done.map(bare), A.running, 'M5', x.ranges, A.after.chart.left, x.smc) }], [NowBoard, F.board]].map(([Board, model]) => { const el = document.createElement('section'); el.className = 'board'; el.style.cssText = 'position:fixed;left:0;top:0;width:412px;height:600px'; document.body.append(el); new Board(el, { body: el }).refresh(() => model); const cv = el.querySelector('canvas'), d = px(cv), w = cv.width, h = cv.height; el.remove(); return { d, w, h }; });
      const [s1, s2] = shots; let top = Infinity, bottom = -1; if (s1.w !== s2.w || s1.h !== s2.h) res['boards: outside'] += 1e9; for (let z = 0; z < s1.d.length; z += 4) if (s1.d[z] !== s2.d[z] || s1.d[z + 1] !== s2.d[z + 1] || s1.d[z + 2] !== s2.d[z + 2]) { const y = Math.floor(z / 4 / s1.w); top = Math.min(top, y); bottom = y; } res.boards++; (res.bands ??= []).push([top, bottom, s1.h]);
    }
  }
  proto.fillText = fill; return res;
};
const all = await Promise.all(Array.from({ length: PAGES }, async (_, q) => { const p = await open(), r = await p.page.evaluate(run, [many, first, q, PAGES]); await p.close(); return r; })), out = {};
for (const r of all) for (const [k, v] of Object.entries(r)) if (typeof v === 'number') out[k] = (out[k] ?? 0) + v; else if (k === 'small') { if (!(out.small?.[0] <= v[0])) out.small = v; } else if (k === 'says') { out.says ??= {}; for (const [w, n] of Object.entries(v)) out.says[w] = (out.says[w] ?? 0) + n; } else (out[k] ??= []).push(...v);
const tops = out.bands.map((b) => b[0]), bottoms = out.bands.map((b) => b[1]); out.bands = `rows ${Math.min(...tops)} – ${Math.max(...bottoms)} of ${out.bands[0][2]}`;
const zero = ['pixels changed outside the FLOW line', 'the next picture: outside', 'the one without FLOW: left over', 'boards: outside', 'pixels off design C', 'pictures without a source', "pictures with the other side's colour"]; out.ok = zero.every((k) => out[k] === 0) && out['other engines the same'] === out.moments && out.small[0] >= 0.3;
fs.writeFileSync(path.join(ROOT, 'data/check-app-pictures.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); if (!out.ok) process.exitCode = 1;
