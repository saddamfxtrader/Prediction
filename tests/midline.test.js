import test from 'node:test';
import assert from 'node:assert/strict';
import { MIDLINE, LIST, HOW_MANY, INVERSE, NO_SOURCE, TOO_SLOW, VOTERS, mark, voteOf, countVotes, ownMarks, bookShare, advanceMark, ethMarks, interestMark, liquidationMark, putCallMark, optionName, optionsRead, gammaMark, ownAverage, premiumMark } from '../src/analyzers/midline.js';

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
  assert.deepEqual([3, 5].map((no) => up[no][1]), [50, 50]); assert.deepEqual([2, 23].map((no) => up[no][1]), [0, 0]);
  const still = ownMarks(candles(() => 100.75, { wick: 1 }), T); assert.deepEqual(still[2], [0, 0], 'neither side moves: on it'); assert.deepEqual(still[3], [50, 50]); assert.deepEqual(still[9][0], still[9][1]);
});

test('the Middle Levels are what their names say', () => {
  const up = ownMarks(RISE, T), c = RISE.at(-1).c, near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a}, not ${b}`);
  for (const no of [1, 4, 7, 8, 9, 10]) assert.equal(up[no][0], c); assert.equal(up[5][0], 100);
  let e = RISE[0].c; for (const b of RISE) e += (2 / 28) * (b.c - e); near(up[1][1], e, 'EMA 27');
  const two = RISE.slice(-30, -6); near(up[9][1], (two.at(-1).h + two[0].l + two.at(-1).c) / 3, 'the pivot of the two hours that ended half an hour ago');
  const typical = RISE.slice(-26).map((b) => (b.h + b.l + b.c) / 3); near(up[8][1], typical.reduce((s, x) => s + x, 0) / 26, 'the VWAP of 26 candles');
  // CVD: 0.4 a candle, against its own average of 9: the line runs ahead of it by 0.4 x 4
  near(up[6][0], 1000 * 0.4, 'CVD'); near(up[6][0] - up[6][1], 0.4 * 4, 'its average');
  // Volume Profile: only the last four hours; what was traded before them cannot hold the middle
  const heavy = RISE.map((b, i) => (i < 952 ? { ...b, v: 1e6 } : b)), poc = ownMarks(heavy, T)[7][1]; assert.ok(poc >= RISE.at(-48).l && poc <= c, `${poc}`);
  // Volume: the newest candles weigh the most, each one 1/14 less than the next
  const last = RISE.map((b, i) => (i === 999 ? { ...b, o: b.c, c: b.o } : b)); near(ownMarks(last, T)[5][0], 100 * (13 / 14), 'one falling candle of the same volume');
  // Seasonality: only the coming 80 minutes, on the three days before
  const ahead = (b) => [1, 2, 3].some((d) => b.t >= T - d * DAY && b.t < T - d * DAY + 80 * 60_000), day = RISE.map((b) => (ahead(b) ? { ...b, o: 100, c: 99 } : b)); assert.equal(RISE.filter(ahead).length, 48); near(ownMarks(day, T)[23][0], -100, 'Seasonality'); assert.equal(voteOf(23, ownMarks(day, T)[23]), -1);
  assert.equal(voteOf(23, ownMarks(RISE.map((b) => (ahead(b) ? b : { ...b, o: 100, c: 99 })), T)[23]), 1, 'no other candle is read');
});

test('EMA 27 and RSI 14 are the same crossing: on any prices their votes are one', () => {
  let x = 50_000, seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5, prices = Array.from({ length: 1300 }, () => (x += 80 * rnd())); let turns = 0, was = 0;
  for (let k = 0; k < 300; k++) { const P = prices.slice(k, k + 1001), C = Array.from({ length: 1000 }, (_, i) => ({ t: T - (1000 - i) * M5, o: P[i], c: P[i + 1], h: Math.max(P[i], P[i + 1]) + 1, l: Math.min(P[i], P[i + 1]) - 1, v: 1, bv: 0.5 })), m = ownMarks(C, T), v = voteOf(3, m[3]); assert.equal(voteOf(1, m[1]), v); if (v !== was) { turns++; was = v; } }
  assert.ok(turns > 15, `${turns} crossings`);
});

test('only finished M5 candles that end at T are read; without them, or with too few, nothing is said', () => {
  for (const C of [null, undefined, [], RISE.slice(0, -1), [...RISE, { ...RISE.at(-1), t: T }], RISE.slice(-299)]) assert.deepEqual(ownMarks(C, T), {});
  assert.equal(ownMarks(RISE.slice(-400), T)[23], null, 'three days are not there'); assert.deepEqual(ownMarks(RISE, T), ownMarks(structuredClone(RISE), T));
});

test('Depth of Market: the bids\' share, as far from the price as both sides reach and never farther than one percent', () => {
  const side = (s, qty, n = 100, step = 1) => Array.from({ length: n }, (_, i) => [String(50_000 + s * (i + 1) * step), String(qty)]);
  assert.equal(bookShare({ bids: side(-1, 3), asks: side(1, 1) }), 75); assert.ok(bookShare({ bids: side(-1, 1), asks: side(1, 2) }) < 50); assert.equal(bookShare({ bids: side(-1, 2), asks: side(1, 2) }), 50);
  assert.ok(bookShare({ bids: side(-1, 2, 100, 5), asks: side(1, 2, 100) }) < 50, 'the bids beyond the asks\' reach do not count'); assert.equal(bookShare({ bids: [...side(-1, 1, 200, 2), ['49000', '1e9']], asks: [...side(1, 1, 200, 2), ['51000', '1']] }), 50);
  for (const x of [undefined, {}, { bids: [], asks: side(1, 1) }, { bids: side(-1, 0), asks: side(1, 0) }]) assert.equal(bookShare(x), null);
});

test('Advance/Decline: the share of coins that stand over their own average price of the last hours', () => {
  const of = (up, down, same = 0) => advanceMark([...Array(up).fill('11'), ...Array(down).fill('9'), ...Array(same).fill('10')].map((lastPrice) => ({ lastPrice, volume: '5', quoteVolume: '50' })));
  assert.deepEqual(of(15, 5), [75, 50]); assert.equal(voteOf(20, of(5, 15)), -1); assert.equal(voteOf(20, of(10, 10)), 0); assert.equal(of(14, 0), null, 'too few'); assert.equal(advanceMark(null), null); assert.equal(advanceMark(Array(20).fill({ lastPrice: '1', volume: '0', quoteVolume: '0' })), null, 'nothing was traded');
});

test('Relative Strength and Correlation against ETH', () => {
  const wave = (k) => Math.sin(k), btc = candles((k) => 50_000 * (1 + 0.001 * wave(k) - 0.00001 * k)), eth = (f) => Array.from({ length: 300 }, (_, i) => f(299 - i));
  const together = ethMarks(btc, eth((k) => 1500 * (1 + 0.001 * wave(k) - 0.0001 * k))), against = ethMarks(btc, eth((k) => 1500 * (1 - 0.001 * wave(k) - 0.0001 * k))), fell = ethMarks(btc, eth((k) => 1500 * (1 + 0.001 * wave(k) + 0.0001 * k))); // (0.13 % from its average of 27, the wave 0.1)
  assert.equal(voteOf(22, together[22]), 1, 'alike, ETH rose'); assert.equal(voteOf(22, against[22]), -1, 'the other way, ETH rose'); assert.equal(voteOf(22, fell[22]), -1, 'alike, ETH fell'); assert.ok(together[22][0] > 0.9 && together[22][0] <= 1);
  assert.equal(voteOf(21, together[21]), -1, 'ETH rose faster'); assert.equal(voteOf(21, fell[21]), 1); assert.ok(!voteOf(21, ethMarks(FLAT, eth(() => 50))[21])); assert.ok(!voteOf(22, ethMarks(FLAT, eth(() => 50))[22]));
  for (const [C, e] of [[btc, eth(() => 1).slice(1)], [btc, null], [null, eth(() => 1)], [[...btc.slice(0, -5), ...btc.slice(-4)], eth(() => 1)]]) assert.deepEqual(ethMarks(C, e), {});
});

test('Open Interest: new positions while the price rises are BUY, while it falls SELL; what is closed says nothing; the last candles are added up', () => {
  const v = (...L) => voteOf(12, interestMark(L.map(([oi, price]) => ({ oi, price })))); assert.deepEqual([v([100, 10], [110, 11]), v([100, 10], [110, 9]), v([100, 10], [90, 11]), v([100, 10], [90, 9]), v([100, 10], [100, 11]), v([100, 10], [110, 10])], [1, -1, 0, 0, 0, 0]);
  assert.equal(v([100, 10], [110, 11], [115, 10]), 1, '10 with the rise, 5 with the fall'); assert.equal(v([100, 10], [110, 11], [125, 10]), -1); assert.equal(v([100, 10], [110, 11], [50, 5], [50, 4]), 1, 'only the opening counts');
  const read = (L) => interestMark(L); for (const none of [null, [], [{ oi: 1, price: 1 }], [{ oi: 1, price: 1 }, { oi: NaN, price: 1 }], [{ oi: null, price: 1 }, { oi: 2, price: 1 }]]) assert.equal(read(none), null); assert.deepEqual(read([{ oi: 1, price: 1 }, { oi: null, price: null }, { oi: 3, price: 2 }]), [2, 0], 'a hole is one longer step');
});

test('Liquidations: over half of what was liquidated in the last 25 minutes were shorts: BUY; nobody was: no vote', () => {
  const x = (posSide, sz, min = 5) => ({ posSide, sz: String(sz), ts: String(T - min * 60_000) }); assert.deepEqual(liquidationMark([x('short', 3), x('long', 1)], T), [75, 50]); assert.equal(voteOf(16, liquidationMark([x('short', 1), x('long', 2)], T)), -1); assert.equal(voteOf(16, liquidationMark([x('short', 2), x('long', 2)], T)), 0);
  assert.equal(voteOf(16, liquidationMark([x('short', 1, 24), x('long', 99, 25)], T)), 1, 'older ones do not count'); for (const none of [[], null, [x('short', 1, 26)], [x('net', 5)]]) assert.equal(liquidationMark(none, T), null);
});

test('Put/Call: the puts bought for a call bought, over the last candles together', () => {
  assert.deepEqual(putCallMark([[1, 4], [2, 2]]), [0.5, 1]); assert.equal(voteOf(17, putCallMark([[1, 4], [2, 2]])), 1); assert.equal(voteOf(17, putCallMark([[9, 4], [0, 0]])), -1); assert.equal(voteOf(17, putCallMark([[2, 1], [1, 2]])), 0); assert.equal(voteOf(17, putCallMark([[2, 0]])), -1, 'puts alone'); assert.equal(voteOf(17, putCallMark([[0, 2]])), 1, 'calls alone');
  for (const none of [null, [], [[0, 0], [0, 0]]]) assert.equal(putCallMark(none), null);
});

test('options: the dealers\' gamma where the price stands against its own average, and the skew 30 days out', () => {
  assert.deepEqual(optionName('BTC-29JAN27-36000-P'), { end: Date.UTC(2027, 0, 29, 8), strike: 36_000, put: true }); assert.deepEqual(optionName('BTC-1JAN27-50000-C'), { end: Date.UTC(2027, 0, 1, 8), strike: 50_000, put: false }); for (const x of ['ETH-29JAN27-3600-P', 'BTC-29XXX27-1-P', '', null]) assert.equal(optionName(x), null);
  const opt = (day, strike, kind, { iv = 50, oi = 10 } = {}) => ({ instrument_name: `BTC-${day}-${strike}-${kind}`, mark_iv: iv, open_interest: oi, underlying_price: 50_000, estimated_delivery_price: 50_000 });
  const book = (o = {}, days = ['25DEC26', '15JAN27', '26MAR27']) => days.flatMap((day) => Array.from({ length: 61 }, (_, i) => 20_000 + 1000 * i).flatMap((k) => [opt(day, k, 'C', { iv: (o.callIv ?? 50) + (day === '26MAR27' ? o.later ?? 0 : 0), oi: k >= (o.wall ?? 50_000) ? 10 : 0 }), opt(day, k, 'P', { iv: o.putIv, oi: k < (o.wall ?? 50_000) ? 10 : 0 })]));
  // calls over the price, puts under it: the higher the price the more gamma
  const curve = optionsRead(book(), T).curve, C = (f) => Array.from({ length: 200 }, (_, i) => ({ c: f(199 - i) })), v = (f, x = curve) => voteOf(19, gammaMark(x, C(f))); assert.equal(curve.values.length, 121); assert.equal(curve.price, 50_000); assert.ok(curve.values.every((g, i) => Number.isInteger(g) && (i < 40 || i > 80 || g > curve.values[i - 1])));
  assert.equal(v((k) => 50_000 - 10 * k), 1, 'into more gamma'); assert.equal(v((k) => 50_000 + 10 * k), -1); assert.equal(v(() => 50_010), 0, 'it stands still'); const none = optionsRead(book().map((x) => ({ ...x, open_interest: 0 })), T); assert.equal(none.curve, null); assert.equal(gammaMark(none.curve, C(() => 50_000)), null);
  assert.equal(v((k) => (k ? 50_000 : 58_000)), null, 'beyond the curve'); assert.equal(gammaMark(curve, []), null); assert.ok(gammaMark(optionsRead(book({ wall: 0 }), T).curve, C(() => 50_000))[0] > 0, 'calls alone'); assert.ok(gammaMark(optionsRead(book({ wall: 1e9 }), T).curve, C(() => 50_000))[0] < 0, 'puts alone');
  const skew = (o, days) => optionsRead(book(o, days), T).skew, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a}, not ${b}`); near(skew({ callIv: 60, putIv: 55 }), 5); near(skew({ callIv: 50, putIv: 58 }), -8); near(skew({ callIv: 50, putIv: 50 }), 0);
  const [a, b] = ['15JAN27', '26MAR27'].map((d) => (optionName(`BTC-${d}-1-C`).end - T) / DAY); near(skew({ callIv: 60, putIv: 55, later: 7 }), 5 + (7 * (30 - a)) / (b - a)); assert.equal(skew({}, ['15JAN27']), null, 'no expiry on the other side of 30 days'); assert.equal(skew({}, ['26MAR27']), null);
  for (const nothing of [null, [], [opt('25DEC25', 50_000, 'C')], [{ instrument_name: 'BTC-23JAN27-50000-C', mark_iv: null }]]) assert.equal(optionsRead(nothing, T), null);
});

