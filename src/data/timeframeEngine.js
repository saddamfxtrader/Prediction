import * as rest from './rest.js';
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
 *  sync()  = rebuild the running candle from exchange 1s klines and the 8-hour
 *            book cache, then continue from the buffered live trades (used at start,
 *            after gaps/reconnects and at every new candle).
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

  /** Socket (re)opened: start from scratch. */
  reset() { this.buffer = []; this.sync(); }

  /** Socket closed. */
  dropped() { this.synced = false; }

  /** A live trade, already de-duplicated by the feed. */
  ingest(trade) {
    if (this.syncing || !this.synced) {
      this.buffer.push(trade);
      if (this.buffer.length > 200_000) this.buffer.splice(0, 50_000);
      return;
    }
    if (this.start(trade.time) > this.session.openTime) {
      this.buffer.push(trade);
      this.sync();
      return;
    }
    const late = this.builder.late;
    this.builder.addTrade(trade);
    if (this.builder.late > late) { this.feed.status.gaps++; this.sync(); } // a closed second missed a trade
  }

  /** A live depth20 book (parsed), received at time t. */
  book(depth, t) { if (!this.syncing) this.session?.addBook(depth, t); }

  /** Context bars for a candle opening at openTime. */
  async #contextBars(openTime) {
    const { tf } = this;
    const cal = tf.calibration;
    const [candles, minutes, blocks, ranges] = await Promise.all([
      rest.klines(tf.interval, { limit: tf.contextCandles }),
      rest.klines('1m', { endTime: openTime - 1, limit: tf.contextMinutes + 1 }),
      rest.klines(cal.interval, { endTime: openTime - 1, limit: Math.min(1000, cal.lookback + 1) }),
      tf.rangeInterval === cal.interval ? null : rest.klines(tf.rangeInterval, { endTime: openTime - 1, limit: 49 }),
    ]);
    return { candles, minutes, blocks, ranges: ranges ?? blocks };
  }

  async sync() {
    if (this.syncing) { this.resyncWanted = true; return; }
    const { tf } = this;
    this.syncing = true;
    this.resyncWanted = false;
    this.synced = false;
    this.onChange();
    try {
      const now = this.now();
      const openTime = this.start(now);
      // Let the live buffer overlap the REST download so no second is lost.
      await sleep(3000);
      const bars = await this.#contextBars(openTime);
      const context = buildContext({ openTime, ...bars }, tf);
      const cutoff = Math.max(openTime, secondStart(this.now()) - 2000);
      const seconds = cutoff > openTime ? await rest.klineRange('1s', 1000, openTime, cutoff) : [];
      let official = bars.candles.find((b) => b.t === openTime);
      if (!official) official = (await rest.klines(tf.interval, { startTime: openTime, limit: 1 }))[0];
      const open = official?.t === openTime ? official.o : seconds[0]?.o;
      if (open == null) throw new Error('Waiting for the first trade of the new candle');

      const last = seconds[seconds.length - 1];
      const covered = last ? last.t + 1000 : openTime;
      const pending = this.buffer.filter((t) => this.start(t.time) >= openTime);
      // REST stopped short of the cutoff and the live buffer starts later: seconds would be invented
      if (covered < cutoff && pending.length && secondStart(pending[0].time) > covered) {
        throw new Error('Exchange 1s data not ready yet');
      }

      await this.feed.resolve(seconds, open, tolerances(open, context.atr, tf), 30);
      const session = new CandleSession(openTime, open, context, this.#samplesFor(openTime), tf);
      // every book this page or an earlier one saw in this candle, in time order
      replay(session, seconds, await this.feed.books.between(openTime, openTime + tf.ms));
      this.session = session;

      this.builder.reset(covered, last ? last.c : open);
      this.buffer = [];
      for (const trade of pending) this.builder.addTrade(trade);
      this.feed.price ??= session.current;
      this.synced = true;
      this.error = null;
    } catch (e) {
      this.error = e.message;
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.sync(), e.rateLimited ? 60_000 : 5000);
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
      const fresh = p.start < p.end ? await rest.klineRange(cal.interval, cal.blockMs, p.start, p.end) : [];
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
