import { candleStart } from '../core/utils.js';
import { fiveReading } from '../analyzers/five.js';

/*
 * The data of the five-minute call (src/analyzers/five.js), read from what the page already has: no request, no connection of its own. Only reads
 * the other feeds, never changes them.
 *  - M1 and M15 (H1 put together from it): the finished candles the E / I structure feed keeps (src/data/structureFeed.js).
 *  - M5: the finished candles of the M5 engine's context (ctx.history, the ones the chart draws), for the trend card alone.
 * Each minute is read once, when its M1 candle has come (a second or two after it closed; at a quarter of an hour the M15 candle too): the same after a
 * reload. A call is for the minute it was read in, as it was measured (research/five/README.md). Until the next minute's candle has come it stays, late.
 * DIP and DON'T CHASE (src/data/dipFeed.js) go first: no call at all while DON'T CHASE is on, and none against the trend a DIP lies in.
 */
const MS = 60_000;

export class FiveFeed {
  /** structures: the E / I structure feed (its kept candles of M1 and M15). */
  constructor({ structures = null } = {}) {
    this.structures = structures;
    this.kept = [];
  }

  /** The reading of the minute that opened at T, worked out once for the same candles. */
  #at(T, m1, m15, m5) {
    let k = this.kept.find((x) => x.T === T && x.m1 === m1 && x.m15 === m15 && x.m5 === m5);
    if (!k) {
      k = { T, m1, m15, m5, out: fiveReading(m1, m15, m5, T) };
      this.kept = [k, ...this.kept].slice(0, 2);
    }
    return k.out;
  }

  /**
   * now: the market's clock; m5: { history: the M5 engine's finished candles } or null; dip: what src/data/dipFeed.js says now, or null.
   * → { t, side, grade, fresh, late, dip: a DIP of its side is on } or null: nothing now.
   */
  value({ now, m5 = null, dip = null } = {}) {
    const m1 = this.structures?.state?.M1?.candles, m15 = this.structures?.state?.M15?.candles, list = m5?.history;
    if (!Number.isFinite(now) || !m1?.length || !m15?.length || !list?.length) return null;
    const T = candleStart(now, MS), came = m1.at(-1).t + MS >= T && m15.at(-1).t + 900_000 >= candleStart(T, 900_000);
    const out = this.#at(came ? T : T - MS, m1, m15, list);
    if (!out || dip?.kind === 'chase' || dip?.side === -out.side) return null;
    return { ...out, late: !came, dip: Boolean(dip) };
  }
}
