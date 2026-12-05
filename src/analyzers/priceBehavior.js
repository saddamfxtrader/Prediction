import { safeDiv } from '../core/utils.js';

/**
 * Time above/below open, open crossovers, directional travel.
 * Time is counted on each second's closing price.
 */
export class PriceBehaviorAnalyzer {
  /** mid: the timeframe's mid window in seconds (60 on H1) for speed and acceleration. */
  constructor(open, tol, mid = 60) {
    this.open = open;
    this.mid = mid;
    this.tol = tol; // hysteresis band for counting a crossover
    this.secAbove = 0; this.secBelow = 0; this.secAt = 0;
    this.crossCount = 0; this.side = 0;
    this.upTravel = 0; this.downTravel = 0; this.upSeconds = 0; this.downSeconds = 0;
    this.upSwings = []; this.downSwings = [];
    this.swing = { dir: 0, start: open, extreme: open };
    this.prev = open;
  }

  update(bar, emit) {
    const diff = bar.c - this.open;
    if (Math.abs(diff) < 0.005) this.secAt++;
    else if (diff > 0) this.secAbove++;
    else this.secBelow++;

    const side = diff > this.tol ? 1 : diff < -this.tol ? -1 : this.side;
    if (side !== this.side) {
      if (this.side !== 0) {
        this.crossCount++;
        emit(side > 0 ? 'CROSS_ABOVE' : 'CROSS_BELOW', bar, side, `cross #${this.crossCount}`);
      }
      this.side = side;
    }

    const move = bar.c - this.prev;
    if (move > 0) { this.upTravel += move; this.upSeconds++; }
    else if (move < 0) { this.downTravel -= move; this.downSeconds++; }
    this.prev = bar.c;
    this.#swing(bar.c);
  }

  // Zig-zag swings: a leg ends after a counter-move larger than 4 × tolerance.
  #swing(p) {
    const s = this.swing;
    const rev = this.tol * 4;
    if (s.dir === 0) {
      if (Math.abs(p - s.start) >= rev) { s.dir = Math.sign(p - s.start); s.extreme = p; }
      return;
    }
    if ((p - s.extreme) * s.dir > 0) s.extreme = p;
    else if ((s.extreme - p) * s.dir >= rev) {
      (s.dir > 0 ? this.upSwings : this.downSwings).push(Math.abs(s.extreme - s.start));
      this.swing = { dir: -s.dir, start: s.extreme, extreme: p };
    }
  }

  snapshot(price, closes) {
    const total = this.secAbove + this.secBelow + this.secAt;
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    // $ per minute of directional travel inside a trailing window
    const speed = (from, to) => {
      if (closes.length < from + 1) return null;
      let up = 0, down = 0;
      for (let i = closes.length - from; i < closes.length - to; i++) {
        const d = closes[i] - closes[i - 1];
        if (d > 0) up += d; else down -= d;
      }
      const mins = (from - to) / 60;
      return { up: up / mins, down: down / mins };
    };
    const now = speed(this.mid, 0);
    const before = speed(2 * this.mid, this.mid);
    return {
      diff: price - this.open,
      diffPct: ((price - this.open) / this.open) * 100,
      secAbove: this.secAbove, secBelow: this.secBelow, secAt: this.secAt,
      pctAbove: safeDiv(this.secAbove * 100, total),
      pctBelow: safeDiv(this.secBelow * 100, total),
      crossCount: this.crossCount,
      upTravel: this.upTravel, downTravel: this.downTravel,
      upSpeed: now?.up ?? null, downSpeed: now?.down ?? null,
      upAccel: now && before ? now.up - before.up : null,
      downAccel: now && before ? now.down - before.down : null,
      avgUpSwing: avg(this.upSwings), avgDownSwing: avg(this.downSwings),
    };
  }
}
