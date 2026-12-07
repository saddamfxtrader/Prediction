/**
 * Small persistent cache: order book seconds of the last 8 hours, and calibration bars.
 * Uses IndexedDB in the browser. Where IndexedDB is missing or refused (Node tests,
 * private mode), the same API is served from memory, so callers never branch.
 *
 * One database for all timeframes:
 *  - books: the BTCUSDT depth stream is one stream, so a book second is the same for
 *    H8, H4, H1 and M15; it is stored once (keyed by time) and every timeframe reads it.
 *  - kv: calibration bars, one key per timeframe (TIMEFRAMES[id].calibration.cacheKey).
 * The name is kept from the H1-only version so an existing cache survives the update.
 */
const DB_NAME = 'btc-h1-cache';
const DB_VERSION = 1;
const BOOKS = 'books';
const KV = 'kv';

export class MemoryBackend {
  constructor() { this.books = new Map(); this.kv = new Map(); }
  async putBooks(records) { for (const r of records) this.books.set(r.t, r); }
  async booksBetween(from, to) {
    return [...this.books.values()].filter((r) => r.t >= from && r.t < to).sort((a, b) => a.t - b.t);
  }
  async deleteBooksBefore(t) { for (const k of this.books.keys()) if (k < t) this.books.delete(k); }
  async getKV(key) { return this.kv.get(key) ?? null; }
  async setKV(key, value) { this.kv.set(key, value); }
}

const done = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
const finished = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
});

class IdbBackend {
  constructor(db) { this.db = db; }
  async putBooks(records) {
    if (!records.length) return;
    const tx = this.db.transaction(BOOKS, 'readwrite');
    const store = tx.objectStore(BOOKS);
    for (const r of records) store.put(r);
    await finished(tx);
  }
  async booksBetween(from, to) {
    if (!(to > from)) return [];
    const tx = this.db.transaction(BOOKS, 'readonly');
    return done(tx.objectStore(BOOKS).getAll(IDBKeyRange.bound(from, to, false, true)));
  }
  async deleteBooksBefore(t) {
    const tx = this.db.transaction(BOOKS, 'readwrite');
    tx.objectStore(BOOKS).delete(IDBKeyRange.upperBound(t, true));
    await finished(tx);
  }
  async getKV(key) {
    const tx = this.db.transaction(KV, 'readonly');
    return (await done(tx.objectStore(KV).get(key))) ?? null;
  }
  async setKV(key, value) {
    const tx = this.db.transaction(KV, 'readwrite');
    tx.objectStore(KV).put(value, key);
    await finished(tx);
  }
}

/** Never rejects: falls back to memory. */
export async function openCache(idb = globalThis.indexedDB) {
  if (!idb) return new MemoryBackend();
  try {
    const req = idb.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BOOKS)) db.createObjectStore(BOOKS, { keyPath: 't' });
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
    };
    return new IdbBackend(await done(req));
  } catch {
    return new MemoryBackend();
  }
}
