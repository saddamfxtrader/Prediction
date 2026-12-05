import { CONFIG } from '../config.js';
import { estimate } from '../engine/probability.js';

const KEY = 'btc-h1-history-v1';
const obj = (x) => x != null && typeof x === 'object';
/** Shape that dashboard.#renderHistory() and stats() read. */
export const validRecord = (r) => obj(r) && Number.isFinite(r.openTime) && typeof r.result === 'string'
  && obj(r.ohlc) && obj(r.strength) && obj(r.wick) && obj(r.volume) && obj(r.behavior) && Array.isArray(r.events);

export class HistoryStore {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    try { this.records = JSON.parse(storage?.getItem(KEY) ?? '[]'); } catch { this.records = []; }
    if (!Array.isArray(this.records)) this.records = [];
    this.records = this.records.filter(validRecord);
    this.version = 0; // changes on every write, so the list is redrawn
  }

  has(openTime) { return this.records.some((r) => r.openTime === openTime); }

  /**
   * Fill checkpoint probabilities that were missing when the candle was saved
   * (calibration not loaded yet). Only hours BEFORE the candle are used, exactly
   * what a live estimate would have had, so the Brier score stays honest.
   */
  repairProbabilities(samples) {
    if (!samples?.length) return 0;
    let fixed = 0;
    for (const r of this.records) {
      let before = null;
      for (const cp of Object.values(r.checkpoints ?? {})) {
        if (!cp || cp.probability?.ok || !Number.isFinite(cp.z) || !Number.isFinite(cp.elapsedSec)) continue;
        before ??= samples.filter((x) => x.t < r.openTime);
        const p = estimate(before, cp.elapsedSec, cp.z);
        if (p.ok) { cp.probability = p; fixed++; }
      }
    }
    if (fixed) this.#persist();
    return fixed;
  }

  save(record) {
    this.records = [record, ...this.records.filter((r) => r.openTime !== record.openTime)]
      .sort((a, b) => b.openTime - a.openTime)
      .slice(0, CONFIG.historyLimit);
    this.#persist();
  }

  clear() { this.records = []; this.#persist(); }

  /**
   * How the saved mid-candle calls compared with the real close.
   * calls/hits: the old Candle Strength side; meter: the Master Meter (consensus) side,
   * counted only for candles saved after the meter existed.
   */
  stats() {
    const call = (side, result) => (side === 'Bullish' || side === 'Bearish'
      ? (result === (side === 'Bullish' ? 'Green' : 'Red') ? 1 : 0) : null);
    return [15, 30, 45].map((min) => {
      let n = 0, hits = 0, brier = 0, bn = 0;
      const meter = { calls: 0, hits: 0 };
      for (const r of this.records) {
        const cp = r.checkpoints?.[min];
        if (!cp) continue;
        const old = call(cp.side, r.result);
        if (old != null) { n++; hits += old; }
        const now = call(cp.consensus?.side, r.result);
        if (now != null) { meter.calls++; meter.hits += now; }
        if (cp.probability?.ok) {
          brier += (cp.probability.bull - (r.result === 'Green' ? 1 : 0)) ** 2;
          bn++;
        }
      }
      return { minute: min, calls: n, hits, meter, brier: bn ? brier / bn : null, brierN: bn };
    });
  }

  #persist() {
    this.version++;
    let list = this.records;
    while (list.length) {
      try { this.storage?.setItem(KEY, JSON.stringify(list)); return; }
      catch { list = list.slice(0, Math.floor(list.length / 2)); } // quota: keep newest
    }
    try { this.storage?.setItem(KEY, '[]'); } catch { /* storage unavailable */ }
  }
}
