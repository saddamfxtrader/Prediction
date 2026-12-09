import { timeframe } from '../config.js';
import { PriceBehaviorAnalyzer } from '../analyzers/priceBehavior.js';
import { HighLowTracker } from '../analyzers/highLow.js';
import { WickAnalyzer } from '../analyzers/wick.js';
import { VolumeAnalyzer } from '../analyzers/volume.js';
import { MomentumAnalyzer } from '../analyzers/momentum.js';
import { VolatilityAnalyzer } from '../analyzers/volatility.js';
import { PressureAnalyzer } from '../analyzers/pressure.js';
import { OrderFlowAnalyzer } from '../analyzers/orderFlow.js';
import { LiquidityAnalyzer } from '../analyzers/liquidity.js';
import { StructureAnalyzer } from '../analyzers/structure.js';
import { VwapAnalyzer } from '../analyzers/vwap.js';
import { candleStrength } from '../engine/strength.js';
import { consensus, scoreVelocity } from '../engine/consensus.js';
import { amountScales } from '../engine/sectionBias.js';
import { RegimeTracker } from '../engine/regime.js';
import { estimate, remainingSigma } from '../engine/probability.js';
import { tolerances, normalizeContext } from './context.js';
import { candleLevels } from './levels.js';

/**
 * One candle of one timeframe = one session. Nothing is carried over to the next one.
 * tf: a TIMEFRAMES entry or id (default H1). The context may use the generic names
 * (atr, sigmaBlock, avgRange) or the old H1 names (atr1h, sigma5m, avgRange5m).
 */
export class CandleSession {
  constructor(openTime, open, context, getSamples = () => null, tfIn = null) {
    const tf = timeframe(tfIn);
    this.tf = tf;
    this.openTime = openTime;
    this.closeTime = openTime + tf.ms - 1;
    this.open = open;
    this.context = normalizeContext(context);
    this.getSamples = getSamples;
    const ctx = this.context;
    const w = tf.windows;
    const tol = tolerances(open, ctx.atr, tf);
    this.closes = [];
    this.bars = 0;
    this.lastBarT = openTime - 1000;
    this.book = null;   // top-20 totals of the newest book, for Book Imbalance
    this.bookT = null;
    this.netTrail = []; // [{ t: elapsed second, net }]: the score over the last few windows, for its speed
    this.price = new PriceBehaviorAnalyzer(open, tol.crossTol, w.mid);
    this.extremes = new HighLowTracker(open, tol);
    this.tol = tol;
    this.wick = new WickAnalyzer(open, ctx.atr, w.mid, {
      openTime, sec: tf.sec, typical: ctx.medianMinuteVol ? ctx.medianMinuteVol / 60 : null, tol: tol.crossTol,
    });
    this.volume = new VolumeAnalyzer(openTime, open, {
      medianMinuteVol: ctx.medianMinuteVol, priceBin: tol.priceBin, candleMinutes: tf.sec / 60, mid: w.mid,
    });
    this.momentum = new MomentumAnalyzer(ctx.sigma1s, w);
    this.volatility = new VolatilityAnalyzer(ctx.sigma1s, ctx.avgRange, w);
    // the levels this candle watches (context: swings, day, sessions, larger timeframes)
    this.levels = candleLevels(ctx.levels, open, {
      tol: tol.touchTol, reach: 3 * (ctx.atr || open * 0.004), skip: [ctx.prevHigh, ctx.prevLow],
    });
    this.pressure = new PressureAnalyzer(ctx.prevHigh, ctx.prevLow, tol.crossTol, { levels: this.levels, hold: w.mid });
    this.flow = new OrderFlowAnalyzer(openTime, open, ctx.medianMinuteVol, {
      short: w.short, long: w.long, touchTol: tol.touchTol, rejectDist: tol.rejectDist,
    });
    this.near = (price) => this.#near(price);
    this.liquidity = new LiquidityAnalyzer(tol.touchTol); // order book: always 60 s (see README)
    // SMC micro structure (shown only): the scale of the micro candles (tf.calibration blocks)
    const micro = tolerances(open, ctx.microAtr, { sec: tf.calibration.blockSec });
    this.structure = new StructureAnalyzer(openTime, open, tol, {
      hold: w.mid, external: ctx.external ?? null,
      micro: { rejectDist: micro.rejectDist, crossTol: micro.crossTol, hold: w.short, blockMs: tf.calibration.blockMs },
    });
    this.vwap = new VwapAnalyzer(open, tol, w.long);
    this.regime = new RegimeTracker();
  }

