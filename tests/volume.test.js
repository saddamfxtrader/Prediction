import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  deltaOf, joinFlow, m5FromM1, flowBaseline, FlowBaselines, flowSeries, flowDivergence, flowState, pushTrend,
  flowHistory, flowPace, flowModel, FLOW_MS, FLOW_PROFILE, FLOW_LEVEL, FLOW_MIN_CANDLES, FLOW_FRESH, FLOW_PACE_FROM, FLOW_RULES,
} from '../src/analyzers/volume.js';
import { VolumeFeed, FLOW_SECONDS_LAG_MS } from '../src/data/volumeFeed.js';
import { SecondStore } from '../src/store/secondStore.js';

/*
 * The volume engine (src/analyzers/volume.js): normalized delta, M5 from official M1, the
 * hour-of-day baseline, the M5 states and their life, delta divergence, the picture's values; and
 * its data (src/data/volumeFeed.js), read from what the page already has. On made-up markets.
 */

const { M1, M5, M15 } = FLOW_MS;
const T0 = Date.UTC(2026, 10, 2);

/* ---------- made-up M5 markets: a quiet base, then a scenario; expected volume 100 a candle ---------- */

/** n quiet candles around 100 (range 1, volume 100, buyers and sellers even): ATR ≈ 1, RVOL 1, delta 0. */
const base = (n = 70) => Array.from({ length: n }, (_, i) => ({ o: 100, h: 100.5, l: 99.5, c: 100 + (i % 2 ? 0.2 : -0.2), v: 100, bv: 50, n: 100 }));
/** Candles moving by `step` each from the last close, volume v and taker buy share `buy`. */
function move(from, count, step, v, buy = 0.5) {
  const out = [];
  let p = from;
  for (let k = 0; k < count; k++) {
    const o = p, c = o + step;
    out.push({ o, c, h: Math.max(o, c) + 0.1, l: Math.min(o, c) - 0.1, v, bv: v * buy, n: v });
    p = c;
  }
  return out;
}
const timed = (bars) => bars.map((b, i) => ({ t: T0 + i * M5, ...b }));
const series = (bars) => flowSeries(timed(bars), M5, (t, ms) => (100 * ms) / M5);
const lastState = (bars) => { const S = series(bars); return flowState(S, S.bars.length - 1); };

test('delta: taker buying against selling, −1 … +1; unknown without volume; a taker buy volume over the volume is clamped', () => {
  assert.equal(deltaOf({ v: 100, bv: 50 }), 0);
  assert.equal(deltaOf({ v: 100, bv: 100 }), 1);
  assert.equal(deltaOf({ v: 100, bv: 0 }), -1);
  assert.ok(Math.abs(deltaOf({ v: 200, bv: 130 }) - 0.3) < 1e-12);
  assert.equal(deltaOf({ v: 0, bv: 0 }), null, 'no volume: no side (no division by zero)');
  assert.equal(deltaOf({ v: 100, bv: 150 }), 1, 'bv > v (broken data): clamped');
  assert.equal(deltaOf({ v: 100, bv: NaN }), null);
  assert.equal(deltaOf(null), null);
});

test('M5 from official M1: whole groups of five add up exactly (open, high, low, close, volumes, trades); an incomplete group is left out', () => {
  const m1 = Array.from({ length: 23 }, (_, i) => ({ t: T0 + i * M1, o: 10 + i, h: 12 + i + (i % 3), l: 9 + i - (i % 2), c: 11 + i, v: 3 + i, bv: 1 + i / 2, n: 7 + i }));
  const m5 = m5FromM1(m1);
  assert.equal(m5.length, 4, 'four whole groups, the last three minutes are not a candle');
  for (const [k, b] of m5.entries()) {
    const g = m1.slice(5 * k, 5 * k + 5);
    assert.deepEqual(b, {
      t: T0 + k * M5, o: g[0].o, h: Math.max(...g.map((x) => x.h)), l: Math.min(...g.map((x) => x.l)), c: g[4].c,
      v: g.reduce((a, x) => a + x.v, 0), bv: g.reduce((a, x) => a + x.bv, 0), n: g.reduce((a, x) => a + x.n, 0),
    });
  }
  // a missing minute: its group is left out, the others stay
  const gap = m1.filter((_, i) => i !== 7);
  assert.deepEqual(m5FromM1(gap).map((b) => b.t), [T0, T0 + 2 * M5, T0 + 3 * M5]);
  // a group not starting on the five minutes (a first candle at :02) is not a candle
  assert.deepEqual(m5FromM1(m1.slice(2)).map((b) => b.t), [T0 + M5, T0 + 2 * M5, T0 + 3 * M5]);
  assert.deepEqual(m5FromM1(null), []);
  assert.equal(joinFlow([], T0), null);
});

