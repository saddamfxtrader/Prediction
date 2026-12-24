import { atrSeries } from './range.js';
import { addFractalCandle, fractalStructure, INTERNAL_PIVOT } from './structure.js';
import { nextState, atRisk } from './trendLife.js';
import { nextSwing, measuresOf, chancesOf, sureSide, SURE_TURN, SURE_LENGTH } from './trendSure.js';

/*
 * The trend engine (ADX v2): the trend of one timeframe at three depths, candle by candle, from that timeframe's
 * finished candles only.
 *
 *   Micro   the push now                (an average of 4 candles)
 *   Middle  the swing                   (13)
 *   Main    the timeframe's own trend   (55)
 *
 * One depth's number at a candle:
 *   v = (the step its EMA of n closes made on this candle ÷ ATRref) × √n ÷ NOISE
 *   ATRref  the middle one (median) of the last 200 values of ATR(14): the timeframe's usual candle. One wild candle does
 *           not move it, so a big move cannot make itself look small.
 *   × √n    a longer average moves less on every candle: this makes the three depths comparable.
 *   NOISE   what the same number usually is (its spread) in a market without a trend: real candles, each turned up or down at
 *           random. So |v| 1 is ordinary noise and the same limits hold on every timeframe and depth.
 * Wilder's ADX, with every usual length and smoothing, was measured beside it (as were moving averages, regression and
 * others, about 1,400 settings): at the same steadiness it says a trend later, or, as early, it changes its mind far more often
 * (mockups/adx-v2/STEP2.md). The line keeps its name in the app.
 *
 * From the number comes a state (its side, level, phase, age …: src/analyzers/trendLife.js), from the three states together
 * a word and, from M5 and M15, one answer (src/analyzers/trendBias.js). Beside it stands how sure a side is: the chance that it is right and
 * its second grade, CONFIRMED (src/analyzers/trendSure.js). They change nothing of the states.
 *
 * Nothing looks ahead and nothing changes later: a candle's row is made of it and the candles before it. The first
 * TREND_WARM candles of a list are only read, not told: the averages still remember where the list began. After them a
 * candle's row is the same whichever candle the list began at (1.6 million rows compared: the last difference was at
 * candle 464), so a reload or the list moving on by a candle changes nothing that was shown.
 */
export const TREND_DEPTHS = Object.freeze(['micro', 'middle', 'main']);
/** Each depth's average, in candles. */
export const TREND_LENGTH = Object.freeze({ micro: 4, middle: 13, main: 55 });
/** One ordinary noise of each number (its spread without a trend; mockups/adx-v2/data/chosen-*.json). */
export const TREND_NOISE = Object.freeze({
  M1: Object.freeze({ micro: 1.0737, middle: 1.0685, main: 1.0538 }),
  M5: Object.freeze({ micro: 1.0118, middle: 1.0081, main: 0.9669 }),
  M15: Object.freeze({ micro: 0.8716, middle: 0.8597, main: 0.8372 }),
});
/** The ATR's length, how many of its values ATRref is the median of, and the fewest it is taken from. */
export const TREND_ATR = 14;
export const TREND_USUAL = 200;
const USUAL_MIN = 50;
/** Candles read before the first one that is told, and before the first one whose chances are worked out (CONFIRMED looks back at what it was). */
export const TREND_WARM = 500;
const SURE_WARM = 400;

const ok = (b) => Boolean(b) && [b.t, b.h, b.l, b.c].every(Number.isFinite);
const step = (n) => 2 / (n + 1);

/** The first place in a sorted list whose value is ≥ x. */
function placeOf(sorted, x) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; }
  return lo;
}

