import test from 'node:test';
import assert from 'node:assert/strict';
import { masterBias, gradeOf, pointerOf } from '../src/engine/masterBias.js';
import { TIMEFRAMES } from '../src/config.js';
import { CandleSession } from '../src/session/candleSession.js';

const M = TIMEFRAMES.M15.meter; // the default meter (sessions built without a timeframe are M15)
const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const run = (prices, bv = 0.06) => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  prices.forEach((c, i) => {
    s.addBar({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv, n: 2 });
    o = c;
  });
  return s.snapshot();
};
const wave = Array.from({ length: 900 }, (_, i) => 100_000 + Math.round(30 * Math.sin(i / 20)) + i);
const rise = run(wave);
const fall = run(wave.map((p) => 200_000 - p), 0.04);
/** True when no value anywhere in the model is undefined, NaN or Infinity. */
const clean = (v) => {
  if (v === undefined) return false;
  if (typeof v === 'number') return Number.isFinite(v);
  if (v && typeof v === 'object') return Object.values(v).every(clean);
  return true;
};

test('no data gives N/A values (null), never an invented 50/50', () => {
  for (const m of [masterBias(null), masterBias(new CandleSession(0, 100_000, ctx).snapshot())]) {
    assert.equal(m.ready, false);
    assert.equal(m.side, null);
    assert.equal(m.net, null);
    assert.equal(m.share, null);
    assert.equal(m.lean, null);
    assert.equal(m.agree, null);
    assert.equal(m.fast, null);
    assert.equal(m.pointer, null);
    assert.equal(m.turning, false);
    assert.equal(m.neutral, null);
    assert.equal(m.sectionsTotal, 0);
    assert.equal(m.rows.length, 10);
    for (const k of ['bear', 'bull']) assert.deepEqual(m[k], { weight: null, sections: null, close: null });
    assert.equal('strip' in m, false);
    assert.match(m.caution, /Waiting for enough data/);
    assert.ok(clean(m));
  }
});

test('score and side are the weighted section consensus', () => {
  const m = masterBias(rise);
  assert.equal(m.ready, true);
  assert.equal(m.net, rise.consensus.net);
  assert.equal(m.side, 'Bullish');
  assert.notEqual(m.net, rise.strength.net); // the old score is no longer the needle
  assert.ok(clean(m));
});

test('direction follows the data, and both sides add to 100', () => {
  const a = masterBias(rise), b = masterBias(fall);
  assert.ok(a.net > 0 && b.net < 0);
  assert.ok(a.sections.bull > a.sections.bear);
  assert.ok(b.sections.bear > b.sections.bull);
  for (const m of [a, b]) {
    assert.equal(m.share.bull + m.share.bear, 100);
    assert.equal(m.lean.bull + m.lean.even + m.lean.bear, 100);
    assert.equal(m.bull.weight, m.lean.bull);
  }
  assert.deepEqual(a.share, { bull: b.share.bear, bear: b.share.bull });
  assert.equal(a.agree.weight, a.lean.bull);
  assert.equal(a.agree.n, a.sections.bull);
  assert.match(a.detail, /% of weight agrees/);
});

test('hysteresis: a side is kept just under the entry threshold', () => {
  const near = { ...rise, consensus: { ...rise.consensus, net: M.sideEnter - 2 } };
  assert.equal(masterBias(near).side, 'Balanced');
  assert.equal(masterBias(near, 'Bullish').side, 'Bullish');
});

test('fast sections pointing the other way raise the turn caution', () => {
  const c = rise.consensus;
  const m = masterBias({ ...rise, consensus: { ...c, net: 40, fast: { net: -30, side: 'Bearish' } } });
  assert.equal(m.turning, true);
  assert.match(m.caution, /turn may be starting/);
  const calm = masterBias({ ...rise, consensus: { ...c, net: 40, fast: { net: 20, side: 'Bullish' } } });
  assert.equal(calm.turning, false);
});

test('grade follows the size of the score and Balanced has none', () => {
  assert.equal(gradeOf(null), null);
  assert.equal(gradeOf(M.sideEnter - 1), null);
  assert.equal(gradeOf(M.sideEnter), 'Mild');
  assert.equal(gradeOf(-35), 'Moderate');
  assert.equal(gradeOf(60), 'Strong');
});

test('close estimate is N/A unless the probability is usable, and never feeds the score', () => {
  const off = masterBias(rise);
  assert.equal(off.bull.close, null);
  assert.equal(off.neutral, null);
  const on = masterBias({ ...rise, probability: { ok: true, bull: 0.5, bear: 0.3, neutral: 0.2, n: 100, margin: 0.1 } });
  assert.equal(on.bull.close, 0.5);
  assert.equal(on.bear.close, 0.3);
  assert.equal(on.neutral, 0.2);
  assert.equal(on.net, off.net);
});

