import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeIDB } from './helpers/fakeIdb.js';

/*
 * The records survive the browser (README "ব্যাকআপ ফাইল"): the store opens its database again
 * when the browser deletes it under an open page (Chrome "Clear browsing data": the Records
 * panel used to stay on "Loading…"), the backup file outside the browser keeps every record
 * until Reset, and a file (the backup or an Export) brings the records back. Nothing here
 * talks to a real browser: IndexedDB, the file and its pickers are stand-ins.
 */
const { RecordStore, MemoryRecords, openRecords, RECORDS_DB, BACKUP_KEY } = await import('../src/records/recordStore.js');
const { RecordBackup, BACKUP_NAME, BACKUP_DELAY, backupSupported, readRecordsFile } = await import('../src/records/backup.js');
const { mergeRecords, fromExport, withMerged, isRecordsFile } = await import('../src/records/merge.js');
const { exportText, parseExport } = await import('../src/records/exportFile.js');
const { signalRecord, finishSignal, candleRecord, M5_MS } = await import('../src/records/recordOf.js');
const { backupLine, BACKUP_WARN } = await import('../src/ui/signalPanel.js');
const { INSTRUCTIONS_START, INSTRUCTIONS_VERSION } = await import('../src/records/instructions.js');
const { FILE_SCHEMA_VERSION } = await import('../src/core/version.js');
const { SECTION_ORDER } = await import('../src/engine/sectionBias.js');
const { evaluateSignal } = await import('../src/engine/m5Signal.js');
const { agreementOf } = await import('../src/engine/agreement.js');
const { summarize } = await import('../src/records/summary.js');

const T0 = Date.UTC(2026, 11, 10, 14, 35);
const H = 3_600_000;
const e = (name) => Object.assign(new Error(name), { name });

// ---------- records like the app makes them ----------
const model = (bull = 90) => ({
  ready: true, net: 40, side: 'Bullish', rows: SECTION_ORDER.map((id) => ({ id, bull })),
  pointer: { net: 30 }, bull: { close: 0.7 }, closeN: 300, velocity: { delta: 4, windowSec: 15 },
  agree: { weight: 80, n: 8 }, sectionsTotal: 10, turning: false, conflict: false, volUp: false, early: false, regime: 'TREND',
});
function moment(open, off = 60, price = 100_100) {
  const m5 = model();
  // every component of a small list Up (the real list: agreement.test.js)
  const components = [1, 2, 3, 4, 5].map((g) => ({ id: `M5 c${g}`, tf: 'M5', group: g, dir: 1, conv: 1 }));
  const rule = evaluateSignal({ off, live: true, count: 0, agreement: agreementOf({ components, gates: [{ id: 'M5 TURN?', on: false }] }) });
  return {
    t: open + off * 1000, off, price, open: 100_000, sigma: 0.0005, m5, m15: model(70), m1: model(30),
    snap: { structure: { internal: { trend: 1, bos: 1, choch: -1 }, external: { trend: 'down', bos: -1, choch: 0 } }, volatility: { regime: 'Normal' } },
    atr: 120, sr: { resistance: { price: 100_250, score: 64 }, support: { price: 99_900, score: 41 } }, level: 37.5, rule,
  };
}
const info = { live: true, ranIn: 'both', dataGap: false, missingSeconds: 0, tab: 'ab12cd' };
const sig = (i, done = true) => {
  const r = signalRecord(T0 + i * M5_MS, moment(T0 + i * M5_MS), info);
  return done ? finishSignal(r, { open: 100_000, close: 100_200, source: 'live', favorable: 210, adverse: 15, atClose: null }) : r;
};
const can = (i) => candleRecord({ openTime: T0 + i * M5_MS, ohlc: { open: 1, high: 2, low: 0.5, close: 1.5 }, sigma: 0.0005, moments: {}, coveragePct: 100, live: true, source: 'live' });
const seg = (tab, start, end, state = 'live') => ({ key: `${tab}:${start}`, tab, start, end, state });

