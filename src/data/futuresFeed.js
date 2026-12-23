import { candleStart } from '../core/utils.js';
import { REST_TIMEOUT_MS } from './rest.js';

/*
 * The volume of Binance's BTCUSDT USD-M futures, for the volume engine alone (src/data/volumeFeed.js); no other engine reads it, and
 * nothing waits for it. Only volumes are taken from here, never a price.
 *  - At the start two requests: the newest 1000 M15 candles (what is normal for the hour) and 200 M5 candles.
 *  - Then one connection: the running M5 candle (its volume so far), whose last message is the finished candle. Three finished M5 candles
 *    are the exchange's own M15 candle, so nothing is asked for again: checked on 8,832 M15 candles of 2023 and 2026, to the last digit.
 *  - Only when a finished candle did not come by itself (the connection broke, the phone slept) is it asked for, with the few before it.
 * fapi.binance.com does not answer everywhere (451 in some places; the browser then only says that the request failed). It is then asked
 * again ever more seldom, and the volume engine reads spot alone and says so.
 */
const M5 = 300_000, M15 = 900_000;
export const FUTURES_REST = 'https://fapi.binance.com';
/** /market: where Binance serves the candles' streams since April 2026; the older address connects and stays silent. */
export const FUTURES_WS = 'wss://fstream.binance.com/market/ws';
export const FUTURES_SYMBOL = 'BTCUSDT';
/** Candles asked for at the start (the running one among them). */
export const FUTURES_FIRST = Object.freeze({ '15m': 1000, '5m': 200 });
/** A candle a request gives is final this long after its close; one the connection did not bring by FUTURES_LATE_MS is asked for. */
export const FUTURES_FINAL_MS = 1500, FUTURES_LATE_MS = 3000;
/** Candles we have asked for again with the missing ones; with more missing than this everything is read anew. */
export const FUTURES_OVERLAP = 3, FUTURES_MISSING = 150;
/** After a failed request, or a connection that ended: the wait, doubled each time up to the most (a rate limit: at least a minute). */
export const FUTURES_RETRY_MS = 10_000, FUTURES_RETRY_MOST_MS = 600_000, FUTURES_LIMITED_MS = 60_000;
export const FUTURES_REJOIN_MS = 1000, FUTURES_REJOIN_MOST_MS = 60_000;
/** A connection that says nothing for this long is made anew. */
export const FUTURES_SILENT_MS = 30_000;

/** Volumes come in thousandths of a coin: a sum of them has no more digits, and is the exchange's own number. */
const thousandths = (x) => Math.round(1000 * x) / 1000;
const volumeOf = (v, bv) => ({ v: thousandths(Number(v)), bv: thousandths(Number(bv)) });
const good = (x) => x.v >= 0 && x.bv >= 0;

/** The newest `limit` candles of an interval: [{ t, v, bv }, …], the oldest first. */
export async function futuresKlines(interval, limit) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), REST_TIMEOUT_MS);
  try {
    const res = await fetch(`${FUTURES_REST}/fapi/v1/klines?symbol=${FUTURES_SYMBOL}&interval=${interval}&limit=${limit}`, { signal: stop.signal, cache: 'no-store' });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { rateLimited: res.status === 429 || res.status === 418 });
    return (await res.json()).map((k) => ({ t: k[0], ...volumeOf(k[5], k[9]) }));
  } finally {
    clearTimeout(timer);
  }
}

export class FuturesFeed {
  /** now(): the market's clock (ms). klines, connect: the network (tests). onChange: a new finished candle. */
  constructor({ now, klines = futuresKlines, connect = (url) => new WebSocket(url), onChange = () => {} }) {
    Object.assign(this, { now, klines, connect, onChange });
    /** Finished candles without a hole between them: open time → { v, bv }; a new Map with every new candle, never changed. */
    this.five = new Map();
    this.high = new Map();
    /** The newest finished M5 candle's open time (null: none yet), and whether the very first answer is still to come. */
    this.last = null;
    this.loading = true;
    /** The running M5 candle so far: { t, v, bv, at (when it was so) } or null. */
    this.running = null;
    this.ask = { busy: false, due: 0, failed: 0, whole: false };
    this.line = { ws: null, due: 0, failed: 0, heard: 0 };
  }