/* ---------- the baseline: hour of day (UTC) × the level of the last 24 hours ---------- */

/** n M15 candles from t0, the volume 100 × (1 + hour / 10), × `late` for the last `lateN`. */
function m15Profile(n, { t0 = T0, late = 1, lateN = 0 } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const t = t0 + i * M15, hour = new Date(t).getUTCHours();
    return { t, o: 100, h: 101, l: 99, c: 100, v: 100 * (1 + hour / 10) * (i >= n - lateN ? late : 1), bv: 50, n: 10 };
  });
}

test('baseline: each hour\'s median over 7 days, times the level of the last 24 hours, from M15 candles before the quarter only', () => {
  const m15 = m15Profile(FLOW_PROFILE + 10);
  const q = m15[FLOW_PROFILE].t;
  const B = flowBaseline(m15, q);
  assert.ok(B);
  for (let h = 0; h < 24; h++) assert.ok(Math.abs(B.profile[h] - 100 * (1 + h / 10)) < 1e-9, `hour ${h}`);
  assert.ok(Math.abs(B.level - 1) < 1e-12);
  // twice as busy over the last day: level 2
  const busy = m15Profile(FLOW_PROFILE, { late: 2, lateN: FLOW_LEVEL });
  assert.ok(Math.abs(flowBaseline(busy, busy.at(-1).t + M15).level - 2) < 1e-12);
  // too few candles before the quarter, or the newest too old: unknown
  assert.equal(flowBaseline(m15, m15[FLOW_PROFILE - 1].t), null);
  assert.equal(flowBaseline(m15, m15.at(-1).t + 3 * M15), null);
  // later candles never change a quarter's baseline (no repainting)
  const more = m15.concat(m15Profile(50, { t0: m15.at(-1).t + M15, late: 5, lateN: 50 }));
  assert.deepEqual(flowBaseline(more, q), B);
  // expected volume: scaled to the candle's length, at its own hour
  const Bs = new FlowBaselines().update(m15), t = q + 2 * M5;
  const hour = new Date(t).getUTCHours();
  assert.ok(Math.abs(Bs.at(t, M5) - (100 * (1 + hour / 10)) / 3) < 1e-9);
  assert.ok(Math.abs(Bs.at(t, M1) - (100 * (1 + hour / 10)) / 15) < 1e-9);
  assert.ok(Number.isNaN(new FlowBaselines().update([]).at(t, M5)), 'no candles: unknown');
});

/* ---------- the M5 states ---------- */

test('states: a quiet market is MIXED FLOW, no side; three thin candles are THIN MARKET; too short a history is unknown', () => {
  assert.deepEqual(lastState(base()), { state: 'mixed', side: 0, stage: 'none', bounce: null });
  const thin = base().concat(Array.from({ length: 3 }, () => ({ o: 100, h: 100.5, l: 99.5, c: 100, v: 40, bv: 20, n: 10 })));
  assert.deepEqual(lastState(thin), { state: 'thin', side: 0, stage: 'none', bounce: null });
  const S = series(base(FLOW_MIN_CANDLES));
  assert.equal(flowState(S, FLOW_MIN_CANDLES - 2), null, 'fewer than FLOW_MIN_CANDLES');
  assert.ok(flowState(S, FLOW_MIN_CANDLES - 1));
  assert.equal(flowState(flowSeries(timed(base()), M5, () => NaN), 69), null, 'no baseline: unknown');
});

/** A quiet base, ten candles down on high volume with sellers aggressive, then a selling climax. */
function climax() {
  const b = base(), down = move(100, 10, -0.6, 150, 0.4), p = down.at(-1).c;
  return { bars: b.concat(down, [{ o: p, h: p + 0.1, l: p - 1.5, c: p - 1, v: 700, bv: 250, n: 900 }]), low: p - 1.5, at: b.length + down.length };
}
const after = (low, k, close = low + 0.8) => Array.from({ length: k }, () => ({ o: close, h: close + 0.2, l: low + 0.4, c: close, v: 100, bv: 50, n: 100 }));

