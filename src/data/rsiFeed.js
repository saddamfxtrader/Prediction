import { rsiHistory, rsiReading, rsiModel } from '../analyzers/rsi.js';
import { candleStart } from '../core/utils.js';

/*
 * The RSI engine's data (src/analyzers/rsi.js), read from what the page already has: no request,
 * no connection of its own. Only reads the other feeds, never changes them.
 *  - M5: the history the M5 engine computes once per candle from its context download (ctx.rsi, from
 *    the same finished candles as the chart), and its running candle.
 *  - M1 and M15: the finished candles the E / I structure feed keeps (src/data/structureFeed.js),
 *    their history computed again only when a new candle arrives there.
 *  - Their running candles, which no feed has: M1 from the kept 1-second bars of this minute (the
 *    price now as its close), M15 from the finished M5 candles of this quarter hour and the running
 *    M5 candle. Both exact. The minute after a close, until the structure feed has asked for the
 *    finished candle (1.5 s), that candle is built the same way and counts as running: what it
 *    shows is developing, a confirmed signal comes only from the feed's finished candles.
 * A timeframe whose finished candles are more than two candles old is unknown (as the E / I line).
 */
const M1_MS = 60_000, M5_MS = 300_000, M15_MS = 900_000;
/** The kept 1-second bars must reach this close to now to make the running M1 candle. */
export const RSI_SECONDS_LAG_MS = 6000;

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

export class RsiFeed {
  /** structures: the E / I structure feed (its kept candles); seconds: the kept 1-second bars (src/store/secondStore.js). */
  constructor({ structures, seconds }) {
    this.structures = structures;
    this.seconds = seconds;
    this.cache = {};
  }

  /** A timeframe's history from the structure feed's candles, computed once per newest finished candle. */
  #history(id, ms) {
    const s = this.structures?.state?.[id];
    if (!s || s.last == null) return null;
    const c = this.cache[id];
    if (c?.last === s.last) return c.history;
    const history = rsiHistory(s.candles, ms);
    this.cache[id] = { last: s.last, history };
    return history;
  }

  /** M1 now: its history, the finished candles the feed has not delivered yet and the running candle, from the kept seconds. */
  #m1(now, price) {
    const H = this.#history('M1', M1_MS), open = candleStart(now, M1_MS);
    if (!H || H.t < open - 2 * M1_MS) return null;
    const live = [];
    for (let t = H.t + M1_MS; t < open; t += M1_MS) {
      const run = this.seconds?.run(t, t + M1_MS);
      const bar = run && run.end >= t + M1_MS ? joinBars(run.bars, t) : null;
      if (!bar) return rsiReading(H);
      live.push(bar);
    }
    if (!Number.isFinite(price)) return rsiReading(H, live);
    const run = this.seconds?.run(open, now);
    if (!run || run.end < now - RSI_SECONDS_LAG_MS) return rsiReading(H, live); // a hole in the seconds: no running candle
    const bar = joinBars(run.bars, open) ?? { t: open, o: price, h: price, l: price, c: price };
    live.push({ ...bar, h: Math.max(bar.h, price), l: Math.min(bar.l, price), c: price });
    return rsiReading(H, live);
  }

  /** M15 now: its history, and its running candle from the finished M5 candles of this quarter hour and the running M5 one. */
  #m15(now, m5) {
    const H = this.#history('M15', M15_MS), open = candleStart(now, M15_MS);
    if (!H || H.t < open - 2 * M15_MS) return null;
    if (!m5?.running) return rsiReading(H);
    const recent = Array.isArray(m5.recent) ? m5.recent : [];
    const within = (t0, t1) => recent.filter((b) => b.t >= t0 && b.t < t1);
    const live = [];
    for (let t = H.t + M15_MS; t < open; t += M15_MS) {
      const bars = within(t, t + M15_MS);
      if (bars.length !== M15_MS / M5_MS) return rsiReading(H);
      live.push(joinBars(bars, t));
    }
    const runT = m5.running.t;
    if (candleStart(runT, M15_MS) !== open) return rsiReading(H, live);
    const done = within(open, runT);
    if (done.length !== (runT - open) / M5_MS) return rsiReading(H, live);
    live.push(joinBars([...done, m5.running], open));
    return rsiReading(H, live);
  }

  /**
   * The picture's RSI values (rsiModel). now: the market's clock; price: the price now (null: not
   * known); m5: { history (the M5 engine's ctx.rsi), recent (its finished candles, ctx.recent),
   * running ({ t, o, h, l, c }) } or null when the M5 candle's context is not there; bias: the M5 E
   * structure (shownStructure), read only.
   */
  value({ now, price = null, m5 = null, bias = null } = {}) {
    const M5 = m5?.history ? rsiReading(m5.history, m5.running ? [m5.running] : []) : null;
    return rsiModel({ M1: this.#m1(now, price), M5, M15: this.#m15(now, m5) }, { bias: structureBias(bias) });
  }
}