/** A store holding a few records of every kind. */
async function filled(store, n = 3) {
  for (let i = 0; i < n; i++) await store.addSignal(sig(i * 2));
  for (let i = 0; i < n; i++) await store.addCandle(can(i * 2 + 1));
  await store.putUptime(seg('a', T0 - 60_000, T0 + n * 2 * M5_MS));
  return store;
}

// ---------- stand-ins: the file, its pickers, the clock ----------
/** A file on the phone: its handle (own functions, so it is stored as it is) and its state. */
function fakeFile(name = BACKUP_NAME, text = '', { perm = 'granted', answer = 'granted' } = {}) {
  const f = { name, text, mtime: 1, perm, answer, asked: 0, writes: 0, gone: false };
  const handle = {
    name, kind: 'file',
    getFile: async () => {
      if (f.gone) throw e('NotFoundError');
      return { name, size: Buffer.byteLength(f.text), lastModified: f.mtime, text: async () => f.text };
    },
    createWritable: async () => {
      if (f.gone) throw e('NotFoundError');
      if (f.perm !== 'granted') throw e('NotAllowedError');
      let buf = '';
      return { write: async (t) => { buf += t; }, close: async () => { f.text = buf; f.mtime++; f.writes++; }, abort: async () => {} };
    },
    queryPermission: async () => f.perm,
    requestPermission: async () => { f.asked++; f.perm = f.answer; return f.perm; },
  };
  return { f, handle };
}

/** A page with the pickers (each answers the file given), a document that hears clicks, and a clock. */
function page(file = null) {
  const listeners = [];
  const doc = {
    addEventListener: (type, fn) => listeners.push({ type, fn }),
    removeEventListener: (type, fn) => { const i = listeners.findIndex((l) => l.type === type && l.fn === fn); if (i >= 0) listeners.splice(i, 1); },
    click: (target = { closest: () => null }) => { for (const l of [...listeners]) if (l.type === 'click') l.fn({ target }); },
    listeners,
  };
  const win = {
    document: doc,
    pick: file,
    showSaveFilePicker: async () => { if (!win.pick) throw e('AbortError'); return win.pick; },
    showOpenFilePicker: async () => { if (!win.pick) throw e('AbortError'); return [win.pick]; },
  };
  return win;
}

function clock(t0 = T0 + 10 * H) {
  let t = t0;
  const q = [];
  return {
    now: () => t,
    timers: {
      setTimeout: (fn, ms) => { const job = { fn, at: t + ms }; q.push(job); return job; },
      clearTimeout: (job) => { const i = q.indexOf(job); if (i >= 0) q.splice(i, 1); },
    },
    /** Moves the time on, running what is due on the way. */
    async advance(ms, backup) {
      const end = t + ms;
      for (;;) {
        q.sort((a, b) => a.at - b.at);
        if (!q.length || q[0].at > end) break;
        const job = q.shift();
        t = Math.max(t, job.at);
        job.fn();
        await backup?.writing;
      }
      t = end;
    },
    waits: () => q.map((j) => j.at - t).sort((a, b) => a - b),
  };
}

const settle = (n = 5) => new Promise((r) => { let i = 0; const go = () => (++i >= n ? r() : setTimeout(go, 0)); go(); });
async function until(cond, what = 'condition') {
  for (let i = 0; i < 200; i++) { if (await cond()) return; await settle(1); }
  assert.fail(`timed out waiting for ${what}`);
}
const fileData = (f) => parseExport(f.text);

