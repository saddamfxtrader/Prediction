import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderFlowAnalyzer } from '../src/analyzers/orderFlow.js';
import { LiquidityAnalyzer, parseDepth } from '../src/analyzers/liquidity.js';
import { StructureAnalyzer } from '../src/analyzers/structure.js';
import { VwapAnalyzer } from '../src/analyzers/vwap.js';
import { CandleSession } from '../src/session/candleSession.js';
import { masterBias } from '../src/engine/masterBias.js';
import { sectionBias } from '../src/engine/sectionBias.js';
import { candleStrength } from '../src/engine/strength.js';
import { SECTIONS } from '../src/ui/cards.js';
import { CONFIG } from '../src/config.js';
import { sectionBrief } from '../src/ui/briefs.js';

const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });
const NEW = ['flow', 'liquidity', 'structure', 'vwap'];

test('order flow: led seconds, runs, heavy seconds, absorption, push and persistence', () => {
  const f = new OrderFlowAnalyzer(0, 100, 6); // typical second = 0.1 ₿
  f.update(bar(0, 100, 101, 0.2, 0.15)); // buy-led, up
  f.update(bar(1, 101, 102, 0.2, 0.15)); // buy-led, up
  f.update(bar(2, 102, 101, 0.6, 0.5));  // heavy buy-led but price fell: buys absorbed
  f.update(bar(3, 101, 101, 0, 0));      // no trades: skipped, does not break the run
  f.update(bar(4, 101, 103, 0.2, 0.05)); // sell-led but price rose: sells absorbed
  const s = f.snapshot();
  assert.equal(s.buyLed, 3);
  assert.equal(s.sellLed, 1);
  assert.equal(s.maxBuyRun, 3);
  assert.equal(s.maxSellRun, 1);
  assert.equal(s.run, -1);
  assert.equal(s.heavyBuy, 1);
  assert.equal(s.heavySell, 0);
  assert.equal(s.buysAbsorbed, 1);
  assert.equal(s.sellsAbsorbed, 1);
  assert.ok(Math.abs(s.buyPush - 2 / (0.1 + 0.1 + 0.4)) < 1e-9); // $2 risen per 0.6 ₿ net buying
  assert.equal(s.sellPush, 0);
  assert.ok(Math.abs(s.persistence - (2 / 3) * 100) < 1e-9);
  assert.ok(Math.abs(s.maxBuy - 0.5) < 1e-12);
  assert.ok(Math.abs(s.upVolume - 0.6) < 1e-12);
  assert.ok(Math.abs(s.downVolume - 0.6) < 1e-12);
  assert.equal(s.bullDiv, null); // no completed minute yet
});

test('order flow: minute divergence and no typical volume = N/A', () => {
  const f = new OrderFlowAnalyzer(0, 100, null);
  for (let i = 0; i < 60; i++) f.update(bar(i, 100 - i * 0.1, 100 - (i + 1) * 0.1, 0.1, 0.08)); // falls on net buying
  f.update(bar(60, 94, 94, 0.1, 0.05));
  const s = f.snapshot();
  assert.equal(s.bullDiv, 1);
  assert.equal(s.bearDiv, 0);
  assert.equal(s.heavyBuy, null);
  assert.equal(s.sellsAbsorbed, null);
});

const depth = (mid, bidQ = 1, askQ = 1, spread = 0.02) => parseDepth({
  bids: Array.from({ length: 20 }, (_, i) => [String(mid - spread / 2 - i), String(i === 7 ? bidQ * 5 : bidQ)]),
  asks: Array.from({ length: 20 }, (_, i) => [String(mid + spread / 2 + i), String(askQ)]),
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
  assert.equal(s.samples, 65);
  assert.equal(s.bidChange, 0);      // 64 s vs 4 s: both 3 ₿ a level
  assert.equal(s.bidHeavy, 63); // the 5× bid wall makes the first book bid-heavy too
  assert.equal(s.askHeavy, 2);
  assert.ok(Math.abs(s.avgSpread - 0.02) < 1e-6);
});

