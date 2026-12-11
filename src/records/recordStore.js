/**
 * Where the records live (README "রেকর্ড"): their own IndexedDB database, apart from the
 * market cache, so pruning the cache never touches them. Asks the browser for persistent
 * storage. Signal records are never deleted except by Reset; when the storage is nearly
 * full, only the oldest records of candles WITHOUT a signal are trimmed (their count is
 * kept and written into the Export), and the summary asks for an Export.
 *
 * Several tabs (and the floating window, which is part of its tab) share it. A signal is
 * written once: addSignal() is an IndexedDB add(), which fails for a key that already
 * exists, inside one transaction: the first tab wins, the others see `false`. claim() is the
 * same for anything else that must happen once (the sound of a signal).
 *
 * Stores: signals (key: the M5 open, ms), candles (the same), uptime (key: tab:start), meta.
 */
export const RECORDS_DB = 'btc-m5-records';
const VERSION = 1;
const STORES = ['signals', 'candles', 'uptime', 'meta'];
/** Share of the browser's quota at which old candle records are trimmed, and the summary warns. */
export const TRIM_AT = 0.8, WARN_AT = 0.9;

const done = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const finished = (tx) => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
const clone = (x) => (x == null ? x : structuredClone(x));

/** In memory: tests, and browsers without IndexedDB (nothing survives a reload there). */
export class MemoryRecords {
  constructor() { this.data = Object.fromEntries(STORES.map((s) => [s, new Map()])); this.persistent = false; }
  async add(store, key, value) {
    const m = this.data[store];
    if (m.has(key)) return false;
    m.set(key, clone(value));
    return true;
  }
  async put(store, key, value) { this.data[store].set(key, clone(value)); }
  async get(store, key) { return clone(this.data[store].get(key) ?? null); }
  async all(store) { return [...this.data[store].entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([, v]) => clone(v)); }
  async count(store) { return this.data[store].size; }
  async delete(store, keys) { for (const k of keys) this.data[store].delete(k); }
  async clear(stores) { for (const s of stores) this.data[s].clear(); }
  async keys(store) { return [...this.data[store].keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); }
}

class IdbRecords {
  constructor(db) { this.db = db; this.persistent = false; }
  async add(store, key, value) {
    const tx = this.db.transaction(store, 'readwrite');
    const req = tx.objectStore(store).add(value, key);
    try { await done(req); await finished(tx); return true; } catch (e) {
      if (e?.name === 'ConstraintError') return false;
      throw e;
    }
  }
  async put(store, key, value) { const tx = this.db.transaction(store, 'readwrite'); tx.objectStore(store).put(value, key); await finished(tx); }
  async get(store, key) { return (await done(this.db.transaction(store).objectStore(store).get(key))) ?? null; }
  async all(store) { return done(this.db.transaction(store).objectStore(store).getAll()); }
  async count(store) { return done(this.db.transaction(store).objectStore(store).count()); }
  async keys(store) { return done(this.db.transaction(store).objectStore(store).getAllKeys()); }
  async delete(store, keys) {
    const tx = this.db.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    for (const k of keys) s.delete(k);
    await finished(tx);
  }
  async clear(stores) {
    const tx = this.db.transaction(stores, 'readwrite');
    for (const s of stores) tx.objectStore(s).clear();
    await finished(tx);
  }
}

/** Opens the records database; never rejects (memory when IndexedDB is missing or refused). */
export async function openRecords(idb = globalThis.indexedDB) {
  if (!idb) return new MemoryRecords();
  try {
    const req = idb.open(RECORDS_DB, VERSION);
    req.onupgradeneeded = () => {
      for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
    };
    const db = await new Promise((resolve, reject) => {
      done(req).then(resolve, reject);
      req.onblocked = () => reject(new Error('blocked'));
    });
    db.onversionchange = () => db.close();
    return new IdbRecords(db);
  } catch {
    return new MemoryRecords();
  }
}

/**
 * The records with their rules on top of a backend (a promise of one is fine).
 * storage: navigator.storage (persist / estimate), or a stand-in in tests.
 */
export class RecordStore {
  constructor(backend = openRecords(), { storage = globalThis.navigator?.storage ?? null } = {}) {
    this.backend = Promise.resolve(backend);
    this.storage = storage;
    this.warning = false; // the storage is nearly full: the summary asks for an Export
  }

  /** Asks once for storage the browser will not clear by itself; true when granted. */
  async persist() {
    try { return (await this.storage?.persisted?.()) || (await this.storage?.persist?.()) || false; } catch { return false; }
  }

  /** The first call for a signal's candle writes it and returns true; any later one (any tab) false. */
  async addSignal(rec) { return (await this.backend).add('signals', rec.id, rec); }
  async putSignal(rec) { return (await this.backend).put('signals', rec.id, rec); }
  async getSignal(id) { return (await this.backend).get('signals', id); }
  async signals() { return (await this.backend).all('signals'); }

  async addCandle(rec) {
    const added = await (await this.backend).add('candles', rec.id, rec);
    if (added) await this.checkSpace();
    return added;
  }
  async putCandle(rec) { return (await this.backend).put('candles', rec.id, rec); }
  async getCandle(id) { return (await this.backend).get('candles', id); }
  async candles() { return (await this.backend).all('candles'); }

  /** One part of the uptime log: { key, tab, start, end, state } (times in ms). */
  async putUptime(seg) { return (await this.backend).put('uptime', seg.key, seg); }
  async uptime() { return (await this.backend).all('uptime'); }

  async meta(key) { return (await this.backend).get('meta', key); }
  async setMeta(key, value) { return (await this.backend).put('meta', key, value); }

  /** Something that must happen once over all tabs (e.g. `sound:<id>`): true for the first caller. */
  async claim(key) { return (await this.backend).add('meta', `claim:${key}`, Date.now()); }

  /**
   * When the storage passes TRIM_AT of the quota: deletes the oldest tenth of the candle
   * records without a signal (never a signal record) and counts them; past WARN_AT the
   * summary asks for an Export. Returns the number deleted.
   */
  async checkSpace() {
    let est = null;
    try { est = await this.storage?.estimate?.(); } catch { /* unknown */ }
    if (!est?.quota) return 0;
    const share = est.usage / est.quota;
    this.warning = share >= WARN_AT;
    if (share < TRIM_AT) return 0;
    const b = await this.backend;
    const keys = await b.keys('candles');
    const drop = keys.slice(0, Math.max(1, Math.floor(keys.length / 10)));
    await b.delete('candles', drop);
    await this.setMeta('trimmedCandles', ((await this.meta('trimmedCandles')) ?? 0) + drop.length);
    return drop.length;
  }

  /**
   * Reset: deletes the records only (signals, candles, uptime, the counts and claims) and
   * notes the time; the instructions live in code and the settings in localStorage.
   */
  async reset(now = Date.now()) {
    const b = await this.backend;
    await b.clear(['signals', 'candles', 'uptime', 'meta']);
    await this.setMeta('lastReset', now);
    this.warning = false;
  }
}
