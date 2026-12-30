import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trendHistory, trendAhead, TREND_DEPTHS, TREND_LENGTH, TREND_NOISE, TREND_WARM, TREND_USUAL, TREND_ATR } from '../src/analyzers/trend.js';
import { nextState, strengthOf, atRisk, amberOf, RISK, RISK_BACK, TREND_RULES, TREND_PHASES } from '../src/analyzers/trendLife.js';
import { trendWord, trendBias, trendOutput } from '../src/analyzers/trendBias.js';
import { percent } from '../src/analyzers/trendSure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { fractalStructure, INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { TrendFeed } from '../src/data/trendFeed.js';
import { drawPip, pipLayout, trendOf, chartOf, smcOf, TREND_H, TREND_COLORS, SMC_H } from '../src/ui/pipDraw.js';
import { statesOf, reading, decide } from '../mockups/adx-v2/lib/moment.js';

/*
 * The trend engine (ADX v2): its numbers (src/analyzers/trend.js), the state of each depth (src/analyzers/trendLife.js), the word and
 * the answer (src/analyzers/trendBias.js), its feed (src/data/trendFeed.js) and its line under the chart (src/ui/adxCard.js). Its lines on
 * the M5 chart: tests/m5CardsOnChart.test.js.
 *
 * What must hold: nothing repaints (a finished candle's row never changes), nothing looks ahead, a reload gives the same, every step
 * between two states is one of the table, the card and the chart are one reading, and no request is made for it.
 *
 * This file was written anew with the engine: the rules changed, so the numbers its old tests stood for (percentages of both sides,
 * lengths that agree, weights, the count of timeframes that lean) are gone. Each old test's question is still asked where it
 * still means something: a rise is bullish and its mirror image bearish, sideways is weak, any price and volatility give the same, one jump
 * is no trend, a dead market has none, too few candles are unknown, only the candles given count, the past's numbers, the running
 * candle, a side's life, the feed, the line. (Every change and its reason: mockups/adx-v2/STEP4.md.)
 *
 * With CONFIRMED (src/analyzers/trendSure.js) the answer, the states and the output have more fields: `confirmed`, the chances `up` and `down`,
 * and beside the answer `sure`: said here where the whole shape is compared. (Until v75 the feed added the grade, trendConfirm; now the
 * engine's own rows have it, so nothing is laid over them here either.) The grade itself: tests/trendSure.test.js.
 */

// ---------- candles: made up, and real ones ----------

/** A seeded random walk of n candles: each close drift + noise of about ±vol. */
function walk(n, { drift = 0, vol = 50, start = 100_000, seed = 1, ms = 300_000 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
  let p = start;
  for (let i = 0; i < n; i++) {
    const o = p, c = o + drift + (rnd() - 0.5) * 2 * vol;
    out.push({ t: i * ms, o, c, h: Math.max(o, c) + rnd() * 0.6 * vol, l: Math.min(o, c) - rnd() * 0.6 * vol });
    p = c;
  }
  return out;
}
/** A quiet walk, then `n` candles of another kind. */
const tail = (n, o) => { const a = walk(900), b = walk(n, { ...o, start: a.at(-1).c, seed: 9 }); return [...a, ...b.map((x, i) => ({ ...x, t: (900 + i) * 300_000 }))]; };
/** Upside down around a price. */
const flip = (list, mid = 100_000) => list.map((b) => ({ t: b.t, o: 2 * mid - b.o, c: 2 * mid - b.c, h: 2 * mid - b.l, l: 2 * mid - b.h }));
const DATA = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8'));
const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, IDS = ['M1', 'M5', 'M15'];
/** Real BTC/USDT candles, December 2026. */
const REAL = Object.fromEntries(IDS.map((id) => [id, DATA[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))]));
const newest = (H) => H.rows.at(-1), sides = (r) => TREND_DEPTHS.map((d) => r[d].side);
/** A state without what depends on how far back the candles go when the side began before them. */
const seen = ({ side, was, to, level, phase, fast, last, strength, age, more }) => ({ side, was, to, level, phase, fast, last, strength, age: more ? null : age });
const seenRow = (r) => ({ t: r.t, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, seen(r[d])])) });

// ---------- the numbers ----------

test('numbers: what the engine says is its formula, worked out here the long way: the EMA\'s step in usual candles, × √n, in ordinary noises', () => {
  for (const id of IDS) {
    const list = REAL[id].slice(-999), H = trendHistory(list, id), atr = atrSeries(list, TREND_ATR);
    assert.equal(H.t, list.at(-1).t);
    assert.deepEqual(H.rows.map((r) => r.t), list.slice(TREND_WARM).map((b) => b.t), 'one row per candle from the warm-up on');
    for (const d of TREND_DEPTHS) {
      const n = TREND_LENGTH[d], ema = [list[0].c];
      for (let i = 1; i < list.length; i++) ema.push(ema[i - 1] + (2 / (n + 1)) * (list[i].c - ema[i - 1]));
      for (const i of [TREND_WARM, 700, 850, 998]) {
        const usual = atr.slice(i - TREND_USUAL + 1, i + 1).sort((p, q) => p - q)[TREND_USUAL / 2];
        const v = (((ema[i] - ema[i - 1]) / usual) * Math.sqrt(n)) / TREND_NOISE[id][d];
        assert.ok(Math.abs(H.rows[i - TREND_WARM][d].v - v) < 1e-9, `${id} ${d} ${i}`);
      }
    }
  }
});

