import { SecondBarBuilder } from './barBuilder.js';
import { CandleSession, replay } from '../session/candleSession.js';
import { buildContext, tolerances } from '../session/context.js';
import * as calCache from '../store/calibrationCache.js';
import { buildSamples, backtest, samplesBefore } from '../engine/probability.js';
import { candleStart, secondStart } from '../core/utils.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Keeps one correct CandleSession of ONE timeframe alive (H8, H4, H1 or M15).
 * The shared feed (MarketDataManager) owns the single WebSocket, the clock, the book
 * cache and the trade de-duplication; it hands every trade and book to each engine.
 *  sync()  = rebuild the running candle from the kept 1-second bars (exchange 1s
 *            klines only for the seconds missing there) and the 8-hour book cache, then
 *            continue from the buffered live trades (used at start, after
 *            gaps/reconnects and at every new candle). The candle's context is
 *            downloaded once per candle, so a reconnect does not ask for it again.
 * Each engine also keeps its own calibration (Close Estimate). Finished candles are
 * not kept: a new candle starts a new session and the old one is dropped.
 *
 * The Dashboard reads it like the old single manager: status, session, price, now(),
 * isStale(), calibration.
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
    this.samples = null;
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
      this.#buffer(trade);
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

  /** Context and official open of the candle opening at openTime: downloaded once per candle. */
  async #context(openTime) {
    if (this.ctx?.openTime === openTime) return this.ctx;
    const { tf } = this;
    const bars = await this.#contextBars(openTime);
    let official = bars.candles.find((b) => b.t === openTime);
    if (!official) official = (await this.feed.rest.klines(tf.interval, { startTime: openTime, limit: 1 }))[0];
    const ctx = { openTime, context: buildContext({ openTime, ...bars }, tf), open: official?.t === openTime ? official.o : null };
    if (ctx.open != null) this.ctx = ctx;
    return ctx;
  }

  async sync() {
    if (this.syncing) { this.resyncWanted = true; return; }
    const { tf, feed } = this;
    clearTimeout(this.retryTimer);
    this.syncing = true;
    this.resyncWanted = false;
    this.synced = false;
    this.onChange();
    let retryMs = 5000;
    try {
      await feed.ready; // server clock, and the seconds kept by earlier pages
      const openTime = this.start(this.now());
      const endTime = openTime + tf.ms;
      // the context (once per candle) while the first live trades arrive
      const [{ context, open: official }] = await Promise.all([this.#context(openTime), this.#firstTrade()]);
      // every trade from bufStart on is buffered: the seconds before it are kept or downloaded
      await feed.seconds.fill(openTime, Math.min(this.bufStart, endTime), () => this.now());
      let { bars: seconds } = feed.seconds.run(openTime, endTime);
      const open = official ?? seconds[0]?.o;
      if (open == null) throw new Error('Waiting for the first trade of the new candle');

      await feed.resolve(seconds, open, tolerances(open, context.atr, tf), 30);
      // every book this page or an earlier one saw in this candle, in time order
      const books = await feed.books.between(openTime, endTime);
      // live seconds kept meanwhile count too; then a hole before the buffer would invent seconds
      const run = feed.seconds.run(openTime, endTime);
      if (run.end < Math.min(this.bufStart, endTime)) {
        retryMs = 1000;
        throw new Error('Exchange 1s data not ready yet');
      }
      seconds = run.bars;
      const session = new CandleSession(openTime, open, context, this.#samplesFor(openTime), tf);
      replay(session, seconds, books);
      this.session = session;

      const last = seconds[seconds.length - 1];
      const pending = this.buffer.filter((t) => this.start(t.time) >= openTime);
      this.builder.reset(run.end, last ? last.c : open);
      this.buffer = [];
      for (const trade of pending) this.builder.addTrade(trade);
      feed.price ??= session.current;
      this.synced = true;
      this.error = null;
    } catch (e) {
      this.error = e.message;
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.sync(), e.rateLimited ? 60_000 : retryMs);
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
    this.samples = buildSamples(calCache.unpackBars(rows), undefined, this.tf);
    this.backtest = backtest(this.samples, this.tf);
    this.calibration = 'ready';
  }

  /** Cached calibration bars, used at once (they lack at most the last 24 h). */
  async warmCalibration() {
    const cached = await calCache.readCache(await this.feed.db, this.tf.calibration.cacheKey);
    if (cached?.bars.length) this.#useCalibration(cached.bars);
  }

  /** New bars only, or everything when the cache is older than 24 hours. */
  async loadCalibration() {
    const cal = this.tf.calibration;
    try {
      const now = this.now();
      const end = this.start(now);
      const from = end - cal.days * 86_400_000;
      const db = await this.feed.db;
      const cached = await calCache.readCache(db, cal.cacheKey);
      const p = calCache.plan(cached, now, from, end, { step: cal.blockMs, lookback: cal.lookback });
      const fresh = p.start < p.end ? await this.feed.rest.klineRange(cal.interval, cal.blockMs, p.start, p.end) : [];
      const rows = calCache.merge(p.full ? [] : cached.bars, fresh, from, end);
      await calCache.writeCache(db, { fullAt: p.full ? now : cached.fullAt, bars: rows }, cal.cacheKey);
      this.#useCalibration(rows);
    } catch {
      if (this.calibration !== 'ready') this.calibration = 'failed';
      setTimeout(() => this.feed.serial(() => this.loadCalibration()), 60_000);
    }
    this.onChange();
  }

  /** Once a second. */
  tick() {
    if (this.synced && !this.syncing) {
      if (this.start(this.now() - 2000) > this.session.openTime) this.sync();
      else this.builder.flush(this.now());
    }
  }
}