test('against its own average: the newest over it, under it, on it; fewer numbers than asked for, or a hole among them: not known', () => {
  assert.equal(voteOf(15, ownAverage([1, 1, 2], 3)), 1); assert.equal(voteOf(15, ownAverage([2, 2, 1], 3)), -1); assert.equal(voteOf(15, ownAverage([2, 2, 2], 3)), 0);
  for (const x of [1.00103, 0.1, 61.17, 1.3e-5]) for (const n of [9, 20, 24]) assert.equal(voteOf(15, ownAverage(Array(n).fill(x), n)), 0, 'nothing moved: the computer\'s rounding is no vote');
  assert.equal(voteOf(35, ownAverage([...Array(19).fill(1.00103), 1.00104], 20)), -1, 'the smallest step there is does count'); assert.deepEqual(ownAverage([100, 1, 1, 4], 3), [4, 2]); assert.equal(ownAverage([1, 2], 3), null); assert.deepEqual(ownAverage([9, 1, 1, 4, 6], 4, 2), [5, 3], 'the newest two against the newest four'); assert.equal(voteOf(15, ownAverage(Array(24).fill(1.00103), 24, 3)), 0); assert.equal(ownAverage([1, NaN, 2], 3), null); assert.equal(ownAverage(undefined, 3), null);
});

