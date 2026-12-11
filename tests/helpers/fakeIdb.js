/*
 * A small IndexedDB stand-in for the records tests: open (with upgradeneeded and its
 * oldVersion), object stores keyed out of line, transactions that run in a later task and
 * commit together (a failed request aborts the whole transaction) one after the other (as
 * a browser runs transactions that write the same stores), and wipe(): what the
 * browser does when its data is cleared under an open page (the database is deleted, every
 * open connection is closed with a "close" event, its pending transactions abort, and any
 * later transaction() on it throws InvalidStateError; `refuse` opens right after it fail
 * with AbortError, as in Chrome while the deletion is still going on).
 */
const err = (name, message = name) => Object.assign(new Error(message), { name });
// IndexedDB keeps what structured clone can copy; a browser handle it copies natively (a stand-in with functions is kept as it is)
const copy = (v) => { if (v == null) return v; try { return structuredClone(v); } catch { return v; } };
const order = (a, b) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : typeof a === 'number' ? -1 : 1);

export class FakeIDB {
  constructor() { this.dbs = new Map(); this.opened = 0; this.conns = new Set(); this.refuse = 0; }
  /** Transactions not finished yet, on every connection. */
  pending() { let n = 0; for (const c of this.conns) n += c.txs.size; return n; }

  open(name, version) {
    const req = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
    setTimeout(() => {
      // Chrome refuses an open while the cleared database is still being deleted
      if (this.refuse > 0) { this.refuse--; req.error = err('AbortError'); req.onerror?.(); return; }
      let rec = this.dbs.get(name);
      if (!rec) { rec = { version: 0, stores: new Map(), conns: new Set(), queue: Promise.resolve() }; this.dbs.set(name, rec); }
      const conn = new FakeConn(rec);
      req.result = conn;
      const old = rec.version;
      if (old < version) {
        rec.version = version;
        req.onupgradeneeded?.({ oldVersion: old, newVersion: version });
      }
      rec.conns.add(conn);
      this.conns.add(conn);
      this.opened++;
      req.onsuccess?.();
    }, 0);
    return req;
  }

  /** The browser clears the site's data while the page is open. */
  wipe(name) {
    const rec = this.dbs.get(name);
    this.dbs.delete(name);
    for (const c of [...(rec?.conns ?? [])]) c.forceClose();
  }
}

class FakeConn {
  constructor(rec) {
    this.rec = rec;
    this.closed = false;
    this.txs = new Set();
    this.onclose = null;
    this.onversionchange = null;
    this.objectStoreNames = { contains: (n) => rec.stores.has(n) };
  }
  createObjectStore(n) { this.rec.stores.set(n, new Map()); }
  close() { this.closed = true; this.rec.conns.delete(this); }
  forceClose() {
    this.close();
    for (const tx of [...this.txs]) tx.abortNow(err('AbortError', 'the connection was closed'));
    this.onclose?.();
  }
  transaction(names, mode = 'readonly') {
    if (this.closed) throw err('InvalidStateError', 'The database connection is closing.');
    const tx = new FakeTx(this, [].concat(names), mode);
    this.txs.add(tx);
    return tx;
  }
}

class FakeTx {
  constructor(conn, names, mode) {
    Object.assign(this, { conn, names, mode, ops: [], over: false, error: null, oncomplete: null, onerror: null, onabort: null });
    const rec = conn.rec;
    rec.queue = rec.queue.then(() => new Promise((r) => setTimeout(r, 0))).then(() => this.#run());
  }
  objectStore(name) {
    if (!this.names.includes(name)) throw err('NotFoundError');
    const op = (fn) => { const req = { result: undefined, error: null, onsuccess: null, onerror: null }; this.ops.push({ req, fn }); return req; };
    return {
      add: (value, key) => op((s) => { if (s.get(name).has(key)) throw err('ConstraintError'); s.get(name).set(key, copy(value)); }),
      put: (value, key) => op((s) => { s.get(name).set(key, copy(value)); }),
      get: (key) => op((s) => copy(s.get(name).get(key))),
      getAll: () => op((s) => [...s.get(name).entries()].sort((a, b) => order(a[0], b[0])).map(([, v]) => copy(v))),
      getAllKeys: () => op((s) => [...s.get(name).keys()].sort(order)),
      count: () => op((s) => s.get(name).size),
      delete: (key) => op((s) => { s.get(name).delete(key); }),
      clear: () => op((s) => { s.get(name).clear(); }),
    };
  }
  abortNow(e) {
    if (this.over) return;
    this.over = true;
    this.conn.txs.delete(this);
    this.error = e;
    for (const { req } of this.ops) if (!req.error) { req.error = e; req.onerror?.(); }
    this.onabort?.();
  }
  // like a browser: each request's success is its own event, and the code awaiting it runs before the next one
  async #run() {
    if (this.over) return;
    // a copy of the stores it uses: committed only when every request went through
    const stage = new Map(this.names.map((n) => [n, new Map(this.conn.rec.stores.get(n))]));
    for (const { req, fn } of this.ops) {
      if (this.over) return;
      try { req.result = fn(stage); } catch (e) { req.error = e; req.onerror?.(); this.abortNow(e); return; }
      req.onsuccess?.();
      await new Promise((r) => setTimeout(r, 0));
    }
    if (this.over) return;
    for (const [n, m] of stage) this.conn.rec.stores.set(n, m);
    this.over = true;
    this.conn.txs.delete(this);
    this.oncomplete?.();
  }
}
