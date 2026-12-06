import { CONFIG, timeframe } from '../config.js';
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
import { estimate, liveZ } from '../engine/probability.js';
import { EventTimeline } from '../store/events.js';
import { tolerances, normalizeContext } from './context.js';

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
    this.checkpoints = {};
    this.netTrail = []; // [{ t: elapsed second, net }]: the score over the last few windows, for its speed
    this.recoveryArmed = true;
    this.timeline = new EventTimeline();
    this.price = new PriceBehaviorAnalyzer(open, tol.crossTol, w.mid);
    this.extremes = new HighLowTracker(open, tol);
    this.wick = new WickAnalyzer(open, ctx.atr, w.mid);
    this.volume = new VolumeAnalyzer(openTime, open, {
      medianMinuteVol: ctx.medianMinuteVol, priceBin: tol.priceBin, candleMinutes: tf.sec / 60, mid: w.mid,
    });
    this.momentum = new MomentumAnalyzer(ctx.sigma1s, w);
    this.volatility = new VolatilityAnalyzer(ctx.sigma1s, ctx.avgRange, w);
    this.pressure = new PressureAnalyzer(ctx.prevHigh, ctx.prevLow, tol.crossTol, tf.label);
    this.flow = new OrderFlowAnalyzer(openTime, open, ctx.medianMinuteVol);
    this.liquidity = new LiquidityAnalyzer(tol.touchTol); // order book: always 60 s (see README)
    this.structure = new StructureAnalyzer(openTime, open, tol);
    this.vwap = new VwapAnalyzer(open, tol, w.long);
    this.timeline.add('OPEN', openTime, open);
  }

  get current() { return this.closes.length ? this.closes[this.closes.length - 1] : this.open; }
  get elapsedSec() { return this.bars; }

  /** Accepts a 1s bar. Rejects duplicates, out-of-order and foreign-candle bars. */
  addBar(bar) {
    if (bar.t <= this.lastBarT || bar.t < this.openTime || bar.t > this.closeTime) return false;
    this.lastBarT = bar.t;
    this.bars++;
    this.closes.push(bar.c);
    const emit = (type, b, side, detail, price = b.c) => this.timeline.add(type, b.t, price, side, detail);
    this.price.update(bar, emit);
    this.extremes.update(bar, emit);
    this.wick.update(bar, emit);
    this.volume.update(bar, emit);
    this.momentum.update(bar, this.closes, emit);
    this.volatility.update(bar);
    this.pressure.update(bar, emit);
    this.flow.update(bar);
    this.structure.update(bar);
    this.vwap.update(bar);
    this.#recovery(bar);
    for (const min of this.tf.checkpoints) {
      if (!this.checkpoints[min] && bar.t - this.openTime >= min * 60_000 - 1000
        && bar.t - this.openTime < min * 60_000 + 60_000) {
        const s = this.snapshot();
        // z and elapsedSec let a missing probability be filled in later, with the same inputs
        this.checkpoints[min] = {
          net: s.strength.net, side: s.strength.side, probability: s.probability,
          consensus: { net: s.consensus.net, side: s.consensus.side, coverage: s.consensus.coverage },
          z: s.z, elapsedSec: s.elapsedSec,
          book: s.pressure.bookImbalance != null, bookCoverage: s.liquidity.coverage,
        };
      }
    }
    return true;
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

  // Price regains half of a meaningful drop below the open.
  #recovery(bar) {
    const low = this.extremes.low.value;
    const drop = this.open - low;
    if (drop < (this.context.atr || Infinity) * 0.25) return;
    const regained = (bar.c - low) / drop;
    if (this.recoveryArmed && regained >= 0.5) {
      this.recoveryArmed = false;
      this.timeline.add('RECOVERY', bar.t, bar.c, 1, `${Math.round(regained * 100)}% of drop regained`);
    } else if (regained < 0.2) this.recoveryArmed = true;
  }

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
    s.liquidity = this.liquidity.snapshot(flow60);
    s.liquidity.coverage = s.liquidity.samples && this.elapsedSec
      ? Math.min(100, (s.liquidity.samples / this.elapsedSec) * 100) : null;
    s.structure = this.structure.snapshot(current);
    s.vwap = this.vwap.snapshot(current);
    // one short window's worth of evidence per unit: the pseudo-amounts of sectionBias versus()
    s.scales = amountScales({
      open: this.open, sigma1s: this.context.sigma1s, expectedMove: s.expectedMove,
      medianMinuteVol: this.context.medianMinuteVol, short: tf.windows.short, candleSec: tf.sec,
    });
    // kept for the history comparison; the Master Meter needle uses s.consensus
    s.strength = candleStrength(s);
    s.consensus = consensus(s);
    s.consensus.velocity = this.#velocity(s.elapsedSec, s.consensus.net);
    const samples = this.getSamples();
    const z = liveZ(current, this.open, this.context.sigmaBlock, this.elapsedSec, tf);
    s.z = z;
    s.probability = samples && z != null ? estimate(samples, this.elapsedSec, z, 0.25, tf) : { ok: false, n: 0 };
    return s;
  }

  /** Checkpoints saved before the calibration was ready get their probability now. */
  fillCheckpoints(samples = this.getSamples()) {
    if (!samples) return;
    for (const cp of Object.values(this.checkpoints)) {
      if (!cp.probability?.ok && Number.isFinite(cp.z) && Number.isFinite(cp.elapsedSec)) {
        cp.probability = estimate(samples, cp.elapsedSec, cp.z, 0.25, this.tf);
      }
    }
  }

  /** Final record, using the exchange's official OHLC when provided. */
  finalize(official) {
    this.fillCheckpoints();
    const o = official ?? { o: this.open, h: this.extremes.high.value, l: this.extremes.low.value, c: this.current };
    const s = this.snapshot(o.c);
    const move = o.c - o.o;
    const band = (s.expectedMove || 0) * CONFIG.neutralBandSigma;
    const result = move > band ? 'Green' : move < -band ? 'Red' : 'Neutral';
    this.timeline.add('CLOSE', this.closeTime, o.c, Math.sign(move), result);
    return {
      timeframe: this.tf.id,
      openTime: this.openTime,
      ohlc: { o: o.o, h: o.h, l: o.l, c: o.c },
      official: Boolean(official),
      result, changePct: (move / o.o) * 100,
      coverage: (this.bars / this.tf.sec) * 100,
      bookCoverage: s.liquidity.coverage,
      strength: { bull: s.strength.bull, bear: s.strength.bear, net: s.strength.net, side: s.strength.side },
      consensus: { net: s.consensus.net, side: s.consensus.side, coverage: s.consensus.coverage },
      checkpoints: this.checkpoints,
      wick: { upper: s.wick.upper, lower: s.wick.lower, body: s.wick.body, dominance: s.wick.dominance },
      volume: { total: s.volume.total, buy: s.volume.buy, sell: s.volume.sell, delta: s.volume.delta, poc: s.volume.poc },
      behavior: {
        secAbove: s.price.secAbove, secBelow: s.price.secBelow, crosses: s.price.crossCount,
        highTouches: s.extremes.high.touches, lowTouches: s.extremes.low.touches,
        highRejections: s.extremes.high.rejections, lowRejections: s.extremes.low.rejections,
      },
      events: this.timeline.items.slice(-this.tf.savedEvents),
    };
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
