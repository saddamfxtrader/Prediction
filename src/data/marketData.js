import { CONFIG, TIMEFRAMES, TIMEFRAME_ORDER, START_TIMEFRAME, PREDICT } from '../config.js';
import { M5Predictor } from '../predict/predictor.js';
import * as rest from './rest.js';
import { MarketSocket } from './socket.js';
import { openCache } from '../store/db.js';
import { BookStore } from '../store/bookStore.js';
import { resolveOrder } from './tradeOrder.js';
import { parseDepth } from '../analyzers/liquidity.js';
import { TimeframeEngine } from './timeframeEngine.js';

/**
 * The shared market feed for every timeframe (H8, H4, H1, M15) of one symbol.
 * It owns what is the same for all of them, exactly once:
 *  - ONE combined WebSocket: aggTrade + kline_8h/4h/1h/15m + depth20 (not four connections),
 *  - the server clock offset, trade de-duplication and gap detection,
 *  - the 24-hour book cache (IndexedDB) and the high/low order cache,
 *  - a queue that runs the heavy background downloads (calibration, backfill) one at a time.
 * Each timeframe has its own TimeframeEngine (session, sync, calibration, history,
 * backfill); `engines[id]` is what a Dashboard reads.
 *
 * histories: { H1: HistoryStore, H4: …, … } — one store per timeframe to run.
 */
export class MarketDataManager {
  constructor({ histories, onChange }) {
    this.onChange = onChange;
    this.status = { connection: 'connecting', latency: null, lastTradeAt: 0, error: null, gaps: 0 };
    this.offset = 0;
    this.price = null;
    this.lastAggId = null;
    this.depth = null;
    this.db = openCache();
    this.books = new BookStore(this.db);
    this.orderCache = new Map(); // second -> high first? (checked with aggTrades)
    this.queue = Promise.resolve();
    const ids = TIMEFRAME_ORDER.filter((id) => histories[id]);
    this.engines = Object.fromEntries(ids.map((id) => [id, new TimeframeEngine(this, TIMEFRAMES[id], histories[id])]));
    this.byInterval = Object.fromEntries(ids.map((id) => [`kline_${TIMEFRAMES[id].interval}`, this.engines[id]]));
    // the 5-minute prediction rides on the M5 engine's data
    const m5 = this.engines[PREDICT.timeframe];
    this.predictor = m5 ? new M5Predictor({
      engine: m5, rest, db: this.db, serial: (job) => this.serial(job), now: () => this.now(),
      makeWorker: () => {
        try { return new Worker(new URL('../predict/fitWorker.js', import.meta.url), { type: 'module' }); } catch { return null; }
      },
    }) : null;
    if (m5) m5.observer = this.predictor;
    this.socket = new MarketSocket({
      intervals: ids.map((id) => TIMEFRAMES[id].interval),
      onOpen: () => {
        this.status.connection = 'live';
        this.lastAggId = null;
        for (const e of this.list()) e.reset();
      },
      onClose: () => {
        this.status.connection = 'offline';
        for (const e of this.list()) e.dropped();
        this.onChange();
      },
      onMessage: (stream, data) => this.#message(stream, data),
    });
  }

  list() { return Object.values(this.engines); }
  now() { return Date.now() + this.offset; }

  /** Runs heavy background downloads one after another, never in parallel. */
  serial(job) {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => {});
    return run;
  }

  async start() {
    await this.#syncClock();
    // cached bars: Close Estimate without waiting
    await Promise.all(this.list().map((e) => e.warmCalibration().catch(() => {})));
    this.socket.connect();
    // the traded timeframe (M5) first, so its Close Estimate is ready first
    const first = [...this.list()].sort((x, y) => (y.tf.id === START_TIMEFRAME) - (x.tf.id === START_TIMEFRAME));
    for (const e of first) this.serial(() => e.loadCalibration());
    // the 5-minute model: cached at once, refitted in a worker when older than refitHours
    if (this.predictor) {
      this.predictor.loadModel().finally(() => this.onChange());
      setInterval(() => this.predictor.loadModel().finally(() => this.onChange()), PREDICT.refitHours * 3_600_000);
    }
    this.books.prune(this.now());
    setInterval(() => this.#tick(), 1000);
    setInterval(() => this.books.flush(), 5000);
    setInterval(() => this.books.prune(this.now()), 3_600_000);
    globalThis.addEventListener?.('pagehide', () => this.books.flush());
    setInterval(() => { for (const e of this.list()) this.serial(() => e.loadCalibration()); }, 6 * 3_600_000);
    setInterval(() => this.#syncClock(), 600_000);
    globalThis.document?.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.socket.checkAlive(CONFIG.resumeReconnectMs); // fast resync after the background
        this.#tick();
      }
      else this.books.flush();
    });
  }

  async #syncClock() {
    try {
      const t0 = Date.now();
      const server = await rest.serverTime();
      this.offset = server - (t0 + Date.now()) / 2;
    } catch { /* keep the previous offset */ }
  }

  #message(stream, d) {
    if (stream === 'aggTrade') {
      if (this.lastAggId != null) {
        if (d.a <= this.lastAggId) return; // duplicate
        if (d.a > this.lastAggId + 1) {
          this.status.gaps++;
          this.lastAggId = d.a;
          for (const e of this.list()) { e.synced = false; e.sync(); }
        }
      }
      this.lastAggId = d.a;
      const trade = { price: +d.p, qty: +d.q, time: d.T, buyerIsMaker: d.m, count: d.l - d.f + 1 };
      this.price = trade.price;
      this.status.lastTradeAt = Date.now();
      this.status.latency = Math.max(0, Math.round(this.now() - d.E));
      for (const e of this.list()) e.ingest(trade);
    } else if (stream.startsWith('kline_')) {
      this.byInterval[stream]?.kline(d.k);
    } else if (stream === 'depth20') {
      const t = this.now();
      this.depth = parseDepth(d);
      if (!this.depth) return;
      this.books.add(t, this.depth); // kept 24 h, replayed after a reload — stored once for all timeframes
      for (const e of this.list()) e.book(this.depth, t);
    }
  }

  /** High/low order of the seconds where it matters (see tradeOrder.js); cache shared by all timeframes. */
  resolve(bars, open, tol, limit) {
    return resolveOrder(bars, open, tol, {
      cache: this.orderCache, limit,
      fetchTrades: (from, to) => rest.aggTrades(from, to),
    });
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
