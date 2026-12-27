import { patternScore, PATTERN_FRAMES } from '../analyzers/patternScore.js';

/*
 * The data of Pattern Score (src/analyzers/patternScore.js): the finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js) and the M5 engine's finished ones (its context), only read.
 * Worked out once an M5 candle, when the candles that closed with the last one have all come (some seconds after the close: until then it says that it waits), and the same until the next close: a later M1 candle is not read.
 * The M5 engine builds its newest candle from live trades, and it can open a cent away from the exchange's own (when its first second had no trade), until it is downloaded: here it is put together from the exchange's five M1 candles.
 * No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class PatternScoreFeed {
  /** structures: the E / I structure feed (its kept candles). */
  constructor({ structures = null } = {}) { Object.assign(this, { structures, last: null }); }

  /**
   * live: the data is live; ctx: the M5 engine's context of its running candle, or null.
   * → { side, pct, speaks: whether it is sure enough to be relied on at all, strong, parts, t: the close it was read at }; { wait: true, t }: a candle is still on its way, or too few of them are known; null: not live.
   */
  value({ live = false, ctx = null } = {}) {
    const T = ctx?.openTime;
    if (!live || !Number.isFinite(T)) return null;
    if (this.last?.t !== T) {
      const candles = this.#at(T, ctx.closed), x = candles && patternScore(candles);
      if (!x) return { wait: true, t: T }; // (asked again)
      this.last = { t: T, out: { side: x.side, pct: x.pct, speaks: x.speaks, strong: x.strong, parts: x.parts, t: T } };
    }
    return this.last.out;
  }

  /** The candles as they were at the close T: { M1, M5, M15 }, each with the last one closed by then; null while one of these is not there. */
  #at(T, m5) {
    const state = this.structures?.state, lists = { M1: state?.M1?.candles, M5: m5, M15: state?.M15?.candles }, out = {};
    for (const [frame, ms] of Object.entries(PATTERN_FRAMES)) {
      const list = lists[frame], due = Math.floor(T / ms) * ms - ms;
      let n = list?.length ?? 0;
      while (n && list[n - 1].t > due) n--;
      if (!n || list[n - 1].t !== due) return null;
      out[frame] = n === list.length ? list : list.slice(0, n);
    }
    const five = out.M1.slice(-5), t = T - PATTERN_FRAMES.M5;
    if (five.length < 5 || five[0].t !== t) return null;
    out.M5 = [...out.M5.slice(0, -1), { t, o: five[0].o, h: Math.max(...five.map((b) => b.h)), l: Math.min(...five.map((b) => b.l)), c: five[4].c }];
    return out;
  }
}