test('numbers: the very ones the rules were found and shown with (the approved mockup): every state, the word and the answer', () => {
  for (const id of IDS) for (const back of [0, 333]) {
    const all = REAL[id], list = all.slice(all.length - 1000 - back, all.length - 1 - back), run = all[all.length - 1 - back];
    const H = trendHistory(list, id), S = statesOf(list, id, run), old = new Map(S.rows.map((r) => [r.t, r]));
    const same = (a, b) => { for (const d of TREND_DEPTHS) for (const k of ['v', 'side', 'was', 'to', 'level', 'phase', 'way', 'fast', 'last', 'age', 'more', 'strength']) assert.equal(a[d][k], b[d][k], `${id} ${d}.${k}`); };
    for (const r of H.rows) { same(r, old.get(r.t)); assert.deepEqual(trendWord(r), reading(r)); const b = trendBias({ M5: r, M15: r }), m = r.main; assert.deepEqual(b, { ...decide({ M5: r, M15: r }), confirmed: b.side !== 0 && m.confirmed, sure: b.side ? percent(b.side > 0 ? m.up : m.down) : null }); } // (the mockup of then had no second grade and no chance)
    same(trendAhead(H, run), S.ahead[0]);
  }
});

test('numbers: a steady rise is bullish at every depth, a steady fall bearish: the mirror image, state for state', () => {
  const up = newest(trendHistory(tail(90, { drift: 60 }), 'M5')), down = newest(trendHistory(tail(90, { drift: -60 }), 'M5'));
  assert.deepEqual([sides(up), sides(down)], [[1, 1, 1], [-1, -1, -1]]);
  assert.ok(up.main.level === 3 && up.main.strength > 80 && down.main.level === -3 && down.main.strength > 80);
  const list = REAL.M5.slice(-999), A = trendHistory(list, 'M5').rows, B = trendHistory(flip(list, 45_000), 'M5').rows;
  A.forEach((r, i) => { for (const d of TREND_DEPTHS) {
    const a = r[d], b = B[i][d];
    assert.ok(Math.abs(a.v + b.v) < 1e-6, `${i} ${d}`);
    assert.deepEqual([b.side, b.to, b.level, b.fast, b.phase, b.strength, b.age], [-a.side, -a.to, -a.level, -a.fast, a.phase, a.strength, a.age].map((x) => (x === 0 ? 0 : x)));
  } });
});

test('numbers: sideways has no side at Main and is weak; the steeper the rise, the stronger', () => {
  let none = 0, weak = 0;
  for (let seed = 2; seed < 22; seed++) {
    const r = newest(trendHistory(walk(999, { seed }), 'M5'));
    if (!r.main.side) none++;
    if (Math.abs(r.main.v) < 1) weak++;
  }
  assert.ok(weak >= 13 && none >= 6, `a market without a trend: ${none} of 20 without a side, ${weak} under one ordinary noise`);
  const [a, b, c] = [6, 14, 30].map((drift) => newest(trendHistory(tail(90, { drift }), 'M5')).main);
  assert.ok(a.v < b.v && b.v < c.v && a.strength < b.strength && b.strength <= c.strength, `${a.v} ${b.v} ${c.v}`);
});

test('numbers: the same at any price and any volatility (all measured in the timeframe\'s own usual candle)', () => {
  const list = REAL.M15.slice(-999), H = trendHistory(list, 'M15').rows;
  for (const k of [0.001, 37]) {
    const other = trendHistory(list.map((b) => ({ t: b.t, o: k * b.o, h: k * b.h, l: k * b.l, c: k * b.c })), 'M15').rows;
    other.forEach((r, i) => assert.deepEqual(seenRow(r), seenRow(H[i])));
  }
});

test('numbers: one jump is no trend: soon after it Micro and Middle have no bullish side left, a steady rise of the same height keeps all three', () => {
  const quiet = walk(960), jump = quiet.map((b, i) => (i < 930 ? b : { ...b, o: b.o + (i > 930 ? 900 : 0), c: b.c + 900, h: b.h + 900, l: b.l + (i > 930 ? 900 : 0) }));
  const steady = quiet.map((b, i) => { const f = 30 * Math.max(0, i - 929); return { ...b, o: b.o + f - (i >= 930 ? 30 : 0), c: b.c + f, h: b.h + f, l: b.l + f - (i >= 930 ? 30 : 0) }; });
  const J = trendHistory(jump, 'M5').rows, S = newest(trendHistory(steady, 'M5'));
  assert.equal(J.at(-30).middle.side, 1, 'on the jump itself: a side');
  assert.ok(newest({ rows: J }).micro.side <= 0 && newest({ rows: J }).middle.side <= 0);
  assert.deepEqual(sides(S), [1, 1, 1]);
});

test('numbers: a market gone dead has no trend: a tiny straight drift is not measured in tiny candles', () => {
  const a = walk(900), dead = Array.from({ length: 60 }, (_, i) => { const p = a.at(-1).c + 0.5 * i; return { t: (900 + i) * 300_000, o: p, c: p + 0.5, h: p + 0.6, l: p - 0.1 }; });
  const r = newest(trendHistory([...a, ...dead], 'M5'));
  assert.ok(Math.abs(r.micro.v) < 0.1 && Math.abs(r.middle.v) < 0.1, `${r.micro.v} ${r.middle.v}`);
});

test('numbers: too few candles, no movement, an unknown timeframe or broken candles: unknown (null), never a guess', () => {
  assert.equal(trendHistory(REAL.M5.slice(0, TREND_WARM), 'M5'), null);
  assert.equal(trendHistory(REAL.M5.slice(0, TREND_WARM + 1), 'M5').rows.length, 1);
  for (const x of [null, undefined, [], [null]]) assert.equal(trendHistory(x, 'M5'), null);
  assert.equal(trendHistory(REAL.M5.slice(-999), 'H4'), null);
  assert.equal(trendHistory(Array.from({ length: 700 }, (_, i) => ({ t: i, o: 5, h: 5, l: 5, c: 5 })), 'M5'), null, 'no movement to measure by');
  const list = REAL.M5.slice(-999), broken = [...list.slice(0, 400), { t: list[400].t - 1, h: NaN, l: 1, c: 2 }, null, ...list.slice(400)];
  assert.deepEqual(trendHistory(broken, 'M5').rows, trendHistory(list, 'M5').rows);
});

