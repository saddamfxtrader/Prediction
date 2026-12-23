/*
 * The app of now against the app before this work (tools/server.mjs), on real moments of May 2026 (.work/pictures.json): the sixteen of design/scene.js and random ones.
 *   node check-app-pictures.mjs [random moments] [seed]
 *  1 every other engine's value is the same (each app's own code on the same candles)
 *  2 nothing outside the RSI line's own box changes by one pixel, the FLOW line above it included, in the floating window (three shapes) and on the dashboard's chart
 *    (but for a slip of the app before: a bounce's sign in its RSI line left the canvas's round line ends on, which rounded the dashes round FLOW's × chip; so
 *    it is compared with that app as it was, `outside`, and with that one slip set right, `outsideStill`, which must be 0)
 *  3 the RSI line is the approved design D's, pixel for pixel, where the two say the same (the app shows an entry's own dip after it; the prototype the dip of now)
 *  4 the smallest text of the line, against its height
 */
import { page } from './server.mjs';
const many = +(process.argv[2] ?? 60), first = +(process.argv[3] ?? 11), p = await page(`<!doctype html><body><script type="module">
import * as scene from '/mockups/rsi-pullback/design/scene.js'; import { makeSim } from '/was/mockups/trendlines/lib/sim.js'; import { makeSim as makeNow } from '/now/mockups/trendlines/lib/sim.js';
import * as wasP from '/was/mockups/doubles/lib/pictures.js'; import * as nowP from '/now/mockups/doubles/lib/pictures.js'; import * as was from '/was/src/ui/pipDraw.js'; import * as now from '/now/src/ui/pipDraw.js'; import * as still from '/still/src/ui/pipDraw.js';
import { ChartBoard as WasBoard } from '/was/src/ui/chartBoard.js'; import { ChartBoard as NowBoard } from '/now/src/ui/chartBoard.js'; import { rsiHistory } from '/now/src/analyzers/rsi.js'; import { RsiFeed } from '/now/src/data/rsiFeed.js';
const data = await (await fetch('/mockups/rsi-pullback/.work/pictures.json')).json(); await scene.start(); window.k = { scene, a: makeSim(data), b: makeNow(data), wasP, nowP, was, now, still, WasBoard, NowBoard, rsiHistory, RsiFeed }; window.ready = true;</script>`);
const out = await p.page.evaluate(async ([many, first]) => {
  const { scene, a, b, wasP, nowP, was, now, still, WasBoard, NowBoard, rsiHistory, RsiFeed } = window.k, bare = (x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c }), M5 = 300_000;
  const res = { moments: 0, models: 0, pictures: 0, outside: 0, outsideStill: 0, againOutside: 0, againStill: 0, oldBounce: 0, changedPictures: 0, changedWithoutBounce: 0, boards: 0, boardsOutside: 0, design: 0, designSame: 0, designDiffers: [], states: {}, small: 9 };
  let seed = first; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), from = Date.parse('2026-05-02T00:00Z');
  const list = [...Object.entries(scene.MOMENTS).map(([n, [at, m]]) => [n, Date.parse(at), m]), ...Array.from({ length: many }, () => [null, from + Math.floor(rnd() * 27 * 288) * M5, 1 + Math.floor(rnd() * 4)])];
  const px = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, canvas = () => document.createElement('canvas');
  const proto = CanvasRenderingContext2D.prototype, fill = proto.fillText; let texts = null; proto.fillText = function (s, x, y) { if (texts) texts.push([s, y, parseFloat(/([\d.]+)px/.exec(this.font)[1])]); return fill.apply(this, arguments); };
  const count = (A, B, w, box) => { let o = 0, i = 0; const e = Math.ceil(0.03 * box.h) + 1; for (let q = 0; q < A.length; q += 4) if (A[q] !== B[q] || A[q + 1] !== B[q + 1] || A[q + 2] !== B[q + 2]) { const x = (q / 4) % w, y = Math.floor(q / 4 / w); if (y >= Math.floor(box.y) && y < Math.ceil(box.y + box.h) && x >= Math.floor(box.x) - e && x <= Math.ceil(box.x + box.w) + e) i++; else o++; } return [o, i]; };
  for (const [name, T, m] of list) {
    const A = wasP.modelsAt(a, T, m), B = nowP.modelsAt(b, T, m), rest = ({ rsi, ...x }) => JSON.stringify(x); res.moments++;
    if (rest(A.after) === rest(B.after)) res.models++;
    const m5 = b.finished('M5', T).map(bare), rsi = new RsiFeed({ structures: { state: { M15: { candles: b.finished('M15', T).map(bare) } } } }).value({ now: T + m * 60_000, m5: { history: rsiHistory(m5, M5), running: bare(B.running) } });
    const key = rsi ? `${rsi.dev ? 'if it closes: ' : ''}${rsi.state}` : 'unknown'; res.states[key] = (res.states[key] ?? 0) + 1;
    const x = a.candle(T), adxA = a.adxAt(T, A.running), adxB = b.adxAt(T, B.running), modelA = { ...A.after, chart: was.chartOf(x.recent, A.running, 'M5', x.ranges, A.after.chart.left, x.smc), adx: adxA }, modelB = { ...B.after, chart: now.chartOf(x.recent, B.running, 'M5', x.ranges, B.after.chart.left, x.smc), adx: adxB, rsi };
    for (const [shape, w] of name ? [['16:9', 300], ['1:1', 300], ['9:16', 412], ['16:9', 412]] : [['16:9', 300]]) {
      const f = wasP.frameOf(shape, w), o = { width: f.width, height: f.height, radius: f.radius, base: f.base }, c1 = canvas(), c2 = canvas(); for (const c of [c1, c2]) { c.width = f.width; c.height = f.height; }
      was.drawPip(c1.getContext('2d'), modelA, o); texts = []; const L = now.drawPip(c2.getContext('2d'), modelB, o), r = L.rows[2]; for (const [s, y, size] of texts) if (y > r.y && y < r.y + r.h) res.small = Math.min(res.small, size / r.h); texts = null;
      res.pictures++; const d1 = px(c1), d2 = px(c2), [o1] = count(d1, d2, f.width, r); res.outside += o1;
      const bounce = !!was.rsiOf(A.after.rsi)?.m5?.bounce; if (bounce) res.oldBounce++; if (o1) { res.changedPictures++; if (!bounce) res.changedWithoutBounce++; }
      const c4 = canvas(); c4.width = f.width; c4.height = f.height; still.drawPip(c4.getContext('2d'), modelA, o); res.outsideStill += count(px(c4), d2, f.width, r)[0];
      // the app draws its next picture on the same canvas: once more on each
      for (const [app, c, mdl] of [[was, c1, modelA], [still, c4, modelA], [now, c2, modelB]]) app.drawPip(c.getContext('2d'), mdl, o); const n2 = px(c2), again = count(px(c1), n2, f.width, r)[0]; res.againOutside += again; if (again && !bounce) res.changedWithoutBounce++; res.againStill += count(px(c4), n2, f.width, r)[0];
      if (name) { // the approved picture of the same moment
        const c3 = canvas(); scene.pip(c3, 'D', name, w, shape); const [o2, i2] = count(px(c3), px(c2), f.width, r); res.design++; if (!o2 && !i2) res.designSame++;
        else { // where: from – to, in hundredths of the line's width
          const e1 = px(c3), e2 = px(c2); let x0 = 1e9, x1 = -1; for (let q = 0; q < e1.length; q += 4) if (e1[q] !== e2[q] || e1[q + 1] !== e2[q + 1] || e1[q + 2] !== e2[q + 2]) { const x = (q / 4) % f.width; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
          const at = (x) => Math.round((100 * (x - r.x)) / r.w); res.designDiffers.push(`${name} ${shape} ${w}: ${at(x0)}–${at(x1)}${o2 ? ` and ${o2} px outside` : ''}`); }
      }
    }
    if (name) { // the dashboard's chart, the app's own ChartBoard
      const shots = [[WasBoard, modelA, was], [NowBoard, modelB, now]].map(([Board, model, app]) => { const el = document.createElement('section'); el.className = 'board'; el.style.cssText = 'position:fixed;left:0;top:0;width:412px;height:600px'; document.body.append(el); const board = new Board(el, { body: el }); board.refresh(() => ({ ...model, chart: app.chartOf(x.done.map(bare), A.running, 'M5', x.ranges, A.after.chart.left, x.smc) })); const cv = el.querySelector('canvas'), d = px(cv), w = cv.width, h = cv.height; el.remove(); return { d, w, h }; });
      const [s1, s2] = shots; let top = Infinity, bottom = -1; if (s1.w !== s2.w || s1.h !== s2.h) res.boardsOutside += 1e9; for (let q = 0; q < s1.d.length; q += 4) if (s1.d[q] !== s2.d[q] || s1.d[q + 1] !== s2.d[q + 1] || s1.d[q + 2] !== s2.d[q + 2]) { const y = Math.floor(q / 4 / s1.w); top = Math.min(top, y); bottom = y; }
      res.boards++; (res.bands ??= new Set()).add(`${top}–${bottom} of ${s1.h}`);
    }
  }
  proto.fillText = fill; res.bands = [...(res.bands ?? [])]; return res;
}, [many, first]);
console.log(JSON.stringify(out, null, 1)); await p.close(); if (out.outsideStill || out.againStill || out.changedWithoutBounce || out.models !== out.moments) process.exitCode = 1;