test('caution and early flag', () => {
  const at = (elapsedSec, regime, m60 = -1, consistency = 80) => masterBias({ ...rise, elapsedSec,
    volatility: { ...rise.volatility, regime, consistency }, momentum: { ...rise.momentum, m60 } });
  assert.equal(rise.consensus.side ?? masterBias(rise).side, 'Bullish');
  // VOL↑ only against the side or both ways, never for the side's own clean move
  assert.match(at(900, 'Expanding').caution, /Volatility is expanding/);
  assert.equal(at(900, 'Expanding').volUp, true);
  assert.equal(at(900, 'Expanding', 2).volUp, false);
  assert.equal(at(900, 'Expanding', 2).caution, '');
  assert.equal(at(900, 'Expanding', 2, 10).volUp, true); // two-sided: an inefficient path
  assert.match(at(100, 'Normal').caution, /Early in the candle/);
  assert.equal(at(100, 'Normal').early, true);
  assert.equal(at(900, 'Normal').caution, '');
  assert.equal(at(900, 'Normal').early, false);
  // low coverage says so instead of "waiting"
  const empty = new CandleSession(0, 100_000, ctx).snapshot();
  const one = masterBias({ ...empty, consensus: undefined, elapsedSec: 900, volume: { ...empty.volume, buyPct: 70 } });
  assert.match(one.caution, new RegExp(`Only ${M.weights.volume}% of the meter weight has data`));
});

test('the small triangle: the fast sections alone, where the needle may be heading', () => {
  // the case the old three-part mean hid: fast sections already turned, the rest still bullish
  const p = pointerOf({ fast: { net: -10 }, share: { bear: 5, bull: 95 }, lean: { bear: 0, even: 10, bull: 90 },
    close: { bear: 0.1, neutral: 0.1, bull: 0.8 } }, M);
  assert.equal(p.net, -10); // not (−10 + 90 + 70) ÷ 3 = +50
  assert.equal(p.side, 'Balanced');
  assert.deepEqual(Object.keys(p).sort(), ['net', 'side']);
  // the lean and the Close Estimate no longer move it
  assert.deepEqual(pointerOf({ fast: { net: 30 }, close: { bear: 0.99, neutral: 0, bull: 0.01 } }, M), pointerOf({ fast: { net: 30 } }, M));
  // a mirror gives the mirror, kept inside the arc
  assert.equal(pointerOf({ fast: { net: 40 } }, M).net, -pointerOf({ fast: { net: -40 } }, M).net);
  assert.equal(pointerOf({ fast: { net: 140 } }, M).net, 100);
  // no fast data = no triangle, whatever else there is
  assert.equal(pointerOf({}, M), null);
  assert.equal(pointerOf({ fast: { net: null }, close: { bear: 0.2, neutral: 0.1, bull: 0.7 } }, M), null);
  // colour: Balanced inside the meter's own threshold, so the opposite zone = TURN?
  assert.equal(pointerOf({ fast: { net: M.sideEnter - 1 } }, M).side, 'Balanced');
  assert.equal(pointerOf({ fast: { net: M.sideEnter } }, M).side, 'Bullish');
  assert.equal(pointerOf({ fast: { net: -M.sideEnter } }, M).side, 'Bearish');
});

test('the triangle needs a score; it follows the fast sections, never the Close Estimate', () => {
  assert.equal(masterBias(new CandleSession(0, 100_000, ctx).snapshot()).pointer, null);
  const m = masterBias(rise);
  assert.equal(m.pointer.net, m.fast.net);
  assert.equal(m.closeN, null); // no calibration in this replay
  const withClose = masterBias({ ...rise, probability: { ok: true, bull: 0.7, bear: 0.2, neutral: 0.1, n: 300 } });
  assert.deepEqual(withClose.pointer, m.pointer);
  assert.equal(withClose.closeN, 300); // how many past candles the Close Estimate rests on
  assert.ok(clean(withClose));
  // TURN? (turning) is exactly the triangle in the zone opposite the side
  assert.equal(m.turning, m.pointer.side !== 'Balanced' && m.pointer.side !== m.side && m.side !== 'Balanced');
});

