import { clamp, safeDiv } from '../core/utils.js';

export function candleShape(o, h, l, c) {
  const upper = h - Math.max(o, c);
  const lower = Math.min(o, c) - l;
  return { upper, lower, body: Math.abs(c - o), range: h - l };
}

/** The late part of a candle, as a share of its length, where a rejection says most about the close. */
export const LATE_SHARE = 0.8;
/** A late excursion counts only when at least this many typical seconds of volume traded beyond the range. */
export const LATE_VOLUME = 5;

/**
 * Live wick/body geometry and how fast it is changing (wicks can also shrink).
 * Late rejection: from LATE_SHARE of the candle on (the last 3 minutes of M15), price goes
 * beyond the range the candle had when that part began (by more than `tol`), with volume
 * (LATE_VOLUME typical seconds traded out there), and closes back inside it: the late
 * attempt was rejected. Lower = bullish, upper = bearish. A wick made in the first minute
 * says less about the close than one made near it. N/A before the late part.
 */
export class WickAnalyzer {
  /**
   * mid: the timeframe's mid window in seconds (30 on M15) for growth and acceleration.
   * late: { openTime, sec (candle length), typical (1s volume), tol } for late rejections.
   */
  constructor(open, atr, mid = 60, late = null) {
    this.open = open; this.atr = atr; this.mid = mid;
    this.high = open; this.low = open;
    this.series = [];
    this.late = late && late.sec ? { ...late, from: late.openTime + LATE_SHARE * late.sec * 1000 } : null;
    this.lateRef = null;   // { high, low } of the range when the late part began
    this.lateOut = { 1: null, '-1': null }; // an excursion beyond the range: { vol }
    this.lateUpper = 0; this.lateLower = 0;
  }

  update(bar) {
    this.#late(bar);
    this.high = Math.max(this.high, bar.h);
    this.low = Math.min(this.low, bar.l);
    this.series.push(candleShape(this.open, this.high, this.low, bar.c));
  }

  #late(bar) {
    const L = this.late;
    if (!L || bar.t < L.from) return;
    this.lateRef ??= { high: this.high, low: this.low };
    const tol = L.tol ?? 0;
    const need = (L.typical ?? 0) * LATE_VOLUME;
    for (const dir of [1, -1]) {
      const edge = dir > 0 ? this.lateRef.high : this.lateRef.low;
      const reach = dir > 0 ? bar.h - edge : edge - bar.l;
      const out = this.lateOut[dir];
      if (reach > tol) {
        if (out) out.vol += bar.v || 0;
        else this.lateOut[dir] = { vol: bar.v || 0 };
      }
      const back = dir > 0 ? bar.c < edge : bar.c > edge;
      if (this.lateOut[dir] && back) {
        if (this.lateOut[dir].vol >= need) dir > 0 ? this.lateUpper++ : this.lateLower++;
        this.lateOut[dir] = null;
      }
    }
  }

  snapshot(price) {
    // the live price can be newer than the last closed 1s bar
    const s = candleShape(this.open, Math.max(this.high, price), Math.min(this.low, price), price);
    const n = this.series.length;
    const at = (back) => this.series[n - 1 - back];
    // growth in $/min over the last 60s; acceleration vs the 60s before that
    const rate = (key, a, b) => (at(b) ? (at(a)[key] - at(b)[key]) / ((b - a) / 60) : null);
    const m = this.mid;
    const growth = (key) => rate(key, 0, m);
    const accel = (key) => (at(2 * m) ? rate(key, 0, m) - rate(key, m, 2 * m) : null);
    const pct = (x) => safeDiv(x * 100, s.range);
    const strength = (x) => (this.atr ? clamp(x / (0.5 * this.atr), 0, 1) * 100 : null);
    const gap = s.upper - s.lower;
    let dominance = !s.range || Math.abs(gap) < 0.1 * s.range ? 'Balanced' : gap > 0 ? 'Upper' : 'Lower';

    const ug = growth('upper'), lg = growth('lower');
    const minor = (this.atr || 100) * 0.02;
    let forming = 'No clear wick forming';
    if (ug > minor && ug >= (lg ?? 0)) forming = 'Upper wick forming';
    else if (lg > minor) forming = 'Lower wick forming';
    if (!n) { dominance = null; forming = null; } // no bar yet: N/A, not "Balanced"

    return {
      ...s,
      upperPct: pct(s.upper), lowerPct: pct(s.lower), bodyPct: pct(s.body),
      upperGrowth: ug, lowerGrowth: lg,
      upperAccel: accel('upper'), lowerAccel: accel('lower'),
      bodyGrowth: growth('body'),
      upperStrength: strength(s.upper), lowerStrength: strength(s.lower),
      wickToBody: s.body > 0.5 ? (s.upper + s.lower) / s.body : null,
      dominance, forming,
      // late rejections (null before the late part of the candle)
      lateUpper: this.lateRef ? this.lateUpper : null,
      lateLower: this.lateRef ? this.lateLower : null,
    };
  }
}
