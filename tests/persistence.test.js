import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDepth } from '../src/analyzers/liquidity.js';
import { HighLowTracker } from '../src/analyzers/highLow.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { ambiguousSeconds, highFirst, resolveOrder } from '../src/data/tradeOrder.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { MemoryBackend, openCache } from '../src/store/db.js';
import { BookStore, BOOK_RETAIN_MS, packBook, unpackBook } from '../src/store/bookStore.js';
import { TIMEFRAMES } from '../src/config.js';

const H = 3_600_000;
const T = Date.UTC(2026, 0, 5, 10);
const ctx = { atr: 400, sigma1s: 0.00006, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (t, o, c, v = 0.1, bv = 0.06) => ({ t, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n: 2 });
const depth = (mid, bidQ = 1, askQ = 1) => parseDepth({
  bids: Array.from({ length: 20 }, (_, i) => [String(mid - 0.01 - i), String(i === 3 ? bidQ * 4 : bidQ)]),
  asks: Array.from({ length: 20 }, (_, i) => [String(mid + 0.01 + i), String(askQ)]),
});
/** A deterministic M15 candle of 1s bars and books (books every second). */
function hour(openTime, seconds = 900) {
  const bars = [], books = [];
  let o = 100_000, seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < seconds; i++) {
    const c = o + (r() - 0.45) * 6;
    bars.push(bar(openTime + i * 1000, o, c, 0.05 + r() * 0.2, 0.02 + r() * 0.1));
    books.push({ t: openTime + i * 1000 + 300, book: depth(c, 0.5 + r() * 2, 0.5 + r() * 2) });
    o = c;
  }
  return { bars, books };
}
const liveRun = (openTime, bars, books, from = 0) => {
  const s = new CandleSession(openTime, 100_000, ctx);
  for (let i = 0; i < bars.length; i++) {
    if (i >= from) s.addBook(books[i].book, books[i].t);
    s.addBar(bars[i]);
  }
  return s;
};
const strip = (liq) => JSON.parse(JSON.stringify(liq));

test('book record packs and unpacks to the exact parseDepth() shape', () => {
  const b = depth(100_000, 2, 1);
  assert.deepEqual(unpackBook(packBook(5, b)), { t: 5, book: b });
});

test('BookStore: merges stored and recent books, flushes, keeps 15 min only', async () => {
  // 15 minutes: enough to replay the longest running candle (M15) after a reload, nothing older
  assert.equal(BOOK_RETAIN_MS, 15 * 60_000);
  assert.equal(BOOK_RETAIN_MS, Math.max(...Object.values(TIMEFRAMES).map((tf) => tf.ms)));
  const backend = new MemoryBackend();
  const a = new BookStore(backend);
  for (let i = 0; i < 5; i++) a.add(T + i * 1000, depth(100_000 + i));
  a.add(T + 2000, depth(1)); // out of order: ignored
  await a.flush();
  assert.equal((await backend.booksBetween(T, T + H)).length, 5);
  // a reloaded page sees the old books and its own new ones
  const b = new BookStore(backend);
  b.add(T + 9000, depth(100_009));
  const got = await b.between(T, T + H);
  assert.deepEqual(got.map((x) => x.t), [T, T + 1000, T + 2000, T + 3000, T + 4000, T + 9000]);
  assert.equal(got[1].book.bestBid, 100_000 + 1 - 0.01);
  await b.prune(T + 2000 + BOOK_RETAIN_MS);
  assert.deepEqual((await backend.booksBetween(0, Infinity)).map((x) => x.t), [T + 2000, T + 3000, T + 4000]);
});

test('without IndexedDB the cache falls back to memory', async () => {
  const db = await openCache(undefined);
  await db.putSeconds([{ t: 1000, c: 1 }]);
  assert.deepEqual(await db.secondsFrom(0), [{ t: 1000, c: 1 }]);
  const broken = { open() { throw new Error('denied'); } };
  assert.ok((await openCache(broken)) instanceof MemoryBackend);
});

test('an older cache is upgraded: books and seconds stay, any other store is deleted', async () => {
  const stores = new Set(['books', 'seconds', 'kv']);
  const db = {
    get objectStoreNames() { return Object.assign([...stores], { contains: (n) => stores.has(n) }); },
    createObjectStore: (n) => stores.add(n),
    deleteObjectStore: (n) => stores.delete(n),
  };
  const idb = { open() { const req = { result: db }; setTimeout(() => { req.onupgradeneeded(); req.onsuccess(); }); return req; } };
  assert.ok(!((await openCache(idb)) instanceof MemoryBackend));
  assert.deepEqual([...stores].sort(), ['books', 'seconds']);
});

