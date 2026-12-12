import test from 'node:test';
import assert from 'node:assert/strict';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { MemoryBackend, openCache } from '../src/store/db.js';
import { TIMEFRAMES } from '../src/config.js';

const T = Date.UTC(2026, 0, 5, 10);
const bar = (t, o, c, v = 0.1, bv = 0.06) => ({ t, o, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, c, v, bv, n: 2 });
/** A deterministic M5 candle of 1s bars. */
function candle(openTime, seconds = 300) {
  const bars = [];
  let o = 100_000, seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < seconds; i++) {
    const c = o + (r() - 0.45) * 6;
    bars.push(bar(openTime + i * 1000, o, c));
    o = c;
  }
  return bars;
}
const ohlc = (s) => ({ open: s.open, high: s.high, low: s.low, close: s.current, bars: s.bars });

test('without IndexedDB the cache falls back to memory', async () => {
  const db = await openCache(undefined);
  await db.putSeconds([{ t: 1000, c: 1 }]);
  assert.deepEqual(await db.secondsFrom(0), [{ t: 1000, c: 1 }]);
  await db.deleteSecondsBefore(2000);
  assert.deepEqual(await db.secondsFrom(0), []);
  const broken = { open() { throw new Error('denied'); } };
  assert.ok((await openCache(broken)) instanceof MemoryBackend);
});

test('an older cache is upgraded: the seconds stay, the old order books and any other store are deleted', async () => {
  const stores = new Set(['books', 'seconds', 'kv']);
  let version = null;
  const db = {
    get objectStoreNames() { return Object.assign([...stores], { contains: (n) => stores.has(n) }); },
    createObjectStore: (n) => stores.add(n),
    deleteObjectStore: (n) => stores.delete(n),
  };
  const idb = { open(name, v) { version = v; const req = { result: db }; setTimeout(() => { req.onupgradeneeded(); req.onsuccess(); }); return req; } };
  assert.ok(!((await openCache(idb)) instanceof MemoryBackend));
  assert.deepEqual([...stores], ['seconds']);
  assert.ok(version >= 4, 'a new version, so a cache made by version 3 is upgraded');
});

test('the running candle: open, high, low and the latest close of its 1s bars', () => {
  const bars = candle(T);
  const s = replay(new CandleSession(T, 100_000, null, 'M5'), bars);
  assert.equal(s.open, 100_000);
  assert.equal(s.high, Math.max(100_000, ...bars.map((b) => b.h)));
  assert.equal(s.low, Math.min(100_000, ...bars.map((b) => b.l)));
  assert.equal(s.current, bars.at(-1).c);
  assert.equal(s.bars, 300);
  // before the first bar: the open
  const empty = new CandleSession(T, 100_000, null, 'M5');
  assert.deepEqual(ohlc(empty), { open: 100_000, high: 100_000, low: 100_000, close: 100_000, bars: 0 });
  assert.deepEqual(empty.smc, { internal: null, external: null });
});

test('a duplicate, an older or another candle\'s bar is not added', () => {
  const s = new CandleSession(T, 100_000, null, 'M5');
  assert.equal(s.addBar(bar(T, 100_000, 100_010)), true);
  assert.equal(s.addBar(bar(T, 100_000, 200_000)), false, 'the same second again');
  assert.equal(s.addBar(bar(T - 1000, 100_000, 1)), false, 'before the open');
  assert.equal(s.addBar(bar(T + TIMEFRAMES.M5.ms, 100_000, 1)), false, 'the next candle');
  assert.equal(s.current, 100_010);
  assert.equal(s.bars, 1);
});

test('reload mid-candle: replaying the kept seconds gives the same candle as a page open all along', () => {
  const bars = candle(T);
  const live = new CandleSession(T, 100_000, null, 'M5');
  const out = [];
  const builder = new SecondBarBuilder((b) => { out.push(b); live.addBar(b); });
  builder.reset(T, 100_000);
  // the same seconds as trades: open, high, low, close of each
  for (const b of bars) for (const p of [b.o, b.h, b.l, b.c]) builder.addTrade({ price: p, qty: 0.01, time: b.t + 100, buyerIsMaker: false });
  builder.flush(T + 400_000);
  const reloaded = replay(new CandleSession(T, 100_000, null, 'M5'), out);
  assert.deepEqual(ohlc(reloaded), ohlc(live));
  assert.equal(live.bars, 300);
});
