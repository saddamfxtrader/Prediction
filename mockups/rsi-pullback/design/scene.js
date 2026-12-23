/* In the page: a real moment as the app would show it, with a design in the place of the RSI line. */
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as app from '/src/ui/pipDraw.js';
import { ChartBoard } from '/src/ui/chartBoard.js';
import { pullbackHistory, directions } from '/mockups/rsi-pullback/lib/engine.js';
import { pullOf } from './model.js';
import { DESIGNS } from './designs.js';

/** The moments: T = the running candle's open time, m = the minutes gone in it. Chosen by the state alone, not by what came after. */
export const MOMENTS = {
  'BUY waiting': ['2026-05-02T21:40Z', 1], 'BUY pullback': ['2026-05-02T21:55Z', 1], 'BUY developing': ['2026-05-02T22:05Z', 4], 'BUY entry': ['2026-05-02T22:10Z', 1], 'BUY running': ['2026-05-02T22:55Z', 1], 'BUY weak': ['2026-05-02T22:25Z', 1], 'BUY cancelled': ['2026-05-04T15:25Z', 1],
  'SELL waiting': ['2026-05-22T14:10Z', 1], 'SELL pullback': ['2026-05-22T15:35Z', 1], 'SELL developing': ['2026-05-22T15:35Z', 4], 'SELL entry': ['2026-05-22T15:40Z', 1], 'SELL running': ['2026-05-22T16:00Z', 1], 'SELL weak': ['2026-05-15T16:25Z', 1], 'SELL cancelled': ['2026-05-10T21:05Z', 1],
  'none waits': ['2026-05-12T13:40Z', 2], 'none differ': ['2026-05-15T19:25Z', 1],
};
let sim = null; const seen = new Map(), bare = (x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c });
export async function start() { sim = makeSim(await (await fetch('/mockups/rsi-pullback/.work/pictures.json')).json()); await document.fonts.ready; }
export function modelAt(name) {
  if (seen.has(name)) return seen.get(name);
  const [at, m] = MOMENTS[name], T = Date.parse(at), { after, running } = modelsAt(sim, T, m), x = sim.candle(T), m5 = sim.finished('M5', T).map(bare), m15 = sim.finished('M15', T).map(bare), Dn = directions(m5, m15), rows = pullbackHistory(m5, m15, Dn);
  // the running candle: the directions as they stood at the last close
  const more = (a) => { const y = new a.constructor(a.length + 1); y.set(a); y[a.length] = a.at(-1); return y; }, live = pullbackHistory([...m5, bare(running)], m15, { side: more(Dn.side), E: more(Dn.E), h14: more(Dn.h14), why: [...Dn.why, Dn.why.at(-1)] });
  const model = { ...after, chart: app.chartOf(x.recent, running, 'M5', x.ranges, after.chart.left, x.smc), adx: sim.adxAt(T, running), pull: pullOf(rows, live) };
  const board = { ...model, chart: app.chartOf(x.done.map(bare), running, 'M5', x.ranges, after.chart.left, x.smc) };
  const out = { model, board }; seen.set(name, out); return out;
}
const use = (d) => { globalThis.RSI_DESIGN = DESIGNS[d] ?? null; };
/** The floating window's picture on a canvas `w` CSS px wide. d: 'before' or a design's letter. */
export function pip(cv, d, name, w, shape = '16:9') {
  const f = frameOf(shape, w), { model } = modelAt(name); use(d); cv.width = f.width; cv.height = f.height; cv.style.width = `${w}px`;
  app.drawPip(cv.getContext('2d'), model, { width: f.width, height: f.height, radius: f.radius, base: f.base }); return { ...globalThis.RSI_BOX, f };
}
/** Only the lines from the FLOW line's top (more = 1), or the RSI line alone (more = 0), of that picture. above / below: lines shown over and under it. */
export function strip(cv, d, name, w, { shape = '16:9', above = 0, below = 0, css = 300 } = {}) {
  const big = document.createElement('canvas'), b = pip(big, d, name, css, shape), pad = 0, y = b.y - above * b.h - pad, h = (1 + above + below) * b.h + 2 * pad, x = Math.max(0, b.x - 0.3 * b.h), W = Math.min(big.width - x, b.w + 0.6 * b.h);
  cv.width = Math.round(W); cv.height = Math.round(h); cv.style.width = `${w}px`; cv.getContext('2d').drawImage(big, x, y, W, h, 0, 0, cv.width, cv.height);
}
/** The dashboard's chart: the app's own ChartBoard in a phone's column. */
export function dash(el, d, name) {
  use(d); const sec = document.createElement('section'); sec.className = 'board'; el.append(sec); const b = new ChartBoard(sec, { body: el }), { board } = modelAt(name); b.refresh(() => board); return b;
}
