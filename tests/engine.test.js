import test from 'node:test';
import assert from 'node:assert/strict';
import { CandleSession } from '../src/session/candleSession.js';
import { buildContext } from '../src/session/context.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { buildSamples, estimate, backtest, liveZ } from '../src/engine/probability.js';
import { candleStrength, FAMILIES } from '../src/engine/strength.js';
import { parseKline } from '../src/core/utils.js';

const T0 = Date.UTC(2026, 0, 5, 10);
const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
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
  assert.equal(candleStrength(new CandleSession(T0, 100_000, { ...ctx, sigma1s: null, sigmaBlock: null, atr: null }).snapshot()).side, 'Insufficient data');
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
  // M15 candles: the 40 of today before 10:00 UTC and a few of yesterday; one after the open is ignored
  const candles = Array.from({ length: 50 }, (_, i) => ({ t: T0 - (49 - i) * 900_000, o: 100, h: 110, l: 90, c: 100, v: 10, bv: 6 }));
  candles.push({ t: T0, o: 100, h: 500, l: 1, c: 100, v: 10, bv: 6 });
  const c = buildContext({ openTime: T0, candles, minutes: [], blocks: [] });
  assert.equal(c.prevHigh, 110);
  assert.equal(c.atr, 20);
  assert.equal(c.sigma1s, null);
  assert.equal(c.priorDayDelta, 80); // 40 earlier M15 candles today × (2×6−10)
});

// Synthetic random walk: the estimator must be calibrated and beat the base rate.
function randomWalk(candles, seed = 7) {
  let x = seed, price = 100_000;
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
  return Array.from({ length: candles * 15 }, (_, i) => { // M15: fifteen 1m blocks per candle
    const o = price;
    price = o * Math.exp(0.001 * normal());
    return { t: T0 + i * 60_000, o, c: price };
  });
}

test('probability: no look-ahead, sums to 1, rises with distance, beats no-skill', () => {
  const bars = randomWalk(2880);
  const samples = buildSamples(bars);
  const changed = bars.map((b) => ({ ...b }));
  changed[changed.length - 1].c *= 1.5;
  assert.deepEqual(buildSamples(changed).slice(0, -1), samples.slice(0, -1));
  const lo = estimate(samples, 450, -1), mid = estimate(samples, 450, 0), hi = estimate(samples, 450, 1);
  assert.ok(lo.bull < mid.bull && mid.bull < hi.bull);
  assert.ok(Math.abs(hi.bull + hi.bear + hi.neutral - 1) < 1e-9);
  // Binance Up/Down: two sides only, adding to 1, Up rising with the distance above the open
  assert.ok(Math.abs(hi.up + hi.down - 1) < 1e-12);
  assert.ok(lo.up < mid.up && mid.up < hi.up);
  assert.ok(hi.up >= hi.bull, 'Up also counts the closes inside the neutral band');
  assert.equal(estimate(samples, 450, 50).ok, false);
  for (const r of backtest(samples)) assert.ok(r.brier < r.baseline, `${r.minute}m ${r.brier} ${r.baseline}`);
  assert.equal(liveZ(100, 100, null, 10), null);
});

test('seasonal sigma: busy hours widen the remaining move, quiet ones narrow it, no hour data = the old z', async () => {
  const { SeasonProfile, bucketOf, ewmaSigma, remainingVar } = await import('../src/engine/seasonality.js');
  const tf = { sec: 3600, blockSec: 300 };
  // without a profile the remaining variance is the plain count of blocks left (old liveZ)
  assert.equal(remainingVar(T0, 1800, tf, null), 6);
  assert.equal(remainingVar(T0, 3590, tf, null), 60 / 300);
  // 20 days of 5m returns: 14:00–15:00 UTC three times as volatile as the rest
  let x = 3;
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
  const D0 = Date.UTC(2026, 0, 5); // a Monday
  const rets = [];
  for (let i = 0; i < 20 * 288; i++) {
    const t = D0 + i * 300_000;
    rets.push({ t, r: 0.001 * normal() * (new Date(t).getUTCHours() === 14 ? 3 : 1) });
  }
  const p = new SeasonProfile();
  for (const { t, r } of rets) p.add(t, r);
  const busy = D0 + 14 * 3_600_000, quiet = D0 + 3 * 3_600_000;
  assert.equal(bucketOf(busy), 14);
  assert.equal(bucketOf(Date.UTC(2026, 0, 10, 14)), 38); // Saturday
  assert.ok(p.factor2(busy) > 3 && p.factor2(quiet) < 1, `${p.factor2(busy)} ${p.factor2(quiet)}`);
  assert.ok(remainingVar(busy, 0, tf, p) > 3 * remainingVar(quiet, 0, tf, p));
  // the EWMA base sigma removes the hour effect: about the quiet-hour size, not the mixed rms
  const base = ewmaSigma(rets.slice(-288), p, 72);
  assert.ok(base > 0.0007 && base < 0.0013, String(base));
  assert.equal(ewmaSigma(rets.slice(0, 5), p, 72), null);
});

test('full candle replay: the whole candle is read, the meter follows the trend, the next candle starts empty', () => {
  const wave = Array.from({ length: 900 }, (_, i) => 100_000 + 300 * Math.sin(i / 50) + 40 * Math.sin(i / 7));
  const session = run(wave);
  const s = session.snapshot();
  assert.equal(s.coverage, 100);
  assert.equal(s.elapsedSec, 900);
  assert.ok(s.price.secAbove + s.price.secBelow <= 900);
  const up = run(Array.from({ length: 900 }, (_, i) => 100_000 + i / 1.5 + 20 * Math.sin(i / 15))).snapshot();
  assert.ok(Number.isFinite(up.consensus.net));
  assert.equal(up.consensus.side, 'Bullish');
  assert.ok(up.strength); // the old score, still read by the scoreboard tools
  // finished candles are not kept: nothing of the old record or its events is left
  for (const gone of ['finalize', 'fillCheckpoints', 'timeline', 'checkpoints']) assert.equal(session[gone], undefined, gone);
  // a new session starts empty
  const next = new CandleSession(T0 + 900_000, 100_200, ctx).snapshot();
  assert.equal(next.volume.total, 0);
  assert.equal(next.price.crossCount, 0);
});
