import { rms, safeDiv, mean } from '../core/utils.js';

/**
 * Expanding starts when the mid-window volatility is this many times the baseline and ends
 * only below EXPAND_OFF (hysteresis), so the VOL↑ caution does not blink around 1.5×.
 */
export const EXPAND_ON = 1.5;
export const EXPAND_OFF = 1.3;

/**
 * Sliding maximum (sign 1) or minimum (sign -1) of the last `size` values, O(1) per value:
 * a monotonic deque of [index, value].
 */
class SlidingExtreme {
  constructor(size, sign) { this.size = size; this.sign = sign; this.q = []; this.head = 0; }
  push(i, v) {
    const q = this.q;
    while (q.length > this.head && (q[q.length - 1][1] - v) * this.sign <= 0) q.pop();
    q.push([i, v]);
    while (q[this.head][0] <= i - this.size) this.head++;
    if (this.head > 1024) { this.q = q.slice(this.head); this.head = 0; }
  }
  get value() { return this.q.length > this.head ? this.q[this.head][1] : null; }
}

/** Realised volatility and range behaviour, relative to the pre-candle baseline. */
/**
 * short / medium = the timeframe's mid / long windows (30 s / 3 min on M15); range5m is the
 * range of the long window, compared with avgRange5m (the average range of bars that long).
 */
export class VolatilityAnalyzer {
  constructor(sigma1s, avgRange5m, windows = { short: 30, mid: 60, long: 300 }) {
    this.sigma = sigma1s;
    this.avgRange5m = avgRange5m;
    this.w = windows;
    this.highs = []; this.lows = []; this.runHigh = [];  this.runLow = [];
    const L = windows.long;
    this.hi = new SlidingExtreme(L, 1); this.lo = new SlidingExtreme(L, -1);         // last long window
    this.hiPrev = new SlidingExtreme(L, 1); this.loPrev = new SlidingExtreme(L, -1); // the one before it
    this.prevClose = null; this.r2 = []; this.r2sum = 0; // squared 1s returns of the mid window
    this.expanding = false;
  }

  update(bar) {
    const n = this.runHigh.length;
    this.highs.push(bar.h);
    this.lows.push(bar.l);
    this.runHigh.push(n ? Math.max(this.runHigh[n - 1], bar.h) : bar.h);
    this.runLow.push(n ? Math.min(this.runLow[n - 1], bar.l) : bar.l);
    this.hi.push(n, bar.h); this.lo.push(n, bar.l);
    const L = this.w.long;
    if (n >= L) { this.hiPrev.push(n - L, this.highs[n - L]); this.loPrev.push(n - L, this.lows[n - L]); }
    // the expanding flag, every second (hysteresis needs every step, not only the snapshots)
    if (this.prevClose != null) {
      const r = Math.log(bar.c / this.prevClose);
      this.r2.push(r * r); this.r2sum += r * r;
      if (this.r2.length > this.w.mid) this.r2sum -= this.r2.shift();
      if (this.r2.length === this.w.mid && this.sigma) {
        const ratio = Math.sqrt(Math.max(0, this.r2sum) / this.w.mid) / this.sigma;
        this.expanding = ratio >= EXPAND_ON || (this.expanding && ratio >= EXPAND_OFF);
      }
    }
    this.prevClose = bar.c;
  }

  snapshot(closes) {
    const returns = (n) => {
      if (closes.length < n + 1) return null;
      const out = [];
      for (let i = closes.length - n; i < closes.length; i++) out.push(Math.log(closes[i] / closes[i - 1]));
      return out;
    };
    const ratio = (n) => {
      const r = returns(n);
      return r && this.sigma ? rms(r) / this.sigma : null;
    };
    const { mid, long } = this.w;
    const short = ratio(mid), medium = ratio(long);
    // range of the last long window and of the one before it (sliding max/min, no re-scan)
    const bars = this.highs.length;
    const r5 = bars >= long ? this.hi.value - this.lo.value : null;
    const r5prev = bars >= 2 * long ? this.hiPrev.value - this.loPrev.value : null;
    const change = r5 != null && r5prev ? (r5 / r5prev - 1) * 100 : null;

    const n = this.runHigh.length;
    const total = n ? this.runHigh[n - 1] - this.runLow[n - 1] : 0;
    const expansionRate = n > long ? (total - (this.runHigh[n - long - 1] - this.runLow[n - long - 1])) / (long / 60) : null;

    // Efficiency ratio: net move / path length (1 = straight line, 0 = pure chop)
    let consistency = null;
    const every = Math.max(1, Math.round(long / 60));
    if (closes.length >= long + 1) {
      const seg = closes.slice(-(long + 1)).filter((_, i) => i % every === 0);
      let path = 0;
      for (let i = 1; i < seg.length; i++) path += Math.abs(seg[i] - seg[i - 1]);
      consistency = path ? (Math.abs(seg[seg.length - 1] - seg[0]) / path) * 100 : 0;
    }
    const moves = [];
    for (let i = Math.max(1, closes.length - mid); i < closes.length; i++) moves.push(Math.abs(closes[i] - closes[i - 1]));

    let regime = null;
    if (short != null) regime = this.expanding ? 'Expanding' : short < 0.6 ? 'Contracting' : 'Normal';

    return {
      short, medium, regime,
      avgMovePerSec: mean(moves),
      range5m: r5,
      range5mVsAvg: r5 != null ? safeDiv(r5, this.avgRange5m) : null,
      expansionPct: change != null ? Math.max(0, change) : null,
      compressionPct: change != null ? Math.max(0, -change) : null,
      expansionRate, consistency,
    };
  }
}