// ---------- the database under an open page ----------
test('IndexedDB cleared under an open page: the store opens it again (no more endless "Loading…"), notes it and goes on writing', async () => {
  const idb = new FakeIDB();
  const store = new RecordStore(openRecords(idb), { storage: null, now: () => T0 + H });
  await store.ready;
  assert.deepEqual((await store.meta('events')).map((x) => x.type), ['newStorage'], 'a new, empty database is noted');
  await filled(store);
  assert.equal((await store.signals()).length, 3);
  const kinds = [];
  store.on((k) => kinds.push(k));

  // a read in flight when the browser deletes the database: it is tried again, never left failing
  const inFlight = store.signals();
  await until(() => idb.pending() > 0, 'the read to start');
  idb.refuse = 2; // the first two tries to open it again fail, as in Chrome while it is still deleting
  idb.wipe(RECORDS_DB);
  assert.equal(store.epoch, 1, 'known at once');
  assert.deepEqual(await inFlight, []);

  // everything after works on the new database
  await store.addSignal(sig(20));
  assert.equal((await store.signals()).length, 1);
  await until(() => kinds.includes('cleared'), 'the cleared notice');
  const events = (await store.meta('events')).map((x) => x.type);
  assert.ok(events.includes('storageCleared'), String(events));
  const data = await store.allData();
  assert.deepEqual([data.signals.length, data.candles.length], [1, 0]);

  // a second tab's store on the same database hears its own connection close as well
  const other = new RecordStore(openRecords(idb), { storage: null });
  await other.ready;
  assert.equal((await other.signals()).length, 1);
  idb.wipe(RECORDS_DB);
  assert.equal(other.epoch, 1);
  assert.equal(store.epoch, 2);
  assert.deepEqual(await other.signals(), []);
});

test('openRecords: a database that was already there is not "new"; one that cannot open falls back to memory', async () => {
  const idb = new FakeIDB();
  const a = new RecordStore(openRecords(idb), { storage: null });
  await a.ready;
  await a.addSignal(sig(0));
  const b = new RecordStore(openRecords(idb), { storage: null }); // the page opened again
  await b.ready;
  assert.equal((await b.signals()).length, 1);
  assert.deepEqual((await b.meta('events')).map((x) => x.type), ['newStorage'], 'noted once, at the first start');
  assert.ok((await openRecords({ open() { throw new Error('denied'); } })) instanceof MemoryRecords);
});

// ---------- merging a file into the records ----------
test('merge: adds what is missing, never deletes; the newer Reset counts; a record with its result wins; uptime only where nothing covers it', () => {
  const R = T0 + 4 * M5_MS; // a Reset between the records
  const local = { signals: [sig(6, false), sig(8)], candles: [can(7)], uptime: [seg('a', T0 + 5 * M5_MS, T0 + 9 * M5_MS)], lastReset: R, trimmed: 1, events: [{ at: new Date(R + 1000).toISOString(), type: 'restored' }] };
  const incoming = {
    signals: [sig(0), sig(2), sig(6), sig(10)], // 0 and 2 are from before the Reset here; 6 has its result in the file
    candles: [can(1), can(7), can(9)],
    uptime: [seg('file', T0, T0 + M5_MS), seg('file', T0 + 6 * M5_MS, T0 + 7 * M5_MS), seg('file', T0 + 9 * M5_MS, T0 + 10 * M5_MS)],
    lastReset: T0 - H, trimmed: 5,
    events: [{ at: new Date(T0 - 1000).toISOString(), type: 'newStorage' }, { at: new Date(R + 1000).toISOString(), type: 'restored' }, { at: new Date(R + 2000).toISOString(), type: 'storageCleared' }],
  };
  const m = mergeRecords(local, incoming);
  assert.equal(m.lastReset, R, 'the newer Reset');
  assert.deepEqual(m.signals.map((r) => r.id), [T0 + 6 * M5_MS, T0 + 10 * M5_MS], 'reset records stay out; the result fills in the open one');
  assert.equal(m.signals[0].result.source, 'live');
  assert.deepEqual(m.candles.map((r) => r.id), [T0 + 9 * M5_MS], 'candle 7 is here already');
  assert.deepEqual(m.uptime.map((u) => u.start), [T0 + 9 * M5_MS], 'only time nothing here covers (and after the Reset)');
  assert.equal(m.trimmed, 1, 'the file\'s count is from before the Reset here');
  assert.deepEqual(m.events.map((x) => x.type), ['restored', 'storageCleared'], 'each note once, none from before the Reset');
  // the record here with its result is never replaced by one without
  const m2 = mergeRecords({ ...local, signals: [sig(6)] }, { ...incoming, signals: [sig(6, false)] });
  assert.equal(m2.signals.length, 0);
  // a file after a Reset there (the browser had none): its Reset and count come with it
  const fresh = mergeRecords({ signals: [], candles: [], uptime: [], lastReset: null, trimmed: 0, events: [] }, incoming);
  assert.equal(fresh.lastReset, T0 - H);
  assert.equal(fresh.signals.length, 4);
  assert.equal(fresh.trimmed, 5);
  const all = withMerged({ signals: [sig(0, false)], candles: [], uptime: [], events: [] }, fresh);
  assert.equal(all.signals.length, 4);
  assert.equal(all.signals[0].result.source, 'live');
});

