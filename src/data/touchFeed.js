import { touchChance } from '../analyzers/touch.js';
import { MOVE } from '../analyzers/expectedMove.js';
import { M1_MS, M5_MS } from '../analyzers/levels.js';
import { LATE_MS } from './absorbFeed.js';

/*
 * The data of the Touch Probability (src/analyzers/touch.js): the last finished M1 candle the E / I structure feed keeps (src/data/structureFeed.js), the size out of the Expected Move's reading
 * (src/data/moveFeed.js) and the key level as the picture has it, only read. Worked out once a minute, at the M1 close, and again only when the level or the size is another one. It stands until the
 * next close is read (at an M5 close too: the size is the new candle's at once, its minute comes some seconds later, and both change together), at most LATE_MS longer, or until a kept second of the running minute (src/store/secondStore.js) has reached the level: then price is there, and there is no chance to tell.
 * No request, no connection, no timer; after a reload the same candles give the same number.
 */
export class TouchFeed {
  /** structures: the E / I structure feed (its kept candles); seconds: the store of 1-second bars; now(): exchange time. */
  constructor({ structures = null, seconds = null, now = Date.now } = {}) { Object.assign(this, { structures, seconds, now, last: null }); }

  /** live: the data is live; level: the level feed's value, or null; move: the Expected Move feed's value, or null. → whole % for the next 30 minutes, or null: price is at the level, or not known. */
  value({ live = false, level = null, move = null } = {}) {
    const m1 = this.structures?.state?.M1, bar = m1?.candles?.at(-1);
    if (!live || !level || !move || !bar || bar.t !== m1.last) return null;
    const T = bar.t + M1_MS, now = this.now(), size = move.near / MOVE.near / move.p, key = `${T}|${level.price}`, waits = T < Math.floor(now / M5_MS) * M5_MS;
    if (now >= T + M1_MS + LATE_MS) return null;
    if (this.last?.key !== key || (this.last.size !== size && !waits)) this.last = { key, size, out: touchChance({ bar, level: level.price, size }) };
    if (this.last.out !== null && this.#there(T, now, level.price, level.price > bar.c)) this.last.out = null; // (and so until the next minute's candle)
    return this.last.out;
  }

  /** Has a kept second from T on reached the level (up: it lies above the last close)? */
  #there(T, now, price, up) {
    for (let t = T; t < now; t += 1000) { const b = this.seconds?.bars.get(t); if (b && (up ? b.h >= price : b.l <= price)) return true; }
    return false;
  }
}
