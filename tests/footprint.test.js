import test from 'node:test';
import assert from 'node:assert/strict';
import { ROWS, FOOT, footprint, spreadOver } from '../src/analyzers/footprint.js';
import { ABSORB, absorption } from '../src/analyzers/absorption.js';
import { flowNormalAt } from '../src/analyzers/volume.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { SecondStore } from '../src/store/secondStore.js';
import { FootFeed } from '../src/data/footFeed.js';
import { AbsorbFeed } from '../src/data/absorbFeed.js';

/*
 * The Footprint (src/analyzers/footprint.js), the Level Absorption (src/analyzers/absorption.js) and their feeds: read once an M5 close from the seconds and candles the page keeps, with no request.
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

const store = (bars) => { const s = new SecondStore({}, () => { throw new Error('it asked'); }); for (const b of bars) s.bars.set(b.t, b); return s; };
test('the footprint\'s feed: the last closed candle, once a candle; the same live, out of trades, and after a reload; a second missing or not live: nothing', () => {
  const bars = seconds(), s = store(bars), feed = new FootFeed({ seconds: s }), a = feed.value({ live: true, openTime: T }); assert.deepEqual(a, footprint(bars)); assert.equal(feed.value({ live: true, openTime: T }), a, 'not worked out again');
  s.bars.set(T, { ...sec(300, 99_999, 50, 0) }); assert.equal(feed.value({ live: true, openTime: T }), a, 'the running candle does not matter'); assert.deepEqual(new FootFeed({ seconds: store(bars) }).value({ live: true, openTime: T }), a, 'read again');
  s.prune(T + 2 * M5 + 1); assert.equal(feed.value({ live: true, openTime: T }), a, 'known until the next close, whatever the store has dropped');
  for (const gone of [T - M5, T - 150 * S, T - S]) { const h = store(bars), g = new FootFeed({ seconds: h }); h.bars.delete(gone); assert.equal(g.value({ live: true, openTime: T }), null); h.bars.set(gone, bars.find((b) => b.t === gone)); assert.deepEqual(g.value({ live: true, openTime: T }), a, 'there once the second is'); }
  const e = store(bars); e.bars.set(T - 20 * S, { t: T - 20 * S, empty: true }); assert.ok(new FootFeed({ seconds: e }).value({ live: true, openTime: T }), 'a second known to be empty is known');
  assert.equal(feed.value({ live: false, openTime: T }), null); for (const o of [undefined, {}, { live: true }, { live: true, openTime: null }, { live: true, openTime: NaN }]) assert.equal(feed.value(o), null); assert.equal(new FootFeed().value({ live: true, openTime: T }), null);
  const next = seconds(T + M5); for (const b of next) s.bars.set(b.t, b); assert.deepEqual(feed.value({ live: true, openTime: T + M5 }), footprint(next));
  // out of single trades, by the page's own builder
  const made = [], builder = new SecondBarBuilder((b) => made.push(b)); let t = T - M5; builder.reset(t, 90_000); for (; t < T + 2 * S; t += 137 + Math.floor(500 * rnd())) builder.addTrade({ price: 90_000 + Math.round(4000 * rnd()) / 100, qty: rnd(), time: t, buyerIsMaker: rnd() < 0.5 });
  const f = new FootFeed({ seconds: store(made) }).value({ live: true, openTime: T }), mine = made.filter((b) => b.t < T); near(sum(f.buy) + sum(f.sell), sum(mine.map((b) => b.v)));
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

test('the absorption\'s feed: once a close and a level, the same after a reload; not live, no level, no candles: nothing; it never asks for anything', () => {
  const m1 = minutes(), m15 = quarters(), state = { M1: { candles: m1, last: m1.at(-1).t }, M15: { candles: m15, last: m15.at(-1).t } }, feed = new AbsorbFeed({ structures: { state } }), was = globalThis.fetch; let asked = 0; globalThis.fetch = () => { asked++; throw new Error('no'); };
  try { const a = feed.value({ live: true, level: { ...LEVEL, d: 0.3 } }); assert.deepEqual(a, absorption({ m1, m15, T, level: LEVEL })); assert.equal(feed.value({ live: true, level: { ...LEVEL, d: 0.7, st: 'TESTING' } }), a, 'the distance to the price now changes nothing'); assert.deepEqual(new AbsorbFeed({ structures: { state } }).value({ live: true, level: LEVEL }), a);
    const more = [...m1, { ...m1.at(-1), t: T, v: 9e6 }]; state.M1 = { candles: more, last: T }; assert.equal(feed.value({ live: true, level: LEVEL }), a, 'the same until five minutes more are closed'); assert.equal(feed.value({ live: true, level: { price: 90_010, a: 40 } }).side, -1, 'another level: read again');
    for (const o of [undefined, {}, { live: false, level: LEVEL }, { live: true, level: null }]) assert.equal(feed.value(o), null); assert.equal(new AbsorbFeed().value({ live: true, level: LEVEL }), null); assert.equal(new AbsorbFeed({ structures: { state: { M1: {}, M15: {} } } }).value({ live: true, level: LEVEL }), null); assert.equal(asked, 0);
  } finally { globalThis.fetch = was; }
});
