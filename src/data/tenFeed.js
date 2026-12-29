import { TEN, TEN_KEYS, TEN_NEEDS, tenMeasures, tenOf, secondsOf } from '../analyzers/ten.js';
import { askJson } from './midlineFeed.js';
import { CONFIG } from '../config.js';

const S = 1000, MIN = 60 * S, M5 = 5 * MIN, H = 60 * MIN;
/** The seconds HIDE reads: the last quarter of an hour, in minutes. */
const MINUTES = TEN_NEEDS.seconds / 60;
/** The futures are asked so long after a close; the reading waits for them at most until WAIT_MS after it, and for the candles until LATE_MS: then the last one is too old. */
export const ASK_AFTER_MS = 1000, WAIT_MS = 6000, LATE_MS = 20_000;
/** What is there now (the open interest, the order book) counts as the close's for so long after it. */
export const NOW_MS = 30_000;
/** One request may take this long; after one that failed the next comes a candle later, then two, four … at most RETRY_MOST_MS. */
export const ASK_MS = 4000, RETRY_MOST_MS = 6 * H;
/** An exchange 1-second candle is final so long after its end. Open interest asked for the first time, and with every later request besides what is missing. */
const FINAL_MS = 3000, FIRST = 300, OVERLAP = 3;
const KEY = 'ten-book', FORM = 1;

/** The browser's own small store; where there is none or it is refused, nothing is kept and all goes on. */
export const browserStore = {
  get() { try { return JSON.parse(globalThis.localStorage.getItem(KEY)); } catch { return null; } },
  set(x) { try { globalThis.localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* full or refused */ } },
};

/** The order book's lean (−1 all offers … 1 all bids) in dollars within TEN.reach of the price, or null: it does not go that far, or there is nothing in it. */
export function bookLean({ bids, asks } = {}) {
  const top = Number(bids?.[0]?.[0]), low = Number(asks?.[0]?.[0]), mid = (top + low) / 2, from = mid * (1 - TEN.reach), to = mid * (1 + TEN.reach);
  if (!(mid > 0) || !(Number(bids.at(-1)[0]) <= from) || !(Number(asks.at(-1)[0]) >= to)) return null;
  const sum = (list, ok) => list.reduce((s, [p, q]) => (ok(Number(p)) ? s + p * q : s), 0), b = sum(bids, (p) => p >= from), a = sum(asks, (p) => p <= to);
  return a + b > 0 ? (b - a) / (a + b) : null;
}

/*
 * The data of the ten snap-back engines (src/analyzers/ten.js). Worked out once an M5 candle, a few seconds after the close when the closed candles are there, and the same until the next one.
 *  - The M5 engine's finished candles, and the M1 and M15 ones the E / I structure feed keeps (src/data/structureFeed.js), only read: seven of the ten need nothing else.
 *  - HIDE: the 1-second bars of the last 15 minutes out of the store the page keeps (src/store/secondStore.js), a minute at a time, only read; minutes from before the page was opened are asked for once, in one request.
 *  - EXIT and BOOK: Binance's futures (their address is handed in by src/main.js), three small requests a candle: the open interest so far, the one now, and the order book. They do not answer everywhere: then
 *    these two are not known, and the futures are asked ever more seldom. The order book has no past to be asked for: its lean at the last closes is remembered (in the browser too).
 *  - No connection and no timer. What is not known is never guessed: it is null, and it does not count.
 */
export class TenFeed {
  /** structures: the E / I structure feed; seconds: the store of 1-second bars; ask(from, to): the exchange's 1-second candles, from <= t < to; futures: an address or null; get(urls, ms): one answer as JSON; now(): exchange time; store: where the book's lean is kept (tests). */
  constructor({ structures = null, seconds = null, ask = null, futures = null, get = askJson, now = Date.now, store = browserStore, onChange = () => {} } = {}) {
    Object.assign(this, { structures, seconds, ask, futures, get, now, store, onChange, last: null, asked: null, due: 0, failed: 0, answered: null, version: 0, filling: false, fillDue: 0 });
    /** secondsOf each finished minute, by its open; the open interest and the book's lean, by the M5 close. */
    this.minutes = new Map(); this.interest = new Map(); this.book = new Map();
    const kept = store?.get();
    if (kept?.form === FORM && Array.isArray(kept.book)) for (const [T, x] of kept.book) if (Number.isInteger(T) && T % M5 === 0 && Math.abs(x) <= 1) this.book.set(T, x);
  }

  /** live: the data is live; ctx: the M5 engine's context of its running candle, or null. → { T, engines: { KEY: { on, lean } or null }, net }, or null: not known. */
  value({ live = false, ctx = null } = {}) {
    const now = this.now(), T = ctx?.openTime;
    if (!live || !Number.isFinite(now) || !Number.isFinite(T)) return null;
    this.#follow(T, now);
    if (now >= T + ASK_AFTER_MS && now < T + M5) this.#futures(T, now);
    // right after a close the last reading stays until all of the new one is there: no name goes dim for a moment
    const coming = this.futures && (this.asked === T ? this.answered !== T : now >= this.due), waits = this.last?.T === T - M5 && now < T + WAIT_MS && (coming || !this.#seconds(T));
    if (!waits && (this.last?.T !== T || this.last.version !== this.version)) {
      const out = this.#read(T, ctx.closed);
      if (out) this.last = { T, version: this.version, out };
    }
    return this.last && (this.last.T === T || (this.last.T === T - M5 && now < T + LATE_MS)) ? this.last.out : null;
  }

  /** secondsOf the 15 minutes before T, or null: a minute of them is not there. */
  #seconds(T) {
    const L = Array.from({ length: MINUTES }, (_, i) => this.minutes.get(T - (i + 1) * MIN));
    return L.every(Boolean) ? L.reduce((s, m) => ({ up: s.up + m.up, down: s.down + m.down, net: s.net + m.net, all: s.all + m.all })) : null;
  }