// ---------- no repaint, no lookahead, the same after a reload ----------

test('no repaint: a finished candle\'s row is the very same however many candles follow it', () => {
  for (const id of IDS) {
    const list = REAL[id].slice(-1400), whole = new Map(trendHistory(list, id).rows.map((r) => [r.t, r]));
    let n = 0;
    for (let end = TREND_WARM + 1; end < list.length; end += 13) { const H = trendHistory(list.slice(0, end), id); assert.deepEqual(newest(H), whole.get(H.t)); n++; }
    assert.ok(n > 60);
  }
});

test('no lookahead: whatever comes after a candle (a crash, a rise, nothing) its row and those before it do not change', () => {
  const list = REAL.M5.slice(-999), cut = 800, base = trendHistory(list, 'M5').rows.slice(0, cut - TREND_WARM);
  for (const f of [0.7, 1.4]) {
    const other = list.map((b, i) => (i < cut ? b : { ...b, o: b.o * f, h: b.h * f, l: b.l * f, c: b.c * f }));
    assert.deepEqual(trendHistory(other, 'M5').rows.slice(0, cut - TREND_WARM), base);
  }
  assert.deepEqual(trendHistory(list.slice(0, cut), 'M5').rows, base);
});

test('the same after a reload: the newest 999 candles read whole at any later time say the same of every candle they both show', () => {
  let rows = 0;
  for (const id of IDS) {
    const all = REAL[id].slice(-2300), first = new Map();
    for (let end = 999; end <= all.length; end += 61) for (const r of trendHistory(all.slice(end - 999, end), id).rows) {
      const was = first.get(r.t), now = seenRow(r);
      if (was) { assert.deepEqual(now, was, `${id} ${new Date(r.t).toISOString()}`); rows++; } else first.set(r.t, now);
    }
  }
  assert.ok(rows > 20_000, `${rows} rows compared`);
});

test('the running candle: read on from the finished ones without changing them; what it says is what it says once closed', () => {
  let same = 0, n = 0;
  for (const id of IDS) for (let end = REAL[id].length - 1; end > REAL[id].length - 900; end -= 31) {
    const list = REAL[id].slice(end - 999, end), H = trendHistory(list, id), was = JSON.stringify(H), run = REAL[id][end], a = trendAhead(H, run), closed = newest(trendHistory([...list, run], id));
    assert.equal(JSON.stringify(H), was);
    assert.equal(a.t, run.t);
    for (const d of TREND_DEPTHS) { n++; if (a[d].side === closed[d].side && a[d].phase === closed[d].phase) same++; assert.ok(Math.abs(a[d].v - closed[d].v) < 0.05 * Math.max(1, Math.abs(closed[d].v)), `${id} ${d}`); }
  }
  assert.ok(same >= 0.98 * n, `${same} of ${n}`); // (the usual candle moves a little with every candle that closes)
  const H = trendHistory(REAL.M5.slice(-999), 'M5');
  for (const x of [null, undefined, { t: H.t, c: 1 }, { t: H.t + 1, c: NaN }]) assert.equal(trendAhead(H, x), null);
  assert.equal(trendAhead(null, { t: 1, c: 1 }), null);
});

// ---------- the states, step by step ----------

/** A depth's states for a list of numbers; o(i): what else is known at step i. */
function live(d, vs, o = () => ({})) { let p = null; return vs.map((v, i) => (p = nextState(p, { v, move: [0, 0], lower: 0, inner: 0, ...o(i) }, d))); }
const say = (d, vs, o) => live(d, vs, o).map((s) => s.phase).join(' ');

test('states: forming → start → rising → steady → weakening → ending → end, on their own limits; the mirror image for a fall', () => {
  const vs = [0, 0.2, 0.35, 0.5, 0.7, 1.2, 1.6, 1.5, 1.5, 1.5, 1.5, 0.7, 0.9, 1.1, 0.5, 0.25, 0.35, 0.1, -0.1, -0.05];
  const want = 'flat flat forming forming start rising rising rising rising steady steady weakening weakening steady weakening ending ending ending end flat';
  assert.equal(say('middle', vs), want);
  assert.equal(say('middle', vs.map((v) => -v)), want);
  assert.equal(say('micro', [0, 0.35, 0.5, 0.7, 1.4, 1.3, 0.6, 0.25, 0.1, 0.3]), 'flat flat flat start rising steady weakening ending end flat', 'Micro: no forming, off under 0.2');
  assert.equal(say('main', [0.7, 0.9, ...Array(12).fill(0.85)]), `start rising ${Array(8).fill('rising').join(' ')} ${Array(4).fill('steady').join(' ')}`, 'Main: a best of the last 9 candles');
  assert.equal(say('middle', [0, 0.4, 0.35, 0.45]), 'flat forming flat forming', 'getting weaker again: nothing is coming');
  assert.deepEqual(live('middle', [0, 0.4, -0.4]).map((s) => s.to), [0, 1, -1]);
});

test('states: the level (Weak, plain, Strong), Main\'s own margin, and never Strong against the small structure', () => {
  const level = (d, vs, o) => live(d, vs, o).map((s) => s.level).join(' ');
  assert.equal(level('middle', [0, 0.6, 0.99, 1, 0.99, 0.59, 0.1, -0.1, -0.6, -1.2]), '0 2 2 3 2 1 1 0 -2 -3');
  assert.equal(level('main', [0.7, 1, 0.9, 0.84, 0.9, 0.5, 0.44, 0.5]), '2 3 3 2 2 2 1 1', 'a level is left 0.15 under where it was entered');
  assert.equal(level('main', [0.7, 1.2, 1.2, 1.2], (i) => ({ inner: i === 2 ? -1 : 1 })), '2 3 2 3');
  assert.equal(level('middle', [0.7, 1.2, 1.2], () => ({ inner: -1 })), '2 3 3', 'only Main asks it');
});

