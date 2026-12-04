import { CONFIG } from '../config.js';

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
  }

  save(record) {
    this.records = [record, ...this.records.filter((r) => r.openTime !== record.openTime)]
      .sort((a, b) => b.openTime - a.openTime)
      .slice(0, CONFIG.historyLimit);
    this.#persist();
  }

  clear() { this.records = []; this.#persist(); }

  /** How the saved mid-candle calls compared with the real close. */
  stats() {
    return [15, 30, 45].map((min) => {
      let n = 0, hits = 0, brier = 0, bn = 0;
      for (const r of this.records) {
        const cp = r.checkpoints?.[min];
        if (!cp) continue;
        if (cp.side === 'Bullish' || cp.side === 'Bearish') {
          n++;
          if (r.result === (cp.side === 'Bullish' ? 'Green' : 'Red')) hits++;
        }
        if (cp.probability?.ok) {
          brier += (cp.probability.bull - (r.result === 'Green' ? 1 : 0)) ** 2;
          bn++;
        }
      }
      return { minute: min, calls: n, hits, brier: bn ? brier / bn : null, brierN: bn };
    });
  }

  #persist() {
    let list = this.records;
    while (list.length) {
      try { this.storage?.setItem(KEY, JSON.stringify(list)); return; }
      catch { list = list.slice(0, Math.floor(list.length / 2)); } // quota: keep newest
    }
    try { this.storage?.setItem(KEY, '[]'); } catch { /* storage unavailable */ }
  }
}
