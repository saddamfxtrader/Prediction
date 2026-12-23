/* In the page: a real moment as the app would show it (its RSI line untouched), with a design in the place of the FLOW line. */
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import * as app from '/src/ui/pipDraw.js';
import { ChartBoard } from '/src/ui/chartBoard.js';
import { rsiHistory } from '/src/analyzers/rsi.js';
import { RsiFeed } from '/src/data/rsiFeed.js';
import { forceHistory, forceModel } from '/mockups/flow-force/lib/engine.js';
import { DESIGNS } from './designs.js';

/** The moments: T = the running candle's open time, m = the minutes gone in it (late: M1's last candle is not here yet; none: no volume). Chosen by what the two lines say; how each entry went on is in tools/moments.mjs. */
export const MOMENTS = {
  'BUY waiting': ['2026-05-02T21:50Z', 1], 'BUY pullback': ['2026-05-05T14:50Z', 1], 'BUY strong': ['2026-05-14T15:10Z', 1], 'BUY developing': ['2026-05-10T15:55Z', 4], 'BUY entry': ['2026-05-05T14:55Z', 1], 'BUY light': ['2026-05-04T03:10Z', 1], 'BUY quiet': ['2026-05-14T08:35Z', 1], 'BUY running': ['2026-05-05T15:20Z', 1], 'BUY less': ['2026-05-14T15:40Z', 1], 'BUY weak': ['2026-05-02T22:30Z', 1], 'BUY wait': ['2026-05-05T14:55Z', 1, 'late'], 'BUY none': ['2026-05-05T14:55Z', 1, 'none'], 'BUY cancelled': ['2026-05-06T12:10Z', 1],
  'SELL waiting': ['2026-05-16T06:55Z', 1], 'SELL pullback': ['2026-05-28T04:10Z', 1], 'SELL strong': ['2026-05-22T15:35Z', 1], 'SELL developing': ['2026-05-17T01:55Z', 4], 'SELL entry': ['2026-05-18T02:25Z', 1], 'SELL light': ['2026-05-23T08:10Z', 1], 'SELL quiet': ['2026-05-22T14:35Z', 1], 'SELL running': ['2026-05-27T16:25Z', 1], 'SELL less': ['2026-05-28T04:35Z', 1], 'SELL weak': ['2026-05-17T02:20Z', 1], 'SELL wait': ['2026-05-18T02:25Z', 1, 'late'], 'SELL none': ['2026-05-18T02:25Z', 1, 'none'], 'SELL cancelled': ['2026-05-17T01:15Z', 1],
  'no side quiet': ['2026-05-21T16:35Z', 1], 'no side busy': ['2026-05-16T11:40Z', 1], 'BUY asleep': ['2026-05-20T21:30Z', 1], 'SELL absorbed': ['2026-05-28T00:00Z', 1], 'BUY lost': ['2026-05-10T16:00Z', 1], 'SELL lost': ['2026-05-26T01:05Z', 1],
};
let sim = null; const seen = new Map(), bare = (x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c }), M1 = 60_000, M5 = 300_000;
export async function start() { sim = makeSim(await (await fetch('/mockups/flow-force/.work/pictures.json')).json()); await document.fonts.ready; }
export function at(T, m, how = '') {
  const B = modelsAt(sim, T, m), x = sim.candle(T), now = T + m * M1, m15 = sim.finished('M15', now), m1 = sim.finished('M1', now), feed = new RsiFeed({ structures: { state: { M15: { candles: m15.map(bare) } } } });
  const rsi = feed.value({ now, m5: { history: rsiHistory(sim.finished('M5', T).map(bare), M5), running: bare(B.running) } }), mins = m1.filter((b) => b.t >= T), run = { v: mins.reduce((s, b) => s + b.v, 0), bv: mins.reduce((s, b) => s + b.bv, 0), share: m / 5 };
  const force = how === 'none' ? forceModel(null, rsi) : forceModel(forceHistory({ m1: how === 'late' ? m1.filter((b) => b.t < T - M1) : m1, m15, P: feed.last?.judged }), rsi, run);
  const model = { ...B.after, chart: app.chartOf(x.recent, B.running, 'M5', x.ranges, B.after.chart.left, x.smc), adx: sim.adxAt(T, B.running), rsi, force };
  return { model, board: { ...model, chart: app.chartOf(x.done.map(bare), B.running, 'M5', x.ranges, B.after.chart.left, x.smc) } };
}
export function modelAt(name) { if (!seen.has(name)) { const [t, m, how] = MOMENTS[name]; seen.set(name, at(Date.parse(t), m, how)); } return seen.get(name); }
const use = (d) => { globalThis.FLOW_DESIGN = DESIGNS[d] ?? null; };
/** A picture of a model on a canvas `w` CSS px wide. d: 'before' or a design's letter. */
export function draw(cv, d, model, w, shape = '16:9') {
  const f = frameOf(shape, w); use(d); cv.width = f.width; cv.height = f.height; cv.style.width = `${w}px`;
  const L = app.drawPip(cv.getContext('2d'), model, { width: f.width, height: f.height, radius: f.radius, base: f.base }); return { ...globalThis.FLOW_BOX, f, L };
}
export const pip = (cv, d, name, w, shape) => draw(cv, d, modelAt(name).model, w, shape);
/** Only the FLOW line and the RSI line under it, of that picture. */
export function strip(cv, d, name, w, { shape = '16:9', css = 300 } = {}) {
  const big = document.createElement('canvas'), b = pip(big, d, name, css, shape), r = b.L.rows[2], y = Math.floor(b.y - 0.1 * b.h), h = Math.ceil(r.y + r.h - b.y + 0.2 * b.h), x = Math.max(0, b.x - 0.3 * b.h), W = Math.min(big.width - x, b.w + 0.6 * b.h);
  cv.width = Math.round(W); cv.height = h; cv.style.width = `${w}px`; cv.getContext('2d').drawImage(big, x, y, W, h, 0, 0, cv.width, cv.height);
}
/** The dashboard's chart: the app's own ChartBoard in a phone's column. */
export function dash(el, d, name) { use(d); const sec = document.createElement('section'); sec.className = 'board'; el.append(sec); const b = new ChartBoard(sec, { body: el }), { board } = modelAt(name); b.refresh(() => board); return b; }
