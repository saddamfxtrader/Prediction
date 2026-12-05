import { clamp, safeDiv } from '../core/utils.js';

export function candleShape(o, h, l, c) {
  const upper = h - Math.max(o, c);
  const lower = Math.min(o, c) - l;
  return { upper, lower, body: Math.abs(c - o), range: h - l };
}

/** Live wick/body geometry and how fast it is changing (wicks can also shrink). */
export class WickAnalyzer {
  constructor(open, atr) {
    this.open = open; this.atr = atr;
    this.high = open; this.low = open;
    this.series = [];
    this.lastAlert = { 1: -Infinity, [-1]: -Infinity };
  }

  update(bar, emit) {
    this.high = Math.max(this.high, bar.h);
    this.low = Math.min(this.low, bar.l);
    const s = candleShape(this.open, this.high, this.low, bar.c);
    this.series.push(s);
    const past = this.series[this.series.length - 61];
    if (!past || !this.atr) return;
    for (const [side, key, type] of [[1, 'upper', 'UPPER_WICK'], [-1, 'lower', 'LOWER_WICK']]) {
      const grew = s[key] - past[key];
      if (grew >= this.atr * 0.15 && bar.t - this.lastAlert[side] > 120_000) {
        this.lastAlert[side] = bar.t;
        emit(type, bar, -side, `+$${grew.toFixed(0)} in 60s`);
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
    const growth = (key) => rate(key, 0, 60);
    const accel = (key) => (at(120) ? rate(key, 0, 60) - rate(key, 60, 120) : null);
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
    };
  }
}