test('Close Estimate as Up/Down (Binance rule), and CONFLICT when it clearly disagrees with the side', async () => {
  const { CONFLICT_P } = await import('../src/engine/masterBias.js');
  const est = (up) => ({ ok: true, up, down: 1 - up, bull: up - 0.1, bear: 0.9 - up, neutral: 0.2, n: 300, margin: 0.05 });
  const agree = masterBias({ ...rise, probability: est(0.7) });
  assert.equal(agree.side, 'Bullish');
  assert.equal(agree.bull.close, 0.7);   // Up, not the three-way bull share
  assert.ok(Math.abs(agree.bear.close - 0.3) < 1e-12);
  assert.equal(agree.conflict, false);
  const against = masterBias({ ...rise, probability: est(1 - CONFLICT_P) });
  assert.equal(against.conflict, true);
  assert.match(against.caution, /Meter and Close Estimate disagree \(DN 55%\)/);
  assert.equal(masterBias({ ...rise, probability: est(0.5) }).conflict, false);
  // not in the early part of the candle, where both say little
  assert.equal(masterBias({ ...rise, elapsedSec: 100, probability: est(0.2) }).conflict, false);
  // TURN? still comes first
  assert.equal(masterBias({ ...rise, probability: est(0.2), consensus: { ...rise.consensus, fast: { net: -40 } } }).caution.startsWith('Fast sections'), true);
});

test('MeterState: the side and TURN? memory live in the engine; TURN? needs one short window', async () => {
  const { MeterState } = await import('../src/engine/meterState.js');
  const st = new MeterState('M15');
  const turned = (elapsedSec) => ({ ...rise, elapsedSec, consensus: { ...rise.consensus, fast: { net: -40, side: 'Bearish' } } });
  assert.equal(st.update(rise).side, 'Bullish');
  assert.equal(st.side, 'Bullish');
  // the fast sections turn: no TURN? for the first 15 s (M15 short window), then it shows
  assert.equal(TIMEFRAMES.M15.windows.short, 15);
  assert.equal(st.update(turned(880)).turning, false);
  assert.equal(st.update(turned(890)).turning, false);
  assert.equal(st.update(turned(895)).turning, true);
  // a gap in the condition starts the wait again
  assert.equal(st.update({ ...rise, elapsedSec: 896 }).turning, false);
  assert.equal(st.update(turned(897)).turning, false);
  // a new candle forgets the side
  st.update({ ...rise, openTime: 900_000, elapsedSec: 5, consensus: { ...rise.consensus, ready: false, net: null } });
  assert.equal(st.side, null);
  // masterBias alone (no memory) keeps the immediate rule
  assert.equal(masterBias(turned(900), 'Bullish').turning, true);
});

test('RANGE regime: a side needs a larger score to start, but keeps the usual exit', async () => {
  const { sideOf } = await import('../src/engine/consensus.js');
  const x = M.sideEnter + 1; // 19: enough in a normal regime, not in a RANGE
  assert.equal(sideOf(x, null, M), 'Bullish');
  assert.equal(sideOf(x, null, M, 'RANGE'), 'Balanced');
  assert.equal(sideOf(M.rangeEnter, null, M, 'RANGE'), 'Bullish');
  assert.equal(sideOf(-x, 'Bearish', M, 'RANGE'), 'Bearish'); // kept until |score| < 10
  assert.equal(sideOf(x, null, M, 'TREND'), 'Bullish');
  assert.equal(TIMEFRAMES.M15.meter.rangeEnter, 22);
});

test('position and participation groups, each on its own scale; the needle is unchanged', async () => {
  const { GROUPS, weightedScore } = await import('../src/engine/consensus.js');
  const m = masterBias(rise);
  assert.deepEqual(GROUPS.position, ['vwap', 'structure', 'price']);
  assert.equal(GROUPS.participation.length, 7);
  for (const [k, ids] of Object.entries(GROUPS)) {
    const own = weightedScore(m.rows.filter((r) => ids.includes(r.id))).net;
    assert.ok(Math.abs(m.groups[k].net - own) < 1e-9, k);
  }
  // the needle is the weight-mix of the two groups
  const w = (ids) => ids.reduce((a, id) => a + M.weights[id], 0);
  const mix = (m.groups.position.net * w(GROUPS.position) + m.groups.participation.net * w(GROUPS.participation)) / 100;
  assert.ok(Math.abs(mix - m.net) < 1e-9);
});

test('fast score: quick factors only, divided by the fast weight that has data', async () => {
  const { fastScore } = await import('../src/engine/consensus.js');
  const base = { pressure: { buying1m: 80, buying5m: 80 }, momentum: { bullish: 60, bearish: 0 }, liquidity: { coverage: null } };
  const noBook = fastScore(base, M);
  // no book: Pressure and Momentum share the whole scale, so a full push still reaches far
  const withBook = fastScore({ ...base, liquidity: { coverage: 100, buyVsAsk: 1, sellVsBid: 1, topLean: 0 } }, M);
  assert.ok(noBook > withBook, `${noBook} ${withBook}`);
  // breakouts over the whole candle are not quick: they do not move it
  const slow = fastScore({ ...base, pressure: { ...base.pressure, breakoutAttempts: 9, failedBreakouts: 0, breakdownAttempts: 0, failedBreakdowns: 0 } }, M);
  assert.equal(slow, noBook);
  assert.equal(fastScore({ pressure: {}, momentum: {}, liquidity: {} }, M), null);
});
