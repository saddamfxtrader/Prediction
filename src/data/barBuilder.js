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
    this.coveredUntil = nextT; // seconds before this came from REST, not from live trades
    this.lastTime = -Infinity; // exchange time of the newest live trade
    this.late = 0;             // live trades that arrived after their second was already closed
  }

  addTrade({ price, qty, time, buyerIsMaker, count = 1 }) {
    const t = secondStart(time);
    if (t < this.nextT) {
      // already covered by REST = harmless; closed by flush() = this trade is lost
      if (t >= this.coveredUntil) this.late++;
      return false;
    }
    this.lastTime = Math.max(this.lastTime, time);
    if (this.bar && t > this.bar.t) this.#emit();
    if (!this.bar) {
      this.#fillUntil(t);
      this.bar = { t, o: price, h: price, l: price, c: price, v: 0, bv: 0, n: 0 };
      this.seq = 0; this.hSeq = 0; this.lSeq = 0;
    }
    const b = this.bar;
    this.seq++;
    // first time each extreme was reached: tells HighLowTracker which came first
    if (price > b.h) { b.h = price; this.hSeq = this.seq; }
    if (price < b.l) { b.l = price; this.lSeq = this.seq; }
    b.c = price;
    b.v += qty;
    if (!buyerIsMaker) b.bv += qty; // buyer was the taker => aggressive buy
    b.n += count;
    return true;
  }

  /**
   * Close every second that is certainly complete. Trades arrive in order, so a second
   * before the newest trade's second is complete. With no trades, wait quietMs.
   */
  flush(now, graceMs = 1500, quietMs = 5000) {
    const limit = secondStart(Math.min(now - graceMs, Math.max(this.lastTime, now - quietMs)));
    if (this.bar && this.bar.t < limit) this.#emit();
    if (!this.bar) this.#fillUntil(limit);
  }

  #emit() {
    const b = this.bar;
    this.bar = null;
    if (this.hSeq !== this.lSeq) b.hFirst = this.hSeq < this.lSeq;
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
