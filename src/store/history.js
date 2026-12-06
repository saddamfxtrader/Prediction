import { timeframe } from '../config.js';
import { estimate } from '../engine/probability.js';

const obj = (x) => x != null && typeof x === 'object';
/** Shape that dashboard.#renderHistory() and stats() read. */
export const validRecord = (r) => obj(r) && Number.isFinite(r.openTime) && typeof r.result === 'string'
  && obj(r.ohlc) && obj(r.strength) && obj(r.wick) && obj(r.volume) && obj(r.behavior) && Array.isArray(r.events);

/**
 * Finished candles of ONE timeframe. Each timeframe has its own localStorage key
 * (TIMEFRAMES[id].historyKey; H1 keeps 'btc-h1-history-v1'), so the four never mix
 * and clearing one never touches another. A record of another timeframe is ignored.
 */
export class HistoryStore {
  constructor(storage = globalThis.localStorage, tfIn = null) {
    this.tf = timeframe(tfIn);
    this.key = this.tf.historyKey;
    this.storage = storage;
    try { this.records = JSON.parse(storage?.getItem(this.key) ?? '[]'); } catch { this.records = []; }
    if (!Array.isArray(this.records)) this.records = [];
    this.records = this.records.filter((r) => validRecord(r) && (r.timeframe ?? 'H1') === this.tf.id);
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
        const p = estimate(before, cp.elapsedSec, cp.z, 0.25, this.tf);
        if (p.ok) { cp.probability = p; fixed++; }
      }
    }
    if (fixed) this.#persist();
    return fixed;
  }

  save(record) {
    this.records = [record, ...this.records.filter((r) => r.openTime !== record.openTime)]
      .sort((a, b) => b.openTime - a.openTime)
      .slice(0, this.tf.historyLimit);
    this.#persist();
  }

  clear() { this.records = []; this.#persist(); }

  /**
   * How the saved mid-candle calls compared with the real close.
   * calls/hits: the old Candle Strength side; meter: the Master Meter (consensus) side,
   * counted only for candles saved after the meter existed; rule: on the SAME candles as
   * meter, the simple rule "price above the open = Green" (the side of z at the checkpoint).
   * On a random market that rule is already right about 2/3, 3/4 and 5/6 of the time at
   * 25/50/75% of the candle, so the meter is only better if it beats rule, not 50%.
   */
  stats() {
    const call = (side, result) => (side === 'Bullish' || side === 'Bearish'
      ? (result === (side === 'Bullish' ? 'Green' : 'Red') ? 1 : 0) : null);
    return this.tf.checkpoints.map((min) => {
      let n = 0, hits = 0, brier = 0, bn = 0;
      const meter = { calls: 0, hits: 0 };
      const rule = { calls: 0, hits: 0 };
      for (const r of this.records) {
        const cp = r.checkpoints?.[min];
        if (!cp) continue;
        const old = call(cp.side, r.result);
        if (old != null) { n++; hits += old; }
        const now = call(cp.consensus?.side, r.result);
        if (now != null) {
          meter.calls++; meter.hits += now;
          const price = Number.isFinite(cp.z) && cp.z !== 0 ? call(cp.z > 0 ? 'Bullish' : 'Bearish', r.result) : null;
          if (price != null) { rule.calls++; rule.hits += price; }
        }
        if (cp.probability?.ok) {
          brier += (cp.probability.bull - (r.result === 'Green' ? 1 : 0)) ** 2;
          bn++;
        }
      }
      return { minute: min, calls: n, hits, meter, rule, brier: bn ? brier / bn : null, brierN: bn };
    });
  }

  #persist() {
    this.version++;
    let list = this.records;
    while (list.length) {
      try { this.storage?.setItem(this.key, JSON.stringify(list)); return; }
      catch { list = list.slice(0, Math.floor(list.length / 2)); } // quota: keep newest
    }
    try { this.storage?.setItem(this.key, '[]'); } catch { /* storage unavailable */ }
  }
}
