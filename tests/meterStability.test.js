import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMEFRAMES } from '../src/config.js';
import {
  BIAS_FACTORS, AMOUNT_PRIOR, RATE_PRIOR, SOFT_ZONE, MIN_BOOK_COVERAGE, amountScales, softShare, sectionConfidence,
} from '../src/engine/sectionBias.js';
import { consensus, scoreVelocity } from '../src/engine/consensus.js';
import { masterBias } from '../src/engine/masterBias.js';
import { CandleSession } from '../src/session/candleSession.js';

/*
 * Step 1 of the meter stability work: nothing here adds lag to the needle.
 *  - all ten sections stay in the sum; Liquidity ramps with the book coverage
 *  - a few seconds or dollars of evidence give a share near 50 (pseudo-amounts)
 *  - fast factors have a soft dead-zone around zero
 *  - the score's change over the last short window (speed arrow)
 */
const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const factor = (id) => Object.values(BIAS_FACTORS).flat().find((f) => f.id === id);
const M15 = TIMEFRAMES.M15; // sessions built without a timeframe are M15
const scales = amountScales({ open: 100_000, sigma1s: 0.00006, medianMinuteVol: 10, short: 30, candleSec: 3600 });

test('scales: one short window of evidence per unit', () => {
  assert.equal(AMOUNT_PRIOR, 1);
  assert.ok(RATE_PRIOR > 0 && RATE_PRIOR < AMOUNT_PRIOR); // rates and averages: a smaller prior
  assert.equal(scales.sec, 30);
  const usd = 100_000 * 0.00006 * Math.sqrt(30);
  assert.ok(Math.abs(scales.usd - usd) < 1e-9);
  assert.equal(scales.btc, 5); // 10 ₿ a minute × 30/60
  assert.ok(Math.abs(scales.usdAvg - usd * RATE_PRIOR) < 1e-9);
  assert.ok(Math.abs(scales.usdPerMin - usd * Math.sqrt(2) * RATE_PRIOR) < 1e-9); // a minute's move
  assert.ok(Math.abs(scales.usdPerBtc - (usd / 5) * RATE_PRIOR) < 1e-9);
  // without sigma1s the candle's expected move is used; without anything: null (no prior)
  const alt = amountScales({ open: 100_000, expectedMove: 600, short: 30, candleSec: 3600 });
  assert.ok(Math.abs(alt.usd - 600 * Math.sqrt(30 / 3600)) < 1e-9);
  assert.equal(alt.btc, null);
  assert.deepEqual(Object.values(amountScales({ short: 0 })).filter((x) => x != null), []);
});

test('a few seconds of evidence stay near 50; a full candle of it still goes to one side', () => {
  const f = factor('price.timeAbove');
  const s = (above, below) => ({ scales, price: { secAbove: above, secBelow: below } });
  assert.equal(f.fn(s(0, 0)), null); // no evidence = N/A, not 50/50
  assert.ok(f.fn(s(3, 0)) < 0.55, String(f.fn(s(3, 0))));      // was 100%
  assert.ok(f.fn(s(1800, 0)) > 0.98, String(f.fn(s(1800, 0)))); // a half hour above the open
  assert.ok(Math.abs(f.fn(s(600, 200)) + f.fn(s(200, 600)) - 1) < 1e-12); // symmetric
  // without scales (old snapshots, tests): the plain ratio
  assert.equal(f.fn({ price: { secAbove: 3, secBelow: 0 } }), 1);
});

