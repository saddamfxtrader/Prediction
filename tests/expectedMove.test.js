import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVE, clockOf, expectedMove } from '../src/analyzers/expectedMove.js';
import { MoveFeed } from '../src/data/moveFeed.js';

/*
 * The Expected Move (src/analyzers/expectedMove.js) and its feed (src/data/moveFeed.js): how far price is likely to go in 15 minutes, read at an M5 close from finished candles alone, once a
 * candle, with no request.
 */
const M5 = 300_000, H1 = 3_600_000, T = Date.UTC(2026, 0, 14, 15); // a Wednesday, 10:00 in New York
let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
/** n candles that end at `end`, each a random walk's of about `size` (a share of the price). */
function candles(n, end = T, size = 0.001, from = 90_000) { let c = from; return Array.from({ length: n }, (_, i) => { const o = c; c = o * (1 + size * (rnd() - 0.5)); return { t: end - (n - i) * M5, o, h: Math.max(o, c) * (1 + size * rnd()), l: Math.min(o, c) * (1 - size * rnd()), c }; }); }
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));

test('the distances are the formula\'s, worked out here the long way: five usual sizes with their weights, the hour\'s part, both shares', () => {
  const C = candles(1000), hour = 0.18406, weights = [0.059318, 0.16957, 0.3288, 0.2325, 0.10833];
  const sizes = [1, 3, 12, 48, 288].map((w) => Math.sqrt(C.slice(-w).reduce((s, b) => s + Math.log(b.h / b.l) ** 2 / (4 * Math.log(2)), 0) / w));
  const size = C.at(-1).c * Math.exp(hour + sizes.reduce((s, x, i) => s + weights[i] * Math.log(x + 1e-5), 0)), m = expectedMove(C, T);
  assert.equal(m.p, C.at(-1).c); assert.ok(near(m.near, size * 0.97148) && near(m.far, size * 1.5179), `${JSON.stringify(m)} against ${size}`);
  assert.equal(MOVE.clock.length, 48); assert.ok(m.far > m.near && m.near > 0);
});

test('the hour is New York\'s, with its summer time, and the weekend has its own', () => {
  assert.equal(clockOf(Date.UTC(2026, 0, 14, 14)), 9); assert.equal(clockOf(Date.UTC(2026, 0, 14, 14, 59, 59)), 9); // winter: UTC − 5
  assert.equal(clockOf(Date.UTC(2026, 6, 15, 13)), 9); // summer: UTC − 4
  assert.equal(clockOf(Date.UTC(2026, 0, 14, 5)), 0); assert.equal(clockOf(Date.UTC(2026, 0, 14, 4)), 23);
  assert.equal(clockOf(Date.UTC(2026, 0, 17, 5)), 24); assert.equal(clockOf(Date.UTC(2026, 0, 19, 4)), 47); assert.equal(clockOf(Date.UTC(2026, 0, 19, 5)), 0); // Saturday 0:00, Sunday 23:00, Monday 0:00
  const seen = new Set(Array.from({ length: 24 * 7 }, (_, i) => clockOf(Date.UTC(2026, 0, 12) + i * H1))); assert.equal(seen.size, 48);
});

test('it grows with the market\'s own moves and with the price, and needs the last day alone: what is older changes nothing', () => {
  const calm = candles(400, T, 0.0005); seed = 7; const wild = candles(400, T, 0.003); assert.ok(expectedMove(wild, T).far > 3 * expectedMove(calm, T).far);
  const twice = calm.map((b) => ({ ...b, o: 2 * b.o, h: 2 * b.h, l: 2 * b.l, c: 2 * b.c })); assert.ok(near(expectedMove(twice, T).far, 2 * expectedMove(calm, T).far));
  assert.deepEqual(expectedMove(calm.slice(-288), T), expectedMove(calm, T));
  const flat = calm.map((b) => ({ ...b, o: 90_000, h: 90_000, l: 90_000, c: 90_000 })), m = expectedMove(flat, T); assert.ok(m.far > 0 && m.far < 20, 'a market that does not move at all: a few dollars, no bad number');
});

test('nothing is guessed: too few candles, one missing, an old one last or a broken one: not known', () => {
  const C = candles(400); assert.ok(expectedMove(C, T));
  for (const [list, at] of [[C.slice(-287), T], [C, T + M5], [C, T - M5], [C.toSpliced(-20, 1), T], [[], T], [null, T], [undefined, T]]) assert.equal(expectedMove(list, at), null);
  assert.equal(expectedMove(C.with(-3, { ...C.at(-3), h: NaN }), T), null); assert.equal(expectedMove(C.with(-3, { ...C.at(-3), l: 0 }), T), null);
  assert.ok(expectedMove(C.toSpliced(5, 1), T), 'a gap older than a day does not matter');
});

test('the feed: read once a candle, the same until the next one closes and after a reload; `passed` once price has been beyond the 8 of 10, either way', () => {
  const C = candles(1000), ctx = { openTime: T, closed: C }, p = C.at(-1).c, run = (h, l) => ({ t: T, o: p, h: p + h, l: p - l, c: p }), feed = new MoveFeed(), a = feed.value({ live: true, ctx, running: run(5, 5) }), { out } = feed.last;
  assert.deepEqual(a, { ...expectedMove(C, T), passed: false });
  for (const [h, l, passed] of [[a.far * 0.99, 0, false], [a.far * 1.01, 0, true], [0, a.far * 1.01, true], [a.near * 1.1, a.near * 1.1, false]]) assert.deepEqual(feed.value({ live: true, ctx, running: run(h, l) }), { ...a, passed });
  assert.equal(feed.last.out, out, 'not worked out again'); assert.deepEqual(new MoveFeed().value({ live: true, ctx, running: run(5, 5) }), a);
  const next = [...C.slice(1), { t: T, o: p, h: p * 1.004, l: p, c: p * 1.003 }], b = feed.value({ live: true, ctx: { openTime: T + M5, closed: next }, running: { t: T + M5, o: p * 1.003, h: p * 1.003, l: p * 1.003, c: p * 1.003 } });
  assert.equal(b.p, p * 1.003); assert.ok(b.far > a.far && !b.passed, 'the next candle: its own close, its own distance');
});

test('the feed: not live, no context yet or no running candle: not known; it never asks for anything', () => {
  const C = candles(1000), ctx = { openTime: T, closed: C }, running = { ...C.at(-1), t: T }, feed = new MoveFeed(), was = globalThis.fetch; let asked = 0; globalThis.fetch = () => { asked++; throw new Error('no'); };
  try { for (const o of [undefined, {}, { live: false, ctx, running }, { live: true, ctx: null, running }, { live: true, ctx: { openTime: T }, running }, { live: true, ctx, running: null }, { live: true, ctx: { openTime: T, closed: C.slice(-100) }, running }]) assert.equal(feed.value(o), null);
    assert.ok(feed.value({ live: true, ctx, running })); assert.equal(asked, 0); } finally { globalThis.fetch = was; }
});
