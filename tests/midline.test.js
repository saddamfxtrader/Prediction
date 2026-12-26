import test from 'node:test';
import assert from 'node:assert/strict';
import { MIDLINE, LIST, HOW_MANY, INVERSE, NO_SOURCE, TOO_SLOW, VOTERS, mark, voteOf, countVotes, ownMarks, bookMark, advanceMark, ethMarks, interestMark, liquidationMark, optionName, optionsRead, ownAverage, premiumMark } from '../src/analyzers/midline.js';

/* The Midline engine's one rule (src/analyzers/midline.js): over the Middle Level BUY, under it SELL, on it or without data no vote; and every indicator's own Middle Level. */
const M5 = 300_000, H1 = 3_600_000, DAY = 86_400_000, T = Date.UTC(2026, 11, 24, 14, 35), OWN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 23];
/** 1000 finished candles that end at T; each one's close is f(how many candles before the last), its volume v, of which the share `buys` was bought. */
const candles = (f, { v = 2, buys = 0.5, wick = 1, n = 1000 } = {}) => Array.from({ length: n }, (_, i) => { const k = n - 1 - i, o = f(k + 1), c = f(k); return { t: T - (k + 1) * M5, o, c, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, v, bv: v * buys }; });
const RISE = candles((k) => 50_000 - 5 * k, { buys: 0.6 }), FALL = candles((k) => 50_000 + 5 * k, { buys: 0.4 }), FLAT = candles(() => 100.5, { wick: 0 }); // (the middle of a price bin of the Volume Profile, where its POC can stand)

const COUNTED = LIST.map((_, no) => no).filter((no) => no && !NO_SOURCE.includes(no) && !TOO_SLOW.includes(no));

test('the list is the owner\'s 36, of which 26 can vote; the vote of each: over its Middle Level BUY, under it SELL (three are turned over), exactly on it or without data none', () => {
  assert.equal(HOW_MANY, 36); assert.equal(LIST.length, 37); assert.equal(new Set(LIST).size, 37); assert.deepEqual(INVERSE, [17, 18, 35]); assert.deepEqual(NO_SOURCE, [25, 29, 32, 34]); assert.deepEqual(TOO_SLOW, [13, 27, 28, 30, 31, 36]); assert.equal(VOTERS, 26); assert.equal(COUNTED.length, 26);
  for (const no of [...NO_SOURCE, ...TOO_SLOW]) for (const m of [[1, 0], [0, 1], [0, 0], null]) assert.equal(voteOf(no, m), null, `${LIST[no]} never votes`);
  for (const no of COUNTED) for (const middle of [0, 50, 1, 48_000.5, -3]) {
    const s = INVERSE.includes(no) ? -1 : 1; assert.equal(voteOf(no, [middle + 0.001, middle]), s, LIST[no]); assert.equal(voteOf(no, [middle - 0.001, middle]), -s, LIST[no]); assert.equal(voteOf(no, [middle, middle]), 0, LIST[no]);
    for (const none of [null, undefined, [NaN, middle], [middle, undefined], [Infinity, middle], [null, middle]]) assert.equal(voteOf(no, none), null, LIST[no]);
  }
  assert.equal(mark(NaN, 1), null); assert.equal(mark(1, undefined), null); assert.deepEqual(mark(2, 1), [2, 1]);
});

test('every vote is one vote: how far over or under does not count, and what does not vote is on neither card', () => {
  const all = (f) => Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, f(i + 1)])), up = (no) => (INVERSE.includes(no) ? [0, 1] : [1, 0]), down = (no) => up(no).toReversed();
  assert.deepEqual(countVotes(all(up)), { buy: 26, sell: 0 }); assert.deepEqual(countVotes(all(down)), { buy: 0, sell: 26 }); assert.deepEqual(countVotes({}), { buy: 0, sell: 0 });
  for (const no of COUNTED) { assert.deepEqual(countVotes({ ...all(up), [no]: down(no) }), { buy: 25, sell: 1 }); assert.deepEqual(countVotes({ ...all(up), [no]: down(no).map((x) => 1e9 * x) }), { buy: 25, sell: 1 }); assert.deepEqual(countVotes({ ...all(up), [no]: null }), { buy: 25, sell: 0 }); assert.deepEqual(countVotes({ ...all(up), [no]: [7, 7] }), { buy: 25, sell: 0 }); }
  for (const no of [...NO_SOURCE, ...TOO_SLOW]) assert.deepEqual(countVotes({ ...all(up), [no]: down(no) }), { buy: 26, sell: 0 });
});

