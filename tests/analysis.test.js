import test from 'node:test';
import assert from 'node:assert/strict';
import { HighLowTracker } from '../src/analyzers/highLow.js';
import { WickAnalyzer, LATE_SHARE } from '../src/analyzers/wick.js';
import { LiquidityAnalyzer, parseDepth } from '../src/analyzers/liquidity.js';
import { VolumeAnalyzer } from '../src/analyzers/volume.js';
import { VolatilityAnalyzer, EXPAND_ON, EXPAND_OFF } from '../src/analyzers/volatility.js';
import { regimeOf, RegimeTracker } from '../src/engine/regime.js';
import { swingLevels, dayLevels, valueAreaOf, candleLevels, sameHourVolume, vwapOf } from '../src/session/levels.js';

const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n: 2 });

test('a low rejection counts only while that low holds', () => {
  const x = new HighLowTracker(100_000, tol);
  let i = 0, p = 100_000;
  const to = (target) => { const k = Math.sign(target - p) * 10; while (p !== target) { x.update(bar(i++, p, p + k)); p += k; } };
  to(99_800); to(99_900);            // a low, then 100 away: a rejection of 99,800
  assert.equal(x.snapshot().low.rejections, 1);
  to(99_700);                        // the low breaks: that rejection failed
  let s = x.snapshot().low;
  assert.deepEqual([s.rejections, s.failedRejections], [0, 1]);
  to(99_800);                        // the new low is rejected and holds
  s = x.snapshot().low;
  assert.deepEqual([s.rejections, s.failedRejections], [1, 1]);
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
  assert.deepEqual([s.bidStacks, s.bidSpoofs, s.bidPulls], [0, 1, 0]);
  // the same book (same lastUpdateId) twice is counted once
  const before = x.snapshot(null).samples;
  x.update(book(5, 10, 3), 6000);
  assert.equal(x.snapshot(null).samples, before);
});

test('effort vs result: buying that stops moving price, or moves it the other way', () => {
  const v = new VolumeAnalyzer(0, 100, { medianMinuteVol: 6, priceBin: 1, candleMinutes: 60, mid: 10 });
  let p = 100;
  for (let i = 0; i < 20; i++) { v.update({ ...bar(i, p, p + 1, 1, 0.8), t: i * 1000 }); p += 1; } // +1 $ per second on buying
  for (let i = 20; i < 30; i++) { v.update({ ...bar(i, p, p - 0.5, 1, 0.8), t: i * 1000 }); p -= 0.5; } // the same buying, price falls
  const e = v.effort(10);
  assert.equal(e.label, 'Buying absorbed');
  assert.equal(e.tone, 'bear');
  assert.ok(e.recentDelta > 0 && e.recentMove < 0);
  assert.equal(new VolumeAnalyzer(0, 100, { medianMinuteVol: 6, priceBin: 1 }).effort(10), null);
  // the window sums are running totals, not re-added slices
  const w5 = v.window(5);
  assert.ok(Math.abs(w5.v - 5) < 1e-9 && Math.abs(w5.bv - 4) < 1e-9);
});

test('volatility: expanding starts at 1.5× and ends only below 1.3× (no blinking)', () => {
  const sigma = 0.0001;
  const x = new VolatilityAnalyzer(sigma, 100, { short: 5, mid: 10, long: 30 });
  let p = 100_000, i = 0;
  const step = (k) => { const c = p * Math.exp((i % 2 ? 1 : -1) * k * sigma); x.update(bar(i++, p, c)); p = c; };
  const closes = [];
  const run = (k, n) => { for (let j = 0; j < n; j++) { step(k); closes.push(p); } };
  run(1, 40);
  assert.equal(x.snapshot(closes).regime, 'Normal');
  run(EXPAND_ON + 0.1, 12);
  assert.equal(x.snapshot(closes).regime, 'Expanding');
  run((EXPAND_ON + EXPAND_OFF) / 2, 12); // between the two: still expanding
  assert.equal(x.snapshot(closes).regime, 'Expanding');
  run(1, 12);
  assert.equal(x.snapshot(closes).regime, 'Normal');
});