test('states: FAST CHANGE: price 3 (Middle) or 5 (Main) usual candles against the side, or a side straight into the other one; it holds until a new best; one push is one change', () => {
  const fall = (at, size) => (i) => ({ move: i === at || i === at + 1 ? [0, size] : [0, 0] });
  const m = live('middle', [0.7, 1.5, 1.4, 1.3, 1.4, 1.6], fall(2, 3));
  assert.deepEqual(m.map((s) => s.fast), [0, 0, -1, 0, 0, 0]);
  assert.deepEqual(m.map((s) => s.phase), ['start', 'rising', 'ending', 'ending', 'ending', 'rising']);
  assert.ok(live('main', [0.7, 1.5, 1.4], fall(2, 4.9)).every((s) => !s.fast) && live('main', [0.7, 1.5, 1.4], fall(2, 5))[2].fast === -1);
  assert.ok(live('micro', [0.7, 1.5, 1.4], fall(2, 9)).every((s) => !s.fast), 'ordinary for Micro');
  assert.ok(live('middle', [0.7, 1.5, 1.6], () => ({ move: [9, 0] })).every((s) => !s.fast), 'the way of the side is no change');
  const turn = live('main', [0.9, -0.8, -0.9]);
  assert.deepEqual([turn[1].fast, turn[1].was, turn[1].side, turn[1].phase, turn[2].fast], [-1, 1, -1, 'start', 0]);
  assert.equal(live('middle', [0.7, 0.2, 0.2], (i) => ({ lower: i === 2 ? -1 : 1 })).map((s) => s.way).join(), ',,other');
});

test('states: the strength is a share, 0 – 99, never less for more; the age counts this side\'s candles, `more` when it is older than the candles known', () => {
  assert.deepEqual([0, 0.3, 0.6, 1, 2, 4, 99].map(strengthOf), [0, 31, 56, 77, 95, 99, 99]);
  for (let a = 0, p = 0; a < 6; a += 0.01) { const s = strengthOf(a); assert.ok(Number.isInteger(s) && s >= p && s <= 99); p = s; }
  assert.deepEqual(live('middle', [0.7, 0.8, 0.9, -0.1, 0, 0.7]).map((s) => [s.age, s.more]), [[0, true], [1, true], [2, true], [0, false], [1, false], [0, false]]);
  assert.deepEqual(live('main', [0, 0.7, -0.1, 0.1]).map((s) => s.last), [0, 1, 1, 1], 'the side it had last');
});

test('states at every real candle: only steps the table allows, every state among them, each field one of its values', () => {
  const met = {}, seenSteps = new Set();
  for (const id of IDS) {
    const all = REAL[id];
    for (let end = 999; end <= all.length; end += 499) {
      const rows = trendHistory(all.slice(end - 999, end), id).rows;
      for (const d of TREND_DEPTHS) rows.forEach((r, i) => {
        const s = r[d], p = rows[i - 1]?.[d], R = TREND_RULES[d], m = s.side * s.v;
        met[`${d} ${s.phase}`] = 1;
        assert.ok(TREND_PHASES.includes(s.phase) && [-1, 0, 1].includes(s.side) && Number.isInteger(s.strength) && s.strength >= 0 && s.strength <= 99 && Number.isInteger(s.age) && s.age >= 0);
        assert.ok(s.side ? Math.sign(s.level) === s.side && Math.abs(s.level) <= 3 && s.to === 0 && m >= R.off : s.level === 0);
        assert.equal(s.side !== 0, ['start', 'rising', 'steady', 'weakening', 'ending'].includes(s.phase));
        assert.equal(s.phase === 'forming', s.to !== 0);
        if (d === 'main' && Math.abs(s.level) === 3) assert.ok(m >= TREND_RULES.main.on);
        if (!p) return;
        seenSteps.add(`${p.phase} > ${s.phase}`);
        assert.equal(s.was, p.side);
        assert.equal(s.phase === 'start', s.side !== 0 && s.side !== p.side, 'a side starts on its first candle, once');
        assert.equal(s.phase === 'end', s.side === 0 && p.side !== 0, 'and ends on the first one without it');
        if (s.side && s.side !== p.side) assert.ok(m >= R.on);
        if (s.side === p.side) assert.equal(s.age, p.age + 1); else assert.equal(s.age, 0);
        if (s.side === -p.side && s.side && d !== 'micro') assert.equal(s.fast, s.side, 'straight into the other side: a FAST CHANGE');
        if (p.phase === 'end') assert.ok(['flat', 'forming', 'start'].includes(s.phase));
      });
      // Main is Strong only with the small structure not against it
      if (end % 998 === 1) { const st = fractalStructure(all.slice(end - 999, end), { strength: INTERNAL_PIVOT }); if (st.trend === -rows.at(-1).main.side) assert.ok(Math.abs(rows.at(-1).main.level) < 3); }
    }
  }
  for (const d of TREND_DEPTHS) for (const p of TREND_PHASES) assert.equal(Boolean(met[`${d} ${p}`]), !(d === 'micro' && p === 'forming'), `${d} ${p}`);
  // the table: without a side → flat, forming or start; with one → another state of it, end, or the start of the other side. Real candles
  // show every step of it (39) and none of the other 25 (flat > rising, steady > flat, end > end …)
  const table = [...['flat', 'forming', 'end'].flatMap((a) => ['flat', 'forming', 'start'].map((b) => `${a} > ${b}`)),
    ...['start', 'rising', 'steady', 'weakening', 'ending'].flatMap((a) => ['start', 'rising', 'steady', 'weakening', 'ending', 'end'].map((b) => `${a} > ${b}`))];
  assert.deepEqual([...seenSteps].sort(), table.sort());
});

// ---------- the word, the answer, the output ----------

/** A depth's state with a side (o: what is changed in it), and a timeframe's row. */
const S = (side, o = {}) => ({ v: side, side, was: side, to: 0, level: 2 * side, phase: side ? 'steady' : 'flat', way: null, fast: 0, last: side, age: 4, more: false, strength: side ? 70 : 12, hit: false, ...o });
const row = (micro, middle, main, o = {}) => ({ t: 1, micro: S(micro, o.micro), middle: S(middle, o.middle), main: S(main, o.main) });

