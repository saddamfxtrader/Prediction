import { SecondBarBuilder } from './barBuilder.js';
import { CandleSession, replay } from '../session/candleSession.js';
import { buildContext, tolerances } from '../session/context.js';
import { sameHourVolume, aggregateBars, levelLadder } from '../session/levels.js';
import * as calCache from '../store/calibrationCache.js';
import { buildSamples, backtest, samplesBefore } from '../engine/probability.js';
import { candleStart, secondStart } from '../core/utils.js';
import { TIMEFRAME_ORDER } from '../config.js';
import { diag } from '../core/diag.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The next candle's context is downloaded this long before the close (ঘ৩), staggered per timeframe. */
export const PREFETCH_MS = 60_000;

/**
 * Keeps one correct CandleSession of ONE timeframe alive (H8, H4, H1 or M15).
 * The shared feed (MarketDataManager) owns the single WebSocket, the clock, the book
 * cache and the trade de-duplication; it hands every trade and book to each engine.
 *  sync()  = rebuild the running candle from the kept 1-second bars (exchange 1s
 *            klines only for the seconds missing there) and the 8-hour book cache, then
 *            continue from the buffered live trades (used at start, after
 *            gaps/reconnects and at every new candle). The candle's context is
 *            downloaded once per candle, so a reconnect does not ask for it again.
 *  At a new candle nothing is downloaded: the context was fetched in the last minute of
 *  the old candle and its newest bars are completed from the kept 1-second bars, and the
 *  new candle's first trades are all in the buffer (the stream was continuous).
 * Each engine also keeps its own calibration (Close Estimate) and its bars' volume (the
 * same-hour volume baseline). Finished candles are not kept: a new candle starts a new
 * session and the old one is dropped.
 *
 * The Dashboard reads it like the old single manager: status, session, price, now(),
 * isStale(), calibration; and levels() for its Levels list.
 */
export class TimeframeEngine {
  constructor(feed, tf) {
    this.feed = feed;
    this.tf = tf;
    this.session = null;
    this.builder = new SecondBarBuilder((bar) => this.session?.addBar(bar));
    this.synced = false;
    this.error = null;
    this.buffer = [];
    this.bufStart = Infinity; // first second whose trades are all in the buffer
    this.ctx = null;          // context of the running candle
    this.pre = null;          // the next candle's context bars, downloaded before its open
    this.samples = null;
    this.calBars = null;      // calibration bars { t, o, c, v }: the same-hour volume baseline
    this.backtest = null;
    this.calibration = 'loading';
    this.syncing = false;
  }

  /** Feed status with this timeframe's own sync state. */
  get status() {
    const s = this.feed.status;
    return { ...s, synced: this.synced, error: this.error ?? s.error };
  }

  get price() { return this.feed.price; }
  now() { return this.feed.now(); }
  isStale() { return this.feed.isStale(); }
  onChange() { this.feed.onChange(); }
  start(t) { return candleStart(t, this.tf.ms); }

  /** Socket (re)opened or trades missed: the buffered trades are not continuous any more. */
  reset() { this.buffer = []; this.bufStart = Infinity; this.sync(); }

  /** Socket closed. */
  dropped() { this.synced = false; }

  /** A live trade, already de-duplicated by the feed. */
  ingest(trade) {
    if (this.syncing || !this.synced) {
      this.#buffer(trade);
      return;
    }
    if (this.start(trade.time) > this.session.openTime) {
      // a new candle while the stream is continuous: every trade of it is in the buffer
      const fresh = !this.buffer.length;
      this.#buffer(trade);
      if (fresh) this.bufStart = this.start(trade.time);
      this.sync();
      return;
    }
    const late = this.builder.late;
    this.builder.addTrade(trade);
    if (this.builder.late > late) { this.feed.status.gaps++; this.sync(); } // a closed second missed a trade
  }