test('Export round trip: Export → wipe → read the file back → the same records, summary and uptime', async () => {
  const a = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: () => T0 + 2 * H }));
  await a.addSignal(sig(30, false)); // still waiting for its result
  await a.putUptime(seg('b', T0 + H, T0 + 2 * H, 'stale'));
  await a.setMeta('lastReset', T0 - H);
  await a.setMeta('trimmedCandles', 4);
  await a.addEvent('storageCleared');
  const text = exportText(await a.allData(), T0 + 3 * H);
  const d = parseExport(text);
  assert.ok(isRecordsFile(d));
  assert.deepEqual([d.file.backup, d.file.events.map((x) => x.type)], [false, ['storageCleared']]);

  const b = new RecordStore(new MemoryRecords(), { storage: null, now: () => T0 + 4 * H });
  const added = await b.importRecords(fromExport(d), { file: 'x.md' });
  assert.deepEqual([added.signals, added.candles], [4, 3]);
  const again = parseExport(exportText(await b.allData(), T0 + 3 * H));
  for (const k of ['signals', 'candles', 'uptime', 'summary']) assert.deepEqual(again[k], d[k], k);
  assert.deepEqual(again.file.events.map((x) => x.type), ['storageCleared', 'restored']);
  assert.deepEqual(again.file.events[1], { at: new Date(T0 + 4 * H).toISOString(), type: 'restored', file: 'x.md', signals: 4, candles: 3 });
  // a note and a restore at the same moment: both kept (the log is changed one at a time)
  const c = new RecordStore(new MemoryRecords(), { storage: null, now: () => T0 + 5 * H });
  await Promise.all([c.addEvent('storageCleared'), c.importRecords(fromExport(d), { file: 'y.md' }), c.addEvent('backupStarted', { file: 'y.md' })]);
  assert.deepEqual((await c.meta('events')).map((x) => x.type).sort(), ['backupStarted', 'restored', 'storageCleared', 'storageCleared']);
  // the same file again: nothing new, nothing noted
  assert.deepEqual(await b.importRecords(fromExport(d)), { signals: 0, candles: 0, uptime: 0 });
  assert.equal((await b.meta('events')).length, 2);
  // a file of the first schema (no file.backup, no file.events) reads the same
  const v1 = structuredClone(d);
  delete v1.file.backup;
  delete v1.file.events;
  v1.file.schemaVersion = 1;
  assert.equal(fromExport(v1).signals.length, 4);
  assert.deepEqual(fromExport(v1).events, []);
  // a file of schema 4 (app 40: no tech.notLiveSec, no summary.byForced / forcedByTrend) reads the same
  const v4 = structuredClone(d);
  for (const s of v4.signals) delete s.tech.notLiveSec;
  delete v4.summary.byForced;
  delete v4.summary.forcedByTrend;
  v4.file.schemaVersion = 4;
  assert.equal(fromExport(v4).signals.length, 4);
  assert.equal(summarize({ signals: fromExport(v4).signals }).summary.signals, summarize({ signals: fromExport(d).signals }).summary.signals);
  // a file of schema 5 (app 41, rule 2: tier, model, quota; no strength, no agree, no closest) reads the same,
  // and the summary keeps its old signals out of the rule-3 parts
  const v5 = structuredClone(d);
  for (const s of v5.signals) {
    Object.assign(s, { tier: 'quota', modelProb: 0.56, quota: { count: 1, slot: 4, need: 0, forced: true } });
    delete s.strength;
    delete s.atSignal.agree;
    s.tech.ruleVersion = 2;
  }
  v5.file.schemaVersion = 5;
  assert.equal(fromExport(v5).signals.length, 4);
  const old = summarize({ signals: fromExport(v5).signals }).summary;
  assert.equal(old.signals, summarize({ signals: fromExport(d).signals }).summary.signals);
  assert.deepEqual([old.byStrength, old.hours.fullHours], [{}, 0]);
  // a file of schema 6 (app 42, rule 3: no agree.none / eiCode / familyCode / recentNet) reads the same
  const v6 = structuredClone(d);
  for (const s of v6.signals) {
    for (const k of ['none', 'eiCode', 'familyCode', 'recentNet']) delete s.atSignal.agree[k];
    s.tech.ruleVersion = 3;
  }
  v6.file.schemaVersion = 6;
  assert.equal(fromExport(v6).signals.length, 4);
  assert.equal(summarize({ signals: fromExport(v6).signals }).summary.signals, summarize({ signals: fromExport(d).signals }).summary.signals);
  assert.equal(FILE_SCHEMA_VERSION, 7);
  assert.equal(INSTRUCTIONS_VERSION, 6);
  // anything else is not a records file
  assert.throws(() => fromExport({ hello: 1 }), /not a records file/);
  await assert.rejects(readRecordsFile({ name: 'notes.md', text: async () => '# my notes' }), { name: 'NotRecordsError' });
  assert.equal(await readRecordsFile({ name: 'new.md', text: async () => '' }), null, 'an empty file is a new one');
});

