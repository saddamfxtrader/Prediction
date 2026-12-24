import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCORE, SCORE_MS, SCORE_SLOTS, SCORE_STATES, SCORE_TFS, lifeOf, percents, scoreAt, scoreHistory, scoreStructure, sideAhead, sideTotal, strengthStep } from '../src/analyzers/structureScore.js';
import { atrSeries } from '../src/analyzers/range.js';
import { addFractalCandle, fractalStructure, structureOf } from '../src/analyzers/structure.js';

/*
 * The structure score (src/analyzers/structureScore.js): the worked example it was asked for, every number of its table against real
 * candles and written out here a second time by hand, the life of a break step by step, the events of a market, each for both sides, and
 * what must hold for any candles at all. The real candles: BTCUSDT, December (mockups/trendlines/data/candles.json).
 */

const REAL = (() => {
  const D = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
  return Object.fromEntries(SCORE_TFS.map((tf) => [tf, D[tf].map(([t, o, h, l, c, v, , bv]) => ({ t, o, h, l, c, v, bv }))]));
})();
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const allClose = (a, b, msg, e) => assert.ok(near(a, b, e), `${msg}: ${a} against ${b}`);
const each = (C, f) => Object.fromEntries(Object.entries(C).map(([tf, list]) => [tf, f(list, tf)]));
/** The newest `n` candles of every timeframe closed by asOf. */
const upTo = (C, asOf, n = Infinity) => each(C, (list, tf) => {
  let lo = 0, hi = list.length; const ms = SCORE_MS[tf];
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t + ms <= asOf) lo = m + 1; else hi = m; }
  return list.slice(Math.max(0, lo - n), lo);
});
/** Prices upside down (highs are lows), what was bought was sold. */
const flip = (C, at = 400_000) => each(C, (list) => list.map((b) => ({ t: b.t, o: +(at - b.o).toFixed(4), h: +(at - b.l).toFixed(4), l: +(at - b.h).toFixed(4), c: +(at - b.c).toFixed(4), v: b.v, bv: +(b.v - b.bv).toFixed(8) })));
/** A repeatable random number maker. */
function random(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
/** A made-up market of `minutes` minutes: every timeframe from the same steps. */
function madeUp(minutes, seed) {
  const r = random(seed), one = []; let p = 60_000, drift = 0;
  for (let i = 0; i < minutes; i++) {
    if (i % 240 === 0) drift = (r() - 0.5) * 6;
    const o = p; let h = p, l = p; for (let k = 0; k < 4; k++) { p = Math.max(1000, +(p + drift + (r() - 0.5) * 70).toFixed(2)); h = Math.max(h, p); l = Math.min(l, p); }
    const v = +(1 + 20 * r() * r()).toFixed(3); one.push({ t: Date.UTC(2026, 0, 5) + i * 60_000, o, h, l, c: p, v, bv: +(v * r()).toFixed(3) });
  }
  const group = (n) => Array.from({ length: Math.floor(one.length / n) }, (_, i) => { const g = one.slice(i * n, i * n + n); return { t: g[0].t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g.at(-1).c, v: g.reduce((a, b) => a + b.v, 0), bv: g.reduce((a, b) => a + b.bv, 0) }; });
  return { M1: one, M5: group(5), M15: group(15) };
}

const HIST = each(REAL, scoreHistory); // the whole of each, read once
const ATR = each(REAL, (list) => atrSeries(list)), INDEX = each(REAL, (list) => new Map(list.map((b, i) => [b.t, i])));
const FROM = REAL.M1[0].t + 5 * 86_400_000, TO = REAL.M1.at(-1).t; // where every timeframe has its 400 candles
const moments = (n, seed) => { const r = random(seed); return Array.from({ length: n }, () => FROM + Math.floor((r() * (TO - FROM)) / 60_000) * 60_000); };

/* ---------- the numbers ---------- */

test('one config: every number in one frozen object, nothing in it can be changed', () => {
  const walk = (o) => { assert.ok(Object.isFrozen(o)); for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v); };
  walk(SCORE); walk(SCORE_SLOTS); walk(SCORE_TFS);
  assert.throws(() => { SCORE.K = 1; }, TypeError);
  assert.deepEqual(SCORE_STATES, ['FRESH', 'ACCEPTED', 'RETEST_HELD', 'WEAKENING', 'LEVEL_LOST', 'RECLAIMED', 'FAILED', 'STRUCTURE_FAILURE']);
});

test('the twelve weights: longer swings weigh more, a BOS more than a CHoCH; M15 External is 100', () => {
  const W = Object.fromEntries(SCORE_SLOTS.map((s) => [s.id, [s.W, 0.6 * s.W].map((x) => +x.toFixed(1))]));
  assert.deepEqual(W, { 'M1-I': [12.6, 7.6], 'M1-E': [25.8, 15.5], 'M5-I': [28.2, 16.9], 'M5-E': [57.7, 34.6], 'M15-I': [48.8, 29.3], 'M15-E': [100, 60] });
  assert.equal(SCORE.rho.bos, 1); assert.equal(SCORE.rho.choch, 0.6);
  for (const { tf, scope, W: w } of SCORE_SLOTS) if (scope === 'E') assert.ok(w > SCORE_SLOTS.find((s) => s.tf === tf && s.scope === 'I').W, 'external over internal');
});

test('golden case: the worked example gives 126.47 against 71.64, 59.86 % (K 40), strength 71', () => {
  // the example's own numbers: whole weights, the transfer 0.4, a CHoCH's half-life × 0.75
  const D = (age, half) => 2 ** (-age / half), row = (id, slot, side, move, ...parts) => ({ id, slot, side, move, value: parts.reduce((a, b) => a * b, 1) });
  const items = [
    row('A', 'M15-E', 1, 1, 100, 1.2, 1.15, 1.1, D(10, 30)),
    row('B', 'M15-I', -1, 2, 49 * 0.6, 1, 1, 0.8, D(3, 9)),
    row('C', 'M5-E', -1, 3, 0.4, 58, 0.9, 1.05, D(4, 30)),
    row('D', 'M5-I', -1, 4, 28, 1.1, 1.15, 0.9, D(2, 12)),
    row('E', 'M1-E', -1, 4, 26 * 0.6, 1, 1, 0.85, D(12, 22.5)),
    row('F', 'M1-I', 1, 5, 13 * 0.6, 0.8, 1, 1.12, D(2, 9)),
  ];
  const two = (x) => +x.toFixed(2);
  assert.deepEqual(items.map((q) => two(q.value)), [120.48, 18.67, 19.99, 28.4, 9.16, 5.99]);
  const B = sideTotal(items, 1), R = sideTotal(items, -1), p = percents(B, R, 40);
  assert.deepEqual(items.map((q) => two(q.value * q.dedupe)), [120.48, 18.67, 19.99, 28.4, 4.58, 5.99], 'D and E are one move: the second half as much');
  assert.deepEqual([two(B), two(R), two(p.bull), p.bullPct, p.bearPct, Math.round(p.strength)], [126.47, 71.64, 59.86, 60, 40, 71]);
  // with the app's K (50) a little nearer the middle
  assert.deepEqual([two(percents(B, R).bull), percents(B, R).bullPct], [59.2, 59]);
});

