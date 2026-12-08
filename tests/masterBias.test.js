import test from 'node:test';
import assert from 'node:assert/strict';
import { masterBias, gradeOf, pointerOf } from '../src/engine/masterBias.js';
import { CONFIG } from '../src/config.js';
import { CandleSession } from '../src/session/candleSession.js';

const M = CONFIG.meter;
const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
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
  const at = (elapsedSec, regime) => masterBias({ ...rise, elapsedSec, volatility: { ...rise.volatility, regime } });
  assert.match(at(900, 'Expanding').caution, /Volatility is expanding/);
  assert.match(at(100, 'Normal').caution, /Early in the candle/);
  assert.equal(at(100, 'Normal').early, true);
  assert.equal(at(900, 'Normal').caution, '');
  assert.equal(at(900, 'Normal').early, false);
  // low coverage says so instead of "waiting"
  const empty = new CandleSession(0, 100_000, ctx).snapshot();
  const one = masterBias({ ...empty, consensus: undefined, elapsedSec: 900, volume: { ...empty.volume, buyPct: 70 } });
  assert.match(one.caution, new RegExp(`Only ${CONFIG.meter.weights.volume}% of the meter weight has data`));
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
