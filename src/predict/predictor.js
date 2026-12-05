import { PREDICT } from '../config.js';
import { RollingTape } from './tape.js';
import { baseParams, predict, validParams } from './model.js';
import { sigmoid } from './math.js';
import { decide, SignalTracker } from './decision.js';
import { outcome } from './features.js';

/**
 * The live 5-minute prediction. Attached to the M5 TimeframeEngine (engine.observer):
 *   onSync()  the engine rebuilt its candle: seed the tape with the bars around the open
 *   onBar()   every finished live 1s bar
 *   read(now) what the floating window shows: probability, decision, countdown, distance
 * The model starts as the base (Φ(z), needs no history) and is replaced by the fitted one
 * only when the walk-forward test says it is better out of sample (src/predict/evaluate.js).
 *
 * deps: { engine, rest: { klines, klineRange }, db (getKV/setKV), serial(job), storage, now, makeWorker }
 */
const pack = (b) => [b.t, b.o, b.h, b.l, b.c, b.v, b.bv];

export class M5Predictor {
  constructor({ engine, rest, db, serial = (job) => job(), storage = globalThis.localStorage, now = () => Date.now(), makeWorker = null, P = PREDICT }) {
    Object.assign(this, { engine, rest, db, serial, storage, now, makeWorker, P });
    this.tape = new RollingTape(P);
    this.params = baseParams(P);
    this.report = null;
    this.model = { state: 'base', at: null, error: null };
    this.tracker = new SignalTracker(P);
    this.settings = this.#loadSettings();
    this.seeded = null; // openTime whose pre-open history is in the tape
    this.journal = this.#loadJournal();
    this.pending = null; // this candle's first shown signal, waiting for the close
  }