  #read(T, m5) {
    const kept = this.structures?.state, all = kept?.M1?.candles ?? [], m1 = all.at(-1)?.t >= T ? all.filter((b) => b.t < T) : all, at = (map, n) => Array.from({ length: n }, (_, i) => map.get(T - (n - 1 - i) * M5) ?? NaN);
    const x = tenOf(tenMeasures({ T, m5, m1, m15: kept?.M15?.candles, seconds: this.#seconds(T), interest: at(this.interest, TEN_NEEDS.interest), book: at(this.book, TEN.looks + 1) }));
    if (!x) return null;
    // (two digits: what the picture can show)
    return Object.freeze({ T, net: x.net, engines: Object.freeze(Object.fromEntries(TEN_KEYS.map((k) => [k, x.engines[k] && Object.freeze({ on: x.engines[k].on, lean: Math.round(100 * x.engines[k].lean) / 100 })]))) });
  }

  /** The finished minutes of the last quarter of an hour before the next close, out of the kept seconds; what the store no longer has, or never had, is asked for once. */
  #follow(T, now) {
    if (!this.seconds) return;
    const from = T - MINUTES * MIN, to = Math.floor(now / MIN) * MIN;
    for (const t of this.minutes.keys()) if (t < from) this.minutes.delete(t);
    let gap = null;
    for (let t = from; t < to; t += MIN) {
      if (this.minutes.has(t)) continue;
      const { bars, end } = this.seconds.run(t, t + MIN);
      if (end === t + MIN) this.#minute(t, secondsOf(bars)); else if (t < T) gap = [gap?.[0] ?? t, t + MIN];
    }
    if (gap && gap[1] + FINAL_MS <= now) this.#fill(gap, now);
  }

  #minute(t, x) { this.minutes.set(t, x); if (t < Math.floor(this.now() / M5) * M5) this.version++; }

  async #fill([from, to], now) {
    if (this.filling || now < this.fillDue || !this.ask) return;
    this.filling = true; this.fillDue = now + MIN;
    try {
      const rows = await this.ask(from, to);
      if (rows?.at(-1)?.t >= to - MIN) for (let t = from; t < to; t += MIN) if (!this.minutes.has(t)) this.#minute(t, secondsOf(rows.filter((r) => r.t >= t && r.t < t + MIN)));
      this.onChange();
    } catch { /* the exchange did not answer: again in a minute */ } finally { this.filling = false; }
  }

  /** The futures' numbers of the close T, asked for once. */
  async #futures(T, now) {
    if (!this.futures || this.asked === T || now < this.due) return;
    this.asked = T;
    const q = `symbol=${CONFIG.symbol}`, newest = Math.max(...this.interest.keys(), 0), missing = Math.round((T - newest) / M5), fresh = now < T + NOW_MS, ask = (path) => this.get([`${this.futures}${path}`], ASK_MS);
    const [past, open, book] = await Promise.allSettled([
      ask(`/futures/data/openInterestHist?${q}&period=5m&limit=${this.interest.size < TEN_NEEDS.interest - 1 || missing > FIRST ? FIRST : missing + OVERLAP}`),
      fresh ? ask(`/fapi/v1/openInterest?${q}`) : null, fresh ? ask(`/fapi/v1/depth?${q}&limit=1000`) : null]);
    const in_ = (x, f) => { try { if (x.status === 'fulfilled' && x.value) f(x.value); } catch { /* another form than expected: not known */ } };
    in_(open, (x) => { const v = Number(x.openInterest); if (v > 0) this.interest.set(T, v); });
    in_(past, (x) => { for (const r of x) { const t = Number(r.timestamp), v = Number(r.sumOpenInterest); if (t % M5 === 0 && t <= T && v > 0) this.interest.set(t, v); } });
    in_(book, (x) => { const v = bookLean(x); if (v !== null) this.book.set(T, Math.round(1e4 * v) / 1e4); });
    for (const t of this.interest.keys()) if (t <= T - (TEN_NEEDS.interest + OVERLAP) * M5) this.interest.delete(t);
    for (const t of this.book.keys()) if (t < T - TEN.looks * M5 || t > T) this.book.delete(t);
    this.store?.set({ form: FORM, book: [...this.book] });
    if ([past, open, book].some((x) => x.status === 'fulfilled' && x.value)) { this.failed = 0; this.due = 0; } else { this.failed++; this.due = now + Math.min(RETRY_MOST_MS, M5 * 2 ** (this.failed - 1)) - M5 / 2; }
    this.answered = T; this.version++;
    this.onChange();
  }
}
