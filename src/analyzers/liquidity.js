import { safeDiv } from '../core/utils.js';

/** Near-touch depth change (in one book update) that counts as pulled / stacked liquidity. */
export const PULL_RATIO = 0.3;
/** A drop in depth is "consumed" (eaten by trades) when the taker volume since the last book covers this share of it. */
export const CONSUMED_SHARE = 0.7;
/** A stack that is pulled again within this many book updates, with no trades eating it, was a spoof. */
export const SPOOF_UPDATES = 3;

/**
 * Binance depth20 payload -> numbers used here. null when a side is empty or unreadable.
 * Levels arrive best first: bids high -> low, asks low -> high.
 */
export function parseDepth(d) {
  const side = (rows) => (Array.isArray(rows) ? rows : [])
    .map(([p, q]) => [+p, +q]).filter(([p, q]) => Number.isFinite(p) && Number.isFinite(q));
  const bids = side(d?.bids), asks = side(d?.asks);
  if (!bids.length || !asks.length) return null;
  const total = (rows, n) => rows.slice(0, n).reduce((s, [, q]) => s + q, 0);
  const wall = (rows) => rows.reduce((w, [p, q]) => (q > w.qty ? { price: p, qty: q } : w), { price: rows[0][0], qty: -1 });
  return {
    // the book's own id (Binance lastUpdateId): the same book sent twice is counted once
    id: Number.isFinite(+d?.lastUpdateId) ? +d.lastUpdateId : null,
    bestBid: bids[0][0], bestAsk: asks[0][0], bestBidQty: bids[0][1], bestAskQty: asks[0][1],
    bid5: total(bids, 5), ask5: total(asks, 5), bid20: total(bids, 20), ask20: total(asks, 20),
    bidWall: wall(bids), askWall: wall(asks),
    bidSpan: bids[0][0] - bids[bids.length - 1][0], askSpan: asks[asks.length - 1][0] - asks[0][0],
  };
}

/**
 * Resting liquidity of this candle, from the live depth20 stream (≈ one update per second).
 * The book cannot be rebuilt from REST, so it starts when the page is live in this candle;
 * "Book Coverage" shows how many seconds that is. Every update is O(1).
 *
 * A drop of the near depth (top 5) while the mid stays put is one of two things:
 *  - consumed: the taker volume that hit that side since the last book covers CONSUMED_SHARE
 *    of the drop (taker buys eat asks, taker sells eat bids): an attack, not a cancel;
 *  - pulled: otherwise (the resting orders were cancelled).
 * A stack (top 5 +30%) pulled again within SPOOF_UPDATES updates without trades is a spoof:
 * it is taken off the stacks, counted as a spoof, and its cancel is not a pull either.
 */
export class LiquidityAnalyzer {
  constructor(moveTol) {
    this.moveTol = moveTol; // mid moves larger than this are price moves, not pulls/stacks
    this.samples = 0;
    this.spreadSum = 0; this.maxSpread = null;
    this.bidHeavy = 0; this.askHeavy = 0;
    this.bidPulls = 0; this.askPulls = 0; this.bidStacks = 0; this.askStacks = 0;
    this.bidConsumed = 0; this.askConsumed = 0; this.bidSpoofs = 0; this.askSpoofs = 0;
    this.stackAt = { bid: null, ask: null }; // sample number of the last stack of each side
    this.takerBuy = 0; this.takerSell = 0;   // taker volume since the last book
    this.last = null;
    this.lastId = null;
    this.history = []; // [{ t, bid20, ask20 }]
    this.ref = 0;      // index of the newest sample at least 60 s older than the last one
  }

  /** A 1s bar: its taker volume is what may have eaten the book before the next update. */
  trade(bar) {
    if (!(bar?.v > 0)) return;
    this.takerBuy += bar.bv;
    this.takerSell += bar.v - bar.bv;
  }