test('reload mid-candle: replaying stored books gives the same Liquidity as a page open all along', () => {
  const { bars, books } = hour(T);
  const live = liveRun(T, bars, books);
  const reloaded = replay(new CandleSession(T, 100_000, ctx), bars, books);
  assert.deepEqual(strip(reloaded.snapshot().liquidity), strip(live.snapshot().liquidity));
  assert.equal(reloaded.snapshot().pressure.bookImbalance, live.snapshot().pressure.bookImbalance);
  assert.equal(reloaded.liquidity.samples, 900);
});

test('a stale book (page was closed) is not used as the current Book Imbalance', () => {
  const { bars, books } = hour(T);
  // book only for the first 5 minutes, then the page was closed
  const s = replay(new CandleSession(T, 100_000, ctx), bars, books.slice(0, 300));
  assert.equal(s.snapshot().pressure.bookImbalance, null);
  assert.equal(s.liquidity.samples, 300);
});

test('live bars record whether the high or the low came first', () => {
  const out = [];
  const b = new SecondBarBuilder((x) => out.push(x));
  b.reset(T, 100);
  for (const [p, dt] of [[100, 10], [110, 20], [90, 30], [100, 40]]) b.addTrade({ price: p, qty: 1, time: T + dt, buyerIsMaker: false });
  for (const [p, dt] of [[100, 1010], [90, 1020], [110, 1030], [105, 1040]]) b.addTrade({ price: p, qty: 1, time: T + dt, buyerIsMaker: false });
  b.addTrade({ price: 100, qty: 1, time: T + 2010, buyerIsMaker: false });
  b.addTrade({ price: 101, qty: 1, time: T + 3010, buyerIsMaker: false });
  assert.equal(out[0].hFirst, true);
  assert.equal(out[1].hFirst, false);
  assert.equal(out[2].hFirst, undefined); // one price only: no order
});

test('a known order overrides the direction guess in HighLowTracker', () => {
  // up bar (c > o) whose high came first: price rejected from the high in the same second
  const b = { t: T, o: 100, h: 200, l: 50, c: 140 };
  const guess = new HighLowTracker(100, tol);
  guess.update(b);
  const known = new HighLowTracker(100, tol);
  known.update({ ...b, hFirst: true });
  assert.equal(guess.high.rejections, 0); // guessed o → l → h → c: c is 60 below h, not yet a rejection
  assert.equal(known.high.rejections, 1); // real o → h → l: 150 below the high
});

test('only seconds whose order can matter are checked, within the limit, and errors stop quietly', async () => {
  const bars = [
    { t: T, o: 100, h: 101, l: 99, c: 100 },           // range 2 < touchTol: skip
    { t: T + 1000, o: 100, h: 130, l: 80, c: 110 },    // both sides, near extremes: check
    { t: T + 2000, o: 110, h: 120, l: 110, c: 115 },   // not below its open: skip
    { t: T + 3000, o: 100, h: 125, l: 75, c: 90, hFirst: true }, // already known: skip
    { t: T + 4000, o: 100, h: 129, l: 81, c: 100 },    // check
    { t: T + 5000, o: 100, h: 131, l: 79, c: 100 },    // check
  ];
  assert.deepEqual(ambiguousSeconds(bars, 100, tol).map((b) => b.t), [T + 1000, T + 4000, T + 5000]);
  assert.equal(highFirst(bars[1], [{ p: '100' }, { p: '80' }, { p: '130' }]), false);
  assert.equal(highFirst(bars[1], [{ p: '100' }, { p: '130' }]), true); // low not in the truncated list
  assert.equal(highFirst(bars[1], [{ p: '100' }]), null);
  const cache = new Map();
  let calls = 0;
  await resolveOrder(bars, 100, tol, {
    cache, limit: 2, parallel: 1,
    fetchTrades: async (from) => { calls++; if (from === T + 4000) throw new Error('429'); return [{ p: '130' }, { p: '80' }]; },
  });
  assert.equal(calls, 2);
  assert.equal(bars[1].hFirst, true);
  assert.equal(bars[4].hFirst, undefined);
  assert.equal(bars[5].hFirst, undefined); // over the limit
  assert.equal(cache.get(T + 1000), true);
  // second call reuses the cache, no request for it again
  await resolveOrder(bars, 100, tol, { cache, limit: 0, fetchTrades: async () => { throw new Error('no'); } });
  assert.equal(bars[1].hFirst, true);
});