  // ---------- forward test: every shown signal and how it ended (localStorage) ----------
  #loadJournal() {
    try {
      const j = JSON.parse(this.storage?.getItem(this.P.journalKey) ?? '[]');
      return Array.isArray(j) ? j.filter((x) => x && Number.isFinite(x.t)) : [];
    } catch { return []; }
  }

  #saveJournal() {
    this.journal = this.journal.slice(-this.P.journalLimit);
    try { this.storage?.setItem(this.P.journalKey, JSON.stringify(this.journal)); } catch { /* optional */ }
  }

  /** Remembers the first UP/DOWN shown in a candle; settles it once the close is known. */
  #track(display, openTime, elapsedSec) {
    if (this.pending && this.pending.t !== openTime) {
      const close = this.tape.priceAt(this.pending.t + this.P.candleSec * 1000);
      const settled = this.tape.lastT != null && this.tape.lastT >= this.pending.t + this.P.candleSec * 1000;
      if (close != null && settled) {
        const y = outcome(close, this.pending.strike, this.P);
        const result = this.pending.side === 'UP' ? y : 1 - y; // 1 win, 0 loss, 0.5 tie (half back)
        this.journal.push({ ...this.pending, close, win: result === 1, tie: result === 0.5 });
        this.#saveJournal();
        this.pending = null;
      } else if (openTime - this.pending.t > 3 * this.P.candleSec * 1000) this.pending = null; // never settled (offline)
    }
    if (!this.pending && (display.state === 'UP' || display.state === 'DOWN') && openTime != null) {
      this.pending = {
        t: openTime, side: display.state, p: display.pSide, edge: display.edge,
        payout: this.settings.payout, sec: Math.round(elapsedSec), strike: this.engine.session.open, model: this.model.state,
      };
    }
  }

  /** Forward-test summary: signals, wins, win rate, EV per 1 staked at each signal's payout. */
  journalStats() {
    const j = this.journal;
    const n = j.length, wins = j.filter((x) => x.win).length;
    // a 50-50 tie pays half a dollar per share: return 0.5 × (1 + payout) per 1 staked
    const pnl = j.reduce((s, x) => s + (x.win ? x.payout : x.tie ? 0.5 * (1 + x.payout) - 1 : -1), 0);
    let run = 0, worst = 0;
    for (const x of j) { run = x.win ? 0 : run + 1; worst = Math.max(worst, run); }
    return {
      n, wins, winRate: n ? wins / n : null, evPerTrade: n ? pnl / n : null,
      avgPredicted: n ? j.reduce((s, x) => s + x.p, 0) / n : null, maxLosingStreak: worst,
    };
  }

  clearJournal() { this.journal = []; this.#saveJournal(); }

  // ---------- settings the user can change (dashboard) ----------
  #loadSettings() {
    const P = this.P;
    const read = (key, fallback) => {
      try { const v = JSON.parse(this.storage?.getItem(key) ?? 'null'); return v ?? fallback; } catch { return fallback; }
    };
    const payout = Number(read(P.payoutKey, P.payout));
    const entry = read(P.entryKey, P.entry);
    const pricing = read(P.pricingKey, P.pricing);
    return {
      pricing: pricing === 'fixed' || pricing === 'market' ? pricing : P.pricing,
      payout: payout > 0 && payout < 20 ? payout : P.payout,
      entry: {
        fromSec: Number.isFinite(entry?.fromSec) ? entry.fromSec : P.entry.fromSec,
        toSec: Number.isFinite(entry?.toSec) ? entry.toSec : P.entry.toSec,
      },
    };
  }

  setPayout(payout) {
    if (!(payout > 0 && payout < 20)) return false;
    this.settings.payout = payout;
    try { this.storage?.setItem(this.P.payoutKey, JSON.stringify(payout)); } catch { /* optional */ }
    return true;
  }

  setPricing(mode) {
    if (mode !== 'market' && mode !== 'fixed') return false;
    this.settings.pricing = mode;
    try { this.storage?.setItem(this.P.pricingKey, JSON.stringify(mode)); } catch { /* optional */ }
    return true;
  }

  setEntry(fromSec, toSec) {
    if (!(fromSec >= 0 && toSec > fromSec && toSec <= this.P.candleSec)) return false;
    this.settings.entry = { fromSec, toSec };
    try { this.storage?.setItem(this.P.entryKey, JSON.stringify(this.settings.entry)); } catch { /* optional */ }
    return true;
  }

  // ---------- data ----------
  /** The engine rebuilt its candle (start, reconnect, gap, new candle). */
  onSync({ openTime, seconds = [] }) {
    this.tape.addSeconds(seconds);
    if (this.seeded === openTime) return Promise.resolve();
    return this.#seed(openTime);
  }

  onBar(bar) { this.tape.addSecond(bar); }

  async #seed(openTime) {
    const P = this.P;
    try {
      const minutes = await this.rest.klines('1m', { endTime: openTime - 1, limit: Math.min(1000, P.sigmaLookbackMin + 70) });
      this.tape.seedMinutes(minutes, openTime);
      // the last three minutes before the open, by the second (flow windows of the first minute)
      if (this.tape.seconds.length === 0 || this.tape.seconds[0].t > openTime - 180_000) {
        this.tape.addSeconds(await this.rest.klines('1s', { startTime: openTime - 180_000, endTime: openTime - 1, limit: 180 }));
      }
      this.seeded = openTime;
    } catch { /* retried at the next sync */ }
  }

  // ---------- the model ----------
  /** Cached model if fresh, else download the bars (incrementally) and fit in a worker. */
  async loadModel() {
    const P = this.P;
    const db = await this.db;
    try {
      const cached = await db?.getKV(P.modelKey);
      if (cached && validParams(cached.params, P)) {
        this.#useReport(cached.report, cached.params, cached.at);
        if (this.now() - cached.at < P.refitHours * 3_600_000) return;
      }
    } catch { /* fit below */ }
    this.model.state = this.model.state === 'fitted' ? 'fitted' : 'loading';
    try {
      const bars = await this.serial(() => this.#bars(db));
      const report = await this.#fit(bars);
      if (!report?.ok) throw new Error(report?.reason ?? 'fit failed');
      const at = this.now();
      this.#useReport(report, report.params, at);
      await db?.setKV(P.modelKey, { at, params: report.params, report });
    } catch (e) {
      this.model.error = String(e?.message ?? e);
      if (this.model.state === 'loading') this.model.state = 'base';
    }
  }

  #useReport(report, params, at) {
    this.report = report;
    this.params = report?.use && validParams(params, this.P) ? params : baseParams(this.P);
    this.model = { state: this.params.kind === 'fitted' ? 'fitted' : 'base', at, error: null };
  }

  /** 1m bars with volumes of the last fitDays, from the cache plus only the new ones. */
  async #bars(db) {
    const P = this.P;
    const end = Math.floor(this.now() / 60_000) * 60_000;
    const from = end - P.fitDays * 86_400_000;
    let rows = [];
    try { rows = (await db?.getKV(P.barsKey))?.rows ?? []; } catch { rows = []; }
    rows = rows.filter((r) => Array.isArray(r) && r.length === 7 && r[0] >= from && r[0] < end);
    const start = rows.length ? rows[rows.length - 1][0] + 60_000 : from;
    if (start < end) {
      const fresh = await this.rest.klineRange('1m', 60_000, start, end);
      const byT = new Map(rows.map((r) => [r[0], r]));
      for (const b of fresh) byT.set(b.t, pack(b));
      rows = [...byT.values()].sort((a, b) => a[0] - b[0]);
      try { await db?.setKV(P.barsKey, { rows }); } catch { /* quota: next time downloads again */ }
    }
    return rows;
  }

  async #fit(rows) {
    const worker = this.makeWorker?.();
    if (worker) {
      try {
        return await new Promise((resolve, reject) => {
          worker.onmessage = (e) => (e.data?.ok ? resolve(e.data.report) : reject(new Error(e.data?.error)));
          worker.onerror = (e) => reject(new Error(e.message || 'worker error'));
          worker.postMessage({ bars: rows });
        });
      } catch { /* fall back to this thread */ } finally { worker.terminate?.(); }
    }
    const { fitFromRows } = await import('./fitWorker.js');
    return fitFromRows(rows);
  }

  // ---------- live reading ----------
  /** Everything the floating window and the dashboard panel need, at time `now`. */
  read(now = this.now()) {
    const P = this.P;
    const e = this.engine;
    const s = e?.session;
    const openTime = s?.openTime ?? null;
    const live = Boolean(s && e.synced && !e.syncing && e.feed?.status.connection === 'live'
      && Date.now() - (e.feed?.status.lastTradeAt ?? 0) <= P.staleMs);
    const elapsedSec = s ? Math.max(0, (now - openTime) / 1000) : null;
    const remainingSec = s ? Math.max(0, P.candleSec - elapsedSec) : null;
    const price = e?.price ?? s?.current ?? null;
    let pred = null;
    if (s) {
      const f = this.tape.features(now, openTime, s.open);
      // pBase = Φ(z): the fair probability from the position alone (feature 0 is its logit)
      if (f) pred = { ...predict(f.x, this.params), pBase: sigmoid(f.x[0]), features: f };
    }
    const raw = decide(pred, { live, elapsedSec, payout: this.settings.payout, entry: this.settings.entry, pricing: this.settings.pricing, P });
    const display = this.tracker.update(raw, now, openTime);
    if (s) this.#track(display, openTime, elapsedSec);
    return {
      openTime, strike: s?.open ?? null, price,
      diff: price != null && s ? price - s.open : null,
      sigmaMove: pred ? pred.features.z : null,
      elapsedSec, remainingSec, live,
      pred, raw, display,
      payout: this.settings.payout, entry: this.settings.entry, pricing: this.settings.pricing,
      model: this.model.state,
    };
  }
}
