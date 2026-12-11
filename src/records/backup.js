import { exportText, parseExport } from './exportFile.js';
import { fromExport, isRecordsFile, mergeRecords, withMerged, madeAt } from './merge.js';
import { BACKUP_KEY } from './recordStore.js';
import { diag } from '../core/diag.js';

/**
 * The backup file (README "ব্যাকআপ ফাইল"): one .md file on the phone or computer, outside
 * the browser, that the app keeps up to date by itself. It is a whole Export file (the AI
 * instructions first, then every record), marked file.backup = true, so it can go to an AI
 * as it is, and it brings the records back (Use existing file) after the browser's data was
 * cleared. Until Reset, nothing in it is ever lost:
 *   - before writing, the file is read whenever it may hold something not here (the first
 *     write, the browser deleted the records under the page, the file was written by another
 *     tab, old candle records were trimmed here) and what is missing here comes back first
 *     (mergeRecords never deletes);
 *   - a file that is not a records file of this app is never written over;
 *   - a chosen file (Use existing file) that holds records from before the last Reset here
 *     (an older Export, say) is not taken either: writing the backup into it would delete them;
 *   - Reset writes it again at once, empty, like the records here (the newer Reset time
 *     counts in every merge, so an older copy cannot bring reset records back).
 * Writing needs the File System Access API (Chrome 132+ on Android, Chrome / Edge on a
 * computer). Its handle is kept in the records database (meta "backupFile"); clearing the
 * browser's data deletes that handle too, so the file is chosen once again afterwards
 * (Use existing file): the records come back from it. Writes: soon after a signal or its
 * result, every few minutes otherwise, and at once when the page is hidden or closed.
 */

export const BACKUP_NAME = 'btc-m5-records-backup.md';
const LOCK = 'btc-m5-records-backup';
const TYPES = [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }];
/** How long after a change the file is written (ms). */
export const BACKUP_DELAY = Object.freeze({ signal: 5_000, import: 2_000, trimmed: 60_000, candle: 600_000, uptime: 1_800_000, retry: 60_000 });
/** The least time between two writes for a signal (its result comes minutes later anyway). */
export const SIGNAL_GAP_MS = 30_000;

/** Can this browser keep a file up to date? */
export function backupSupported(w = globalThis) {
  return typeof w?.showSaveFilePicker === 'function' && typeof w?.showOpenFilePicker === 'function';
}

const notRecords = (name) => Object.assign(new Error(`${name} is not a records file of this app (an Export or backup file), so it was not changed`), { name: 'NotRecordsError' });

/** A file of this app (parseExport's object), null when the file is empty; any other file throws NotRecordsError. */
export async function readRecordsFile(file) {
  const text = await file.text();
  if (!text.trim()) return null;
  let d = null;
  try { d = parseExport(text); } catch { /* not ours */ }
  if (!isRecordsFile(d)) throw notRecords(file.name ?? 'the file');
  return d;
}

/** Only what a merge adds, as records to merge again at the next write. */
const leftover = (m) => ({ signals: m.signals, candles: m.candles, uptime: m.uptime, lastReset: null, trimmed: 0, events: [] });

export class RecordBackup {
  /**
   * store: RecordStore. win: the window (pickers, document). locks: navigator.locks (one
   * writer over every tab). timers: { setTimeout, clearTimeout } (tests).
   */
  constructor({ store, now = () => Date.now(), win = globalThis, locks = globalThis.navigator?.locks ?? null, timers = null } = {}) {
    Object.assign(this, { store, now, win, locks });
    this.timers = timers ?? { setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (t) => clearTimeout(t) };
    this.supported = backupSupported(win);
    this.handle = null;
    this.active = false; // allowed to write
    /** state: unsupported | checking (until init) | off | paused | saving | ok | error. */
    this.status = { state: this.supported ? 'checking' : 'unsupported', name: null, savedAt: null, bytes: null, error: null, message: null };
    this.listeners = new Set();
    this.dirty = false;
    this.gen = 0;
    this.timer = null;
    this.due = null;
    this.epoch = null; // the store's epoch when the file was last read (null: not read yet)
    this.written = null; // { size, lastModified } after the last write here
    this.extra = null; // records in the file that are not here (kept in the file)
    this.keepTrimmed = false;
    this.restoring = false;
    this.writing = Promise.resolve();
    this.tapWait = null;
    this.tapAsked = false;
    store.on((kind) => this.changed(kind));
  }

