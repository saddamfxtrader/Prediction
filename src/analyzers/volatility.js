import { rms, safeDiv, mean } from '../core/utils.js';

/** Realised volatility and range behaviour, relative to the pre-candle baseline. */
/**
 * short / medium = the timeframe's mid / long windows (60s / 5m on H1); range5m is the
 * range of the long window, compared with avgRange5m (the average range of bars that long).
 */
export class VolatilityAnalyzer {
  constructor(sigma1s, avgRange5m, windows = { short: 30, mid: 60, long: 300 }) {
    this.sigma = sigma1s;
    this.avgRange5m = avgRange5m;
    this.w = windows;
    this.highs = []; this.lows = []; this.runHigh = [];  this.runLow = [];
  }

  update(bar) {
    this.highs.push(bar.h);
    this.lows.push(bar.l);
    const n = this.runHigh.length;
    this.runHigh.push(n ? Math.max(this.runHigh[n - 1], bar.h) : bar.h);
    this.runLow.push(n ? Math.min(this.runLow[n - 1], bar.l) : bar.l);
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
    const range = (n, back = 0) => {
      const end = this.highs.length - back;
      if (end - n < 0) return null;
      return Math.max(...this.highs.slice(end - n, end)) - Math.min(...this.lows.slice(end - n, end));
    };
    const r5 = range(long), r5prev = range(long, long);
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
    if (short != null) regime = short > 1.5 ? 'Expanding' : short < 0.6 ? 'Contracting' : 'Normal';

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