// ---------- the backup file ----------
test('backup: not offered where the browser cannot write a file (Restore from file still works there)', async () => {
  const store = new RecordStore(new MemoryRecords(), { storage: null });
  const backup = new RecordBackup({ store, win: {} });
  assert.equal(backupSupported({}), false);
  assert.equal((await backup.init()).state, 'unsupported');
  const src = await filled(new RecordStore(new MemoryRecords(), { storage: null }));
  const exp = exportText(await src.allData(), T0 + H);
  const added = await backup.restoreFile({ name: 'btc-m5-records-20261210-2035.md', text: async () => exp });
  assert.deepEqual([added.signals, added.candles], [3, 3]);
  assert.match(backup.status.message, /Restored 3 signal record\(s\) and 3 candle record\(s\)/);
  assert.equal((await store.signals()).length, 3);
  assert.equal(await backup.restoreFile({ name: 'notes.md', text: async () => 'hello' }), null);
  assert.match(backup.status.message, /not a records file/);
});

test('backup: Create backup file writes the whole Export into it (instructions first, marked as the backup), and keeps its handle', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile();
  const win = page(handle);
  const backup = new RecordBackup({ store, win, now: c.now, timers: c.timers, locks: null });
  assert.equal(backup.status.state, 'checking', 'no ⚠ before it looked');
  assert.equal((await backup.init()).state, 'off');
  assert.equal(await backup.create(), true);
  assert.equal(backup.status.state, 'ok');
  assert.equal(backup.status.savedAt, c.now());
  assert.ok(f.text.startsWith(INSTRUCTIONS_START), 'the AI instructions at the start');
  assert.match(f.text, /ফাইলের ধরন: অ্যাপের স্বয়ংক্রিয় ব্যাকআপ ফাইল/);
  const d = fileData(f);
  assert.deepEqual([d.file.backup, d.signals.length, d.candles.length], [true, 3, 3]);
  assert.equal(await store.meta(BACKUP_KEY), handle);
  assert.deepEqual((await store.meta('events')).map((x) => x.type), ['backupStarted']);
  // the panel's line: saved, with the file's name and size
  assert.match(backupLine(backup.status, () => '20:35:00').text, /btc-m5-records-backup\.md\): saved 20:35:00 · \d+ KB/);
  // a cancelled picker changes nothing
  win.pick = null;
  assert.equal(await backup.create(), false);
  assert.equal(backup.status.state, 'ok');
});

