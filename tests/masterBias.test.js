import test from 'node:test';
import assert from 'node:assert/strict';
import { masterBias, sectionLean, gradeOf, LEAN_BAND } from '../src/engine/masterBias.js';
import { SIDE_THRESHOLD } from '../src/engine/strength.js';
import { CandleSession } from '../src/session/candleSession.js';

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
const up = Array.from({ length: 900 }, (_, i) => 100_000 + i);
const down = up.map((p) => 200_000 - p);
const ready = (extra = {}) => ({ parts: [], bull: 30, bear: 10, net: 20, side: 'Bullish', ...extra });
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
    assert.equal(m.agree, null);
    assert.equal(m.neutral, null);
    assert.equal(m.sectionsTotal, 0);
    for (const k of ['bear', 'bull']) assert.deepEqual(m[k], { strength: null, sections: null, close: null });
    assert.deepEqual(m.strip.change, { diff: null, pct: null });
    assert.deepEqual(m.strip.volume, { total: null, deltaPct: null, relative: null });
    assert.ok(clean(m));
  }
});

test('score and side are exactly the candle strength, with nothing added', () => {
  const s = run(up);
  const m = masterBias(s);
  assert.equal(m.ready, true);
  assert.equal(m.net, s.strength.net);
  assert.equal(m.side, s.strength.side);
  assert.equal(m.side, 'Bullish');
  assert.ok(clean(m));
});

test('direction follows the data', () => {
  const rise = masterBias(run(up));
  const fall = masterBias(run(down, 0.04));
  assert.ok(rise.net > 0 && fall.net < 0);
  assert.ok(rise.sections.bull > rise.sections.bear);
  assert.ok(fall.sections.bear > fall.sections.bull);
  assert.equal(rise.share.bull + rise.share.bear, 100);
  assert.equal(fall.share.bull + fall.share.bear, 100);
  assert.ok(rise.share.bull > fall.share.bull);
  // ten card sections exist; Liquidity has no live book in this replay, so it is skipped (9 counted)
  assert.equal(rise.sectionsTotal, 9);
  assert.match(rise.detail, /of 9 sections agree/);
});

test('header share: bull / (bull + bear), and null when both are zero', () => {
  const base = run(Array(300).fill(100_000));
  assert.deepEqual(masterBias({ ...base, strength: ready() }).share, { bull: 75, bear: 25 });
  assert.equal(masterBias({ ...base, strength: ready({ bull: 0, bear: 0, net: 0, side: 'Balanced' }) }).share, null);
});

test('section lean has a dead-zone and skips sections without data', () => {
  assert.equal(sectionLean({ bull: 50 + LEAN_BAND }), 'bull');
  assert.equal(sectionLean({ bull: 50 + LEAN_BAND - 1 }), 'even');
  assert.equal(sectionLean({ bull: 50 - LEAN_BAND }), 'bear');
  assert.equal(sectionLean({ bull: 50 - LEAN_BAND + 1 }), 'even');
  assert.equal(sectionLean(null), null);
});

test('grade follows the size of the score and Balanced has none', () => {
  assert.equal(gradeOf(null), null);
  assert.equal(gradeOf(SIDE_THRESHOLD - 1), null);
  assert.equal(gradeOf(SIDE_THRESHOLD), 'Mild');
  assert.equal(gradeOf(-35), 'Moderate');
  assert.equal(gradeOf(60), 'Strong');
});

test('close estimate is N/A unless the probability is usable', () => {
  const base = run(Array(300).fill(100_000));
  const off = masterBias({ ...base, strength: ready() });
  assert.equal(off.bull.close, null);
  assert.equal(off.neutral, null);
  const on = masterBias({ ...base, strength: ready(), probability: { ok: true, bull: 0.5, bear: 0.3, neutral: 0.2, n: 100, margin: 0.1 } });
  assert.equal(on.bull.close, 0.5);
  assert.equal(on.bear.close, 0.3);
  assert.equal(on.neutral, 0.2);
});

test('caution follows the same rules as Candle Strength', () => {
  const base = run(Array(300).fill(100_000));
  const at = (elapsedSec, regime) => masterBias({ ...base, elapsedSec, strength: ready(), volatility: { ...base.volatility, regime } }).caution;
  assert.match(at(900, 'Expanding'), /Volatility is expanding/);
  assert.match(at(100, 'Normal'), /Early in the candle/);
  assert.equal(at(900, 'Normal'), '');
  // 300 flat bars already give a (Balanced or one-sided) score; only an empty candle is "waiting"
  assert.match(masterBias(new CandleSession(0, 100_000, ctx).snapshot()).caution, /Waiting for enough data/);
});
