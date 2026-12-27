import { patternScore, PATTERN_FRAMES } from '../analyzers/patternScore.js';

/*
 * The data of Pattern Score (src/analyzers/patternScore.js): the finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js) and the M5 engine's finished ones (its context), only read.
 * Worked out once an M5 candle, when the candles that closed with the last one have all come (some seconds after the close: until then nothing), and the same until the next close: a later M1 candle is not read.
 * No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class PatternScoreFeed {
  /** structures: the E / I structure feed (its kept candles). */
  constructor({ structures = null } = {}) { Object.assign(this, { structures, last: null }); }

  /** live: the data is live; ctx: the M5 engine's context of its running candle, or null. → { side, pct, strong, parts, t: the close it was read at }, or null: not sure enough, or not known. */
  value({ live = false, ctx = null } = {}) {
    const T = ctx?.openTime;
    if (!live || !Number.isFinite(T)) return null;
    if (this.last?.t !== T) {
      const candles = this.#at(T, ctx.closed), x = candles && patternScore(candles);
      if (!x) return null; // (a candle is still on its way, or too few of them are known: asked again)
      this.last = { t: T, out: x.speaks ? { side: x.side, pct: x.pct, strong: x.strong, parts: x.parts, t: T } : null };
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
    return out;
  }
}
