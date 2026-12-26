import { poolsOf, drawOnLiquidity } from '../analyzers/liquidity.js';
import { M5_MS, M15_MS } from '../analyzers/levels.js';
import { LATE_MS } from './absorbFeed.js';

/*
 * The data of Draw on Liquidity (src/analyzers/liquidity.js): the finished M15 candles the E / I structure feed keeps (src/data/structureFeed.js), the M5 engine's finished ones after them (its context)
 * and the running candle, only read. The pools are looked for once an M5 candle, and again when an M15 candle has come; with the price only the two distances change. The M15 candle of a close comes some
 * seconds after it: until then the ones before it and the M5 candles since say the same, but for a swing that is new with it; at most LATE_MS, then it is not known.
 * No request, no connection, no timer; after a reload the same candles and the same price give the same answer.
 */
export class LiquidityFeed {
  /** structures: the E / I structure feed (its kept candles); now(): exchange time. */
  constructor({ structures = null, now = Date.now } = {}) { Object.assign(this, { structures, now, last: null }); }

  /** live: the data is live; ctx: the M5 engine's context of its running candle, or null; running: that candle so far. → drawOnLiquidity's value, or null: not known, or a pool on one side only. */
  value({ live = false, ctx = null, running = null } = {}) {
    const m15 = this.structures?.state?.M15, list = ctx?.closed, open = ctx?.openTime;
    if (!live || !list || !running || m15?.last == null) return null;
    const T = m15.last + M15_MS, due = Math.floor(open / M15_MS) * M15_MS;
    if (T < due - M15_MS || (T < due && this.now() >= due + LATE_MS)) return null;
    if (this.last?.m15 !== m15.candles || this.last.m5 !== list || this.last.open !== open) {
      const n = Math.max(0, (open - T) / M5_MS), since = n ? list.slice(-n) : [], whole = since.length === n && since.every((b, i) => b.t === T + i * M5_MS);
      this.last = { m15: m15.candles, m5: list, open, pools: whole ? poolsOf(m15.candles, since) : null };
    }
    return drawOnLiquidity(this.last.pools, running);
  }
}
