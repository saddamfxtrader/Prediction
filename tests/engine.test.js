import test from 'node:test';
import assert from 'node:assert/strict';
import { CandleSession } from '../src/session/candleSession.js';
import { buildContext } from '../src/session/context.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { HistoryStore } from '../src/store/history.js';
import { buildSamples, estimate, backtest, liveZ } from '../src/engine/probability.js';
import { candleStrength, FAMILIES } from '../src/engine/strength.js';
import { parseKline } from '../src/core/utils.js';

const T0 = Date.UTC(2026, 0, 5, 10);
const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const bar = (i, c, o = c, extra = {}) => ({ t: T0 + i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv: 0.06, n: 2, ...extra });
const run = (prices) => {
  const s = new CandleSession(T0, 100_000, ctx);
  let prev = 100_000;
  prices.forEach((p, i) => { s.addBar(bar(i, p, prev)); prev = p; });
  return s;
};
const flat = (n, p) => Array(n).fill(p);

test('time above/below/at open and crossovers', () => {
  const s = run([...flat(10, 100_050), ...flat(5, 99_950), ...flat(3, 100_000), ...flat(2, 100_050)]).snapshot();
  assert.equal(s.price.secAbove, 12);
  assert.equal(s.price.secBelow, 5);
  assert.equal(s.price.secAt, 3);
  assert.equal(s.price.crossCount, 2);
});

test('jitter inside the tolerance band is not a crossover', () => {
  const s = run(Array.from({ length: 100 }, (_, i) => 100_000 + (i % 2 ? 1 : -1))).snapshot();
  assert.equal(s.price.crossCount, 0);
});

test('high touches are debounced; retest and rejection counted once', () => {
  // rally, jitter at the top, drop $150, return to the same high, drop again
  const top = Array.from({ length: 20 }, (_, i) => 100_200 - (i % 2) * 3);
  const s = run([100_100, ...top, ...flat(10, 100_050), 100_199, 100_198, 100_199, ...flat(10, 100_050)]).snapshot();
  const h = s.extremes.high;
  assert.equal(h.value, 100_200);
  assert.equal(h.newCount, 1);
  assert.equal(h.retests, 1);
  assert.equal(h.touches, 2);
  assert.equal(h.rejections, 2);
});

test('wick geometry and open-based percentages', () => {
  const s = run([100_300, 99_800, 100_100]).snapshot();
  assert.equal(s.wick.upper, 200);
  assert.equal(s.wick.lower, 200);
  assert.equal(s.wick.body, 100);
  assert.equal(s.wick.range, 500);
  assert.ok(Math.abs(s.percent.maxUp - 0.3) < 1e-9);
  assert.ok(Math.abs(s.percent.maxDown + 0.2) < 1e-9);
});

test('a live price beyond the last bar never gives a negative wick', () => {
  const w = run([100_010]).snapshot(100_025).wick;
  assert.equal(w.upper, 0);
  assert.equal(w.body, 25);
  assert.equal(run([99_990]).snapshot(99_975).wick.lower, 0);
});

test('no directional score in the first minute', () => {
  assert.equal(run(flat(30, 100_100)).snapshot().strength.side, 'Insufficient data');
});

test('taker volume, delta and day CVD', () => {
  const v = run(flat(100, 100_000)).snapshot().volume;
  assert.ok(Math.abs(v.total - 10) < 1e-9);
  assert.ok(Math.abs(v.buy - 6) < 1e-9);
  assert.ok(Math.abs(v.delta - 2) < 1e-9);
  assert.ok(Math.abs(v.dayCvd - 52) < 1e-9);
});

test('breakout and failed breakout against the previous candle', () => {
  const p = run([100_050, 100_150, 100_050, 100_150, 99_850, 99_950]).snapshot().pressure;
  assert.equal(p.breakoutAttempts, 2);
  assert.equal(p.failedBreakouts, 2);
  assert.equal(p.breakdownAttempts, 1);
  assert.equal(p.failedBreakdowns, 1);
});

test('insufficient data gives null, not invented values', () => {
  const s = run([100_001]).snapshot();
  assert.equal(s.momentum.m60, null);
  assert.equal(s.volatility.short, null);
  assert.equal(s.price.upSpeed, null);
  assert.equal(s.volume.highestMinute, null);
  assert.equal(s.probability.ok, false);
});

