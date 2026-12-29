import test from 'node:test';
import assert from 'node:assert/strict';
import { TEN, TEN_KEYS, TEN_NEEDS, tenMeasures, tenOf, secondsOf, outside } from '../src/analyzers/ten.js';

/*
 * The ten snap-back engines' rules (src/analyzers/ten.js) on made candles. That the very same code gives what was measured in the exchange's own archives is checked by research/ten/ (README.md).
 */
const M1 = 60_000, M5 = 300_000, M15 = 900_000, T = Date.UTC(2026, 8, 15, 14, 30), near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
let q = 7; const rnd = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 2 ** 32; };
/** A quiet market's M1 candles up to T, and the M5 and M15 ones made of them; `last` changes the newest minutes' closes. */
function market({ n = 999 * 5, end = T, last = [], drift = 0 } = {}) {
  let p = 60_000; const m1 = [];
  for (let i = 0; i < n; i++) { const o = p, more = i - n + last.length, c = more >= 0 ? last[more] : 60_000 + 60 * Math.sin(i / 37) + 40 * Math.sin(i / 7) + 20 * (rnd() - 0.5) + drift * i; m1.push({ t: end - (n - i) * M1, o, h: Math.max(o, c) + 4, l: Math.min(o, c) - 4, c, v: 5 + 5 * rnd(), bv: 4 }); p = c; }
  const group = (k) => { const ms = k * M1, out = []; for (const b of m1) { const t = Math.floor(b.t / ms) * ms, g = out.at(-1); if (g?.t === t) { g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); g.c = b.c; g.v += b.v; } else out.push({ ...b, t }); } return out.filter((b) => b.t + ms <= end && b.t >= m1[0].t); };
  return { T: end, m1: m1.slice(-999), m5: group(5).slice(-999), m15: group(15) };
}
/** The same market upside down (every price as its share of 60,000 turned over). */
const flip = (L) => L.map((b) => ({ ...b, o: 36e8 / b.o, h: 36e8 / b.l, l: 36e8 / b.h, c: 36e8 / b.c })), over = (m) => ({ ...m, m1: flip(m.m1), m5: flip(m.m5), m15: flip(m.m15) });
const UP = [60_150, 60_170, 60_200, 60_230, 60_260], read = (m, more = {}) => tenOf(tenMeasures({ ...m, ...more }));
/** The open interest at the last closes: it goes up and down a little, and by `x` (a share) over the last three. */
const interest = (x) => Array.from({ length: TEN_NEEDS.interest }, (_, i) => 80_000 * (1 + 0.001 * Math.sin(i * 2.3)) * (i === TEN_NEEDS.interest - 1 ? 1 + x : 1));

test('the ten in their order, and what they are read from', () => {
  assert.deepEqual([...TEN_KEYS], ['TRAP', 'M15', 'EXIT', 'LADR', 'BOOK', 'FUSE', 'GRND', 'FAIR', 'AREA', 'HIDE']); assert.ok(Object.isFrozen(TEN)); assert.equal(TEN.lit, 4);
  const x = read(market()); assert.deepEqual(Object.keys(x.engines), [...TEN_KEYS]); for (const k of ['EXIT', 'BOOK', 'HIDE']) assert.equal(x.engines[k], null, `${k}: nobody told`); for (const k of TEN_KEYS) if (x.engines[k]) { assert.ok([-1, 0, 1].includes(x.engines[k].on)); assert.ok(Math.abs(x.engines[k].lean) <= 1); if (x.engines[k].on) assert.equal(Math.sign(x.engines[k].lean), x.engines[k].on); }
  assert.equal(x.net, TEN_KEYS.reduce((s, k) => s + (x.engines[k]?.on ?? 0), 0));
});

test('TRAP: a close beyond the four hours before that candle says back; inside it only leans, the more the nearer; M15 only at a quarter', () => {
  const m = market({ last: UP }), hi = Math.max(...m.m5.slice(-49, -1).map((b) => b.h)); assert.ok(m.m5.at(-1).c > hi); assert.equal(T % M15, 0); const x = read(m); assert.deepEqual([x.engines.TRAP, x.engines.M15], [{ on: -1, lean: -1 }, { on: -1, lean: -1 }]);
  const five = market({ end: T + M5, last: UP }), y = read(five); assert.equal(y.engines.TRAP.on, -1); assert.deepEqual(y.engines.M15, { on: 0, lean: 0 }, 'not at a quarter');
  const to = (c) => { const L = m.m5.with(-1, { ...m.m5.at(-1), c }); return read({ ...m, m5: L }).engines.TRAP; }; assert.deepEqual(to(hi), { on: 0, lean: -0.95 }, 'at the high itself it is not beyond'); const r = [hi - 5, hi - 20, hi - 40].map((c) => to(c).lean); assert.ok(r[0] < r[1] && r[1] < r[2] && r[2] <= 0, r.join());
  const own = { ...m.m5.at(-1), h: hi + 900 }; assert.equal(read({ ...m, m5: m.m5.with(-1, own) }).engines.TRAP.on, -1, 'the candle\'s own wick is not in its window');
});