test('the word of the three depths: one for each of the 27 mixes, with Main\'s side; without a Main the swing\'s; the mirror image has the same word', () => {
  const said = {};
  for (const a of [1, 0, -1]) for (const b of [1, 0, -1]) for (const c of [1, 0, -1]) {
    const w = trendWord(row(a, b, c)), m = trendWord(row(-a, -b, -c));
    assert.equal(w.word, m.word); assert.equal(w.side + m.side, 0);
    assert.equal(w.side, c || b);
    said[w.word] = (said[w.word] ?? 0) + 1;
  }
  assert.deepEqual(said, { TREND: 4, PAUSE: 4, PULLBACK: 4, 'DEEP PULLBACK': 6, SWING: 6, SIDEWAYS: 3 });
  assert.deepEqual(['TREND', 'PULLBACK', 'DEEP PULLBACK', 'PAUSE', 'SWING', 'SIDEWAYS'], [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [1, 0, 1], [1, 1, 0], [1, 0, 0]].map((x) => trendWord(row(...x)).word));
  assert.equal(trendWord(null), null);
});

test('the answer: M5\'s Main leads; WAIT with its reason while there is none, M15 is against, it is ending, or M5\'s Middle is against; never a side against M5\'s or M15\'s Main', () => {
  const up = row(1, 1, 1), ask = (M5, M15) => { const { side, why } = trendBias({ M5, M15 }); return [side, why]; };
  assert.deepEqual(ask(up, up), [1, 'M5 + M15']);
  assert.deepEqual(ask(row(-1, -1, -1), row(-1, -1, -1)), [-1, 'M5 + M15']);
  assert.deepEqual(ask(up, row(1, 1, 0)), [1, 'M5 · M15 FLAT']);
  assert.deepEqual(ask(up, row(1, 1, 1, { main: { phase: 'ending' } })), [1, 'M5 · M15 ENDING']);
  assert.deepEqual(ask(row(1, 1, 0), up), [0, 'M5 SIDEWAYS']);
  assert.deepEqual(ask(up, row(1, 1, -1)), [0, 'M15 AGAINST']);
  assert.deepEqual(ask(row(1, 1, 1, { main: { phase: 'ending' } }), up), [0, 'MAIN ENDING']);
  assert.deepEqual(ask(row(1, 1, 1, { main: { phase: 'ending', hit: true } }), up), [0, 'FAST CHANGE']);
  assert.deepEqual(ask(row(1, -1, 1), up), [0, 'DEEP PULLBACK']);
  for (const [a, b] of [[null, up], [up, null], [null, null]]) assert.deepEqual(ask(a, b), [0, 'NO DATA']);
  assert.deepEqual(trendBias(), { side: 0, why: 'NO DATA', confirmed: false, sure: null });
  for (const a of [1, 0, -1]) for (const b of [1, 0, -1]) for (const c of [1, 0, -1]) for (const h of [1, 0, -1]) { const s = trendBias({ M5: row(a, b, c), M15: row(0, 0, h) }).side; assert.ok(!s || (s === c && h !== -s && b !== -s)); }
});

test('the output for other engines: every field with a value of its list, frozen all the way down, the time of the finished candle it is from; unknown: null', () => {
  const rows = Object.fromEntries(IDS.map((id) => [id, newest(trendHistory(REAL[id].slice(-999), id))])), out = trendOutput(rows);
  assert.deepEqual(Object.keys(out), ['M1', 'M5', 'M15', 'bias', 'confirmed', 'sure', 'reason']);
  assert.ok(['BULL', 'BEAR', 'WAIT'].includes(out.bias) && typeof out.reason === 'string');
  for (const id of IDS) {
    assert.deepEqual(Object.keys(out[id]), ['t', 'word', 'micro', 'middle', 'main']);
    assert.equal(out[id].t, REAL[id].at(-1).t);
    for (const d of TREND_DEPTHS) {
      assert.deepEqual(out[id][d], { side: rows[id][d].side, strength: rows[id][d].strength, level: rows[id][d].level, phase: rows[id][d].phase, age: rows[id][d].age, more: rows[id][d].more, to: rows[id][d].to, confirmed: rows[id][d].confirmed, up: percent(rows[id][d].up), down: percent(rows[id][d].down) });
      assert.throws(() => { out[id][d].side = 5; }, TypeError);
    }
    assert.throws(() => { out[id].t = 0; }, TypeError);
  }
  assert.throws(() => { out.bias = 'BULL'; }, TypeError);
  assert.deepEqual(trendOutput(), { M1: null, M5: null, M15: null, bias: 'WAIT', confirmed: false, sure: null, reason: 'NO DATA' });
  const { side } = trendBias(rows);
  assert.equal(out.bias, side > 0 ? 'BULL' : side < 0 ? 'BEAR' : 'WAIT');
});

// ---------- the feed ----------

/** The other feeds as they are at a time: the M1 and M15 candles the structure feed keeps, the M5 engine's finished and running ones. */
function world(now) {
  const done = (id) => REAL[id].filter((b) => b.t + MS[id] <= now).slice(-999), last = (l) => l.at(-1)?.t ?? null;
  const M1 = done('M1'), M15 = done('M15');
  return { structures: { state: { M1: { candles: M1, last: last(M1) }, M15: { candles: M15, last: last(M15) } } }, m5: { history: done('M5'), running: REAL.M5.find((b) => b.t === Math.floor(now / MS.M5) * MS.M5) ?? null } };
}
const NOW = Date.parse('2026-12-17T10:02:30Z');

