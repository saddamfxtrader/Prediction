import { PREDICT } from '../config.js';
import { rmsLogReturn, median } from './math.js';
import { computeFeatures } from './features.js';

/**
 * The recent tape: 1s bars of the last hour plus finished 1m bars of the last few hours.
 * It survives candle changes (the previous candle's seconds are what the first minute of the
 * next candle looks back on). Seeded from REST at every sync, then fed live 1s bars.
 *
 * It answers the questions of features.js (the "view"), with the same meaning the training
 * data have: price N seconds ago = close of the last finished second at or before that time;
 * flow over N seconds = sum of the 1s bars in the window (1m bars, pro-rated, where the
 * seconds do not reach back far enough, e.g. right after a reload).
 */
const SECOND_KEEP = 3_700;   // s of 1s bars kept (trend60 needs one hour)
const MINUTE_KEEP = 240;     // 1m bars kept (sigma needs 120 before the open)

export class RollingTape {
  constructor(P = PREDICT) {
    this.P = P;
    this.seconds = [];   // { t, o, h, l, c, v, bv }, sorted, unique t
    this.minutes = [];   // finished 1m bars, sorted, unique t
    this.partial = null; // the minute being built from seconds
  }

  get lastT() { return this.seconds.length ? this.seconds[this.seconds.length - 1].t : null; }

  /** REST 1m bars (finished ones only). Existing minutes with the same t are replaced. */
  seedMinutes(bars, now = Infinity) {
    const byT = new Map(this.minutes.map((b) => [b.t, b]));
    for (const b of bars) if (b.t + 60_000 <= now) byT.set(b.t, { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, bv: b.bv });
    this.minutes = [...byT.values()].sort((a, b) => a.t - b.t).slice(-MINUTE_KEEP);
  }

  /** REST or live 1s bars, in any order; duplicates are ignored. */
  addSeconds(bars) { for (const b of bars) this.addSecond(b); }

  addSecond(b) {
    const last = this.lastT;
    if (last != null && b.t <= last) {
      if (b.t === last) return false;
      // an older second (REST seed after live bars): insert in place
      const i = this.seconds.findIndex((x) => x.t >= b.t);
      if (this.seconds[i]?.t === b.t) return false;
      this.seconds.splice(i, 0, { ...b });
      return true;
    }
    this.seconds.push({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, bv: b.bv });
    if (this.seconds.length > SECOND_KEEP + 200) this.seconds.splice(0, this.seconds.length - SECOND_KEEP);
    this.#roll(b);
    return true;
  }

  /** Builds 1m bars from live seconds (a REST minute with the same time wins). */
  #roll(b) {
    const mt = Math.floor(b.t / 60_000) * 60_000;
    const p = this.partial;
    if (p && p.t !== mt) {
      if (p.n >= 50 && !this.minutes.some((m) => m.t === p.t)) {
        this.minutes.push({ t: p.t, o: p.o, h: p.h, l: p.l, c: p.c, v: p.v, bv: p.bv });
        this.minutes.sort((x, y) => x.t - y.t);
        if (this.minutes.length > MINUTE_KEEP) this.minutes.shift();
      }
      this.partial = null;
    }
    if (!this.partial) this.partial = { t: mt, o: b.o, h: b.h, l: b.l, c: b.c, v: 0, bv: 0, n: 0 };
    const q = this.partial;
    q.h = Math.max(q.h, b.h); q.l = Math.min(q.l, b.l); q.c = b.c;
    q.v += b.v; q.bv += b.bv; q.n++;
  }

  /** Price at time t (ms): close of the last second that ended at or before t. */
  priceAt(t) {
    const s = this.seconds;
    if (s.length && s[0].t + 1000 <= t) {
      let lo = 0, hi = s.length - 1;
      while (lo < hi) { // last index with s[i].t + 1000 <= t
        const mid = (lo + hi + 1) >> 1;
        if (s[mid].t + 1000 <= t) lo = mid; else hi = mid - 1;
      }
      return s[lo].c;
    }
    let best = null;
    for (const m of this.minutes) { if (m.t + 60_000 <= t) best = m; else break; }
    return best ? best.c : null;
  }

  /** { v, bv } traded in [from, to). */
  flow(from, to) {
    let v = 0, bv = 0;
    const s = this.seconds;
    const covered = s.length ? s[0].t : Infinity;
    for (let i = s.length - 1; i >= 0 && s[i].t >= from; i--) {
      if (s[i].t < to) { v += s[i].v; bv += s[i].bv; }
    }
    if (from < covered) { // seconds do not reach back: pro-rate 1m bars
      for (const m of this.minutes) {
        const a = Math.max(from, m.t), b = Math.min(to, covered, m.t + 60_000);
        if (b > a) { const k = (b - a) / 60_000; v += m.v * k; bv += m.bv * k; }
      }
    }
    return { v, bv };
  }

  minutesBetween(from, to) { return this.minutes.filter((m) => m.t >= from && m.t + 60_000 <= to); }

  /**
   * The features.js view at time `now` for the candle opening at `openTime` with `strike`.
   * null when the history before the open is too short for sigma (needs 80% of the lookback).
   */
  view(now, openTime, strike) {
    const P = this.P;
    const pre = this.minutesBetween(openTime - P.sigmaLookbackMin * 60_000, openTime);
    if (pre.length < P.sigmaLookbackMin * 0.8) return null;
    const prevOpen = this.priceAt(openTime - P.candleSec * 1000);
    const prevClose = this.priceAt(openTime);
    const nowFloor = Math.floor(now / 1000) * 1000; // the last finished second
    return {
      strike,
      elapsedSec: Math.max(0, (nowFloor - openTime) / 1000),
      price: (a) => this.priceAt(nowFloor - a * 1000),
      flow: (s) => this.flow(nowFloor - s * 1000, nowFloor),
      sigma: rmsLogReturn(pre),
      sigmaShort: rmsLogReturn(this.minutesBetween(nowFloor - 15 * 60_000, nowFloor)),
      medVol: median(pre.map((b) => b.v)),
      prevMove: prevOpen > 0 && prevClose > 0 ? Math.log(prevClose / prevOpen) : 0,
    };
  }

  features(now, openTime, strike) {
    const v = this.view(now, openTime, strike);
    return v ? computeFeatures(v, this.P) : null;
  }
}