  get current() { return this.closes.length ? this.closes[this.closes.length - 1] : this.open; }
  get elapsedSec() { return this.bars; }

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
    this.volatility.update(bar);
    this.pressure.update(bar);
    this.flow.update(bar, this.near);
    this.liquidity.trade(bar);
    this.structure.update(bar);
    this.vwap.update(bar);
    return true;
  }

  /**
   * Is price at a level? The candle's own high and low, its value area, the previous candle's
   * high and low, and the context levels; "at" = within two touch tolerances.
   */
  #near(price) {
    const d = 2 * this.tol.touchTol;
    const at = (x) => x != null && Math.abs(price - x) <= d;
    const va = this.vwap.levels();
    const ctx = this.context;
    if (at(this.extremes.high.value) || at(this.extremes.low.value) || at(va.vah) || at(va.val)
      || at(ctx.prevHigh) || at(ctx.prevLow)) return true;
    return this.levels.some((l) => at(l.price));
  }

  /** Levels that became known after the open (a larger timeframe that synced later). */
  addLevels(list) {
    const fresh = candleLevels(list, this.open, {
      tol: this.tol.touchTol, reach: 3 * (this.context.atr || this.open * 0.004),
      skip: [this.context.prevHigh, this.context.prevLow, ...this.levels.map((l) => l.price)],
    });
    if (!fresh.length) return;
    this.levels.push(...fresh);
    this.pressure.addLevels(fresh);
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
   * Speed of the score: its change over the last short window (tf.windows.short: 30 s on
   * H1, 15 s on M15). One point per elapsed second is kept (the newest snapshot of that
   * second wins), so calling snapshot() often does not change the result.
   */
  #velocity(t, net) {
    const win = this.tf.windows.short;
    const trail = this.netTrail;
    const last = trail[trail.length - 1];
    if (Number.isFinite(net)) {
      if (last && last.t === t) last.net = net;
      else if (!last || t > last.t) trail.push({ t, net });
      while (trail.length && trail[0].t < t - 2 * win) trail.shift();
    }
    return { delta: scoreVelocity(trail.slice(0, -1), t, net, win), windowSec: win };
  }

  /**
   * Everything known about the candle now (fields: src/types.js).
   * @param {number} [livePrice] the newest trade price, when newer than the last bar
   * @returns {import('../types.js').Snapshot}
   */
  snapshot(livePrice) {
    const current = livePrice ?? this.current;
    const extremes = this.extremes.snapshot();
    const high = Math.max(extremes.high.value, current);
    const low = Math.min(extremes.low.value, current);
    const momentum = this.momentum.snapshot(this.closes);
    const pct = (x) => (x / this.open) * 100;
    const wick = this.wick.snapshot(current);
    const tf = this.tf;
    const s = {
      timeframe: tf.id, candleSec: tf.sec,
      openTime: this.openTime, closeTime: this.closeTime,
      open: this.open, current, high, low,
      elapsedSec: this.elapsedSec,
      coverage: Math.min(100, (this.bars / Math.max(1, Math.floor((this.lastBarT - this.openTime) / 1000) + 1)) * 100),
      // expected candle move: sigma of one calibration block × √(blocks per candle) (5m × √12 on H1)
      expectedMove: this.context.sigmaBlock
        ? this.open * this.context.sigmaBlock * Math.sqrt(tf.calibration.blocks) : this.context.atr,
      price: this.price.snapshot(current, this.closes),
      extremes, wick, momentum,
      volume: this.volume.snapshot(this.context.priorDayDelta),
      volatility: this.volatility.snapshot(this.closes),
      percent: {
        change: pct(current - this.open),
        maxUp: pct(high - this.open), maxDown: pct(low - this.open),
        range: pct(high - low), body: pct(Math.abs(current - this.open)),
        upperWick: pct(wick.upper), lowerWick: pct(wick.lower),
        fromHigh: pct(current - high), fromLow: pct(current - low),
      },
      maxUpMove: high - this.open,
      maxDownMove: this.open - low,
    };
    const flow60 = this.volume.window(60);
    // A book older than a few seconds (page was closed then) is not today's book.
    const freshBook = this.bookT != null && this.bookT >= this.lastBarT - 5000 ? this.book : null;
    s.pressure = this.pressure.snapshot({
      flow60: tf.windows.mid === 60 ? flow60 : this.volume.window(tf.windows.mid),
      flow300: this.volume.window(tf.windows.long),
      book: freshBook, high, low, price: current, momentum,
    });
    s.flow = this.flow.snapshot();
    // the volume's effort vs its result over the long window (5 minutes on H1): a card, not in the meter
    s.volume.effort = this.volume.effort(tf.windows.long);
    // the volume baseline the "heavy", "spike" and "pace" cards compare with
    s.volume.base = this.context.volumeBase ?? null;
    // the levels this candle watches (for the dashboard's Levels list)
    s.levels = this.levels;
    s.liquidity = this.liquidity.snapshot(flow60);
    s.liquidity.coverage = s.liquidity.samples && this.elapsedSec
      ? Math.min(100, (s.liquidity.samples / this.elapsedSec) * 100) : null;
    s.structure = this.structure.snapshot(current);
    // delta divergence is measured at swings (Structure) and shown with the Order Flow
    s.flow.bullDiv = s.structure.bullDiv;
    s.flow.bearDiv = s.structure.bearDiv;
    s.vwap = this.vwap.snapshot(current);
    // one short window's worth of evidence per unit: the pseudo-amounts of sectionBias versus()
    s.scales = amountScales({
      open: this.open, sigma1s: this.context.sigma1s, expectedMove: s.expectedMove,
      medianMinuteVol: this.context.medianMinuteVol, short: tf.windows.short, candleSec: tf.sec,
    });
    // TREND / RANGE / EXPANSION, kept with hysteresis over this candle's snapshots
    s.regime = this.regime.update(s);
    // the old score, kept for the scoreboard's comparison (tools/): computed only when read
    let strength;
    Object.defineProperty(s, 'strength', { enumerable: true, configurable: true, get: () => (strength ??= candleStrength(s)) });
    s.consensus = consensus(s);
    s.consensus.velocity = this.#velocity(s.elapsedSec, s.consensus.net);
    const samples = this.getSamples();
    // sigma (log) of the move still to come: by the hour of day when the calibration is loaded
    const left = remainingSigma(this.context.sigmaBlock, this.elapsedSec, tf,
      { profile: samples?.profile ?? null, returns: this.context.blockReturns, openTime: this.openTime });
    const z = left ? Math.log(current / this.open) / left : null;
    s.z = z;
    // a normal (1 sigma) move from here to the close, in dollars: the "±$ to close" of the Close Estimate
    s.closeRange = left ? current * left : null;
    s.probability = samples && z != null ? estimate(samples, this.elapsedSec, z, 0.25, tf) : { ok: false, n: 0 };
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
