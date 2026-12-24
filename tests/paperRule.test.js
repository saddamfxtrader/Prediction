// The four weeks on paper (research/paper): the rule and its count, on small made-up lists. No market data, no request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sides, moved, bets, won, money, verdict, MS } from '../research/paper/rule.mjs';

const DAY = 864e5, T0 = Date.UTC(2026, 0, 1);
/** Bets on the rule's side from a string: W won, L lost, = no move, | a new start. */
const listOf = (s, side = 1) => {
  const out = [];
  let first = true;
  for (const x of s) {
    if (x === '|') { first = true; continue; }
    const move = x === '=' ? 0 : x === 'W' ? side : -side;
    out.push({ T: T0 + out.length * MS.M5, side, first, move, late: move });
    first = false;
  }
  return out;
};
/** Candles that go up and down by turns of `turn` candles, with a small wave on them. */
const market = (n, ms, turn = 150) => {
  const out = [];
  let c = 60_000;
  for (let i = 0; i < n; i++) {
    const o = c;
    c = o + (Math.floor(i / turn) % 2 ? -1 : 1) * 40 + 60 * Math.sin(i * 1.7);
    out.push({ t: T0 + i * ms, o, h: Math.max(o, c) + 15, l: Math.min(o, c) - 15, c, v: 1, n: 1, bv: 0.5 });
  }
  return out;
};
const group = (list, k, ms) => Array.from({ length: Math.floor(list.length / k) }, (_, i) => {
  const g = list.slice(i * k, (i + 1) * k);
  return { t: T0 + i * ms, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g.at(-1).c, v: k, n: k, bv: k / 2 };
});

test('the stake is 1, after a loss 2, after that one 1 again, and a new start begins at 1', () => {
  assert.deepEqual(money(listOf('W'), 1, 'move'), { cash: 1, staked: 1, worstDay: 0, row: 0 });
  assert.equal(money(listOf('LW'), 1, 'move').cash, 1); // −1 +2
  assert.equal(money(listOf('LL'), 1, 'move').cash, -3);
  assert.equal(money(listOf('LLL'), 1, 'move').cash, -4); // 1, 2, 1
  assert.equal(money(listOf('LLLL'), 1, 'move').staked, 6); // 1, 2, 1, 2
  assert.equal(money(listOf('L|L'), 1, 'move').cash, -2); // the second is a new start
  assert.equal(money(listOf('LLWLLL'), 1, 'move').row, 3);
});

test('the other side wins what the rule loses, for a rise and for a fall; a bet without a move counts for neither', () => {
  for (const side of [1, -1]) {
    const l = listOf('WWL=L|LW', side), a = won(l, 1, 'move'), b = won(l, -1, 'move');
    assert.deepEqual([a.n, a.won, b.n, b.won], [6, 3, 6, 3]);
  }
  assert.equal(money(listOf('L=W'), 1, 'move').cash, 1); // the stake of 2 waits over the candle without a move
});

test('the limits are wider when whole days go one way than when every day is mixed', () => {
  const days = (f) => Array.from({ length: 20 * 40 }, (_, i) => ({ T: T0 + Math.floor(i / 40) * DAY + (i % 40) * MS.M5, side: 1, move: f(i) ? 1 : -1 }));
  const mixed = won(days((i) => i % 2), 1, 'move'), lumps = won(days((i) => Math.floor(i / 40) % 2), 1, 'move');
  assert.equal(mixed.p, 0.5);
  assert.equal(lumps.p, 0.5);
  assert.ok(lumps.high - lumps.low > 5 * (mixed.high - mixed.low) + 0.1);
});

test('the verdict is the one written in the plan', () => {
  const v = (p, half) => ({ p, low: p - half, high: p + half });
  assert.deepEqual(verdict(v(0.46, 0.03), v(0.54, 0.03)), { rule: 'LOSES', other: 'WINS' });
  assert.deepEqual(verdict(v(0.48, 0.03), v(0.52, 0.03)), { rule: 'NOT CLEAR', other: 'NOT CLEAR' });
  assert.deepEqual(verdict(v(0.5, 0.03), v(0.5, 0.03)), { rule: 'NOT REPEATED', other: 'NOT REPEATED' });
});

test('a bet a minute late runs from the second minute to the first one of the next candle', () => {
  const m1 = new Map(Array.from({ length: 6 }, (_, i) => [T0 + i * MS.M1, { t: T0 + i * MS.M1, o: 100 + i, c: i === 5 ? 90 : 101 + i }]));
  assert.equal(moved(m1, T0), 1);
  assert.equal(moved(m1, T0, 1), -1);
  assert.equal(moved(m1, T0, 2), null); // a minute is missing
});

test('the rule never looks ahead: the sides up to a moment are the same without the candles after it', () => {
  const M5 = market(1800, MS.M5), M15 = group(M5, 3, MS.M15), all = sides(M5, M15);
  assert.ok(all.size > 200 && [1, -1].every((d) => [...all.values()].some((x) => x.side === d)));
  for (const n of [1650, 1701, 1799]) {
    const T = T0 + n * MS.M5, cut = sides(M5.slice(0, n), M15.filter((b) => b.t + MS.M15 <= T)); // what is finished at T
    assert.deepEqual([...cut], [...all].filter(([t]) => t <= T));
    assert.equal(cut.has(T), all.has(T)); // the bet on the candle that opens at T is already known
  }
});

test('every run of bets starts with a first one, stays on one side and has no hole', () => {
  const M5 = market(1800, MS.M5), M1 = M5.flatMap((b) => Array.from({ length: 5 }, (_, i) => ({ t: b.t + i * MS.M1, o: b.o + ((b.c - b.o) * i) / 5, c: b.o + ((b.c - b.o) * (i + 1)) / 5 })));
  const { bets: l, missing } = bets({ M1, M5, M15: group(M5, 3, MS.M15) }, { from: T0 + 1600 * MS.M5, to: T0 + 1790 * MS.M5 });
  assert.ok(l.length > 20);
  assert.equal(missing, 0);
  l.forEach((b, i) => {
    if (i && !b.first) assert.ok(b.T === l[i - 1].T + MS.M5 && b.side === l[i - 1].side);
    assert.equal(b.move, Math.sign(M5[(b.T - T0) / MS.M5].c - M5[(b.T - T0) / MS.M5].o));
  });
});