  /** One side's drop of near depth: consumed, pulled, or the end of a spoof. */
  #drop(side, before, now) {
    const gone = before - now;
    const eaten = side === 'ask' ? this.takerBuy : this.takerSell;
    if (eaten >= CONSUMED_SHARE * gone) { side === 'ask' ? this.askConsumed++ : this.bidConsumed++; return; }
    const at = this.stackAt[side];
    if (at != null && this.samples - at <= SPOOF_UPDATES) {
      // stacked and gone again, untouched: a spoof, neither a stack nor a pull
      if (side === 'ask') { this.askStacks--; this.askSpoofs++; } else { this.bidStacks--; this.bidSpoofs++; }
      this.stackAt[side] = null;
      return;
    }
    side === 'ask' ? this.askPulls++ : this.bidPulls++;
  }

  update(book, t) {
    if (!book || (this.last && t <= this.last.t)) return;
    if (book.id != null && book.id === this.lastId) return; // the same book again
    this.lastId = book.id ?? null;
    const mid = (book.bestBid + book.bestAsk) / 2;
    const spread = book.bestAsk - book.bestBid;
    this.samples++;
    this.spreadSum += spread;
    this.maxSpread = Math.max(this.maxSpread ?? spread, spread);
    if (book.bid20 > book.ask20) this.bidHeavy++;
    else if (book.bid20 < book.ask20) this.askHeavy++;
    const prev = this.last;
    if (prev && Math.abs(mid - prev.mid) <= this.moveTol) {
      const change = (now, before) => (before > 0 ? now / before - 1 : 0);
      const b = change(book.bid5, prev.book.bid5), a = change(book.ask5, prev.book.ask5);
      if (b <= -PULL_RATIO) this.#drop('bid', prev.book.bid5, book.bid5);
      else if (b >= PULL_RATIO) { this.bidStacks++; this.stackAt.bid = this.samples; }
      if (a <= -PULL_RATIO) this.#drop('ask', prev.book.ask5, book.ask5);
      else if (a >= PULL_RATIO) { this.askStacks++; this.stackAt.ask = this.samples; }
    }
    this.takerBuy = 0; this.takerSell = 0;
    this.last = { t, mid, book };
    this.history.push({ t, bid20: book.bid20, ask20: book.ask20 });
    const target = t - 60_000;
    while (this.ref + 1 < this.history.length && this.history[this.ref + 1].t <= target) this.ref++;
  }

  /** flow60: taker volume of the last 60 s ({ v, bv }), from VolumeAnalyzer.window(60). */
  snapshot(flow60) {
    const b = this.last?.book;
    if (!b) {
      return {
        samples: 0, nearBid: null, nearAsk: null, bidWall: null, askWall: null,
        bidHeavy: null, askHeavy: null, bidStacks: null, askStacks: null, bidPulls: null, askPulls: null,
        bidConsumed: null, askConsumed: null, bidSpoofs: null, askSpoofs: null,
        buyVsAsk: null, sellVsBid: null, bidChange: null, askChange: null,
        bidDensity: null, askDensity: null, avgSpread: null, maxSpread: null, topLean: null,
      };
    }
    const old = this.history[this.ref];
    const ref = old && old.t <= this.last.t - 60_000 ? old : null;
    const pctChange = (now, before) => (before ? (now / before - 1) * 100 : null);
    const sell60 = flow60 ? flow60.v - flow60.bv : null;
    return {
      samples: this.samples,
      nearBid: b.bid5, nearAsk: b.ask5,
      bidWall: b.bidWall, askWall: b.askWall,
      bidHeavy: this.bidHeavy, askHeavy: this.askHeavy,
      bidStacks: this.bidStacks, askStacks: this.askStacks,
      bidPulls: this.bidPulls, askPulls: this.askPulls,
      bidConsumed: this.bidConsumed, askConsumed: this.askConsumed,
      bidSpoofs: this.bidSpoofs, askSpoofs: this.askSpoofs,
      buyVsAsk: flow60 ? safeDiv(flow60.bv, b.ask5) : null,
      sellVsBid: flow60 ? safeDiv(sell60, b.bid5) : null,
      bidChange: ref ? pctChange(b.bid20, ref.bid20) : null,
      askChange: ref ? pctChange(b.ask20, ref.ask20) : null,
      bidDensity: b.bidSpan > 0 ? (b.bid20 / b.bidSpan) * 10 : null, // ₿ per $10
      askDensity: b.askSpan > 0 ? (b.ask20 / b.askSpan) * 10 : null,
      avgSpread: this.spreadSum / this.samples, maxSpread: this.maxSpread,
      topLean: safeDiv((b.bestBidQty - b.bestAskQty) * 100, b.bestBidQty + b.bestAskQty),
    };
  }
}
