import { absorption, ABSORB } from '../analyzers/absorption.js';
import { flowNormalAt } from '../analyzers/volume.js';
import { atrSeries } from '../analyzers/range.js';
import { M1_MS, M15_MS } from '../analyzers/levels.js';
import { TIMES } from './timesFeed.js';

/** The timeframes the level is read on, M1 to H4, each with its own candles, its own ATR and its own usual volume. */
export const ABSORB_TIMEFRAMES = Object.freeze(Object.fromEntries(TIMES.map(({ id, ms }) => [id, ms])));
/** The candles of a close come some seconds after it; so long the reading before it stays. */
export const LATE_MS = M1_MS;

/*
 * The data of the Level Absorption (src/analyzers/absorption.js): the finished M1 and M15 candles the E / I structure feed keeps (src/data/structureFeed.js), those of M3, M30, H1, H2 and H4 the meter's table has (src/data/timesFeed.js; only
 * for their ATR) and the key level as the picture has it (src/data/levelFeed.js), only read. One level, read eight times by the very same rule: over the last three finished candles of M1, M3, M5, M15, M30, H1, H2 and H4 (H4's twelve hours
 * are 721 M1 candles of the 1000 that are kept). Each is worked out once at its own candle's close, and again only when the level itself is another one. A reading stands until the next close of its timeframe is read, at most LATE_MS
 * longer: then it is not known.
 * The usual volume: up to M15 absorption()'s own, that of the quarter the last candle ends in. The three candles of M30, H1, H2 or H4 lie in hours of very different volume: there it is the mean of every quarter they cover.
 * No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class AbsorbFeed {
  /** structures: the E / I structure feed (its kept candles); times: the meter's table feed (src/data/timesFeed.js), null: M1, M5 and M15 alone; now(): exchange time. */
  constructor({ structures = null, times = null, now = Date.now } = {}) { Object.assign(this, { structures, times, now, last: {}, all: null }); }

  /** live: the data is live; level: the level feed's value, or null. → { M1, M3, M5, M15, M30, H1, H2, H4 }: absorption's value each, null where nobody came or it is not known; or null: none of them. */
  value({ live = false, level = null } = {}) {
    const S = this.structures?.state, m1 = S?.M1, m15 = S?.M15;
    if (!live || !level || m1?.last == null || m15?.last == null) return null;
    const out = {}, now = this.now(), closed = m1.last + M1_MS;
    for (const [id, ms] of Object.entries(ABSORB_TIMEFRAMES)) {
      const own = id === 'M5' ? null : (S[id] ?? this.times?.asked?.state?.[id])?.candles ?? []; // (M5's ATR: the one the level itself was read with)
      const T = Math.min(Math.floor(closed / ms) * ms, own ? (own.at(-1)?.t ?? -Infinity) + ms : Infinity, ms > M15_MS ? m15.last + M15_MS : Infinity);
      if (!(now < T + ms + LATE_MS)) { out[id] = null; continue; }
      const key = `${T}|${m15.last}|${level.price}|${own ? '' : level.a}`;
      if (this.last[id]?.key !== key) this.last[id] = { key, out: readAt({ m1: m1.candles, m15: m15.candles, T, ms, price: level.price, a: own ? atrSeries(own.filter((b) => b.t < T)).at(-1) : level.a }) };
      out[id] = this.last[id].out;
    }
    if (!Object.values(out).some(Boolean)) return null;
    if (!this.all || Object.keys(out).some((id) => out[id] !== this.all[id])) this.all = out; // (the same one while nothing changes)
    return this.all;
  }
}

/** absorption() of a timeframe (ms) at its close T, a its ATR; above M15 with the mean usual volume of its candles' quarters. */
function readAt({ m1, m15, T, ms, price, a }) {
  if (!(a > 0)) return null;
  let list = m1;
  if (ms > M15_MS) {
    const usual = []; for (let t = T - M15_MS; t >= T - ABSORB.candles * ms; t -= M15_MS) usual.push(flowNormalAt(m15, t));
    if (!usual.every((x) => x > 0)) return null;
    const k = (usual[0] * usual.length) / usual.reduce((s, x) => s + x, 0); // (absorption() divides by the last quarter's: volumes k times as large give what the mean of all would)
    list = m1.filter((b) => b.t >= T - ABSORB.candles * ms - M1_MS && b.t < T).map((b) => ({ ...b, v: b.v * k, bv: b.bv * k }));
  }
  return absorption({ m1: list, m15, T, level: { price, a }, ms });
}
