import { pullbackHistory, rsiModel } from '../analyzers/rsi.js';
import { candleStart } from '../core/utils.js';

/*
 * The RSI engine's data (src/analyzers/rsi.js), read from what the page already has: no request, no connection of its own.
 * Only reads the other feeds, never changes them.
 *  - M5: the history the M5 engine computes once per candle from its context download (ctx.rsi, from the same finished
 *    candles as the chart), and its running candle.
 *  - M15: the finished candles the E / I structure feed keeps (src/data/structureFeed.js), the ones the trend card reads too.
 * Every past close is judged once per new candle of either; each half second only the running candle is read on from there.
 * A timeframe whose newest finished candle is more than two candles old is unknown, as on the E / I and the trend line.
 */
const M5_MS = 300_000, M15_MS = 900_000;

export class RsiFeed {
  /** structures: the E / I structure feed (its kept candles of M15). */
  constructor({ structures = null } = {}) {
    this.structures = structures;
    this.last = null;
  }

  /** The judged closes, worked out once per M5 history and list of M15 candles (a new candle: a new one). */
  #judged(history, m15) {
    if (this.last?.history !== history || this.last.m15 !== m15) this.last = { history, m15, judged: pullbackHistory(history, m15) };
    return this.last.judged;
  }

  /**
   * The picture's RSI values (rsiModel) or null (unknown). now: the market's clock; m5: { history (the M5 engine's
   * ctx.rsi), running ({ t, o, h, l, c }) } or null when the M5 candle's context is not there.
   */
  value({ now, m5 = null } = {}) {
    const m15 = this.structures?.state?.M15?.candles, fresh = (t, ms) => t >= candleStart(now, ms) - 2 * ms;
    if (!m5?.history || !m15?.length || !fresh(m5.history.t, M5_MS) || !fresh(m15.at(-1).t, M15_MS)) return null;
    return rsiModel(this.#judged(m5.history, m15), m5.running);
  }
}

/* Not used by the app: mockups/trendlines builds and reads its candles with these two. */
/** One candle opening at t from shorter candles ({ o, h, l, c }) in order, or null without any. */
export function joinBars(bars, t) {
  if (!bars?.length) return null;
  let h = -Infinity, l = Infinity;
  for (const b of bars) { if (b.h > h) h = b.h; if (b.l < l) l = b.l; }
  return { t, o: bars[0].o, h, l, c: bars.at(-1).c };
}

/** The direction of a structure (src/analyzers/structure.js shownStructure): its latest CHoCH's, else its BOS's; 0 none. */
export function structureBias(x) {
  const d = (v) => (v === 1 || v === -1 ? v : 0);
  return x ? d(x.choch) || d(x.bos) : 0;
}
