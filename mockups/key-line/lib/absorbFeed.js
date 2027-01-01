import { absorption, ABSORB } from '/src/analyzers/absorption.js';
import { flowNormalAt } from '/src/analyzers/volume.js';
import { atrSeries } from '/src/analyzers/range.js';
import { M1_MS, M5_MS, M15_MS } from '/src/analyzers/levels.js';

/*
 * Mockup, served in place of src/data/absorbFeed.js: the same key level, read by the very same rule (src/analyzers/absorption.js) on eight timeframes, M1 to H4, each over its own last three finished candles, with its own ATR.
 * M1, M5 and M15 are as they were. The others' candles are the meter's (src/data/timesFeed.js), nothing new is asked for. Three candles of H1, H2 or H4 lie in hours of very different volume, so above M15 the usual volume is the
 * mean of all the quarters they cover (absorption() itself takes the last quarter's).
 */
export const ABSORB_TIMEFRAMES = Object.freeze({ M1: M1_MS, M3: 3 * M1_MS, M5: M5_MS, M15: M15_MS, M30: 2 * M15_MS, H1: 4 * M15_MS, H2: 8 * M15_MS, H4: 16 * M15_MS });
export const LATE_MS = M1_MS;

export class AbsorbFeed {
  constructor({ structures = null, times = null, now = Date.now } = {}) { Object.assign(this, { structures, times, now, last: {} }); }

  value({ live = false, level = null } = {}) {
    const S = this.structures?.state, m1 = S?.M1, m15 = S?.M15, out = {}, now = this.now();
    if (!live || !level || m1?.last == null || m15?.last == null) return null;
    for (const [id, ms] of Object.entries(ABSORB_TIMEFRAMES)) {
      const own = id === 'M5' ? null : S[id] ?? this.times?.asked.state[id], newest = own ? own.candles.at(-1)?.t : Infinity, T = Math.min(Math.floor((m1.last + M1_MS) / ms) * ms, (newest ?? -Infinity) + ms, ms > M15_MS ? m15.last + M15_MS : Infinity);
      if (!Number.isFinite(T) || now >= T + ms + LATE_MS) { out[id] = null; continue; }
      const key = `${T}|${m15.last}|${level.price}|${id === 'M5' ? level.a : ''}`;
      if (this.last[id]?.key !== key) this.last[id] = { key, out: this.read({ m1: m1.candles, m15: m15.candles, T, ms, price: level.price, a: own ? atrSeries(own.candles.filter((b) => b.t < T)).at(-1) : level.a }) };
      out[id] = this.last[id].out;
    }
    return Object.values(out).some(Boolean) ? out : null;
  }

  read({ m1, m15, T, ms, price, a }) {
    if (!(a > 0)) return null;
    let list = m1;
    if (ms > M15_MS) {
      const end = T - M15_MS, all = []; for (let t = end; t >= T - ABSORB.candles * ms; t -= M15_MS) all.push(flowNormalAt(m15, t));
      const k = all[0] / (all.reduce((s, x) => s + x, 0) / all.length); if (!(k > 0) || all.some((x) => x === null)) return null;
      list = m1.map((b) => ({ ...b, v: b.v * k, bv: b.bv * k })); // (the same as a usual volume of their mean)
    }
    return absorption({ m1: list, m15, T, level: { price, a }, ms });
  }
}