  /** Hears the status now and at every change; returns the function that stops it. */
  on(fn) { this.listeners.add(fn); fn(this.status); return () => this.listeners.delete(fn); }
  #set(patch) {
    this.status = { ...this.status, ...patch };
    for (const fn of this.listeners) try { fn(this.status); } catch { /* the listener's own trouble */ }
    return this.status;
  }

  /** At the start: the file chosen before, written at once when the browser still allows it. */
  async init() {
    if (!this.supported) return this.status;
    let h = null;
    try { await this.store.ready; h = await this.store.meta(BACKUP_KEY); } catch { /* none */ }
    if (!h || typeof h.getFile !== 'function') return this.#set({ state: 'off' });
    this.handle = h;
    this.#set({ name: h.name });
    if (await this.#permitted(false)) {
      this.active = true;
      await this.save();
    } else this.#pause();
    return this.status;
  }

  /** May the file be written? ask: show the browser's question (needs a tap). */
  async #permitted(ask, h = this.handle) {
    if (typeof h?.queryPermission !== 'function') return true;
    const opts = { mode: 'readwrite' };
    try {
      if ((await h.queryPermission(opts)) === 'granted') return true;
      return ask && (await h.requestPermission(opts)) === 'granted';
    } catch { return false; }
  }

  #pause() {
    this.active = false;
    this.#set({ state: 'paused', error: null });
    this.#waitForTap();
  }

  /** The browser asks again after a restart: the first tap anywhere on the page asks it (once). */
  #waitForTap() {
    const doc = this.win.document;
    if (this.tapWait || this.tapAsked || !doc?.addEventListener) return;
    this.tapWait = (e) => {
      if (e?.target?.closest?.('[data-backup]')) return; // the backup's own buttons ask themselves
      doc.removeEventListener('click', this.tapWait, true);
      this.tapWait = null;
      this.tapAsked = true;
      if (this.status.state === 'paused') this.resume();
    };
    doc.addEventListener('click', this.tapWait, true);
  }

  /** Resume (a tap): asks the browser again, then writes. */
  resume() {
    if (!this.handle) return Promise.resolve(false);
    this.resuming ??= (async () => {
      if (!(await this.#permitted(true))) { this.#pause(); return false; }
      this.active = true;
      return this.save();
    })().finally(() => { this.resuming = null; });
    return this.resuming;
  }

  /** Create backup file: a new file (the phone's own storage is the safest place). */
  async create() {
    this.#set({ message: null });
    let h;
    try { h = await this.win.showSaveFilePicker({ suggestedName: BACKUP_NAME, types: TYPES }); } catch (e) { return this.#picked(e); }
    return this.#adopt(h);
  }

  /** Use existing file: the records in it come back, and it is kept up to date from now on. */
  async open() {
    this.#set({ message: null });
    let h;
    try { [h] = await this.win.showOpenFilePicker({ types: TYPES, multiple: false }); } catch (e) { return this.#picked(e); }
    return this.#adopt(h);
  }

  /** Restore from file (every browser): reads an Export or backup file; writes nothing to it. */
  async restoreFile(file) {
    this.#set({ message: null });
    try {
      const d = await readRecordsFile(file);
      if (!d) throw new Error(`${file.name} is empty`);
      const added = await this.#restore(d, file.name);
      if (!added.signals && !added.candles) this.#set({ message: `Nothing new in ${file.name}: every record in it is here already.` });
      return added;
    } catch (e) { this.#set({ message: e.message }); diag.log('warn', `restore: ${e.message}`); return null; }
  }

  #picked(e) {
    if (e?.name !== 'AbortError') { this.#set({ message: `The file could not be used: ${e?.message ?? e}` }); diag.log('warn', `backup pick: ${e?.message}`); }
    return false;
  }

  async #restore(d, name) {
    this.restoring = true;
    try {
      const added = await this.store.importRecords(fromExport(d), { file: name });
      if (added.signals || added.candles) this.#set({ message: `Restored ${added.signals} signal record(s) and ${added.candles} candle record(s) from ${name}.` });
      return added;
    } finally { this.restoring = false; }
  }

  /**
   * The records of a file that the last Reset here would drop (made before it): writing the
   * backup into that file would delete them from it. { signals, candles } (counts).
   */
  async #beforeReset(d) {
    const reset = await this.store.meta('lastReset');
    if (!Number.isFinite(reset)) return { signals: 0, candles: 0 };
    const f = fromExport(d);
    return {
      signals: f.signals.filter((r) => madeAt.signal(r) < reset).length,
      candles: f.candles.filter((r) => madeAt.candle(r) < reset).length,
    };
  }

  /** A chosen file becomes the backup file: its records come in first, then it is written. */
  async #adopt(h) {
    let d;
    try { d = await readRecordsFile(await h.getFile()); } catch (e) {
      this.#set({ message: e.message });
      diag.log('warn', `backup: ${e.message}`);
      return false;
    }
    if (d) {
      const old = await this.#beforeReset(d);
      if (old.signals || old.candles) {
        this.#set({ message: `${h.name} holds ${old.signals} signal record(s) and ${old.candles} candle record(s) from before the last Reset, so it was not changed (the backup would delete them). Keep it as it is, and choose Create backup file for a new file.` });
        return false;
      }
      await this.#restore(d, h.name);
    }
    this.#clearTimer();
    Object.assign(this, { handle: h, written: null, extra: null, epoch: null, active: false, dirty: true });
    try {
      await this.store.setMeta(BACKUP_KEY, h);
      await this.store.addEvent('backupStarted', { file: h.name });
    } catch (e) { diag.log('warn', `backup handle: ${e.message}`); }
    this.#set({ name: h.name, error: null, savedAt: null });
    if (!(await this.#permitted(true))) { this.#pause(); return false; }
    this.active = true;
    return this.save();
  }

  /** A change in the records (RecordStore.on): the file is written soon, or later. */
  changed(kind) {
    if (kind === 'import' && this.restoring) return; // written with the rest in a moment
    this.gen++;
    this.dirty = true;
    if (kind === 'cleared') { this.#afterClear(); return; }
    if (kind === 'reset') this.#set({ message: null }); // "Restored …" is about records that are gone now
    if (kind === 'trimmed') this.keepTrimmed = true;
    if (!this.active) return;
    if (kind === 'reset') { this.save(); return; }
    let wait = BACKUP_DELAY[kind] ?? BACKUP_DELAY.candle;
    if (kind === 'signal' && this.status.savedAt != null) wait = Math.max(wait, this.status.savedAt + SIGNAL_GAP_MS - this.now());
    this.#schedule(wait);
  }

  /** The browser deleted the records under the page: the handle goes back in, and the next write restores them. */
  async #afterClear() {
    if (!this.handle) return;
    try { await this.store.setMeta(BACKUP_KEY, this.handle); } catch (e) { diag.log('warn', `backup handle: ${e.message}`); }
    if (this.active) this.#schedule(500);
  }

  #schedule(wait) {
    const due = this.now() + wait;
    if (this.timer != null && this.due <= due) return;
    this.#clearTimer();
    this.due = due;
    this.timer = this.timers.setTimeout(() => { this.timer = null; this.due = null; this.save(); }, Math.max(0, wait));
  }

  #clearTimer() {
    if (this.timer != null) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.due = null;
  }

  /** The page is being hidden or closed: what is not written yet, now. */
  flush() { return this.active && this.dirty ? this.save() : Promise.resolve(false); }

  /** Writes the whole file now: one write at a time, over every tab (Web Locks). */
  save() {
    this.#clearTimer();
    const run = () => this.#write();
    const go = () => (typeof this.locks?.request === 'function' ? this.locks.request(LOCK, run) : run());
    const p = this.writing.then(go, go);
    this.writing = p.catch(() => {});
    return p;
  }

  async #write() {
    if (!this.active || !this.handle) return false;
    const h = this.handle, gen = this.gen;
    try {
      const file = await h.getFile();
      const same = this.written != null && file.size === this.written.size && file.lastModified === this.written.lastModified;
      if (!same || this.epoch !== this.store.epoch || this.keepTrimmed) {
        // it may hold records not here: read it first, so nothing in it is lost
        const epoch = this.store.epoch;
        const d = await readRecordsFile(file);
        const incoming = d ? fromExport(d) : null;
        if (d && (!same || this.epoch !== epoch)) await this.#restore(d, h.name);
        // what is still not here (old candle records trimmed for space) stays in the file
        this.extra = incoming ? leftover(mergeRecords(await this.store.allData(), { ...incoming, lastReset: null })) : null;
        this.keepTrimmed = false;
        this.epoch = epoch;
      }
      const epoch = this.store.epoch;
      let data = await this.store.allData();
      if (this.store.epoch !== epoch || this.epoch !== epoch) {
        // the browser deleted the records while they were read: never written like that
        this.dirty = true;
        this.#schedule(500);
        return false;
      }
      if (this.extra) {
        const m = mergeRecords(data, this.extra);
        this.extra = m.signals.length || m.candles.length || m.uptime.length ? leftover(m) : null;
        data = withMerged(data, m);
      }
      const text = exportText(data, this.now(), { backup: true });
      this.#set({ state: 'saving' });
      const w = await h.createWritable();
      try {
        await w.write(text);
        await w.close();
      } catch (e) {
        try { await w.abort?.(); } catch { /* gone */ }
        throw e;
      }
      const after = await h.getFile();
      this.written = { size: after.size, lastModified: after.lastModified };
      if (this.gen === gen) this.dirty = false;
      this.#set({ state: 'ok', error: null, savedAt: this.now(), bytes: after.size });
      return true;
    } catch (e) {
      this.#failed(e);
      return false;
    }
  }

  #failed(e) {
    diag.log('warn', `backup: ${e?.name}: ${e?.message}`);
    const name = e?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return this.#pause();
    if (name === 'NotFoundError') {
      this.active = false;
      return this.#set({ state: 'error', error: 'the file is gone (moved, renamed or deleted): choose it again or create a new one' });
    }
    if (name === 'NotRecordsError') {
      this.active = false;
      return this.#set({ state: 'error', error: e.message });
    }
    this.#set({ state: 'error', error: e?.message ?? String(e) });
    this.dirty = true;
    this.#schedule(BACKUP_DELAY.retry);
  }
}
