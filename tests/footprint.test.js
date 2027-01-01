import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOOT, FRAMES, SILENT, USUAL, footprint, opens, spanOf, spreadOver, steady, strengthOf, stuckIn, usualLead } from '../src/analyzers/footprint.js';
import { ABSORB, absorption } from '../src/analyzers/absorption.js';
import { flowNormalAt } from '../src/analyzers/volume.js';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { SecondStore } from '../src/store/secondStore.js';
import { FootFeed, RETRY_MS, RETRY_MOST_MS, WAIT } from '../src/data/footFeed.js';
import { AbsorbFeed, ABSORB_TIMEFRAMES, LATE_MS } from '../src/data/absorbFeed.js';
import { atrSeries } from '../src/analyzers/range.js';

/*
 * The Footprint (src/analyzers/footprint.js) of the running candles of M1 to H4, the Level Absorption (src/analyzers/absorption.js) of the last closed M1, M5 and M15 candles, and their feeds: what they read, when they ask for something (the
 * Footprint: once, the seconds missing before the running M5 candle; the Absorption: never) and when they say nothing.
 */
const S = 1000, M1 = 60_000, M5 = 300_000, M15 = 900_000, T = Date.UTC(2026, 0, 14, 15, 10);
let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} against ${b}`), sum = (a) => a.reduce((p, q) => p + q, 0);
/** A second at one price (or from l to h): bought and sold there. */
const sec = (i, price, buy, sell, h = price) => ({ t: T - M5 + i * S, o: price, h, l: price, c: h, v: buy + sell, bv: buy });
/** 300 seconds of a random walk that ends at `end`. */
function seconds(end = T, from = 90_000) { let c = from; return Array.from({ length: 300 }, (_, i) => { const o = c; c = o + 8 * (rnd() - 0.5); const v = rnd() < 0.1 ? 0 : 5 * rnd(); return v ? { t: end - (300 - i) * S, o, h: Math.max(o, c) + rnd(), l: Math.min(o, c) - rnd(), c, v, bv: v * rnd() } : { t: end - (300 - i) * S, o, h: o, l: o, c: (c = o), v: 0, bv: 0 }; }); }

/** sold(T) of these bars, added up one by one, as strengthOf asks for it; now: the bars from there on are not there yet. */
const soldOf = (bars, now) => (T) => bars.filter((b) => b.t >= T && b.t < now).reduce(([v, w], b) => [v + b.v, w + b.bv], [0, 0]);
const TFS = Object.keys(FRAMES), H4 = FRAMES.H4, flip = (b) => ({ ...b, bv: b.v - b.bv });
/** n finished minutes up to `end`, of a random walk; share(t): the part that is bought (a little more or less each time). */
function walk(end, n = 960, share = () => 0.5, wild = 0.2) { let c = 90_000; return Array.from({ length: n }, (_, i) => { const t = end - (n - i) * M1, o = c, v = 5 + 20 * rnd(); c = o + 30 * (rnd() - 0.5); return { t, o, h: Math.max(o, c) + 5 * rnd(), l: Math.min(o, c) - 5 * rnd(), c, v, bv: v * Math.min(1, Math.max(0, share(t) + wild * (rnd() - 0.5))) }; }); }
/** Seconds from `open` on, the same way. */
const ticks = (open, n, share = () => 0.5, wild = 0.6) => Array.from({ length: n }, (_, i) => { const t = open + i * S, p = 90_000 + 20 * Math.sin(i / 40), v = 0.4 * rnd(); return { t, o: p, h: p + 1, l: p - 1, c: p, v, bv: v * Math.min(1, Math.max(0, share(t) + wild * (rnd() - 0.5))) }; });

test('spreadOver: each bar\'s buys and sells at its own prices; nothing is lost, and what lies outside is nobody\'s', () => {
  const buy = [0], sell = [0]; spreadOver({ h: 110, l: 90, v: 10, bv: 6 }, 100, 5, buy, sell); near(buy[0], 1.5); near(sell[0], 1); spreadOver({ h: 80, l: 80, v: 9, bv: 9 }, 100, 5, buy, sell); near(buy[0], 1.5);
  const B = new Array(8).fill(0), A = new Array(8).fill(0); for (const b of [sec(0, 100, 1, 0), sec(1, 180, 0, 2), sec(2, 100, 4, 8, 120), sec(3, 145, 3, 1)]) spreadOver(b, 100, 10, B, A); [1 + 2, 2, 0, 0, 3, 0, 0, 0].forEach((v, i) => near(B[i], v)); [4, 4, 0, 0, 1, 0, 0, 2].forEach((v, i) => near(A[i], v));
  for (let k = 0; k < 30; k++) { const bars = seconds(), { lo, hi, v } = spanOf(bars), b = new Array(8).fill(0), a = new Array(8).fill(0); for (const x of bars) spreadOver(x, lo, (hi - lo) / 8, b, a); near(v, sum(bars.map((x) => x.v))); near(sum(b), sum(bars.map((x) => x.bv))); near(sum(a) + sum(b), v); }
  for (const x of [null, [], [sec(0, 100, 0, 0), sec(1, 110, 0, 0)], [sec(0, 100, 1, 1), sec(1, 100, 2, 0)], [sec(0, 100, 1, NaN), sec(1, 110, 1, 1)]]) assert.equal(spanOf(x), null);
});

test('the usual lead: as measured, the smaller the longer the stretch, straight between two lengths on the logarithm, never outside the table', () => {
  for (const [s, u] of USUAL) near(usualLead(s * S), u); for (let i = 1; i < USUAL.length; i++) assert.ok(USUAL[i][1] < USUAL[i - 1][1]); near(usualLead(Math.sqrt(300 * 600) * S), (0.315 + 0.264) / 2); assert.equal(usualLead(1), 0.857); assert.equal(usualLead(9 * H4), 0.114);
});

test('the strength: the eight running candles in stretches that share no trade, each lead against the usual one of its length; buyers and sellers alike', () => {
  const day = Date.UTC(2026, 0, 14), bars = walk(day + 12 * 3_600_000, 720).map((b) => ({ ...b, bv: b.v * rnd() }));
  for (const at of [61, 66, 71, 125, 187, 241, 299, 333, 366, 460, 719, 720]) { const now = day + at * M1, starts = [...new Set(Object.values(FRAMES).map((ms) => Math.floor((now - 1) / ms) * ms))].sort((a, b) => b - a), all = bars.filter((b) => b.t >= starts.at(-1) && b.t < now); assert.deepEqual([...new Set(opens(now))].sort((a, b) => b - a), starts);
    let end = now, S1 = 0, low = 0, top = 0, whole = 0; const T3 = starts.indexOf(opens(now)[1]), T5 = starts.indexOf(opens(now)[2]), T15 = starts.indexOf(opens(now)[3]), n = [0, 0], parts = starts.map((T, i) => { const own = all.filter((b) => b.t >= T && b.t < end), v = sum(own.map((b) => b.v)), z = (2 * sum(own.map((b) => b.bv)) - v) / v / usualLead(end - T); end = T; whole += v; S1 += Math.max(-FOOT.most, Math.min(FOOT.most, z)); if (i <= Math.max(T3, T5)) { low += z; n[0]++; } else if (i > T15) { top += z; n[1]++; } return z; });
    near(whole, sum(all.map((b) => b.v))); const r = strengthOf(soldOf(bars, now), now); assert.equal(r.n, starts.length); near(r.S, S1 / Math.sqrt(parts.length), 1e-6); near(r.small, low / Math.sqrt(n[0]), 1e-6); near(r.big, n[1] ? top / Math.sqrt(n[1]) : 0, 1e-6);
    const o = strengthOf(soldOf(bars.map(flip), now), now); for (const k of ['S', 'small', 'big']) near(o[k], -r[k], 1e-6); near(o.buyers, 1 - r.buyers, 1e-6); near(strengthOf(soldOf(bars, now), now, 2).small, r.small / 2, 1e-6); }
  // M3 opened before M5: its older part is a stretch of its own, not the M15 candle's
  const now = day + 366 * M1; assert.deepEqual(opens(now).slice(0, 4).map((T) => (now - T) / M1), [1, 3, 1, 6]); assert.equal(strengthOf(soldOf(bars, now), now).n, 4); // (M1 and M5; M3; M15 to H2; H4)
  assert.deepEqual(strengthOf(() => [0, 0], now), { n: 0, S: 0, small: 0, big: 0, buyers: 0.5 });
});

/** The words after these readings, `ms` apart. */
const say = (list, ms = FOOT.tick, from = SILENT) => list.map((r) => { from = steady(from, { n: 6, small: 0, big: 0, buyers: 0.5, ...(typeof r === 'number' ? { S: r } : { S: 0, ...r }) }, ms); return from; }), told = (w) => `${w.word}${w.level || ''}`, long = (x, n = 60) => new Array(n).fill(x);

test('the word: three steps for either side, EVEN under the first; a step stays until the strength is well under it', () => {
  for (const [x, a, b] of [[0.99, 'EVEN', 'EVEN'], [1, 'BUYERS1', 'SELLERS1'], [1.49, 'BUYERS1', 'SELLERS1'], [1.5, 'BUYERS2', 'SELLERS2'], [2, 'BUYERS3', 'SELLERS3'], [4, 'BUYERS3', 'SELLERS3']]) { assert.equal(told(say(long(x)).at(-1)), a); assert.equal(told(say(long(-x)).at(-1)), b); }
  const after = (from, x) => told(say([...long(from), ...long(x)]).at(-1)); for (const [from, x, word] of [[2.2, 1.55, 'BUYERS3'], [2.2, 1.45, 'BUYERS2'], [2.2, 1.05, 'BUYERS2'], [2.2, 0.95, 'BUYERS1'], [2.2, 0.55, 'BUYERS1'], [2.2, 0.45, 'EVEN'], [1.1, 0.55, 'BUYERS1'], [2.2, -0.9, 'EVEN'], [2.2, -1.1, 'SELLERS1']]) assert.equal(after(from, x), word, `${from} → ${x}`);
});

test('the word is calm: a jump of a few seconds changes nothing, another word is said once it has been true for ten seconds, and a real turn is told within a minute', () => {
  assert.deepEqual(new Set(say([...long(0), 2.5, 2.5, ...long(0)]).map(told)), new Set(['EVEN'])); const turn = say([...long(2.5), ...long(-2.5)]).slice(60).map(told), at = turn.findIndex((w) => w.startsWith('SELLERS')); assert.ok(at > 1 && at * 5 <= 60, `${at * 5} s`); assert.ok(!turn.slice(at).some((w) => !w.startsWith('SELLERS')) && turn.at(-1) === 'SELLERS3');
  const one = say([...long(0), ...long(1.5)]), first = one.findIndex((w) => w.step === 1), said = one.findIndex((w) => w.side === 1); assert.equal((said - first) * FOOT.tick, FOOT.wait);
});

test('SPLIT: both ends clearly against each other, then no side; NEW: with one or two stretches, at once, and nothing of before stays', () => {
  assert.equal(told(say(long({ S: 1.8, small: 2.5, big: -1.2 })).at(-1)), 'SPLIT'); assert.equal(told(say(long({ S: 1.8, small: 2.5, big: -0.9 })).at(-1)), 'BUYERS2'); assert.equal(told(say(long({ S: 1.8, small: 2.5, big: 1.2 })).at(-1)), 'BUYERS2'); const w = say(long({ S: -1.8, small: 1.5, big: -2 })).at(-1); assert.deepEqual([w.side, w.level, Math.sign(w.small), Math.sign(w.big)], [0, 0, 1, -1]);
  assert.equal(told(say([...long({ small: 2, big: -2 }), ...long({ small: 2, big: -0.6 })]).at(-1)), 'SPLIT', 'it stays until one end is well under it'); assert.equal(told(say([...long({ small: 2, big: -2 }), ...long({ small: 2, big: -0.4 })]).at(-1)), 'EVEN');
  for (const n of [0, 1, 2]) assert.equal(told(say([...long(3), { n, S: 3 }]).at(-1)), 'NEW'); assert.equal(told(say([...long(3), { n: 3, S: 3 }]).at(-1)), 'BUYERS3'); const fresh = say([...long(3), { n: 2, S: 3 }, -1.2]).at(-1); assert.equal(told(fresh), 'SELLERS1', 'read afresh'); near(fresh.S, -1.2);
});

const DAY = Date.UTC(2026, 0, 14), OPEN = DAY + 14.5 * 3_600_000; // (in the middle of the H4 candle that began at 12:00)
const at = (share, n = 400, open = OPEN) => footprint({ minutes: walk(open, 960, share), seconds: ticks(open, n, share), open, end: open + n * S });

test('footprint: the buyers in all eight, the sellers in all eight, nobody, or small against big; each timeframe\'s own share, as traded', () => {
  const late = (v) => (t) => (t >= OPEN - 6 * 3_600_000 ? v : 0.5), up = at(late(0.68)), down = at(late(0.32)), even = at(() => 0.5); assert.deepEqual([up.word, up.side, up.level, down.word, down.side, down.level], ['BUYERS', 1, 3, 'SELLERS', -1, 3]); assert.deepEqual([even.word, even.side, even.level], ['EVEN', 0, 0]); assert.ok(up.buyers > 60 && down.buyers < 40 && Math.abs(even.buyers - 50) < 6);
  const big = up.cells.slice(3); assert.ok(big.every((m) => m.side === 1 && Math.abs(m.share - 68) <= 2), JSON.stringify(big)); assert.ok(down.cells.slice(3).every((m) => m.side === -1 && Math.abs(m.share - 68) <= 2)); assert.ok(up.cells[7].z > up.cells[3].z, 'the same share says more in four hours than in some minutes');
  const split = at((t) => (t >= OPEN ? 0.95 : t >= OPEN - 6 * 3_600_000 ? 0.33 : 0.5), 890); assert.deepEqual([split.word, split.side, split.level, split.small, split.big], ['SPLIT', 0, 0, 1, -1]);
  for (let k = 0; k < 12; k++) { const n = 1 + Math.floor(898 * rnd()), wide = () => rnd(), minutes = walk(OPEN, 960, wide), secs = ticks(OPEN, n, wide), end = OPEN + n * S, f = footprint({ minutes, seconds: secs, open: OPEN, end }), all = [...minutes, ...secs]; assert.deepEqual(f.cells.map((m) => m.id), TFS);
    f.cells.forEach((m, i) => { const [v, bv] = soldOf(all, end)(opens(end)[i]); assert.equal(m.share, Math.round((100 * Math.max(bv, v - bv)) / v), `${n} ${m.id}`); assert.equal(m.side, m.z < FOOT.plain ? 0 : 2 * bv > v ? 1 : -1); assert.equal(m.same, i > 0 && opens(end)[i] === opens(end)[i - 1]); }); if (f.side) assert.ok(f.side * (f.buyers - 50) >= 0, 'the share under it never says the other side'); const o = footprint({ minutes: minutes.map(flip), seconds: secs.map(flip), open: OPEN, end }); assert.deepEqual([o.side, o.level, o.buyers + f.buyers === 100 || Math.abs(o.buyers + f.buyers - 100) <= 1], [-f.side || 0, f.level, true]); }
});

test('footprint: how unusual goes with the market: the same lead in a market that always leans far says less', () => {
  const calm = at((t) => (t >= OPEN - 5 * 3_600_000 ? 0.6 : 0.5), 400), minutes = walk(OPEN, 960, (t) => (t >= OPEN - 5 * 3_600_000 ? 0.6 : rnd() < 0.5 ? 0.02 : 0.98)), wild = footprint({ minutes, seconds: ticks(OPEN, 400, () => 0.6), open: OPEN, end: OPEN + 400 * S }); assert.ok(wild.cells[7].z < calm.cells[7].z / 1.5, `${wild.cells[7].z} ${calm.cells[7].z}`);
});

test('footprint: at an H4 open all eight candles hold the same few trades: NEW, whatever they say; three minutes later there is something to say', () => {
  const open = DAY + 16 * 3_600_000, minutes = walk(open, 960), one = footprint({ minutes, seconds: ticks(open, 50, () => 0.95, 0.1), open, end: open + 50 * S }); assert.deepEqual([one.word, one.side, one.level], ['NEW', 0, 0]); assert.ok(one.cells.every((m, i) => m.share === one.cells[0].share && m.same === i > 0 && !m.stuck) && one.cells[0].share > 88);
  assert.equal(footprint({ minutes, seconds: ticks(open, 100, () => 0.95), open, end: open + 100 * S }).word, 'NEW'); assert.notEqual(footprint({ minutes, seconds: ticks(open, 250, () => 0.95), open, end: open + 250 * S }).word, 'NEW'); assert.notEqual(footprint({ minutes, seconds: [], open, end: open }).word, 'NEW', 'at the open itself still the candles before');
});

test('footprint: trapped: one side well ahead at its own end of that candle and price far from there; of that timeframe alone, and only of the side that leads', () => {
  const b = (i, p, buys, sells) => ({ t: OPEN + i * S, o: p, h: p, l: p, c: p, v: buys + sells, bv: buys }), top = [b(0, 100, 1, 1), b(1, 180, 9, 1), b(2, 170, 9, 1)]; assert.equal(stuckIn([...top, b(3, 110, 1, 1)], 110), 1); assert.equal(stuckIn([...top, b(3, 132, 1, 1)], 132), 1); assert.equal(stuckIn([...top, b(3, 133, 1, 1)], 133), 0); const low = [b(0, 180, 1, 1), b(1, 100, 1, 9), b(2, 110, 1, 9)]; assert.equal(stuckIn(low, 148), -1); assert.equal(stuckIn(low, 147), 0); assert.equal(stuckIn([...top, ...low], 140), 0); assert.equal(stuckIn([], 5), 0);
  // the minutes at one price, then in the running M15 candle bought high up, and price falls back
  const minutes = walk(OPEN).map((x) => ({ ...x, h: 90_010, l: 89_990, c: 90_000 })), secs = ticks(OPEN, 500, () => 0.9).map((x, i) => { const p = i < 400 ? 90_100 + (i % 20) : 90_020; return { ...x, o: p, h: p, l: p, c: p }; }), f = footprint({ minutes, seconds: secs, open: OPEN, end: OPEN + 500 * S }), of = (id) => f.cells[TFS.indexOf(id)]; assert.ok(of('M15').stuck && of('M15').side === 1); assert.equal(of('M1').stuck, false, 'nothing of that is in the running minute');
  assert.ok(footprint({ minutes: minutes.map(flip), seconds: secs.map(flip), open: OPEN, end: OPEN + 500 * S }).cells.every((m) => !m.stuck), 'sellers high up are not stuck there');
});

test('footprint: nothing is guessed: too few minutes, the last one missing, a broken bar, nothing traded: not known; a minute the exchange does not have is one without a trade', () => {
  const minutes = walk(OPEN), secs = ticks(OPEN, 100), ok = { minutes, seconds: secs, open: OPEN, end: OPEN + 100 * S }; assert.ok(footprint(ok)); assert.ok(footprint({ ...ok, minutes: minutes.slice(-900) })); assert.ok(footprint({ ...ok, seconds: [], end: OPEN }));
  for (const x of [undefined, null, {}, { ...ok, minutes: minutes.slice(-899) }, { ...ok, minutes: minutes.slice(0, -1) }, { ...ok, minutes: [] }, { ...ok, minutes: null }, { ...ok, seconds: null }, { ...ok, end: OPEN - S }, { ...ok, end: NaN }, { ...ok, minutes: minutes.with(-7, { ...minutes.at(-7), v: NaN }) }, { ...ok, seconds: secs.with(5, { ...secs[5], bv: NaN }) }, { ...ok, minutes: minutes.map((b) => ({ ...b, v: 0, bv: 0 })), seconds: [] }]) assert.equal(footprint(x), null);
  const quiet = footprint({ ...ok, minutes: minutes.with(-40, { ...minutes.at(-40), v: 0, bv: 0 }) }); assert.deepEqual(footprint({ ...ok, minutes: minutes.toSpliced(-40, 1) }), quiet);
});

/** A store that holds these bars; ask(from, to): the exchange (unset: nothing may be asked). */
const store = (bars, ask = () => { throw new Error('it asked'); }) => { const s = new SecondStore({}, ask); for (const b of bars) s.bars.set(b.t, b); return s; };
const Q = Date.UTC(2026, 0, 14, 15, 0), M15_ALL = [0, 1, 2].flatMap((i) => seconds(Q + (i + 1) * M5)), upTo = (t) => M15_ALL.filter((b) => b.t < t), settle = async () => { for (let i = 0; i < 20; i++) await null; };
/** Seconds as one finished M1 candle, and what the E / I structure feed holds at `now`: the 999 finished minutes, the newest of M15_ALL's own seconds. */
const minuteOf = (t, L) => ({ t, h: Math.max(...L.map((b) => b.h)), l: Math.min(...L.map((b) => b.l)), c: L.at(-1).c, v: sum(L.map((b) => b.v)), bv: sum(L.map((b) => b.bv)) });
const BEFORE = walk(Q, 1000), minutesAt = (now, all = M15_ALL) => { const m = [...BEFORE]; for (let t = Q; t + M1 <= now; t += M1) { const L = all.filter((b) => b.t >= t && b.t < t + M1); if (L.length) m.push(minuteOf(t, L)); } return m.slice(-999); };
/** The feed at `now` (moved by the test), as the page calls it. M: the structure feed's M1 candles. */
function page(s, now, M = minutesAt) { const at = { now }, structures = { state: { M1: {} } }, feed = new FootFeed({ seconds: s, structures, now: () => at.now }); return { feed, at, read: (t = at.now, live = true) => { at.now = t; structures.state.M1.candles = M(t); return feed.value({ live, openTime: Math.floor(t / M5) * M5 }); } }; }
const whole = (t, secs = upTo(t)) => footprint({ minutes: BEFORE, seconds: secs, open: Q, end: t });

test('the footprint\'s feed: the finished minutes and the running M15 candle\'s seconds, to the last whole one, across its three M5 candles and on into the next; the same after a reload', () => {
  const s = store([]), p = page(s, Q); let n = 0;
  for (const t of [Q + 30 * S, Q + 299 * S, Q + M5 + 1 * S, Q + 2 * M5 - S, Q + 2 * M5 + 100 * S, Q + 3 * M5 - S]) { for (; n < M15_ALL.length && M15_ALL[n].t < t; n++) s.bars.set(M15_ALL[n].t, M15_ALL[n]); const a = p.read(t + 400); assert.deepEqual(a, whole(t), new Date(t).toISOString()); assert.ok(a.cells); assert.equal(p.read(t + 600), a, 'no second more: not worked out again'); assert.deepEqual(page(store(upTo(t)), t + 400).read(), a, 'the same after a reload'); }
  for (const b of M15_ALL) s.bars.set(b.t, b); const next = seconds(Q + 4 * M5), late = () => minutesAt(Q + 3 * M5 - M1), close = p.read(Q + 3 * M5 + 200); assert.deepEqual(close, footprint({ minutes: minutesAt(Q + 3 * M5), seconds: [], open: Q + 3 * M5, end: Q + 3 * M5 }), 'just opened: still what the close said'); whole(Q + 3 * M5).cells.forEach((m, i) => assert.equal(m.share, close.cells[i].share)); for (const b of next.slice(0, 40)) s.bars.set(b.t, b);
  const own = page(s, Q + 3 * M5 + 2 * S, late).read(), theirs = page(s, Q + 3 * M5 + 2 * S).read(); assert.equal(own.word, theirs.word); own.cells.forEach((m, i) => { assert.equal(m.share, theirs.cells[i].share); near(m.z, theirs.cells[i].z, 1e-6); }); // the last minute is not there yet: out of its own seconds
  const few = store(M15_ALL.slice(-20)); for (const b of next.slice(0, 40)) few.bars.set(b.t, b); assert.equal(page(few, Q + 3 * M5 + 2 * S, late).read(), WAIT, 'nor its seconds: nothing yet');
});

test('the footprint\'s feed: without the minutes nothing is said but that the seconds are there; not live, no store, nothing new for long: nothing; a quiet second is known, and what the store drops is kept', async () => {
  const t = Q + M5 + 60 * S, s = store(upTo(t)), p = page(s, t), a = p.read(); assert.ok(a.cells); assert.equal(p.read(t, false), null); assert.equal(p.read(t), a);
  let there = false; const late = page(store(upTo(t)), t, (now) => (there ? minutesAt(now) : [])); assert.equal(late.read(), WAIT); there = true; assert.deepEqual(late.read(t + 10), a, 'as soon as they are there, without a second more'); assert.equal(new FootFeed({ seconds: s, now: () => t }).value({ live: true, openTime: Q + M5 }), WAIT); assert.equal(page(store(upTo(t)), t, (now) => minutesAt(now).slice(-500)).read(), WAIT);
  for (const o of [undefined, {}, { live: true }, { live: true, openTime: null }, { live: true, openTime: NaN }]) assert.equal(p.feed.value(o), null); assert.equal(new FootFeed().value({ live: true, openTime: T }), null);
  assert.equal(p.read(t + 9 * S), a, 'no trade for some seconds: as it was'); assert.equal(p.read(t + 16 * S), null); await s.prune(t + 2 * M5); assert.equal(s.bars.size < 300, true); assert.equal(p.read(t), a);
  const e = store(upTo(t)); e.bars.set(t - 20 * S, { t: t - 20 * S, empty: true }); assert.ok(page(e, t).read().cells, 'a second known to be empty is known');
});

test('the footprint\'s feed: opened inside the M15 candle, the seconds before the running M5 candle are asked for once, in one request; until then nothing', async () => {
  const t = Q + 2 * M5 + 70 * S, asked = [], ask = async (from, to) => { asked.push([from, to]); return M15_ALL.filter((b) => b.t >= from && b.t < to); }, s = store(upTo(t).filter((b) => b.t >= Q + 2 * M5), ask), p = page(s, t);
  assert.equal(p.read(), null); assert.equal(p.read(t + 50), null); await settle(); assert.deepEqual(asked, [[Q, Q + 2 * M5]]); assert.deepEqual(p.read(t + 100), whole(t), 'as on a page that was open all the time');
  for (let i = 1; i < 60; i++) { for (const b of M15_ALL) if (b.t < t + i * S) s.bars.set(b.t, b); p.read(t + i * S); await settle(); } assert.equal(asked.length, 1);
  // a hole: only its own seconds; the last second of an M5 candle that is not proved complete yet: no request
  const h = store(upTo(t).filter((b) => b.t < Q + 100 * S || b.t >= Q + 130 * S), ask), g = page(h, t); asked.length = 0; assert.equal(g.read(), null); await settle(); assert.deepEqual(asked, [[Q + 100 * S, Q + 130 * S]]); assert.deepEqual(g.read(), whole(t));
  const c = store(upTo(Q + M5 - S)), k = page(c, Q + M5 + 500); assert.deepEqual(k.read(), whole(Q + M5 - S)); await settle();
});

test('the footprint\'s feed: the exchange does not answer: tried again after half a minute, then ever more seldom, and never two at once', async () => {
  const t = Q + M5 + 20 * S, times = []; let at = 0; const s = store(upTo(t).filter((b) => b.t >= Q + M5), async () => { times.push(at); throw new Error('no'); }), p = page(s, t);
  for (; at < 280; at++) { for (const b of M15_ALL) if (b.t >= Q + M5 && b.t < t + at * S) s.bars.set(b.t, b); assert.equal(p.read(t + at * S), null); p.read(); await settle(); } assert.deepEqual(times, [0, 30, 90, 210]); assert.deepEqual([RETRY_MS, RETRY_MOST_MS], [30_000, 300_000]);
});

test('the footprint out of single trades, by the page\'s own builder; the app gives the feed the E / I structure\'s candles, and it has no request, timer or clock of its own', () => {
  const made = [], builder = new SecondBarBuilder((b) => made.push(b)); let t = Q; builder.reset(t, 90_000); for (; t < Q + 2 * M5; t += 137 + Math.floor(500 * rnd())) builder.addTrade({ price: 90_000 + Math.round(4000 * rnd()) / 100, qty: rnd(), time: t, buyerIsMaker: rnd() < 0.5 });
  const f = page(store(made), Q + 2 * M5, () => BEFORE.slice(-999)).read(), end = made.at(-1).t + S; assert.deepEqual(f, whole(end, made)); assert.equal(f.cells[3].share, Math.round(100 * Math.max(...[made.map((b) => b.bv), made.map((b) => b.v - b.bv)].map(sum)) / sum(made.map((b) => b.v))));
  const file = (x) => readFileSync(new URL(`../${x}`, import.meta.url), 'utf8'), bare = (x) => file(x).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''); assert.match(file('src/main.js'), /new FootFeed\(\{ seconds: market\.seconds, structures, now: /); for (const x of ['src/analyzers/footprint.js', 'src/data/footFeed.js', 'src/ui/footDraw.js']) { assert.ok(file('sw.js').includes(`'./${x}'`)); assert.doesNotMatch(bare(x), /fetch\(|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|setInterval|setTimeout|Math\.random/, x); }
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
const asker = (state, now, times = null) => { const at = { now }, feed = new AbsorbFeed({ structures: { state }, times, now: () => at.now }); return { at, feed, read: (level = LEVEL, live = true) => feed.value({ live, level }) }; };

test('absorption: the same rule on M1 and M15: their own last three candles, their own ATR, the usual volume of a candle as long as theirs', () => {
  const m1 = minutes(T, 60).map((x) => ({ ...x, v: 30, bv: 12 })), m15 = quarters(), M5s = absorption({ m1, m15, T, level: LEVEL }); assert.deepEqual(absorption({ m1, m15, T, level: LEVEL, ms: M5 }), M5s);
  const one = absorption({ m1, m15, T, level: LEVEL, ms: M1 }); near(one.force, (3 * 18 * 0.5) / 10, 1e-6); assert.equal(one.t, T); // 3 minutes; a side's usual M1 candle: 10
  const Q15 = Date.UTC(2026, 0, 14, 15, 0), q1 = minutes(Q15, 60).map((x) => ({ ...x, v: 30, bv: 12 })), q = quarters(999, Q15), long = absorption({ m1: q1, m15: q, T: Q15, level: LEVEL, ms: M15 }); near(long.force, (45 * 18 * 0.5) / 150, 1e-6); // 45 minutes; 150
  assert.ok(absorption({ m1: q1.slice(-46), m15: q, T: Q15, level: LEVEL, ms: M15 })); assert.equal(absorption({ m1: q1.slice(-45), m15: q, T: Q15, level: LEVEL, ms: M15 }), null); assert.ok(absorption({ m1: m1.slice(-4), m15, T, level: LEVEL, ms: M1 })); assert.equal(absorption({ m1: m1.slice(-3), m15, T, level: LEVEL, ms: M1 }), null);
});

test('the absorption\'s feed: each timeframe once at its own close, the same after a reload; not live, no level, no candles: nothing; it never asks for anything', () => {
  const state = held(), was = globalThis.fetch, p = asker(state, T + 3 * S); let asked = 0; globalThis.fetch = () => { asked++; throw new Error('no'); };
  try { const a = p.read({ ...LEVEL, d: 0.3 }), { M1: { candles: m1 }, M15: { candles: m15 } } = state, q = Math.floor(T / M15) * M15; assert.deepEqual(Object.keys(a), Object.keys(ABSORB_TIMEFRAMES));
    assert.deepEqual(a, { M3: null, M30: null, H1: null, H2: null, H4: null, M1: absorption({ m1, m15, T, level: { ...LEVEL, a: atrSeries(m1).at(-1) }, ms: M1 }), M5: absorption({ m1, m15, T, level: LEVEL }), M15: absorption({ m1, m15, T: q, level: { ...LEVEL, a: atrSeries(m15).at(-1) }, ms: M15 }) }); assert.ok(a.M1 && a.M5 && a.M15); assert.equal(p.read({ ...LEVEL, d: 0.7, st: 'TESTING' }), a, 'the distance to the price now changes nothing'); assert.deepEqual(asker(state, T + 40 * S).read(), a);
    // a minute more: M1 alone is read again
    state.M1 = { candles: [...m1, { ...m1.at(-1), t: T, v: 9e6 }], last: T }; p.at.now = T + M1 + 2 * S; const b = p.read(); assert.notEqual(b.M1, a.M1); assert.equal(b.M1.t, T + M1); assert.equal(b.M5, a.M5); assert.equal(b.M15, a.M15); assert.equal(p.read({ price: 90_010, a: 40 }).M5.side, -1, 'another level: read again');
    for (const o of [undefined, {}, { live: false, level: LEVEL }, { live: true, level: null }, { live: true, level: { price: 80_000, a: 40 } }]) assert.equal(p.feed.value(o), null); assert.equal(new AbsorbFeed().value({ live: true, level: LEVEL }), null); assert.equal(asker({ M1: {}, M15: {} }, T).read(), null); assert.equal(asked, 0);
  } finally { globalThis.fetch = was; }
});

test('the absorption\'s feed on M1 to H4: the very same rule over each timeframe\'s last three finished candles, its own ATR; above M15 the usual volume is the mean of every quarter they cover; no candles of it, or too few minutes: not known', () => {
  const end = Date.UTC(2026, 0, 14, 16, 0), state = held(end, 999), { M1: { candles: m1 }, M15: { candles: m15 } } = state, groups = (ms) => Array.from({ length: 60 }, (_, i) => ({ t: end - (60 - i) * ms, o: 90_000, c: 90_000, h: 90_030 + ms / 1e6 + 9 * Math.sin(i), l: 89_970 }));
  const LONG = { M3: 3 * M1, M30: 30 * M1, H1: 60 * M1, H2: 120 * M1, H4: 240 * M1 }, asked = { state: Object.fromEntries(Object.entries(LONG).map(([id, ms]) => [id, { candles: groups(ms) }])) }, times = { asked }, a = asker(state, end + 3 * S, times).read(); assert.deepEqual(Object.keys(a), ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4']);
  for (const [id, ms] of Object.entries(LONG)) { const own = { ...LEVEL, a: atrSeries(asked.state[id].candles).at(-1) }, one = absorption({ m1, m15, T: end, level: own, ms }); assert.ok(a[id], id); assert.equal(a[id].t, end); assert.deepEqual([a[id].side, a[id].word === 'UNSURE'], [one.side, one.word === 'UNSURE']);
    if (ms <= M15) { assert.deepEqual(a[id], one); continue; } const usual = Array.from({ length: (3 * ms) / M15 }, (_, k) => flowNormalAt(m15, end - (k + 1) * M15)); near(a[id].force / one.force, (usual[0] * usual.length) / usual.reduce((p, q) => p + q, 0), 1e-9); }
  const later = asker(state, end + 3 * S, { asked: { state: { ...asked.state, H1: { candles: [] }, H2: { candles: asked.state.H2.candles.slice(0, -1) } } } }).read(); assert.equal(later.H1, null); assert.equal(later.H2.t, end - 120 * M1, 'its newest candle is not there yet: the close before'); assert.deepEqual(later.H4, a.H4);
  assert.equal(asker({ ...state, M1: { ...state.M1, candles: m1.slice(-720) } }, end + 3 * S, times).read().H4, null, 'H4 needs 721 minutes'); assert.ok(asker({ ...state, M1: { ...state.M1, candles: m1.slice(-721) } }, end + 3 * S, times).read().H4);
  const p = asker(state, end + 3 * S, times), first = p.read(); assert.equal(p.read({ ...LEVEL, d: 0.9 }), first); p.at.now = end + 240 * M1 + LATE_MS - 1; assert.deepEqual(Object.values(p.read()).map((x) => +!!x), [0, 0, 0, 0, 0, 0, 0, 1], 'each stands until its own next close');
});

test('the absorption\'s feed: at an M15 close the reading before stays the few seconds until the new candles are there; a close that does not come: after a minute not known', () => {
  const end = Date.UTC(2026, 0, 14, 15, 15), before = held(end - M1), after = held(end), state = { ...before }, p = asker(state, end - 5 * S), a = p.read(); assert.equal(a.M15.t, end - M15); p.at.now = end + S; assert.equal(p.read(), a);
  state.M1 = after.M1; const mid = p.read(); assert.deepEqual([mid.M1.t, mid.M5.t, mid.M15.t], [end, end, end - M15], 'the minute is there, the quarter not yet'); state.M15 = after.M15; const b = p.read(); assert.deepEqual([b.M1.t, b.M5.t, b.M15.t], [end, end, end]); assert.deepEqual(asker({ ...after }, end + 9 * S).read(), b, 'the same after a reload');
  const other = asker({ M1: before.M1, M15: after.M15 }, end + S).read(); assert.equal(other.M15.t, end - M15); assert.deepEqual(other.M15, a.M15, 'the quarter is there first: the same reading');
  const late = asker({ ...after }, end); for (const [now, has] of [[end + M1 + LATE_MS - 1, [1, 1, 1]], [end + M1 + LATE_MS, [0, 1, 1]], [end + M5 + LATE_MS, [0, 0, 1]]]) { late.at.now = now; { const { M1: one, M5: five, M15: long } = late.read(); assert.deepEqual([one, five, long].map((x) => +!!x), has); } } late.at.now = end + M15 + LATE_MS; assert.equal(late.read(), null);
});
