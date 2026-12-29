import { whaleOf, WHALE } from '../analyzers/whale.js';
import { FRAMES } from '../analyzers/footprint.js';

const S = 1000, MIN = 60 * S, M5 = FRAMES.M5, H4 = FRAMES.H4;
/** One request is for so much at most (a thousand 1-second candles is the exchange's limit). */
export const CHUNK_MS = 15 * MIN;
/** Another try after a request that failed comes this long after it, then twice as long each time, at most RETRY_MOST_MS. */
export const RETRY_MS = 30_000, RETRY_MOST_MS = 300_000;
/** An exchange 1-second candle is final so long after its end; a second is missing when it is not there LATE_MS after it; with nothing new for STALE_MS nothing is said. */
const FINAL_MS = 5000, LATE_MS = 10_000, STALE_MS = 15_000;
const KEY = 'whale-minutes', FORM = 1;

/** The browser's own small store; where there is none or it is refused, nothing is kept and all goes on. */
export const browserStore = {
  get() { try { return JSON.parse(globalThis.localStorage.getItem(KEY)); } catch { return null; } },
  set(x) { try { globalThis.localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* full or refused */ } },
};

/** A minute without a trade so far: all its dollars, and its big seconds. */
const minute = () => ({ usd: 0, bigs: [] });
/** One 1-second bar more in its minute; whole dollars. */
function add(m, b) {
  const usd = b.v * b.c;
  m.usd += Math.round(usd);
  if (usd >= WHALE.usd) m.bigs.push({ t: b.t, buy: Math.round(b.bv * b.c), sell: Math.round((b.v - b.bv) * b.c) });
}

/*
 * The data of the Whale Tracker (src/analyzers/whale.js): the running H4 candle, second by second, kept as minutes: all the dollars of each, and its big seconds. Worked out again when a second more is there.
 *  - From the running M5 candle on out of the store of 1-second bars the page keeps (src/store/secondStore.js), only read; that one is always whole there.
 *  - What of the H4 candle was before that, and is not kept from an earlier visit, is asked of the exchange once: its own 1-second candles, a quarter of an hour a request, the newest first (16 at most, as many as the H4 candle has quarters behind it).
 *    So little of it is kept (some KB, in the browser) that a reload asks only for the minutes the page was closed.
 *  - Until all of it is there nothing is said. So it is the same on every device and after a reload. No connection, no timer.
 */
export class WhaleFeed {
  /** seconds: the store of 1-second bars; ask(from, to): the exchange's 1-second candles, from <= t < to; now(): exchange time; store: where the minutes are kept (tests). */
  constructor({ seconds = null, ask = null, now = Date.now, store = browserStore } = {}) {
    Object.assign(this, { seconds, ask, now, store, busy: false, due: 0, wait: RETRY_MS, end: null, open: null, read: null, out: null });
    /** The finished minutes, by their open. */
    this.minutes = new Map();
    const kept = store?.get(), whole = (x) => Number.isInteger(x) && x >= 0;
    if (kept?.form === FORM && kept.usd === WHALE.usd && Array.isArray(kept.minutes)) {
      for (const [t, usd, ...L] of kept.minutes) if (whole(t) && t % MIN === 0 && whole(usd) && L.length % 3 === 0 && L.every(whole)) this.minutes.set(t, { usd, bigs: Array.from({ length: L.length / 3 }, (_, i) => ({ t: t + L[3 * i] * S, buy: L[3 * i + 1], sell: L[3 * i + 2] })) });
    }
  }

  /** live: the data is live. → whaleOf's value, or null: not known. */
  value({ live = false } = {}) {
    const now = this.now();
    if (!live || !this.seconds || !Number.isFinite(now)) return null;
    this.#follow(now);
    if (this.end < now - STALE_MS) return null;
    const T = Math.floor((this.end - 1) / H4) * H4, last = Math.floor(this.end / MIN) * MIN, gaps = [];
    for (let t = T; t < last; t += MIN) if (!this.minutes.has(t)) { if (gaps.at(-1)?.[1] === t) gaps.at(-1)[1] += MIN; else gaps.push([t, t + MIN]); }
    if (gaps.length) { if (this.end % H4) this.#fetch(gaps, now); return null; } // (not the candle that just closed)
    if (this.read !== this.end) {
      const L = []; for (let t = T; t < last; t += MIN) L.push([t, this.minutes.get(t)]); if (this.open && last < this.end) L.push([last, this.open]);
      this.read = this.end;
      this.out = whaleOf({ bigs: L.flatMap(([, m]) => m.bigs), traded: (from) => L.reduce((s, [t, m]) => (t >= from ? s + m.usd : s), 0), end: this.end });
    }
    return this.out;
  }

  /** The seconds that are new in the store. */
  #follow(now) {
    const from = Math.floor(now / M5) * M5;
    for (let i = 0; i < 2; i++) {
      if (this.end === null) Object.assign(this, { end: from, open: null });
      const { bars, end } = this.seconds.run(this.end, now); let k = 0, closed = false;
      while (this.end < end) {
        if (this.end % MIN === 0) this.open = minute();
        if (bars[k]?.t === this.end) add(this.open, bars[k++]);
        this.end += S;
        if (this.end % MIN === 0) { this.minutes.set(this.end - MIN, this.open); this.open = null; closed = true; }
      }
      if (closed) this.#keep();
      if (this.end >= from || now - this.end < LATE_MS) return;
      this.end = null; // (the page slept, or the connection was gone: on from the running M5 candle; the minutes between are asked for)
    }
  }

  /** The missing minutes, the newest first. */
  async #fetch(gaps, now) {
    if (this.busy || now < this.due || !this.ask) return;
    this.busy = true;
    try {
      for (const [a, b] of [...gaps].reverse()) for (let to = b; to > a;) {
        const from = Math.max(a, to - CHUNK_MS);
        if (to > this.now() - FINAL_MS) return; // (its last seconds are not final yet: the next time)
        const rows = await this.ask(from, to), M = new Map();
        if (!rows?.length) throw new Error('no candles');
        for (let t = from; t < to; t += MIN) M.set(t, minute());
        for (const r of rows) if (r.t >= from && r.t < to) add(M.get(Math.floor(r.t / MIN) * MIN), r);
        for (const [t, m] of M) if (!this.minutes.has(t)) this.minutes.set(t, m);
        this.#keep();
        this.wait = RETRY_MS;
        to = from;
      }
    } catch { this.due = this.now() + this.wait; this.wait = Math.min(2 * this.wait, RETRY_MOST_MS); } finally { this.busy = false; }
  }

  /** Only the running H4 candle's. */
  #keep() {
    const T = Math.floor((this.end - 1) / H4) * H4;
    for (const t of this.minutes.keys()) if (t < T) this.minutes.delete(t);
    this.store?.set({ form: FORM, usd: WHALE.usd, minutes: [...this.minutes].sort(([a], [b]) => a - b).map(([t, m]) => [t, m.usd, ...m.bigs.flatMap((x) => [(x.t - t) / S, x.buy, x.sell])]) });
  }
}
