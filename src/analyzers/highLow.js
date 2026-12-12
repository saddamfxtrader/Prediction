/**
 * High/Low interaction with tolerance + debounce.
 *  touch   : a separate visit to the extreme zone (price must first leave it)
 *  newCount: a separate episode of making a new extreme
 *  reject  : price moved `rejectDist` away from the extreme after a visit. A rejection
 *            counts only while its extreme holds: once price goes beyond that extreme by more
 *            than `crossTol`, the rejection failed and is taken off, so a
 *            falling candle's bounces no longer pile up as "Low Rejections".
 */
class ExtremeTracker {
  constructor(dir, start, { touchTol, leaveDist, rejectDist, crossTol = 0 }) {
    this.dir = dir; // +1 high, -1 low
    this.value = start;
    Object.assign(this, { touchTol, leaveDist, rejectDist, crossTol });
    this.touches = 0; this.newCount = 0; this.pullbacks = 0; this.rejections = 0;
    this.standing = 0;   // rejections of the extreme that still holds
    this.rejectedAt = null;
    this.inZone = true; this.armed = false; this.lastVisit = -Infinity;
  }

  step(price, t) {
    const d = this.dir;
    // the rejected extreme broke: those rejections failed
    if (this.standing && (price - this.rejectedAt) * d > this.crossTol) {
      this.rejections -= this.standing;
      this.standing = 0;
      this.rejectedAt = null;
    }
    const beyond = (price - this.value) * d;
    if (beyond > 0) {
      const isNewEpisode = !this.inZone || this.newCount === 0;
      this.value = price;
      this.armed = true;
      if (isNewEpisode && beyond >= 0) {
        this.newCount++;
        this.touches++;
      }
      this.inZone = true;
      this.lastVisit = t;
      return;
    }
    const away = -beyond; // distance back inside the range
    if (away <= this.touchTol) {
      if (!this.inZone && t - this.lastVisit >= 5000) {
        this.inZone = true;
        this.armed = true;
        this.touches++; // a retest: a later visit that does not exceed the old extreme
      }
      if (this.inZone) this.lastVisit = t;
    } else if (away >= this.leaveDist && this.inZone) {
      this.inZone = false;
      this.pullbacks++;
    }
    if (this.armed && away >= this.rejectDist) {
      this.armed = false;
      this.rejections++;
      this.standing++;
      this.rejectedAt = this.value;
    }
  }

  snapshot() {
    const { value, touches, newCount, pullbacks, rejections } = this;
    return { value, touches, newCount, pullbacks, rejections };
  }
}

export class HighLowTracker {
  constructor(open, tolerances) {
    this.high = new ExtremeTracker(1, open, tolerances);
    this.low = new ExtremeTracker(-1, open, tolerances);
  }

  update(bar) {
    // Order of high/low inside one second: known for live bars and checked seconds
    // (hFirst); otherwise inferred from the bar's direction.
    const highFirst = bar.hFirst ?? bar.c < bar.o;
    const path = highFirst ? [bar.o, bar.h, bar.l, bar.c] : [bar.o, bar.l, bar.h, bar.c];
    for (const p of path) {
      this.high.step(p, bar.t);
      this.low.step(p, bar.t);
    }
  }

  snapshot() {
    return { high: this.high.snapshot(), low: this.low.snapshot() };
  }
}
