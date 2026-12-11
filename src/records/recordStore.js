import { mergeRecords, mergeEvents } from './merge.js';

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
 *
 * Clearing the browser's data (e.g. Chrome "Clear browsing data" with site data) deletes this
 * database under an open page: the browser closes the connection, and every later request
 * on it fails. IdbRecords then opens the database again (empty) and tells the RecordStore,
 * which notes the time ("storageCleared") and tells the backup file (src/records/backup.js),
 * so the records come back from it. A Reset never deletes the backup file's handle.
 */
export const RECORDS_DB = 'btc-m5-records';
const VERSION = 1;
const STORES = ['signals', 'candles', 'uptime', 'meta'];
/** Share of the browser's quota at which old candle records are trimmed, and the summary warns. */
export const TRIM_AT = 0.8, WARN_AT = 0.9;

/** The meta key of the backup file's handle (src/records/backup.js): Reset keeps it. */
export const BACKUP_KEY = 'backupFile';
/** Errors of a closed or broken connection: opened again and tried once more. */
const REOPEN = new Set(['InvalidStateError', 'AbortError', 'UnknownError', 'TransactionInactiveError']);
/** Tries to open the database again after it was lost (100 ms, 200 ms, … apart: about 3 s in all). */
const REOPEN_TRIES = 6;
const aborted = () => Object.assign(new Error('the transaction was aborted'), { name: 'AbortError' });

const done = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error ?? aborted()); });
const finished = (tx) => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error ?? aborted()); tx.onabort = () => reject(tx.error ?? aborted()); });
// a copy, as IndexedDB keeps it (the browser copies a file handle itself; a stand-in with functions stays as it is)
const clone = (x) => { if (x == null) return x; try { return structuredClone(x); } catch { return x; } };

/** In memory: tests, and browsers without IndexedDB (nothing survives a reload there). */
export class MemoryRecords {
  constructor() { this.data = Object.fromEntries(STORES.map((s) => [s, new Map()])); this.persistent = false; this.created = false; }
  async add(store, key, value) {
    const m = this.data[store];
    if (m.has(key)) return false;
    m.set(key, clone(value));
    return true;
  }
  async put(store, key, value) { this.data[store].set(key, clone(value)); }
  /** Many at once: [[key, value], ...]. */
  async putAll(store, entries) { for (const [k, v] of entries) this.data[store].set(k, clone(v)); }
  async get(store, key) { return clone(this.data[store].get(key) ?? null); }
  async all(store) { return [...this.data[store].entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([, v]) => clone(v)); }
  async count(store) { return this.data[store].size; }
  async delete(store, keys) { for (const k of keys) this.data[store].delete(k); }
  async clear(stores) { for (const s of stores) this.data[s].clear(); }
  async keys(store) { return [...this.data[store].keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); }
}

/** Opens the database: { db, created } (created: it did not exist, so it starts empty). */
async function connect(idb) {
  const req = idb.open(RECORDS_DB, VERSION);
  let created = false;
  req.onupgradeneeded = (e) => {
    created = !e?.oldVersion;
    for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
  };
  const db = await new Promise((resolve, reject) => {
    done(req).then(resolve, reject);
    req.onblocked = () => reject(new Error('blocked'));
  });
  return { db, created };
}

/**
 * IndexedDB, opened again whenever the connection was lost: the browser closed it (its data
 * was cleared, or the disk failed) or another tab asked for a newer version. A request that
 * fails because of that is tried once more on the new connection. onCleared() is called at
 * once when the browser closes the connection (only a forced close fires "close"), and when
 * the database had to be made again from nothing while the page was open.
 */
class IdbRecords {
  constructor(idb, db, created = false) {
    this.idb = idb;
    this.persistent = false;
    this.created = created; // empty when the page opened it (first start, or the data was cleared before)
    this.onCleared = null;
    this.opening = null;
    this.lost = false;
    this.#use(db);
  }