test('feed: asks Binance for nothing: only the candles the page already has, each timeframe\'s own; worked out once per new candle', () => {
  const src = readFileSync(new URL('../src/data/trendFeed.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /rest\.js|fetch\(|klines|setInterval/);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /const trends = new TrendFeed\(\{ structures \}\);/);
  assert.doesNotMatch(main, /trends\.start/);
  const w = world(NOW), feed = new TrendFeed({ structures: w.structures }), a = feed.value({ now: NOW, m5: w.m5 });
  const H = {};
  for (const id of ['M15', 'M5', 'M1']) {
    const list = REAL[id].filter((b) => b.t + MS[id] <= NOW).slice(-999);
    H[id] = trendHistory(list, id);
    assert.deepEqual(a.rows[id], newest(H[id]), id);
    assert.equal(a.rows[id].t, list.at(-1).t, 'the newest finished candle');
  }
  const b = feed.value({ now: NOW + 500, m5: { ...w.m5, running: { ...w.m5.running, c: w.m5.running.c * 1.01 } } });
  for (const id of IDS) assert.equal(b.rows[id], a.rows[id], 'no new candle: the same row, not worked out again');
  assert.equal(b.adx.rows, a.adx.rows);
  assert.notDeepEqual(b.adx.ahead, a.adx.ahead, 'only the running candle moved');
});

test('feed: the chart\'s rows end in the card\'s own M5 row; the running candle after them; null together', () => {
  const w = world(NOW), feed = new TrendFeed({ structures: w.structures }), { rows, adx } = feed.value({ now: NOW, m5: w.m5 });
  assert.equal(adx.rows.at(-1), rows.M5);
  assert.equal(adx.t, rows.M5.t);
  assert.equal(adx.rows.length, 999 - TREND_WARM);
  assert.deepEqual(adx.ahead.map((r) => r.t), [w.m5.running.t]);
  assert.deepEqual(feed.value({ now: NOW, m5: { ...w.m5, running: null } }).adx.ahead, []);
  const none = feed.value({ now: NOW, m5: null });
  assert.deepEqual([none.rows.M5, none.adx], [null, null]);
  assert.ok(none.rows.M1 && none.rows.M15, 'the others stay');
  assert.deepEqual(new TrendFeed().value({ now: NOW }), { rows: { M1: null, M5: null, M15: null }, adx: null });
});

test('feed: one candle late a timeframe is still shown, more than two candles old it is unknown and the answer is WAIT, NO DATA', () => {
  const w = world(NOW), feed = new TrendFeed({ structures: w.structures });
  const at = (ms) => { const v = feed.value({ now: NOW + ms, m5: w.m5 }).rows; return IDS.filter((id) => v[id]).join(); };
  assert.equal(at(60_000), 'M1,M5,M15');
  assert.equal(at(2 * 60_000), 'M5,M15');
  assert.equal(at(3 * 300_000), 'M15');
  assert.equal(at(3 * 900_000), '');
  assert.deepEqual([feed.output().bias, feed.output().reason], ['WAIT', 'NO DATA']);
});

test('feed: a page that ran for hours and one just loaded say the same, at every step; output() is the reading shown', () => {
  let ran = null;
  for (let k = 0; k <= 36; k++) {
    const now = NOW - (36 - k) * 300_000, w = world(now);
    ran ??= new TrendFeed({ structures: w.structures });
    ran.structures = w.structures;
    const a = ran.value({ now, m5: w.m5 }), fresh = new TrendFeed({ structures: w.structures }), b = fresh.value({ now, m5: w.m5 });
    assert.deepEqual(a, b);
    assert.deepEqual(ran.output(), fresh.output());
    assert.deepEqual(ran.output(), trendOutput(a.rows));
  }
});

// ---------- the line under the chart ----------

/** A 2D context that records texts (width 0.6 × size per character) and the paths filled and edged. */
function recorder() {
  const texts = [], shapes = [];
  let path = [], dash = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, texts, shapes,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, color: this.fillStyle });
    },
  };
  const add = (kind, color) => { const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]); if (path.length) shapes.push({ kind, color, dashed: dash.length > 0, n: path.length, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), tip: ys[0] }); };
  for (const name of ['closePath', 'rect', 'setTransform', 'save', 'restore', 'clip', 'strokeText']) ctx[name] = () => {};
  ctx.fillRect = (x, y, w, h) => { path = [[x, y], [x + w, y + h]]; add('bar', ctx.fillStyle); };
  ctx.beginPath = () => { path = []; };
  ctx.moveTo = ctx.lineTo = (x, y) => path.push([x, y]);
  ctx.arc = (x, y, r) => path.push([x - r, y - r], [x + r, y + r]);
  ctx.arcTo = (x1, y1, x2, y2) => path.push([x1, y1], [x2, y2]);
  ctx.setLineDash = (a) => { dash = a.slice(); };
  ctx.fill = () => add('fill', ctx.fillStyle);
  ctx.stroke = () => add('stroke', ctx.strokeStyle);
  return ctx;
}
const FRAMES = [[1280, 720], [960, 960], [1600, 576], [720, 1280], [1280, 536], [536, 1280]];
/** The line drawn alone over an empty chart: { texts and shapes in its box, the box, line, L }. */
function drawn(rows, [width, height] = FRAMES[0]) {
  const c = recorder(), L = drawPip(c, { live: true, chart: chartOf([], null), smc: smcOf(null), trend: trendOf(rows) }, { width, height, radius: 100 }), r = L.rows[1];
  const mine = (q) => q.y0 >= r.y - 1e-6 && q.y1 <= r.y + r.h + 1e-6;
  return { c, L, r, line: L.line, texts: c.texts.filter(mine), shapes: c.shapes.filter(mine) };
}
const MIXED = { M1: row(-1, 0, 1, { micro: { up: 0.2, down: 0.66 } }), M5: row(1, 1, 1, { main: { strength: 99, up: 0.91, down: 0.02 } }), M15: row(1, -1, 1, { main: { phase: 'ending', strength: 7, up: 0.47, down: 0.3 } }) };

