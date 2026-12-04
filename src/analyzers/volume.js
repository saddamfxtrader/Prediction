import { safeDiv, sum } from '../core/utils.js';

/** Exchange-reported taker buy/sell flow (not estimated from candle colour). */
export class VolumeAnalyzer {
  constructor(openTime, open, { medianMinuteVol, priceBin }) {
    this.openTime = openTime;
    this.base = medianMinuteVol;
    this.bin = priceBin;
    this.total = 0; this.buy = 0; this.trades = 0;
    this.minutes = Array.from({ length: 60 }, () => null);
    this.profile = new Map();
    this.spikes = 0; this.spikeMinute = -1;
    this.flow = []; // per second [volume, buyVolume]
  }

  update(bar, emit) {
    this.total += bar.v; this.buy += bar.bv; this.trades += bar.n;
    this.flow.push([bar.v, bar.bv]);
    const i = Math.min(59, Math.max(0, Math.floor((bar.t - this.openTime) / 60_000)));
    const m = (this.minutes[i] ??= { v: 0, bv: 0, seconds: 0 });
    m.v += bar.v; m.bv += bar.bv; m.seconds++;
    if (bar.v > 0) {
      const level = Math.floor(bar.c / this.bin) * this.bin;
      const p = this.profile.get(level) ?? { v: 0, bv: 0 };
      p.v += bar.v; p.bv += bar.bv;
      this.profile.set(level, p);
    }
    if (this.base && i !== this.spikeMinute && m.v >= 3 * this.base) {
      this.spikeMinute = i;
      this.spikes++;
      const side = m.bv * 2 >= m.v ? 1 : -1;
      emit('VOLUME_SPIKE', bar, side, `${(m.v / this.base).toFixed(1)}× median minute`);
    }
  }

  window(seconds) {
    const part = this.flow.slice(-seconds);
    return { v: sum(part.map((x) => x[0])), bv: sum(part.map((x) => x[1])) };
  }

  snapshot(priorDayDelta) {
    const sell = this.total - this.buy;
    const delta = this.buy - sell;
    const done = this.minutes
      .map((m, i) => m && { ...m, i })
      .filter((m) => m && m.seconds >= 60);
    const ranked = [...done].sort((a, b) => b.v - a.v);
    const last = this.window(60);
    const prior = this.flow.length >= 120 ? this.window(120).v - last.v : null;
    const levels = [...this.profile.entries()].map(([price, x]) => ({ price, ...x }));
    const top = levels.sort((a, b) => b.v - a.v).slice(0, 5);
    const segments = Array.from({ length: 12 }, (_, k) => {
      const part = this.minutes.slice(k * 5, k * 5 + 5).filter(Boolean);
      return { v: sum(part.map((m) => m.v)), bv: sum(part.map((m) => m.bv)) };
    });
    return {
      total: this.total, buy: this.buy, sell, trades: this.trades,
      buyPct: safeDiv(this.buy * 100, this.total),
      sellPct: safeDiv(sell * 100, this.total),
      delta, deltaPct: safeDiv(delta * 100, this.total),
      dayCvd: priorDayDelta == null ? null : priorDayDelta + delta,
      imbalance: safeDiv(this.buy, sell),
      spikes: this.spikes,
      highestMinute: ranked[0] ?? null,
      lowestMinute: ranked[ranked.length - 1] ?? null,
      avgPerMinute: safeDiv(this.total, this.flow.length / 60),
      accelPct: prior ? ((last.v - prior) / prior) * 100 : null,
      relative: this.base && this.flow.length ? safeDiv(this.total / (this.flow.length / 60), this.base) : null,
      poc: top[0]?.price ?? null, priceBin: this.bin, topLevels: top,
      concentrationPct: safeDiv(sum(top.map((x) => x.v)) * 100, this.total),
      segments,
    };
  }
}