  #use(db) {
    this.db = db;
    db.onclose = () => {
      if (this.db === db) this.db = null;
      this.lost = true;
      this.onCleared?.();
    };
    db.onversionchange = () => { db.close(); if (this.db === db) this.db = null; };
  }

  #conn() {
    if (this.db) return Promise.resolve(this.db);
    this.opening ??= (async () => {
      // right after the browser closed it, opening fails until its deletion is over (Chrome: AbortError): a few tries
      for (let i = 0; ; i++) {
        try {
          const { db, created } = await connect(this.idb);
          this.#use(db);
          // made again from nothing without a "close" first: cleared all the same
          if (created && !this.lost) this.onCleared?.();
          this.lost = false;
          return db;
        } catch (e) {
          if (i >= REOPEN_TRIES - 1) throw e;
          await new Promise((r) => setTimeout(r, 100 * 2 ** i));
        }
      }
    })().finally(() => { this.opening = null; });
    return this.opening;
  }

  async #run(fn) {
    for (let attempt = 0; ; attempt++) {
      const db = await this.#conn();
      try { return await fn(db); } catch (e) {
        if (attempt || !REOPEN.has(e?.name)) throw e;
        if (this.db === db) { try { db.close(); } catch { /* already */ } this.db = null; }
      }
    }
  }

  async add(store, key, value) {
    return this.#run(async (db) => {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).add(value, key);
      try { await done(req); await finished(tx); return true; } catch (e) {
        if (e?.name === 'ConstraintError') return false;
        throw e;
      }
    });
  }
  async put(store, key, value) { return this.putAll(store, [[key, value]]); }
  async putAll(store, entries) {
    return this.#run(async (db) => {
      const tx = db.transaction(store, 'readwrite');
      const s = tx.objectStore(store);
      for (const [k, v] of entries) s.put(v, k);
      await finished(tx);
    });
  }
  async get(store, key) { return this.#run(async (db) => (await done(db.transaction(store).objectStore(store).get(key))) ?? null); }
  async all(store) { return this.#run((db) => done(db.transaction(store).objectStore(store).getAll())); }
  async count(store) { return this.#run((db) => done(db.transaction(store).objectStore(store).count())); }
  async keys(store) { return this.#run((db) => done(db.transaction(store).objectStore(store).getAllKeys())); }
  async delete(store, keys) {
    return this.#run(async (db) => {
      const tx = db.transaction(store, 'readwrite');
      const s = tx.objectStore(store);
      for (const k of keys) s.delete(k);
      await finished(tx);
    });
  }
  async clear(stores) {
    return this.#run(async (db) => {
      const tx = db.transaction(stores, 'readwrite');
      for (const s of stores) tx.objectStore(s).clear();
      await finished(tx);
    });
  }
}

/** Opens the records database; never rejects (memory when IndexedDB is missing or refused). */
export async function openRecords(idb = globalThis.indexedDB) {
  if (!idb) return new MemoryRecords();
  try {
    const { db, created } = await connect(idb);
    return new IdbRecords(idb, db, created);
  } catch {
    return new MemoryRecords();
  }
}

/** At most this many notes in the event log (meta "events"). */
export const MAX_EVENTS = 200;

/**
 * The records with their rules on top of a backend (a promise of one is fine).
 * storage: navigator.storage (persist / estimate), or a stand-in in tests. now(): the time of
 * the event log's notes (ms).
 *
 * on(fn) hears every change this page makes: fn(kind), kind 'signal' | 'candle' | 'uptime' |
 * 'trimmed' | 'reset' | 'import' | 'cleared' (the browser deleted the database under the
 * page; it is open again, empty).
 */
export class RecordStore {
  constructor(backend = openRecords(), { storage = globalThis.navigator?.storage ?? null, now = () => Date.now() } = {}) {
    this.backend = Promise.resolve(backend);
    this.storage = storage;
    this.now = now;
    this.warning = false; // the storage is nearly full: the summary asks for an Export
    this.listeners = new Set();
    this.epoch = 0; // raised the moment the browser deleted the records under the page
    this.eventEdits = Promise.resolve(); // the event log is read and written one change at a time
    this.ready = this.backend.then(async (b) => {
      b.onCleared = () => this.#cleared();
      // the page found no records storage: the first start, or the browser's data was cleared while it was closed
      if (b.created) await this.addEvent('newStorage');
    }).catch(() => {});
  }

  /** Listens to this page's changes; returns the function that stops it. */
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  #emit(kind) { for (const fn of this.listeners) try { fn(kind); } catch { /* the listener's own trouble */ } }

