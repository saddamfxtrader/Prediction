import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDepth } from '../src/analyzers/liquidity.js';
import { HighLowTracker } from '../src/analyzers/highLow.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { ambiguousSeconds, highFirst, resolveOrder } from '../src/data/tradeOrder.js';
import { backfillHours, missingHours, samplesBefore } from '../src/data/backfill.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { masterBias } from '../src/engine/masterBias.js';
import { sectionBias, MIN_BOOK_COVERAGE } from '../src/engine/sectionBias.js';
import { MemoryBackend, openCache } from '../src/store/db.js';
import { BookStore, BOOK_RETAIN_MS, packBook, unpackBook } from '../src/store/bookStore.js';
import { plan, merge, unpackBars, readCache, writeCache, FULL_REFRESH_MS } from '../src/store/calibrationCache.js';
import { HistoryStore } from '../src/store/history.js';
import { SECTIONS } from '../src/ui/cards.js';

const H = 3_600_000;
const T = Date.UTC(2026, 0, 5, 10);
const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (t, o, c, v = 0.1, bv = 0.06) => ({ t, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n: 2 });
const depth = (mid, bidQ = 1, askQ = 1) => parseDepth({
  bids: Array.from({ length: 20 }, (_, i) => [String(mid - 0.01 - i), String(i === 3 ? bidQ * 4 : bidQ)]),
  asks: Array.from({ length: 20 }, (_, i) => [String(mid + 0.01 + i), String(askQ)]),
});
/** A deterministic hour of 1s bars and books (books every second). */
function hour(openTime, seconds = 1800) {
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

test('BookStore: merges stored and recent books, flushes, keeps 24 h only', async () => {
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
  await db.setKV('x', { a: 1 });
  assert.deepEqual(await db.getKV('x'), { a: 1 });
  const broken = { open() { throw new Error('denied'); } };
  assert.ok((await openCache(broken)) instanceof MemoryBackend);
});

test('reload mid-candle: replaying stored books gives the same Liquidity as a page open all along', () => {
  const { bars, books } = hour(T);
  const live = liveRun(T, bars, books);
  const reloaded = replay(new CandleSession(T, 100_000, ctx), bars, books);
  assert.deepEqual(strip(reloaded.snapshot().liquidity), strip(live.snapshot().liquidity));
  assert.equal(reloaded.snapshot().pressure.bookImbalance, live.snapshot().pressure.bookImbalance);
  assert.deepEqual(reloaded.checkpoints, live.checkpoints);
  assert.equal(reloaded.checkpoints[15].book, true);
});

test('Liquidity votes only with enough book coverage; its cards still show values', () => {
  const { bars, books } = hour(T);
  const late = liveRun(T, bars, books, 1500); // page opened at minute 25 of 30
  const s = late.snapshot();
  assert.ok(s.liquidity.coverage < MIN_BOOK_COVERAGE);
  assert.equal(sectionBias('liquidity', s), null); // the section header still waits for the gate
  // the meter keeps all ten: Liquidity with a part of its weight, by its book coverage
  const liq = masterBias(s).rows.find((r) => r.id === 'liquidity');
  assert.ok(liq.confidence > 0 && liq.confidence < 1, String(liq.confidence));
  assert.ok(Math.abs(liq.confidence - s.liquidity.coverage / MIN_BOOK_COVERAGE) < 1e-9);
  assert.equal(masterBias(s).sectionsTotal, 10);
  const card = SECTIONS.find((x) => x.id === 'liquidity').rows.flat().find((d) => d.label === 'Book Coverage');
  const [v, tone, sub] = card.get(s);
  assert.notEqual(v, 'N/A');
  assert.equal(tone, 'warn');
  assert.match(sub, /of candle · in totals from 50%/);
  const full = liveRun(T, bars, books).snapshot();
  assert.ok(full.liquidity.coverage >= 99);
  assert.ok(sectionBias('liquidity', full));
  assert.equal(masterBias(full).sectionsTotal, 10);
  assert.match(card.get(full)[2], /in totals$/);
});

test('a stale book (page was closed) is not used as the current Book Imbalance; checkpoints say so', () => {
  const { bars, books } = hour(T);
  // book only for the first 5 minutes, then the page was closed
  const s = replay(new CandleSession(T, 100_000, ctx), bars, books.slice(0, 300));
  assert.equal(s.snapshot().pressure.bookImbalance, null);
  assert.equal(s.checkpoints[15].book, false);
  assert.ok(s.checkpoints[15].bookCoverage < 50);
});

test('checkpoint probability is filled in later with the same inputs', () => {
  const samples = Array.from({ length: 400 }, (_, i) => ({
    t: T - (i + 1) * H, z: Array(11).fill((i % 7 - 3) / 10), outcome: i % 3 ? 1 : -1,
  }));
  let ready = null;
  const { bars } = hour(T);
  const s = replay(new CandleSession(T, 100_000, ctx, () => ready), bars);
  const cp = s.checkpoints[15];
  assert.equal(cp.probability.ok, false);
  assert.ok(Number.isFinite(cp.z) && cp.elapsedSec === 900);
  ready = samples;
  const rec = s.finalize(null);
  assert.equal(rec.checkpoints[15].probability.ok, true);
});

test('history repair uses only hours before the candle (no look-ahead)', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const h = new HistoryStore(storage);
  const rec = {
    openTime: T, result: 'Green', ohlc: {}, strength: {}, wick: {}, volume: {}, behavior: {}, events: [],
    checkpoints: { 15: { side: 'Bullish', probability: { ok: false, n: 0 }, z: 0, elapsedSec: 900 } },
  };
  h.save(rec);
  const v = h.version;
  // before the candle every case closed red; after it every case closed green
  const samples = [
    ...Array.from({ length: 200 }, (_, i) => ({ t: T - (i + 1) * H, z: Array(11).fill(0), outcome: -1 })),
    ...Array.from({ length: 200 }, (_, i) => ({ t: T + i * H, z: Array(11).fill(0), outcome: 1 })),
  ];
  assert.equal(h.repairProbabilities(samples), 1);
  assert.equal(h.records[0].checkpoints[15].probability.bull, 0);
  assert.ok(h.version > v);
  assert.equal(h.repairProbabilities(samples), 0); // already filled
  assert.equal(new HistoryStore(storage).records[0].checkpoints[15].probability.ok, true); // persisted
});

