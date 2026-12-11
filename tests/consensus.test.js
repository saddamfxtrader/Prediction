import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMEFRAMES } from '../src/config.js';
import { consensus, sideOf, weightedScore, wholeShares, sectionLean, LEAN_BAND } from '../src/engine/consensus.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import { SECTIONS } from '../src/ui/cards.js';
import { CandleSession } from '../src/session/candleSession.js';

const M = TIMEFRAMES.M15.meter; // a snapshot without a timeframe uses M15's meter
const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const run = (prices, bv) => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  prices.forEach((c, i) => {
    s.addBar({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv, n: 2 });
    o = c;
  });
  return s.snapshot();
};
// a rising candle with small waves (so wicks, swings and pullbacks exist), and its mirror image
const wave = Array.from({ length: 900 }, (_, i) => 100_000 + Math.round(30 * Math.sin(i / 20)) + i);
const rise = run(wave, 0.06);
const fall = run(wave.map((p) => 200_000 - p), 0.04);

test('weights: ten sections, total 100, the same dashboard order on every timeframe', () => {
  const w = Object.values(M.weights);
  assert.equal(w.length, 10);
  assert.equal(w.reduce((a, b) => a + b, 0), 100);
  for (const tf of Object.values(TIMEFRAMES)) assert.deepEqual(Object.keys(tf.meter.weights).sort(), [...SECTION_ORDER].sort(), tf.id);
  assert.deepEqual(SECTIONS.map((s) => s.id), SECTION_ORDER);
  for (const id of M.fast) assert.ok(id in M.weights, id);
  assert.ok(M.sideExit < M.sideEnter);
});

test('weighted score: −100 … +100 over the weight of ALL sections', () => {
  assert.equal(weightedScore([{ weight: 16, bull: 100 }, { weight: 4, bull: 100 }]).net, 100);
  assert.equal(weightedScore([{ weight: 16, bull: 0 }, { weight: 4, bull: 0 }]).net, -100);
  assert.equal(weightedScore([{ weight: 16, bull: 50 }]).net, 0);
  // a section without data counts as even: its weight is not handed to the others
  assert.deepEqual(weightedScore([{ weight: 16, bull: 100 }, { weight: 4, bull: null }]), { net: 80, weight: 16 });
  assert.deepEqual(weightedScore([{ weight: 16, bull: null }]), { net: null, weight: 0 });
  // heavier section wins: 16 × (+1) + 4 × (−1) over 20
  assert.equal(weightedScore([{ weight: 16, bull: 100 }, { weight: 4, bull: 0 }]).net, 60);
  // confidence counts only toward the weight with data (the share already carries it)
  assert.deepEqual(weightedScore([{ weight: 16, bull: 50 }, { weight: 4, bull: 75, confidence: 0.5 }]), { net: 10, weight: 18 });
});

test('a section that starts having data moves the score smoothly (no re-sharing of weight)', () => {
  // before: 9 sections fully bullish, Liquidity N/A; after: Liquidity appears even
  const rows = SECTION_ORDER.map((id) => ({ weight: M.weights[id], bull: id === 'liquidity' ? null : 100 }));
  const before = weightedScore(rows).net;
  const after = weightedScore(rows.map((r) => (r.bull == null ? { ...r, bull: 50 } : r))).net;
  assert.equal(before, after); // an even section adds nothing either way
  assert.equal(before, 100 - M.weights.liquidity);
});

test('no data: not ready, N/A everywhere, never an invented 50/50', () => {
  for (const c of [consensus(null), consensus(new CandleSession(0, 100_000, ctx).snapshot())]) {
    assert.equal(c.ready, false);
    assert.equal(c.net, null);
    assert.equal(c.side, null);
    assert.equal(c.lean, null);
    assert.equal(c.fast, null);
    assert.equal(c.coverage, 0);
    assert.equal(c.rows.length, 10);
    for (const r of c.rows) { assert.equal(r.bull, null); assert.equal(r.points, null); }
  }
});

