import { CONFIG, TIMEFRAMES, TIMEFRAME_ORDER, DEFAULT_TIMEFRAME, LEVEL_SOURCES } from '../config.js';
import * as rest from './rest.js';
import { MarketSocket } from './socket.js';
import { openCache } from '../store/db.js';
import { BookStore } from '../store/bookStore.js';
import { SecondStore, SECOND_RETAIN_MS } from '../store/secondStore.js';
import { resolveOrder } from './tradeOrder.js';
import { parseDepth } from '../analyzers/liquidity.js';
import { TimeframeEngine } from './timeframeEngine.js';
import { DayContext } from './dayContext.js';
import { aggregateBars } from '../session/levels.js';
import { volumeProfile } from '../session/levelStrength.js';
import { FuturesFeed, futuresWanted, setFuturesWanted } from './futures.js';
import { diag } from '../core/diag.js';
import { removeStale } from '../store/calibrationCache.js';

/** A trade whose exchange time is this far ahead of our clock (ms) means the clock is behind. */
export const CLOCK_AHEAD_MS = 500;
/** A latency above this for CLOCK_BAD_MS in a row: the clock is checked again. */
export const CLOCK_SLOW_MS = 2500;
export const CLOCK_BAD_MS = 5000;
/** At most one clock check this often. */
export const CLOCK_MIN_GAP_MS = 30_000;

/**
 * The shared market feed for every timeframe (M15, M5, M1, and H8 / H4 / H1 as level sources only)
 * of one symbol.
 * It owns what is the same for all of them, exactly once:
 *  - ONE combined WebSocket: aggTrade + depth20 (not one per timeframe),
 *  - the server clock offset, trade de-duplication and gap detection,
 *  - the 8-hour book cache and 1-second bar cache (IndexedDB) and the high/low order cache,
 *  - a queue that runs the heavy background downloads (calibration) one at a time.
 * Each timeframe has its own TimeframeEngine (session, sync, calibration);
 * `engines[id]` is what a Dashboard reads.
 *
 * Coming back to the app: the socket reconnects at once, and the running candles are
 * rebuilt from the kept seconds, so only the seconds the page missed are downloaded
 * (a reload too: the seconds of the last 8 hours and the books of the last 15 minutes are kept).
 *
 * Also shared: the day's levels (DayContext: yesterday / today / sessions, today's VWAP,
 * the day / week / month opens), what every Levels list scores (levelMembers, levelBars,
 * levelProfile) and the optional perpetual futures flow (FuturesFeed, off unless the dashboard
 * switch is on).
 *
 * timeframes: the shown ids to run (default M15, M5, M1); levelSources: the level-only ids
 * (default H8, H4, H1). exchange: the REST module (tests).
 * onChange: something changed (timer, sync); onData: a live message arrived (main.js draws
 * at once when the last drawing is old enough, so a phone that slows timers still updates);
 * onTrade(trade, aggregateId): every new live trade (the M5 signal follows the price).
 */
export class MarketDataManager {
  constructor({ timeframes = TIMEFRAME_ORDER, levelSources = Object.keys(LEVEL_SOURCES), onChange, onData = () => {}, onTrade = () => {}, exchange = rest, futures = null }) {
    this.onChange = onChange;
    this.onData = onData;
    this.onTrade = onTrade;
    this.rest = exchange;
    this.day = new DayContext(exchange);
    this.futures = futures ?? new FuturesFeed({ onChange: () => this.onChange() });
    this.clockCheckedAt = -Infinity;
    this.clockBadSince = null;
    this.status = { connection: 'connecting', latency: null, lastTradeAt: 0, error: null, gaps: 0 };
    this.offset = 0;
    this.price = null;
    this.lastAggId = null;
    this.depth = null;
    this.db = openCache();
    this.books = new BookStore(this.db);
    this.seconds = new SecondStore(this.db, (from, to) => this.rest.klineRange('1s', 1000, from, to));
    this.ready = Promise.resolve(); // start(): server clock and kept seconds loaded
    this.orderCache = new Map(); // second -> high first? (checked with aggTrades)
    this.queue = Promise.resolve();
    // longest first (H8 … M1): the order the levels of a list are read in
    const tfs = [...Object.values(LEVEL_SOURCES).filter((t) => levelSources.includes(t.id)),
      ...TIMEFRAME_ORDER.filter((id) => timeframes.includes(id)).map((id) => TIMEFRAMES[id])].sort((a, b) => b.ms - a.ms);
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

  /** An engine finished a sync: the smaller timeframes learn its open (a level for them). */
  synced(engine) {
    for (const e of this.list()) if (e.tf.ms < engine.tf.ms) e.levelsChanged();
  }

  /** The dashboard's Futures switch. */
  setFutures(on) {
    setFuturesWanted(on);
    if (on) this.futures.start(); else this.futures.stop();
    this.onChange();
  }

  /** The day's levels, downloaded again every few minutes and at each new hour. */
  #refreshDay(force = false) {
    const now = this.now();
    const hourChanged = Math.floor(now / 3_600_000) !== Math.floor(this.day.fetchedAt / 3_600_000);
    if (!force && !hourChanged && now - this.day.fetchedAt < 5 * 60_000) return this.day.loading ?? Promise.resolve();
    const before = this.day.fetchedAt;
    return this.day.refresh(now, true).then(() => {
      if (this.day.fetchedAt !== before) for (const e of this.list()) e.levelsChanged();
    });
  }
  now() { return Date.now() + this.offset; }

