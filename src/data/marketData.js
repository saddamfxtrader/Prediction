import { CONFIG } from '../config.js';
import * as rest from './rest.js';
import { MarketSocket } from './socket.js';
import { SecondBarBuilder } from './barBuilder.js';
import { CandleSession } from '../session/candleSession.js';
import { buildContext } from '../session/context.js';
import { parseDepth } from '../analyzers/liquidity.js';
import { buildSamples, backtest } from '../engine/probability.js';
import { hourStart, secondStart } from '../core/utils.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Keeps one correct CandleSession alive:
 *  sync()  = rebuild the running candle from exchange 1s klines, then continue
 *            from the buffered live trades (used at start, after gaps/reconnects
 *            and at every new hour).
 */
export class MarketDataManager {
  constructor({ history, onChange }) {
    this.history = history;
    this.onChange = onChange;
    this.session = null;
    this.builder = new SecondBarBuilder((bar) => this.session?.addBar(bar));
    this.status = { connection: 'connecting', synced: false, latency: null, lastTradeAt: 0, error: null, gaps: 0 };
    this.offset = 0;
    this.price = null;
    this.book = null;
    this.buffer = [];
    this.lastAggId = null;
    this.samples = null;
    this.backtest = null;
    this.calibration = 'loading';
    this.syncing = false;
    this.socket = new MarketSocket({
      onOpen: () => { this.status.connection = 'live'; this.lastAggId = null; this.buffer = []; this.sync(); },
      onClose: () => { this.status.connection = 'offline'; this.status.synced = false; this.onChange(); },
      onMessage: (stream, data) => this.#message(stream, data),
    });
  }

  now() { return Date.now() + this.offset; }

  async start() {
    await this.#syncClock();
    this.socket.connect();
    this.#loadCalibration();
    setInterval(() => this.#tick(), 1000);
    setInterval(() => this.#loadCalibration(), 6 * 3_600_000);
    setInterval(() => this.#syncClock(), 600_000);
    globalThis.document?.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.#tick();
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
        if (d.a > this.lastAggId + 1) { this.status.gaps++; this.status.synced = false; this.lastAggId = d.a; this.sync(); }
      }
      this.lastAggId = d.a;
      const trade = { price: +d.p, qty: +d.q, time: d.T, buyerIsMaker: d.m, count: d.l - d.f + 1 };
      this.price = trade.price;
      this.status.lastTradeAt = Date.now();
      this.status.latency = Math.max(0, Math.round(this.now() - d.E));
      this.#ingest(trade);
    } else if (stream === 'kline_1h') {
      const k = d.k;
      if (this.session && k.t === this.session.openTime && k.x) {
        this.officialClose = { t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c };
      }
    } else if (stream === 'depth20') {
      const total = (side) => side.reduce((s, [, q]) => s + +q, 0);
      this.book = { bid: total(d.bids), ask: total(d.asks) };
      if (this.session) this.session.book = this.book;
      this.depth = parseDepth(d);
      this.session?.addBook(this.depth, this.now());
    }
  }

  #ingest(trade) {
    if (this.syncing || !this.status.synced) {
      this.buffer.push(trade);
      if (this.buffer.length > 200_000) this.buffer.splice(0, 50_000);
      return;
    }
    if (hourStart(trade.time) > this.session.openTime) {
      this.buffer.push(trade);
      this.sync();
      return;
    }
    const late = this.builder.late;
    this.builder.addTrade(trade);
    if (this.builder.late > late) { this.status.gaps++; this.sync(); } // a closed second missed a trade
  }

  async sync() {
    if (this.syncing) { this.resyncWanted = true; return; }
    this.syncing = true;
    this.resyncWanted = false;
    this.status.synced = false;
    this.onChange();
    try {
      const previous = this.session;
      if (previous && previous.openTime < hourStart(this.now())) await this.#finish(previous);

      const now = this.now();
      const openTime = hourStart(now);
      // Let the live buffer overlap the REST backfill so no second is lost.
      await sleep(3000);
      const [hours, minutes, bars5m] = await Promise.all([
        rest.klines('1h', { limit: 48 }),
        rest.klines('1m', { endTime: openTime - 1, limit: 61 }),
        rest.klines('5m', { endTime: openTime - 1, limit: 289 }),
      ]);
      const context = buildContext({ openTime, hours, minutes, bars5m });
      const cutoff = Math.max(openTime, secondStart(this.now()) - 2000);
      const seconds = cutoff > openTime ? await rest.klineRange('1s', 1000, openTime, cutoff) : [];
      let official = hours.find((b) => b.t === openTime);
      if (!official) official = (await rest.klines('1h', { startTime: openTime, limit: 1 }))[0];
      const open = official?.t === openTime ? official.o : seconds[0]?.o;
      if (open == null) throw new Error('Waiting for the first trade of the new candle');

      const last = seconds[seconds.length - 1];
      const covered = last ? last.t + 1000 : openTime;
      const pending = this.buffer.filter((t) => hourStart(t.time) >= openTime);
      // REST stopped short of the cutoff and the live buffer starts later: seconds would be invented
      if (covered < cutoff && pending.length && secondStart(pending[0].time) > covered) {
        throw new Error('Exchange 1s data not ready yet');
      }

      const session = new CandleSession(openTime, open, context, () => this.samples);
      for (const bar of seconds) session.addBar(bar);
      session.book = this.book; // after the replay, so past checkpoints never see today's book
      this.session = session;
      this.officialClose = null;

      this.builder.reset(covered, last ? last.c : open);
      this.buffer = [];
      for (const trade of pending) this.builder.addTrade(trade);
      this.price ??= session.current;
      this.status.synced = true;
      this.status.error = null;
    } catch (e) {
      this.status.error = e.message;
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.sync(), e.rateLimited ? 60_000 : 5000);
    } finally {
      this.syncing = false;
      this.onChange();
      if (this.resyncWanted) setTimeout(() => this.sync(), 1000);
    }
  }

  /** Save the finished candle; refill missing seconds and use official OHLC. */
  async #finish(session) {
    if (this.finished === session.openTime) return;
    await sleep(Math.max(0, session.closeTime + 2500 - this.now()));
    let official = this.officialClose?.t === session.openTime ? this.officialClose : null;
    try {
      const from = session.lastBarT + 1000;
      if (from <= session.closeTime) {
        const rest1s = await rest.klineRange('1s', 1000, from, session.closeTime + 1);
        for (const bar of rest1s) session.addBar(bar);
      }
      if (!official) {
        const row = (await rest.klines('1h', { startTime: session.openTime, limit: 1 }))[0];
        if (row?.t === session.openTime) official = row;
      }
    } catch { /* saved below with whatever is available, flagged by coverage */ }
    this.history.save(session.finalize(official));
    this.finished = session.openTime;
  }

  async #loadCalibration() {
    try {
      const end = hourStart(this.now());
      const from = end - CONFIG.calibrationDays * 86_400_000;
      const bars = await rest.klineRange('5m', 300_000, from, end);
      this.samples = buildSamples(bars);
      this.backtest = backtest(this.samples);
      this.calibration = 'ready';
    } catch {
      this.calibration = 'failed';
      setTimeout(() => this.#loadCalibration(), 60_000);
    }
    this.onChange();
  }

  #tick() {
    this.socket.checkAlive();
    if (this.status.synced && !this.syncing) {
      if (hourStart(this.now() - 2000) > this.session.openTime) this.sync();
      else this.builder.flush(this.now());
    }
    this.onChange();
  }

  isStale() {
    return this.status.connection !== 'live' || Date.now() - this.status.lastTradeAt > CONFIG.staleMs;
  }
}
