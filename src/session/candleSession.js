import { timeframe } from '../config.js';
import { PriceBehaviorAnalyzer } from '../analyzers/priceBehavior.js';
import { HighLowTracker } from '../analyzers/highLow.js';
import { WickAnalyzer } from '../analyzers/wick.js';
import { VolumeAnalyzer } from '../analyzers/volume.js';
import { MomentumAnalyzer } from '../analyzers/momentum.js';
import { PressureAnalyzer } from '../analyzers/pressure.js';
import { OrderFlowAnalyzer } from '../analyzers/orderFlow.js';
import { LiquidityAnalyzer } from '../analyzers/liquidity.js';
import { StructureAnalyzer } from '../analyzers/structure.js';
import { VwapAnalyzer } from '../analyzers/vwap.js';
import { tolerances } from './context.js';
import { candleLevels } from './levels.js';

/**
 * One candle of one timeframe = one session. Nothing is carried over to the next one.
 * tf: a TIMEFRAMES entry or id (default M15). Context: atr, sigma1s, levels, … (buildContext).
 */
export class CandleSession {
  constructor(openTime, open, context, tfIn = null) {
    const tf = timeframe(tfIn);
    this.tf = tf;
    this.openTime = openTime;
    this.closeTime = openTime + tf.ms - 1;
    this.open = open;
    this.context = { ...context, atr: context?.atr ?? null };
    const ctx = this.context;
    const w = tf.windows;
    const tol = tolerances(open, ctx.atr, tf);
    this.closes = [];
    this.bars = 0;
    this.lastBarT = openTime - 1000;
    this.book = null;   // top-20 totals of the newest book, for Book Imbalance
    this.bookT = null;
    this.price = new PriceBehaviorAnalyzer(open, tol.crossTol, w.mid);
    this.extremes = new HighLowTracker(open, tol);
    this.tol = tol;
    this.wick = new WickAnalyzer(open, ctx.atr, w.mid, {
      openTime, sec: tf.sec, typical: ctx.medianMinuteVol ? ctx.medianMinuteVol / 60 : null, tol: tol.crossTol,
    });
    this.volume = new VolumeAnalyzer(open, ctx.medianMinuteVol);
    this.momentum = new MomentumAnalyzer(ctx.sigma1s, w);
    // the levels this candle watches: the swing highs and lows of this timeframe's candles
    this.levels = candleLevels(ctx.levels, open, {
      tol: tol.touchTol, reach: 3 * (ctx.atr || open * 0.004), skip: [ctx.prevHigh, ctx.prevLow],
    });
    this.pressure = new PressureAnalyzer(ctx.prevHigh, ctx.prevLow, tol.crossTol, { levels: this.levels, hold: w.mid });
    this.flow = new OrderFlowAnalyzer(openTime, open, ctx.medianMinuteVol, {
      short: w.short, long: w.long, touchTol: tol.touchTol, rejectDist: tol.rejectDist,
    });
    this.near = (price) => this.#near(price);
    this.liquidity = new LiquidityAnalyzer(tol.touchTol); // order book: always 60 s windows
    // the E / I structure (CHoCH / BOS) of this timeframe's finished candles, and the swings inside the candle
    this.structure = new StructureAnalyzer(openTime, open, tol, {
      hold: w.mid, internal: ctx.internal ?? null, external: ctx.external ?? null,
    });
    this.vwap = new VwapAnalyzer(open, tol, w.long);
  }

  get current() { return this.closes.length ? this.closes[this.closes.length - 1] : this.open; }

  /** Accepts a 1s bar. Rejects duplicates, out-of-order and foreign-candle bars. */
  addBar(bar) {
    if (bar.t <= this.lastBarT || bar.t < this.openTime || bar.t > this.closeTime) return false;
    this.lastBarT = bar.t;
    this.bars++;
    this.closes.push(bar.c);
    this.price.update(bar);
    this.extremes.update(bar);
    this.wick.update(bar);
    this.volume.update(bar);
    this.pressure.update(bar);
    this.flow.update(bar, this.near);
    this.liquidity.trade(bar);
    this.structure.update(bar);
    this.vwap.update(bar);
    return true;
  }

  /**
   * Is price at a level? The candle's own high and low, its value area (VAH / VAL), the previous candle's
   * high and low, and the swing levels; "at" = within two touch tolerances.
   */
  #near(price) {
    const d = 2 * this.tol.touchTol;
    const at = (x) => x != null && Math.abs(price - x) <= d;
    const va = this.vwap.va;
    const ctx = this.context;
    if (at(this.extremes.high.value) || at(this.extremes.low.value) || at(va?.high) || at(va?.low)
      || at(ctx.prevHigh) || at(ctx.prevLow)) return true;
    return this.levels.some((l) => at(l.price));
  }

  /** Accepts a parsed depth20 book (parseDepth) received during this candle. */
  addBook(book, time) {
    if (!book || time < this.openTime || time > this.closeTime) return false;
    if (this.bookT != null && time <= this.bookT) return false;
    this.liquidity.update(book, time);
    this.book = { bid: book.bid20, ask: book.ask20 };
    this.bookT = time;
    return true;
  }

  /**
   * Everything known about the candle now: what the section's cards read (src/session/section.js).
   * @param {number} [livePrice] the newest trade price, when newer than the last bar
   */
  snapshot(livePrice) {
    const current = livePrice ?? this.current;
    const extremes = this.extremes.snapshot();
    const high = Math.max(extremes.high.value, current);
    const low = Math.min(extremes.low.value, current);
    const momentum = this.momentum.snapshot(this.closes);
    const pct = (x) => (x / this.open) * 100;
    const w = this.tf.windows;
    const s = {
      openTime: this.openTime, open: this.open, current, high, low,
      price: this.price.snapshot(this.closes),
      extremes, momentum,
      wick: this.wick.snapshot(current),
      volume: this.volume.snapshot(this.context.priorDayDelta),
      percent: { fromHigh: pct(current - high), fromLow: pct(current - low) },
      maxUpMove: high - this.open,
      maxDownMove: this.open - low,
    };
    const flow60 = this.volume.window(60);
    // A book older than a few seconds (page was closed then) is not today's book.
    const freshBook = this.bookT != null && this.bookT >= this.lastBarT - 5000 ? this.book : null;
    s.pressure = this.pressure.snapshot({
      flow60: w.mid === 60 ? flow60 : this.volume.window(w.mid),
      flow300: this.volume.window(w.long),
      book: freshBook, high, low, price: current,
    });
    s.flow = this.flow.snapshot();
    // the volume's effort vs its result over the long window (3 minutes on M15)
    s.volume.effort = this.volume.effort(w.long);
    s.liquidity = this.liquidity.snapshot(flow60);
    s.structure = this.structure.snapshot(current);
    s.vwap = this.vwap.snapshot(current);
    return s;
  }
}

/**
 * Feeds exchange 1s bars and stored book updates in time order, the same order live
 * data arrives in: a book received during second T is added before the bar of T.
 * Books after the last bar (received while the replay was loading) come last.
 */
export function replay(session, bars, books = []) {
  let j = 0;
  for (const bar of bars) {
    while (j < books.length && books[j].t < bar.t + 1000) { session.addBook(books[j].book, books[j].t); j++; }
    session.addBar(bar);
  }
  for (; j < books.length; j++) session.addBook(books[j].book, books[j].t);
  return session;
}
