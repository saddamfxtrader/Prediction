import test from 'node:test';
import assert from 'node:assert/strict';
import { ROWS, FOOT, footprint, spreadOver } from '../src/analyzers/footprint.js';
import { ABSORB, absorption } from '../src/analyzers/absorption.js';
import { flowNormalAt } from '../src/analyzers/volume.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { SecondStore } from '../src/store/secondStore.js';
import { FootFeed, RETRY_MS, RETRY_MOST_MS } from '../src/data/footFeed.js';
import { AbsorbFeed, ABSORB_TIMEFRAMES, LATE_MS } from '../src/data/absorbFeed.js';
import { atrSeries } from '../src/analyzers/range.js';

/*
 * The Footprint (src/analyzers/footprint.js) of the running M15 candle, the Level Absorption (src/analyzers/absorption.js) of the last closed M1, M5 and M15 candles, and their feeds: what they read, when they ask for something (the
 * Footprint: once, the seconds missing before the running M5 candle; the Absorption: never) and when they say nothing.
 */
const S = 1000, M1 = 60_000, M5 = 300_000, M15 = 900_000, T = Date.UTC(2026, 0, 14, 15, 10);
let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} against ${b}`), sum = (a) => a.reduce((p, q) => p + q, 0);
/** A second at one price (or from l to h): bought and sold there. */
const sec = (i, price, buy, sell, h = price) => ({ t: T - M5 + i * S, o: price, h, l: price, c: h, v: buy + sell, bv: buy });
/** 300 seconds of a random walk that ends at `end`. */
function seconds(end = T, from = 90_000) { let c = from; return Array.from({ length: 300 }, (_, i) => { const o = c; c = o + 8 * (rnd() - 0.5); const v = rnd() < 0.1 ? 0 : 5 * rnd(); return v ? { t: end - (300 - i) * S, o, h: Math.max(o, c) + rnd(), l: Math.min(o, c) - rnd(), c, v, bv: v * rnd() } : { t: end - (300 - i) * S, o, h: o, l: o, c: (c = o), v: 0, bv: 0 }; }); }

test('footprint: eight equal steps from low to high, each second\'s buys and sells at its own prices; nothing is lost', () => {
  const f = footprint([sec(0, 100, 1, 0), sec(1, 180, 0, 2), sec(2, 100, 4, 8, 120), sec(3, 145, 3, 1)]); // (steps of 10: 100 … 180)
  assert.deepEqual([f.lo, f.hi, f.c], [100, 180, 145]); [1 + 2, 2, 0, 0, 3, 0, 0, 0].forEach((v, i) => near(f.buy[i], v)); [4, 4, 0, 0, 1, 0, 0, 2].forEach((v, i) => near(f.sell[i], v)); assert.equal(f.poc, 0);
  for (let k = 0; k < 30; k++) { const bars = seconds(), g = footprint(bars), V = sum(bars.map((b) => b.v)), B = sum(bars.map((b) => b.bv)), on = bars.filter((b) => b.v > 0); near(sum(g.buy), B); near(sum(g.sell), V - B); assert.equal(g.buy.length, ROWS); assert.equal(g.hi, Math.max(...on.map((b) => b.h))); assert.equal(g.lo, Math.min(...on.map((b) => b.l)));
    const all = g.buy.map((v, i) => v + g.sell[i]); assert.equal(g.poc, all.indexOf(Math.max(...all))); }
  const buy = [0], sell = [0]; spreadOver({ h: 110, l: 90, v: 10, bv: 6 }, 100, 5, buy, sell); near(buy[0], 1.5); near(sell[0], 1); spreadOver({ h: 80, l: 80, v: 9, bv: 9 }, 100, 5, buy, sell); near(buy[0], 1.5); // outside: nobody's
});

test('footprint: the words. One side ahead by its share, neither, or a side well ahead at its own end with the close far from there', () => {
  const at = (buys, sells, close) => { const b = buys.map((v, i) => sec(i, 100 + (i * 80) / 7, v, sells[i])); b.push({ ...sec(8, close, 0, 0) }); return footprint(b); }, one = (v) => new Array(8).fill(v);
  assert.deepEqual([at(one(56), one(44), 140), at(one(57), one(43), 140)].map((f) => [f.word, f.side]), [['BUYERS', 1], ['BUYERS', 1]]); assert.equal(at(one(55.9), one(44.1), 140).word, 'EVEN'); assert.deepEqual([at(one(44), one(56), 140)].map((f) => [f.word, f.side]), [['SELLERS', -1]]);
  const top = [[10, 10, 10, 10, 10, 20, 20, 20], [10, 10, 10, 10, 10, 10, 10, 10]]; // the buyers 30 of 190 ahead in the upper three
  for (const [close, word, side] of [[100, 'TRAPPED', 1], [132, 'TRAPPED', 1], [132.1, 'BUYERS', 1], [180, 'BUYERS', 1]]) { const f = at(...top, close); assert.deepEqual([f.word, f.side], [word, side], `close ${close}`); }
  for (const [close, word, side] of [[180, 'TRAPPED', -1], [148, 'TRAPPED', -1], [147.9, 'SELLERS', -1]]) { const f = at([...top[1]].reverse(), [...top[0]].reverse(), close); assert.deepEqual([f.word, f.side], [word, side], `close ${close}`); }
  assert.equal(FOOT.top * 2 < ROWS, true);
});

test('footprint: nothing is guessed. No seconds, no volume, one price alone or a broken bar: not known', () => {
  for (const x of [null, undefined, [], [sec(0, 100, 0, 0), sec(1, 110, 0, 0)], [sec(0, 100, 1, 1), sec(1, 100, 2, 0)], [sec(0, 100, 1, 1), { ...sec(1, 110, 1, 1), bv: NaN }]]) assert.equal(footprint(x), null);
});

/** A store that holds these bars; ask(from, to): the exchange (unset: nothing may be asked). */
const store = (bars, ask = () => { throw new Error('it asked'); }) => { const s = new SecondStore({}, ask); for (const b of bars) s.bars.set(b.t, b); return s; };
const Q = Date.UTC(2026, 0, 14, 15, 0), M15_ALL = [0, 1, 2].flatMap((i) => seconds(Q + (i + 1) * M5)), upTo = (t) => M15_ALL.filter((b) => b.t < t), settle = async () => { for (let i = 0; i < 20; i++) await null; };
/** The feed at `now` (moved by the test), as the page calls it. */
function page(s, now) { const at = { now }, feed = new FootFeed({ seconds: s, now: () => at.now }); return { feed, at, read: (t = at.now, live = true) => { at.now = t; return feed.value({ live, openTime: Math.floor(t / M5) * M5 }); } }; }

test('the footprint\'s feed: the running M15 candle, from its open to the last whole second, across its three M5 candles; from nothing at the next one', () => {
  const s = store([]), p = page(s, Q); let n = 0;
  for (const t of [Q + 30 * S, Q + 299 * S, Q + M5 + 1 * S, Q + 2 * M5 - S, Q + 2 * M5 + 100 * S, Q + 3 * M5 - S]) { for (; n < M15_ALL.length && M15_ALL[n].t < t; n++) s.bars.set(M15_ALL[n].t, M15_ALL[n]); const a = p.read(t + 400); assert.deepEqual(a, { ...footprint(upTo(t)), step: Math.floor(t / M5) - Q / M5 }, new Date(t).toISOString()); assert.equal(p.read(t + 600), a, 'no second more: not worked out again'); near(sum(a.buy) + sum(a.sell), sum(upTo(t).map((b) => b.v))); assert.deepEqual(page(store(upTo(t)), t + 400).read(), a, 'the same after a reload'); }
  for (const b of M15_ALL) s.bars.set(b.t, b); const next = seconds(Q + 4 * M5); assert.equal(p.read(Q + 3 * M5 + 200), null, 'just opened: nothing traded'); for (const b of next.slice(0, 40)) s.bars.set(b.t, b); assert.deepEqual(p.read(Q + 3 * M5 + 40 * S), { ...footprint(next.slice(0, 40)), step: 0 }, 'the candle before is gone');
});

test('the footprint\'s feed: not live, no store, nothing new for long: nothing; a quiet second is known, and what the store drops is kept', async () => {
  const t = Q + M5 + 60 * S, s = store(upTo(t)), p = page(s, t), a = p.read(); assert.ok(a); assert.equal(p.read(t, false), null); assert.equal(p.read(t), a);
  for (const o of [undefined, {}, { live: true }, { live: true, openTime: null }, { live: true, openTime: NaN }]) assert.equal(p.feed.value(o), null); assert.equal(new FootFeed().value({ live: true, openTime: T }), null);
  assert.equal(p.read(t + 9 * S), a, 'no trade for some seconds: as it was'); assert.equal(p.read(t + 16 * S), null); await s.prune(t + 2 * M5); assert.equal(s.bars.size < 300, true); assert.equal(p.read(t), a);
  const e = store(upTo(t)); e.bars.set(t - 20 * S, { t: t - 20 * S, empty: true }); assert.ok(page(e, t).read(), 'a second known to be empty is known');
});

test('the footprint\'s feed: opened inside the M15 candle, the seconds before the running M5 candle are asked for once, in one request; until then nothing', async () => {
  const t = Q + 2 * M5 + 70 * S, asked = [], ask = async (from, to) => { asked.push([from, to]); return M15_ALL.filter((b) => b.t >= from && b.t < to); }, s = store(upTo(t).filter((b) => b.t >= Q + 2 * M5), ask), p = page(s, t);
  assert.equal(p.read(), null); assert.equal(p.read(t + 50), null); await settle(); assert.deepEqual(asked, [[Q, Q + 2 * M5]]); assert.deepEqual(p.read(t + 100), { ...footprint(upTo(t)), step: 2 }, 'as on a page that was open all the time');
  for (let i = 1; i < 60; i++) { for (const b of M15_ALL) if (b.t < t + i * S) s.bars.set(b.t, b); p.read(t + i * S); await settle(); } assert.equal(asked.length, 1);
  // a hole: only its own seconds; the last second of an M5 candle that is not proved complete yet: no request
  const h = store(upTo(t).filter((b) => b.t < Q + 100 * S || b.t >= Q + 130 * S), ask), g = page(h, t); asked.length = 0; assert.equal(g.read(), null); await settle(); assert.deepEqual(asked, [[Q + 100 * S, Q + 130 * S]]); assert.deepEqual(g.read(), { ...footprint(upTo(t)), step: 2 });
  const c = store(upTo(Q + M5 - S)), k = page(c, Q + M5 + 500); assert.deepEqual(k.read(), { ...footprint(upTo(Q + M5 - S)), step: 1 }); await settle();
});

test('the footprint\'s feed: the exchange does not answer: tried again after half a minute, then ever more seldom, and never two at once', async () => {
  const t = Q + M5 + 20 * S, times = []; let at = 0; const s = store(upTo(t).filter((b) => b.t >= Q + M5), async () => { times.push(at); throw new Error('no'); }), p = page(s, t);
  for (; at < 280; at++) { for (const b of M15_ALL) if (b.t >= Q + M5 && b.t < t + at * S) s.bars.set(b.t, b); assert.equal(p.read(t + at * S), null); p.read(); await settle(); } assert.deepEqual(times, [0, 30, 90, 210]); assert.deepEqual([RETRY_MS, RETRY_MOST_MS], [30_000, 300_000]);
});

test('the footprint out of single trades, by the page\'s own builder', () => {
  const made = [], builder = new SecondBarBuilder((b) => made.push(b)); let t = Q; builder.reset(t, 90_000); for (; t < Q + 2 * M5; t += 137 + Math.floor(500 * rnd())) builder.addTrade({ price: 90_000 + Math.round(4000 * rnd()) / 100, qty: rnd(), time: t, buyerIsMaker: rnd() < 0.5 });
  const f = page(store(made), Q + 2 * M5).read(); near(sum(f.buy) + sum(f.sell), sum(made.map((b) => b.v))); near(f.hi, Math.max(...made.map((b) => b.h)));
});

/** Finished M1 and M15 candles up to `end`, each M1 one of 10 (4 bought) between 89_990 and 90_010. */
const minutes = (end = T, n = 40) => Array.from({ length: n }, (_, i) => ({ t: end - (n - i) * M1, o: 90_000, h: 90_010, l: 89_990, c: 90_000, v: 10, bv: 4 }));
const quarters = (n = 999, end = T) => { const q = Math.floor((end - 1) / M15) * M15; return Array.from({ length: n }, (_, i) => ({ t: q - (n - i) * M15, o: 1, h: 1, l: 1, c: 1, v: 300, bv: 150 })); }; // an M5 candle's normal: 100, one side's: 50
const LEVEL = { price: 89_990, a: 40 }; // within 10 of it

test('absorption: the volume against the level within a quarter of an ATR, in times of a side\'s usual candle; the side is that of the close before', () => {
  near(flowNormalAt(quarters(), Math.floor((T - 1) / M15) * M15), 100, 1e-6); const m1 = minutes(), m15 = quarters();
  const a = absorption({ m1, m15, T, level: LEVEL }); assert.deepEqual([a.t, a.price, a.side, a.word], [T, 89_990, 1, 'LIGHT']); near(a.force, (15 * 6 * 0.5) / 50, 1e-6); // half of every candle is in reach, 6 of 10 sold
  const b = absorption({ m1, m15, T, level: { price: 90_010, a: 40 } }); assert.deepEqual([b.side, b.word], [-1, 'LIGHT']); near(b.force, (15 * 4 * 0.5) / 50, 1e-6); // from below: what was bought
  const big = m1.map((x) => ({ ...x, v: 30, bv: 12 })), c = absorption({ m1: big, m15, T, level: LEVEL }); near(c.force, 2.7, 1e-6); assert.equal(c.word, 'ABSORBED'); const older = big.map((x, i) => (i < big.length - 15 ? { ...x, v: 9e9, bv: 0 } : x)); assert.deepEqual(absorption({ m1: older, m15, T, level: LEVEL }), c, 'three M5 candles alone');
});

test('absorption: the last close says whether it held: beyond by a tenth of an ATR it is through, by less not sure; nobody near: nothing', () => {
  const m15 = quarters(), end = (c) => minutes().map((x, i, L) => ({ ...x, v: 30, bv: 12, l: 89_980, ...(i === L.length - 1 ? { c } : {}) })), word = (c, level = LEVEL) => absorption({ m1: end(c), m15, T, level })?.word;
  assert.deepEqual([90_005, 89_990, 89_989, 89_986.1, 89_986, 89_970].map((c) => word(c)), ['ABSORBED', 'ABSORBED', 'UNSURE', 'UNSURE', 'THROUGH', 'THROUGH']); const above = { price: 90_005, a: 40 }; assert.deepEqual([90_000, 90_005, 90_006, 90_009].map((c) => word(c, above)), ['ABSORBED', 'ABSORBED', 'UNSURE', 'THROUGH']);
  assert.equal(absorption({ m1: minutes(), m15, T, level: { price: 89_900, a: 40 } }), null); assert.equal(ABSORB.through, 0.1);
});

test('absorption: nothing is guessed: a minute missing, an old or broken one, too few quarters, no level: not known', () => {
  const m1 = minutes(), m15 = quarters(), ok = { m1, m15, T, level: LEVEL }; assert.ok(absorption(ok)); assert.ok(absorption({ ...ok, m1: m1.slice(-16) })); assert.deepEqual(absorption({ ...ok, m1: [...m1, { ...m1.at(-1), t: T, v: 9e9 }] }), absorption(ok), 'a newer minute does not matter');
  for (const x of [{ m1: m1.slice(-15) }, { m1: m1.toSpliced(-4, 1) }, { m1: m1.slice(0, -1) }, { m1: [] }, { m1: null }, { m1: m1.with(-3, { ...m1.at(-3), bv: NaN }) }, { m15: quarters(700) }, { m15: m15.slice(0, -1) }, { m15: null }, { level: null }, { level: { price: 89_990, a: 0 } }, { level: { price: NaN, a: 4 } }, { T: NaN }, { T: T + M5 }]) assert.equal(absorption({ ...ok, ...x }), null, JSON.stringify(Object.keys(x)));
});

/** What the structure feed holds at `now`: finished M1 and M15 candles, each a little different (so the ATR moves). */
const held = (end = T, n = 400) => { const m1 = minutes(end, n).map((b) => { const x = 3 * Math.sin(b.t / 170_000); return { ...b, h: b.h + x, l: b.l - x }; }), q = quarters(999, end), done = end % M15 === 0 ? [...q, { ...q.at(-1), t: end - M15 }] : q, m15 = done.map((b) => ({ ...b, o: 90_000, c: 90_000, h: 90_030 + 9 * Math.sin(b.t / 2_700_000), l: 89_970 })); return { M1: { candles: m1, last: m1.at(-1).t }, M15: { candles: m15, last: m15.at(-1).t } }; };
const asker = (state, now) => { const at = { now }, feed = new AbsorbFeed({ structures: { state }, now: () => at.now }); return { at, feed, read: (level = LEVEL, live = true) => feed.value({ live, level }) }; };

test('absorption: the same rule on M1 and M15: their own last three candles, their own ATR, the usual volume of a candle as long as theirs', () => {
  const m1 = minutes(T, 60).map((x) => ({ ...x, v: 30, bv: 12 })), m15 = quarters(), M5s = absorption({ m1, m15, T, level: LEVEL }); assert.deepEqual(absorption({ m1, m15, T, level: LEVEL, ms: M5 }), M5s);
  const one = absorption({ m1, m15, T, level: LEVEL, ms: M1 }); near(one.force, (3 * 18 * 0.5) / 10, 1e-6); assert.equal(one.t, T); // 3 minutes; a side's usual M1 candle: 10
  const Q15 = Date.UTC(2026, 0, 14, 15, 0), q1 = minutes(Q15, 60).map((x) => ({ ...x, v: 30, bv: 12 })), q = quarters(999, Q15), long = absorption({ m1: q1, m15: q, T: Q15, level: LEVEL, ms: M15 }); near(long.force, (45 * 18 * 0.5) / 150, 1e-6); // 45 minutes; 150
  assert.ok(absorption({ m1: q1.slice(-46), m15: q, T: Q15, level: LEVEL, ms: M15 })); assert.equal(absorption({ m1: q1.slice(-45), m15: q, T: Q15, level: LEVEL, ms: M15 }), null); assert.ok(absorption({ m1: m1.slice(-4), m15, T, level: LEVEL, ms: M1 })); assert.equal(absorption({ m1: m1.slice(-3), m15, T, level: LEVEL, ms: M1 }), null);
});

test('the absorption\'s feed: each timeframe once at its own close, the same after a reload; not live, no level, no candles: nothing; it never asks for anything', () => {
  const state = held(), was = globalThis.fetch, p = asker(state, T + 3 * S); let asked = 0; globalThis.fetch = () => { asked++; throw new Error('no'); };
  try { const a = p.read({ ...LEVEL, d: 0.3 }), { M1: { candles: m1 }, M15: { candles: m15 } } = state, q = Math.floor(T / M15) * M15; assert.deepEqual(Object.keys(a), Object.keys(ABSORB_TIMEFRAMES));
    assert.deepEqual(a, { M1: absorption({ m1, m15, T, level: { ...LEVEL, a: atrSeries(m1).at(-1) }, ms: M1 }), M5: absorption({ m1, m15, T, level: LEVEL }), M15: absorption({ m1, m15, T: q, level: { ...LEVEL, a: atrSeries(m15).at(-1) }, ms: M15 }) }); assert.ok(a.M1 && a.M5 && a.M15); assert.equal(p.read({ ...LEVEL, d: 0.7, st: 'TESTING' }), a, 'the distance to the price now changes nothing'); assert.deepEqual(asker(state, T + 40 * S).read(), a);
    // a minute more: M1 alone is read again
    state.M1 = { candles: [...m1, { ...m1.at(-1), t: T, v: 9e6 }], last: T }; p.at.now = T + M1 + 2 * S; const b = p.read(); assert.notEqual(b.M1, a.M1); assert.equal(b.M1.t, T + M1); assert.equal(b.M5, a.M5); assert.equal(b.M15, a.M15); assert.equal(p.read({ price: 90_010, a: 40 }).M5.side, -1, 'another level: read again');
    for (const o of [undefined, {}, { live: false, level: LEVEL }, { live: true, level: null }, { live: true, level: { price: 80_000, a: 40 } }]) assert.equal(p.feed.value(o), null); assert.equal(new AbsorbFeed().value({ live: true, level: LEVEL }), null); assert.equal(asker({ M1: {}, M15: {} }, T).read(), null); assert.equal(asked, 0);
  } finally { globalThis.fetch = was; }
});

test('the absorption\'s feed: at an M15 close the reading before stays the few seconds until the new candles are there; a close that does not come: after a minute not known', () => {
  const end = Date.UTC(2026, 0, 14, 15, 15), before = held(end - M1), after = held(end), state = { ...before }, p = asker(state, end - 5 * S), a = p.read(); assert.equal(a.M15.t, end - M15); p.at.now = end + S; assert.equal(p.read(), a);
  state.M1 = after.M1; const mid = p.read(); assert.deepEqual([mid.M1.t, mid.M5.t, mid.M15.t], [end, end, end - M15], 'the minute is there, the quarter not yet'); state.M15 = after.M15; const b = p.read(); assert.deepEqual([b.M1.t, b.M5.t, b.M15.t], [end, end, end]); assert.deepEqual(asker({ ...after }, end + 9 * S).read(), b, 'the same after a reload');
  const other = asker({ M1: before.M1, M15: after.M15 }, end + S).read(); assert.equal(other.M15.t, end - M15); assert.deepEqual(other.M15, a.M15, 'the quarter is there first: the same reading');
  const late = asker({ ...after }, end); for (const [now, has] of [[end + M1 + LATE_MS - 1, [1, 1, 1]], [end + M1 + LATE_MS, [0, 1, 1]], [end + M5 + LATE_MS, [0, 0, 1]]]) { late.at.now = now; assert.deepEqual(Object.values(late.read()).map((x) => +!!x), has); } late.at.now = end + M15 + LATE_MS; assert.equal(late.read(), null);
});