test('backup: when it is written — a signal soon, a candle record within minutes, uptime rarely, and everything when the page is hidden', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile();
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.create();
  assert.equal(f.writes, 1);
  await store.putUptime(seg('a', T0, T0 + 9 * H));
  assert.deepEqual(c.waits(), [BACKUP_DELAY.uptime]);
  await store.addCandle(can(41));
  assert.deepEqual(c.waits(), [BACKUP_DELAY.candle], 'the sooner one');
  await store.addSignal(sig(42));
  assert.deepEqual(c.waits(), [Math.max(BACKUP_DELAY.signal, 30_000)], 'a signal: soon (not twice in 30 s)');
  await c.advance(29_000, backup);
  assert.equal(f.writes, 1);
  await c.advance(2_000, backup);
  assert.equal(f.writes, 2);
  assert.equal(fileData(f).signals.length, 4);
  // the page is hidden: what is not written yet, now
  await store.putUptime(seg('a', T0, T0 + 10 * H));
  await backup.flush();
  assert.equal(f.writes, 3);
  assert.equal(await backup.flush(), false, 'nothing new: not written again');
  assert.equal(f.writes, 3);
});

test('backup: Reset empties the file at once, like the records here; the file and its handle stay', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile();
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.create();
  await store.claim('sound:1');
  await store.reset(c.now());
  await backup.writing;
  const d = fileData(f);
  assert.deepEqual([d.signals.length, d.candles.length, d.uptime.length, d.file.events.length], [0, 0, 0, 0]);
  assert.equal(d.file.lastReset, new Date(c.now()).toISOString());
  assert.equal(await store.meta(BACKUP_KEY), handle, 'the handle is not a record: Reset keeps it');
  assert.equal(await store.meta('claim:sound:1'), null);
  // the page opened again: the file is found and written on
  const again = new RecordBackup({ store, win: page(), now: c.now, timers: c.timers, locks: null });
  await again.init();
  assert.equal(again.status.state, 'ok');
  await store.addSignal(sig(50));
  await again.flush();
  assert.deepEqual(fileData(f).signals.map((s) => s.id), [T0 + 50 * M5_MS]);
});

test('backup: the browser deletes the records while the app is open → they come back from the file, and the file keeps them all', async () => {
  const idb = new FakeIDB();
  const c = clock();
  const store = await filled(new RecordStore(openRecords(idb), { storage: null, now: c.now }), 4);
  const { f, handle } = fakeFile();
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.create();
  assert.equal(fileData(f).signals.length, 4);

  idb.wipe(RECORDS_DB); // Chrome: Clear browsing data → Cookies and other site data
  await store.addSignal(sig(60)); // the app goes on: a new signal in the empty database
  await until(async () => (await store.meta(BACKUP_KEY)) === handle, 'the handle to be written back');
  await c.advance(1_000, backup);
  await until(async () => (await store.signals()).length === 5, 'the records to come back');
  const d = fileData(f);
  assert.deepEqual(d.signals.map((s) => s.id), [0, 2, 4, 6, 60].map((i) => T0 + i * M5_MS));
  assert.equal(d.candles.length, 4);
  const types = d.file.events.map((x) => x.type);
  assert.ok(types.includes('storageCleared') && types.includes('restored'), String(types));
  assert.equal(backup.status.state, 'ok');
});

test('backup: data cleared while the app was closed → Use existing file brings every record back and goes on writing to it', async () => {
  const c = clock();
  const before = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }), 5);
  await before.setMeta('lastReset', T0 - H);
  const { f, handle } = fakeFile();
  await new RecordBackup({ store: before, win: page(handle), now: c.now, timers: c.timers, locks: null }).create();

  // a fresh browser storage: no records, no handle
  const store = new RecordStore(new MemoryRecords(), { storage: null, now: c.now });
  const win = page(handle);
  const backup = new RecordBackup({ store, win, now: c.now, timers: c.timers, locks: null });
  assert.equal((await backup.init()).state, 'off');
  assert.ok(BACKUP_WARN.includes('off'));
  await store.addSignal(sig(70)); // the app ran a while before the file was chosen again
  assert.equal(await backup.open(), true);
  assert.match(backup.status.message, /Restored 5 signal record\(s\) and 5 candle record\(s\)/);
  const data = await store.allData();
  assert.deepEqual([data.signals.length, data.candles.length, data.lastReset], [6, 5, T0 - H]);
  const d = fileData(f);
  assert.deepEqual([d.signals.length, d.candles.length, d.file.lastReset], [6, 5, new Date(T0 - H).toISOString()]);
});

