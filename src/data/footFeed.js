import { footprint } from '../analyzers/footprint.js';
import { M5_MS } from '../analyzers/levels.js';

/*
 * The data of the Footprint (src/analyzers/footprint.js): the last finished M5 candle's 1-second bars out of the store the page keeps (src/store/secondStore.js), read once a candle and kept until
 * the next one closes. No request, no connection, no timer. A candle with a second missing (the page was opened after it closed) is not known: nothing until the next close.
 */
export class FootFeed {
  /** seconds: the store of 1-second bars. */
  constructor({ seconds = null } = {}) { this.seconds = seconds; this.last = null; }

  /** live: the data is live; openTime: the running M5 candle's, or null. → footprint's value, or null: not known. */
  value({ live = false, openTime = null } = {}) {
    if (!live || !this.seconds || !Number.isFinite(openTime)) return null;
    if (this.last?.T !== openTime) {
      const { bars, end } = this.seconds.run(openTime - M5_MS, openTime);
      if (end < openTime) return null; // (its last second is kept a moment after the close)
      this.last = { T: openTime, out: footprint(bars) };
    }
    return this.last.out;
  }
}