test('duplicate, out-of-order and next-candle bars are rejected', () => {
  const s = new CandleSession(T0, 100_000, ctx);
  assert.equal(s.addBar(bar(5, 100_001)), true);
  assert.equal(s.addBar(bar(5, 100_001)), false);
  assert.equal(s.addBar(bar(4, 100_001)), false);
  assert.equal(s.addBar(bar(3600, 100_001)), false);
  assert.equal(s.bars, 1);
});

test('strength is symmetric, bounded and uses weights summing to 100', () => {
  assert.equal(FAMILIES.reduce((a, f) => a + f.weight, 0), 100);
  const up = Array.from({ length: 900 }, (_, i) => 100_000 + i);
  const a = run(up).snapshot().strength;
  assert.equal(a.side, 'Bullish');
  assert.ok(a.bull <= 100 && a.bear >= 0);
  const down = run(up.map((p) => 200_000 - p)).snapshot().strength;
  assert.ok(down.net < 0);
  assert.equal(candleStrength(new CandleSession(T0, 100_000, { ...ctx, sigma1s: null, sigma5m: null, atr1h: null }).snapshot()).side, 'Insufficient data');
});

test('second-bar builder aggregates trades and fills quiet seconds', () => {
  const out = [];
  const b = new SecondBarBuilder((x) => out.push(x));
  b.reset(T0, 100);
  b.addTrade({ price: 101, qty: 1, time: T0 + 100, buyerIsMaker: false });
  b.addTrade({ price: 99, qty: 2, time: T0 + 900, buyerIsMaker: true });
  b.addTrade({ price: 102, qty: 1, time: T0 + 3200, buyerIsMaker: false });
  b.flush(T0 + 10_000);
  assert.deepEqual(out.slice(0, 4).map((x) => [x.t - T0, x.o, x.h, x.l, x.c, x.v, x.bv]),
    [[0, 101, 101, 99, 99, 3, 1], [1000, 99, 99, 99, 99, 0, 0], [2000, 99, 99, 99, 99, 0, 0], [3000, 102, 102, 102, 102, 1, 1]]);
  assert.equal(b.addTrade({ price: 1, qty: 1, time: T0 + 3300, buyerIsMaker: false }), false);
  assert.equal(new Set(out.map((x) => x.t)).size, out.length);
});

test('kline parser reads taker-buy volume', () => {
  const k = parseKline([1, '10', '12', '9', '11', '5', 2, '55', 7, '3', '33', '0']);
  assert.deepEqual(k, { t: 1, o: 10, h: 12, l: 9, c: 11, v: 5, n: 7, bv: 3 });
});

test('context uses only bars before the candle', () => {
  const hours = Array.from({ length: 20 }, (_, i) => ({ t: T0 - (19 - i) * 3_600_000, o: 100, h: 110, l: 90, c: 100, v: 10, bv: 6 }));
  const c = buildContext({ openTime: T0, hours, minutes: [], bars5m: [] });
  assert.equal(c.prevHigh, 110);
  assert.equal(c.atr1h, 20);
  assert.equal(c.sigma1s, null);
  assert.equal(c.priorDayDelta, 20); // 10 earlier hours today × (2×6−10)
});

// Synthetic random walk: the estimator must be calibrated and beat the base rate.
function randomWalk(hours, seed = 7) {
  let x = seed, price = 100_000;
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
  return Array.from({ length: hours * 12 }, (_, i) => {
    const o = price;
    price = o * Math.exp(0.001 * normal());
    return { t: T0 + i * 300_000, o, c: price };
  });
}

test('probability: no look-ahead, sums to 1, rises with distance, beats no-skill', () => {
  const bars = randomWalk(2880);
  const samples = buildSamples(bars);
  const changed = bars.map((b) => ({ ...b }));
  changed[changed.length - 1].c *= 1.5;
  assert.deepEqual(buildSamples(changed).slice(0, -1), samples.slice(0, -1));
  const lo = estimate(samples, 1800, -1), mid = estimate(samples, 1800, 0), hi = estimate(samples, 1800, 1);
  assert.ok(lo.bull < mid.bull && mid.bull < hi.bull);
  assert.ok(Math.abs(hi.bull + hi.bear + hi.neutral - 1) < 1e-9);
  assert.equal(estimate(samples, 1800, 50).ok, false);
  for (const r of backtest(samples)) assert.ok(r.brier < r.baseline, `${r.minute}m ${r.brier} ${r.baseline}`);
  assert.equal(liveZ(100, 100, null, 10), null);
});