test('states: HEAVY SELLING on the way down (developing, then confirmed), then SELLING CLIMAX: developing, pending, confirmed, fading, gone', () => {
  const { bars, low, at } = climax();
  const S = series(bars.concat(after(low, FLOW_FRESH + 1)));
  // the move down: three candles that moved over an ATR on high volume, sellers aggressive
  const heavy = [72, 73, 74].map((i) => flowState(S, i));
  assert.deepEqual(heavy[0], { state: 'heavy', side: -1, stage: 'dev', bounce: null });
  assert.deepEqual(heavy[1], { state: 'heavy', side: -1, stage: 'conf', bounce: null });
  const stages = [];
  for (let age = 0; age <= FLOW_FRESH; age++) {
    const s = flowState(S, at + age);
    assert.equal(s.state, 'climax', `age ${age}`);
    assert.equal(s.side, -1, 'sellers pushed: a selling climax');
    assert.deepEqual(s.bounce, { dir: 1, stage: s.stage }, 'it backs a bounce up');
    stages.push(s.stage);
  }
  assert.deepEqual(stages, ['dev', 'pend', 'conf', 'conf', 'fade', 'fade', 'fade']);
  assert.notEqual(flowState(S, at + FLOW_FRESH + 1).state, 'climax', 'gone after FLOW_FRESH candles');
});

test('states: a climax is invalidated by a close beyond its extreme (shown briefly, no bounce), then not shown', () => {
  const { bars, low, at } = climax();
  const beyond = { o: low + 0.2, h: low + 0.3, l: low - 0.5, c: low - 0.3, v: 120, bv: 50, n: 100 };
  const S = series(bars.concat([beyond], after(low - 0.5, 4, low)));
  assert.deepEqual(flowState(S, at + 1), { state: 'climax', side: -1, stage: 'void', bounce: null });
  assert.equal(flowState(S, at + 2).stage, 'void');
  assert.notEqual(flowState(S, at + 3).state, 'climax');
});

test('states: BUYERS ABSORBED: heavy taker buying at the end of a move up that hardly moved the price, the close low in its range', () => {
  const b = base(), up = move(100, 4, 0.4, 100), p = up.at(-1).c;
  const absorbed = { o: p, h: p + 0.3, l: p - 0.1, c: p, v: 300, bv: 230, n: 400 };
  const s = lastState(b.concat(up, [absorbed]));
  assert.deepEqual(s, { state: 'absorbed', side: 1, stage: 'dev', bounce: { dir: -1, stage: 'dev' } });
  // the same candle closing at its high: the buyers got through, not absorbed
  assert.notEqual(lastState(b.concat(up, [{ ...absorbed, c: p + 0.3 }])).state, 'absorbed');
  // too little volume for it
  assert.notEqual(lastState(b.concat(up, [{ ...absorbed, v: 150, bv: 115 }])).state, 'absorbed');
});

/** A quiet base, an impulse up on volume, then a pullback of three candles with volume pv and taker buy share pbuy. */
function pullback(pv, pbuy) {
  const b = base(), imp = move(100, 6, 0.8, 150, 0.6), pb = move(imp.at(-1).c, 3, -0.6, pv, pbuy);
  return b.concat(imp, pb);
}

test('states: LIGHT PULLBACK (little volume, sellers not aggressive) backs the trend; HEAVY PULLBACK (more volume than the impulse, sellers aggressive) does not', () => {
  assert.deepEqual(lastState(pullback(50, 0.5)), { state: 'light', side: 1, stage: 'dev', bounce: { dir: 1, stage: 'dev' } });
  assert.deepEqual(lastState(pullback(200, 0.2)), { state: 'heavyPull', side: 1, stage: 'dev', bounce: null });
  // neither clearly: no pullback state
  assert.ok(!['light', 'heavyPull'].includes(lastState(pullback(100, 0.5)).state));
});

test('states: BUYING RESUMES after the pullback: developing on its candle, confirmed when the next one goes on', () => {
  const bars = pullback(50, 0.5), p = bars.at(-1).c;
  const go = { o: p, h: p + 1, l: p - 0.1, c: p + 0.9, v: 150, bv: 100, n: 200 };
  assert.deepEqual(lastState(bars.concat([go])), { state: 'resumes', side: 1, stage: 'dev', bounce: { dir: 1, stage: 'dev' } });
  const on = { o: p + 0.9, h: p + 1.3, l: p + 0.8, c: p + 1.2, v: 100, bv: 50, n: 100 };
  assert.deepEqual(lastState(bars.concat([go, on])), { state: 'resumes', side: 1, stage: 'conf', bounce: { dir: 1, stage: 'conf' } });
  // without volume it is no resumption
  assert.notEqual(lastState(bars.concat([{ ...go, v: 60, bv: 40 }])).state, 'resumes');
});

