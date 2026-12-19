import { boardsOf, holdLevel, readLevel, M1_MS, M5_MS, M15_MS } from '../analyzers/levels.js';
import { candleStart } from '../core/utils.js';

/*
 * The key-level engine's data (src/analyzers/levels.js), read from what the page already has: no
 * request, no connection of its own. Only reads the other feeds, never changes them.
 *  - The finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js):
 *    M5 is made of whole groups of five M1 candles and H1 / H4 / D1 of whole groups of M15 candles,
 *    each equal to the exchange's own candle.
 *  - The M5 range engine's running ranges (the M5 session's, read only).
 * The levels and the choice among them are made again only when an M5 candle has closed (or a new
 * M15 candle arrived): between those the picture's level is the same one at the same price, and
 * only its distance and its TESTING / APPROACH follow the price now. A timeframe whose finished
 * candles are more than two candles old is unknown (as the E / I line): no level then.
 */
export class LevelFeed {
  /** structures: the E / I structure feed (its kept candles). */
  constructor({ structures }) {
    this.structures = structures;
    this.cache = null;
  }

  /** The held level of the finished candles { level, board } (null: none), computed once per M5 close / M15 candle. */
  #held(m1, m15, ranges) {
    const closeT = Math.floor((m1.last + M1_MS) / M5_MS) * M5_MS;
    const key = `${closeT}|${m15.last}|${ranges.length}:${ranges.at(-1)?.end ?? 0}:${ranges.map((r) => (r?.out ? 1 : 0)).join('')}`;
    if (this.cache?.key !== key) this.cache = { key, closeT, held: holdLevel(boardsOf({ m1: m1.candles, m15: m15.candles, ranges })) };
    return this.cache;
  }

  /**
   * The picture's level (readLevel: { price, role, tags, str, st, dev, d, a }), or null: no line (no
   * level worth showing, or the candles are not known yet). now: the market's clock; price: the
   * price now; running: the running M5 candle ({ h, l }); ranges: the M5 session's ranges.
   */
  value({ now, price = null, running = null, ranges = [] } = {}) {
    if (!Number.isFinite(now)) return null;
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15;
    if (m1?.last == null || m15?.last == null) return null;
    if (m1.last < candleStart(now, M1_MS) - 2 * M1_MS || m15.last < candleStart(now, M15_MS) - 2 * M15_MS) return null;
    const { held, closeT } = this.#held(m1, m15, Array.isArray(ranges) ? ranges : []);
    if (!held || closeT < candleStart(now, M5_MS) - 2 * M5_MS) return null;
    return readLevel(held.level, held.board, price, running);
  }
}
