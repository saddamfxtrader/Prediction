import test from 'node:test';
import assert from 'node:assert/strict';
import { HighLowTracker } from '../src/analyzers/highLow.js';
import { WickAnalyzer, LATE_SHARE } from '../src/analyzers/wick.js';
import { LiquidityAnalyzer, parseDepth } from '../src/analyzers/liquidity.js';
import { VolumeAnalyzer } from '../src/analyzers/volume.js';
import { swingLevels, candleLevels } from '../src/session/levels.js';

const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n: 2 });

test('a low rejection counts only while that low holds', () => {
  const x = new HighLowTracker(100_000, tol);
  let i = 0, p = 100_000;
  const to = (target) => { const k = Math.sign(target - p) * 10; while (p !== target) { x.update(bar(i++, p, p + k)); p += k; } };
  to(99_800); to(99_900);            // a low, then 100 away: a rejection of 99,800
  assert.equal(x.snapshot().low.rejections, 1);
  to(99_700);                        // the low breaks: that rejection failed
  assert.equal(x.snapshot().low.rejections, 0);
  to(99_800);                        // the new low is rejected and holds
  assert.equal(x.snapshot().low.rejections, 1);
});

test('late rejection: beyond the earlier range near the close, with volume, and back inside', () => {
  const sec = 100, typical = 0.1;
  const w = new WickAnalyzer(100, 400, 10, { openTime: 0, sec, typical, tol: 1 });
  for (let i = 0; i < 80; i++) w.update({ ...bar(i, 100, 100 + (i % 10)), h: 100 + (i % 10), l: 99 });
  assert.equal(w.snapshot(100).lateUpper, null);       // before the late part: N/A
  const late = LATE_SHARE * sec;
  w.update({ t: late * 1000, o: 105, h: 115, l: 105, c: 112, v: 0.3, bv: 0.2 }); // beyond the high of 109
  w.update({ t: (late + 1) * 1000, o: 112, h: 113, l: 104, c: 104, v: 0.3, bv: 0.1 }); // back inside
  const s = w.snapshot(104);
  assert.equal(s.lateUpper, 1);
  assert.equal(s.lateLower, 0);
  // the same move with almost no volume is not counted
  const thin = new WickAnalyzer(100, 400, 10, { openTime: 0, sec, typical, tol: 1 });
  for (let i = 0; i < 80; i++) thin.update({ ...bar(i, 100, 100 + (i % 10)), h: 100 + (i % 10), l: 99 });
  thin.update({ t: late * 1000, o: 105, h: 115, l: 105, c: 112, v: 0.01, bv: 0.01 });
  thin.update({ t: (late + 1) * 1000, o: 112, h: 113, l: 104, c: 104, v: 0.01, bv: 0 });
  assert.equal(thin.snapshot(104).lateUpper, 0);
});

const book = (id, bid5, ask5) => parseDepth({
  lastUpdateId: id,
  bids: Array.from({ length: 20 }, (_, i) => [String(100 - 0.01 - i * 0.1), String(i < 5 ? bid5 / 5 : 1)]),
  asks: Array.from({ length: 20 }, (_, i) => [String(100 + 0.01 + i * 0.1), String(i < 5 ? ask5 / 5 : 1)]),
});

test('order book: eaten by trades = consumed, cancelled = pulled, stacked and pulled at once = spoof', () => {
  const x = new LiquidityAnalyzer(1);
  x.update(book(1, 10, 10), 1000);
  x.trade({ v: 4, bv: 4 });                 // 4 ₿ of taker buying
  x.update(book(2, 10, 6), 2000);           // asks −4: eaten
  x.update(book(3, 10, 3), 3000);           // asks −3 with no trades: pulled
  let s = x.snapshot(null);
  assert.deepEqual([s.askConsumed, s.askPulls], [1, 1]);
  x.update(book(4, 20, 3), 4000);           // bids stacked
  x.update(book(5, 10, 3), 5000);           // and gone again at once, untouched: a spoof
  s = x.snapshot(null);
  assert.deepEqual([s.bidStacks, s.bidPulls], [0, 0]);
  // the same book (same lastUpdateId) twice is counted once
  const before = x.samples;
  x.update(book(5, 10, 3), 6000);
  assert.equal(x.samples, before);
});

test('effort vs result: buying that stops moving price, or moves it the other way', () => {
  const v = new VolumeAnalyzer(100, 6);
  let p = 100;
  for (let i = 0; i < 20; i++) { v.update({ ...bar(i, p, p + 1, 1, 0.8), t: i * 1000 }); p += 1; } // +1 per second on buying
  for (let i = 20; i < 30; i++) { v.update({ ...bar(i, p, p - 0.5, 1, 0.8), t: i * 1000 }); p -= 0.5; } // the same buying, price falls
  assert.equal(v.effort(10), 'bear'); // buying absorbed
  assert.equal(new VolumeAnalyzer(100, 6).effort(10), null);
  // the window sums are running totals, not re-added slices
  const w5 = v.window(5);
  assert.ok(Math.abs(w5.v - 5) < 1e-9 && Math.abs(w5.bv - 4) < 1e-9);
});

test('levels: swings, equal highs, candle levels', () => {
  const H = 3_600_000;
  const c = [100, 105, 120, 104, 101, 106, 119.5, 103, 100].map((h, i) => ({ t: i * H, h, l: h - 10 }));
  // 120 and 119.5 are equal highs: one level, kept even past the last `keep` swings
  assert.deepEqual(swingLevels(c, 99 * H, { touchTol: 1, keep: 0 }), [{ price: 119.5 }]);
  // candle levels: near ones only, merged, each with its role
  const cl = candleLevels([{ price: 110 }, { price: 110.5 }, { price: 90 }, { price: 500 }, { price: 100.2 }],
    100, { tol: 1, reach: 50 });
  assert.deepEqual(cl, [{ price: 90, dir: -1 }, { price: 110, dir: 1 }]);
});