test('states: SELLING FADES: a move down whose volume fell off; it backs a bounce up (developing)', () => {
  const b = base(), d1 = move(100, 3, -0.5, 200, 0.4), d2 = move(d1.at(-1).c, 3, -0.5, 80, 0.45);
  assert.deepEqual(lastState(b.concat(d1, d2)), { state: 'fades', side: -1, stage: 'dev', bounce: { dir: 1, stage: 'dev' } });
});

/* ---------- divergence ---------- */

/** Two swing lows (A at 72, B at 77, B lower), the taker buy share of the three candles after A `buy` (the rest even); two candles after B. */
function twoLows(buy) {
  const rows = [
    [100, 100.1, 99.2, 99.3], [99.3, 99.4, 98.5, 98.6], [98.6, 98.7, 98.0, 98.3], // 72: A
    [98.3, 99.0, 98.2, 98.9], [98.9, 99.6, 98.8, 99.5], [99.5, 99.7, 99.0, 99.1], [99.1, 99.2, 98.4, 98.5],
    [98.5, 98.6, 97.5, 97.8], // 77: B
    [97.8, 98.4, 97.7, 98.3], [98.3, 98.9, 98.2, 98.8],
  ];
  return base().concat(rows.map(([o, h, l, c], k) => ({ o, h, l, c, v: 100, bv: (k >= 3 && k <= 5 ? buy : 0.5) * 100, n: 100 })));
}

test('divergence: a lower low on net taker buying is bullish: developing before the swing is confirmed, confirmed with it, fresh for a while, gone after a close below', () => {
  const S = series(twoLows(0.7));
  assert.deepEqual(flowDivergence(S, 78), { kind: 'R', dir: 1, stage: 'dev' });
  assert.deepEqual(flowDivergence(S, 79), { kind: 'R', dir: 1, stage: 'conf' });
  // more selling than buying between the lows: the lower low is backed, no divergence
  assert.equal(flowDivergence(series(twoLows(0.3)), 79), null);
  // a little more buying than selling between them, under divDelta: none either (3 of the 5 candles: flow = 3 (2 buy − 1) / 5)
  assert.equal(flowDivergence(series(twoLows(0.5 + (5 / 6) * FLOW_RULES.divDelta - 0.01)), 79), null);
  assert.ok(flowDivergence(series(twoLows(0.5 + (5 / 6) * FLOW_RULES.divDelta + 0.01)), 79));
  // a close below the newer low after it was confirmed: the bullish one is not shown (what the highs make of it is theirs)
  const broken = twoLows(0.7).concat([{ o: 98.8, h: 98.9, l: 97.2, c: 97.3, v: 100, bv: 50, n: 100 }]);
  assert.notEqual(flowDivergence(series(broken), 80)?.dir, 1);
  // shown for RSI_FRESH candles after its confirmation, then gone
  const quiet = Array.from({ length: 8 }, () => ({ o: 98.8, h: 99, l: 98.6, c: 98.8, v: 100, bv: 50, n: 100 }));
  const Sq = series(twoLows(0.7).concat(quiet));
  assert.deepEqual(flowDivergence(Sq, 79 + 6), { kind: 'R', dir: 1, stage: 'conf' });
  assert.notEqual(flowDivergence(Sq, 79 + 7)?.dir, 1);
});

/** Two swing lows at 72 and 77: B's low `bLow` (its two candles after it not lower), the taker buy share of the three candles after A `buy`. */
function lowsAt(bLow, buy) {
  const rows = [
    [100, 100.1, 99.2, 99.3], [99.3, 99.4, 98.5, 98.6], [98.6, 98.7, 98.0, 98.3], // 72: A
    [98.3, 99.0, 98.2, 98.9], [98.9, 99.6, 98.8, 99.5], [99.5, 99.7, 99.0, 99.1], [99.1, 99.2, 98.4, 98.5],
    [98.5, 98.6, bLow, bLow + 0.3], // 77: B
    [bLow + 0.3, bLow + 0.9, bLow + 0.2, bLow + 0.8], [bLow + 0.8, bLow + 1.4, bLow + 0.7, bLow + 1.3],
  ];
  return base().concat(rows.map(([o, h, l, c], k) => ({ o, h: Math.max(h, o, c), l: Math.min(l, o, c), c, v: 100, bv: (k >= 3 && k <= 5 ? buy : 0.5) * 100, n: 100 })));
}
/** The same market upside down (around 100), buyers and sellers swapped: lows become highs. */
const mirror = (bars) => bars.map((b) => ({ ...b, o: 200 - b.o, c: 200 - b.c, h: 200 - b.l, l: 200 - b.h, bv: b.v - b.bv }));

