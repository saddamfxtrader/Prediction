import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderFlowAnalyzer } from '../src/analyzers/orderFlow.js';
import { LiquidityAnalyzer, parseDepth } from '../src/analyzers/liquidity.js';
import { StructureAnalyzer } from '../src/analyzers/structure.js';
import { VwapAnalyzer } from '../src/analyzers/vwap.js';
import { CandleSession } from '../src/session/candleSession.js';

const ctx = { atr: 400, sigma1s: 0.00006, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });

test('order flow: led seconds, runs, heavy seconds, absorption and push', () => {
  const f = new OrderFlowAnalyzer(0, 100, 6); // typical second = 0.1 ₿
  f.update(bar(0, 100, 101, 0.2, 0.15)); // buy-led, up
  f.update(bar(1, 101, 102, 0.2, 0.15)); // buy-led, up
  f.update(bar(2, 102, 101, 0.6, 0.5));  // heavy buy-led but price fell (one second: not absorption)
  f.update(bar(3, 101, 101, 0, 0));      // no trades: skipped, does not break the run
  f.update(bar(4, 101, 103, 0.2, 0.05)); // sell-led but price rose
  const s = f.snapshot();
  assert.equal(s.buyLed, 3);
  assert.equal(s.sellLed, 1);
  assert.equal(s.maxBuyRun, 3);
  assert.equal(s.maxSellRun, 1);
  assert.equal(s.run, -1);
  assert.equal(s.heavyBuy, 1);
  assert.equal(s.heavySell, 0);
  assert.equal(s.buysAbsorbed, 0); // a single second is not effort without result
  assert.equal(s.sellsAbsorbed, 0);
  assert.ok(Math.abs(s.buyPush - 2 / (0.1 + 0.1 + 0.4)) < 1e-9); // 2 risen per 0.6 ₿ net buying
  assert.equal(s.sellPush, 0);
  assert.ok(Math.abs(s.maxBuy - 0.5) < 1e-12);
  assert.ok(Math.abs(s.upVolume - 0.6) < 1e-12);
  assert.ok(Math.abs(s.downVolume - 0.6) < 1e-12);
});

test('order flow: no typical volume = N/A', () => {
  const f = new OrderFlowAnalyzer(0, 100, null);
  for (let i = 0; i < 60; i++) f.update(bar(i, 100 - i * 0.1, 100 - (i + 1) * 0.1, 0.1, 0.08));
  const s = f.snapshot();
  assert.equal(s.heavyBuy, null);
  assert.equal(s.sellsAbsorbed, null);
});

test('order flow: absorption = heavy attack, no move, at a level, then confirmed by the passive side', () => {
  const opts = { short: 10, long: 60, touchTol: 2, rejectDist: 10 };
  const run = (near, after) => {
    const f = new OrderFlowAnalyzer(0, 100, 6, opts); // typical second 0.1 ₿: heavy = 2 ₿ of selling in 10 s
    let t = 0;
    for (let i = 0; i < 12; i++) f.update(bar(t++, 100, 100 + (i % 2) * 0.5, 0.3, 0.05), near); // 0.25 ₿/s selling, price flat
    for (const p of after) f.update(bar(t++, p, p, 0.1, 0.05), near);
    return f.snapshot();
  };
  const atLevel = () => true, nowhere = () => false;
  assert.equal(run(atLevel, [105, 111]).sellsAbsorbed, 1);  // then up 10+: the sellers were absorbed (bullish)
  assert.equal(run(atLevel, [105]).sellsAbsorbed, 0);       // still waiting for the confirming move
  assert.equal(run(atLevel, [95, 89, 120]).sellsAbsorbed, 0); // the sellers won first: dropped
  assert.equal(run(nowhere, [105, 111]).sellsAbsorbed, 0);  // not at a level: not counted
  assert.equal(run(atLevel, [105, 111]).buysAbsorbed, 0);
});

const depth = (mid, bidQ = 1, askQ = 1) => parseDepth({
  bids: Array.from({ length: 20 }, (_, i) => [String(mid - 0.01 - i), String(i === 7 ? bidQ * 5 : bidQ)]),
  asks: Array.from({ length: 20 }, (_, i) => [String(mid + 0.01 + i), String(askQ)]),
});

