import { overheat } from '../analyzers/overheat.js';
import { M1_MS } from '../analyzers/levels.js';

/** The M1 candle of a close comes 1 to 4 seconds after it: until then what was said the minute before stays (its fuse burnt down), at most so long. Then it is not known. */
export const HEAT_LATE_MS = 5_000;

/*
 * The data of Overheat (src/analyzers/overheat.js): the finished M1 candles the E / I structure feed keeps (src/data/structureFeed.js), only read. Worked out once a minute, when the minute's candle has come,
 * and the same until the next one. No request, no connection, no timer; after a reload the same candles give the same answer.
 */
export class OverheatFeed {
  /** structures: the E / I structure feed (its kept candles); now(): exchange time. */
  constructor({ structures = null, now = Date.now } = {}) { Object.assign(this, { structures, now, last: null }); }

  /** The finished M1 candles it is read from, or null: the data is not live, or the newest one is late. */
  candles({ live = false } = {}) {
    const m1 = this.structures?.state?.M1;
    return !live || m1?.last == null || this.now() >= m1.last + 2 * M1_MS + HEAT_LATE_MS ? null : m1.candles;
  }

  /** live: the data is live. → overheat's value, or null: not hot, or not known. */
  value({ live = false } = {}) {
    const m1 = this.candles({ live });
    if (m1 === null) return null;
    if (this.last?.m1 !== m1) this.last = { m1, out: overheat(m1) };
    return this.last.out;
  }
}