test('the eleven of the app\'s own candles: a steady rise is BUY, a steady fall SELL, a market that does not move is no vote, for each of them', () => {
  const up = ownMarks(RISE, T), down = ownMarks(FALL, T), flat = ownMarks(FLAT, T); assert.deepEqual(Object.keys(up).map(Number), OWN);
  for (const no of OWN) { assert.equal(voteOf(no, up[no]), 1, `${LIST[no]} rises`); assert.equal(voteOf(no, down[no]), -1, `${LIST[no]} falls`); assert.ok(!voteOf(no, flat[no]), `${LIST[no]} flat: ${flat[no]}`); }
  assert.deepEqual([3, 5].map((no) => up[no][1]), [50, 50]); assert.deepEqual([2, 6, 23].map((no) => up[no][1]), [0, 0, 0]);
  const still = ownMarks(candles(() => 100.75, { wick: 1 }), T); assert.deepEqual(still[2], [0, 0], 'neither side moves: on it'); assert.deepEqual(still[3], [50, 50]); assert.deepEqual(still[9][0], still[9][1]);
});

test('the Middle Levels are what their names say', () => {
  const up = ownMarks(RISE, T), c = RISE.at(-1).c, midnight = Date.UTC(2026, 11, 24), today = RISE.filter((b) => b.t >= midnight), before = RISE.filter((b) => b.t >= midnight - DAY && b.t < midnight); assert.equal(before.length, 288);
  for (const no of [1, 4, 7, 8, 9, 10]) assert.equal(up[no][0], c); assert.ok(Math.abs(up[9][1] - (before.at(-1).h + before[0].l + before.at(-1).c) / 3) < 1e-9); assert.ok(Math.abs(up[6][0] - today.length * 0.4) < 1e-9); assert.equal(up[5][0], 100);
  assert.ok(Math.abs(up[10][1] - (RISE.at(-1).h + RISE[0].l) / 2) < 1e-9); let e = RISE[0].c; for (const b of RISE) e += (2 / 51) * (b.c - e); assert.ok(Math.abs(up[1][1] - e) < 1e-9);
  // Seasonality: only this hour of the day, on the three days before
  const hour = RISE.map((b) => { const k = (T - T % H1 - (b.t - b.t % H1)) / DAY; return [1, 2, 3].includes(k) ? { ...b, o: 100, c: 99 } : b; }); assert.equal(voteOf(23, ownMarks(hour, T)[23]), -1); assert.ok(Math.abs(ownMarks(hour, T)[23][0] + 100) < 1e-9);
});

test('only finished M5 candles that end at T are read; without them, or with too few, nothing is said', () => {
  for (const C of [null, undefined, [], RISE.slice(0, -1), [...RISE, { ...RISE.at(-1), t: T }], RISE.slice(-299)]) assert.deepEqual(ownMarks(C, T), {});
  assert.equal(ownMarks(RISE.slice(-400), T)[9], null, 'yesterday is not whole'); assert.equal(ownMarks(RISE.slice(-400), T)[23], null); assert.deepEqual(ownMarks(RISE, T), ownMarks(structuredClone(RISE), T));
});

test('Depth of Market: the bids\' share, as far from the price as both sides reach and never farther than half a percent', () => {
  const side = (s, qty, n = 100, step = 1) => Array.from({ length: n }, (_, i) => [String(50_000 + s * (i + 1) * step), String(qty)]);
  assert.deepEqual(bookMark({ bids: side(-1, 3), asks: side(1, 1) }), [75, 50]); assert.equal(voteOf(11, bookMark({ bids: side(-1, 1), asks: side(1, 2) })), -1); assert.equal(voteOf(11, bookMark({ bids: side(-1, 2), asks: side(1, 2) })), 0);
  assert.equal(voteOf(11, bookMark({ bids: side(-1, 2, 100, 5), asks: side(1, 2, 100) })), -1, 'the bids beyond the asks\' reach do not count'); assert.deepEqual(bookMark({ bids: [...side(-1, 1, 200), ['49000', '1e9']], asks: [...side(1, 1, 200), ['51000', '1']] }), [50, 50]);
  for (const x of [undefined, {}, { bids: [], asks: side(1, 1) }]) assert.equal(bookMark(x), null);
});

test('Advance/Decline: the share of coins that rose in a day', () => {
  const of = (up, down, same = 0) => advanceMark([...Array(up).fill(['1', '2']), ...Array(down).fill(['2', '1']), ...Array(same).fill(['2', '2'])].map(([openPrice, lastPrice]) => ({ openPrice, lastPrice })));
  assert.deepEqual(of(15, 5), [75, 50]); assert.equal(voteOf(20, of(5, 15)), -1); assert.equal(voteOf(20, of(10, 10)), 0); assert.equal(of(14, 0), null, 'too few'); assert.equal(advanceMark(null), null); assert.equal(advanceMark(Array(20).fill({ openPrice: '0', lastPrice: 'x' })), null);
});

