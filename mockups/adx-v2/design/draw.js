/* One picture of a real moment in a design (A … E) or as the app is now ('now'), drawn by the app's own pipDraw.js. */
import { makeSim } from '/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/mockups/doubles/lib/pictures.js';
import { depthsAt } from '/mockups/adx-lines/lib/depths.js';
import * as now from '/mockups/adx-v2/before/pipDraw.js?d=now';
import { trendStrength, TREND_BEHIND } from '/mockups/adx-v2/before/trend.js';
import { statesOf, reading, decide } from '/mockups/adx-v2/lib/moment.js';
const sim = makeSim(await (await fetch('/mockups/doubles/data/candles.json')).json()), M1 = 60_000, kept = new Map(), apps = {};
/** T: the running M5 candle's open time, m: the minutes gone in it. */
export async function momentOf(T, m = 3) {
  const key = `${T} ${m}`; if (kept.has(key)) return kept.get(key);
  const { after, running } = modelsAt(sim, T, m), x = sim.candle(T), at = T + m * M1, tf = {}, last = (id) => { const r = tf[id].rows.at(-1); return { ...r, ...reading(r) }; };
  tf.M1 = statesOf(sim.finished('M1', at), 'M1'); tf.M5 = statesOf(x.done, 'M5', running); tf.M15 = statesOf(sim.finished('M15', at), 'M15');
  const card = { M1: last('M1'), M5: last('M5'), M15: last('M15') }; card.bias = decide(card);
  const old = (list) => trendStrength(list.slice(-TREND_BEHIND - 1)), trend = now.trendOf({ M1: old(sim.finished('M1', at)), M5: old(x.done), M15: old(sim.finished('M15', at)) });
  const v = { model: { ...after, trend, card, adx: tf.M5, chart: now.chartOf(x.recent, running, 'M5', x.ranges, after.chart.left, x.smc) }, old: await depthsAt(x.done, running), card, rows: tf.M5.rows, history: x.done, running, ranges: x.ranges, smc: x.smc };
  kept.set(key, v); return v;
}
export async function paint(cv, d, T, { m = 3, shape = '16:9', css = 560, change = null } = {}) {
  const M = await momentOf(T, m), f = frameOf(shape), app = d === 'now' ? now : (apps[d] ??= await import(`/mockups/adx-v2/before/pipDraw.js?d=${d}`));
  cv.width = f.width; cv.height = f.height; cv.style.width = `${css}px`;
  let model = d === 'now' ? { ...M.model, adx: M.old } : M.model; if (change) model = change(model, M);
  app.drawPip(cv.getContext('2d'), model, { width: f.width, height: f.height, radius: f.radius, base: f.base });
  return M;
}
