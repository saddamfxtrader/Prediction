import { TIMEFRAMES } from '../config.js';

/**
 * Every live order-book update (one per second, already reduced by parseDepth())
 * is kept as long as the longest shown candle (M15, 15 minutes), so a reload can always
 * replay the running candle of every timeframe, and nothing older is kept (the level
 * sources H1 / H4 / H8 read no books). When the
 * page is reloaded, or a candle is replayed, the book of every second the page was
 * open is fed back, so Book Coverage does not restart at zero. Seconds when no page
 * was open stay missing: the exchange offers no order-book history, and nothing is
 * invented for them.
 */
export const BOOK_RETAIN_MS = Math.max(...Object.values(TIMEFRAMES).map((tf) => tf.ms));
const RECENT_MS = BOOK_RETAIN_MS;

/** parseDepth() result -> flat record (about 15 numbers). */
export function packBook(t, b) {
  return {
    t, id: b.id ?? null, bb: b.bestBid, ba: b.bestAsk, bbq: b.bestBidQty, baq: b.bestAskQty,
    b5: b.bid5, a5: b.ask5, b20: b.bid20, a20: b.ask20,
    bwp: b.bidWall.price, bwq: b.bidWall.qty, awp: b.askWall.price, awq: b.askWall.qty,
    bs: b.bidSpan, as: b.askSpan,
  };
}

/** Flat record -> { t, book } with the exact parseDepth() shape. */
export function unpackBook(r) {
  return {
    t: r.t,
    book: {
      id: r.id ?? null,
      bestBid: r.bb, bestAsk: r.ba, bestBidQty: r.bbq, bestAskQty: r.baq,
      bid5: r.b5, ask5: r.a5, bid20: r.b20, ask20: r.a20,
      bidWall: { price: r.bwp, qty: r.bwq }, askWall: { price: r.awp, qty: r.awq },
      bidSpan: r.bs, askSpan: r.as,
    },
  };
}

export class BookStore {
  /** backend: a db.js backend, or a promise of one. */
  constructor(backend) {
    this.backend = Promise.resolve(backend);
    this.recent = [];  // newest updates of this page, also before they are written
    this.pending = [];
    this.writing = null;
  }

  add(t, book) {
    if (!book || !Number.isFinite(t)) return;
    const last = this.recent[this.recent.length - 1];
    if (last && t <= last.t) return;
    const rec = packBook(t, book);
    this.recent.push(rec);
    this.pending.push(rec);
    const cut = t - RECENT_MS;
    let i = 0;
    while (i < this.recent.length && this.recent[i].t < cut) i++;
    if (i) this.recent.splice(0, i);
  }

  /** [{ t, book }] with from <= t < to, oldest first, from this page and earlier ones. */
  async between(from, to) {
    let stored = [];
    try { stored = await (await this.backend).booksBetween(from, to); } catch { /* memory only */ }
    const byT = new Map();
    for (const r of stored) byT.set(r.t, r);
    for (const r of this.recent) if (r.t >= from && r.t < to) byT.set(r.t, r);
    return [...byT.values()].sort((a, b) => a.t - b.t).map(unpackBook);
  }

  async flush() {
    if (this.writing) return this.writing;
    if (!this.pending.length) return;
    const batch = this.pending;
    this.pending = [];
    this.writing = (async () => {
      try { await (await this.backend).putBooks(batch); } catch { /* storage full or refused: memory still has it */ }
      this.writing = null;
    })();
    return this.writing;
  }

  async prune(now) {
    try { await (await this.backend).deleteBooksBefore(now - BOOK_RETAIN_MS); } catch { /* ignore */ }
  }
}
