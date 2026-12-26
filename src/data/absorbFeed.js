import { absorption } from '../analyzers/absorption.js';
import { atrSeries } from '../analyzers/range.js';
import { M1_MS, M5_MS, M15_MS } from '../analyzers/levels.js';

/** The timeframes the level is read on, each with its own candles, its own ATR and its own usual volume. */
export const ABSORB_TIMEFRAMES = Object.freeze({ M1: M1_MS, M5: M5_MS, M15: M15_MS });
/** The candles of a close come some seconds after it; so long the reading before it stays. */
export const LATE_MS = M1_MS;

/*
 * The data of the Level Absorption (src/analyzers/absorption.js): the finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js) and the key level as the picture has it
 * (src/data/levelFeed.js), only read. One level, read three times by the very same rule: over the last three finished candles of M1, of M5 and of M15. Each is worked out once at its own candle's close, and
 * again only when the level itself is another one. A reading stands until the next close of its timeframe is read, at most LATE_MS longer: then it is not known.
 * No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class AbsorbFeed {
  /** structures: the E / I structure feed (its kept candles); now(): exchange time. */
  constructor({ structures = null, now = Date.now } = {}) { Object.assign(this, { structures, now, last: {}, atr: {}, all: null }); }

  /** live: the data is live; level: the level feed's value, or null. → { M1, M5, M15 }: absorption's value each, null where nobody came or it is not known; or null: none of the three. */
  value({ live = false, level = null } = {}) {
    const m1 = this.structures?.state?.M1, m15 = this.structures?.state?.M15;
    if (!live || !level || m1?.last == null || m15?.last == null) return null;
    const out = {}, now = this.now();
    for (const [id, ms] of Object.entries(ABSORB_TIMEFRAMES)) {
      const T = Math.min(Math.floor((m1.last + M1_MS) / ms) * ms, id === 'M15' ? m15.last + ms : Infinity); // (M5's: the close the level itself is read at)
      if (now >= T + ms + LATE_MS) { out[id] = null; continue; }
      const own = id === 'M5' ? level.a : this.#atrOf(id, id === 'M1' ? m1 : m15, T - ms), key = `${T}|${m15.last}|${level.price}|${own}`;
      if (this.last[id]?.key !== key) this.last[id] = { key, out: own > 0 ? absorption({ m1: m1.candles, m15: m15.candles, T, level: { price: level.price, a: own }, ms }) : null };
      out[id] = this.last[id].out;
    }
    if (!out.M1 && !out.M5 && !out.M15) return null;
    if (!this.all || Object.keys(out).some((id) => out[id] !== this.all[id])) this.all = out; // (the same one while nothing changes)
    return this.all;
  }

  /** The ATR of a timeframe's own finished candles up to the one opened at t, once a candle; null when that one is not there yet. */
  #atrOf(id, { candles, last }, t) {
    if (last < t) return null;
    if (this.atr[id]?.t !== t) this.atr[id] = { t, atr: atrSeries(last === t ? candles : candles.filter((b) => b.t <= t)).at(-1) ?? null };
    return this.atr[id].atr;
  }
}
