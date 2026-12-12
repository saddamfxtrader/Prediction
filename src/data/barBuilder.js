import { secondStart } from '../core/utils.js';

/**
 * Turns trade events into gap-free 1-second bars, the single input format of the running
 * candle (identical to Binance "1s" klines used for backfill).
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
    }
    const b = this.bar;
    if (price > b.h) b.h = price;
    if (price < b.l) b.l = price;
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

/** 1-second bars ({ t, o, h, l, c, v, bv, n }) -> bars of `step` ms from `from` on (local klines). */
export function aggregateBars(seconds, step, from = -Infinity) {
  const out = [];
  let cur = null;
  for (const s of seconds) {
    const t = Math.floor(s.t / step) * step;
    if (t < from) continue;
    if (!cur || cur.t !== t) {
      cur = { t, o: s.o, h: s.h, l: s.l, c: s.c, v: 0, bv: 0, n: 0 };
      out.push(cur);
    }
    cur.h = Math.max(cur.h, s.h);
    cur.l = Math.min(cur.l, s.l);
    cur.c = s.c;
    cur.v += s.v ?? 0;
    cur.bv += s.bv ?? 0;
    cur.n += s.n ?? 0;
  }
  return out;
}