test('trendOf: the feed\'s rows with their words and the one answer; a broken state never reaches the picture', () => {
  const t = trendOf(MIXED);
  assert.deepEqual(IDS.map((id) => [t[id].word, t[id].side]), [['PULLBACK', 1], ['TREND', 1], ['DEEP PULLBACK', 1]]);
  assert.deepEqual(t.bias, { side: 1, why: 'M5 · M15 ENDING', confirmed: false, sure: 91, hint: true });
  for (const id of IDS) for (const d of TREND_DEPTHS) assert.equal(t[id][d], MIXED[id][d], 'the very states');
  for (const bad of [{ strength: 120 }, { strength: 5.5 }, { side: 2 }, { phase: 'x' }, { side: NaN }]) assert.equal(trendOf({ ...MIXED, M5: row(1, 1, 1, { main: bad }) }).M5, null, JSON.stringify(bad));
  assert.deepEqual(trendOf({ ...MIXED, M5: { t: 1, micro: S(1) } }).bias, { side: 0, why: 'NO DATA', confirmed: false, sure: null, hint: false });
  for (const x of [null, undefined, {}, { M5: 'x' }]) assert.deepEqual(trendOf(x), { M1: null, M5: null, M15: null, bias: { side: 0, why: 'NO DATA', confirmed: false, sure: null, hint: false } });
});

test('line: right above the E / I line, one whole line high, at every shape inside the picture, no text over another, nothing else moved', () => {
  for (const [rows, words] of [
    [MIXED, ['BULL SIDE ONLY', 'M5 · M15 ENDING', 'PULLBACK', 'TREND', 'DEEP PULLBACK', '91', '47', '66']],
    [{ M1: row(0, 0, 0), M5: row(0, 0, 0), M15: null }, ['WAIT', 'NO DATA', 'SIDEWAYS', '––']],
    [{ M1: null, M5: row(-1, -1, -1), M15: row(0, 1, 0) }, ['BEAR SIDE ONLY', 'M5 · M15 FLAT', 'TREND', 'SWING', '––']],
  ]) for (const frame of FRAMES) {
    const { c, L, r, texts } = drawn(rows, frame), at = frame.join('×');
    assert.deepEqual(L, pipLayout(frame[0], frame[1], 100, 2, frame[1], [SMC_H, TREND_H]));
    assert.equal(r.h, L.line);
    for (const s of [...words, ...IDS]) assert.ok(texts.some((t) => t.str === s), `${s} @ ${at}`);
    for (const t of texts) { assert.ok(t.x0 >= r.x - 1e-6 && t.x1 <= r.x + r.w + 1e-6, `${t.str} inside @ ${at}`); assert.doesNotMatch(t.str, /undefined|NaN|null|Infinity/); }
    texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => assert.ok(!(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5), `"${a.str}" over "${b.str}" @ ${at}`)));
    assert.ok(c.texts.length >= texts.length);
    const plain = drawPip(recorder(), { live: true, chart: chartOf([], null), smc: smcOf(null) }, { width: frame[0], height: frame[1], radius: 100 });
    assert.deepEqual(L.smc, plain.smc, 'the E / I line has not moved');
  }
});

test('risk: Main ending, Middle against it, or Main weakened to an ordinary noise, until it is clearly back; no Main, no risk; the same said once more row by row at real candles', () => {
  const at = (main, middle = S(1), was = null) => atRisk({ middle, main: S(1, main) }, was);
  assert.deepEqual([RISK, RISK_BACK], [0.6, 0.9]);
  assert.deepEqual([at({}), at({ phase: 'ending' }), at({}, S(-1)), at({}, S(0)), at({ phase: 'steady', v: 0.3 })], [false, true, true, false, false]);
  assert.deepEqual([0.7, 0.59].map((v) => at({ phase: 'weakening', v })), [false, true]);
  // once at risk it stays so up to 0.9 while it weakens; not after another side's
  assert.deepEqual([0.7, 0.89, 0.91].map((v) => at({ phase: 'weakening', v }, S(1), { side: 1, risk: true })), [true, true, false]);
  assert.equal(at({ phase: 'weakening', v: 0.7 }, S(1), { side: -1, risk: true }), false);
  assert.equal(at({ phase: 'rising', v: 0.7 }, S(1), { side: 1, risk: true }), false, 'a new best number: over');
  assert.equal(atRisk({ middle: S(-1), main: S(0) }, null), false);
  assert.equal(atRisk({ middle: S(1), main: S(-1, { phase: 'weakening', v: -0.5 }) }, null), true, 'the same for a bearish one');
  let n = 0, risky = 0, back = 0;
  for (const id of IDS) trendHistory(REAL[id].slice(-1400), id).rows.forEach((r, i, rows) => {
    const p = rows[i - 1], v = Math.abs(r.main.v), same = p?.main.side === r.main.side && p.main.risk; if (!p) return; n++;
    const want = r.main.side !== 0 && (r.main.phase === 'ending' || r.middle.side * r.main.side === -1 || (r.main.phase === 'weakening' && (v < 0.6 || (same && v < 0.9))));
    assert.equal(r.main.risk, want, `${id} ${i}`);
    if (want) risky++; else if (same) back++;
  });
  assert.ok(n > 500 && risky > 100 && back > 5, `${n} ${risky} ${back}`);
});

test('amber: Main while it is at risk; Middle, running out, only without a Main; Micro never', () => {
  const out = { phase: 'ending' }, weak = { phase: 'weakening' }, says = (r) => TREND_DEPTHS.filter((d) => amberOf(r, d));
  assert.deepEqual(says(row(1, 1, 1, { micro: out, middle: out, main: weak })), []);
  assert.deepEqual(says(row(1, 1, 1, { micro: out, middle: out, main: { ...weak, risk: true } })), ['main']);
  for (const o of [weak, out]) assert.deepEqual(says(row(1, -1, 0, { micro: out, middle: o })), ['middle']);
  assert.deepEqual(says(row(1, 1, 0, { micro: out })), []);
  assert.deepEqual(says(row(0, 0, 0)), []);
});

