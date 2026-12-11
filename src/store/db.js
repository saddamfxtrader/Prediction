/**
 * Small persistent cache: order book seconds and 1-second bars of the last 8 hours,
 * and calibration bars.
 * Uses IndexedDB in the browser. Where IndexedDB is missing or refused (Node tests,
 * private mode), the same API is served from memory, so callers never branch.
 *
 * One database for all timeframes:
 *  - books: the BTCUSDT depth stream is one stream, so a book second is the same for
 *    every timeframe; it is stored once (keyed by time) and every timeframe reads it.
 *  - seconds: the 1-second bars, likewise one trade stream for all (see secondStore.js).
 *  - kv: calibration bars, one key per timeframe (TIMEFRAMES[id].calibration.cacheKey).
 * The name is kept from the H1-only version so an existing cache survives the update.
 */
const DB_NAME = 'btc-h1-cache';
const DB_VERSION = 2;
const BOOKS = 'books';
const SECONDS = 'seconds';
const KV = 'kv';

export class MemoryBackend {
  constructor() { this.books = new Map(); this.seconds = new Map(); this.kv = new Map(); }
  async putBooks(records) { for (const r of records) this.books.set(r.t, r); }
  async booksBetween(from, to) {
    return [...this.books.values()].filter((r) => r.t >= from && r.t < to).sort((a, b) => a.t - b.t);
  }
  async deleteBooksBefore(t) { for (const k of this.books.keys()) if (k < t) this.books.delete(k); }
  async putSeconds(records) { for (const r of records) this.seconds.set(r.t, structuredClone(r)); }
  async secondsFrom(from) {
    return [...this.seconds.values()].filter((r) => r.t >= from).sort((a, b) => a.t - b.t);
  }
  async deleteSecondsBefore(t) { for (const k of this.seconds.keys()) if (k < t) this.seconds.delete(k); }
  async getKV(key) { return this.kv.get(key) ?? null; }
  async setKV(key, value) { this.kv.set(key, value); }
  async deleteKV(key) { this.kv.delete(key); }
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
  async putSeconds(records) {
    if (!records.length) return;
    const tx = this.db.transaction(SECONDS, 'readwrite');
    const store = tx.objectStore(SECONDS);
    for (const r of records) store.put(r);
    await finished(tx);
  }
  async secondsFrom(from) {
    const tx = this.db.transaction(SECONDS, 'readonly');
    return done(tx.objectStore(SECONDS).getAll(IDBKeyRange.lowerBound(from)));
  }
  async deleteSecondsBefore(t) {
    const tx = this.db.transaction(SECONDS, 'readwrite');
    tx.objectStore(SECONDS).delete(IDBKeyRange.upperBound(t, true));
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

  async deleteKV(key) {
    const tx = this.db.transaction(KV, 'readwrite');
    tx.objectStore(KV).delete(key);
    await finished(tx);
  }
}

/**
 * Never rejects: falls back to memory. Also when an older page still holds the old
 * version open (the upgrade would wait for it): this page then keeps its data in memory.
 */
export async function openCache(idb = globalThis.indexedDB) {
  if (!idb) return new MemoryBackend();
  try {
    const req = idb.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of [BOOKS, SECONDS]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 't' });
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
    };
    const db = await new Promise((resolve, reject) => {
      done(req).then(resolve, reject);
      req.onblocked = () => {
        req.addEventListener('success', () => req.result.close()); // opened later: not used
        reject(new Error('blocked'));
      };
    });
    db.onversionchange = () => db.close(); // a newer page upgrades: let it
    return new IdbBackend(db);
  } catch {
    return new MemoryBackend();
  }
}