test('totals: one move counts once and at most 1.5 times, a slot has its cap; what is taken is told', () => {
  const W = Object.fromEntries(SCORE_SLOTS.map((s) => [s.id, s.W])), q = (slot, move, value, side = 1) => ({ side, slot, move, value });
  for (const side of [1, -1]) {
    allClose(sideTotal([q('M15-E', 1, 80, side), q('M15-I', 1, 40, side), q('M5-I', 1, 20, side)], side), 80 + 20 + 5, 'half, then a quarter');
    allClose(sideTotal([q('M15-E', 1, 60, side), q('M15-I', 1, 60, side), q('M5-E', 1, 60, side), q('M5-I', 1, 40, side)], side), 90, 'a move at most 1.5 times its largest');
    allClose(sideTotal([1, 2, 3].map((m) => q('M15-E', m, 100, side)), side), 150, 'M15 E: 1.5 W');
    for (const { id, tf } of SCORE_SLOTS) allClose(sideTotal([1, 2, 3].map((m) => q(id, m, W[id], side)), side), (tf === 'M1' ? 1 : 1.5) * W[id], `${id}: its cap`);
    assert.equal(sideTotal([q('M15-E', 1, 80, -side)], side), 0, 'the other side\'s is not counted');
  }
  assert.equal(sideTotal([], 1), 0);
});

test('percents: 50 / 50 with nothing, whole numbers that make 100, both sides treated alike', () => {
  assert.deepEqual(percents(0, 0), { bull: 50, bullPct: 50, bearPct: 50, strength: 0 });
  const r = random(7);
  for (let i = 0; i < 5000; i++) {
    const a = r() * 300, b = r() * 300, x = percents(a, b), y = percents(b, a);
    assert.ok(Number.isInteger(x.bullPct) && x.bullPct + x.bearPct === 100);
    assert.deepEqual([x.bullPct, x.bearPct], [y.bearPct, y.bullPct]);
    assert.ok(Math.abs(x.bullPct - x.bull) <= 0.5 + 1e-9);
  }
  assert.deepEqual([null, NaN, 0, 55.99, 56, 64.99, 65, 100].map(strengthStep), [0, 0, 1, 1, 2, 2, 3, 3]);
});

/* ---------- the life of a break ---------- */

/** A break at level 0 with an ATR of 1, up (side 1) or down: its states after closes `ds` beyond the level (its way), one candle each: { c, o?, back? (how near its wick came) }. */
function life(ds, side, scope, first = 1) {
  const all = [{ c: first }, ...ds.map((d) => (typeof d === 'number' ? { c: d } : d))], X = { o: [], h: [], l: [], c: [] };
  for (const { c, o = c, back = Math.min(o, c) } of all) { const far = Math.max(o, c); X.o.push(side * o); X.c.push(side * c); X.h.push(side > 0 ? far : -back); X.l.push(side > 0 ? back : -far); }
  return lifeOf({ i: 0, side, L: 0, A: 1 }, X, scope, ds.length);
}
const SIDES = [1, -1];
/** The state after each candle. */
const states = (rows, n) => Array.from({ length: n + 1 }, (_, k) => rows.filter((r) => r.n <= k).at(-1).state);
const F = { I: 3, E: 4 };

test('life: two closes at least 0.15 ATR beyond the level accept a break; exactly 0.15 is enough, 0.1499 is not', () => {
  for (const s of SIDES) for (const scope of ['I', 'E']) {
    assert.deepEqual(states(life([1, 1.1], s, scope), 2), ['FRESH', 'FRESH', 'ACCEPTED']);
    assert.deepEqual(states(life([0.15, 0.15], s, scope), 2), ['FRESH', 'FRESH', 'ACCEPTED']);
    assert.deepEqual(states(life([0.1499, 0.1499], s, scope), 2), ['FRESH', 'WEAKENING', 'WEAKENING'], 'a possible false breakout');
    assert.deepEqual(states(life([0.1, 0.5, 0.5], s, scope), 3), ['FRESH', 'WEAKENING', 'FRESH', 'ACCEPTED'], 'it recovers');
  }
});

test('life: in the window (n ≤ F) a close 0.5 ATR back through the level fails it, exactly 0.5 too; one candle later the level is only lost', () => {
  for (const s of SIDES) for (const scope of ['I', 'E']) for (let n = 1; n <= F[scope] + 2; n++) {
    const before = Array(n - 1).fill(1), row = life([...before, -0.5], s, scope).at(-1), at = `${scope} n ${n}`;
    assert.equal(row.n, n, at);
    assert.equal(row.state, n <= F[scope] ? 'FAILED' : 'LEVEL_LOST', at);
    assert.equal(row.tau, n > F[scope] ? 0 : n <= 2 ? 0.4 : 0.3, `${at}: quick 40 %, slow 30 %`);
    assert.equal(states(life([...before, -0.4999], s, scope), n).at(-1), n <= F[scope] ? 'WEAKENING' : 'ACCEPTED', `${at}: a little less does not`);
  }
});

test('life: one strong candle against it fails the structure (50 %); not reaching so far it only weakens it', () => {
  for (const s of SIDES) for (const scope of ['I', 'E']) {
    const row = life([{ o: 0.6, c: -0.6 }], s, scope).at(-1);
    assert.deepEqual([row.state, row.tau], ['STRUCTURE_FAILURE', 0.5]);
    assert.deepEqual([life([{ o: 0.3, c: -0.6 }], s, scope).at(-1).state], ['FAILED'], 'a body of 0.9 ATR is not strong');
    assert.deepEqual([life([{ o: 0.6, c: -0.6, back: -1.8 }], s, scope).at(-1).state], ['FAILED'], 'closed in the middle of its range');
    for (const [place, state] of [[0.29, 'STRUCTURE_FAILURE'], [0.31, 'FAILED']]) assert.equal(life([{ o: 0.6, c: -0.6, back: -0.6 - (1.2 * place) / (1 - place) }], s, scope).at(-1).state, state, `closed in the lowest 0.3 of its range: ${place}`);
    assert.equal(states(life([{ o: 2, c: 0.5 }], s, scope), 1).at(-1), 'WEAKENING', 'strong against it, still beyond the level');
  }
});