  start() {
    this.tick();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  /** Once a second: asks for finished candles that are missing, and keeps the connection (once there is a history to go on from). */
  tick() {
    const now = this.now();
    const late = this.last == null || this.last < candleStart(now - FUTURES_LATE_MS, M5) - M5;
    if (late && !this.ask.busy && now >= this.ask.due) this.#load();
    const L = this.line;
    if (L.ws && now - L.heard > FUTURES_SILENT_MS) this.#dropped(L.ws);
    if (this.last != null && !L.ws && now >= L.due) this.#join();
  }

  async #load() {
    const A = this.ask;
    A.busy = true;
    try {
      const missing = this.last == null ? Infinity : (candleStart(this.now(), M5) - M5 - this.last) / M5, whole = A.whole || missing > FUTURES_MISSING;
      const [five, high] = await Promise.all(whole ? [this.klines('5m', FUTURES_FIRST['5m']), this.klines('15m', FUTURES_FIRST['15m'])]
        : [this.klines('5m', missing + FUTURES_OVERLAP + 1), null]);
      // finished: a newer candle is in the same answer (whatever our clock says) and its close is a moment ago
      const until = this.now() - FUTURES_FINAL_MS, done = (list, ms) => list.filter((b, i) => i < list.length - 1 && good(b) && b.t % ms === 0 && b.t + ms <= until);
      const F = this.#joined(whole ? new Map() : this.five, done(five, M5), M5), H = whole ? this.#joined(new Map(), done(high, M15), M15) : this.high;
      A.whole = !F || !H;
      if (A.whole) throw new Error('the candles do not join: everything is read anew');
      const last = [...F.keys()].at(-1), newer = this.last == null || last > this.last;
      this.#take(F, H, last);
      A.failed = 0;
      A.due = last < candleStart(until, M5) - M5 ? this.now() + FUTURES_RETRY_MS : 0; // the newest is not in the answer yet
      if (newer) this.onChange();
    } catch (e) {
      A.failed++;
      A.due = this.now() + Math.max(e?.rateLimited ? FUTURES_LIMITED_MS : 0, Math.min(FUTURES_RETRY_MOST_MS, FUTURES_RETRY_MS * 2 ** (A.failed - 1)));
    } finally {
      A.busy = false;
      if (this.loading) { this.loading = false; this.onChange(); }
    }
  }

  /** The kept candles (a Map) and newer ones as one Map without a hole: a candle an answer leaves out is one nobody traded in. null: they do not join. */
  #joined(kept, fresh, ms) {
    const out = new Map(kept);
    let last = kept.size ? [...kept.keys()].at(-1) : null;
    if (last != null && (!fresh.length || fresh[0].t > last + ms)) return null;
    for (const { t, v, bv } of fresh) {
      if (last != null && t <= last) continue;
      for (let q = last == null ? t : last + ms; q < t; q += ms) out.set(q, { v: 0, bv: 0 });
      out.set(t, { v, bv });
      last = t;
    }
    return out.size ? out : null;
  }

  /** New finished candles: M15's own list goes on with whole groups of three M5 candles, and as many are kept as the first answer gave. */
  #take(five, high, last) {
    const H = new Map(high), end = high.size ? [...high.keys()].at(-1) : null;
    for (let t = end + M15; end != null && t + M15 <= last + M5; t += M15) {
      const g = [0, 1, 2].map((k) => five.get(t + k * M5));
      if (!g.every(Boolean)) break;
      H.set(t, volumeOf(g[0].v + g[1].v + g[2].v, g[0].bv + g[1].bv + g[2].bv));
    }
    const newest = (map, keep) => (map.size > keep ? new Map([...map].slice(-keep)) : map);
    this.five = newest(five, FUTURES_FIRST['5m']);
    this.high = newest(H, FUTURES_FIRST['15m'] - 1);
    this.last = last;
  }

  #join() {
    const L = this.line;
    let ws;
    try { ws = this.connect(`${FUTURES_WS}/${FUTURES_SYMBOL.toLowerCase()}@kline_5m`); } catch { this.#later(); return; }
    L.ws = ws;
    L.heard = this.now();
    ws.onmessage = (e) => {
      if (ws !== L.ws) return;
      let k;
      try { k = JSON.parse(e.data)?.k; } catch { return; }
      if (k?.i !== '5m' || !Number.isInteger(k.t)) return;
      const x = volumeOf(k.v, k.V);
      if (!good(x)) return;
      L.heard = this.now();
      L.failed = 0;
      this.#heard(k.t, x, k.x === true);
    };
    ws.onclose = () => this.#dropped(ws);
    ws.onerror = () => { try { ws.close(); } catch { /* closed already */ } };
  }

  /** The running candle, or (final) the finished one: kept when it follows our newest; after a gap the missing ones are asked for (tick). */
  #heard(t, { v, bv }, final) {
    if (!final) { this.running = { t, v, bv, at: this.now() }; return; }
    this.running = null;
    if (t !== this.last + M5) return;
    this.#take(new Map(this.five).set(t, { v, bv }), this.high, t);
    Object.assign(this.ask, { due: 0, failed: 0 });
    this.onChange();
  }

  #dropped(ws) {
    if (ws !== this.line.ws) return;
    ws.onmessage = ws.onclose = ws.onerror = null;
    try { ws.close(); } catch { /* closed already */ }
    this.line.ws = null;
    this.running = null;
    this.#later();
  }

  #later() {
    const L = this.line;
    L.due = this.now() + Math.min(FUTURES_REJOIN_MOST_MS, FUTURES_REJOIN_MS * 2 ** L.failed);
    L.failed++;
  }
}
