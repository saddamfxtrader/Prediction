import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FLOW_MS, FLOW_SPAN, FLOW_CUTS, FLOW_FROM, FLOW_READ, FLOW_FIVES, FLOW_FIFTEENS, flowNormals, m5FromM1, flowForces, flowNormalAt, flowMemories,
  flowHistory, flowPace, flowModel,
} from '../src/analyzers/volume.js';
import { rsiHistory, pullbackHistory, rsiModel, shownAt } from '../src/analyzers/rsi.js';
import { VolumeFeed, FLOW_SECONDS_LAG_MS, FLOW_FUTURES_MS } from '../src/data/volumeFeed.js';
import { SecondStore } from '../src/store/secondStore.js';

/*
 * The volume engine FLOW (src/analyzers/volume.js): what is normal for the hour, the two sides' forces, the parts of the RSI engine's
 * setup and their words, no repainting, the picture's values; and its data (src/data/volumeFeed.js), read from what the page already
 * has, with the futures' volumes or without them. On made-up markets. (The futures' own feed: futuresFeed.test.js.)
 */

const { M1, M5, M15 } = FLOW_MS;
const T0 = Date.UTC(2026, 10, 2);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} for ${b}`);

test('M5 from official M1: whole groups of five add up exactly (open, high, low, close, volumes); an incomplete group is left out', () => {
  const m1 = Array.from({ length: 23 }, (_, i) => ({ t: T0 + i * M1, o: 10 + i, h: 12 + i + (i % 3), l: 9 + i - (i % 2), c: 11 + i, v: 3 + i, bv: 1 + i / 2 }));
  const m5 = m5FromM1(m1);
  assert.equal(m5.length, 4, 'four whole groups, the last three minutes are not a candle');
  for (const [k, b] of m5.entries()) {
    const g = m1.slice(5 * k, 5 * k + 5);
    assert.deepEqual(b, {
      t: T0 + k * M5, o: g[0].o, h: Math.max(...g.map((x) => x.h)), l: Math.min(...g.map((x) => x.l)), c: g[4].c, v: g.reduce((a, x) => a + x.v, 0), bv: g.reduce((a, x) => a + x.bv, 0),
    });
  }
  // a missing minute: its group is left out, the others stay
  assert.deepEqual(m5FromM1(m1.filter((_, i) => i !== 7)).map((b) => b.t), [T0, T0 + 2 * M5, T0 + 3 * M5]);
  // a group not starting on the five minutes (a first candle at :02) is not a candle
  assert.deepEqual(m5FromM1(m1.slice(2)).map((b) => b.t), [T0 + M5, T0 + 2 * M5, T0 + 3 * M5]);
  assert.deepEqual(m5FromM1([]), []);
});

/* ---------- what is normal: the hour of the day × the level of the last 8 hours ---------- */

/** n M15 candles up to `end`, the volume at(t). */
const fifteens = (n, end, at) => Array.from({ length: n }, (_, i) => { const t = end - (n - i) * M15, v = at(t); return { t, o: 100, h: 101, l: 99, c: 100, v, bv: v / 2 }; });
const hourly = (t) => 100 * (1 + new Date(t).getUTCHours() / 10);

test('normal: each hour\'s own volume, times how far the last 8 hours were from theirs; from the candles before it only; unknown with too few', () => {
  assert.equal(FLOW_FIFTEENS, FLOW_SPAN.week + FLOW_SPAN.level);
  const list = fifteens(FLOW_FIFTEENS + 200, T0, hourly), x = flowNormals(list);
  assert.ok(x.slice(0, FLOW_FIFTEENS).every(Number.isNaN), 'not known before 7 days and 8 hours of candles stand before it');
  for (let j = FLOW_FIFTEENS; j < list.length; j += 7) near(Math.exp(x[j]), hourly(list[j].t), 1e-6);
  // the last 8 hours at three times their usual: the normal is close to three times the hour's (each quarter hour is held against those before it, some of them loud already)
  const loud = fifteens(FLOW_FIFTEENS + 200, T0, (t) => hourly(t) * (t >= T0 - 32 * M15 ? 3 : 1)), y = flowNormals([...loud, { t: T0, v: 0 }]);
  assert.ok(Math.exp(y.at(-1)) / hourly(T0) > 2.7 && Math.exp(y.at(-1)) / hourly(T0) < 3, `${Math.exp(y.at(-1)) / hourly(T0)}`);
  // the candle's own volume, and those after it, change nothing
  const cut = flowNormals(list.slice(0, 800)), odd = flowNormals(list.map((b, j) => (j >= 799 ? { ...b, v: 1e6 } : b)));
  assert.equal(cut[799], x[799]);
  assert.equal(odd[799], x[799]);
  // where the list starts changes nothing, to the last digit (the app keeps 999 candles)
  const late = flowNormals(list.slice(100));
  for (let j = FLOW_FIFTEENS + 100; j < list.length; j++) assert.equal(late[j - 100], x[j]);
  // a candle nobody traded in does not make it unknown
  assert.ok(Number.isFinite(flowNormals(list.map((b, j) => (j === 750 ? { ...b, v: 0 } : b))).at(-1)));
});

test('force: a side\'s takers against what is normal for one side at that hour: 1 = normal; unknown without the normal', () => {
  const m15 = fifteens(FLOW_FIFTEENS + 4, T0, () => 300), five = [[100, 50], [200, 200], [50, 10], [0, 0]].map(([v, bv], i) => ({ t: T0 - 6 * M5 + i * M5, o: 1, h: 2, l: 0, c: 1, v, bv }));
  const F = flowForces(five, m15);
  assert.deepEqual(F.map((f) => [f.all, f.buy, f.sell].map((x) => Math.round(1e6 * x) / 1e6)), [[1, 1, 1], [2, 4, 0], [0.5, 0.2, 0.8], [0, 0, 0]]);
  // the running quarter hour's normal comes from the M15 candles before it; one more behind: not known
  const next = (t) => flowForces([{ ...five[0], t }], m15)[0].all;
  near(next(T0 + M5), 1);
  assert.ok(Number.isNaN(next(T0 + M15)));
  assert.ok(Number.isNaN(flowForces(five, m15.slice(-FLOW_FIFTEENS + 2))[0].all), 'too few M15 candles');
  near(flowNormalAt(m15, T0), 100);
  assert.equal(flowNormalAt(m15, T0 + M15), null);
  assert.equal(flowNormalAt(m15.slice(10), T0), null);
});

/* ---------- a made-up setup: the RSI engine's closes given, a normal volume of 100 for an M5 candle ---------- */

/**
 * Closes one after another: [how many, the price's step, volume, the buyers' share, the RSI row's state, the side (0 none)]. Before them
 * enough quiet ones without a side. → { bars, rows, m1, m15, P, H(cut, futures): the history when `cut` closes were there }
 */
function scene(parts, { dir = 1, waiting = 0 } = {}) {
  const bars = [], rows = [];
  let p = 100;
  const add = (step, v, share, state, side, more) => {
    const o = p, c = o + dir * step, t = T0 + bars.length * M5, buy = dir > 0 ? share : 1 - share;
    p = c;
    bars.push({ t, o, c, h: Math.max(o, c) + 0.1, l: Math.min(o, c) - 0.1, v, bv: v * buy });
    rows.push({ t, state, dir: state === 'none' ? 0 : dir * side, side: dir * side, E: dir * side, depth: 1, reason: null, score: null, ...more });
  };
  for (let k = 0; k < FLOW_FIVES; k++) add(k % 2 ? 0.01 : -0.01, 100, 0.5, 'none', 0);
  if (dir > 0) bars.at(-1).l -= 0.5; else bars.at(-1).h += 0.5; // the leg's far end
  for (const [n, step, v, share, state, side = 1, more = {}] of parts) for (let k = 0; k < n; k++) add(step, v, share, state, side, more);
  const m1 = bars.flatMap((b) => [0, 1, 2, 3, 4].map((k) => ({ t: b.t + k * M1, o: k ? b.c : b.o, h: b.h, l: b.l, c: b.c, v: b.v / 5, bv: b.bv / 5 })));
  const end = Math.ceil((bars.at(-1).t + M5) / M15) * M15, m15 = fifteens(900, end, () => 300);
  const H = (cut = bars.length, futures = null, src = m1) => flowHistory({ m1: src.filter((b) => b.t < T0 + cut * M5), m15: m15.filter((b) => b.t + M15 <= T0 + cut * M5), P: { H: { bars: bars.slice(0, cut) }, rows: rows.slice(0, cut), waiting }, futures });
  return { bars, rows, m1, m15, H };
}
/** The RSI line's model of a close, as rsiModel makes it (only what FLOW reads). */
const lineOf = (rows, more = {}) => { const s = shownAt(rows); return { state: s.state, dir: s.dir, ago: s.ago, dev: false, ...more }; };
const says = (S, more) => flowModel(S.H(), lineOf(S.rows, more));
const PUSH = [6, 1, 150, 0.8, 'waiting']; // your side 2.4, the other 0.6

test('push: your side\'s force in the leg up to the best price: heavy, normal or light', () => {
  const at = (v, share) => says(scene([[6, 1, v, share, 'waiting']]));
  assert.deepEqual(at(150, 0.8), { kind: 'push', word: 'heavy', src: 'spot', dir: 1, dev: false, ago: 0, wait: null, push: [24, 6], dip: null, back: null, now: null });
  assert.equal(at(100, 0.7).word, 'normal');
  assert.equal(at(80, 0.5).word, 'light');
  assert.deepEqual([at(100, 0.99).word, at(50, 0.99).word], ['normal', 'light'], `the words change at ${FLOW_CUTS.push}`);
  // a sell setup is its mirror: the sellers' force
  const S = says(scene([[6, 1, 150, 0.8, 'waiting']], { dir: -1 }));
  assert.deepEqual([S.word, S.dir, S.push], ['heavy', -1, [24, 6]]);
});

test('dip: the other side\'s force against your side\'s in the push: weak, even, strong; held: strong, and the price hardly gave way; asleep: the whole market is', () => {
  const at = (n, step, v, share) => says(scene([PUSH, [n, step, v, share, 'pullback']]));
  assert.deepEqual(at(3, -0.5, 75, 0.3), { kind: 'dip', word: 'weak', src: 'spot', dir: 1, dev: false, ago: 0, wait: null, push: [24, 6], dip: [5, 11], back: null, now: null }, '1.05 against 2.4');
  assert.equal(at(3, -0.5, 150, 0.3).word, 'even', '2.1 against 2.4');
  assert.equal(at(3, -2, 250, 0.3).word, 'strong', '3.5 against 2.4, and the price goes as easily');
  assert.equal(at(3, -0.05, 250, 0.3).word, 'held', 'as strong, the price hardly gave way');
  // the RSI line's setup is of that dip: the same is said of it, on its close and while it stays
  const dip = [PUSH, [3, -0.5, 75, 0.3, 'pullback']], close = [1, 0.3, 120, 0.75], as = (state, more) => says(scene([...dip, [...close, state, 1, more ?? {}]]));
  assert.deepEqual(as('setup'), as('pullback'));
  assert.deepEqual([as('setup').kind, as('setup').word], ['dip', 'weak']);
  // weak against the push, in a market that sleeps for an hour
  assert.equal(says(scene([[6, 1, 40, 0.9, 'waiting'], [12, -0.05, 40, 0.5, 'pullback']])).word, 'asleep');
});

test('back: the candle that closed your way: strong when your takers outdo the other side\'s of the dip, quiet when the takers went the other way, light', () => {
  const dip = [3, -0.5, 75, 0.3, 'pullback'], at = (v, share) => says(scene([PUSH, dip, [1, 0.6, v, share, 'entry']]));
  assert.deepEqual(at(120, 0.75), { kind: 'back', word: 'strong', src: 'spot', dir: 1, dev: false, ago: 0, wait: null, push: [24, 6], dip: [5, 11], back: [18, 6], now: null });
  assert.equal(at(80, 0.55).word, 'light', '0.88 against 1.05');
  assert.equal(at(300, 0.45).word, 'quiet', 'the price went your way while the takers sold');
  // before the entry such a candle is in the dip's reading, not in its force
  const m = says(scene([PUSH, dip, [1, 0.3, 120, 0.75, 'pullback']]));
  assert.deepEqual([m.kind, m.word, m.dip, m.back], ['dip', 'weak', [5, 11], [18, 6]]);
});

test('now: after an entry your side\'s force in the last three closes: less than half of the push\'s, than the other side\'s, or than 0.75 of normal: less; else on; the entry stays for three closes', () => {
  const after = (n, v, share, state = 'running') => scene([PUSH, [3, -0.5, 75, 0.3, 'pullback'], [1, 0.6, 120, 0.75, 'entry'], [n, 0.2, v, share, state]]);
  for (const k of [1, 2, 3]) {
    const m = says(after(k, 150, 0.8));
    assert.deepEqual([m.kind, m.word, m.ago, m.back], ['back', 'strong', k, [18, 6]], `${k} closes after the entry: its own return`);
  }
  assert.deepEqual(says(after(4, 150, 0.8)), { kind: 'now', word: 'on', src: 'spot', dir: 1, dev: false, ago: 0, wait: null, push: [24, 6], dip: [5, 11], back: [18, 6], now: [24, 6] }, 'the dip and the return as they were at the entry');
  assert.equal(says(after(5, 70, 0.8)).word, 'less', '1.12: under half of 2.4');
  assert.equal(says(after(5, 150, 0.45)).word, 'less', '1.35 against the other side\'s 1.65');
  assert.equal(says(scene([[6, 1, 60, 0.9, 'waiting'], [3, -0.3, 50, 0.3, 'pullback'], [1, 0.6, 60, 0.9, 'entry'], [5, 0.1, 40, 0.9, 'running']])).word, 'less', '0.72 of normal');
  assert.equal(says(after(2, 150, 0.8, 'weak')).kind, 'now', 'a weak momentum: the RSI line leaves its entry, so does this one');
});

test('no side, or a setup that is over: only how busy the market is, and never a side; what it has said of a setup is not carried on', () => {
  const at = (v) => says(scene([[12, 0.1, v, 0.9, 'none', 0]]));
  assert.deepEqual(at(100), { kind: 'market', word: 'normal', src: 'spot', dir: 0, dev: false, ago: 0, wait: null, push: null, dip: null, back: null, now: null });
  assert.equal(at(60).word, 'quiet');
  assert.equal(at(200).word, 'busy');
  const S = scene([PUSH, [3, -2, 200, 0.2, 'pullback'], [1, -3, 300, 0.1, 'cancelled', 1, { reason: 'deep' }]]);
  assert.deepEqual([says(S).kind, says(S).dir, says(S).dip], ['market', 0, null]);
});

test('waiting: a close whose M1 or M15 candle is not here yet says so, with the side; nothing said that could change; too long: no data', () => {
  const S = scene([PUSH, [3, -0.5, 75, 0.3, 'pullback']]), R = lineOf(S.rows), n = S.bars.length, late = (k) => S.H(n, null, S.m1.slice(0, -k));
  const blank = { word: null, src: 'spot', dev: false, ago: 0, push: null, dip: null, back: null, now: null };
  assert.deepEqual(flowModel(late(1), R), { ...blank, kind: 'wait', wait: 'M1', dir: 1 });
  assert.deepEqual(flowModel(late(5), R), { ...blank, kind: 'wait', wait: 'M1', dir: 1 });
  assert.equal(flowModel(late(6), R).kind, 'none', 'two closes behind');
  const H = S.H();
  assert.deepEqual(flowModel({ ...H, P: { ...H.P, waiting: 1 } }, R), { ...blank, kind: 'wait', wait: 'M15', dir: 1 });
  assert.equal(flowModel({ ...H, P: { ...H.P, waiting: 2 } }, R).kind, 'none');
  assert.deepEqual(flowModel({ ...H, late: 'FUT' }, R), { ...blank, kind: 'wait', wait: 'FUT', dir: 1 });
  for (const x of [null, undefined, {}]) assert.deepEqual(flowModel(x, R), { ...blank, kind: 'none', wait: null, dir: 0 });
  assert.equal(flowHistory({}), null);
  assert.equal(flowHistory({ m1: S.m1, m15: [], P: H.P }), null);
  assert.equal(flowHistory({ m1: [], m15: S.m15, P: H.P }), null);
});

test('an entry that waits for its close: the return so far, were the running candle to go on like this; too little of it: only that it begins; any other "if it closes" changes nothing', () => {
  const S = scene([PUSH, [3, -0.5, 75, 0.3, 'pullback']]), H = S.H(), R = { state: 'entry', dir: 1, ago: 0, dev: true }, run = (v, share, part) => flowPace([{ v: v * part, bv: v * share * part, share: part }]);
  near(H.next.normal, 100);
  assert.equal(H.next.open, S.bars.at(-1).t + M5);
  assert.deepEqual(flowModel(H, R, run(120, 0.75, 0.5)), { kind: 'back', word: 'strong', src: 'spot', dir: 1, dev: true, ago: 0, wait: null, push: [24, 6], dip: [5, 11], back: [18, 6], now: null });
  assert.equal(flowModel(H, R, run(80, 0.55, 0.5)).word, 'light');
  assert.equal(flowModel(H, R, run(200, 0.4, 0.5)).word, 'quiet');
  for (const x of [null, run(120, 0.75, FLOW_FROM - 0.01), run(0, 0.5, 0.5)]) assert.deepEqual([flowModel(H, R, x).word, flowModel(H, R, x).back], ['soon', null]);
  assert.equal(flowModel(H, R, run(120, 0.75, FLOW_FROM)).word, 'strong');
  // the RSI line's other words for the running candle ('cancelled', 'weak'): the last close's reading stays
  for (const state of ['cancelled', 'weak']) assert.deepEqual(flowModel(H, { state, dir: 1, ago: 0, dev: true }), flowModel(H, lineOf(S.rows)));
});

test('pace: one or both markets added up as if both stood at the lesser share; unknown while one of them is', () => {
  assert.deepEqual(flowPace([{ v: 30, bv: 20, share: 0.5 }]), { v: 30, bv: 20, share: 0.5 });
  const two = flowPace([{ v: 30, bv: 20, share: 0.5 }, { v: 80, bv: 40, share: 0.4 }]);
  near(two.v, 24 + 80); near(two.bv, 16 + 40); near(two.share, 0.4);
  assert.equal(flowPace([{ v: 1, bv: 1, share: 1.2 }]).share, 1);
  for (const x of [null, [], [null], [{ v: 30, bv: 20, share: 0.5 }, null], [{ v: 30, bv: 20, share: 0 }], [{ v: NaN, bv: 20, share: 0.5 }]]) assert.equal(flowPace(x), null);
});

test('with the futures: both markets\' volumes added up, against the normal of that very sum; a close whose futures candle is missing has no reading', () => {
  const S = scene([PUSH, [3, -0.5, 75, 0.3, 'pullback'], [1, 0.6, 120, 0.75, 'entry']]), n = S.bars.length;
  // the futures trade ten times the spot's volume always, but their takers buy in the dip and hardly in the return
  const five = new Map(S.bars.map((b, i) => [b.t, { v: 10 * b.v, bv: 10 * b.v * (i === n - 1 ? 0.55 : i >= n - 4 ? 0.6 : 0.8) }])), high = new Map(S.m15.map((b) => [b.t, { v: 10 * b.v, bv: 5 * b.v }]));
  const m = flowModel(S.H(n, { five, high }), lineOf(S.rows));
  assert.deepEqual([m.src, m.kind, m.word], ['both', 'back', 'strong']);
  // the normal is 1,100 (100 of spot, 1,000 of futures): the push 1.5 times it, 80 % of it bought in both markets
  assert.deepEqual(m.push, [24, 6]);
  assert.deepEqual(m.dip, [Math.round((10 * 2 * 0.75 * (0.3 + 10 * 0.6)) / 11), Math.round((10 * 2 * 0.75 * (0.7 + 10 * 0.4)) / 11)]);
  assert.deepEqual(m.back, [Math.round((10 * 2 * 1.2 * (0.75 + 10 * 0.55)) / 11), Math.round((10 * 2 * 1.2 * (0.25 + 10 * 0.45)) / 11)]);
  const less = new Map(five);
  less.delete(S.bars.at(-1).t);
  const H = S.H(n, { five: less, high });
  assert.equal(H.rows.at(-1), null);
  assert.ok(H.rows.at(-2));
});

/* ---------- on a market the RSI engine really judges ---------- */

/** M1 candles for `days` days up to `end`, in waves of a trend and its pullbacks, busier at some hours; M5 and M15 made of them. */
function market({ days = 11, end = Date.UTC(2026, 11, 10, 12), seed = 3 } = {}) {
  let s = seed, p = 90_000, way = 1, left = 0;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = Math.round((days * 86_400_000) / M1), m1 = [];
  for (let i = 0; i < n; i++) {
    if (!left--) { way = -way || 1; left = 300 + Math.floor(900 * rnd()); }
    const t = end - (n - i) * M1, hour = new Date(t).getUTCHours(), wave = Math.sin((i / 200) * 2 * Math.PI);
    const o = p, c = o + (rnd() - 0.5) * 40 + way * (8 + 16 * wave);
    p = c;
    const v = (5 + 10 * rnd()) * (1 + Math.sin((hour / 24) * 2 * Math.PI) * 0.6) * (1 + 0.5 * Math.abs(wave));
    m1.push({ t, o, c, h: Math.max(o, c) + rnd() * 12, l: Math.min(o, c) - rnd() * 12, v, bv: v * Math.min(0.95, Math.max(0.05, 0.5 + (c - o) / 120 + 0.2 * (rnd() - 0.5))) });
  }
  const join = (k) => Array.from({ length: Math.floor(n / k) }, (_, i) => { const g = m1.slice(i * k, i * k + k), sum = (f) => g.reduce((a, b) => a + b[f], 0); return { t: g[0].t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g.at(-1).c, v: sum('v'), bv: sum('bv') }; });
  return { m1, m5: join(5), m15: join(15), end };
}
const KEPT = 999, bare = ({ t, o, h, l, c }) => ({ t, o, h, l, c }), X = market();
/** What the page has when the close T0 of an M5 candle has come: T is the next candle's open time. */
function pageAt(T) {
  const i = X.m1.findIndex((b) => b.t >= T), m1 = X.m1.slice(Math.max(0, (i < 0 ? X.m1.length : i) - KEPT), i < 0 ? undefined : i), m15 = X.m15.filter((b) => b.t + M15 <= T).slice(-KEPT);
  return { m1, m15, P: pullbackHistory(rsiHistory(X.m5.filter((b) => b.t < T).slice(-600).map(bare), M5), m15.map(bare)) };
}

test('no repainting: a close\'s reading is the same whenever it is read, with the candles before it only; every part of a setup is met', () => {
  const kept = new Map(), kinds = new Set();
  let same = 0;
  for (let T = X.end - 219 * M5; T <= X.end; T += M5) {
    const { m1, m15, P } = pageAt(T), H = flowHistory({ m1, m15, P });
    assert.equal(H.t, T - M5);
    assert.equal(H.rows.length, FLOW_READ);
    for (const r of H.rows) {
      const want = JSON.stringify(r), was = kept.get(r.t);
      if (was) { assert.equal(want, was, new Date(r.t).toISOString()); same++; } else kept.set(r.t, want);
    }
    const m = flowModel(H, rsiModel(P));
    kinds.add(`${m.kind}`);
    assert.ok(!m.dir || m.dir === P.rows.at(-1).dir, 'never a side of its own');
  }
  assert.equal(same, 219 * (FLOW_READ - 1));
  assert.deepEqual([...kinds].sort(), ['back', 'dip', 'market', 'now', 'push']);
});

test('the memory a close was judged with is the RSI engine\'s own: the same best price, the same side, at every close', () => {
  const T = X.end, bars = X.m5.slice(-999).map(bare), m15 = X.m15.slice(-KEPT).map(bare), rows = pullbackHistory(rsiHistory(bars, M5), m15).rows, mem = flowMemories(bars, rows);
  let seen = 0;
  for (let i = 700; i < bars.length - 1; i += 2) {
    const { ctx } = pullbackHistory(rsiHistory(bars.slice(0, i + 1), M5), m15.filter((b) => b.t + M15 <= bars[i].t + M5)).next, m = mem[i + 1], r = rows[i + 1];
    // the next close is judged with it, unless its side is over there: then with a new one of its own, or none
    if (ctx && m && m.x !== i + 1) { assert.deepEqual([m.dir, m.x], [ctx.dir, ctx.x], `${i}`); seen++; } else if (ctx) assert.ok(r.E !== ctx.dir || r.side === -ctx.dir || r.depth > 4 || i + 1 - ctx.x > 24, `${i}`);
  }
  assert.ok(seen > 60, `${seen}`);
  assert.equal(T, bars.at(-1).t + M5);
});

test('the picture\'s values: whole numbers and known words only; the history quickly made (well under a frame)', () => {
  const { m1, m15, P } = pageAt(X.end);
  flowHistory({ m1, m15, P });
  const t0 = performance.now(), runs = 10;
  for (let k = 0; k < runs; k++) flowHistory({ m1, m15, P });
  const ms = (performance.now() - t0) / runs;
  assert.ok(ms < 100, `${ms.toFixed(1)} ms`);
  for (let T = X.end - 60 * M5; T <= X.end; T += 3 * M5) {
    const p = pageAt(T), m = flowModel(flowHistory(p), rsiModel(p.P));
    assert.deepEqual(Object.keys(m), ['kind', 'word', 'src', 'dir', 'dev', 'ago', 'wait', 'push', 'dip', 'back', 'now']);
    for (const k of ['push', 'dip', 'back', 'now']) assert.ok(m[k] === null || (m[k].length === 2 && m[k].every((x) => Number.isInteger(x) && x >= 0 && x <= 999)), k);
    assert.ok([-1, 0, 1].includes(m.dir) && Number.isInteger(m.ago) && typeof m.dev === 'boolean');
  }
});

/* ---------- the feed: the kept candles, the kept seconds and the futures' volumes; it asks for nothing ---------- */

/** The structure feed's kept candles, as src/data/structureFeed.js has them. */
const structuresOf = ({ m1, m15 }) => ({ state: { M1: { candles: m1, last: m1.at(-1)?.t ?? null }, M15: { candles: m15, last: m15.at(-1)?.t ?? null } } });
/** Kept seconds (src/store/secondStore.js bars): one bar a second from `from` to `to`, volume v each; the gets counted. */
function secondsOf(from, to, v = 1) {
  const map = new Map();
  for (let t = from; t < to; t += 1000) map.set(t, { t, o: 1, h: 1, l: 1, c: 1, v, bv: v / 2, n: 1 });
  let gets = 0;
  return { bars: { get: (t) => { gets++; return map.get(t); } }, map, gets: () => gets };
}
/** What the futures' feed has when the last finished M5 candle opened at `last`: three times the spot's volume. */
function futuresOf(last, more = {}) {
  const f = (b) => [b.t, { v: 3 * b.v, bv: 3 * b.bv }];
  return { five: new Map(X.m5.filter((b) => b.t <= last).slice(-200).map(f)), high: new Map(X.m15.filter((b) => b.t + M15 <= last + M5).slice(-999).map(f)), last, loading: false, running: null, ...more };
}
const ENTRY = { state: 'entry', dir: 1, dev: true, ago: 0 };
/** The newest moment whose last close is in a dip of a BUY setup: an entry could wait there. */
const DIP = (() => { for (let T = X.end; ; T -= M5) { const r = pageAt(T).P.rows.at(-1); if (r.state === 'pullback' && r.dir > 0) return T; } })();

test('feed: the model from the kept candles; the history worked out once per new candle; no data until the candles are there; null without a clock', () => {
  const p = pageAt(X.end), feed = new VolumeFeed({ structures: structuresOf(p) }), now = X.end + 1000, at = (x = {}) => feed.value({ now, judged: p.P, rsi: rsiModel(p.P), ...x });
  const m = at(), H = feed.read.spot.H;
  assert.deepEqual(m, flowModel(flowHistory(p), rsiModel(p.P)));
  assert.equal(m.src, 'spot', 'without the futures');
  at({ now: now + 20_000 });
  assert.equal(feed.read.spot.H, H, 'no new candle: not worked out again');
  assert.equal(at({ judged: null }).kind, 'none');
  assert.equal(new VolumeFeed({ structures: { state: {} } }).value({ now, judged: p.P }).kind, 'none');
  assert.equal(new VolumeFeed({ structures: structuresOf({ m1: [], m15: [] }) }).value({ now, judged: p.P }).kind, 'none');
  assert.equal(feed.value({}), null);
});

test('feed: the source of a close is settled when it is first shown and stays; its futures candle is waited for, 20 seconds at most', () => {
  const T = X.end, p = pageAt(T), rsi = rsiModel(p.P), at = (feed, now) => feed.value({ now, judged: p.P, rsi });
  const spotAlone = flowModel(flowHistory(p), rsi), both = flowModel(flowHistory({ ...p, futures: futuresOf(T - M5) }), rsi);
  assert.deepEqual([spotAlone.src, both.src], ['spot', 'both']);
  // here at once
  let feed = new VolumeFeed({ structures: structuresOf(p), futures: futuresOf(T - M5) });
  assert.deepEqual(at(feed, T + 500), both);
  // it goes away afterwards (a reconnect, everything read anew): what was said stays
  feed.futures = futuresOf(T - M5);
  assert.deepEqual(at(feed, T + 9000), both);
  // on its way: waits, says so, and nothing else; then it comes
  feed = new VolumeFeed({ structures: structuresOf(p), futures: futuresOf(T - 2 * M5) });
  assert.deepEqual([at(feed, T + 1000).kind, at(feed, T + 1000).wait, at(feed, T + 1000).src], ['wait', 'FUT', 'both']);
  feed.futures = futuresOf(T - M5);
  assert.deepEqual(at(feed, T + 3000), both);
  // it does not come in 20 seconds: spot, and spot it stays when it comes after all
  feed = new VolumeFeed({ structures: structuresOf(p), futures: futuresOf(T - 2 * M5) });
  assert.equal(at(feed, T + FLOW_FUTURES_MS - 1).wait, 'FUT');
  assert.deepEqual(at(feed, T + FLOW_FUTURES_MS), spotAlone);
  feed.futures = futuresOf(T - M5);
  assert.deepEqual(at(feed, T + FLOW_FUTURES_MS + 5000), spotAlone);
  // the very first answer still to come: waits; it fails: spot at once
  feed = new VolumeFeed({ structures: structuresOf(p), futures: { five: new Map(), high: new Map(), last: null, loading: true, running: null } });
  assert.equal(at(feed, T + 60_000).wait, 'FUT');
  feed.futures.loading = false;
  assert.deepEqual(at(feed, T + 61_000), spotAlone);
});

test('feed: the next close may be read from the other source, those before it keep theirs', () => {
  const T = X.end - 40 * M5, feed = new VolumeFeed({ structures: null }), said = new Map();
  for (let k = 0; k < 12; k++) {
    const now = T + k * M5, p = pageAt(now), rsi = rsiModel(p.P), there = k < 4 || k >= 8;
    feed.structures = structuresOf(p);
    feed.futures = futuresOf(there ? now - M5 : T + 3 * M5 - M5);
    const m = feed.value({ now: now + 25_000, judged: p.P, rsi });
    assert.equal(feed.sources.get(now - M5), there ? 'both' : 'spot', `${k}`);
    assert.equal(m.src === 'both', m.kind === 'back' && m.ago ? feed.sources.get(now - M5 - m.ago * M5) === 'both' : there, `${k}`);
    for (const [t, src] of feed.sources) { assert.equal(said.get(t) ?? src, src); said.set(t, src); }
  }
  assert.ok(feed.sources.size <= 4 * FLOW_READ, 'only the newest are remembered');
});

test('feed: the running candle, only for an entry that waits for its close: a second at a time, each second once; a hole in the seconds makes it unknown until filled', () => {
  const p = pageAt(DIP), open = DIP, sec = secondsOf(open, open + 200_000, 2), feed = new VolumeFeed({ structures: structuresOf(p), seconds: sec }), at = (now, rsi = ENTRY) => feed.value({ now, judged: p.P, rsi });
  at(open + 100_000, rsiModel(p.P));
  assert.equal(sec.gets(), 0, 'not asked for: not read');
  assert.equal(at(open + 30_000).word, 'soon', 'too early in the candle');
  assert.notEqual(at(open + 150_000).word, 'soon');
  assert.equal(feed.running.v, 300);
  assert.deepEqual(feed.pace(open + 150_000, open, 'spot'), { v: 300, bv: 150, share: 0.5 });
  // the next frame adds only the new seconds: no second is read again
  const before = sec.gets();
  at(open + 150_500); at(open + 151_000);
  assert.ok(sec.gets() - before <= 3, `${sec.gets() - before} reads for one new second`);
  // a hole at 180 s: up to FLOW_SECONDS_LAG_MS behind it still known, then unknown
  sec.map.delete(open + 180_000);
  assert.ok(feed.pace(open + 180_000 + FLOW_SECONDS_LAG_MS, open, 'spot'));
  assert.equal(feed.pace(open + 181_000 + FLOW_SECONDS_LAG_MS, open, 'spot'), null);
  assert.equal(at(open + 181_000 + FLOW_SECONDS_LAG_MS).word, 'soon');
  // filled (downloaded): the sum carries on from the hole
  sec.map.set(open + 180_000, { t: open + 180_000, v: 2, bv: 1 });
  assert.ok(feed.pace(open + 190_000, open, 'spot'));
  assert.equal(feed.running.v, 380);
  // a new candle starts from nothing; one that is not the clock's is unknown
  assert.equal(feed.pace(open + M5 + 1000, open, 'spot'), null);
  feed.pace(open + M5 + 1000, open + M5, 'spot');
  assert.equal(feed.running.open, open + M5);
});

test('feed: the running candle of both markets: the futures\' own must be of this candle and as new as the seconds', () => {
  const p = pageAt(DIP), open = DIP, feed = new VolumeFeed({ structures: structuresOf(p), seconds: secondsOf(open, open + 150_000, 2), futures: futuresOf(open - M5, { running: { t: open, v: 900, bv: 300, at: open + 149_000 } }) });
  const x = feed.pace(open + 150_000, open, 'both'), at = 149 / 150;
  near(x.v, 300 * at + 900, 1e-6); near(x.bv, 150 * at + 300, 1e-6); near(x.share, 149 / 300, 1e-9);
  assert.equal(feed.value({ now: open + 150_000, judged: p.P, rsi: ENTRY }).src, 'both');
  for (const running of [null, { t: open - M5, v: 9, bv: 3, at: open + 149_000 }, { t: open, v: 900, bv: 300, at: open + 150_000 - FLOW_SECONDS_LAG_MS - 1 }]) {
    feed.futures.running = running;
    assert.equal(feed.pace(open + 150_000, open, 'both'), null);
    assert.ok(feed.pace(open + 150_000, open, 'spot'), 'spot alone does not need it');
  }
});

test('feed: quiet and known-empty seconds add nothing; it reads the real kept-seconds store', () => {
  const p = pageAt(DIP), end = DIP, store = new SecondStore(Promise.resolve({ secondsFrom: async () => [], putSeconds: async () => {}, deleteSecondsBefore: async () => {} }), async () => []);
  for (let k = 0; k < 120; k++) {
    const t = end + k * 1000;
    store.bars.set(t, k % 10 === 0 ? { t, empty: true } : k % 2 ? { t, o: 1, h: 1, l: 1, c: 1, v: 0, bv: 0, n: 0 } : { t, o: 1, h: 1, l: 1, c: 1, v: 3, bv: 2, n: 4 });
  }
  const feed = new VolumeFeed({ structures: structuresOf(p), seconds: store });
  feed.value({ now: end + 120_000, judged: p.P, rsi: ENTRY });
  assert.equal(feed.running.to, end + 120_000);
  assert.equal(feed.running.v, 3 * 48, 'only the seconds with trades');
});

test('boundaries: the volume engine and its feed make no request and change nothing of the RSI engine; no price level, order or forecast anywhere in them', () => {
  const src = ['../src/analyzers/volume.js', '../src/data/volumeFeed.js'].map((p) => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB', 'setInterval', 'setTimeout']) assert.ok(!src.includes(word), `no ${word}`);
  const imports = [...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [
    ['./rsi.js', 'SETUP, SCORE, shownAt'],
    ['../analyzers/volume.js', 'FLOW_MS, FLOW_READ, flowHistory, flowModel, flowPace'],
    ['../core/utils.js', 'candleStart'],
  ], 'the RSI engine\'s numbers and the row its line shows; the futures come from outside (main.js)');
  const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const word of ['support', 'resistance', 'liquidity', 'fibonacci', 'pivotPoint', 'orderBlock', 'poc', 'demand', 'supply', 'vwap', 'probability', 'percent', 'exit']) assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(code), `no ${word} in the code`);
  // the RSI engine's closes are read, never written
  const p = pageAt(X.end), freeze = (x, seen = new Set()) => { if (x && typeof x === 'object' && !ArrayBuffer.isView(x) && !seen.has(x)) { seen.add(x); Object.freeze(x); Object.values(x).forEach((y) => freeze(y, seen)); } return x; };
  freeze(p);
  assert.ok(flowModel(flowHistory({ ...p, futures: freeze(futuresOf(X.end - M5)) }), freeze(rsiModel(p.P))).kind);
});