  async #cleared() {
    this.epoch++;
    this.warning = false;
    try { await this.addEvent('storageCleared'); } catch { /* noted when it can be */ }
    this.#emit('cleared');
  }

  /** Asks once for storage the browser will not clear by itself; true when granted. */
  async persist() {
    try { return (await this.storage?.persisted?.()) || (await this.storage?.persist?.()) || false; } catch { return false; }
  }

  /** The first call for a signal's candle writes it and returns true; any later one (any tab) false. */
  async addSignal(rec) {
    const added = await (await this.backend).add('signals', rec.id, rec);
    if (added) this.#emit('signal');
    return added;
  }
  async putSignal(rec) { await (await this.backend).put('signals', rec.id, rec); this.#emit('signal'); }
  async getSignal(id) { return (await this.backend).get('signals', id); }
  async signals() { return (await this.backend).all('signals'); }

  async addCandle(rec) {
    const added = await (await this.backend).add('candles', rec.id, rec);
    if (added) { this.#emit('candle'); await this.checkSpace(); }
    return added;
  }
  async putCandle(rec) { await (await this.backend).put('candles', rec.id, rec); this.#emit('candle'); }
  async getCandle(id) { return (await this.backend).get('candles', id); }
  async candles() { return (await this.backend).all('candles'); }

  /** One part of the uptime log: { key, tab, start, end, state } (times in ms). */
  async putUptime(seg) { await (await this.backend).put('uptime', seg.key, seg); this.#emit('uptime'); }
  async uptime() { return (await this.backend).all('uptime'); }

  async meta(key) { return (await this.backend).get('meta', key); }
  async setMeta(key, value) { return (await this.backend).put('meta', key, value); }

  /**
   * A note in the event log (written into the Export as file.events): { at (ISO UTC), type,
   * ...extra }. Types: newStorage, storageCleared, restored, backupStarted.
   */
  addEvent(type, extra = {}) {
    const note = { at: new Date(this.now()).toISOString(), type, ...extra };
    return this.#editEvents((list) => [...list, note]);
  }

  /** Changes the event log: fn(list) → the new list; one change at a time (no note lost between two). */
  #editEvents(fn) {
    const run = async () => {
      const list = (await this.meta('events')) ?? [];
      const next = fn(list);
      if (JSON.stringify(next) !== JSON.stringify(list)) await this.setMeta('events', next.slice(-MAX_EVENTS));
    };
    const p = this.eventEdits.then(run, run);
    this.eventEdits = p.catch(() => {});
    return p;
  }

  /** Everything the Export, the summary and the backup file read. */
  async allData() {
    const [signals, candles, uptime, lastReset, trimmed, events] = await Promise.all([
      this.signals(), this.candles(), this.uptime(), this.meta('lastReset'), this.meta('trimmedCandles'), this.meta('events'),
    ]);
    return { signals, candles, uptime, lastReset: lastReset ?? null, trimmed: trimmed ?? 0, events: events ?? [] };
  }

  /**
   * Brings records back from a file (an Export or the backup file, read by fromExport()):
   * adds what is missing here, never deletes anything (mergeRecords). Returns the numbers
   * added: { signals, candles, uptime }. A "restored" note is written when records came back.
   */
  async importRecords(incoming, { file = null } = {}) {
    const local = await this.allData();
    const m = mergeRecords(local, incoming);
    const b = await this.backend;
    if (m.signals.length) await b.putAll('signals', m.signals.map((r) => [r.id, r]));
    if (m.candles.length) await b.putAll('candles', m.candles.map((r) => [r.id, r]));
    if (m.uptime.length) await b.putAll('uptime', m.uptime.map((u) => [u.key, u]));
    if (m.lastReset !== local.lastReset) await this.setMeta('lastReset', m.lastReset);
    if (m.trimmed !== local.trimmed) await this.setMeta('trimmedCandles', m.trimmed);
    const note = m.signals.length || m.candles.length ? [{ at: new Date(this.now()).toISOString(), type: 'restored', file, signals: m.signals.length, candles: m.candles.length }] : [];
    await this.#editEvents((list) => [...mergeEvents(list, incoming.events, m.lastReset), ...note]);
    const added = { signals: m.signals.length, candles: m.candles.length, uptime: m.uptime.length };
    if (added.signals || added.candles || added.uptime) this.#emit('import');
    return added;
  }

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
    this.#emit('trimmed');
    return drop.length;
  }

  /**
   * Reset: deletes the records only (signals, candles, uptime, the counts, claims and the
   * event log) and notes the time; the instructions live in code, the settings in
   * localStorage, and the backup file's handle stays (the backup file is written again at
   * once, empty: src/records/backup.js).
   */
  async reset(now = Date.now()) {
    await this.eventEdits; // a note on its way is written before, not after
    const b = await this.backend;
    await b.clear(['signals', 'candles', 'uptime']);
    await b.delete('meta', (await b.keys('meta')).filter((k) => k !== BACKUP_KEY));
    await this.setMeta('lastReset', now);
    this.warning = false;
    this.#emit('reset');
  }
}
