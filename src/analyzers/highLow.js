/**
 * High/Low interaction with tolerance + debounce.
 *  touch   : a separate visit to the extreme zone (price must first leave it)
 *  retest  : a later visit that does NOT exceed the old extreme
 *  newCount: a separate episode of making a new extreme
 *  reject  : price moved `rejectDist` away from the extreme after a visit
 */
class ExtremeTracker {
  constructor(dir, start, { touchTol, leaveDist, rejectDist }) {
    this.dir = dir; // +1 high, -1 low
    this.value = start;
    Object.assign(this, { touchTol, leaveDist, rejectDist });
    this.touches = 0; this.retests = 0; this.newCount = 0; this.pullbacks = 0; this.rejections = 0;
    this.inZone = true; this.armed = false; this.lastVisit = -Infinity;
  }

  step(price, t, emit, bar) {
    const d = this.dir;
    const name = d > 0 ? 'HIGH' : 'LOW';
    const beyond = (price - this.value) * d;
    if (beyond > 0) {
      const isNewEpisode = !this.inZone || this.newCount === 0;
      this.value = price;
      this.armed = true;
      if (isNewEpisode && beyond >= 0) {
        this.newCount++;
        this.touches++;
        emit(`NEW_${name}`, bar, d, `#${this.newCount}`, price);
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
        this.touches++;
        this.retests++;
        emit(`${name}_RETEST`, bar, -d, `retest #${this.retests}`, price);
      }
      if (this.inZone) this.lastVisit = t;
    } else if (away >= this.leaveDist && this.inZone) {
      this.inZone = false;
      this.pullbacks++;
    }
    if (this.armed && away >= this.rejectDist) {
      this.armed = false;
      this.rejections++;
      emit(`${name}_REJECT`, bar, -d, `$${away.toFixed(0)} off ${name.toLowerCase()}`, price);
    }
  }

  snapshot() {
    const { value, touches, retests, newCount, pullbacks, rejections } = this;
    return { value, touches, retests, newCount, pullbacks, rejections };
  }
}

export class HighLowTracker {
  constructor(open, tolerances) {
    this.high = new ExtremeTracker(1, open, tolerances);
    this.low = new ExtremeTracker(-1, open, tolerances);
  }

  update(bar, emit) {
    // Order of high/low inside one second: known for live bars and checked seconds
    // (hFirst); otherwise inferred from the bar's direction.
    const highFirst = bar.hFirst ?? bar.c < bar.o;
    const path = highFirst ? [bar.o, bar.h, bar.l, bar.c] : [bar.o, bar.l, bar.h, bar.c];
    for (const p of path) {
      this.high.step(p, bar.t, emit, bar);
      this.low.step(p, bar.t, emit, bar);
    }
  }

  snapshot() {
    return { high: this.high.snapshot(), low: this.low.snapshot() };
  }
}