test('divergence: all four kinds: regular and hidden, bullish and bearish', () => {
  // lows: lower low on net buying (regular bullish), higher low on net selling (hidden bullish)
  assert.deepEqual(flowDivergence(series(lowsAt(97.5, 0.7)), 79), { kind: 'R', dir: 1, stage: 'conf' });
  assert.deepEqual(flowDivergence(series(lowsAt(98.3, 0.3)), 79), { kind: 'H', dir: 1, stage: 'conf' });
  // highs, the same upside down: higher high on net selling (regular bearish), lower high on net buying (hidden bearish)
  assert.deepEqual(flowDivergence(series(mirror(lowsAt(97.5, 0.7))), 79), { kind: 'R', dir: -1, stage: 'conf' });
  assert.deepEqual(flowDivergence(series(mirror(lowsAt(98.3, 0.3))), 79), { kind: 'H', dir: -1, stage: 'conf' });
  // the flow backs the swing: none
  assert.equal(flowDivergence(series(lowsAt(98.3, 0.7)), 79), null, 'a higher low on buying is just a trend');
  assert.equal(flowDivergence(series(lowsAt(97.5, 0.3)), 79), null);
});

test('divergence: noise left out: a bounce between the swings under 0.8 ATR, swings at the same price', () => {
  assert.ok(flowDivergence(series(lowsAt(97.5, 0.7)), 79));
  // the candles from the first low to the second kept under 98.5: a bounce of 0.5, the ATR about 0.8 by then
  const small = lowsAt(97.5, 0.7).map((b, i) => (i >= 72 && i <= 77 ? { ...b, o: Math.min(b.o, 98.45), c: Math.min(b.c, 98.45), h: Math.min(b.h, 98.5), l: Math.min(b.l, 98.3) } : b));
  assert.equal(flowDivergence(series(small), 79), null, 'the bounce between them too small');
  assert.equal(flowDivergence(series(lowsAt(98.0, 0.7)), 79), null, 'the same low: neither beyond nor inside');
});

test('push: grows (+1) or shrinks (−1) against the median of the three candles before, by 0.05 or more; a flip is a new push growing', () => {
  const withDeltas = (ds) => series(base(60).concat(ds.map((d) => ({ o: 100, h: 100.5, l: 99.5, c: 100, v: 100, bv: 50 * (1 + d), n: 100 }))));
  const last = (ds) => { const S = withDeltas(ds); return pushTrend(S, S.bars.length - 1); };
  assert.equal(last([0.1, 0.1, 0.1, 0.4]), 1);
  assert.equal(last([0.4, 0.4, 0.4, 0.1]), -1);
  assert.equal(last([0.3, 0.3, 0.3, 0.32]), 0, 'within 0.05: neither');
  assert.equal(last([-0.3, -0.3, -0.3, -0.5]), 1, 'sellers pushing harder');
  assert.equal(last([0.3, 0.3, 0.3, -0.3]), 1, 'buyers to sellers: the sellers\' push grew');
  assert.equal(last([0.3, 0.3, 0.3, 0.01]), 0, 'no side now');
});

/* ---------- no repainting ---------- */

/** A seeded random market of n M5 candles with volume and taker buying of its own. */
function randomM5(n, seed = 7) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let p = 100;
  return Array.from({ length: n }, () => {
    const o = p, c = o + (rnd() - 0.5) * 2;
    p = c;
    const v = 30 + 300 * rnd() ** 3;
    return { o, c, h: Math.max(o, c) + rnd() * 0.6, l: Math.min(o, c) - rnd() * 0.6, v, bv: v * (0.2 + 0.6 * rnd()), n: 50 };
  });
}

