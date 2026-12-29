import { footprint, spanOf } from '../analyzers/footprint.js';
import { whaleOf } from '../analyzers/whale.js';
import { M15_MS } from '../analyzers/levels.js';

/** Another try at missing seconds comes this long after the first one, then twice as long each time, at most RETRY_MOST_MS. */
export const RETRY_MS = 30_000, RETRY_MOST_MS = 300_000;
/** A second is missing when it is not there this long after it ended (it is kept once a later trade proves it complete); seconds that end longer ago than STALE_MS are not the candle now. */
const LATE_MS = 10_000, STALE_MS = 15_000, MIN = 60_000;
/** The seconds are known, the minutes before them not yet: nothing is said (the column is empty). */
export const WAIT = Object.freeze({ word: 'WAIT' });

/*
 * The data of the Footprint (src/analyzers/footprint.js), the eight running candles from M1 to H4, and of the Whale Tracker (src/analyzers/whale.js), the running M15 candle; worked out again when a second more is there.
 *  - The RUNNING M15 candle's 1-second bars, from its open on, out of the store the page keeps (src/store/secondStore.js); from nothing at the next M15 open.
 *  - For the Footprint also the finished M1 candles before it, which the E / I structure feed keeps (src/data/structureFeed.js). Only read. The last one comes a second or two after its close: until then it is put together from its own seconds.
 * No connection, no timer. The store always has the running M5 candle whole. When the M15 candle began before it and those seconds are not there (the page has just been opened, or slept), they are asked for once, in one
 * request of the exchange's own 1-second candles; until they are there nothing is known. So it is the same on every device and after a reload.
 */
export class FootFeed {
  /** seconds: the store of 1-second bars; structures: the E / I structure feed (its kept M1 candles); now(): exchange time. */
  constructor({ seconds = null, structures = null, now = Date.now } = {}) { Object.assign(this, { seconds, structures, now, busy: false }); this.#open(null); }

  #open(T) { Object.assign(this, { T, bars: [], end: T, read: null, out: null, big: null, due: 0, wait: RETRY_MS }); }

  /** live: the data is live; openTime: the running M5 candle's, or null. → footprint's value, WAIT, or null: not known. */
  value({ live = false, openTime = null } = {}) {
    if (!live || !this.seconds || !Number.isFinite(openTime)) return null;
    const T = Math.floor(openTime / M15_MS) * M15_MS, now = this.now();
    if (T !== this.T) this.#open(T);
    const { bars, end } = this.seconds.run(this.end, now); // (only what is new)
    for (const b of bars) this.bars.push(b);
    this.end = end;
    if (end < openTime && end < now - LATE_MS) this.#ask(openTime, now);
    if (end < now - STALE_MS) return null;
    if (this.read !== end || this.out === WAIT) {
      const known = spanOf(this.bars) !== null, out = footprint({ minutes: this.#minutes(T), seconds: this.bars, open: T, end });
      Object.assign(this, { read: end, out: out ?? (known ? WAIT : null), big: known ? whaleOf(this.bars) : null });
    }
    return this.out;
  }

  /** After value(): the running M15 candle's whaleOf. foot: what value() said (null: not known, so this neither). */
  whales(foot) { return foot && foot === this.out ? this.big : null; }

  /** The finished M1 candles before T, the last one up to it, or null. */
  #minutes(T) {
    const kept = this.structures?.state?.M1?.candles ?? []; let n = kept.length;
    while (n && kept[n - 1].t >= T) n--;
    if (!n) return null;
    const list = kept.slice(0, n);
    for (let t = kept[n - 1].t + MIN; t < T; t += MIN) {
      const { bars, end } = this.seconds.run(t, t + MIN), sum = (k) => bars.reduce((q, b) => q + b[k], 0);
      if (end < t + MIN) return null;
      if (bars.length) list.push({ t, h: Math.max(...bars.map((b) => b.h)), l: Math.min(...bars.map((b) => b.l)), c: bars.at(-1).c, v: sum('v'), bv: sum('bv') });
      else list.push({ ...list.at(-1), t, v: 0, bv: 0 });
    }
    return list;
  }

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