/** The states of the three depths at a candle closing at c, after the rows' `prev`. k: { id, ref, inner, before: the closes of the 3 candles before it, newest first }. → { row, ema } */
function read(t, c, ema, prev, { id, ref, inner, before }) {
  const move = [0, 0], row = { t }, now = {};
  for (const p of before) { const q = (c - p) / ref; move[0] = Math.max(move[0], q); move[1] = Math.max(move[1], -q); }
  let lower = 0;
  for (const d of TREND_DEPTHS) {
    const n = TREND_LENGTH[d];
    now[d] = ema[d] + step(n) * (c - ema[d]);
    row[d] = nextState(prev?.[d] ?? null, { v: (((now[d] - ema[d]) / ref) * Math.sqrt(n)) / TREND_NOISE[id][d], move, lower, inner }, d);
    lower = row[d].side;
  }
  row.main.risk = atRisk(row, prev?.main ?? null);
  return { row, ema: now };
}

/**
 * The trend of timeframe id ('M1', 'M5', 'M15') at each of its finished candles ({ t, h, l, c }, oldest first):
 * { id, t: the newest one's open time, rows: [{ t, micro, middle, main }] (trendLife.js states, each with its chances up and down and
 * `confirmed`: src/analyzers/trendSure.js) from the TREND_WARM-th candle on, next: what trendAhead reads on from }. null with too few candles.
 */
export function trendHistory(candles, id) {
  const list = (candles ?? []).filter(ok);
  if (!TREND_NOISE[id] || list.length <= TREND_WARM) return null;
  const atr = atrSeries(list, TREND_ATR), st = fractalStructure([]), usual = [], sorted = [], rows = [];
  let ema = Object.fromEntries(TREND_DEPTHS.map((d) => [d, list[0].c])), prev = null, ref = NaN;
  const swing = {}, half = {}, sure = {}, turn = (d) => SURE_TURN[id][d] * ref;
  list.forEach((b, i) => {
    addFractalCandle(st, b, INTERNAL_PIVOT);
    if (Number.isFinite(atr[i])) { // the last TREND_USUAL values, kept sorted: their median
      usual.push(atr[i]);
      sorted.splice(placeOf(sorted, atr[i]), 0, atr[i]);
      if (usual.length > TREND_USUAL) sorted.splice(placeOf(sorted, usual.shift()), 1);
    }
    ref = sorted[sorted.length >> 1];
    for (const d of TREND_DEPTHS) {
      swing[d] = nextSwing(swing[d] ?? null, b, i, turn(d));
      half[d] = nextSwing(half[d] ?? null, b, i, turn(d) / 2);
    }
    if (usual.length < USUAL_MIN || !(ref > 0)) {
      ema = Object.fromEntries(TREND_DEPTHS.map((d) => [d, ema[d] + step(TREND_LENGTH[d]) * (b.c - ema[d])]));
      return;
    }
    const r = read(b.t, b.c, ema, prev, { id, ref, inner: st.trend, before: [1, 2, 3].map((j) => list[i - j].c) });
    ema = r.ema;
    prev = r.row;
    if (i < SURE_WARM) return;
    for (const d of TREND_DEPTHS) {
      const n = TREND_LENGTH[d], s = r.row[d], unit = ref * Math.sqrt(n) * TREND_NOISE[id][d];
      const p = chancesOf(measuresOf(list, i, { n, unit, ema: ema[d], v: s.v, half: half[d], whole: swing[d], turn: turn(d), length: SURE_LENGTH[d] }));
      sure[d] = sureSide(sure[d] ?? 0, p, d);
      Object.assign(s, p, { confirmed: s.side !== 0 && sure[d] === s.side });
    }
    if (i >= TREND_WARM) rows.push(r.row);
  });
  if (!rows.length) return null;
  return { id, t: rows.at(-1).t, rows, next: { ema, ref, inner: st.trend, before: list.slice(-3).reverse().map((b) => b.c) } };
}

/** What the row of the running candle ({ t, c }) would be were it closed now: read on from the history, which it does not change. null when it is not after it. */
export function trendAhead(H, running) {
  if (!H || !(running?.t > H.t) || !Number.isFinite(running.c)) return null;
  return read(running.t, running.c, H.next.ema, H.rows.at(-1), { id: H.id, ...H.next }).row;
}