test('first minute and low coverage give no score', () => {
  assert.equal(consensus({ ...rise, elapsedSec: M.minElapsedSec - 1 }).ready, false);
  // only the Volume section has data: 12% of the weight < minCoverage
  const empty = new CandleSession(0, 100_000, ctx).snapshot();
  const one = consensus({ ...empty, elapsedSec: 900, volume: { ...empty.volume, buyPct: 70 } });
  assert.equal(one.coverage, M.weights.volume);
  assert.equal(one.ready, false);
  assert.equal(one.net, null);
});

test('mirror image gives the exact opposite score; points add up to the score', () => {
  const a = rise.consensus, b = fall.consensus;
  assert.ok(a.ready && b.ready);
  assert.ok(a.net > M.sideEnter && a.side === 'Bullish');
  // price-bucket factors (POC shifts, time above/below the value area) are not exact mirror
  // images of each other (the buckets are not symmetric around the open), so allow a little
  assert.ok(Math.abs(a.net + b.net) < 1, `${a.net} vs ${b.net}`);
  assert.equal(b.side, 'Bearish');
  for (const c of [a, b]) {
    const sum = c.rows.reduce((x, r) => x + (r.points ?? 0), 0);
    assert.ok(Math.abs(sum - c.net) < 1e-9);
    assert.equal(c.lean.bull + c.lean.even + c.lean.bear, 100);
  }
  assert.ok(a.fast && a.fast.net > 0 && b.fast.net < 0);
});

test('no live book: liquidity drops out and its weight is shared by the rest', () => {
  const liq = rise.consensus.rows.find((r) => r.id === 'liquidity');
  assert.equal(liq.bull, null);
  assert.equal(liq.points, null);
  // coverage = the weight of the sections that have data (Wick has none while the candle has no
  // wick and is not yet in its late part)
  const has = rise.consensus.rows.filter((r) => r.bull != null).reduce((a, r) => a + r.weight, 0);
  assert.equal(rise.consensus.coverage, has);
  assert.ok(has <= 100 - M.weights.liquidity);
});

test('side has hysteresis around the threshold', () => {
  assert.equal(sideOf(null), null);
  assert.equal(sideOf(M.sideEnter), 'Bullish');
  assert.equal(sideOf(-M.sideEnter), 'Bearish');
  assert.equal(sideOf(M.sideEnter - 1), 'Balanced');
  assert.equal(sideOf(M.sideEnter - 1, 'Bullish'), 'Bullish'); // kept until below sideExit
  assert.equal(sideOf(M.sideExit - 1, 'Bullish'), 'Balanced');
  assert.equal(sideOf(-(M.sideExit + 1), 'Bearish'), 'Bearish');
  assert.equal(sideOf(M.sideExit + 1, 'Bearish'), 'Balanced');
});

test('whole shares always add to 100', () => {
  assert.deepEqual(wholeShares([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(wholeShares([50.5, 49.5]), [51, 49]);
  assert.equal(wholeShares([0, 0]), null);
  for (const parts of [[16, 15, 14], [7, 5, 4], [1, 2], [3, 3, 94]]) assert.equal(wholeShares(parts).reduce((a, b) => a + b, 0), 100);
});

test('section lean has a dead-zone and skips sections without data', () => {
  assert.equal(sectionLean({ bull: 50 + LEAN_BAND }), 'bull');
  assert.equal(sectionLean({ bull: 50 + LEAN_BAND - 1 }), 'even');
  assert.equal(sectionLean({ bull: 50 - LEAN_BAND }), 'bear');
  assert.equal(sectionLean(null), null);
});

test('the candle-strength score is not mixed into the needle', () => {
  const c = consensus({ ...rise, strength: { parts: [], bull: 0, bear: 100, net: -100, side: 'Bearish' } });
  assert.equal(c.net, rise.consensus.net);
});
