import { safeDiv } from '../core/utils.js';

/** Exchange-reported taker buy/sell flow (not estimated from candle colour). */
export class VolumeAnalyzer {
  /** medianMinuteVol: the normal volume of one minute (for "quiet" in effort()). */
  constructor(open, medianMinuteVol) {
    this.base = medianMinuteVol;
    this.total = 0; this.buy = 0;
    this.n = 0; // seconds seen
    // running sums after each second (index k = the first k seconds): any window in O(1)
    this.cumV = [0]; this.cumBV = [0]; this.closes = [open];
  }

  update(bar) {
    this.total += bar.v; this.buy += bar.bv;
    this.n++;
    this.cumV.push(this.cumV[this.n - 1] + bar.v);
    this.cumBV.push(this.cumBV[this.n - 1] + bar.bv);
    this.closes.push(bar.c);
  }

  /** Taker volume of the last `seconds` seconds: { v, bv }. */
  window(seconds) {
    const n = this.n, from = Math.max(0, n - seconds);
    return { v: this.cumV[n] - this.cumV[from], bv: this.cumBV[n] - this.cumBV[from] };
  }

  /**
   * Effort vs result: how far price moved per ₿ of net taker delta, over the last `seconds`
   * (recent) and over the candle before them (earlier). Its tone: 'bull' or 'bear' for the side
   * the effort favours, 'flat' when quiet. An attack whose result fades (recent move per ₿
   * less than half of before, same side) or goes the other way is tiring or absorbed, which
   * favours the other side. null until a full window and a part before it.
   */
  effort(seconds) {
    const n = this.n;
    if (n < 2 * seconds) return null;
    const delta = (a, b) => 2 * (this.cumBV[b] - this.cumBV[a]) - (this.cumV[b] - this.cumV[a]);
    const k = n - seconds;
    const recent = { delta: delta(k, n), move: this.closes[n] - this.closes[k] };
    const earlier = { delta: delta(0, k), move: this.closes[k] - this.closes[0] };
    const per = (x) => (Math.abs(x.delta) > 1e-9 ? x.move / x.delta : null);
    const quiet = this.base ? Math.abs(recent.delta) < 0.05 * this.base * (seconds / 60) : Math.abs(recent.delta) < 1e-6;
    const r = per(recent), e = per(earlier);
    if (quiet) return 'flat';
    if (recent.delta > 0 && recent.move <= 0) return 'bear';  // buying absorbed
    if (recent.delta < 0 && recent.move >= 0) return 'bull';  // selling absorbed
    const tiring = r != null && e != null && e > 0 && Math.sign(recent.delta) === Math.sign(earlier.delta) && r < 0.5 * e;
    if (tiring) return recent.delta > 0 ? 'bear' : 'bull';
    return recent.delta > 0 ? 'bull' : 'bear';                  // the effort moves price
  }

  snapshot(priorDayDelta) {
    const sell = this.total - this.buy;
    const delta = this.buy - sell;
    return {
      buyPct: safeDiv(this.buy * 100, this.total),
      sellPct: safeDiv(sell * 100, this.total),
      delta,
      dayCvd: priorDayDelta == null ? null : priorDayDelta + delta,
      imbalance: safeDiv(this.buy, sell),
    };
  }
}