test('life: a retest that holds, only within its time; a level lost and accepted again', () => {
  for (const s of SIDES) for (const [scope, most] of [['I', 20], ['E', 40]]) {
    assert.equal(states(life([1, 1.2, { c: 0.5, back: 0.1 }, 0.9, 1.3], s, scope), 5).at(-1), 'RETEST_HELD');
    assert.equal(states(life([1, 1.2, { c: 0.5, back: 0.16 }, 0.9, 1.3], s, scope), 5).at(-1), 'ACCEPTED', 'its wick did not come back to the level');
    assert.equal(states(life([1, 1.2, { c: 0.5, back: 0.1 }, 0.9, 1.2], s, scope), 5).at(-1), 'ACCEPTED', 'not beyond the best close');
    const late = (n) => [1, 1.2, { c: 0.5, back: 0.1 }, ...Array(n - 4).fill(0.9), 1.3];
    assert.equal(life(late(most), s, scope).at(-1).state, 'RETEST_HELD', `at candle ${most}`);
    assert.equal(life(late(most + 1), s, scope).at(-1).state, 'ACCEPTED', `at candle ${most + 1} no more`);
    assert.deepEqual(states(life([1, 1, 1, 1, 1, -0.6, 0.2, 0.2], s, scope), 8).slice(5), ['ACCEPTED', 'LEVEL_LOST', 'LEVEL_LOST', 'ACCEPTED']);
  }
});

test('life: a failed break is reclaimed by a close 0.1 ATR beyond the level within 12 candles, once; failing again is for good', () => {
  for (const s of SIDES) for (const scope of ['I', 'E']) {
    const wait = (n, d) => [-0.6, ...Array(n - 1).fill(-0.6), d];
    assert.equal(life(wait(12, 0.1), s, scope).at(-1).state, 'RECLAIMED', 'the twelfth');
    assert.equal(life(wait(13, 0.1), s, scope).at(-1).state, 'FAILED', 'the thirteenth is too late');
    assert.equal(life(wait(1, 0.0999), s, scope).at(-1).state, 'FAILED', 'not far enough');
    assert.deepEqual(states(life([-0.6, 0.2, -0.6, 0.5, 0.5], s, scope), 5), ['FRESH', 'FAILED', 'RECLAIMED', 'FAILED', 'FAILED', 'FAILED']);
  }
});

test('life: every state has its number, a break without an ATR stays fresh', () => {
  assert.deepEqual({ ...SCORE.life.M }, { FRESH: 1, ACCEPTED: 1.15, RETEST_HELD: 1.25, WEAKENING: 0.6, LEVEL_LOST: 0.8, RECLAIMED: 0.8, FAILED: 0, STRUCTURE_FAILURE: 0 });
  for (const A of [0, NaN]) assert.deepEqual(lifeOf({ i: 0, side: 1, L: 0, A }, { o: [0, 0], h: [0, 0], l: [0, 0], c: [0, -9] }, 'I', 1).map((r) => r.state), ['FRESH']);
});

/* ---------- the events ---------- */

const T0 = Date.UTC(2026, 0, 5), QUIET = 420;
/** `n` candles of nothing: no swing in them (equal highs, equal lows). */
const quiet = (tf, n, end) => Array.from({ length: n }, (_, i) => ({ t: end - (n - i) * SCORE_MS[tf], o: 100, h: 100.5, l: 99.5, c: 100, v: 10, bv: 5 }));
/**
 * A market where only M15 moves: quiet, then through the turning points (4 candles a leg), then the closes `tail` (a number, or { c, h, l });
 * side −1: the same upside down. → its score after the last candle, the ledger's rows of M15 I and a little help to read them.
 */
function scene(points, tail = [], side = 1) {
  const at = 200, list = [], closes = []; let p = 100;
  for (const x of points) { for (let k = 1; k <= 4; k++) closes.push({ c: p + ((x - p) * k) / 4 }); p = x; }
  closes.push(...tail.map((x) => (typeof x === 'number' ? { c: x } : x)));
  const end = T0 + (QUIET + closes.length) * SCORE_MS.M15; let o = 100;
  for (const { c, h = Math.max(o, c) + 0.2, l = Math.min(o, c) - 0.2 } of closes) { list.push({ o, h, l, c, v: 10, bv: 5 }); o = c; }
  let C = { M1: quiet('M1', QUIET, end), M5: quiet('M5', QUIET, end), M15: [...quiet('M15', QUIET, T0 + QUIET * SCORE_MS.M15), ...list.map((b, i) => ({ t: T0 + (QUIET + i) * SCORE_MS.M15, ...b }))] };
  if (side < 0) C = flip(C, at);
  const s = scoreStructure({ candles: C, asOf: end }); assert.equal(s.status, 'ok');
  const rows = s.ledger.filter((q) => q.slot === 'M15-I').sort((a, b) => a.t - b.t || (a.type === 'Transfer') - (b.type === 'Transfer'));
  return { s, C, rows, own: side > 0 ? s.bull : 100 - s.bull, breaks: rows.filter((q) => q.type !== 'Transfer'), moved: rows.filter((q) => q.type === 'Transfer') };
}
const UP = [103, 101, 105, 103, 107]; // a first break, then a BOS
const WI = SCORE_SLOTS.find((s) => s.id === 'M15-I').W;
const both = (f) => { for (const side of SIDES) f(side, (points, tail) => scene(points, tail, side)); };

test('event: a BOS counts whole for its side, the very first break half; nothing for the other side', () => both((side, make) => {
  const { breaks: [a, b], own, moved } = make(UP);
  assert.deepEqual([a.side, a.type, b.side, b.type], [side, 'BOS', side, 'BOS']);
  allClose(a.base, 0.5 * WI, 'first'); assert.ok(a.reasons.includes('#13'));
  allClose(b.base, WI, 'BOS'); assert.ok(!b.reasons.includes('#13'));
  assert.ok(own > 55); assert.equal(moved.length, 0);
}));

test('event: a CHoCH counts 0.6 and halves the other side\'s breaks; a BOS after it makes it 0.85 and leaves the old side a fifth', () => both((side, make) => {
  const one = make([...UP, 105, 101.8]).breaks, c = one.at(-1);
  assert.deepEqual([c.side, c.type], [-side, 'CHoCH']); allClose(c.base, 0.6 * WI, 'CHoCH'); assert.ok(c.reasons.includes('#40'));
  for (const q of one.slice(0, -1)) assert.equal(q.u, 0.5);
  const two = make([...UP, 105, 101.8, 103.4, 100]).breaks, [c2, b] = two.slice(-2);
  assert.deepEqual([c2.type, b.type, b.side], ['CHoCH', 'BOS', -side]); allClose(c2.base, 0.85 * WI, 'confirmed'); assert.ok(c2.reasons.includes('#4'));
  allClose(b.base, WI, 'the BOS itself');
  for (const q of two.slice(0, -2)) assert.equal(q.u, 0.2);
}));

test('event: a CHoCH confirmed late (over 10 candles) counts 0.75', () => both((side, make) => {
  const { breaks } = make([...UP, 105, 101.8, 103.4, 102.4, 103.2, 100]), c = breaks.find((q) => q.type === 'CHoCH');
  assert.equal(breaks.at(-1).type, 'BOS'); allClose(c.base, 0.75 * WI, 'late'); assert.ok(c.reasons.includes('#38'));
}));