test('no repainting: a candle\'s state, push and divergence come from it and the candles before it only (the same with or without later candles)', () => {
  const bars = timed(randomM5(400));
  const expected = (t, ms) => (100 * ms) / M5;
  const full = flowSeries(bars, M5, expected);
  const seen = new Set();
  for (let i = FLOW_MIN_CANDLES; i < bars.length; i += 3) {
    const cut = flowSeries(bars.slice(0, i + 1), M5, expected);
    assert.deepEqual(flowState(full, i), flowState(cut, i), `state at ${i}`);
    assert.deepEqual(flowDivergence(full, i), flowDivergence(cut, i), `divergence at ${i}`);
    assert.equal(pushTrend(full, i), pushTrend(cut, i));
    seen.add(flowState(full, i).state);
  }
  assert.ok(seen.size >= 4, [...seen].join());
});

/* ---------- the history from M1 and M15, and the picture's values ---------- */

/** Official-like M1 candles for `days` days up to `end` (exclusive), busier at some hours; M15 made of them. */
function market(days = 10.5, end = Date.UTC(2026, 11, 10, 12), seed = 3) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = Math.round((days * 86_400_000) / M1), m1 = [];
  let p = 90_000;
  for (let i = 0; i < n; i++) {
    const t = end - (n - i) * M1, hour = new Date(t).getUTCHours();
    const o = p, c = o + (rnd() - 0.5) * 60;
    p = c;
    const v = (5 + 10 * rnd()) * (1 + Math.sin((hour / 24) * 2 * Math.PI) * 0.6);
    m1.push({ t, o, c, h: Math.max(o, c) + rnd() * 20, l: Math.min(o, c) - rnd() * 20, v, bv: v * (0.3 + 0.4 * rnd()), n: Math.round(v * 20) });
  }
  const m15 = [];
  for (let i = 0; i + 15 <= m1.length; i += 15) m15.push(joinFlow(m1.slice(i, i + 15), m1[i].t));
  return { m1, m15, end };
}
const KEPT = 999;

test('history: from the last 999 official M1 and M15 candles (what the structure feed keeps): the newest M5, its RVOL against its hour, delta, state; M1 and M15 the same', () => {
  const { m1, m15, end } = market();
  const H = flowHistory({ m1: m1.slice(-KEPT), m15: m15.slice(-KEPT) });
  assert.ok(H);
  assert.equal(H.t, end - M5, 'the newest whole M5 candle');
  const last5 = m1.slice(-5), v5 = last5.reduce((a, b) => a + b.v, 0);
  assert.ok(Math.abs(H.M5.rv - v5 / H.expected(end - M5, M5)) < 1e-9);
  assert.ok(H.M5.rv > 0.2 && H.M5.rv < 5, `${H.M5.rv}`);
  assert.equal(typeof H.M5.state.state, 'string');
  assert.equal(H.M1.t, end - M1);
  assert.equal(H.M15.t, end - M15);
  // the same candles give the same values (a reload shows the same)
  const again = flowHistory({ m1: m1.slice(-KEPT), m15: m15.slice(-KEPT) });
  assert.deepEqual({ ...again, expected: null }, { ...H, expected: null });
  // no baseline (too few M15 candles): unknown
  assert.equal(flowHistory({ m1: m1.slice(-KEPT), m15: m15.slice(-100) }), null);
  assert.equal(flowHistory({ m1: [], m15: m15.slice(-KEPT) }), null);
});

test('history: computed once per candle, quickly (well under a frame)', () => {
  const { m1, m15 } = market();
  const a = m1.slice(-KEPT), b = m15.slice(-KEPT);
  flowHistory({ m1: a, m15: b });
  const t0 = performance.now(), runs = 10;
  for (let k = 0; k < runs; k++) flowHistory({ m1: a, m15: b });
  const ms = (performance.now() - t0) / runs;
  assert.ok(ms < 100, `${ms.toFixed(1)} ms`);
});

test('the picture\'s values: whole numbers and known words only; the running candle\'s pace marked live; an old M1 or M15 unknown', () => {
  const { m1, m15 } = market();
  const H = flowHistory({ m1: m1.slice(-KEPT), m15: m15.slice(-KEPT) });
  const m = flowModel(H);
  assert.deepEqual(Object.keys(m), ['m5', 'M5', 'M1', 'M15']);
  assert.ok(Number.isInteger(m.M5.r) && m.M5.r === Math.round(H.M5.rv * 10));
  assert.ok(Number.isInteger(m.M5.d) && Math.abs(m.M5.d) <= 20);
  assert.equal(m.M5.live, false);
  assert.ok([-1, 0, 1].includes(m.M5.trend));
  assert.ok(Number.isInteger(m.M1.d) && Number.isInteger(m.M15.d));
  const live = flowModel(H, { pace: 2.345 });
  assert.equal(live.M5.r, 23);
  assert.equal(live.M5.live, true);
  assert.deepEqual(flowModel(H, { fresh: { M1: false, M15: true } }).M1, null);
  assert.deepEqual(flowModel(H, { fresh: { M1: true, M15: false } }).M15, null);
  assert.equal(flowModel(null), null);
  // RVOL caps at 99.9, delta at ±1 (20 steps)
  const big = { ...H, M5: { ...H.M5, rv: 1e6, d: -1 } };
  assert.equal(flowModel(big).M5.r, 999);
  assert.equal(flowModel(big).M5.d, -20);
});