test('EXIT and BOOK: that trap with something beside it, and never without the trap', () => {
  const trap = market({ last: UP }), calm = market(); assert.equal(read(calm).engines.TRAP.on, 0);
  assert.equal(read(trap, { interest: interest(-0.004) }).engines.EXIT.on, -1); const more = read(trap, { interest: interest(0.004) }).engines.EXIT; assert.deepEqual([more.on, Math.abs(more.lean)], [0, 0], 'positions were opened'); assert.equal(read(calm, { interest: interest(-0.004) }).engines.EXIT.on, 0);
  const B = (x) => [0.02, -0.02, 0.01, -0.01, 0, 0, x]; assert.equal(read(trap, { book: B(-0.2) }).engines.BOOK.on, -1, 'offers fill up over the break'); assert.equal(read(trap, { book: B(0.2) }).engines.BOOK.on, 0, 'the book goes with it'); assert.equal(read(trap, { book: B(-0.07) }).engines.BOOK.on, 0); assert.ok(read(trap, { book: B(-0.07) }).engines.BOOK.lean < -0.8); assert.equal(read(calm, { book: B(-0.2) }).engines.BOOK.on, 0);
  for (const book of [null, [], B(NaN), [NaN, NaN, NaN, NaN, 0, 0, -0.2]]) assert.equal(read(trap, { book }).engines.BOOK, null); for (const oi of [null, interest(0).slice(1), interest(0).map((x, i) => (i % 5 ? x : NaN)), interest(0).with(-1, NaN), interest(0).map(() => 80_000)]) assert.equal(read(trap, { interest: oi }).engines.EXIT, null);
  assert.ok(read(trap, { interest: interest(-0.004).with(40, NaN) }).engines.EXIT, 'one missing long ago does not matter');
});

test('LADR: three of the five windows broken the same way; the longest is read on in the M15 candles, and without them it is not broken', () => {
  const m = market({ n: 11_000, last: UP }); assert.equal(m.m5.length, 999); assert.equal(tenMeasures(m).rungs, -5); assert.equal(tenMeasures({ ...m, m15: null }).rungs, -4); assert.equal(tenMeasures({ ...m, m15: m.m15.slice(-300) }).rungs, -4, 'they do not go back far enough');
  const at = m.m15.findLastIndex((b) => b.t < T - 5 * 24 * 12 * M5), old = m.m15.with(at, { ...m.m15[at], h: 61_000 }); assert.equal(tenMeasures({ ...m, m15: old }).rungs, -4, 'a high five days ago'); const out = m.m15.with(0, { ...m.m15[0], h: 61_000 }); assert.ok(m.m15[0].t < T - M5 - 2016 * M5); assert.equal(tenMeasures({ ...m, m15: out }).rungs, -5, 'older than seven days');
  for (const [rungs, on, lean] of [[-5, -1, -1], [-3, -1, -1], [-2, 0, -2 / 3], [0, 0, 0], [3, 1, 1]]) assert.deepEqual(tenOf({ ...tenMeasures(m), rungs }).engines.LADR, { on, lean });
});

test('the five that stand alone: far enough against a run, and how near to it', () => {
  const run = market({ last: Array.from({ length: 60 }, (_, i) => 60_050 + 12 * i) }), m = tenMeasures(run), x = tenOf(m); assert.ok(m.ran < 0 && m.fair < 0 && m.push1 < 0 && m.area < 0); for (const k of ['FUSE', 'GRND', 'FAIR', 'AREA']) assert.equal(x.engines[k].on, -1, k); assert.ok(x.net <= -5);
  const base = { ...m, ran: 0, fair: 0, push1: 0, push4: 0, area: 0, hide: 0 }, of = (o) => tenOf({ ...base, ...o }).engines; near(of({ push1: 0.2675 }).GRND.lean, 0.5); assert.deepEqual(of({ push1: 0.535 }).GRND, { on: 1, lean: 1 }); assert.equal(of({ fair: -2.85 }).FAIR.on, 0); assert.equal(of({ fair: -2.86 }).FAIR.on, -1); assert.equal(of({ area: 1.9 }).AREA.on, 1);
  near(of({ ran: 1.05 }).FUSE.lean, 1 / 3.78); assert.deepEqual(of({ ran: 99 }).FUSE.on, 0, 'one part alone, however big, is cut at three'); assert.equal(of({ ran: 99, fair: 1.68 }).FUSE.on, 1);
});