test('event: BOS in a row add 4, 6, 6 and 3 percent, from the sixth nothing', () => both((side, make) => {
  const points = []; for (let k = 0, p = 103; k < 8; k++, p += 2) points.push(p, p - 2); points.push(119);
  const tags = make(points).breaks.map((q) => q.reasons.filter((x) => x === '#34' || x === '#36').join());
  assert.deepEqual(tags, ['', '#34', '#34', '#34', '#36', '', '', '']);
  assert.deepEqual([...SCORE.c.chain], [0, 0, 0.04, 0.06, 0.06, 0.03]);
}));

/** The last break of UP: its candle is the one that closed at 106 (level 105.2); the closes after it. */
const AFTER = (tail) => [[103, 101, 105, 103], [104, 105, 106, ...tail]];

test('event: a possible false breakout keeps 0.6, the other side gets nothing; a failed BOS 0 and 40 % (quick) of its weight to the other side', () => both((side, make) => {
  const weak = make(...AFTER([105.3])), w = weak.breaks.at(-1);
  assert.deepEqual([w.state, w.m, weak.moved.length], ['WEAKENING', 0.6, 0]);
  const gone = make(...AFTER([105.3, 104.4])), g = gone.breaks.at(-1), [t] = gone.moved;
  assert.deepEqual([g.state, g.m, g.final], ['FAILED', 0, 0]);
  assert.deepEqual([t.side, t.m, t.reasons], [-side, 0.4, ['#27', '#29']]);
  allClose(t.value, 0.4 * g.base * g.q * g.c * g.n, 'the weight it had');
  assert.ok(gone.own < weak.own && weak.own < make(...AFTER([106.2])).own);
}));

test('event: one strong candle against it is a structure failure: half its weight goes over', () => both((side, make) => {
  const { breaks, moved: [t] } = make(...AFTER([103.6])), g = breaks.at(-1);
  assert.deepEqual([g.state, g.final, t.side, t.m, t.reasons[0]], ['STRUCTURE_FAILURE', 0, -side, 0.5, '#30']);
}));

test('event: a failed CHoCH gives the old trend its breaks back at 0.9 and a part of its own weight', () => both((side, make) => {
  const points = [...UP, 105], turn = make(points, [104, 103, 102.4]), failed = make(points, [104, 103, 102.4, 103, 103.8]);
  const c = turn.breaks.at(-1), g = failed.breaks.at(-1), [t] = failed.moved;
  assert.deepEqual([c.type, c.side, g.state, g.final], ['CHoCH', -side, 'FAILED', 0]);
  assert.deepEqual([t.side, t.m, t.reasons], [side, 0.4, ['#28', '#29']]);
  for (const q of turn.breaks.slice(0, -1)) assert.equal(q.u, 0.5);
  for (const q of failed.breaks.slice(0, -1)) assert.equal(q.u, 0.9);
  assert.ok(failed.own > turn.own);
}));

test('event: a wick beyond a swing that closes back is no break: nothing in the ledger, either side', () => both((side, make) => {
  const a = make([103, 101, 105, 103], [104, 105]), b = make([103, 101, 105, 103], [104, { c: 105, h: 106.5 }]);
  assert.equal(b.breaks.length, a.breaks.length); assert.equal(b.moved.length, 0);
  assert.deepEqual(make([103, 101, 105, 103], [104, 105.2]).breaks.length, a.breaks.length, 'a close exactly on the level is no break');
  assert.equal(make([103, 101, 105, 103], [104, 105.21]).breaks.length, a.breaks.length + 1);
}));

test('event: whipsaw: CHoCH after CHoCH makes everything count 0.85, 0.7, 0.55, both sides', () => both((side, make) => {
  const turns = [...UP, 105, 101.8, 103.4, 102, 104.4, 102.4, 101, 105, 103, 100]; const seen = new Set();
  for (let k = 7; k <= turns.length; k++) { const { rows } = make(turns.slice(0, k)); const ns = new Set(rows.map((q) => q.n)); assert.equal(ns.size, 1, 'one factor for the slot'); const [n] = ns; if (n < 1) assert.ok(rows.filter((q) => q.type !== 'Transfer').every((q) => q.reasons.includes('#3'))); seen.add(n); }
  assert.deepEqual([...seen].sort(), [0.55, 0.7, 0.85, 1]);
}));

test('event: the next CHoCH near: 10 % less within half an ATR of its swing, 5 % within one, else nothing', () => both((side, make) => {
  const got = new Set();
  for (const c of [112.6, 112.3, 112.1, 111.9, 111.7, 111.5, 111.35]) { // the swing that would turn it: 111.3 (the low of 111.5)
    const { C, breaks } = make([103, 101, 105, 103, 109, 107.5, 114, 111.5, 113], [c]), q = breaks.at(-1), far = Math.abs(c - 111.3) / atrSeries(C.M15).at(-1);
    const less = far < 0.5 ? -0.1 : far < 1 ? -0.05 : null; got.add(less);
    assert.equal(q.reasons.includes('#2'), less !== null, `${c}: ${far}`);
    if (less) assert.ok(contexts(q.reasons, 'I', { '#2': [less] }).some((x) => near(x, q.c)), `${c}: ${q.c}, ${q.reasons.join()}`);
  }
  assert.equal(got.size, 3);
}));

test('event: a break fades: half in 12 candles; the newest one never under 0.35 while it stands', () => both((side, make) => {
  const hold = (n) => make(UP, Array(n).fill(107)).breaks.at(-1);
  const a = hold(0), b = hold(12); allClose(b.d / a.d, 0.5, 'half');
  assert.equal(hold(60).d, 0.35);
}));

/* ---------- every number, on real candles, written out a second time ---------- */

