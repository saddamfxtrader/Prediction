// The four-week test of the five-minute calls (research/five/rule.mjs): it replays the page. On the six real hours of tests/five.test.js. No request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calls, single, verdict } from '../research/five/rule.mjs';
import { dipReading } from '../src/analyzers/dip.js';

const MIN = 60_000, S = JSON.parse(readFileSync(new URL('../research/five/sample.json', import.meta.url), 'utf8')), MS = { M1: MIN, M5: 5 * MIN, M15: 15 * MIN };
const ALL = Object.fromEntries(Object.keys(MS).map((tf) => [tf, S[tf].rows.map(([m, o, h, l, c, v, bv]) => ({ t: S[tf].from + m * MIN, o, h, l, c, v, bv }))]));
const done = (tf, T) => ALL[tf].filter((b) => b.t + MS[tf] <= T).slice(-999), from = S.start, to = S.start + 360 * MIN, OUT = calls(ALL, { from, to });
const key = (x) => [x.T, x.side, x.grade];

test('it finds the calls of the learned model, less those DIP and DON\'T CHASE keep off the chart, and no others', () => {
  const want = S.says.flatMap(([, side, grade], i) => {
    const T = from + i * MIN, D = Math.floor(T / MS.M5) * MS.M5, dip = side ? dipReading(done('M5', D), done('M15', D), D) : null;
    return !side || dip?.kind === 'chase' || dip?.side === -side ? [] : [[T, side, grade]];
  });
  assert.ok(want.length >= 10); assert.deepEqual(OUT.map(key), want);
});

test('it never looks ahead, and a stretch cut in two gives the same calls', () => {
  const mid = from + 210 * MIN, cut = Object.fromEntries(Object.keys(MS).map((tf) => [tf, ALL[tf].filter((b) => b.t + MS[tf] <= mid)]));
  assert.deepEqual(calls(cut, { from, to: mid }), OUT.filter((x) => x.T < mid)); assert.deepEqual([...calls(ALL, { from, to: mid }), ...calls(ALL, { from: mid, to })], OUT);
});

test('a gap in the candles silences the minutes the page would be silent in, and only them', () => {
  const hole = { ...ALL, M1: ALL.M1.toSpliced(1100, 1) }, T = ALL.M1[1100].t;
  assert.deepEqual(calls(hole, { from, to }).map(key), OUT.filter((x) => x.T <= T).map(key));
});

test('one trade at a time: the next only when the one before is over', () => {
  const at = (...m) => m.map((x) => ({ T: x * MIN }));
  assert.deepEqual(single(at(0, 1, 5, 6, 7, 13)), at(0, 6, 13)); assert.deepEqual(single([]), []);
});

test('the verdict, as it was written before the days began', () => {
  const r = (p, low) => ({ p, low });
  assert.equal(verdict(r(0.57, 0.53), r(0.55, 0.51)), 'HOLDS'); assert.equal(verdict(r(0.57, 0.53), r(0.53, 0.49)), 'NOT CLEAR'); assert.equal(verdict(r(0.52, 0.48), r(0.54, 0.51)), 'NOT CLEAR');
  assert.equal(verdict(r(0.52, 0.48), r(0.5, 0.46)), 'BROKEN');
});
