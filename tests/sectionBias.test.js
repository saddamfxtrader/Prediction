import test from 'node:test';
import assert from 'node:assert/strict';
import { BIAS_FACTORS, sectionBias, EVENT_PRIOR } from '../src/engine/sectionBias.js';
import { SECTIONS } from '../src/ui/cards.js';
import { CandleSession } from '../src/session/candleSession.js';
import { parseDepth } from '../src/analyzers/liquidity.js';

const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
// book: the top-of-book side that is heavier (bid when the candle rises, ask when it falls)
const book = (mid, heavy) => {
  const level = (i, side) => [String(mid + side * (0.005 + i)), String(heavy === side ? 3 : 1)];
  return parseDepth({ bids: Array.from({ length: 20 }, (_, i) => level(i, -1)), asks: Array.from({ length: 20 }, (_, i) => level(i, 1)) });
};
const run = (prices, bv = 0.06) => {
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000;
  prices.forEach((c, i) => {
    s.addBar({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv, n: 2 });
    s.addBook(book(c, bv > 0.05 ? -1 : 1), i * 1000 + 500);
    o = c;
  });
  return s.snapshot();
};
const ids = SECTIONS.map((s) => s.id);

test('every card section has a summary rule', () => {
  assert.deepEqual(Object.keys(BIAS_FACTORS), ids);
  assert.equal(ids.length, 10);
});

test('no data gives N/A (null), never an invented 50/50', () => {
  const s = new CandleSession(0, 100_000, ctx).snapshot();
  for (const id of ids) assert.equal(sectionBias(id, s), null, id);
});

test('bull + bear is always 100, and direction follows the data', () => {
  const up = Array.from({ length: 900 }, (_, i) => 100_000 + i);
  const rise = run(up);
  const fall = run(up.map((p) => 200_000 - p), 0.04);
  for (const id of ids) {
    const a = sectionBias(id, rise), b = sectionBias(id, fall);
    assert.equal(a.bull + a.bear, 100, id);
    assert.equal(b.bull + b.bear, 100, id);
    assert.ok(a.bull > b.bull, `${id}: ${a.bull} vs ${b.bull}`);
  }
  assert.deepEqual(sectionBias('volume', rise), { bull: 60, bear: 40 });
});

const factor = (id) => Object.values(BIAS_FACTORS).flat().find((f) => f.id === id);

test('a failed breakout counts once, for the bears', () => {
  const p = { breakoutAttempts: 1, failedBreakouts: 1, breakdownAttempts: 0, failedBreakdowns: 0 };
  // one event: bearish, but shrunk toward even (EVENT_PRIOR), never a full 0
  assert.equal(factor('pressure.breaks').fn({ pressure: p }), EVENT_PRIOR / (1 + 2 * EVENT_PRIOR));
});

test('rare-event counts are shrunk: one event is not 100%, many events still lean hard', () => {
  const bos = (up, down) => factor('structure.bos').fn({ structure: { bosUp: up, bosDown: down } });
  assert.equal(bos(1, 0), 0.6);
  assert.ok(bos(20, 0) > 0.9);
  assert.equal(bos(0, 0), null); // no events = no evidence
  assert.equal(bos(3, 3), 0.5);
  // amounts ($, seconds) are not shrunk
  assert.equal(factor('price.timeAbove').fn({ price: { secAbove: 10, secBelow: 0 } }), 1);
});

test('factor ids are unique and every meter factor is counted in one section only', () => {
  const ids = Object.values(BIAS_FACTORS).flat().map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [sec, list] of Object.entries(BIAS_FACTORS)) for (const f of list) assert.ok(f.id.startsWith(`${sec}.`), f.id);
  // duplicates of evidence another section owns are left out of the meter only
  const off = Object.values(BIAS_FACTORS).flat().filter((f) => f.meter === false).map((f) => f.id).sort();
  assert.deepEqual(off, ['pressure.book', 'wick.body']);
});

test('meter view leaves out the duplicate factors, the header keeps them', () => {
  const snap = { wick: { lower: 1, upper: 1, lowerGrowth: null, upperGrowth: null, range: 10 }, current: 110, open: 100 };
  assert.deepEqual(sectionBias('wick', snap), { bull: 75, bear: 25 }); // size 0.5 + body 1.0
  assert.deepEqual(sectionBias('wick', snap, { meter: true }), { bull: 50, bear: 50 }); // size only
});