const HALF = { I: 12, E: 30 }, MOVES = { '#8': [0.05], '#9': [0.025], '#10': [0.025], '#6': [0.025] };
/** What a tag adds to C: [group, the numbers it can be]. */
function partOf(tag, scope) {
  const sign = tag.endsWith('−') ? -1 : 1, bare = tag.replace(/[+−]$/, '');
  if (bare in MOVES) return [bare === '#6' ? 'trend' : 'swing', MOVES[bare].map((x) => sign * x)];
  return { '#11': ['trend', [-0.05]], '#12+': ['trend', [0.02]], '#12−': ['trend', [-0.04]], '#34': ['trend', [0.04, 0.06]], '#36': ['trend', [0.03]],
    '#41+': ['pull', [0.05]], '#41−': ['pull', [-0.05, -0.12]], '#2': ['pull', [-0.1, -0.05]], '#43+': ['pull', [0.04]], '#43−': ['pull', [-0.08]], '#44': ['pull', [-0.05]], '#45': ['pull', [0.05]],
    '#46': ['scope', [0.05]], '#47': ['scope', [-0.1]], '#48': ['scope', [0.06]], '#49': ['scope', [scope === 'I' ? -0.025 : -0.05]], '#50+': ['scope', [0.02]], '#50−': ['scope', [-0.03]] }[tag] ?? null;
}
const LIMIT = { swing: [-0.075, 0.075], trend: [-0.075, 0.1], pull: [-0.15, 0.1], scope: [-0.1, 0.1] };
/** Every C the tags can make. */
function contexts(reasons, scope, known = {}) {
  let sums = [{ swing: 0, trend: 0, pull: 0, scope: 0 }];
  for (const tag of reasons) { const p = partOf(tag, scope); if (p) sums = sums.flatMap((s) => (known[tag] ?? p[1]).map((x) => ({ ...s, [p[0]]: s[p[0]] + x }))); }
  return sums.map((s) => Math.min(1.4, Math.max(0.6, 1 + Object.entries(LIMIT).reduce((a, [k, [lo, hi]]) => a + Math.min(hi, Math.max(lo, s[k])), 0))));
}
/** Q again from the candle of the break. */
function qualityAgain(q, tf) {
  const list = REAL[tf], i = INDEX[tf].get(q.t), b = list[i], A = ATR[tf][i - 1], body = Math.abs(b.c - b.o) / A, has = (x) => q.reasons.includes(x);
  const place = b.h > b.l ? (q.side > 0 ? b.c - b.l : b.h - b.c) / (b.h - b.l) : 0.5;
  const extra = (has('#15') ? -0.1 : 0) + (has('#19') ? 0.05 : 0) + (has('#20') ? 0.1 : 0) + (has('#21+') ? 0.1 : 0) + (has('#21−') ? -0.1 : 0);
  const x = Math.min(1.5, Math.max(0.5, 0.5 + 0.35 * Math.min(body / 2.6, 1) + 0.35 * Math.min(Math.abs(b.c - q.level) / A / 1.95, 1) + 0.3 * place + extra));
  assert.equal(has('#59'), body > 3, 'a candle over 3 ATR');
  return has('#59') ? Math.min(1, x) : x;
}

/**
 * When each number applies, worked out a second time from the app's structure and the candles, the plain way (every maximum looked for again):
 * a slot's breaks with their swing, the move that made them, their place in a row of BOS, the standing swings and the fractals.
 */
function plain(tf, scope) {
  const list = REAL[tf], k = scope === 'I' ? 2 : 10, st = fractalStructure([]), out = { breaks: [], high: [], low: [], trend: [], tops: [], bottoms: [] };
  list.forEach((b, i) => {
    addFractalCandle(st, b, k); const j = i - k, around = j >= k ? list.slice(j - k, j + k + 1) : [];
    if (around.length && around.every((x, n) => (n < k ? x.h < list[j].h : x.h <= list[j].h))) out.tops.push({ p: list[j].h, at: i });
    if (around.length && around.every((x, n) => (n < k ? x.l > list[j].l : x.l >= list[j].l))) out.bottoms.push({ p: list[j].l, at: i });
    const type = st.bosT === b.t ? 'BOS' : st.chochT === b.t ? 'CHoCH' : null, before = out.breaks.at(-1);
    if (type) {
      const swing = type === 'BOS' ? st.bosBreak : st.chochBreak, side = st.trend, from = INDEX[tf].get(swing.from), leg = list.slice(from, i + 1).map((x) => (side > 0 ? x.l : x.h)), ext = side > 0 ? Math.min(...leg) : Math.max(...leg);
      out.breaks.push({ i, t: b.t, side, type, L: swing.price, from, ext, extAt: from + leg.indexOf(ext), n: out.breaks.length, chain: type === 'CHoCH' ? 0 : before?.side === side ? before.chain + 1 : 1, run: type === 'BOS' ? 0 : (before?.run ?? 0) + 1 });
    }
    out.high.push(st.high && !st.high.broken ? st.high.price : NaN); out.low.push(st.low && !st.low.broken ? st.low.price : NaN); out.trend.push(st.trend);
  });
  // the first close beyond each of them
  for (const [all, s] of [[out.tops, 1], [out.bottoms, -1]]) for (const f of all) { f.gone = f.at; while (f.gone < list.length && s * (list[f.gone].c - f.p) <= 0) f.gone++; }
  return out;
}
const PLAIN = {}; const plainOf = (tf, scope) => (PLAIN[`${tf}-${scope}`] ??= plain(tf, scope));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
/** Every tag a row must have at the candle `now` of its timeframe; standing: the slot's and the other scope's newest break not failed (undefined: not in the ledger). */
function tagsAgain(q, tf, scope, now, standing) {
  const list = REAL[tf], P = plainOf(tf, scope), O = plainOf(tf, scope === 'I' ? 'E' : 'I'), at = P.breaks.findIndex((x) => x.t === q.t), e = P.breaks[at], { i, side: s, L } = e, prev = P.breaks[at - 1], next = P.breaks[at + 1], tags = new Set();
  const b = list[i], A = ATR[tf][i - 1], body = (x) => Math.abs(x.c - x.o), by = (I, E) => (scope === 'I' ? I : E), when = (yes, tag) => { if (yes) tags.add(tag); }, far = (x) => (s > 0 ? x.h : x.l), most = (xs) => (s > 0 ? Math.max(...xs) : Math.min(...xs));
  // the candle of the break
  const slow = mean(list.slice(i - 5, i).map(body)) <= 0.25 * A; when(slow, '#15'); when(!slow && [1, 2, 3].every((d) => s * (list[i - d].c - list[i - d - 1].c) > 0), '#19');
  when((s > 0 ? P.tops : P.bottoms).filter((f) => f.gone === i).length >= 2, '#20');
  const times = b.v / mean(list.slice(i - 20, i).map((x) => x.v)), share = s > 0 ? b.bv / b.v : 1 - b.bv / b.v; when(times < 0.7 || share < 0.45, '#21−'); when(times >= 1.5 && share >= 0.55, '#21+');
  when(body(b) > 3 * A, '#59');
  // its swing
  if (e.type === 'CHoCH' && prev) tags.add(s * (b.c - prev.ext) > 0 ? '#8+' : '#8−');
  const power = Math.abs(e.ext - L) / A; when(power >= by(2, 5), '#9+'); when(power < by(1, 3), '#9−'); when(i - e.from >= by(15, 40), '#10+'); when(i - e.from < by(5, 15), '#10−');
  // the trend it broke in
  const [h1, h2] = P.tops.filter((f) => f.at <= i).slice(-2), [l1, l2] = P.bottoms.filter((f) => f.at <= i).slice(-2), up = h2.p > h1.p && l2.p > l1.p, down = h2.p < h1.p && l2.p < l1.p; if (up || down) tags.add(up === s > 0 ? '#6+' : '#6−');
  when(e.chain >= 2 && e.chain <= 4, '#34'); when(e.chain === 5, '#36');
  if (prev?.side === s) { const leg = Math.abs(most(list.slice(i, Math.min(now, next?.i ?? now) + 1).map(far)) - e.ext) / Math.abs(L - prev.ext); when(leg >= 1, '#12+'); when(leg < 0.6, '#12−'); }
  // confirmed or not
  const sure = e.type === 'CHoCH' && next?.type === 'BOS' && next.side === s && next.i <= now; if (e.type === 'CHoCH') tags.add(!sure ? '#40' : next.i - i <= by(10, 30) ? '#4' : '#38');
  // the pullback of the trend's last standing break
  const newest = P.breaks.filter((x) => x.i <= now).at(-1);
  if (standing.own === q.t && P.trend[now] === s) {
    const since = (s > 0 ? P.tops : P.bottoms).filter((f) => f.at > newest.i && f.at <= now).slice(-2); when(since.length === 2 && s * (since[1].p - since[0].p) < 0, '#11');
    const after = list.slice(i, now + 1).map(far), top = most(after), topAt = i + after.lastIndexOf(top), c = list[now].c, deep = Math.max(0, (s * (top - c)) / Math.abs(top - e.ext)), other = s > 0 ? P.low[now] : P.high[now], near10 = Math.abs(c - other) / ATR[tf][now];
    const part = deep <= 0.382 ? 0.05 : deep <= 0.618 ? 0 : deep <= 0.786 ? -0.05 : -0.12, flipped = near10 < 0.5 ? -0.1 : near10 < 1 ? -0.05 : 9; if (flipped < part) tags.add('#2'); else if (part) tags.add(part > 0 ? '#41+' : '#41−');
    const bars = now - topAt; if (bars >= 3) { const ratio = mean(list.slice(topAt + 1, now + 1).map(body)) / mean(list.slice(e.extAt, topAt + 1).map(body)); when(ratio <= 0.6, '#43+'); when(ratio >= 1, '#43−'); when(bars > 2 * Math.max(1, topAt - e.extAt), '#44'); }
    when(bars >= 2 && s * (c - e.ext) > 0 && [1, 2, 3].every((d) => s * (c - list[now - d].c) > 0), '#45');
  }
  // internal against external
  const against = standing.other === undefined ? null : O.breaks.find((x) => x.t === standing.other), mine = P.breaks.find((x) => x.t === standing.own);
  if (scope === 'I' && against) {
    const turning = P.trend[now] === s && mine?.side === s && mine.chain >= 2 && e.n > mine.n - mine.chain; tags.add(against.side === s ? (e.type === 'BOS' ? '#46' : '#48') : turning ? '#49' : '#47');
    const lo = O.low[i], hi = O.high[i]; if (hi > lo) { const way = s > 0 ? (b.c - lo) / (hi - lo) : (hi - b.c) / (hi - lo); when(way < 0.5, '#50+'); when(way > 0.85, '#50−'); }
  }
  if (scope === 'E' && against) when(standing.own === q.t && against.side === -s && against.chain >= 2 && O.trend[now] === -s, '#49');
  // whipsaw, or no BOS for long
  const bos = P.breaks.filter((x) => x.i <= now && x.type === 'BOS').at(-1); if (newest.run >= 2) tags.add('#3'); else when(now - bos.i > by(40, 160), '#58');
  return [...tags].sort();
}

