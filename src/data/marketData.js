import { CONFIG, TIMEFRAMES, TIMEFRAME_ORDER } from '../config.js';
import * as rest from './rest.js';
import { MarketSocket } from './socket.js';
import { openCache } from '../store/db.js';
import { SecondStore, SECOND_RETAIN_MS } from '../store/secondStore.js';
import { TimeframeEngine } from './timeframeEngine.js';

/** A trade whose exchange time is this far ahead of our clock (ms) means the clock is behind. */
export const CLOCK_AHEAD_MS = 500;
/** A latency above this for CLOCK_BAD_MS in a row: the clock is checked again. */
export const CLOCK_SLOW_MS = 2500;
export const CLOCK_BAD_MS = 5000;
/** At most one clock check this often. */
export const CLOCK_MIN_GAP_MS = 30_000;

/**
 * The market feed of one symbol, for its timeframe (M5). It owns, exactly once:
 *  - ONE WebSocket: the aggTrade stream,
 *  - the server clock offset, trade de-duplication and gap detection,
 *  - the 1-second bar cache (IndexedDB).
 * Each timeframe has its own TimeframeEngine (session, sync); `engines[id]` is what the page reads.
 *
 * Coming back to the app: the socket reconnects at once, and the running candle is
 * rebuilt from the kept seconds, so only the seconds the page missed are downloaded
 * (a reload too: the recent seconds are kept).
 *
 * timeframes: the ids to run (default M5). exchange: the REST module (tests).
 * onChange: something changed (timer, sync); onData: a live message arrived (main.js draws
 * at once when the last drawing is old enough, so a phone that slows timers still updates).
 */
export class MarketDataManager {
  constructor({ timeframes = TIMEFRAME_ORDER, onChange, onData = () => {}, exchange = rest }) {
    this.onChange = onChange;
    this.onData = onData;
    this.rest = exchange;
    this.clockCheckedAt = -Infinity;
    this.clockBadSince = null;
    this.status = { connection: 'connecting', latency: null, lastTradeAt: 0, error: null, gaps: 0 };
    this.offset = 0;
    this.price = null;
    this.lastAggId = null;
    this.db = openCache();
    this.seconds = new SecondStore(this.db, (from, to) => this.rest.klineRange('1s', 1000, from, to));
    this.ready = Promise.resolve(); // start(): server clock and kept seconds loaded
    const tfs = TIMEFRAME_ORDER.filter((id) => timeframes.includes(id)).map((id) => TIMEFRAMES[id]);
    this.engines = Object.fromEntries(tfs.map((tf) => [tf.id, new TimeframeEngine(this, tf)]));
    this.socket = new MarketSocket({
      onOpen: () => {
        this.status.connection = 'live';
        this.lastAggId = null;
        this.seconds.broken();
        for (const e of this.list()) e.reset();
      },
      onClose: () => {
        this.status.connection = 'offline';
        this.seconds.broken();
        for (const e of this.list()) e.dropped();
        this.onChange();
      },
      onMessage: (stream, data) => { this.#message(stream, data); this.onData(); },
    });
  }

  list() { return Object.values(this.engines); }

  now() { return Date.now() + this.offset; }

  async start() {
    // the socket first: the engines sync as soon as the clock and the kept seconds are in
    this.ready = Promise.all([this.#syncClock(), this.seconds.load(Date.now() - SECOND_RETAIN_MS)]);
    this.socket.connect();
    await this.ready;
    const prune = () => this.seconds.prune(this.now());
    const save = () => this.seconds.flush();
    // back on the page: the socket at once, and the clock again (a phone's clock can drift while asleep)
    const wake = () => { this.socket.wake(); this.#syncClock(); this.#tick(); };
    prune();
    setInterval(() => this.#tick(), 1000);
    setInterval(save, 5000);
    setInterval(prune, 3_600_000);
    setInterval(() => this.#syncClock(), 600_000);
    globalThis.addEventListener?.('pagehide', save);
    globalThis.addEventListener?.('pageshow', wake);
    globalThis.addEventListener?.('online', wake);
    globalThis.document?.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') wake();
      else save();
    });
  }

  async #syncClock() {
    if (Date.now() - this.clockCheckedAt < 2000) return;
    this.clockCheckedAt = Date.now();
    try {
      const t0 = Date.now();
      const server = await this.rest.serverTime();
      this.offset = server - (t0 + Date.now()) / 2;
    } catch { /* keep the previous offset */ }
  }

  /**
   * The trade's exchange time against our clock: a trade from the future (our clock is
   * behind) or a delay that stays large means the clock is off: it is checked again at once.
   */
  #checkClock(raw) {
    const now = Date.now();
    const bad = raw < -CLOCK_AHEAD_MS || raw > CLOCK_SLOW_MS;
    if (!bad) { this.clockBadSince = null; return; }
    this.clockBadSince ??= now;
    const due = raw < -CLOCK_AHEAD_MS || now - this.clockBadSince >= CLOCK_BAD_MS;
    if (due && now - this.clockCheckedAt >= CLOCK_MIN_GAP_MS) {
      this.clockBadSince = null;
      this.#syncClock();
    }
  }

  #message(stream, d) {
    if (stream !== 'aggTrade') return;
    if (this.lastAggId != null) {
      if (d.a <= this.lastAggId) return; // duplicate
      if (d.a > this.lastAggId + 1) { // trades were missed: rebuild from the exchange
        this.status.gaps++;
        this.seconds.broken();
        for (const e of this.list()) e.reset();
      }
    }
    this.lastAggId = d.a;
    const trade = { price: +d.p, qty: +d.q, time: d.T, buyerIsMaker: d.m, count: d.l - d.f + 1 };
    this.seconds.trade(trade);
    this.price = trade.price;
    this.status.lastTradeAt = Date.now();
    const raw = this.now() - d.E;
    this.status.latency = Math.max(0, Math.round(raw));
    this.#checkClock(raw);
    for (const e of this.list()) e.ingest(trade);
  }

  #tick() {
    this.socket.checkAlive();
    for (const e of this.list()) e.tick();
    this.onChange();
  }

  isStale() {
    return this.status.connection !== 'live' || Date.now() - this.status.lastTradeAt > CONFIG.staleMs;
  }
}
