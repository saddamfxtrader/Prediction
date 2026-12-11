import { HighLowTracker } from '../analyzers/highLow.js';
import { VwapAnalyzer } from '../analyzers/vwap.js';
import { tolerances } from './context.js';

/**
 * The running candle of a level source (H8, H4, H1): only what its levels need, the same
 * way a CandleSession keeps them: open, running high / low (HighLowTracker) and VWAP / POC /
 * value area (VwapAnalyzer, price bins from the candle's ATR). No sections, meter or Close
 * Estimate. context: { atr, prevHigh, prevLow, levels } from levelContext().
 */
export class LevelSession {
  constructor(openTime, open, context, tf) {
    this.openTime = openTime;
    this.open = open;
    this.context = context;
    this.tf = tf;
    const tol = tolerances(open, context.atr, tf);
    this.tol = tol;
    this.extremes = new HighLowTracker(open, tol);
    this.vwap = new VwapAnalyzer(open, tol);
    this.last = null;
    this.lastBarT = openTime - 1000;
    this.closeTime = openTime + tf.ms - 1000;
  }

  get current() { return this.last ?? this.open; }

  /** One finished 1-second bar. */
  addBar(bar) {
    if (bar.t <= this.lastBarT || bar.t < this.openTime || bar.t > this.closeTime) return false;
    this.lastBarT = bar.t;
    this.extremes.update(bar);
    this.vwap.update(bar);
    this.last = bar.c;
    return true;
  }

  addBook() {}
  addLevels() {}
}