test('line: a depth\'s mark: solid on, hollow ending, dashed forming, a bar without a side, amber only while Main is at risk; up for bullish, down for bearish; never by colour alone', () => {
  const T = TREND_COLORS, look = (o, side = 1) => {
    const { shapes, line } = drawn({ M1: null, M5: null, M15: { t: 1, micro: S(0), middle: S(0), main: S(side, o) } });
    return shapes.filter((q) => q.n === 3 && q.x1 - q.x0 > 0.31 * line).map((q) => [q.kind, q.color, q.dashed, q.tip === q.y0 ? 'up' : 'down']);
  };
  assert.deepEqual(look({}), [['fill', T.bull, false, 'up']]);
  assert.deepEqual(look({}, -1), [['fill', T.bear, false, 'down']]);
  assert.deepEqual(look({ phase: 'weakening' }), [['fill', T.bull, false, 'up']]);
  assert.deepEqual(look({ phase: 'weakening', risk: true }), [['fill', T.bull, false, 'up'], ['stroke', T.warn, false, 'up']]);
  assert.deepEqual(look({ phase: 'ending', risk: true }, -1), [['stroke', T.warn, false, 'down']]);
  assert.deepEqual(look({ phase: 'forming', to: -1 }, 0), [['stroke', T.bear, true, 'down']]);
  assert.deepEqual(look({}, 0), []);
  // Middle: hollow while it ends; in its own colour under a Main, amber when it leads. The word follows Main alone
  const middle = (main, o) => drawn({ M1: null, M5: null, M15: row(0, 1, main, { middle: { phase: 'ending' }, main: o }) }), rim = ({ shapes, line }) => shapes.filter((q) => q.n === 3 && q.kind === 'stroke' && q.x1 - q.x0 > 0.2 * line).map((q) => [q.color, q.dashed]);
  assert.deepEqual([rim(middle(1)), rim(middle(0))], [[[T.bull, false]], [[T.warn, false]]]);
  const word = (o) => { const { texts } = middle(1, o); return texts.find((t) => ['TREND', 'PAUSE', 'PULLBACK', 'DEEP PULLBACK'].includes(t.str)).color; };
  assert.equal(word({ phase: 'weakening' }), T.text); assert.equal(word({ phase: 'weakening', risk: true }), T.warn);
  const flat = drawn({ M1: null, M5: null, M15: row(0, 0, 0) });
  assert.equal(flat.shapes.filter((q) => q.kind === 'fill' && q.y1 - q.y0 < 0.1 * flat.line).length, 3, 'three bars');
});

test('line: the chip is tinted by Main\'s side, edged amber while Main is ending, dashed when unknown', () => {
  const { shapes, texts, line } = drawn({ M1: row(1, 1, -1), M5: row(1, 1, 1, { main: { phase: 'ending' } }), M15: null }), chips = shapes.filter((q) => q.n > 4 && q.y1 - q.y0 > 0.8 * line).sort((a, b) => a.x0 - b.x0);
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},`; };
  assert.deepEqual(chips.map((q) => [q.kind, q.dashed]), [['fill', false], ['fill', false], ['fill', false], ['stroke', false], ['stroke', true]], 'the answer (WAIT: no edge), M1, M5 and its edge, M15');
  assert.ok(chips[1].color.startsWith(rgb(TREND_COLORS.bear)) && chips[2].color.startsWith(rgb(TREND_COLORS.bull)));
  assert.equal(chips[3].color, TREND_COLORS.warn);
  assert.equal(texts.filter((t) => /^\d+$/.test(t.str)).length, 0, 'the strength (70) is in the tint alone, and without a chance there is no number');
});

test('line: right behind each mark how sure it is, from the same row: white when CONFIRMED, grey under 50 or for a side it has not got yet, none for that under 40; one row in the chip at every shape', () => {
  const T = TREND_COLORS, c = (up, down, o = {}) => ({ up, down, ...o });
  const rows = {
    M1: row(1, 1, 1, { micro: c(0.62, 0.1), middle: c(0.49, 0.2), main: c(0.88, 0.02, { confirmed: true }) }),
    M5: row(-1, 0, 0, { micro: c(0.05, 0.71), middle: c(0.4, 0.2), main: c(0.2, 0.39) }),
    M15: row(0, -1, -1, { micro: c(null, null), middle: c(0.3, 0.004), main: c(0.001, 0.999) }),
  };
  for (const frame of FRAMES) {
    const { texts, shapes, line } = drawn(rows, frame), at = frame.join('×'), nums = texts.filter((t) => /^\d+$/.test(t.str)).sort((a, b) => a.x0 - b.x0);
    assert.deepEqual(nums.map((t) => [t.str, t.color]), [['62', T.text], ['49', T.na], ['88', T.sure], ['71', T.text], ['40', T.na], ['1', T.na], ['99', T.text]], at);
    assert.ok(nums.every((t) => t.size === nums[0].size || Math.abs(t.size - nums[0].size) < 0.25 * nums[0].size) && nums.every((t) => Math.abs(t.y0 + t.y1 - nums[0].y0 - nums[0].y1) < 1e-6), `${at}: one row`);
    const chips = shapes.filter((q) => q.n > 4 && q.kind === 'fill' && q.y1 - q.y0 > 0.8 * line).sort((a, b) => a.x0 - b.x0).slice(1);
    for (const t of nums) assert.ok(chips.some((q) => t.x0 > q.x0 && t.x1 < q.x1), `${at}: ${t.str} inside its chip`);
    const marks = shapes.filter((q) => q.n === 3 && q.x0 > chips[0].x0);
    for (const t of nums) assert.ok(!marks.some((m) => Math.min(m.x1, t.x1) - Math.max(m.x0, t.x0) > 0.5), `${at}: ${t.str} on no mark`);
  }
});
