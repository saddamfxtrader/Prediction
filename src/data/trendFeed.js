import { candleStart } from '../core/utils.js';
import { trendHistory, trendAhead } from '../analyzers/trend.js';
import { trendOutput } from '../analyzers/trendBias.js';
import { trendConfirm } from '../analyzers/trendSure.js';

/*
 * The trend engine's data (src/analyzers/trend.js), read from what the page already has: no request, no connection of
 * its own. Only reads the other feeds, never changes them.
 *  - M5: the finished candles of the M5 engine's context (ctx.history, the ones the chart draws) and its running candle.
 *  - M1 and M15: the finished candles the E / I structure feed keeps (src/data/structureFeed.js).
 * Each history is worked out again only when a new candle is there. Only finished candles count on the card; M5's running
 * candle is read as it stands for the chart's dashed end, and never kept.
 * CONFIRMED (src/analyzers/trendSure.js) is filled in here, where the timeframes meet: M1's Main is held against M5's, M5's against M15's.
 * A timeframe whose newest finished candle is more than two candles old is unknown (null), as on the E / I line.
 */
export const TREND_ROW = Object.freeze([
  Object.freeze({ id: 'M1', ms: 60_000 }),
  Object.freeze({ id: 'M5', ms: 300_000 }),
  Object.freeze({ id: 'M15', ms: 900_000 }),
]);

export class TrendFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15). */
  constructor({ structures = null } = {}) {
    this.structures = structures;
    this.cache = {};
    this.graded = {};
    this.last = trendOutput();
  }

  /** A timeframe's history, worked out once per list of candles (a new candle: a new list). */
  #history(id, list) {
    const c = this.cache[id];
    if (c?.list === list) return c.history;
    const history = list?.length ? trendHistory(list, id) : null;
    this.cache[id] = { list, history };
    return history;
  }

  /** A history with its CONFIRMED grades, worked out once per history and that of the next larger timeframe. */
  #graded(id, history, higher) {
    const c = this.graded[id];
    if (c?.history === history && c.higher === higher) return c.out;
    const out = trendConfirm(history, higher);
    this.graded[id] = { history, higher, out };
    return out;
  }

  /**
   * The trend now. now: the market's clock; m5: { history: the M5 engine's finished candles, running: its running
   * candle ({ t, o, h, l, c }) or null }, or null when they are not there. →
   * { rows: { M1, M5, M15 }: each its newest finished candle's row ({ t, micro, middle, main }) or null: the card,
   *   adx: M5's rows candle by candle for its chart, or null exactly when rows.M5 is: { t: the newest finished one's
   *   time, rows (oldest first, the last one is rows.M5 itself), ahead: [the running candle's] or [] } }.
   */
  value({ now, m5 = null } = {}) {
    const lists = { M1: this.structures?.state?.M1?.candles, M5: m5?.history, M15: this.structures?.state?.M15?.candles };
    const H = {};
    for (const { id, ms } of TREND_ROW) {
      const h = this.#history(id, lists[id] ?? null);
      H[id] = h && h.t >= candleStart(now, ms) - 2 * ms ? h : null;
    }
    H.M15 = this.#graded('M15', H.M15, null);
    H.M5 = this.#graded('M5', H.M5, H.M15);
    H.M1 = this.#graded('M1', H.M1, H.M5);
    const rows = Object.fromEntries(TREND_ROW.map(({ id }) => [id, H[id]?.rows.at(-1) ?? null]));
    if (TREND_ROW.some(({ id }) => rows[id] !== this.rows?.[id])) this.last = trendOutput(rows);
    this.rows = rows;
    const ahead = trendAhead(H.M5, m5?.running);
    return { rows, adx: H.M5 && { t: H.M5.t, rows: H.M5.rows, ahead: ahead ? [ahead] : [] } };
  }

  /** The engine's reading for other engines (src/analyzers/trendBias.js trendOutput), frozen: that of the latest value(). */
  output() {
    return this.last;
  }
}