test('structure: swings, HH/HL, BOS and CHoCH', () => {
  const x = new StructureAnalyzer(0, 100_000, tol);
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
  assert.equal(s.fromSwingLow, 150);
  assert.equal(s.toSwingHigh, 150);   // last swing high 100,000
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

test('vwap: value, σ, crosses, hold, and POC equal to the Top Price Level card', () => {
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
  let pv = 0, v = 0;
  o = 100_000;
  prices.forEach((c, i) => { const vol = i % 3 ? 0.1 : 0.3; pv += ((Math.max(o, c) + Math.min(o, c) + c) / 3) * vol; v += vol; o = c; });
  assert.ok(Math.abs(w.vwap - pv / v) < 1e-6);
  assert.ok(w.band > 0);
  assert.equal(w.poc, snap.volume.poc);
  assert.equal(w.holds, 1);
  assert.equal(w.crosses, 0);
  assert.equal(w.rejects, 0);
  assert.ok(w.vah > w.val);
  assert.equal(w.valuePosition, 'Above value');
  assert.ok(w.position > 0);
});

test('every new section: N/A before the first bar, values after, Bull + Bear = 100', () => {
  const empty = new CandleSession(0, 100_000, ctx).snapshot();
  for (const id of NEW) assert.equal(sectionBias(id, empty), null, id);
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  for (let i = 0; i < 900; i++) {
    const c = 100_000 + i;
    s.addBar(bar(i, o, c, 0.1, 0.07));
    s.addBook(depth(c, 2, 1), i * 1000 + 400);
    o = c;
  }
  const snap = s.snapshot();
  for (const id of NEW) {
    const b = sectionBias(id, snap);
    assert.ok(b && b.bull + b.bear === 100 && b.bull > 50, id);
  }
  assert.equal(s.addBook(depth(1, 1, 1), 3_600_000), false); // next candle's book is rejected
});

test('Master Meter counts the sections with data and the strength score is unchanged', () => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  for (let i = 0; i < 900; i++) {
    const c = 100_000 + i;
    s.addBar(bar(i, o, c, 0.1, 0.07));
    s.addBook(depth(c, 2, 1), i * 1000 + 400);
    o = c;
  }
  const snap = s.snapshot();
  const m = masterBias(snap);
  // this synthetic candle has no wicks at all: in the meter view the Wick section has no
  // evidence (its Body factor is left out as a duplicate of price vs open), so 9 of 10 count
  assert.equal(m.sectionsTotal, 9);
  assert.equal(m.sections.bull + m.sections.bear + m.sections.even, 9);
  assert.equal(m.rows.find((r) => r.id === 'wick').bull, null);
  assert.equal(m.rows.find((r) => r.id === 'liquidity').bull != null, true);
  assert.equal(m.coverage, 100 - CONFIG.meter.weights.wick);
  // strength.js reads none of the new keys: removing them gives the same score
  const { flow, liquidity, structure, vwap, ...old } = snap;
  assert.deepEqual(candleStrength(old), snap.strength);
  // without a live book the liquidity section is skipped, exactly like any section without data
  const noBook = new CandleSession(0, 100_000, ctx);
  o = 100_000;
  for (let i = 0; i < 900; i++) { noBook.addBar(bar(i, o, 100_000 + i, 0.1, 0.07)); o = 100_000 + i; }
  const nb = masterBias(noBook.snapshot());
  assert.equal(nb.sectionsTotal, 8);
  // wick and liquidity have no data: they count as even, and the coverage says so
  assert.equal(nb.coverage, 100 - CONFIG.meter.weights.wick - CONFIG.meter.weights.liquidity);
  assert.equal(nb.rows.find((r) => r.id === 'liquidity').points, null);
});

test('new cards and briefs: N/A or real values only, with any data shape', () => {
  const BAD = /undefined|NaN|null|Infinity|N\/A\S|(^|[^\d.])-0(\.0+)?(?![\d.])/;
  const check = (snap) => {
    for (const sec of SECTIONS.filter((x) => NEW.includes(x.id))) {
      for (const row of sec.rows) for (const d of row) {
        const [v, , sub] = d.get(snap);
        assert.doesNotMatch(`${v} | ${sub}`, BAD, d.label);
      }
      const rows = sectionBrief(sec.id, snap);
      assert.equal(rows.length, 2);
      for (const [l, v] of rows.flat()) assert.doesNotMatch(v, BAD, `${sec.id} ${l}`);
    }
  };
  check(new CandleSession(0, 100_000, ctx).snapshot());
  let x = 11;
  const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const s = new CandleSession(0, 100_000, ctx);
  let p = 100_000, o = p;
  for (let i = 0; i < 3600; i++) {
    p += (r() - 0.5) * 60;
    const v = r() < 0.1 ? 0 : r() * 0.8;
    s.addBar(bar(i, o, p, v, v * r(), Math.round(r() * 9)));
    if (i % 7) s.addBook(depth(p, 0.5 + r() * 3, 0.5 + r() * 3), i * 1000 + 300);
    o = p;
    if (i % 600 === 0) check(s.snapshot());
  }
  check(s.snapshot());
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