  /**
   * Every level a Levels list scores at time t: the timeframes' at least minMs long (a list
   * reads its own timeframe and the larger ones, never a smaller one), the day's, week's and
   * month's.
   */
  levelMembers(t = this.now(), minMs = 0) {
    return [
      ...this.list().filter((e) => e.tf.ms >= minMs).flatMap((e) => e.ownLevels()),
      ...this.day.dashboardLevels(t, t),
      ...this.day.periodLevels(t),
    ];
  }

  /**
   * 5m bars of the last ~2 days for the levels' reactions: the downloaded ones, the newest
   * (still running when downloaded) rebuilt from the kept 1-second bars up to time t.
   */
  levelBars(t = this.now()) {
    const fives = this.day.fives;
    const last = fives[fives.length - 1]?.t;
    if (last == null) return [];
    const live = aggregateBars(this.seconds.run(last, t).bars, 300_000, last);
    return live.length ? [...fives.slice(0, -1), ...live] : fives;
  }

  /** Volume profile of the downloaded 5m bars (the levels' volume part), once per download. */
  levelProfile() {
    if (this.profileAt !== this.day.fetchedAt) {
      this.profileAt = this.day.fetchedAt;
      this.profile = volumeProfile(this.day.fives);
    }
    return this.profile;
  }

  /** Runs heavy background downloads one after another, never in parallel. */
  serial(job) {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => {});
    return run;
  }

  async start() {
    // the socket first: the engines sync as soon as the clock and the kept seconds are in
    // (and the day's levels, so the first candle watches them from its start)
    this.ready = Promise.all([this.#syncClock(), this.seconds.load(Date.now() - SECOND_RETAIN_MS)])
      .then(() => this.#refreshDay(true));
    // the Close Estimate caches of the removed H8 / H4 / H1 are deleted
    this.db.then((db) => removeStale(db)).catch(diag.caught('old caches'));
    this.socket.connect();
    if (futuresWanted()) this.futures.start();
    // cached bars: Close Estimate without waiting; then the new bars,
    // the default timeframe (M15) first, so its Close Estimate is ready as soon as before
    const calibrated = this.list().filter((e) => !e.tf.levelsOnly);
    const warm = Promise.all(calibrated.map((e) => e.warmCalibration().catch(diag.caught(`${e.tf.id} warm calibration`))));
    const first = [...calibrated].sort((x, y) => (y.tf.id === DEFAULT_TIMEFRAME) - (x.tf.id === DEFAULT_TIMEFRAME));
    warm.then(() => { for (const e of first) this.serial(() => e.loadCalibration()); });
    await this.ready;
    const prune = () => { this.books.prune(this.now()); this.seconds.prune(this.now()); this.futures.prune(this.now()); };
    const save = () => { this.books.flush(); this.seconds.flush(); };
    // back on the page: the socket at once, and the clock again (a phone's clock can drift while asleep)
    const wake = () => { this.socket.wake(); this.futures.wake(); this.#syncClock(); this.#tick(); };
    prune();
    setInterval(() => this.#tick(), 1000);
    setInterval(save, 5000);
    setInterval(prune, 3_600_000);
    setInterval(() => { for (const e of calibrated) this.serial(() => e.loadCalibration()); }, 6 * 3_600_000);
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
      const offset = server - (t0 + Date.now()) / 2;
      if (Math.abs(offset - this.offset) > 1000) diag.log('info', `clock moved ${Math.round(offset - this.offset)} ms`);
      this.offset = offset;
      diag.gauge('clockOffset', Math.round(offset));
    } catch (e) {
      diag.log('warn', `clock: ${e.message}`); // keep the previous offset
    }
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
      diag.log('info', `clock check: trade delay ${Math.round(raw)} ms`);
      this.clockBadSince = null;
      this.#syncClock();
    }
  }

  #message(stream, d) {
    if (stream === 'aggTrade') {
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
      this.day.trade(trade);
      this.price = trade.price;
      this.status.lastTradeAt = Date.now();
      const raw = this.now() - d.E;
      this.status.latency = Math.max(0, Math.round(raw));
      this.#checkClock(raw);
      for (const e of this.list()) e.ingest(trade);
      this.onTrade(trade, d.a); // the M5 signal follows the price (src/signal/signalFeed.js)
    } else if (stream === 'depth20') {
      const t = this.now();
      const depth = parseDepth(d);
      if (!depth) return;
      // the same book again (same lastUpdateId) is not a new book
      if (depth.id != null && depth.id === this.depth?.id) return;
      this.depth = depth;
      this.books.add(t, this.depth); // kept 15 min (M15), replayed after a reload — stored once for all timeframes
      for (const e of this.list()) e.book(this.depth, t);
    }
  }

  /** High/low order of the seconds where it matters (see tradeOrder.js); cache shared by all timeframes. */
  async resolve(bars, open, tol, limit) {
    const known = this.orderCache.size;
    await resolveOrder(bars, open, tol, {
      cache: this.orderCache, limit,
      fetchTrades: (from, to) => this.rest.aggTrades(from, to),
    });
    // the kept seconds remember it too, so a reload does not ask again
    if (this.orderCache.size > known) this.seconds.save(bars.filter((b) => b.hFirst != null && this.orderCache.has(b.t)));
  }

  #tick() {
    this.socket.checkAlive();
    this.futures.checkAlive();
    for (const e of this.list()) e.tick();
    this.#refreshDay();
    diag.gauge('latency', this.status.latency);
    this.onChange();
  }

  isStale() {
    return this.status.connection !== 'live' || Date.now() - this.status.lastTradeAt > CONFIG.staleMs;
  }
}