  /** Trades of the first buffered second may have come before the buffer: only later seconds are whole. */
  #buffer(trade) {
    if (!this.buffer.length) this.bufStart = secondStart(trade.time) + 1000;
    this.buffer.push(trade);
    if (this.buffer.length > 200_000) {
      this.buffer.splice(0, 50_000);
      this.bufStart = secondStart(this.buffer[0].time) + 1000;
    }
  }

  async #firstTrade(timeoutMs = 15_000) {
    for (const end = Date.now() + timeoutMs; !this.buffer.length;) {
      if (Date.now() > end) throw new Error('Waiting for live trades');
      await sleep(100);
    }
  }

  /** A live depth20 book (parsed), received at time t. */
  book(depth, t) { if (!this.syncing) this.session?.addBook(depth, t); }

  /** Context bars for a candle opening at openTime. */
  async #contextBars(openTime) {
    const { tf } = this;
    const { rest } = this.feed;
    const cal = tf.calibration;
    const [candles, minutes, blocks, ranges] = await Promise.all([
      rest.klines(tf.interval, { limit: tf.contextCandles }),
      rest.klines('1m', { endTime: openTime - 1, limit: tf.contextMinutes + 1 }),
      rest.klines(cal.interval, { endTime: openTime - 1, limit: Math.min(1000, cal.lookback + 1) }),
      tf.rangeInterval === cal.interval ? null : rest.klines(tf.rangeInterval, { endTime: openTime - 1, limit: 49 }),
    ]);
    return { candles, minutes, blocks, ranges: ranges ?? blocks };
  }

  /**
   * Context bars downloaded before the open, completed from the kept 1-second bars: every
   * bar that was still running at the download is rebuilt locally. null when the kept
   * seconds do not cover the old candle up to the open (then the exchange is asked).
   */
  #prefetched(openTime) {
    const pre = this.pre;
    if (pre?.openTime !== openTime || !pre.bars) return null;
    const { tf } = this;
    const prevOpen = openTime - tf.ms;
    const run = this.feed.seconds.run(prevOpen, openTime);
    if (run.end < openTime) return null;
    const steps = { candles: tf.ms, minutes: 60_000, blocks: tf.calibration.blockMs, ranges: tf.windows.long * 1000 };
    const out = {};
    for (const [name, step] of Object.entries(steps)) {
      const cut = Math.floor(pre.at / step) * step;
      out[name] = [...pre.bars[name].filter((b) => b.t < cut), ...aggregateBars(run.bars, step, cut)];
    }
    return out;
  }

  /** Downloads the next candle's context bars during the last minute of this one. */
  async #prefetch(openTime) {
    this.pre = { openTime, at: this.now(), bars: null };
    try {
      const bars = await this.#contextBars(openTime);
      if (this.pre?.openTime === openTime) this.pre.bars = bars;
    } catch (e) {
      diag.log('warn', `${this.tf.id} prefetch: ${e.message}`);
    }
  }

  /** Context and official open of the candle opening at openTime: downloaded once per candle. */
  async #context(openTime) {
    if (this.ctx?.openTime === openTime) return this.ctx;
    const { tf } = this;
    const local = this.#prefetched(openTime);
    const bars = local ?? await this.#contextBars(openTime);
    let official = bars.candles.find((b) => b.t === openTime);
    if (!official && !local) official = (await this.feed.rest.klines(tf.interval, { startTime: openTime, limit: 1 }))[0];
    const context = buildContext({ openTime, ...bars }, tf);
    this.#addBaseline(context, openTime);
    context.levels = [...context.levels, ...this.feed.day.levels(openTime), ...this.#largerOpens()];
    const ctx = { openTime, context, open: official?.t === openTime ? official.o : null, local: !!local };
    if (ctx.open != null || ctx.local) this.ctx = ctx;
    if (local) this.pre = null;
    return ctx;
  }

  /**
   * The volume the "heavy", "spike" and "pace" cards compare with: the median minute volume
   * of the last minutes before the open, or of the same hours on the last 14 days when that
   * is larger (the New York open is not "all heavy" after a quiet Asian hour).
   */
  #addBaseline(context, openTime) {
    const { tf } = this;
    const recent = context.medianMinuteVol;
    const sameHour = sameHourVolume(this.calBars, openTime, { sec: tf.sec, blockMs: tf.calibration.blockMs });
    const useSame = sameHour != null && !(recent >= sameHour);
    context.volumeBase = { recent, sameHour, minutes: tf.contextMinutes, used: useSame ? 'sameHour' : 'recent' };
    if (useSame) context.medianMinuteVol = sameHour;
  }

  /** The running opens of the larger timeframes: levels for this one. */
  #largerOpens() {
    return this.feed.list()
      .filter((e) => e.tf.ms > this.tf.ms && e.session && e.synced)
      .map((e) => ({ price: e.session.open, label: `${e.tf.label} Open`, kind: 'htf' }));
  }

  /** A larger timeframe or the day's levels became known after this candle opened. */
  levelsChanged() {
    const s = this.session;
    if (!s) return;
    s.addLevels([...this.feed.day.levels(s.openTime), ...this.#largerOpens()]);
  }

  /** Everything needed to start the candle opening at openTime. */
  async #prepare(openTime) {
    const { tf, feed } = this;
    const endTime = openTime + tf.ms;
    // the context (once per candle) while the first live trades arrive
    const [{ context, open: official }] = await Promise.all([this.#context(openTime), this.#firstTrade()]);
    // every trade from bufStart on is buffered: the seconds before it are kept or downloaded
    await feed.seconds.fill(openTime, Math.min(this.bufStart, endTime), () => this.now());
    let { bars: seconds } = feed.seconds.run(openTime, endTime);
    const firstTrade = this.bufStart <= openTime ? this.buffer.find((t) => this.start(t.time) === openTime) : null;
    const open = official ?? seconds[0]?.o ?? firstTrade?.price;
    if (open == null) throw new Error('Waiting for the first trade of the new candle');

    await feed.resolve(seconds, open, tolerances(open, context.atr, tf), 30);
    // every book this page or an earlier one saw in this candle, in time order
    const books = await feed.books.between(openTime, endTime);
    // live seconds kept meanwhile count too; then a hole before the buffer would invent seconds
    const run = feed.seconds.run(openTime, endTime);
    if (run.end < Math.min(this.bufStart, endTime)) {
      const e = new Error('Exchange 1s data not ready yet');
      e.retryMs = 1000;
      throw e;
    }
    seconds = run.bars;
    return { context, open, seconds, books, runEnd: run.end };
  }

  /** Starts the session from the prepared data and continues with the buffered trades. */
  #begin(openTime, { context, open, seconds, books, runEnd }) {
    const session = new CandleSession(openTime, open, context, this.#samplesFor(openTime), this.tf);
    replay(session, seconds, books);
    this.session = session;
    const last = seconds[seconds.length - 1];
    const pending = this.buffer.filter((t) => this.start(t.time) >= openTime);
    this.builder.reset(runEnd, last ? last.c : open);
    this.buffer = [];
    for (const trade of pending) this.builder.addTrade(trade);
    this.feed.price ??= session.current;
  }

  async sync() {
    if (this.syncing) { this.resyncWanted = true; return; }
    clearTimeout(this.retryTimer);
    this.syncing = true;
    this.resyncWanted = false;
    this.synced = false;
    this.onChange();
    const began = Date.now();
    try {
      await this.feed.ready; // server clock, and the seconds kept by earlier pages
      const openTime = this.start(this.now());
      this.#begin(openTime, await this.#prepare(openTime));
      this.synced = true;
      this.error = null;
      diag.log('info', `${this.tf.id} synced in ${Date.now() - began} ms${this.ctx?.local ? ' (prefetched)' : ''}`);
      this.feed.synced?.(this);
    } catch (e) {
      this.error = e.message;
      diag.log('warn', `${this.tf.id} sync: ${e.message}`);
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.sync(), e.rateLimited ? 60_000 : e.retryMs ?? 5000);
    } finally {
      this.syncing = false;
      this.onChange();
      if (this.resyncWanted) setTimeout(() => this.sync(), 1000);
    }
  }

  /** Calibration of candles before openTime only, so a candle never sees its own outcome. */
  #samplesFor(openTime) {
    let src, out = null;
    return () => {
      if (this.samples !== src) { src = this.samples; out = samplesBefore(src, openTime); }
      return out;
    };
  }

  #useCalibration(rows) {
    this.calBars = calCache.unpackBars(rows);
    this.samples = buildSamples(this.calBars, undefined, this.tf);
    this.backtest = backtest(this.samples, this.tf);
    this.calibration = 'ready';
  }

  /** Cached calibration bars, used at once (they lack at most the last 24 h). */
  async warmCalibration() {
    const log = diag.caught(`${this.tf.id} calibration cache`);
    const cached = await calCache.readCache(await this.feed.db, this.tf.calibration.cacheKey, log);
    if (cached?.bars.length) this.#useCalibration(cached.bars);
  }

  /** New bars only; the last 3 days again once a day; everything once a week. */
  async loadCalibration() {
    const cal = this.tf.calibration;
    try {
      const now = this.now();
      const end = this.start(now);
      const from = end - cal.days * 86_400_000;
      const db = await this.feed.db;
      const log = diag.caught(`${this.tf.id} calibration cache`);
      const cached = await calCache.readCache(db, cal.cacheKey, log);
      const p = calCache.plan(cached, now, from, end, { step: cal.blockMs, lookback: cal.lookback });
      const fresh = p.start < p.end ? await this.feed.rest.klineRange(cal.interval, cal.blockMs, p.start, p.end) : [];
      const rows = calCache.merge(p.full ? [] : cached.bars, fresh, from, end);
      const recentAt = p.full || p.recent ? now : cached.recentAt ?? cached.fullAt;
      await calCache.writeCache(db, { fullAt: p.full ? now : cached.fullAt, recentAt, bars: rows }, cal.cacheKey, log);
      this.#useCalibration(rows);
    } catch (e) {
      diag.log('warn', `${this.tf.id} calibration: ${e.message}`);
      if (this.calibration !== 'ready') this.calibration = 'failed';
      setTimeout(() => this.feed.serial(() => this.loadCalibration()), 60_000);
    }
    this.onChange();
  }

  /** The dashboard's Levels list at the live price (snapshot s): this candle, the context, the day. */
  levels(s) {
    const session = this.session;
    if (!session || !s) return [];
    const list = [
      { price: s.open, label: 'Open', kind: 'candle' },
      { price: s.high, label: 'High', kind: 'candle' },
      { price: s.low, label: 'Low', kind: 'candle' },
      { price: session.context.prevHigh, label: `Prev ${this.tf.label} High`, kind: 'prev' },
      { price: session.context.prevLow, label: `Prev ${this.tf.label} Low`, kind: 'prev' },
      { price: s.vwap?.vwap, label: 'VWAP', kind: 'candle' },
      { price: s.vwap?.vah, label: 'VAH', kind: 'candle' },
      { price: s.vwap?.val, label: 'VAL', kind: 'candle' },
      ...session.levels,
      ...this.feed.day.dashboardLevels(this.now(), session.openTime).filter((l) => l.live),
    ];
    for (const e of this.feed.list()) {
      if (e.tf.ms <= this.tf.ms || !e.session || !e.synced) continue;
      const v = e.session.vwap.levels();
      list.push({ price: v.vwap, label: `${e.tf.label} VWAP`, kind: 'htf' },
        { price: v.vah, label: `${e.tf.label} VAH`, kind: 'htf' }, { price: v.val, label: `${e.tf.label} VAL`, kind: 'htf' });
    }
    return levelLadder(list, s.current, session.tol.touchTol);
  }

  /** Once a second. */
  tick() {
    if (!this.synced || this.syncing) return;
    const now = this.now();
    if (this.start(now - 2000) > this.session.openTime) { this.sync(); return; }
    this.builder.flush(now);
    const next = this.session.openTime + this.tf.ms;
    const lead = PREFETCH_MS - 5000 * Math.max(0, TIMEFRAME_ORDER.indexOf(this.tf.id));
    if (next - now <= lead && next - now > 3000 && this.pre?.openTime !== next) this.#prefetch(next);
  }
}