test('when each number applies, on real candles: every row has exactly the tags worked out a second time from the candles, both sides', () => {
  let rows = 0;
  for (const asOf of moments(220, 17)) {
    const { ledger } = scoreAt(HIST, asOf, { detail: true }), stands = (slot) => ledger.filter((q) => q.slot === slot && q.type !== 'Transfer' && q.m > 0).sort((a, b) => b.t - a.t)[0]?.t;
    for (const q of ledger) {
      if (q.type === 'Transfer') continue;
      const [tf, scope] = q.slot.split('-'), now = INDEX[tf].get(Math.floor(asOf / SCORE_MS[tf]) * SCORE_MS[tf] - SCORE_MS[tf]), other = stands(`${tf}-${scope === 'I' ? 'E' : 'I'}`); if (other === undefined) continue;
      assert.deepEqual([...q.reasons].sort(), tagsAgain(q, tf, scope, now, { own: stands(q.slot), other }), `${q.id} at ${new Date(asOf).toISOString()}`); rows++;
    }
  }
  assert.ok(rows > 3000, `${rows}`);
});

test('every number of the table on real candles: each row of the ledger is exactly the product written here by hand, both sides', () => {
  const seen = { 1: new Set(), [-1]: new Set() }, factors = { m: new Set(), u: new Set(), n: new Set() }; let rows = 0;
  const M = { FRESH: 1, ACCEPTED: 1.15, RETEST_HELD: 1.25, WEAKENING: 0.6, LEVEL_LOST: 0.8, RECLAIMED: 0.8, FAILED: 0, STRUCTURE_FAILURE: 0 };
  for (const asOf of moments(1500, 11)) {
    const s = scoreAt(HIST, asOf, { detail: true }), again = s.ledger.map((q) => ({ side: q.side, slot: q.slot, move: Math.floor(q.t / 900_000), value: q.value }));
    allClose(sideTotal(again, 1), s.B, 'one move: a quarter hour'); allClose(sideTotal(again, -1), s.R, 'one move: a quarter hour');
    for (const q of s.ledger) {
      rows++; const [tf, scope] = q.slot.split('-'), has = (x) => q.reasons.includes(x), W = 100 * Math.sqrt((((scope === 'I' ? 5 : 21) * { M1: 1, M5: 5, M15: 15 }[tf])) / 315), id = `${q.id} at ${asOf}`;
      for (const t of q.reasons) seen[q.side].add(t);
      if (q.type === 'Transfer') {
        assert.ok(has('#29') && (q.state === 'STRUCTURE_FAILURE' ? q.m === 0.5 && has('#30') : (q.m === 0.4 || q.m === 0.3) && (has('#27') || has('#28'))), id);
        assert.equal(q.u, 1); factors.m.add(`τ${q.m}`);
      } else {
        const rho = has('#13') ? 0.5 : q.type === 'BOS' ? 1 : has('#4') ? 0.85 : has('#38') ? 0.75 : 0.6; assert.equal(has('#40'), rho === 0.6, id);
        allClose(q.base, W * rho, `${id} base`); allClose(q.q, qualityAgain(q, tf), `${id} Q`);
        assert.equal(q.m, M[q.state], id); assert.ok([1, 0.9, 0.5, 0.2].includes(q.u), id);
        assert.ok(contexts(q.reasons, scope).some((x) => near(x, q.c)), `${id} C ${q.c}: ${q.reasons.join()}`);
        const d = 2 ** (-q.age / (HALF[scope] * (rho === 0.6 ? 0.75 : 1))); if (q.d === 0.35) assert.ok(d < 0.35, id); else if (d < 2 ** -6 - 1e-9) assert.ok(q.d === 0 || (q.m === 0 && near(q.d, d)), `${id}: forgotten after six half-lives`); else allClose(q.d, d, `${id} D`);
        assert.equal(has('#3') || has('#58') || has('#60'), q.n < 1, id); if (has('#58')) assert.equal(q.n, 0.85); if (has('#3')) assert.ok([0.85, 0.7, 0.55].includes(q.n));
        factors.m.add(q.state); factors.u.add(q.u); factors.n.add(q.n);
      }
      const product = q.base * q.q * q.m * q.u * q.c * q.d * q.n; // nothing else: no bonus for timeframes that agree
      allClose(q.value, tf === 'M1' ? Math.min(W, product) : product, id, 1e-9);
    }
  }
  assert.ok(rows > 20_000, `${rows}`);
  const scored = ['#2', '#3', '#4', '#6+', '#6−', '#8+', '#8−', '#9+', '#9−', '#10+', '#10−', '#11', '#12+', '#12−', '#15', '#19', '#20', '#21+', '#21−', '#27', '#28', '#29', '#30', '#34', '#36', '#38', '#40', '#41+', '#41−', '#43+', '#43−', '#44', '#45', '#46', '#47', '#48', '#49', '#50+', '#50−', '#58', '#59'];
  for (const side of SIDES) assert.deepEqual(scored.filter((t) => !seen[side].has(t)), [], `every number seen on side ${side}`);
  assert.deepEqual(SCORE_STATES.filter((s) => !factors.m.has(s)), []); for (const t of ['τ0.5', 'τ0.4', 'τ0.3']) assert.ok(factors.m.has(t));
  assert.deepEqual([...factors.u].sort(), [0.2, 0.5, 0.9, 1]); assert.deepEqual([...factors.n].sort(), [0.55, 0.7, 0.85, 1]);
});

