import { divSeries, divergences, DIV_MIN } from '../analyzers/divergence.js';
import { runningCandle } from './trendlineRowFeed.js';
import { candleStart } from '../core/utils.js';

/*
 * The regular divergences of M1, M5 and M15 (src/analyzers/divergence.js), for the three rows under the ranges' (src/ui/divergenceRow.js), read
 * from what the page already has: no request, no connection of its own.
 *  - Each timeframe from its own finished candles (M1's and M15's: src/data/structureFeed.js keeps 999 of each; M5's: the M5 engine's), so what is sure
 *    comes from closed candles alone and a reload says the same.
 *  - The running candle, always the one right after the newest finished one, out of the kept 1-second bars (M5's and M15's: of its finished M1
 *    candles, then the seconds after them) with its volume: it may begin a divergence (not sure yet) or end one. A second not known in
 *    between: no guess, the finished candles alone.
 *  - A newest finished candle more than two candles old, or too few of them: null, not known (the rule of the rows above).
 * What is not sure yet moves with every trade: its % is told anew only once it is DIV_HOLD away, so the row stands still.
 */
export const DIV_ROWS = Object.freeze([Object.freeze({ id: 'M1', ms: 60_000 }), Object.freeze({ id: 'M5', ms: 300_000 }), Object.freeze({ id: 'M15', ms: 900_000 })]);
/** The % of a divergence that is not sure yet changes in steps of this many at the least. */
export const DIV_HOLD = 5;

/** The candle of length ms that opened at `open`, up to now, whole: { t, o, h, l, c, v, bv }, or null (runningCandle's rule). m1: finished M1 candles; bars: the kept seconds. */
export function runningBar({ m1, bars, open, ms, now }) {
  const p = runningCandle({ m1, bars, open, ms, now });
  if (!p) return null;
  const end = Math.min(candleStart(now, 1000), open + ms);
  let t = open, o = null, v = 0, bv = 0;
  const add = (b) => { o ??= b.o; v += b.v > 0 ? b.v : 0; bv += b.bv > 0 ? b.bv : 0; };
  if (ms > 60_000) for (const b of m1 ?? []) if (b.t === t && t + 60_000 <= end) { add(b); t += 60_000; }
  for (; t < end; t += 1000) {
    const b = bars.get(t);
    if (!b) break;
    if (!b.empty && b.n !== 0) add(b);
  }
  return { t: open, o, ...p, v, bv };
}

export class DivergenceFeed {
  /** structures: the E / I structure feed (its kept M1 and M15 candles); seconds: the store of 1-second bars. */
  constructor({ structures = null, seconds = null } = {}) {
    this.structures = structures;
    this.seconds = seconds;
    this.rows = Object.fromEntries(DIV_ROWS.map(({ id }) => [id, { list: null, shut: null, held: null, pct: null }]));
  }

  #row({ id, ms }, list, now) {
    const S = this.rows[id];
    if (list?.length && S.list !== list) Object.assign(S, { list, shut: list.length < DIV_MIN ? null : { all: divergences(list, divSeries(list), id) } });
    if (!S.shut || !(S.list.at(-1).t >= candleStart(now, ms) - 2 * ms)) return null;
    const run = runningBar({ m1: this.structures?.state?.M1?.candles, bars: this.seconds?.bars, open: S.list.at(-1).t + ms, ms, now });
    let all = S.shut.all;
    if (run) { const C = [...S.list, run]; all = divergences(C, divSeries(C), id, { running: true, held: S.held }); }
    const x = all[0], was = S.held;
    S.held = x ?? null;
    if (!x) return {};
    const { d, k, sure, n, of } = x;
    S.pct = !sure && was && was.d === d && was.t === x.t && was.n === n && Math.abs(x.pct - S.pct) < DIV_HOLD ? S.pct : x.pct;
    return { d, pct: S.pct, n, of, k, sure };
  }

  /** The rows at the market's time `now` (m5: the M5 engine's finished candles, null while they are being fetched: the last ones stay): { M1, M5, M15 }, each the newest divergence { d, pct, n, of, k, sure }, {} (there is none) or null (not known). */
  value({ now, m5 = null } = {}) {
    const kept = this.structures?.state, lists = { M1: kept?.M1?.candles, M5: m5, M15: kept?.M15?.candles };
    return Object.fromEntries(DIV_ROWS.map((tf) => [tf.id, Number.isFinite(now) ? this.#row(tf, lists[tf.id], now) : null]));
  }
}