test('calibration cache: increments within 24 h, full download after', async () => {
  const from = T - 10 * 86_400_000, end = T;
  assert.equal(plan(null, T, from, end).full, true);
  const rows = Array.from({ length: 2880 }, (_, i) => [from + i * 300_000, 1, 2]);
  const cached = { fullAt: T - 3 * H, bars: rows.slice(0, 2800) };
  const p = plan(cached, T, from, end);
  assert.deepEqual(p, { full: false, start: from + 2800 * 300_000, end });
  assert.equal(plan({ ...cached, fullAt: T - FULL_REFRESH_MS }, T, from, end).full, true);
  assert.equal(plan({ fullAt: T, bars: [[1, 'x', 2]] }, T, from, end).full, true); // corrupt = full
  const fresh = Array.from({ length: 80 }, (_, i) => ({ t: from + (2800 + i) * 300_000, o: 1, c: 3 }));
  const merged = merge([[from - 300_000, 1, 1], ...cached.bars, cached.bars[5]], fresh, from, end);
  assert.equal(merged.length, 2880);
  assert.equal(merged[0][0], from);
  assert.deepEqual(unpackBars([merged.at(-1)]), [{ t: end - 300_000, o: 1, c: 3 }]);
  const db = new MemoryBackend();
  await writeCache(db, { fullAt: T, bars: merged });
  assert.equal((await readCache(db)).bars.length, 2880);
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
  guess.update(b, () => {});
  const known = new HighLowTracker(100, tol);
  known.update({ ...b, hFirst: true }, () => {});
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

test('backfill: rebuilds missing finished hours, marks them, never overwrites a live record', async () => {
  const mem = new Map();
  const history = new HistoryStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  const now = T + 3 * H;
  history.save({ openTime: T + H, result: 'Red', live: true, ohlc: {}, strength: {}, wick: {}, volume: {}, behavior: {}, events: [], checkpoints: {} });
  assert.deepEqual(missingHours(history, now, 3), [T, T + 2 * H]);
  const k = (t, o, c) => ({ t, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c, v: 10, bv: 6, n: 100 });
  const calls = [];
  const api = {
    klines: async (interval, q) => {
      calls.push(interval);
      if (interval === '1h') return Array.from({ length: 60 }, (_, i) => k(T - 50 * H + i * H, 100_000, 100_010));
      return Array.from({ length: 1000 }, (_, i) => k(T + 2 * H - (1000 - i) * 300_000, 100_000, 100_001));
    },
    klineRange: async (interval, step, from, to) => {
      calls.push(interval);
      const out = [];
      for (let t = from; t < to && out.length < 4000; t += step) out.push(k(t, 100_000, 100_000 + ((t / step) % 3)));
      return out;
    },
  };
  const books = new BookStore(new MemoryBackend());
  for (let i = 0; i < 600; i++) books.add(T + i * 1000 + 200, depth(100_000));
  let seen = null;
  const samples = [{ t: T - H, z: Array(11).fill(0), outcome: 1 }, { t: T + 5 * H, z: Array(11).fill(0), outcome: 1 }];
  const saved = await backfillHours([T, T + 2 * H], {
    api, history, books, getSamples: () => samples,
    resolve: async (bars) => { seen = bars.length; },
  });
  assert.equal(saved, 2);
  assert.equal(seen, 3600);
  const rec = history.records.find((r) => r.openTime === T);
  assert.equal(rec.backfilled, true);
  assert.equal(rec.official, true);
  assert.ok(rec.bookCoverage > 0 && rec.bookCoverage < 20); // 10 of 60 minutes had a book
  assert.equal(history.records.find((r) => r.openTime === T + H).live, true);
  assert.equal(history.records.find((r) => r.openTime === T + 2 * H).bookCoverage, null);
  assert.deepEqual(samplesBefore(samples, T).map((s) => s.t), [T - H]);
  assert.equal(await backfillHours(missingHours(history, now, 3), { api, history, books, getSamples: () => null }), 0);
});