test('backup: a file that is not a records file is never written over', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile('notes.md', '# my notes\n');
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.init();
  assert.equal(await backup.create(), false);
  assert.equal(f.text, '# my notes\n');
  assert.equal(backup.status.state, 'off');
  assert.match(backup.status.message, /notes\.md is not a records file/);
  assert.equal(await store.meta(BACKUP_KEY), null);
  // the backup file changed into something else outside the app: not written over either
  const good = fakeFile();
  backup.win.pick = good.handle;
  await backup.create();
  good.f.text = 'something else';
  good.f.mtime++;
  await store.addSignal(sig(80));
  await backup.flush();
  assert.equal(good.f.text, 'something else');
  assert.equal(backup.status.state, 'error');
  assert.deepEqual(backupLine(backup.status).buttons.map((b) => b[0]), ['resume', 'open', 'create']);
});

test('backup: Use existing file never deletes records from before the last Reset (an older Export): the file stays as it was', async () => {
  const c = clock();
  // an Export made before the Reset: 3 signals and 3 candle records
  const old = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }), 3);
  const exported = exportText(await old.allData(), T0 + 2 * H);
  // after a Reset, the user picks that Export as the backup file
  const store = new RecordStore(new MemoryRecords(), { storage: null, now: c.now });
  await store.reset(T0 + 3 * H);
  const { f, handle } = fakeFile('btc-m5-records-20261212-0003.md', exported);
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.init();
  assert.equal(await backup.open(), false);
  assert.equal(f.text, exported, 'not written over');
  assert.equal(f.writes, 0);
  assert.match(backup.status.message, /3 signal record\(s\) and 3 candle record\(s\) from before the last Reset/);
  assert.match(backup.status.message, /Create backup file/);
  assert.equal(await store.meta(BACKUP_KEY), null, 'not kept as the backup file');
  assert.deepEqual((await store.meta('events')) ?? [], [], 'no backupStarted note');
  // Create backup file with a new name works as before
  const fresh = fakeFile();
  backup.win.pick = fresh.handle;
  assert.equal(await backup.create(), true);
  assert.ok(fresh.f.text.startsWith(INSTRUCTIONS_START));
  // a file with records from after the Reset only is taken as before (records come in, nothing lost)
  const after = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }), 2);
  const later = await after.allData();
  const shifted = { ...later, signals: later.signals.map((r) => ({ ...r, id: r.id + 4 * H, signalAtUtc: new Date(Date.parse(r.signalAtUtc) + 4 * H).toISOString() })), candles: [], uptime: [], lastReset: T0 + 3 * H };
  const store2 = new RecordStore(new MemoryRecords(), { storage: null, now: c.now });
  await store2.reset(T0 + 3 * H);
  const kept = fakeFile('mine.md', exportText(shifted, T0 + 5 * H));
  const b2 = new RecordBackup({ store: store2, win: page(kept.handle), now: c.now, timers: c.timers, locks: null });
  await b2.init();
  assert.equal(await b2.open(), true);
  assert.equal((await store2.signals()).length, 2);
});

test('backup: after a restart the browser may ask again: paused, the first tap anywhere asks (once), Resume asks too', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile(BACKUP_NAME, '', { perm: 'prompt', answer: 'denied' });
  await store.setMeta(BACKUP_KEY, handle);
  const win = page();
  const backup = new RecordBackup({ store, win, now: c.now, timers: c.timers, locks: null });
  assert.equal((await backup.init()).state, 'paused');
  assert.equal(f.asked, 0, 'never asked without a tap');
  await store.addSignal(sig(90));
  assert.equal(f.writes, 0);
  // a tap on the backup's own buttons is theirs
  win.document.click({ closest: (sel) => (sel === '[data-backup]' ? {} : null) });
  assert.equal(f.asked, 0);
  // the first tap anywhere else: the browser asks; "Don't allow": paused, and not asked again by taps
  win.document.click();
  await until(() => f.asked === 1, 'the question');
  await settle();
  assert.equal(backup.status.state, 'paused');
  win.document.click();
  await settle();
  assert.equal(f.asked, 1);
  // Resume backup: asked again; "Allow": written at once, with every record
  f.answer = 'granted';
  assert.equal(await backup.resume(), true);
  assert.equal(backup.status.state, 'ok');
  assert.equal(fileData(f).signals.length, 4);
});

