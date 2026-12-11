import { secondStart } from '../core/utils.js';
import { SecondBarBuilder } from '../data/barBuilder.js';
import { LEVEL_SOURCES, TIMEFRAMES } from '../config.js';

/**
 * Kept 8 hours: the longest running candle that is read second by second (the H8 level
 * source: its high, low and VWAP so far are levels), so a reload can replay it.
 */
export const SECOND_RETAIN_MS = Math.max(...[...Object.values(LEVEL_SOURCES), ...Object.values(TIMEFRAMES)].map((tf) => tf.ms));
/** An exchange 1s kline is taken as final this long after its second ended. */
export const FINAL_MS = 2000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The 1-second bars of the last 8 hours, shared by every timeframe and kept in
 * IndexedDB like the books. A reconnect or a reload rebuilds the running candles from
 * them and downloads only the seconds it missed, not every second since each candle
 * opened (four times, once per timeframe).
 *  - live: its own SecondBarBuilder on the shared trade stream. A second is kept once a
 *    trade of a later second proves it complete; never the second the stream (re)started
 *    in (its first trades were missed), never a guessed quiet second.
 *  - exchange: 1s klines, downloaded once for all timeframes (callers wait for each
 *    other). A quiet second inside a download is kept as a flat bar, as the live builder
 *    makes it; with no known price before it, as a known-empty second.
 */
export class SecondStore {
  /** backend: a db.js backend (or a promise of one). fetch(from, to): exchange 1s bars, from <= t < to. */
  constructor(backend, fetch) {
    this.backend = Promise.resolve(backend);
    this.fetch = fetch;
    this.bars = new Map();
    this.pending = [];
    this.writing = null;
    this.queue = Promise.resolve();
    this.joinT = Infinity;
    this.builder = new SecondBarBuilder((b) => { if (b.t > this.joinT) this.#keep(b); });
  }

  /** A live trade, de-duplicated and in order. */
  trade(trade) {
    if (this.joinT === Infinity) this.joinT = secondStart(trade.time);
    this.builder.addTrade(trade);
  }

  /** The trade stream broke (socket closed, trades missed): the second being built is incomplete. */
  broken() {
    this.builder.reset(0, null);
    this.joinT = Infinity;
  }

  #keep(b) {
    this.bars.set(b.t, b);
    this.pending.push(b);
  }

  /** Unknown seconds in [from, to), as [start, end) ranges. */
  gaps(from, to) {
    const out = [];
    for (let t = from; t < to; t += 1000) {
      if (this.bars.has(t)) continue;
      const last = out[out.length - 1];
      if (last?.[1] === t) last[1] = t + 1000;
      else out.push([t, t + 1000]);
    }
    return out;
  }

  /** Kept bars from `from` up to the first unknown second (`end`), at most until `to`. */
  run(from, to) {
    const bars = [];
    let t = from;
    for (; t < to; t += 1000) {
      const b = this.bars.get(t);
      if (!b) break;
      if (!b.empty) bars.push(b);
    }
    return { bars, end: t };
  }

  /**
   * Downloads every unknown second of [from, to), once it is final at the exchange
   * (waits at most ~10 s for that; live bars arriving meanwhile count too).
   * now(): exchange time. Timeframes asking together share the downloads.
   */
  async fill(from, to, now) {
    for (let i = 0; i < 40; i++) {
      const g = this.gaps(from, to);
      if (!g.length || g[g.length - 1][1] <= secondStart(now()) - FINAL_MS) break;
      await sleep(250);
    }
    const run = this.queue.then(async () => {
      const edge = secondStart(now()) - FINAL_MS;
      for (const [a, b] of this.gaps(from, Math.min(to, edge))) this.#download(await this.fetch(a, b), a, b);
    });
    this.queue = run.catch(() => {});
    return run;
  }

  #download(rows, from, to) {
    const byT = new Map(rows.map((r) => [r.t, r]));
    const last = rows.length ? rows[rows.length - 1].t : -Infinity;
    let prev = this.bars.get(from - 1000);
    for (let t = from; t <= last && t < to; t += 1000) {
      let b = this.bars.get(t);
      if (!b) {
        const p = prev?.c;
        b = byT.get(t) ?? (p != null ? { t, o: p, h: p, l: p, c: p, v: 0, bv: 0, n: 0 } : { t, empty: true });
        this.#keep(b);
      }
      prev = b;
    }
  }

  /** Writes these bars again (their high/low order was learned later). */
  save(bars) { this.pending.push(...bars); }

  /** Bars kept by earlier pages, from `from` on (this page's own bars win). */
  async load(from) {
    let rows = [];
    try { rows = await (await this.backend).secondsFrom(from); } catch { /* memory only */ }
    for (const r of rows) if (!this.bars.has(r.t)) this.bars.set(r.t, r);
  }

  async flush() {
    if (this.writing) return this.writing;
    if (!this.pending.length) return;
    const batch = this.pending;
    this.pending = [];
    this.writing = (async () => {
      try { await (await this.backend).putSeconds(batch); } catch { /* storage full or refused: memory still has it */ }
      this.writing = null;
    })();
    return this.writing;
  }

  async prune(now) {
    const cut = now - SECOND_RETAIN_MS;
    for (const t of this.bars.keys()) if (t < cut) this.bars.delete(t);
    try { await (await this.backend).deleteSecondsBefore(cut); } catch { /* ignore */ }
  }
}