test('Relative Strength and Correlation against ETH', () => {
  const wave = (k) => Math.sin(k), btc = candles((k) => 50_000 * (1 + 0.001 * wave(k) - 0.00001 * k)), eth = (f) => Array.from({ length: 300 }, (_, i) => f(299 - i));
  const together = ethMarks(btc, eth((k) => 1500 * (1 + 0.001 * wave(k) - 0.0001 * k))), against = ethMarks(btc, eth((k) => 1500 * (1 - 0.001 * wave(k) - 0.0001 * k))), fell = ethMarks(btc, eth((k) => 1500 * (1 + 0.001 * wave(k) + 0.0001 * k)));
  assert.equal(voteOf(22, together[22]), 1, 'alike, ETH rose'); assert.equal(voteOf(22, against[22]), -1, 'the other way, ETH rose'); assert.equal(voteOf(22, fell[22]), -1, 'alike, ETH fell'); assert.ok(together[22][0] > 0.9 && together[22][0] <= 1);
  assert.equal(voteOf(21, together[21]), -1, 'ETH rose faster'); assert.equal(voteOf(21, fell[21]), 1); assert.ok(!voteOf(21, ethMarks(FLAT, eth(() => 50))[21])); assert.ok(!voteOf(22, ethMarks(FLAT, eth(() => 50))[22]));
  for (const [C, e] of [[btc, eth(() => 1).slice(1)], [btc, null], [null, eth(() => 1)], [[...btc.slice(0, -5), ...btc.slice(-4)], eth(() => 1)]]) assert.deepEqual(ethMarks(C, e), {});
});

test('Open Interest: more of it while the price rises is BUY, while it falls SELL; less of it the other way round', () => {
  const was = { oi: 100, price: 10 }, v = (oi, price) => voteOf(12, interestMark({ oi, price }, was)); assert.deepEqual([v(110, 11), v(110, 9), v(90, 11), v(90, 9), v(100, 11), v(110, 10)], [1, -1, -1, 1, 0, 0]); assert.equal(interestMark({ oi: 1, price: 1 }, null), null); assert.equal(interestMark({ oi: NaN, price: 1 }, was), null);
});

test('Liquidations: over half of what was liquidated were shorts: BUY; older than a day does not count', () => {
  const x = (posSide, sz, h = 1) => ({ posSide, sz: String(sz), ts: String(T - h * H1) }); assert.deepEqual(liquidationMark([x('short', 3), x('long', 1)], T), [75, 50]); assert.equal(voteOf(16, liquidationMark([x('short', 1), x('long', 2)], T)), -1); assert.equal(voteOf(16, liquidationMark([x('short', 2), x('long', 2)], T)), 0);
  assert.equal(voteOf(16, liquidationMark([x('short', 1), x('long', 99, 25)], T)), 1); for (const none of [[], null, [x('short', 1, 25)], [x('net', 5)]]) assert.equal(liquidationMark(none, T), null);
});

test('options: the put / call ratio, the price where gamma turns, and the skew about a month out', () => {
  assert.deepEqual(optionName('BTC-29JAN27-36000-P'), { end: Date.UTC(2027, 0, 29, 8), strike: 36_000, put: true }); assert.deepEqual(optionName('BTC-1JAN27-50000-C'), { end: Date.UTC(2027, 0, 1, 8), strike: 50_000, put: false }); for (const x of ['ETH-29JAN27-3600-P', 'BTC-29XXX27-1-P', '', null]) assert.equal(optionName(x), null);
  const opt = (day, strike, kind, { iv = 50, oi = 10, volume = 1 } = {}) => ({ instrument_name: `BTC-${day}-${strike}-${kind}`, mark_iv: iv, open_interest: oi, volume, underlying_price: 50_000, estimated_delivery_price: 50_000 });
  const book = (o = {}) => ['25DEC26', '23JAN27', '26MAR27'].flatMap((day) => Array.from({ length: 31 }, (_, i) => 35_000 + 1000 * i).flatMap((k) => [opt(day, k, 'C', { iv: o.callIv, oi: k >= (o.wall ?? 50_000) ? 10 : 0, volume: o.calls }), opt(day, k, 'P', { iv: o.putIv, oi: k < (o.wall ?? 50_000) ? 10 : 0, volume: o.puts })]));
  const pcr = (o) => voteOf(17, mark(optionsRead(book(o), T).pcr, 1)); assert.deepEqual([pcr({ puts: 1, calls: 2 }), pcr({ puts: 2, calls: 1 }), pcr({ puts: 1, calls: 1 })], [1, -1, 0]); assert.equal(optionsRead(book({ calls: 0 }), T).pcr, null);
  const flips = [45_000, 50_000, 55_000].map((wall) => optionsRead(book({ wall }), T).flip); assert.ok(flips[0] < flips[1] && flips[1] < flips[2]); flips.forEach((f, i) => assert.ok(Math.abs(f - [45_000, 50_000, 55_000][i]) < 2500, `${f}`)); const calls = optionsRead(book({ wall: 0 }), T); assert.equal(calls.flip, null); assert.ok(calls.gamma > 0); const puts = optionsRead(book({ wall: 1e9 }), T); assert.equal(puts.flip, null); assert.ok(puts.gamma < 0);
  const skew = (o) => optionsRead(book(o), T).skew; assert.ok(Math.abs(skew({ callIv: 60, putIv: 55 }) - 5) < 1e-9); assert.ok(Math.abs(skew({ callIv: 50, putIv: 58 }) + 8) < 1e-9); assert.equal(skew({ callIv: 50, putIv: 50 }), 0);
  for (const none of [null, [], [opt('25DEC25', 50_000, 'C')], [{ instrument_name: 'BTC-23JAN27-50000-C', mark_iv: null }]]) assert.equal(optionsRead(none, T), null);
});

