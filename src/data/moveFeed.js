import { expectedMove } from '../analyzers/expectedMove.js';

/*
 * The data of the Expected Move (src/analyzers/expectedMove.js): the M5 engine's finished candles (its context), read once a candle and kept until the next one closes. No request, no
 * connection, no timer; after a reload the same candles give the same numbers.
 */
export class MoveFeed {
  constructor() { this.last = null; }

  /**
   * live: the data is live; ctx: the M5 engine's context of its running candle, or null; running: that candle so far.
   * → { p: the last close, near, far: dollars from it, passed: price has already been beyond `far` in this candle }, or null: not known.
   */
  value({ live = false, ctx = null, running = null } = {}) {
    const list = ctx?.closed;
    if (!live || !list || !running) return null;
    if (this.last?.list !== list || this.last.T !== ctx.openTime) this.last = { list, T: ctx.openTime, out: expectedMove(list, ctx.openTime) };
    const { out } = this.last;
    return out && { ...out, passed: Math.max(running.h - out.p, out.p - running.l) > out.far };
  }
}