test('every amount factor with a unit gets its prior; depth and ratios do not', () => {
  for (const [id, unit] of [['price.speed', 'usdPerMin'], ['price.swing', 'usdAvg'], ['flow.push', 'usdPerBtc']]) {
    assert.match(factor(id).fn.toString(), new RegExp(`P\\(s, '${unit}'\\)`), id);
  }
  const withPrior = ['price.timeAbove', 'price.maxMove', 'price.speed', 'price.travel', 'price.fromExtreme',
    'price.swing', 'wick.size', 'flow.ledSeconds', 'flow.push', 'flow.tickVolume', 'liquidity.heavyTime',
    'vwap.timeAbove', 'vwap.band', 'vwap.volume', 'vwap.value'];
  for (const id of withPrior) assert.match(factor(id).fn.toString(), /P\(s, '/, id);
  for (const id of ['liquidity.nearDepth', 'liquidity.attack']) assert.doesNotMatch(factor(id).fn.toString(), /P\(s,/, id);
});

test('soft dead-zone: flicker near zero barely moves the share, ±full is still one side', () => {
  assert.equal(softShare(null, 100), null);
  assert.equal(softShare(0, 100), 0.5);
  assert.equal(softShare(100, 100), 1);
  assert.equal(softShare(-100, 100), 0);
  assert.equal(softShare(250, 100), 1); // clipped like signedShare
  // inside the zone: far less than the linear share (5 points → linear 52.5%)
  const small = softShare(SOFT_ZONE * 100 * 0.5, 100) - 0.5;
  assert.ok(small < 0.25 * 0.025, String(small));
  // halfway: close to linear
  assert.ok(Math.abs(softShare(50, 100) - 0.75) < 0.035);
  // odd and monotonic
  let prev = -1;
  for (let x = -100; x <= 100; x += 2.5) {
    const y = softShare(x, 100);
    assert.ok(Math.abs(y + softShare(-x, 100) - 1) < 1e-12);
    assert.ok(y >= prev); prev = y;
  }
  for (const id of ['momentum.blend', 'liquidity.topLean', 'vwap.distance']) assert.match(factor(id).fn.toString(), /softShare/, id);
});

test('Liquidity weight ramps with the book coverage instead of switching on at the gate', () => {
  const at = (coverage) => sectionConfidence('liquidity', { liquidity: { coverage } });
  assert.equal(at(null), 0);
  assert.equal(at(0), 0);
  assert.equal(at(MIN_BOOK_COVERAGE / 2), 0.5);
  assert.equal(at(MIN_BOOK_COVERAGE), 1);
  assert.equal(at(100), 1);
  assert.equal(sectionConfidence('vwap', {}), 1);
});

// a rising M15 candle with a book from the start, and the same candle with the book from minute 4
const book = (mid, k) => ({ bestBid: mid - 0.5, bestAsk: mid + 0.5, bestBidQty: 3 * k, bestAskQty: 3, bid5: 10 * k, ask5: 10, bid20: 40 * k, ask20: 40, bidWall: null, askWall: null, bidSpan: 19, askSpan: 19 });
function candle(bookFrom, n = 900) {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  const trail = [];
  for (let i = 0; i < n; i++) {
    const c = 100_000 + Math.round(25 * Math.sin(i / 15)) + i * 0.3;
    if (i >= bookFrom) s.addBook(book(c, 1.5), i * 1000 + 500);
    s.addBar({ t: i * 1000, o, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, c, v: 0.2, bv: 0.11, n: 3 });
    o = c;
    trail.push(s.snapshot());
  }
  return trail;
}

test('all ten sections in the meter; no jump when the book gate opens', () => {
  const snaps = candle(240);
  // the gate (50% of elapsed seconds) opens at second 480
  const gate = snaps.findIndex((x) => x.liquidity.coverage >= MIN_BOOK_COVERAGE);
  assert.ok(gate > 430 && gate < 530, String(gate));
  const step = Math.abs(snaps[gate].consensus.net - snaps[gate - 1].consensus.net);
  assert.ok(step < 0.5, `step at the gate ${step}`);
  const liq = (k) => snaps[k].consensus.rows.find((r) => r.id === 'liquidity');
  assert.ok(liq(gate - 40).confidence > 0.8 && liq(gate - 40).confidence < 1);
  assert.equal(liq(gate + 10).confidence, 1);
  assert.equal(masterBias(snaps[gate - 40]).sectionsTotal, 10);
  // points always add up to the score
  for (const k of [200, gate - 1, gate, 899]) {
    const c = snaps[k].consensus;
    const sum = c.rows.reduce((a, r) => a + (r.points ?? 0), 0);
    assert.ok(Math.abs(sum - c.net) < 1e-9);
  }
});

test('score velocity: change over the last short window, from one point per second', () => {
  assert.equal(scoreVelocity([], 100, 5, 30), null);
  assert.equal(scoreVelocity([{ t: 50, net: 1 }], 100, null, 30), null);
  const trail = Array.from({ length: 61 }, (_, i) => ({ t: 40 + i, net: i }));
  assert.equal(scoreVelocity(trail, 100, 70, 30), 70 - 30); // the point at t = 70
  assert.equal(scoreVelocity([{ t: 10, net: 0 }], 100, 5, 30), null); // too old: page was asleep
  assert.equal(scoreVelocity([{ t: 80, net: 0 }], 100, 5, 30), null); // nothing old enough yet

  const snaps = candle(0, 400);
  const v = snaps[399].consensus.velocity;
  assert.equal(v.windowSec, M15.windows.short);
  assert.ok(Math.abs(v.delta - (snaps[399].consensus.net - snaps[399 - M15.windows.short].consensus.net)) < 1e-9);
  // calling snapshot() twice in one second changes nothing
  assert.equal(snaps.length, 400);
  const m = masterBias(snaps[399]);
  assert.deepEqual(m.velocity, { delta: v.delta, windowSec: 15 });
  assert.equal(masterBias(null).velocity, null);
});

test('consensus of an empty snapshot is unchanged: N/A, no velocity', () => {
  const c = consensus(new CandleSession(0, 100_000, ctx).snapshot());
  assert.equal(c.ready, false);
  assert.equal(c.coverage, 0);
  for (const r of c.rows) { assert.equal(r.bull, null); assert.equal(r.confidence, 0); }
});