test('regime: TREND / RANGE / EXPANSION, and the last clear one is kept in between', () => {
  const s = (consistency, extra = {}) => ({ volatility: { regime: 'Normal', consistency }, structure: { trend: 'Forming' }, vwap: { valuePosition: 'Inside value', crosses: 0 }, ...extra });
  assert.equal(regimeOf(s(70)), 'TREND');
  assert.equal(regimeOf(s(45, { structure: { trend: 'Uptrend' } })), 'TREND');
  assert.equal(regimeOf(s(45)), null);
  assert.equal(regimeOf(s(15)), 'RANGE');
  assert.equal(regimeOf({ ...s(15), volatility: { regime: 'Expanding', consistency: 15 } }), 'EXPANSION');
  const r = new RegimeTracker();
  assert.equal(r.update(s(15)).tag, 'RANGE');
  assert.equal(r.update(s(35)).tag, 'RANGE'); // in between: kept
  assert.equal(r.update(s(70)).tag, 'TREND');
});

test('levels: swings, equal highs, day and session highs/lows, value area, candle levels', () => {
  const H = 3_600_000;
  const c = [100, 105, 120, 104, 101, 106, 119.5, 103, 100].map((h, i) => ({ t: i * H, h, l: h - 10 }));
  const sw = swingLevels(c, 99 * H, { touchTol: 1 });
  assert.ok(sw.some((l) => l.label === 'Equal Highs ×2' && l.price === 119.5), JSON.stringify(sw));
  // two days of hourly bars: yesterday's high/low, today's, and the sessions
  const D0 = Date.UTC(2026, 0, 6);
  const hours = Array.from({ length: 40 }, (_, i) => ({ t: D0 + i * H, h: 100 + i, l: 90 + i }));
  const open = D0 + 39 * H; // 15:00 UTC on the second day
  const lv = dayLevels(hours, [], open);
  const by = (label) => lv.find((l) => l.label === label)?.price;
  assert.equal(by('Yesterday High'), 123);
  assert.equal(by('Yesterday Low'), 90);
  assert.equal(by('Today Low'), 114);
  assert.equal(by('Asia High'), 131);  // 00:00–08:00 of today
  assert.ok(by('New York Low') != null);
  // value area of a profile with a clear peak
  const va = valueAreaOf([{ h: 101, l: 99, c: 100, v: 10 }, { h: 106, l: 104, c: 105, v: 1 }, { h: 96, l: 94, c: 95, v: 1 }], 1);
  assert.equal(va.poc, 100.5);
  assert.ok(Math.abs(vwapOf([{ h: 2, l: 0, c: 1, v: 1 }, { h: 4, l: 2, c: 3, v: 1 }]) - 2) < 1e-12);
  // candle levels: near ones only, merged, each with its role
  const cl = candleLevels([{ price: 110, label: 'A' }, { price: 110.5, label: 'B' }, { price: 90, label: 'C' }, { price: 500, label: 'far' }, { price: 100.2, label: 'open' }],
    100, { tol: 1, reach: 50 });
  assert.deepEqual(cl.map((l) => [l.price, l.label, l.dir]), [[90, 'C', -1], [110, 'A · B', 1]]);
});

test('same-hour volume baseline: the median per minute of the same hours on earlier days', () => {
  const DAY = 86_400_000;
  const open = Date.UTC(2026, 0, 20, 13); // 13:00 UTC
  const bars = [];
  for (let d = 1; d <= 14; d++) for (let k = 0; k < 24 * 12; k++) {
    const t = open - d * DAY - 13 * 3_600_000 + k * 300_000;
    const hour = new Date(t).getUTCHours();
    bars.push({ t, v: hour === 13 ? 50 : 5 }); // 13:00 is ten times busier
  }
  assert.equal(sameHourVolume(bars, open, { sec: 3600, blockMs: 300_000 }), 10);
  assert.equal(sameHourVolume([], open, { sec: 3600, blockMs: 300_000 }), null);
});