test('full hour replay, final record and history store', () => {
  const prices = Array.from({ length: 3600 }, (_, i) => 100_000 + 300 * Math.sin(i / 200) + 40 * Math.sin(i / 7));
  const s = run(prices);
  const rec = s.finalize({ o: 100_000, h: 100_340, l: 99_660, c: 100_200 });
  assert.equal(rec.result, 'Green');
  assert.equal(rec.coverage, 100);
  assert.deepEqual(Object.keys(rec.checkpoints), ['15', '30', '45']);
  assert.equal(rec.events[rec.events.length - 1].type, 'CLOSE');
  assert.equal(rec.behavior.secAbove + rec.behavior.secBelow <= 3600, true);
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const h = new HistoryStore(storage);
  h.save(rec); h.save(rec);
  assert.equal(new HistoryStore(storage).records.length, 1);
  assert.equal(h.stats().length, 3);
  // a new session starts empty
  const next = new CandleSession(T0 + 3_600_000, 100_200, ctx).snapshot();
  assert.equal(next.volume.total, 0);
  assert.equal(next.price.crossCount, 0);
});

test('history saves the meter (consensus) beside the old strength and counts both', () => {
  const prices = Array.from({ length: 3600 }, (_, i) => 100_000 + i / 6 + 20 * Math.sin(i / 15));
  const rec = run(prices).finalize({ o: 100_000, h: 100_620, l: 99_980, c: 100_600 });
  assert.equal(rec.result, 'Green');
  for (const m of ['15', '30', '45']) {
    const cp = rec.checkpoints[m];
    assert.ok(Number.isFinite(cp.consensus.net), m);
    assert.equal(cp.consensus.side, 'Bullish', m);
    assert.ok(cp.consensus.coverage >= 60, m);
  }
  assert.ok(Number.isFinite(rec.consensus.net));
  assert.ok(rec.strength); // still saved: validRecord() and older pages read it
  const mem = new Map();
  const h = new HistoryStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  h.save(rec);
  // an old record without a meter side still counts for strength only
  h.save({ ...rec, openTime: rec.openTime - 3_600_000, consensus: undefined,
    checkpoints: { 15: { side: 'Bearish' }, 30: { side: 'Bullish' } } });
  const [m15, m30, m45] = h.stats();
  assert.deepEqual(m15.meter, { calls: 1, hits: 1 });
  assert.equal(m15.calls, 2); // strength: one record each
  assert.deepEqual(m30.meter, { calls: 1, hits: 1 });
  assert.deepEqual(m45.meter, { calls: 1, hits: 1 });
});

test('history: the meter is compared with "price vs open" on the same candles', () => {
  const storage = new Map();
  const store = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
  const h = new HistoryStore(store);
  const rec = (openTime, result, cps) => ({
    openTime, result, ohlc: { o: 1, h: 1, l: 1, c: 1 }, strength: {}, wick: {}, volume: {}, behavior: {}, events: [], checkpoints: cps,
  });
  const cp = (side, z) => ({ side: 'Balanced', consensus: { side }, z });
  h.save(rec(1, 'Green', { 15: cp('Bullish', 0.8) }));   // meter right, price right
  h.save(rec(2, 'Green', { 15: cp('Bearish', 0.4) }));   // meter wrong, price right
  h.save(rec(3, 'Red', { 15: cp('Bullish', -0.3) }));    // meter wrong, price right
  h.save(rec(4, 'Red', { 15: cp('Bearish', 0.2) }));     // meter right, price wrong
  h.save(rec(5, 'Neutral', { 15: cp('Bullish', 1) }));   // Neutral close: a miss for both
  h.save(rec(6, 'Green', { 15: cp('Balanced', 1) }));    // no meter call: not counted
  h.save(rec(7, 'Red', { 15: { side: 'Bearish', consensus: { side: 'Bearish' } } })); // older record without z: meter only
  const [m15] = h.stats();
  assert.deepEqual(m15.meter, { calls: 6, hits: 3 });
  assert.deepEqual(m15.rule, { calls: 5, hits: 3 });
});