test('pace: the running candle\'s volume so far against its share of the expected; unknown in its first 12 %', () => {
  assert.equal(flowPace(30, 100, 0.5), 0.6);
  assert.equal(flowPace(5, 100, FLOW_PACE_FROM - 0.01), null);
  assert.ok(flowPace(5, 100, FLOW_PACE_FROM) > 0);
  assert.equal(flowPace(0, 100, 0.5), 0, 'no trade yet: 0, not unknown');
  assert.equal(flowPace(10, NaN, 0.5), null);
  assert.equal(flowPace(10, 0, 0.5), null);
});

test('baselines over a long run: each quarter computed once, the old ones forgotten (memory stays bounded)', () => {
  const m15 = m15Profile(FLOW_PROFILE + 1200), B = new FlowBaselines(400);
  let computed = 0;
  for (let end = FLOW_PROFILE + 1; end <= m15.length; end += 1) {
    const kept = m15.slice(Math.max(0, end - 999), end), q = kept.at(-1).t + M15;
    B.update(kept);
    const had = B.memo.has(q);
    B.at(q, M5); B.at(q + M5, M5);
    if (!had && B.memo.has(q)) computed++;
    assert.ok(B.memo.size <= 402, `${B.memo.size}`);
  }
  assert.equal(computed, m15.length - FLOW_PROFILE, 'once a quarter');
});

/* ---------- the feed: reads the structure feed's candles and the kept seconds, asks for nothing ---------- */

/** The structure feed's kept candles, as src/data/structureFeed.js has them. */
const structuresOf = (m1, m15) => ({ state: { M1: { candles: m1, last: m1.at(-1)?.t ?? null }, M15: { candles: m15, last: m15.at(-1)?.t ?? null } } });
/** Kept seconds (src/store/secondStore.js bars): one bar a second from `from` to `to`, volume v each; the gets counted. */
function secondsOf(from, to, v = 1) {
  const map = new Map();
  for (let t = from; t < to; t += 1000) map.set(t, { t, o: 1, h: 1, l: 1, c: 1, v, bv: v / 2, n: 1 });
  let gets = 0;
  const bars = { get: (t) => { gets++; return map.get(t); }, has: (t) => map.has(t), set: (t, b) => map.set(t, b), delete: (t) => map.delete(t) };
  return { bars, map, gets: () => gets };
}

test('feed: the model from the kept candles; the history computed once per new candle; nothing until the candles are there', () => {
  const { m1, m15, end } = market();
  const structures = structuresOf(m1.slice(-KEPT), m15.slice(-KEPT));
  const feed = new VolumeFeed({ structures, seconds: secondsOf(end, end) });
  const m = feed.value({ now: end + 10_000 });
  assert.ok(m && m.m5 && Number.isInteger(m.M5.r));
  const H = feed.cache.H;
  feed.value({ now: end + 20_000 });
  assert.equal(feed.cache.H, H, 'no new candle: not computed again');
  assert.equal(new VolumeFeed({ structures: { state: {} }, seconds: null }).value({ now: end }), null);
  assert.equal(new VolumeFeed({ structures: structuresOf([], []), seconds: null }).value({ now: end }), null);
  assert.equal(feed.value({}), null, 'no clock: unknown');
});

test('feed: old candles are unknown: M5 more than two candles behind, M1 or M15 more than two of theirs', () => {
  const { m1, m15, end } = market();
  const feed = new VolumeFeed({ structures: structuresOf(m1.slice(-KEPT), m15.slice(-KEPT)), seconds: null });
  assert.ok(feed.value({ now: end + 2 * M5 - 1 }), 'one candle behind (the feed asks 1.5 s after a close)');
  assert.equal(feed.value({ now: end + 2 * M5 }), null, 'two behind: unknown');
  const m = feed.value({ now: end + 2 * M1 + 1000 });
  assert.equal(m.M1, null, 'M1 three minutes old');
  assert.ok(m.M15, 'M15 still fresh');
});

