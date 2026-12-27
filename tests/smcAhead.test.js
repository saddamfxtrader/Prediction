/* §16, tests 2 and 8, on made-up markets: nothing later is looked at; a longer history says the same; and a run that goes on close by close says what a whole new one says. (On real candles: mockups/smc-confluence/tests/.) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, smcRun, smcAt, quartersOf, minutesOf, withMinutes, minuteMatters } from '../src/analyzers/smcConfluence.js';
import { MS } from '../src/analyzers/smcContext.js';
import { market, windowOf, simulate } from './smcMoves.js';

/** What is asked of an answer; signals from so long ago that the window's beginning decides whether they are there are left out. */
const said = (a) => JSON.stringify({ ...a, signals: a.signals.filter((g) => g.t > a.t - 90 * MS.M5) });
/** Moments of a market: where a signal or a setup in its zone is, and some between, M1 closes among them. */
function moments(S, from, to, n) {
  const W = world(S), at = (t) => W.X.M5.t.indexOf(t), R = simulate(W, at(from), at(to) - 1), near = [...R.signals.flatMap((g) => [g.t, g.t + 420_000]), ...R.ended.filter((e) => e.S.touchI >= 0).map((e) => e.S.touch + 60_000)], even = Array.from({ length: n }, (_, i) => from + Math.floor(((to - from) * i) / n / MS.M1) * MS.M1);
  return [...new Set([...near.filter((_, i) => i % Math.ceil(near.length / n) === 0), ...even])].filter((t) => t > from && t < to).sort((a, b) => a - b);
}

for (const seed of [1, 2]) test(`test 2, market ${seed}: the answer of T is letter for letter the same when 300 more candles are there`, () => {
  const S = market(seed), begin = S.m5[2500].t, from = begin + 999 * MS.M5, late = windowOf(S, begin + 1300 * MS.M5, 1300), first = (l, ms, t) => l.filter((b) => b.t + ms <= t), start = Math.ceil(begin / MS.M15) * MS.M15 - 700 * MS.M15, m1 = S.m1.filter((b) => b.t >= begin + 300 * MS.M5), m15 = S.m15.filter((b) => b.t >= start);
  const long = { m1: first(m1, MS.M1, late.m5.at(-1).t + MS.M5), m5: S.m5.slice(2500, 3800), m15: first(m15, MS.M15, late.m5.at(-1).t + MS.M5), eth: S.eth.slice(2500, 3800), days: S.days }, L = world(long), list = moments(long, from, from + 300 * MS.M5, 170); let signals = 0;
  for (const T of list) { const now = { m1: first(long.m1, MS.M1, T), m5: first(long.m5, MS.M5, T), m15: first(long.m15, MS.M15, T), eth: first(long.eth, MS.M5, T), days: first(long.days, MS.D1, T) }, a = smcAt(world(now), T), b = smcAt(L, T); assert.equal(JSON.stringify(a), JSON.stringify(b), new Date(T).toISOString()); if (a.stage !== 'NONE') signals++; }
  assert.ok(list.length >= 150 && signals >= 30, `${list.length} moments, ${signals} with a setup`);
});

test('test 8: 999 and 1500 candles say the same now', () => {
  let n = 0; for (const seed of [3, 4]) { const S = market(seed, 22), end = S.m1.at(-1).t + MS.M1; for (const T of moments(S, end - 500 * MS.M5, end, 40)) { const days = { days: S.days.filter((d) => d.t + MS.D1 <= T) }; n++; assert.equal(said(smcAt(world({ ...windowOf(S, T, 999), ...days }), T)), said(smcAt(world({ ...windowOf(S, T, 1500), ...days }), T)), `${seed} ${new Date(T).toISOString()}`); } }
  assert.ok(n >= 60);
});

test('a run that goes on says what a whole new one says, at M5 closes and between them; also when its candles have begun to leave the window', () => {
  let n = 0, busy = 0; for (const seed of [2, 5]) {
    const S = market(seed), end = S.m5.at(-1).t; let R = null, Q = null;
    for (let T = end - 170 * MS.M5; T <= end - MS.M5; T += MS.M5) {
      const L = windowOf(S, T); if (Q?.list.at(-1).t !== L.m15.at(-1).t) Q = quartersOf(L.m15); L.m15 = Q.list; const W = world({ ...L, quarters: Q }); R = smcRun(W, T, R);
      if (R.live.length || (T / MS.M5) % 9 === 0) { n++; busy += R.live.length > 0; assert.equal(said(smcAt(W, T, R)), said(smcAt(W, T)), `${seed} ${new Date(T).toISOString()}`); }
      if (minuteMatters(R, T)) for (let m = 1; m < 5; m++) { const Tm = T + m * MS.M1, V = withMinutes(W, minutesOf(windowOf(S, Tm).m1)); R = smcRun(V, Tm, R); assert.equal(said(smcAt(V, Tm, R)), said(smcAt(V, Tm)), `${seed} ${new Date(Tm).toISOString()}`); }
    }
  }
  assert.ok(n > 60 && busy > 40, `${n} ${busy}`);
});