test('its breaks are the app\'s own: the newest one of every slot is what the E / I cards say, at every moment', () => {
  for (const asOf of moments(60, 5)) {
    const cut = upTo(REAL, asOf, 999), { ledger } = scoreStructure({ candles: cut, asOf });
    for (const tf of SCORE_TFS) {
      const app = structureOf(cut[tf], SCORE_MS[tf]);
      for (const [scope, key] of [['I', 'internal'], ['E', 'external']]) {
        const own = app[key], bos = own.bosT > (own.chochT ?? -1), { side, type, t, level } = ledger.filter((q) => q.slot === `${tf}-${scope}` && q.type !== 'Transfer').sort((a, b) => b.t - a.t)[0];
        assert.deepEqual([side, type, t, level], bos ? [own.bos, 'BOS', own.bosT, own.bosBreak.price] : [own.choch, 'CHoCH', own.chochT, own.chochBreak.price], `${tf} ${scope} at ${asOf}`);
      }
    }
  }
});

/* ---------- what holds for any candles ---------- */

const MADE = [1, 2, 3].map((seed) => madeUp(9600, seed));
/** Pieces to try a rule on: real moments with their 999 newest candles, and made-up markets. */
const pieces = (n, seed) => [...moments(n, seed).map((asOf) => ({ C: upTo(REAL, asOf, 999), asOf })), ...MADE.map((C, k) => { const asOf = C.M1[8000 + 311 * k].t; return { C: upTo(C, asOf), asOf }; })];

test('upside down: Bullish and Bearish change places exactly', () => {
  for (const { C, asOf } of pieces(40, 21)) {
    const a = scoreStructure({ candles: C, asOf }), b = scoreStructure({ candles: flip(C), asOf });
    assert.equal(a.status, 'ok'); allClose(a.bull, 100 - b.bull, `at ${asOf}`, 1e-6); allClose(a.B, b.R, 'B and R', 1e-6);
    assert.deepEqual([a.bullPct, a.bearPct], [b.bearPct, b.bullPct]);
  }
});

test('no look-ahead: what is known at a time is the same with and without everything that came after', () => {
  for (const asOf of moments(80, 31)) { // the same first candle, up to asOf and up to 400 candles more
    const cut = upTo(REAL, asOf, 999), more = each(cut, (list, tf) => REAL[tf].slice(INDEX[tf].get(list[0].t), INDEX[tf].get(list.at(-1).t) + 401)), a = scoreStructure({ candles: more, asOf }), b = scoreStructure({ candles: cut, asOf });
    allClose(a.bull, b.bull, `at ${asOf}`); assert.deepEqual(a.ledger.map((q) => [q.id, q.state, q.reasons.join()]), b.ledger.map((q) => [q.id, q.state, q.reasons.join()]));
  }
  // a candle still running is never read: neither its close nor its volume
  const asOf = REAL.M15[2000].t, cut = upTo(REAL, asOf), run = each(cut, (list, tf) => [...list, { t: asOf, o: 1, h: 900_000, l: 1, c: 900_000, v: 1e9, bv: 1e9 }]);
  assert.equal(scoreStructure({ candles: run, asOf: asOf + 59_000 }).bull, scoreStructure({ candles: cut, asOf: asOf + 59_000 }).bull);
});

test('a reload gives the same: the same candles, the same numbers; the candles are not touched', () => {
  const asOf = REAL.M1[20_000].t, C = upTo(REAL, asOf, 999), was = JSON.stringify(C);
  assert.deepEqual(scoreStructure({ candles: C, asOf }), scoreStructure({ candles: JSON.parse(was), asOf }));
  assert.equal(JSON.stringify(C), was);
});

test('every price ten times as high: the same percent', () => {
  for (const { C, asOf } of pieces(15, 41)) {
    const ten = each(C, (list) => list.map((b) => ({ ...b, o: b.o * 10, h: b.h * 10, l: b.l * 10, c: b.c * 10 })));
    allClose(scoreStructure({ candles: C, asOf }).bull, scoreStructure({ candles: ten, asOf }).bull, `at ${asOf}`, 1e-6);
  }
});

test('400 candles are enough: at most 2 points from what the whole history gives', () => {
  for (const asOf of moments(80, 51)) {
    const a = scoreStructure({ candles: upTo(REAL, asOf, 400), asOf }), b = scoreAt(HIST, asOf);
    assert.equal(a.status, 'ok'); assert.ok(Math.abs(a.bull - b.bull) <= 2, `at ${asOf}: ${a.bull} against ${b.bull}`);
  }
});

test('one more bullish item never lowers the bullish side', () => {
  const r = random(61), some = () => { const s = SCORE_SLOTS[Math.floor(r() * 6)]; return { side: 1, slot: s.id, move: Math.floor(r() * 4), value: s.W * r() * 1.6 }; };
  for (let k = 0; k < 20_000; k++) { const list = Array.from({ length: Math.floor(r() * 14) }, some), a = sideTotal(list, 1), b = sideTotal([...list, some()], 1); assert.ok(b >= a - 1e-9, `${a} → ${b}`); }
});

