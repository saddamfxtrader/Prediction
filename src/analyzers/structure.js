import { safeDiv } from '../core/utils.js';

/**
 * Market structure of this candle on two scales, all O(1) per bar:
 *  swings  : zig-zag on 1s closes; a leg ends after a counter-move of `rejectDist`
 *            (20% ATR, min $5), which confirms a swing high or low (pivot).
 *            HH/LH and HL/LL compare a pivot with the previous pivot of the same kind,
 *            with `touchTol` as the "equal" zone. BOS = a close beyond the last swing
 *            high/low (by `crossTol`); CHoCH = a BOS against the previous BOS.
 *  minutes : completed 1-minute blocks of this candle (open of the first bar, close of
 *            the last), compared with the previous completed minute.
 */
export class StructureAnalyzer {
  constructor(openTime, open, { rejectDist, touchTol, crossTol }) {
    this.openTime = openTime;
    this.rev = rejectDist; this.eq = touchTol; this.tol = crossTol;
    this.bars = 0; this.lastT = openTime;
    this.leg = { dir: 0, start: open, startT: openTime, extreme: open, extremeT: openTime };
    this.lastHigh = null; this.lastLow = null; this.highBroken = true; this.lowBroken = true;
    this.highKind = null; this.lowKind = null; this.pivots = 0;
    this.hh = 0; this.lh = 0; this.hl = 0; this.ll = 0;
    this.bosUp = 0; this.bosDown = 0; this.chochUp = 0; this.chochDown = 0; this.lastBos = 0;
    this.upLegs = { n: 0, sec: 0 }; this.downLegs = { n: 0, sec: 0 };
    this.lastUpSize = null; this.lastDownSize = null;
    this.pull = { n: 0, sum: 0 }; this.bounce = { n: 0, sum: 0 };
    this.minute = null; this.prevMinute = null; this.minutesDone = 0;
    this.rising = 0; this.falling = 0; this.green = 0; this.red = 0;
    this.streak = { side: 0, len: 0 }; this.maxGreen = 0; this.maxRed = 0;
  }

  update(bar) {
    this.bars++;
    this.lastT = bar.t;
    const p = bar.c;
    // break of structure: a close beyond the last confirmed swing
    if (!this.highBroken && p > this.lastHigh + this.tol) {
      this.highBroken = true;
      this.bosUp++;
      if (this.lastBos < 0) this.chochUp++;
      this.lastBos = 1;
    }
    if (!this.lowBroken && p < this.lastLow - this.tol) {
      this.lowBroken = true;
      this.bosDown++;
      if (this.lastBos > 0) this.chochDown++;
      this.lastBos = -1;
    }
    const L = this.leg;
    if (L.dir === 0) {
      if (Math.abs(p - L.start) >= this.rev) Object.assign(L, { dir: Math.sign(p - L.start), extreme: p, extremeT: bar.t });
    } else if ((p - L.extreme) * L.dir > 0) {
      L.extreme = p; L.extremeT = bar.t;
    } else if ((L.extreme - p) * L.dir >= this.rev) {
      this.#pivot(L);
      this.leg = { dir: -L.dir, start: L.extreme, startT: L.extremeT, extreme: p, extremeT: bar.t };
    }
    this.#minute(bar);
  }

  #pivot(L) {
    this.pivots++;
    const size = Math.abs(L.extreme - L.start);
    const sec = (L.extremeT - L.startT) / 1000;
    if (L.dir > 0) {
      this.upLegs.n++; this.upLegs.sec += sec;
      if (this.lastDownSize) { this.bounce.n++; this.bounce.sum += (size / this.lastDownSize) * 100; }
      this.lastUpSize = size;
      const prev = this.lastHigh;
      if (prev != null) {
        if (L.extreme > prev + this.eq) { this.hh++; this.highKind = 'HH'; }
        else if (L.extreme < prev - this.eq) { this.lh++; this.highKind = 'LH'; }
        else this.highKind = 'EH';
      }
      this.lastHigh = L.extreme; this.highBroken = false;
    } else {
      this.downLegs.n++; this.downLegs.sec += sec;
      if (this.lastUpSize) { this.pull.n++; this.pull.sum += (size / this.lastUpSize) * 100; }
      this.lastDownSize = size;
      const prev = this.lastLow;
      if (prev != null) {
        if (L.extreme > prev + this.eq) { this.hl++; this.lowKind = 'HL'; }
        else if (L.extreme < prev - this.eq) { this.ll++; this.lowKind = 'LL'; }
        else this.lowKind = 'EL';
      }
      this.lastLow = L.extreme; this.lowBroken = false;
    }
  }

  #minute(bar) {
    const i = Math.floor((bar.t - this.openTime) / 60_000);
    if (this.minute && this.minute.i !== i) { this.#closeMinute(this.minute); this.minute = null; }
    if (!this.minute) this.minute = { i, o: bar.o, h: bar.h, l: bar.l, c: bar.c };
    const m = this.minute;
    m.h = Math.max(m.h, bar.h); m.l = Math.min(m.l, bar.l); m.c = bar.c;
  }

  #closeMinute(m) {
    this.minutesDone++;
    const p = this.prevMinute;
    if (p) {
      if (m.h > p.h && m.l > p.l) this.rising++;
      else if (m.h < p.h && m.l < p.l) this.falling++;
    }
    this.prevMinute = m;
    const side = m.c > m.o ? 1 : m.c < m.o ? -1 : 0;
    if (side > 0) this.green++; else if (side < 0) this.red++;
    this.streak = !side ? { side: 0, len: 0 }
      : this.streak.side === side ? { side, len: this.streak.len + 1 } : { side, len: 1 };
    if (side > 0) this.maxGreen = Math.max(this.maxGreen, this.streak.len);
    if (side < 0) this.maxRed = Math.max(this.maxRed, this.streak.len);
  }

  snapshot(price) {
    const has = this.bars > 0;
    const seen = (x) => (has ? x : null);
    const minutes = (x) => (this.minutesDone ? x : null);
    let trend = null;
    if (has) {
      if (!this.highKind || !this.lowKind) trend = 'Forming';
      else if (this.highKind === 'HH' && this.lowKind === 'HL') trend = 'Uptrend';
      else if (this.highKind === 'LH' && this.lowKind === 'LL') trend = 'Downtrend';
      else trend = 'Range';
    }
    return {
      higherHighs: seen(this.hh), lowerHighs: seen(this.lh), higherLows: seen(this.hl), lowerLows: seen(this.ll),
      bosUp: seen(this.bosUp), bosDown: seen(this.bosDown), chochUp: seen(this.chochUp), chochDown: seen(this.chochDown),
      trend,
      fromSwingLow: this.lastLow == null ? null : price - this.lastLow,
      toSwingHigh: this.lastHigh == null ? null : this.lastHigh - price,
      avgUpLeg: safeDiv(this.upLegs.sec, this.upLegs.n), avgDownLeg: safeDiv(this.downLegs.sec, this.downLegs.n),
      pullbackDepth: safeDiv(this.pull.sum, this.pull.n), bounceDepth: safeDiv(this.bounce.sum, this.bounce.n),
      // before the first pivot the leg would only repeat "Current vs Open"
      activeLeg: this.pivots ? price - this.leg.start : null,
      activeLegSec: this.pivots ? Math.max(0, (this.lastT - this.leg.startT) / 1000) : null,
      risingMinutes: minutes(this.rising), fallingMinutes: minutes(this.falling),
      greenMinutes: minutes(this.green), redMinutes: minutes(this.red),
      maxGreenRun: minutes(this.maxGreen), maxRedRun: minutes(this.maxRed),
    };
  }
}
