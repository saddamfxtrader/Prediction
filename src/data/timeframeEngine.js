import { SecondBarBuilder, aggregateBars } from './barBuilder.js';
import { CandleSession, replay } from '../session/candleSession.js';
import { buildContext } from '../session/context.js';
import { volatilityHistory } from '../analyzers/volatility.js';
import { rsiHistory } from '../analyzers/rsi.js';
import { trendlineHistory } from '../analyzers/trendlines.js';
import { doubleHistory } from '../analyzers/doubles.js';
import { hsHistory } from '../analyzers/headShoulders.js';
import { flagHistory } from '../analyzers/flags.js';
import { tripleHistory } from '../analyzers/triples.js';
import { triangleHistory } from '../analyzers/triangles.js';
import { pennantHistory } from '../analyzers/pennants.js';
import { engulfHistory } from '../analyzers/engulfing.js';
import { candleHistory } from '../analyzers/candlePatterns.js';
import { candleStart, secondStart } from '../core/utils.js';
import { CHART_CANDLES } from '../config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The next candle's context is downloaded this long before the close (at most in its last quarter). */
export const PREFETCH_MS = 60_000;

/**
 * Keeps one correct CandleSession of ONE timeframe (M5) alive.
 * The shared feed (MarketDataManager) owns the single WebSocket, the clock and the trade
 * de-duplication; it hands every trade to each engine.
 *  sync()  = rebuild the running candle from the kept 1-second bars (exchange 1s
 *            klines only for the seconds missing there), then
 *            continue from the buffered live trades (used at start, after
 *            gaps/reconnects and at every new candle). The candle's context is
 *            downloaded once per candle, so a reconnect does not ask for it again.
 *  At a new candle nothing is downloaded: the context was fetched in the last minute of
 *  the old candle and its newest bars are completed from the kept 1-second bars, and the
 *  new candle's first trades are all in the buffer (the stream was continuous).
 * Finished candles are not kept: a new candle starts a new session and the old one is dropped.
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

  /**
   * Context bars for a candle opening at openTime, one request: this timeframe's newest
   * candles (the E / I structure and the chart; the running one too when it has opened).
   */
  async #contextBars() {
    const { tf } = this;
    return { candles: await this.feed.rest.klines(tf.interval, { limit: tf.structureCandles }) };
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
    const run = this.feed.seconds.run(openTime - tf.ms, openTime);
    if (run.end < openTime) return null;
    const cut = Math.floor(pre.at / tf.ms) * tf.ms;
    return { candles: [...pre.bars.candles.filter((b) => b.t < cut), ...aggregateBars(run.bars, tf.ms, cut)] };
  }

  /** Downloads the next candle's context bars during the last minute of this one. */
  async #prefetch(openTime) {
    this.pre = { openTime, at: this.now(), bars: null };
    try {
      const bars = await this.#contextBars();
      if (this.pre?.openTime === openTime) this.pre.bars = bars;
    } catch { /* asked again at the open */ }
  }

  /** Context and official open of the candle opening at openTime: downloaded once per candle. */
  async #context(openTime) {
    if (this.ctx?.openTime === openTime) return this.ctx;
    const { tf } = this;
    const local = this.#prefetched(openTime);
    const bars = local ?? await this.#contextBars();
    let official = bars.candles.find((b) => b.t === openTime);
    if (!official && !local) official = (await this.feed.rest.klines(tf.interval, { startTime: openTime, limit: 1 }))[0];
    const context = buildContext({ openTime, candles: bars.candles });
    // every finished candle of the download, for the dashboard's chart that scrolls back (no extra request),
    // and the newest of them for the floating window's chart
    const history = bars.candles.filter((b) => b.t < openTime).map(({ t, o, h, l, c }) => ({ t, o, h, l, c }));
    const recent = history.slice(-CHART_CANDLES);
    // the market's volatility from the same finished candles, once per candle (no extra request)
    const vol = volatilityHistory(bars.candles.filter((b) => b.t < openTime));
    // the RSI engine's history from the same finished candles, once per candle (no extra request)
    const rsi = rsiHistory(bars.candles.filter((b) => b.t < openTime), tf.ms);
    // the micro trendlines of the same finished candles, once per candle (no extra request)
    const tl = trendlineHistory(bars.candles.filter((b) => b.t < openTime));
    const ctx = { openTime, context, open: official?.t === openTime ? official.o : null, local: !!local, recent, history, vol, rsi, tl };
    // the double tops and bottoms of the same finished candles, once per candle (no extra request)
    ctx.dbl = doubleHistory(bars.candles.filter((b) => b.t < openTime));
    // the head & shoulders, the flags, the engulfing candles and the other candle patterns of the same finished candles, once per candle (no extra request)
    const shut = bars.candles.filter((b) => b.t < openTime);
    Object.assign(ctx, { hs: hsHistory(shut), flag: flagHistory(shut), eng: engulfHistory(shut), cand: candleHistory(shut) });
    // the triple tops, the triangles and wedges, and the pennants of them too
    Object.assign(ctx, { triple: tripleHistory(shut), triangle: triangleHistory(shut), pennant: pennantHistory(shut) });
    ctx.closed = shut; // the same finished candles whole, with their volumes, for the structure score (src/data/scoreFeed.js; no extra request)
    if (ctx.open != null || ctx.local) this.ctx = ctx;
    if (local) this.pre = null;
    return ctx;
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

    // live seconds kept meanwhile count too; then a hole before the buffer would invent seconds
    const run = feed.seconds.run(openTime, endTime);
    if (run.end < Math.min(this.bufStart, endTime)) {
      const e = new Error('Exchange 1s data not ready yet');
      e.retryMs = 1000;
      throw e;
    }
    seconds = run.bars;
    return { context, open, seconds, runEnd: run.end };
  }

  /** Starts the session from the prepared data and continues with the buffered trades. */
  #begin(openTime, { context, open, seconds, runEnd }) {
    const session = new CandleSession(openTime, open, context, this.tf);
    replay(session, seconds);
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
    try {
      await this.feed.ready; // server clock, and the seconds kept by earlier pages
      const openTime = this.start(this.now());
      this.#begin(openTime, await this.#prepare(openTime));
      this.synced = true;
      this.error = null;
    } catch (e) {
      this.error = e.message;
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.sync(), e.rateLimited ? 60_000 : e.retryMs ?? 5000);
    } finally {
      this.syncing = false;
      this.onChange();
      if (this.resyncWanted) setTimeout(() => this.sync(), 1000);
    }
  }

  /** Once a second. */
  tick() {
    if (!this.synced || this.syncing) return;
    const now = this.now();
    if (this.start(now - 2000) > this.session.openTime) { this.sync(); return; }
    this.builder.flush(now);
    const next = this.session.openTime + this.tf.ms;
    const lead = Math.min(PREFETCH_MS, this.tf.ms / 4);
    if (next - now <= lead && next - now > 3000 && this.pre?.openTime !== next) this.#prefetch(next);
  }
}
