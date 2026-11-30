import { secondStart } from '../core/utils.js';

/**
 * Turns trade events into gap-free 1-second bars, the single input format of the
 * analysis engine (identical to Binance "1s" klines used for backfill).
 */
export class SecondBarBuilder {
  constructor(onBar) {
    this.onBar = onBar;
    this.reset(0, null);
  }

  /** nextT: first second not yet emitted. lastClose: price before it. */
  reset(nextT, lastClose) {
    this.nextT = nextT;
    this.lastClose = lastClose;
    this.bar = null;
  }

  addTrade({ price, qty, time, buyerIsMaker, count = 1 }) {
    const t = secondStart(time);
    if (t < this.nextT) return false; // already covered
    if (this.bar && t > this.bar.t) this.#emit();
    if (!this.bar) {
      this.#fillUntil(t);
      this.bar = { t, o: price, h: price, l: price, c: price, v: 0, bv: 0, n: 0 };
    }
    const b = this.bar;
    b.h = Math.max(b.h, price);
    b.l = Math.min(b.l, price);
    b.c = price;
    b.v += qty;
    if (!buyerIsMaker) b.bv += qty; // buyer was the taker => aggressive buy
    b.n += count;
    return true;
  }

  /** Close every second that ended before `now` (minus a grace period). */
  flush(now, graceMs = 1500) {
    const limit = secondStart(now - graceMs);
    if (this.bar && this.bar.t < limit) this.#emit();
    if (!this.bar) this.#fillUntil(limit);
  }

  #emit() {
    const b = this.bar;
    this.bar = null;
    this.lastClose = b.c;
    this.nextT = b.t + 1000;
    this.onBar(b);
  }

  #fillUntil(t) {
    if (this.lastClose == null || !this.nextT) return;
    while (this.nextT < t) {
      const p = this.lastClose;
      const flat = { t: this.nextT, o: p, h: p, l: p, c: p, v: 0, bv: 0, n: 0 };
      this.nextT += 1000;
      this.onBar(flat);
    }
  }
}