test('backup: a Reset while it was paused still counts when it goes on: the reset records do not come back', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile();
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.create();
  f.perm = 'prompt';
  await store.reset(c.now());
  await backup.writing;
  assert.equal(backup.status.state, 'paused');
  assert.equal(fileData(f).signals.length, 3, 'not written while paused');
  // a new page: the file is read first, but its records are from before the Reset
  const again = new RecordBackup({ store, win: page(), now: c.now, timers: c.timers, locks: null });
  f.perm = 'granted';
  await again.init();
  assert.equal((await store.signals()).length, 0);
  assert.equal(fileData(f).signals.length, 0);
});

test('backup: written by another tab meanwhile, or old candle records trimmed here: nothing in the file is lost', async () => {
  const c = clock();
  let usage = 0.1;
  const storage = { estimate: async () => ({ usage, quota: 1 }) };
  const store = await filled(new RecordStore(new MemoryRecords(), { storage, now: c.now }), 10);
  const { f, handle } = fakeFile();
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.create();
  // another tab wrote the file with a record this page has not got
  const other = fileData(f);
  const d = parseExport(exportText({ ...fromExport(other), signals: [...other.signals, sig(99)], uptime: [] }, c.now(), { backup: true }));
  f.text = exportText({ ...fromExport(d) }, c.now(), { backup: true });
  f.mtime++;
  await store.putUptime(seg('a', T0, T0 + 20 * H));
  await backup.flush();
  assert.ok(fileData(f).signals.some((s) => s.id === T0 + 99 * M5_MS));
  // the storage nearly full: the oldest candle record is trimmed here, but stays in the file
  usage = 0.85;
  await store.addCandle(can(101));
  assert.equal((await store.candles()).length, 10);
  await backup.flush();
  assert.equal(fileData(f).candles.length, 11);
  await store.addSignal(sig(102));
  await backup.flush();
  assert.equal(fileData(f).candles.length, 11, 'and still at the next write');
});

test('backup: the file moved or deleted: an error with the way out, not a silent loss', async () => {
  const c = clock();
  const store = await filled(new RecordStore(new MemoryRecords(), { storage: null, now: c.now }));
  const { f, handle } = fakeFile();
  const backup = new RecordBackup({ store, win: page(handle), now: c.now, timers: c.timers, locks: null });
  await backup.create();
  f.gone = true;
  await store.addSignal(sig(110));
  await backup.flush();
  assert.equal(backup.status.state, 'error');
  assert.match(backupLine(backup.status).text, /the file is gone/);
  assert.equal(backup.active, false);
});

test('panel: the backup line for every state; ⚠ on Records while there is no up-to-date backup file', () => {
  const states = ['unsupported', 'checking', 'off', 'paused', 'saving', 'ok', 'error'];
  for (const state of states) {
    const l = backupLine({ state, name: BACKUP_NAME, savedAt: T0, bytes: 2_800_000, error: 'x' }, () => '20:35:00');
    assert.ok(l.text.length > 10, state);
    assert.ok(l.buttons.every(([act]) => ['create', 'open', 'resume', 'restore'].includes(act)), state);
  }
  assert.deepEqual(backupLine({ state: 'unsupported' }).buttons, [['restore', 'Restore from file']]);
  assert.deepEqual(backupLine({ state: 'off' }).buttons.map((b) => b[0]), ['create', 'open']);
  assert.match(backupLine({ state: 'ok', name: BACKUP_NAME, savedAt: T0, bytes: 2_800_000 }, () => '20:35:00').text, /saved 20:35:00 · 2\.8 MB\. Every record stays in it until Reset/);
  assert.deepEqual([...BACKUP_WARN].sort(), ['error', 'off', 'paused']);
});