test('depth20 parsing: near depth, walls, density and lean', () => {
  const b = depth(100_000, 2, 1);
  assert.equal(b.bid5, 10);
  assert.equal(b.ask5, 5);
  assert.equal(b.bidWall.qty, 10);
  assert.equal(b.bidWall.price, 100_000 - 0.01 - 7);
  assert.equal(parseDepth({ bids: [], asks: [['1', '1']] }), null);
  assert.equal(parseDepth(null), null);
  const q = new LiquidityAnalyzer(12);
  q.update(b, 0);
  const s = q.snapshot({ v: 4, bv: 3 });
  assert.ok(Math.abs(s.bidDensity - (b.bid20 / 19) * 10) < 1e-9);
  assert.ok(Math.abs(s.topLean - ((2 - 1) / 3) * 100) < 1e-9);
  assert.ok(Math.abs(s.buyVsAsk - 3 / 5) < 1e-12);
  assert.ok(Math.abs(s.sellVsBid - 1 / 10) < 1e-12);
  assert.equal(s.bidChange, null); // needs 60 s of book
});

test('liquidity: pulls and stacks only when price did not move; 60s depth change', () => {
  const q = new LiquidityAnalyzer(12);
  q.update(depth(100_000, 2, 2), 0);
  q.update(depth(100_000, 1, 2), 1000);  // bid pulled
  q.update(depth(100_000, 1, 3), 2000);  // ask stacked
  q.update(depth(100_500, 3, 1), 3000);  // price moved: not counted
  for (let t = 4000; t <= 64_000; t += 1000) q.update(depth(100_500, 3, 1), t);
  q.update(depth(100_500, 3, 1), 64_000); // same time again: ignored
  const s = q.snapshot({ v: 0, bv: 0 });
  assert.deepEqual([s.bidPulls, s.bidStacks, s.askPulls, s.askStacks], [1, 0, 0, 1]);
  assert.equal(q.samples, 65);
  assert.equal(s.bidChange, 0);      // 64 s vs 4 s: both 3 ₿ a level
  assert.equal(s.bidHeavy, 63); // the 5× bid wall makes the first book bid-heavy too
  assert.equal(s.askHeavy, 2);
});

test('structure: swings, HH/HL, BOS and CHoCH', () => {
  const x = new StructureAnalyzer(0, 100_000, tol, { hold: 0 }); // hold 0: every break counts at once (the old rule)
  const path = [100_100, 100_000, 100_150, 100_050, 100_200, 99_900, 100_000, 99_700, 99_850];
  let i = 0, prev = 100_000;
  for (const target of path) {
    const step = Math.sign(target - prev) * 10;
    for (let p = prev + step; step > 0 ? p <= target : p >= target; p += step) { x.update(bar(i++, p - step, p)); }
    prev = target;
  }
  const s = x.snapshot(prev);
  assert.deepEqual([s.higherHighs, s.lowerHighs, s.higherLows, s.lowerLows], [2, 1, 1, 2]);
  assert.deepEqual([s.bosUp, s.bosDown, s.chochUp, s.chochDown], [2, 2, 0, 1]);
  assert.equal(s.trend, 'Downtrend'); // last high LH, last low LL
  assert.equal(s.activeLeg, 150);     // from the 99,700 swing low
});

test('structure: a BOS counts only once it holds; back inside first = failed BOS (other side)', () => {
  const x = new StructureAnalyzer(0, 100_000, tol, { hold: 60 });
  let t = 0;
  const go = (from, to, step = 10) => { const k = Math.sign(to - from) * step; for (let p = from + k; k > 0 ? p <= to : p >= to; p += k) x.update(bar(t++, p - k, p)); };
  go(100_000, 100_100); go(100_100, 100_000); // swing high 100,100 confirmed
  go(100_000, 100_120);                       // a close above it: pending, not yet a BOS
  assert.equal(x.snapshot(100_120).bosUp, 0);
  go(100_120, 100_080);                       // back under the swing within a minute: a sweep
  let s = x.snapshot(100_080);
  assert.deepEqual([s.bosUp, s.failedBosUp], [0, 1]);
  go(100_080, 100_130);                       // no new swing high yet: no new break to count
  for (let k = 0; k < 70; k++) x.update(bar(t++, 100_130, 100_130));
  s = x.snapshot(100_130);
  assert.deepEqual([s.bosUp, s.failedBosUp], [0, 1]);
});