test('FAIR: the average price of the UTC day the last candle opened in, each candle by its volume', () => {
  const m = market({ end: Date.UTC(2026, 8, 15, 0, 10) }), D = Date.UTC(2026, 8, 15), day = m.m5.filter((b) => b.t >= D); assert.equal(day.length, 2); const v = day[0].v + day[1].v, avg = day.reduce((s, b) => s + (b.v * (b.h + b.l + b.c)) / 3, 0) / v, x = tenMeasures(m).fair;
  assert.equal(Math.sign(x), -Math.sign(m.m5.at(-1).c - avg)); const at = market({ end: D }), all = at.m5.filter((b) => b.t >= D - 86_400_000); assert.equal(all.length, 288, 'at midnight: the whole day that ends'); assert.ok(Number.isFinite(tenMeasures(at).fair));
});

test('AREA: nothing inside the prices of most of the volume; outside, how far', () => {
  const flat = Array.from({ length: 288 }, (_, i) => ({ h: 60_300 - (i % 2) * 200, l: 60_000 - (i % 2) * 200, v: 10 })); assert.equal(outside(flat, Math.log(60_020)), 0); const up = outside(flat, Math.log(61_000)), down = outside(flat, Math.log(59_000)); assert.ok(up > 0.01 && up < 0.017 && down < -0.01 && down > -0.02, `${up} ${down}`); near(outside(flat, Math.log(61_100)) - up, Math.log(611 / 610));
});

test('HIDE: with the side that is there in more of the seconds, against the one with the money', () => {
  const bars = Array.from({ length: 900 }, (_, i) => (i % 3 === 0 ? { v: 9, bv: 1, c: 60_000 } : { v: 1, bv: 0.9, c: 60_000 })), s = secondsOf([...bars, { v: 0, bv: 0, c: 60_000 }, { v: 2, bv: 1, c: 60_000 }]); assert.deepEqual([s.up, s.down], [600, 300]); near(s.all, (300 * 9 + 600 + 2) * 60_000, 1e-3); assert.ok(s.net < 0);
  assert.equal(read(market(), { seconds: s }).engines.HIDE.on, 1); assert.equal(read(market(), { seconds: { up: 300, down: 600, net: -s.net, all: s.all } }).engines.HIDE.on, -1); for (const x of [null, { up: 0, down: 0, net: 0, all: 0 }]) assert.equal(read(market(), { seconds: x }).engines.HIDE, null);
});

test('the same market upside down says the same with the other sign', () => {
  const s = { up: 520, down: 210, net: -4e7, all: 9e7 }, book = [0.1, 0, 0.05, 0.1, -0.02, 0.03, -0.3], oi = interest(-0.003);
  for (const last of [UP, [], Array.from({ length: 30 }, (_, i) => 60_040 - 9 * i)]) { const m = market({ last }), a = read(m, { seconds: s, book, interest: oi }), b = read(over(m), { seconds: { up: s.down, down: s.up, net: -s.net, all: s.all }, book: book.map((x) => -x), interest: oi }); for (const k of TEN_KEYS) { if (k === 'AREA') continue; assert.equal(a.engines[k].on, b.engines[k].on ? -b.engines[k].on : 0, k); near(a.engines[k].lean, -b.engines[k].lean, k === 'FAIR' || k === 'FUSE' ? 0.01 : 1e-6); }
    assert.ok(a.engines.AREA.lean * b.engines.AREA.lean <= 0, 'AREA: the other side too, but its prices lie on steps, so how far is not the very same'); }
});

test('nothing is guessed: a candle that is missing, or lists that do not end at T: nothing at all', () => {
  const m = market(); assert.ok(read(m)); for (const bad of [{ m5: null }, { m1: [] }, { m5: m.m5.slice(0, -1) }, { m1: m.m1.slice(0, -1) }, { m5: m.m5.toSpliced(-5, 1) }, { m1: m.m1.toSpliced(-100, 1) }, { m5: m.m5.slice(-TEN_NEEDS.M5 + 1) }, { T: T + M5 }]) assert.equal(tenMeasures({ ...m, ...bad }), null); assert.equal(tenOf(null), null); assert.ok(read({ ...m, m5: m.m5.slice(-TEN_NEEDS.M5), m1: m.m1.slice(-TEN_NEEDS.M1) }), 'the least it needs');
});

test('nothing is looked up ahead: candles after T change nothing because they are refused', () => {
  const m = market(), next = { ...m.m5.at(-1), t: T }; assert.equal(tenMeasures({ ...m, m5: [...m.m5, next] }), null);
});