test('feed: the running candle\'s pace is added up a second at a time, each second once; a hole in the seconds makes it unknown until filled', () => {
  const { m1, m15, end } = market();
  const open = end; // the running M5 candle opens where the history ends
  const sec = secondsOf(open, open + 200_000, 2);
  const feed = new VolumeFeed({ structures: structuresOf(m1.slice(-KEPT), m15.slice(-KEPT)), seconds: sec });
  // too early in the candle: the last finished candle's RVOL, not live
  const early = feed.value({ now: open + 20_000 });
  assert.equal(early.M5.live, false);
  // 150 s in: 150 seconds of volume 2 against half the expected
  const H = feed.cache.H, want = 300 / (H.expected(open, M5) * 0.5);
  let m = feed.value({ now: open + 150_000 });
  assert.equal(m.M5.live, true);
  assert.equal(m.M5.r, Math.round(want * 10));
  assert.equal(feed.running.v, 300);
  // the next frame adds only the new seconds: no second is read again
  const before = sec.gets();
  feed.value({ now: open + 150_500 });
  feed.value({ now: open + 151_000 });
  assert.ok(sec.gets() - before <= 3, `${sec.gets() - before} reads for one new second`);
  // a hole at 180 s: up to FLOW_SECONDS_LAG_MS behind it still known, then unknown
  sec.map.delete(open + 180_000);
  assert.equal(feed.value({ now: open + 180_000 + FLOW_SECONDS_LAG_MS }).M5.live, true);
  m = feed.value({ now: open + 180_000 + FLOW_SECONDS_LAG_MS + 1000 });
  assert.equal(m.M5.live, false, 'a hole: unknown pace, the finished candle shown');
  assert.equal(m.M5.r, Math.round(H.M5.rv * 10));
  // filled (downloaded): the sum carries on from the hole
  sec.map.set(open + 180_000, { t: open + 180_000, o: 1, h: 1, l: 1, c: 1, v: 2, bv: 1, n: 1 });
  m = feed.value({ now: open + 190_000 });
  assert.equal(m.M5.live, true);
  assert.equal(feed.running.v, 380);
  // a new candle starts from nothing
  feed.value({ now: open + M5 + 100_000 });
  assert.equal(feed.running.open, open + M5);
});

test('feed: quiet and known-empty seconds add nothing; it reads the real kept-seconds store', async () => {
  const { m1, m15, end } = market();
  const store = new SecondStore(Promise.resolve({ secondsFrom: async () => [], putSeconds: async () => {}, deleteSecondsBefore: async () => {} }), async () => []);
  for (let k = 0; k < 120; k++) {
    const t = end + k * 1000;
    store.bars.set(t, k % 10 === 0 ? { t, empty: true } : k % 2 ? { t, o: 1, h: 1, l: 1, c: 1, v: 0, bv: 0, n: 0 } : { t, o: 1, h: 1, l: 1, c: 1, v: 3, bv: 2, n: 4 });
  }
  const feed = new VolumeFeed({ structures: structuresOf(m1.slice(-KEPT), m15.slice(-KEPT)), seconds: store });
  feed.value({ now: end + 120_000 });
  assert.equal(feed.running.to, end + 120_000);
  assert.equal(feed.running.v, 3 * 48, 'only the seconds with trades');
});

test('boundaries: the volume engine makes no request and reads the other engines only; no price level anywhere in it', () => {
  const src = ['../src/analyzers/volume.js', '../src/data/volumeFeed.js'].map((p) => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB', 'setInterval', 'setTimeout']) {
    assert.ok(!src.includes(word), `no ${word}`);
  }
  const imports = [...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [
    ['./range.js', 'atrSeries'],
    ['./rsi.js', 'RSI_PIVOT, RSI_DIV, RSI_FRESH'],
    ['../analyzers/volume.js', 'FlowBaselines, FLOW_MS, flowHistory, flowModel, flowPace'],
    ['../core/utils.js', 'candleStart'],
  ], 'the ATR and the RSI engine\'s swing rules (constants, not its values); nothing else');
  for (const word of ['support', 'resistance', 'liquidity', 'fibonacci', 'pivotPoint', 'orderBlock', 'poc', 'demand', 'supply', 'vwap', 'probability']) {
    assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), `no ${word} in the code`);
  }
});