test('bounds and the sum: inside what the caps allow, never NaN; the ledger and the adjustments make both sides exactly', () => {
  const most = SCORE_SLOTS.reduce((a, s) => a + s.W * (s.tf === 'M1' ? 1 : 1.5), 0), top = (100 * (most + 50)) / (most + 100); let capped = 0;
  for (const asOf of moments(1500, 71)) {
    const s = scoreAt(HIST, asOf, { detail: true });
    assert.ok(s.bull <= top && s.bull >= 100 - top && s.strength >= 0 && s.strength < 100 && s.bullPct + s.bearPct === 100);
    for (const [side, total] of [[1, s.B], [-1, s.R]]) allClose([...s.ledger.map((q) => [q.side, q.final]), ...s.adjustments.map((q) => [q.side, q.value])].reduce((a, [w, x]) => a + (w === side ? x : 0), 0), total, `side ${side} at ${asOf}`, 1e-7);
    for (const a of s.adjustments) { assert.equal(a.kind, 'cap'); assert.ok(a.value < 0); capped++; }
  }
  assert.ok(capped > 0, 'a cap was met');
});

test('bad candles: gaps, missing or wrong ones, no volume, no range, out of order: never NaN', () => {
  const r = random(81);
  for (const { C, asOf } of pieces(25, 81)) {
    const dirty = each(C, (list) => { const l = list.slice(); for (let z = 0; z < 8; z++) { const i = l.length - 2 - Math.floor(r() * 150), b = l[i] ?? {}; [() => l.splice(i, 1), () => { l[i] = { ...b, c: NaN }; }, () => { l[i] = { ...b, v: 0, bv: 0 }; }, () => { l[i] = { ...b, o: b.c, h: b.c, l: b.c }; }, () => { [l[i], l[i + 1]] = [l[i + 1], l[i]]; }, () => { l[i] = null; }, () => { l[i] = { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c }; }, () => { l[i] = { ...b, h: b.l, l: b.h }; }][z](); } return l; });
    const s = scoreStructure({ candles: dirty, asOf }); assert.equal(s.status, 'ok');
    assert.ok([s.bull, s.B, s.R, s.strength].every(Number.isFinite)); for (const q of s.ledger) assert.ok([q.base, q.q, q.m, q.u, q.c, q.d, q.n, q.value, q.dedupe, q.final].every(Number.isFinite), JSON.stringify(q));
  }
  // a market that does not move at all: nothing known either way, so 50 / 50 with no evidence
  const end = T0 + 9_000_000_000, still = scoreStructure({ candles: each({ M1: 0, M5: 0, M15: 0 }, (_, tf) => quiet(tf, 450, end).map((b) => ({ ...b, h: 100, l: 100, v: 0, bv: 0 }))), asOf: end });
  assert.deepEqual([still.status, still.bullPct, still.strength, still.ledger], ['ok', 50, 0, []]);
});

test('not enough or old candles: no percent at all, never a made-up 50 / 50', () => {
  const asOf = REAL.M15[2500].t, C = upTo(REAL, asOf, 999), of = (x, t = asOf) => { const s = scoreStructure({ candles: x, asOf: t }); if (s.status !== 'ok') assert.deepEqual([s.bullPct, s.bearPct, s.strength, s.ledger], [null, null, null, []]); return s.status; };
  assert.equal(of(C), 'ok');
  assert.equal(of({ ...C, M1: [] }), 'ok', 'without M1 86 % of the weight is there');
  assert.equal(of({ ...C, M5: [] }), 'insufficient'); assert.equal(of({ ...C, M15: null }), 'insufficient');
  for (const x of [{}, null, undefined, { M1: 'x', M5: 5, M15: {} }]) assert.equal(of(x), 'insufficient');
  assert.equal(of({ ...C, M15: C.M15.slice(-399) }), 'insufficient'); assert.equal(of({ ...C, M15: C.M15.slice(-400) }), 'ok');
  // M15 two candles behind still counts (half: #60), three do not
  const behind = (n) => ({ ...C, M15: C.M15.slice(0, C.M15.length - n) }), late = asOf + 60_000;
  const two = scoreStructure({ candles: behind(2), asOf: late }); assert.equal(two.status, 'ok');
  for (const q of two.ledger.filter((x) => x.slot.startsWith('M15') && x.type !== 'Transfer')) assert.deepEqual([q.n, q.reasons.includes('#60')], [0.5, true]);
  assert.equal(of(behind(3), late), 'stale'); assert.equal(of(C, asOf + 86_400_000), 'stale');
  // a candle that closed this very minute is not late yet
  assert.ok(scoreStructure({ candles: behind(1), asOf }).ledger.every((q) => !q.reasons.includes('#60')));
});

test('the side ahead: lit from 55 % until under 52 %, read again from the last 60 closes alone', () => {
  const N = 7000, from = FROM + 2 * 86_400_000, bull = Array.from({ length: N }, (_, i) => scoreAt(HIST, from + i * 60_000).bull);
  const lit = (i, back) => { let side = 0; for (let k = i - back + 1; k <= i; k++) { const own = side > 0 ? bull[k] : 100 - bull[k]; if (side && own < 52) side = 0; if (!side) side = bull[k] >= 55 ? 1 : bull[k] <= 45 ? -1 : 0; } return side; };
  const all = Array.from({ length: N - 100 }, (_, i) => i + 100), kept = all.filter((i) => lit(i, 60) && Math.abs(bull[i] - 50) < 5), some = all.filter((i) => i % 53 === 0);
  assert.ok(kept.length > 50, `${kept.length}`); assert.equal(SCORE.lit.back, 60);
  for (const i of [...kept.filter((_, k) => k % 9 === 0).slice(0, 60), ...some]) assert.equal(sideAhead(HIST, from + i * 60_000), lit(i, 60), `${new Date(from + i * 60_000).toISOString()} ${bull[i]}`);
  for (const asOf of moments(12, 91)) assert.equal(sideAhead(each(upTo(REAL, asOf, 999), scoreHistory), asOf), sideAhead(HIST, asOf), 'the same after a reload');
  assert.equal(sideAhead({}, FROM), 0);
});

test('boundaries: no clock, no request, no random number, nothing kept; only the swings and the ATR of the other engines are read', () => {
  const src = readFileSync(new URL('../src/analyzers/structureScore.js', import.meta.url), 'utf8'), code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const bad of ['Date', 'fetch', 'Math.random', 'WebSocket', 'localStorage', 'document', 'window.', 'globalThis', 'setTimeout', 'performance']) assert.ok(!code.includes(bad), bad);
  assert.deepEqual([...code.matchAll(/^import .* from '(.*)';/gm)].map((m) => m[1]), ['./structure.js', './range.js']);
  assert.ok(!/^let /m.test(code), 'no module state');
});