test('Coinbase\'s premium: dearer there than its own average BUY, cheaper SELL, as ever none; the dollar\'s own price is taken out; the newest candle must be known', () => {
  const C = FLAT.slice(-60).map((b) => ({ ...b, c: 50_000 })), n = 48, one = Array(n).fill(1), at = (last, k = 50_010) => [...Array(n - 1).fill(k), last], v = (cb, us = one) => // (the last six candles' average against all of them)
     voteOf(26, premiumMark(C, cb, us));
  assert.deepEqual([v(at(50_020)), v(at(50_000)), v(at(50_010))], [1, -1, 0]); assert.ok(Math.abs(premiumMark(C, at(50_050), one)[0] - (5 * 2 + 10) / 6) < 1e-6, 'two in 1/10000 five times, ten once');
  assert.equal(v(at(50_010), [...Array(n - 1).fill(1), 1.001]), 1, 'USDT fell, Coinbase\'s dollars did not: dearer there'); assert.equal(v(Array.from({ length: n }, (_, i) => 50_000 / (1 + i / 1e4)), one.map((_, i) => 1 + i / 1e4)), 0, 'only the dollar moved');
  const holes = (k, last = 50_020) => at(last).map((x, i) => (i < k ? null : x)); assert.equal(v(holes(8)), 1); assert.equal(v(holes(9)), null, 'too few'); assert.equal(v(at(null)), null, 'not the newest'); assert.equal(v(at(NaN)), null);
  for (const [a, b, c] of [[C, at(1).slice(1), one], [C, at(1), one.slice(1)], [C, null, one], [C, at(1), undefined], [null, at(1), one], [C.slice(-47), at(1), one]]) assert.equal(premiumMark(a, b, c), null);
});

test('RSI is as it always was; the settings beside it are the measured ones (mockups/midline-speed) and cannot be changed by the way', () => {
  const S = MIDLINE; assert.equal(S.rsi, 14); assert.deepEqual([S.ema, S.dmi, S.superLen, S.superAtr, S.volume, S.cvd, S.vwap, S.zigzagLen, S.zigzagAtr, S.profile, S.profileStep, S.pivot, S.pivotBack, S.sameTime, S.sameDays], [27, 8, 10, 1.1, 14, 9, 26, 14, 2.6, 48, 1, 24, 6, 16, 3]);
  assert.deepEqual([S.near, S.book, S.bookFast, S.coinHours, S.ratioEma, S.corr, S.corrEma, S.interest, S.liqMs, S.puts, S.gamma, S.skew], [0.01, 18, 3, 2, 30, 50, 27, 10, 1_500_000, 8, 27, 16]); assert.deepEqual([S.dvol, S.funding, S.fundingFast, S.usdt, S.usdtFast, S.premium, S.premiumFast, S.accounts, S.traders], [16, 24, 2, 14, 3, 48, 6, 8, 12]);
  assert.ok([MIDLINE, LIST, INVERSE, NO_SOURCE, TOO_SLOW].every(Object.isFrozen));
});
