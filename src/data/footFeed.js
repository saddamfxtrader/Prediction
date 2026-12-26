import { footprint } from '../analyzers/footprint.js';
import { whaleOf } from '../analyzers/whale.js';
import { M5_MS, M15_MS } from '../analyzers/levels.js';

/** Another try at missing seconds comes this long after the first one, then twice as long each time, at most RETRY_MOST_MS. */
export const RETRY_MS = 30_000, RETRY_MOST_MS = 300_000;
/** A second is missing when it is not there this long after it ended (it is kept once a later trade proves it complete); seconds that end longer ago than STALE_MS are not the candle now. */
const LATE_MS = 10_000, STALE_MS = 15_000;

/*
 * The data of the Footprint (src/analyzers/footprint.js) and, of the very same seconds, of the Whale Tracker (src/analyzers/whale.js): the RUNNING M15 candle's 1-second bars, from its open on, out of the store the page keeps (src/store/secondStore.js); worked out again when
 * a second more is there, from nothing at the next M15 open. No connection, no timer.
 * The store always has the running M5 candle whole. When the M15 candle began before it and those seconds are not there (the page has just been opened, or slept), they are asked for once, in one
 * request of the exchange's own 1-second candles; until they are there nothing is known. So it is the same on every device and after a reload.
 */
export class FootFeed {
  /** seconds: the store of 1-second bars; now(): exchange time. */
  constructor({ seconds = null, now = Date.now } = {}) { Object.assign(this, { seconds, now, busy: false }); this.#open(null); }

  #open(T) { Object.assign(this, { T, bars: [], end: T, read: null, out: null, big: null, step: 0, due: 0, wait: RETRY_MS }); }

  /** live: the data is live; openTime: the running M5 candle's, or null. → footprint's value and step: which third of the M15 candle is running (0: its first five minutes, 1, 2: its last), or null: not known. */
  value({ live = false, openTime = null } = {}) {
    if (!live || !this.seconds || !Number.isFinite(openTime)) return null;
    const T = Math.floor(openTime / M15_MS) * M15_MS, now = this.now();
    if (T !== this.T) this.#open(T);
    const { bars, end } = this.seconds.run(this.end, now); // (only what is new)
    for (const b of bars) this.bars.push(b);
    this.end = end;
    if (end < openTime && end < now - LATE_MS) this.#ask(openTime, now);
    if (end < now - STALE_MS) return null;
    const step = (openTime - T) / M5_MS;
    if (this.read !== end || this.step !== step) {
      const out = footprint(this.bars);
      Object.assign(this, { read: end, step, out: out && { ...out, step }, big: out && whaleOf(this.bars) });
    }
    return this.out;
  }

  /** After value(): the same candle's whaleOf. foot: what value() said (null: not known, so this neither). */
  whales(foot) { return foot && foot === this.out ? this.big : null; }

  /** The seconds missing before the running M5 candle (its own ones the page fills itself). */
  async #ask(to, now) {
    if (this.busy || now < this.due) return;
    this.busy = true;
    this.due = now + this.wait;
    this.wait = Math.min(2 * this.wait, RETRY_MOST_MS);
    try { await this.seconds.fill(this.end, to, this.now); } catch { /* the exchange did not answer: again later */ }
    this.busy = false;
  }
}
