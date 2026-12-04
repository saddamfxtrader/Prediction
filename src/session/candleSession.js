import { CONFIG } from '../config.js';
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
import { estimate, liveZ } from '../engine/probability.js';
import { EventTimeline } from '../store/events.js';
import { tolerances } from './context.js';

/** One H1 candle = one session. Nothing is carried over to the next one. */
export class CandleSession {
  constructor(openTime, open, context, getSamples = () => null) {
    this.openTime = openTime;
    this.closeTime = openTime + CONFIG.hourMs - 1;
    this.open = open;
    this.context = context;
    this.getSamples = getSamples;
    const tol = tolerances(open, context.atr1h);
    this.closes = [];
    this.bars = 0;
    this.lastBarT = openTime - 1000;
    this.book = null;
    this.checkpoints = {};
    this.recoveryArmed = true;
    this.timeline = new EventTimeline();
    this.price = new PriceBehaviorAnalyzer(open, tol.crossTol);
    this.extremes = new HighLowTracker(open, tol);
    this.wick = new WickAnalyzer(open, context.atr1h);
    this.volume = new VolumeAnalyzer(openTime, open, { medianMinuteVol: context.medianMinuteVol, priceBin: tol.priceBin });
    this.momentum = new MomentumAnalyzer(context.sigma1s);
    this.volatility = new VolatilityAnalyzer(context.sigma1s, context.avgRange5m);
    this.pressure = new PressureAnalyzer(context.prevHigh, context.prevLow, tol.crossTol);
    this.flow = new OrderFlowAnalyzer(openTime, open, context.medianMinuteVol);
    this.liquidity = new LiquidityAnalyzer(tol.touchTol);
    this.structure = new StructureAnalyzer(openTime, open, tol);
    this.vwap = new VwapAnalyzer(open, tol);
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
    for (const min of [15, 30, 45]) {
      if (!this.checkpoints[min] && bar.t - this.openTime >= min * 60_000 - 1000
        && bar.t - this.openTime < min * 60_000 + 60_000) {
        const s = this.snapshot();
        this.checkpoints[min] = { net: s.strength.net, side: s.strength.side, probability: s.probability };
      }
    }
    return true;
  }

  /** Accepts a parsed depth20 book (parseDepth) received during this candle. */
  addBook(book, time) {
    if (!book || time < this.openTime || time > this.closeTime) return false;
    this.liquidity.update(book, time);
    return true;
  }

  // Price regains half of a meaningful drop below the open.
  #recovery(bar) {
    const low = this.extremes.low.value;
    const drop = this.open - low;
    if (drop < (this.context.atr1h || Infinity) * 0.25) return;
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
    const s = {
      openTime: this.openTime, closeTime: this.closeTime,
      open: this.open, current, high, low,
      elapsedSec: this.elapsedSec,
      coverage: Math.min(100, (this.bars / Math.max(1, Math.floor((this.lastBarT - this.openTime) / 1000) + 1)) * 100),
      expectedMove: this.context.sigma5m ? this.open * this.context.sigma5m * Math.sqrt(12) : this.context.atr1h,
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
    s.pressure = this.pressure.snapshot({
      flow60, flow300: this.volume.window(300),
      book: this.book, high, low, price: current, momentum,
    });
    s.flow = this.flow.snapshot();
    s.liquidity = this.liquidity.snapshot(flow60);
    s.structure = this.structure.snapshot(current);
    s.vwap = this.vwap.snapshot(current);
    s.strength = candleStrength(s);
    const samples = this.getSamples();
    const z = liveZ(current, this.open, this.context.sigma5m, this.elapsedSec);
    s.probability = samples && z != null ? estimate(samples, this.elapsedSec, z) : { ok: false, n: 0 };
    return s;
  }

  /** Final record, using the exchange's official OHLC when provided. */
  finalize(official) {
    const o = official ?? { o: this.open, h: this.extremes.high.value, l: this.extremes.low.value, c: this.current };
    const s = this.snapshot(o.c);
    const move = o.c - o.o;
    const band = (s.expectedMove || 0) * CONFIG.neutralBandSigma;
    const result = move > band ? 'Green' : move < -band ? 'Red' : 'Neutral';
    this.timeline.add('CLOSE', this.closeTime, o.c, Math.sign(move), result);
    return {
      openTime: this.openTime,
      ohlc: { o: o.o, h: o.h, l: o.l, c: o.c },
      official: Boolean(official),
      result, changePct: (move / o.o) * 100,
      coverage: (this.bars / 3600) * 100,
      strength: { bull: s.strength.bull, bear: s.strength.bear, net: s.strength.net, side: s.strength.side },
      checkpoints: this.checkpoints,
      wick: { upper: s.wick.upper, lower: s.wick.lower, body: s.wick.body, dominance: s.wick.dominance },
      volume: { total: s.volume.total, buy: s.volume.buy, sell: s.volume.sell, delta: s.volume.delta, poc: s.volume.poc },
      behavior: {
        secAbove: s.price.secAbove, secBelow: s.price.secBelow, crosses: s.price.crossCount,
        highTouches: s.extremes.high.touches, lowTouches: s.extremes.low.touches,
        highRejections: s.extremes.high.rejections, lowRejections: s.extremes.low.rejections,
      },
      events: this.timeline.items.slice(-120),
    };
  }
}