test('structure: delta divergence at swings, not at clock minutes', () => {
  const x = new StructureAnalyzer(0, 100_000, tol, { hold: 0 });
  let t = 0;
  // sell-led on the first leg down, buy-led on the second (lower) leg down: selling tiring
  const go = (from, to, bv) => { const k = Math.sign(to - from) * 10; for (let p = from + k; k > 0 ? p <= to : p >= to; p += k) x.update({ ...bar(t++, p - k, p), v: 1, bv }); };
  go(100_000, 99_800, 0.1); go(99_800, 99_900, 0.5); go(99_900, 99_700, 0.9); go(99_700, 99_800, 0.5);
  go(99_800, 99_750, 0.5);
  const s = x.snapshot(99_750);
  assert.equal(s.lowerLows, 1);
  assert.equal(s.bullDiv, 1);
  assert.equal(s.bearDiv, 0);
});

test('structure: minute blocks', () => {
  const x = new StructureAnalyzer(0, 100, tol);
  const minute = (k, o, c) => { for (let j = 0; j < 60; j++) x.update(bar(k * 60 + j, o + ((c - o) * j) / 60, o + ((c - o) * (j + 1)) / 60)); };
  minute(0, 100, 101); minute(1, 101, 102); minute(2, 102, 101.5); minute(3, 101.5, 100);
  x.update(bar(240, 100, 100));
  const s = x.snapshot(100);
  assert.deepEqual([s.greenMinutes, s.redMinutes, s.maxGreenRun, s.maxRedRun], [2, 2, 2, 2]);
  assert.equal(s.risingMinutes, 1);
  assert.equal(s.fallingMinutes, 1);
  assert.equal(new StructureAnalyzer(0, 100, tol).snapshot(100).greenMinutes, null);
});

test('vwap: value, hold, and the value area around the POC', () => {
  const s = new CandleSession(0, 100_000, ctx);
  const prices = [];
  for (let i = 0; i < 100; i++) prices.push(100_000 + (i % 2));          // balance at the open
  for (let i = 1; i <= 15; i++) prices.push(100_000 + i * 10);             // rally away
  for (let i = 1; i <= 13; i++) prices.push(100_150 - i * 10);             // back to the VWAP (≈100,018) from above
  for (let i = 1; i <= 25; i++) prices.push(100_020 + i * 10);             // bounce
  let o = 100_000;
  prices.forEach((c, i) => { s.addBar(bar(i, o, c, i % 3 ? 0.1 : 0.3, 0.06)); o = c; });
  const snap = s.snapshot();
  const w = snap.vwap;
  const va = s.vwap.va;
  let pv = 0, v = 0;
  o = 100_000;
  prices.forEach((c, i) => { const vol = i % 3 ? 0.1 : 0.3; pv += ((Math.max(o, c) + Math.min(o, c) + c) / 3) * vol; v += vol; o = c; });
  assert.ok(Math.abs(s.vwap.value() - pv / v) < 1e-6);
  assert.equal(w.holds, 1);
  assert.equal(w.rejects, 0);
  assert.ok(va.high > va.poc && va.poc >= va.low);
  assert.equal(w.valuePosition, 'Above value');
  assert.ok(w.position > 0);
});

test('snapshot stays light for a full hour (incremental analyzers)', () => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  const t0 = performance.now();
  for (let i = 0; i < 3600; i++) {
    const c = 100_000 + 200 * Math.sin(i / 90) + (i % 5);
    s.addBar(bar(i, o, c));
    s.addBook(depth(c), i * 1000 + 500);
    s.snapshot();
    o = c;
  }
  assert.ok(performance.now() - t0 < 6000, 'a full hour of 1s updates with a snapshot each second');
});
