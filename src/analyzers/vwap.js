import { safeDiv } from '../core/utils.js';

/** Band and stretch counts start after this many bars, so the first seconds' tiny σ cannot inflate them. */
export const VWAP_WARMUP = 60;
const VALUE_SHARE = 0.7;

/**
 * Candle VWAP (typical price (h+l+c)/3 weighted by 1s volume), its volume-weighted σ,
 * and the 70% value area of this candle's own volume profile.
 * The profile uses the same buckets as the "Top Price Level" card (close price, priceBin),
 * so the POC here is the same POC. Sums are kept relative to the open for precision.
 * Per bar: O(1) for VWAP, O(levels) for the value area (levels = range ÷ priceBin, small;
 * kept sorted as they appear, never re-sorted).
 */
export class VwapAnalyzer {
  /** long: the timeframe's long window in seconds (180 on M15) for the VWAP slope. */
  constructor(open, { crossTol, touchTol, rejectDist, priceBin }, long = 300) {
    this.long = long;
    this.open = open;
    Object.assign(this, { crossTol, touchTol, rejectDist, bin: priceBin });
    this.v = 0; this.pv = 0; this.pv2 = 0;
    this.bars = 0; this.history = []; // VWAP after each bar (null before the first volume)
    this.secAbove = 0; this.secBelow = 0; this.aboveBand = 0; this.belowBand = 0;
    this.maxAbove = 0; this.maxBelow = 0;
    this.side = 0; this.crosses = 0; this.touch = 0; this.away = false; this.holds = 0; this.rejects = 0;
    this.volAbove = 0; this.volBelow = 0; this.buyAbove = 0; this.sellBelow = 0;
    this.profile = new Map();
    this.sorted = []; // the profile's price levels, kept in order (no sort every second)
    this.va = null; this.pocUp = 0; this.pocDown = 0;
    this.aboveValue = 0; this.belowValue = 0;
  }

  #vwap() { return this.v > 0 ? this.open + this.pv / this.v : null; }
  #sd() { return this.v > 0 ? Math.sqrt(Math.max(0, this.pv2 / this.v - (this.pv / this.v) ** 2)) : null; }

  update(bar) {
    this.bars++;
    const before = this.#vwap();
    if (bar.v > 0) {
      // where volume traded relative to the VWAP that existed before this second
      if (before != null && bar.c > before) { this.volAbove += bar.v; this.buyAbove += bar.bv; }
      else if (before != null && bar.c < before) { this.volBelow += bar.v; this.sellBelow += bar.v - bar.bv; }
      const tp = (bar.h + bar.l + bar.c) / 3 - this.open;
      this.v += bar.v; this.pv += tp * bar.v; this.pv2 += tp * tp * bar.v;
      const level = Math.floor(bar.c / this.bin) * this.bin;
      if (!this.profile.has(level)) this.#insert(level);
      this.profile.set(level, (this.profile.get(level) ?? 0) + bar.v);
      this.#valueArea();
    }
    const w = this.#vwap();
    this.history.push(w);
    if (w == null) return;

    const d = bar.c - w;
    if (Math.abs(d) >= 0.005) d > 0 ? this.secAbove++ : this.secBelow++;
    const sd = this.#sd();
    if (this.bars > VWAP_WARMUP && sd > 0) {
      const z = d / sd;
      if (z > 1) this.aboveBand++; else if (z < -1) this.belowBand++;
      this.maxAbove = Math.max(this.maxAbove, z);
      this.maxBelow = Math.max(this.maxBelow, -z);
    }

    // crosses with a tolerance band; a touch remembers the side price came from
    const side = d > this.crossTol ? 1 : d < -this.crossTol ? -1 : this.side;
    if (side !== this.side) {
      if (this.side) this.crosses++;
      this.side = side;
      this.touch = 0;
      this.away = false; // a cross is not a touch: price must leave the zone first
    }
    if (Math.abs(d) <= this.touchTol) {
      if (!this.touch && this.away && this.side) { this.touch = this.side; this.away = false; }
    } else {
      if (!this.touch) this.away = true;
      else if (d * this.touch >= this.rejectDist) {
        if (this.touch > 0) this.holds++; else this.rejects++;
        this.touch = 0;
        this.away = true;
      }
    }

    if (this.va) {
      if (bar.c >= this.va.high) this.aboveValue++;
      else if (bar.c < this.va.low) this.belowValue++;
    }
  }

  #insert(level) {
    const a = this.sorted;
    let lo = 0, hi = a.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < level) lo = m + 1; else hi = m; }
    a.splice(lo, 0, level);
  }

  /** The candle's VWAP, its ±1σ band, POC and value area, for the Levels list (no snapshot needed). */
  levels() {
    const w = this.#vwap(), sd = this.#sd();
    return {
      vwap: w, upper: w != null && sd > 0 ? w + sd : null, lower: w != null && sd > 0 ? w - sd : null,
      poc: this.va?.poc ?? null, vah: this.va?.high ?? null, val: this.va?.low ?? null,
    };
  }

  #valueArea() {
    // POC: the first level with the largest volume, in insertion order (same rule as VolumeAnalyzer)
    let poc = null, best = -1, total = 0;
    for (const [price, v] of this.profile) {
      total += v;
      if (v > best) { best = v; poc = price; }
    }
    const levels = this.sorted;
    let lo = levels.indexOf(poc), hi = lo, acc = best;
    while (acc < VALUE_SHARE * total && (lo > 0 || hi < levels.length - 1)) {
      const down = lo > 0 ? this.profile.get(levels[lo - 1]) : -1;
      const up = hi < levels.length - 1 ? this.profile.get(levels[hi + 1]) : -1;
      if (up >= down) { hi++; acc += up; } else { lo--; acc += down; }
    }
    const prev = this.va?.poc;
    if (prev != null && poc !== prev) poc > prev ? this.pocUp++ : this.pocDown++;
    this.va = { poc, low: levels[lo], high: levels[hi] + this.bin };
  }

  snapshot(price) {
    const w = this.#vwap(), sd = this.#sd();
    const live = w != null;
    const seen = (x) => (live ? x : null);
    const warm = (x) => (live && this.bars > VWAP_WARMUP ? x : null);
    const n = this.history.length;
    const L = this.long;
    const past = n > L ? this.history[n - L - 1] : null;
    let valuePosition = null;
    if (this.va) valuePosition = price >= this.va.high ? 'Above value' : price < this.va.low ? 'Below value' : 'Inside value';
    return {
      vwap: w, band: sd,
      position: live && sd > 0 ? (price - w) / sd : null,
      slope: live && past != null ? (w - past) / (L / 60) : null, // $/min over the long window (3 minutes on M15)
      secAbove: seen(this.secAbove), secBelow: seen(this.secBelow),
      aboveBand: warm(this.aboveBand), belowBand: warm(this.belowBand),
      maxAbove: warm(this.maxAbove), maxBelow: warm(this.maxBelow),
      crosses: seen(this.crosses), holds: seen(this.holds), rejects: seen(this.rejects),
      volAbove: seen(this.volAbove), volBelow: seen(this.volBelow),
      buyingAbove: safeDiv(this.buyAbove * 100, this.volAbove),
      sellingBelow: safeDiv(this.sellBelow * 100, this.volBelow),
      vah: this.va?.high ?? null, val: this.va?.low ?? null, poc: this.va?.poc ?? null,
      aboveValue: seen(this.aboveValue), belowValue: seen(this.belowValue),
      pocUp: seen(this.pocUp), pocDown: seen(this.pocDown),
      valuePosition,
    };
  }
}