test('against its own average: the newest over it, under it, on it; fewer numbers than asked for, or a hole among them: not known', () => {
  assert.equal(voteOf(15, ownAverage([1, 1, 2], 3)), 1); assert.equal(voteOf(15, ownAverage([2, 2, 1], 3)), -1); assert.equal(voteOf(15, ownAverage([2, 2, 2], 3)), 0);
  for (const x of [1.00103, 0.1, 61.17, 1.3e-5]) for (const n of [9, 20, 24]) assert.equal(voteOf(15, ownAverage(Array(n).fill(x), n)), 0, 'nothing moved: the computer\'s rounding is no vote');
  assert.equal(voteOf(35, ownAverage([...Array(19).fill(1.00103), 1.00104], 20)), -1, 'the smallest step there is does count'); assert.deepEqual(ownAverage([100, 1, 1, 4], 3), [4, 2]); assert.equal(ownAverage([1, 2], 3), null); assert.equal(ownAverage([1, NaN, 2], 3), null); assert.equal(ownAverage(undefined, 3), null);
});

test('Coinbase\'s premium: dearer there than its own average BUY, cheaper SELL, as ever none; the dollar\'s own price is taken out; the newest candle must be known', () => {
  const C = FLAT.slice(-60).map((b) => ({ ...b, c: 50_000 })), n = 48, one = Array(n).fill(1), at = (last, k = 50_010) => [...Array(n - 1).fill(k), last], v = (cb, us = one) => voteOf(26, premiumMark(C, cb, us));
  assert.deepEqual([v(at(50_020)), v(at(50_000)), v(at(50_010))], [1, -1, 0]); assert.ok(Math.abs(premiumMark(C, at(50_050), one)[0] - 10) < 1e-6, 'ten in 1/10000');
  assert.equal(v(at(50_010), [...Array(n - 1).fill(1), 1.001]), 1, 'USDT fell, Coinbase\'s dollars did not: dearer there'); assert.equal(v(Array.from({ length: n }, (_, i) => 50_000 / (1 + i / 1e4)), one.map((_, i) => 1 + i / 1e4)), 0, 'only the dollar moved');
  const holes = (k, last = 50_020) => at(last).map((x, i) => (i < k ? null : x)); assert.equal(v(holes(8)), 1); assert.equal(v(holes(9)), null, 'too few'); assert.equal(v(at(null)), null, 'not the newest'); assert.equal(v(at(NaN)), null);
  for (const [a, b, c] of [[C, at(1).slice(1), one], [C, at(1), one.slice(1)], [C, null, one], [C, at(1), undefined], [null, at(1), one], [C.slice(-47), at(1), one]]) assert.equal(premiumMark(a, b, c), null);
});

test('the settings are the usual ones and cannot be changed by the way', () => {
  assert.deepEqual([MIDLINE.ema, MIDLINE.dmi, MIDLINE.rsi, MIDLINE.superLen, MIDLINE.superAtr, MIDLINE.volume, MIDLINE.corr], [50, 14, 14, 10, 3, 20, 50]); assert.deepEqual([MIDLINE.dvol, MIDLINE.funding, MIDLINE.usdt, MIDLINE.premium, MIDLINE.accounts], [9, 24, 20, 48, 24]); assert.ok([MIDLINE, LIST, INVERSE, NO_SOURCE, TOO_SLOW].every(Object.isFrozen));
});
