import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MidlineFeed, SOURCES, COINS, ASK_AFTER_MS, ASK_MS, LONGEST_MS, KEPT_KEY, KEPT_FORM, askJson, browserStore } from '../src/data/midlineFeed.js';
import { LIST, MIDLINE, NO_SOURCE, TOO_SLOW, voteOf, premiumMark } from '../src/analyzers/midline.js';

/* The Midline engine's data (src/data/midlineFeed.js): every source's answer over, under and on the Middle Level and without data; who is asked, how often, and what a failure does. */
const M5 = 300_000, H1 = 3_600_000, DAY = 86_400_000, T0 = Date.UTC(2026, 11, 22, 6, 0), FUTURES = 'https://futures.example', iso = (t) => new Date(t).toISOString();
/** M5's finished candles at T, always the same ones for the same time. */
const priceAt = (t) => 50_000 + 300 * Math.sin(t / 9e6), bar = (t) => { const o = priceAt(t), c = priceAt(t + M5); return { t, o, c, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, v: 2, bv: 1.1 }; };
const closed = (T) => Array.from({ length: 1000 }, (_, i) => bar(T - (1000 - i) * M5)), ctxAt = (T) => ({ openTime: T, closed: closed(T) });

/** What each address answers; s: +1 over the Middle Level, −1 under it, 0 on it (of the number itself: 17, 18 and 35 are then turned over). */
const M1 = 60_000, minutes = (T, n, f) => Array.from({ length: n }, (_, i) => f(T - (n - 1 - i) * M1, i === n - 1)); // (the last one at T)
const ratios = (T, f, n = MIDLINE.traders) => Array.from({ length: n }, (_, i) => ({ symbol: 'BTCUSDT', longShortRatio: f(n - 1 - i).toFixed(4), timestamp: T - (n - 1 - i) * M5 })); // (f: of how many candles before the newest)
const ANSWERS = {
  book: (s) => ({ bids: [['49999', String(2 + s)], ['49900', '1']], asks: [['50001', '2'], ['50100', '1']] }),
  coins: (s) => COINS.map((_, i) => ({ lastPrice: i < 10 + 5 * s ? '11' : '9', volume: '3', quoteVolume: '30' })),
  eth: (s, T, limit = 302) => Array.from({ length: limit }, (_, i) => { const t = T - (limit - 1 - i) * M5, back = (T - M5 - t) / M5; return [t, '0', '0', '0', String(s ? priceAt(t + M5) / (30 + s * 0.001 * Math.max(0, 60 - back)) : 1500)]; }),
  perpetual: (s) => ({ result: [{ open_interest: 1000, last: 50_000, funding_8h: 77, current_funding: 0.0001 + 0.00001 * s }] }),
  funding: (s, T) => ({ result: { data: minutes(T, 480, (timestamp, end) => ({ timestamp, interest_8h: 0.0001 + (end ? 0.00001 * s : 0) })) } }),
  usdt: (s, T, n = 50) => Array.from({ length: n + 1 }, (_, i) => { const t = T - (n - i) * M5; return [t, '1', '1', '1', String(t === T - M5 ? 1.001 + 0.0001 * s : t === T ? 9 : 1.001)]; }),
  coinbase: (s, T) => Array.from({ length: 49 }, (_, i) => { const t = T - i * M5; return [t / 1000, 1, 2, 1, i ? priceAt(t + M5) * (i === 1 ? 1 + 0.001 * s : 1) : 7, 3]; }),
  liquidations: (s, T) => ({ data: [{ details: [{ posSide: 'short', sz: String(2 + s), ts: String(T - 10 * M1) }, { posSide: 'long', sz: '2', ts: String(T - 10 * M1) }] }] }),
  trades: (s, T) => ({ result: { trades: [['P', 2 + s, 'buy'], ['C', 2, 'buy'], ['P', 90, 'sell']].map(([kind, amount, direction], i) => ({ timestamp: T - 1 - i, instrument_name: `BTC-29JAN27-50000-${kind}`, amount, direction })) } }),
  accounts: (s, T) => ratios(T, (i) => (i ? 2 : 2 + 0.2 * s)), traders: (s, T) => ratios(T, (i) => (i ? 0.5 : 0.5 + 0.1 * s)),
  options: (s) => ({ result: ['15JAN27', '29JAN27'].flatMap((day) => ['C', 'P'].flatMap((kind) => Array.from({ length: 41 }, (_, i) => 30_000 + 1000 * i).map((k) => ({ instrument_name: `BTC-${day}-${k}-${kind}`, mark_iv: kind === 'C' ? 50 + s : 50, open_interest: (kind === 'C') === (k >= 50_000) ? 5 : 0, underlying_price: 50_000, estimated_delivery_price: 50_000 })))) }),
  dvol: (s, T) => ({ result: { data: minutes(T, 86, (t, end) => [t, 0, 0, 0, end ? 999 : t === T - M1 ? 50 + s : 50]) } }),
};
const nameOf = (url) => Object.entries({ 'depth?': 'book', 'ticker?': 'coins', ETHUSDT: 'eth', USDCUSDT: 'usdt', 'BTC-PERPETUAL&length': 'funding', 'book_summary_by_instrument': 'perpetual', 'liquidation-orders': 'liquidations', last_trades: 'trades', globalLong: 'accounts', topLong: 'traders', 'kind=option': 'options', volatility_index: 'dvol', coinbase: 'coinbase' }).find(([k]) => url.includes(k))[1];
const settle = async () => { for (let i = 0; i < 20; i++) await null; };
/** A page: its feed, its clock, what it asked for. say(name, T, url): the answer, or throws. */
function page({ say = (name, T, url) => ANSWERS[name](1, T, name === 'eth' ? Number(/limit=(\d+)/.exec(url)[1]) : undefined), futures = FUTURES, kept = null } = {}) {
  const P = { asked: [], news: 0, saved: kept, T: null, say }, store = { get: () => structuredClone(P.saved), set: (x) => { P.saved = JSON.parse(JSON.stringify(x)); } };
  P.feed = new MidlineFeed({ futures, store, onChange: () => { P.news++; }, ask: async (urls, ms) => { const name = nameOf(urls[0]); P.asked.push({ name, urls, ms, T: P.T }); return P.say(name, P.T, urls[0]); } });
  P.look = (now, o = {}) => P.feed.value({ now, live: true, ctx: ctxAt(now - (now % M5)), ...o });
  P.go = async (now, o) => { P.T = now - (now % M5); P.look(now, o); await settle(); return P.look(now, o); };
  P.names = (T) => P.asked.filter((x) => T === undefined || x.T === T).map((x) => x.name).sort();
  return P;
}
const FAST = ['accounts', 'book', 'coinbase', 'coins', 'dvol', 'eth', 'liquidations', 'options', 'perpetual', 'traders', 'trades', 'usdt'], ONCE = ['funding'], REMEMBER = [11, 24]; // (the funding's chart once; the book and the skew have no past to ask for)

/** What a source remembers after n candles that all said 0, a candle before T0. */
const before = (name, n) => { let kept = null; for (let k = n; k >= 1; k--) kept = SOURCES[name].read(ANSWERS[name](0, T0 - k * M5), { now: T0 - k * M5 + 5000, T: T0 - k * M5, C: closed(T0 - k * M5), kept }); return kept; };

test('every indicator from outside, from its source\'s own answer: over its Middle Level, under it, exactly on it, and nothing in the answer', () => {
  const C = closed(T0), read = (name, s, kept = null) => SOURCES[name].read(ANSWERS[name](s, T0), { now: T0 + 5000, T: T0, C, kept }), seen = new Set();
  for (const name of Object.keys(SOURCES)) for (const no of SOURCES[name].nos) {
    seen.add(no); if ([12, 19, 22].includes(no)) continue; // (below)
    const kept = REMEMBER.includes(no) ? before(name, 8) : null, [over, under, on] = [1, -1, 0].map((s) => voteOf(no, read(name, s, kept).marks[no])), turn = [17, 18, 35].includes(no) ? -1 : 1;
    assert.equal(over, turn, `${LIST[no]} over`); assert.equal(under, -turn, `${LIST[no]} under`); if (name !== 'eth') assert.equal(on, 0, `${LIST[no]} on it`);
  }
  const prem = [1, -1, 0].map((s) => voteOf(26, premiumMark(C, read('coinbase', s).closes, read('usdt', 0).closes.map(() => 1)))); assert.deepEqual(prem, [1, -1, 0], LIST[26]); seen.add(26);
  assert.deepEqual([...seen, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 23, ...NO_SOURCE, ...TOO_SLOW].sort((a, b) => a - b), Array.from({ length: 36 }, (_, i) => i + 1), 'all 36: a source, the candles, or not counted');
  const perp = (oi, last, kept) => SOURCES.perpetual.read({ result: [{ open_interest: oi, last }] }, { T: T0, kept }), v = (...x) => voteOf(12, perp(...x).marks[12]), was = { at: T0 - M5, list: [{ at: T0 - M5, x: { oi: 100, price: 10 } }] }; assert.deepEqual([v(110, 11, was), v(110, 9, was), v(100, 11, was), v(90, 9, was)], [1, -1, 0, 0]); assert.equal(v(110, 11, null), null, 'the first one of all');
  assert.equal(perp(110, 11, { at: T0 - M5, list: Array.from({ length: 30 }, (_, i) => ({ at: T0 - (30 - i) * M5, x: { oi: 1, price: 1 } })) }).list.length, MIDLINE.interest + 1, 'ten steps'); assert.equal(v(110, 11, { at: T0 - 11 * M5, list: [{ at: T0 - 11 * M5, x: { oi: 100, price: 10 } }] }), null, 'too long ago');
  const empty = { book: {}, coins: [], eth: [], perpetual: { result: [{}] }, liquidations: { data: [] }, trades: { result: { trades: [] } }, accounts: [], traders: [], options: { result: [] }, dvol: { result: { data: [[T0, 0, 0, 0, 50]] } }, funding: { result: { data: [] } }, usdt: [], coinbase: [] };
  for (const [name, x] of Object.entries(empty)) for (const no of SOURCES[name].nos) assert.equal(voteOf(no, SOURCES[name].read(x, { now: T0, T: T0, C, kept: REMEMBER.includes(no) ? before(name, 8) : null })?.marks[no]), null, LIST[no]);
  assert.equal(SOURCES.accounts.read(ANSWERS.accounts(1, T0 - H1), { T: T0, now: T0 }), null, 'an old ratio');
});

test('the order book and the skew are held against what they were here before: half an hour of readings at the least, the last 18 and 16 candles at the most, a missed candle left out', () => {
  for (const [name, no, n] of [['book', 11, MIDLINE.book], ['options', 24, MIDLINE.skew]]) {
    const C = closed(T0), read = (kept, s = 1) => SOURCES[name].read(ANSWERS[name](s, T0), { now: T0 + 5000, T: T0, C, kept }), vote = (kept) => voteOf(no, read(kept).marks[no]);
    assert.equal(vote(null), null); assert.equal(vote(before(name, 4)), null, 'five readings'); assert.equal(vote(before(name, 5)), 1, 'six'); assert.equal(read(before(name, 40)).list.length, n); assert.ok(read(before(name, 40)).list.every((k, i) => k.at === T0 - (n - 1 - i) * M5));
    const kept = before(name, 10), gap = { ...kept, list: kept.list.filter((_, i) => i !== 4) }; assert.equal(vote(gap), 1); assert.equal(read(gap).list.length, 10); assert.equal(vote({ ...kept, list: kept.list.map((k) => ({ ...k, at: k.at - n * M5 })) }), null, 'the page was shut for too long');
    assert.equal(read({ ...kept, list: [...kept.list, { at: T0, x: 1e9 }] }).list.filter((k) => k.at === T0).length, 1, 'a candle is read once');
  }
});

test('the options that were bought: the last 40 minutes once, then only the new candle\'s; each candle leaves after eight; what was sold does not count', () => {
  const read = (T, trades, kept = null) => SOURCES.trades.read({ result: { trades } }, { T, kept }), t = (ago, kind, amount, direction = 'buy', T = T0) => ({ timestamp: T - ago, instrument_name: `BTC-29JAN27-50000-${kind}`, amount, direction }), url = (T, kept) => SOURCES.trades.urls({ T, kept })[0];
  const a = read(T0, [t(1, 'P', 3), t(M5, 'C', 1), t(M5 + 1, 'C', 5), t(8 * M5, 'P', 7), t(8 * M5 + 1, 'P', 100), t(2, 'P', 50, 'sell'), { ...t(3, 'P', 9), instrument_name: 'ETH-29JAN27-5000-P' }]);
  assert.deepEqual(a.list, [[7, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 5], [3, 1]]); assert.deepEqual(a.marks[17], [10 / 6, 1]);
  assert.match(url(T0, null), new RegExp(`start_timestamp=${T0 - 8 * M5}&end_timestamp=${T0 - 1}$`)); assert.match(url(T0 + M5, a), new RegExp(`start_timestamp=${T0}&end_timestamp=${T0 + M5 - 1}$`)); assert.match(url(T0 + 20 * M5, a), new RegExp(`start_timestamp=${T0 + 12 * M5}&`), 'nothing older than 40 minutes');
  const b = read(T0 + M5, [t(5, 'C', 2, 'buy', T0 + M5)], a); assert.deepEqual(b.list, [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 5], [3, 1], [0, 2]]); assert.deepEqual(a.list.at(-1), [3, 1], 'what was kept is not touched');
  const c = read(T0 + 4 * M5, [t(1, 'P', 4, 'buy', T0 + 4 * M5), t(3 * M5 + 1, 'C', 6, 'buy', T0 + 4 * M5)], a); assert.deepEqual(c.list, [[0, 0], [0, 0], [0, 5], [3, 1], [0, 6], [0, 0], [0, 0], [4, 0]], 'three candles were missed'); assert.equal(read(T0, []).marks[17], null, 'nobody bought');
});

test('the two long / short ratios of Binance\'s futures: against their own average (40 minutes and an hour), not against 1; all of them, or no vote', () => {
  for (const [name, no, what, n] of [['accounts', 14, 'globalLongShortAccountRatio', 8], ['traders', 33, 'topLongShortPositionRatio', 12]]) {
    const ratiosOf = (T, f) => ratios(T, f, n);
    const read = (x, now = T0 + 4000) => SOURCES[name].read(x, { T: T0, now }), vote = (x) => voteOf(no, read(x).marks[no]);
    assert.deepEqual(SOURCES[name].urls({ futures: FUTURES }), [`${FUTURES}/futures/data/${what}?symbol=BTCUSDT&period=5m&limit=${n}`], 'one request for all of it'); assert.equal(SOURCES[name].urls({ futures: null }), null);
    assert.equal(vote(ratiosOf(T0, (i) => 1.5 + 0.01 * i)), -1, 'more longs than shorts, but ever fewer'); assert.equal(vote(ratiosOf(T0, (i) => 0.7 - 0.01 * i)), 1, 'more shorts, but ever fewer'); assert.equal(vote(ratiosOf(T0, () => 1.2345)), 0, 'it stands still');
    const x = ratiosOf(T0, (i) => (i === 3 ? 3 : 1)), [value, middle] = read(x).marks[no]; assert.equal(value, 1); assert.ok(Math.abs(middle - (n + 2) / n) < 1e-12); assert.deepEqual(read([...x].reverse()), read(x), 'whatever their order'); assert.deepEqual(read([...ratios(T0, () => 9, 40).slice(0, 40 - n), ...x]), read(x), 'only the last ones');
    assert.equal(vote(x.slice(1)), null, 'one too few'); assert.equal(vote([{ ...x[0], timestamp: T0 - n * M5 }, ...x.slice(1).toSpliced(5, 1), x[5]].slice(0, n)), null, 'a hole'); assert.equal(vote([{ ...x[0], timestamp: T0 - n * M5 }, ...x.slice(1)]), null, 'a hole after the first'); assert.equal(vote(x.with(6, { ...x[6], longShortRatio: null })), null, 'a number missing');
    assert.notEqual(read(ratiosOf(T0 - 2 * M5, () => 1)), null, 'the exchange may be a candle or two behind'); assert.equal(read(ratiosOf(T0 - 3 * M5, () => 1)), null); assert.equal(read([]), null); assert.throws(() => read(null));
  }
});

test('a count is made once a closed candle, a moment after the close, and stays until the next one is there', async () => {
  const P = page(), at = T0 + ASK_AFTER_MS; P.T = T0; assert.deepEqual(P.look(at - 1), { buy: null, sell: null }); assert.equal(P.asked.length, 0, 'not before the candle is final');
  const a = await P.go(at); assert.ok(Object.isFrozen(a)); assert.equal(P.news, 1); assert.deepEqual(P.names(), [...FAST, ...ONCE].sort()); assert.ok(a.buy > 0 && a.sell > 0); assert.ok(a.buy + a.sell >= 22 && a.buy + a.sell <= 26);
  P.say = (name, T, url) => ANSWERS[name](-1, T, 302); for (const s of [1, 60, 200, 290]) assert.equal(await P.go(at + s * 1000), a, 'the same object: nothing moves inside the candle'); assert.equal(P.asked.length, 13);
  P.T = T0 + M5; assert.equal(P.look(T0 + M5 + 1000), a, 'the last one stays until the new one is there'); const b = await P.go(T0 + M5 + ASK_AFTER_MS); assert.notDeepEqual(b, a); assert.deepEqual(P.names(T0 + M5), FAST, 'the funding\'s chart was kept'); assert.equal(P.news, 2);
});

test('while the answers are on their way the last count stays; an answer that never comes holds nothing up longer than its time', async () => {
  const P = page(); await P.go(T0 + 5000); const a = P.look(T0 + 6000); let let1; P.say = (name, T, url) => (name === 'book' ? new Promise((_, no) => { let1 = no; }) : ANSWERS[name](1, T, 302)); assert.equal(await P.go(T0 + M5 + 5000), a); let1(new Error('timeout')); await settle();
  const b = P.look(T0 + M5 + 16_000); assert.notEqual(b, a); assert.equal(P.feed.explain().T, T0 + M5); assert.equal(P.feed.explain().votes[10].vote, null, 'the order book has no vote'); assert.ok(P.asked.every((x) => x.ms === ASK_MS)); assert.ok(ASK_MS <= 10_000);
});

test('the page\'s clock may stand on half a millisecond: the addresses get whole numbers', async () => {
  const P = page(); await P.go(T0 + 5000.5); assert.match(P.asked.find((x) => x.name === 'dvol').urls[0], /start_timestamp=\d+&end_timestamp=\d+&/); assert.equal(P.asked.length, 13);
});

test('requests: once a candle, the funding\'s chart only once; a whole day of them counted', async () => {
  const P = page(); for (let T = T0; T < T0 + DAY; T += M5) await P.go(T + 5000);
  const n = (name) => P.asked.filter((x) => x.name === name).length; for (const name of FAST) assert.equal(n(name), 288, name); assert.equal(n('funding'), 1); assert.equal(P.asked.length, 12 * 288 + 1);
  const eth = P.asked.filter((x) => x.name === 'eth').map((x) => Number(/limit=(\d+)/.exec(x.urls[0])[1])); assert.equal(eth[0], 302); assert.deepEqual([...new Set(eth.slice(1))], [4], 'then only the new candle');
});

test('the funding: its chart once, then the perpetual\'s own number goes on with it; after a gap or a hole the chart again', async () => {
  let f = 0.0001; const P = page({ say: (name, T) => (name === 'perpetual' ? { result: [{ open_interest: 1, last: 1, funding_8h: 77, current_funding: f }] } : ANSWERS[name](0, T, 302)) }), fund = () => P.feed.explain().votes[14], at = (k) => P.go(T0 + k * M5 + 5000);
  await at(0); assert.equal(fund().vote, 0, 'nothing moved'); assert.equal(fund().value, 0.0001); f = 0.0003; await at(1); assert.equal(fund().vote, 1); assert.ok(Math.abs(fund().value - 0.0002) < 1e-12, 'the last two of now\'s funding, not the 8 hours\' average'); assert.ok(Math.abs(fund().middle - (23 * 0.0001 + 0.0003) / 24) < 1e-12);
  f = 0.00001; await at(2); assert.equal(fund().vote, 1); f = 0.0001; await at(3); assert.equal(fund().vote, -1, 'positive, but less than its own average'); assert.equal(P.saved.kept.funding.list.length, 24); assert.deepEqual(P.names().filter((x) => x === 'funding').length, 1);
  await at(5); assert.ok(P.names(T0 + 5 * M5).includes('funding'), 'a candle was missed'); f = undefined; await at(6); assert.equal(fund().vote, null); assert.ok(!P.names(T0 + 6 * M5).includes('funding')); f = 0.0001; await at(7); assert.ok(P.names(T0 + 7 * M5).includes('funding')); assert.notEqual(fund().vote, null);
  P.saved.kept.funding.list[3] = null; const Q = page({ kept: P.saved }); await Q.go(T0 + 8 * M5 + 5000); assert.ok(Q.names().includes('funding'), 'a hole in what was kept');
});

test('the four fast ones read this very candle\'s close: not the running candle, and nothing that is a candle old', () => {
  const read = (name, x) => SOURCES[name].read(x, { now: T0 + 5000, T: T0, C: closed(T0), kept: null }), dv = ANSWERS.dvol(1, T0), us = ANSWERS.usdt(1, T0), cb = ANSWERS.coinbase(1, T0);
  assert.equal(read('dvol', dv).marks[18][0], 51, 'the last minute before the close'); assert.equal(read('dvol', { result: { data: dv.result.data.slice(0, -7) } }).marks[18], null, 'a DVOL that has stood still for a candle'); assert.equal(read('dvol', { result: { data: dv.result.data.slice(0, -4) } }).marks[18][0], 50, 'a minute or two missing');
  assert.ok(Math.abs(read('usdt', us).closes.at(-1) - 1.0011) < 1e-9); assert.equal(read('usdt', us).closes.length, 48); assert.equal(read('usdt', us.slice(0, -2)), null); assert.equal(read('usdt', us.toSpliced(20, 1)), null, 'a hole');
  const k = read('coinbase', cb).closes; assert.equal(k.length, 48); assert.ok(Math.abs(k.at(-1) - priceAt(T0) * 1.001) < 1e-6); const gone = read('coinbase', cb.toSpliced(1, 1)).closes; assert.equal(gone.at(-1), null); assert.equal(premiumMark(closed(T0), gone, read('usdt', us).closes), null, 'no old price of Coinbase against a new one of Binance');
  const urls = (now) => SOURCES.coinbase.urls({ T: T0, now })[0]; assert.notEqual(urls(T0 + 4000), urls(T0 + 4001), 'every moment its own address: no old copy'); assert.match(urls(T0 + 4000), /start=2026-12-22T02:00:00\.000Z&end=2026-12-22T06:00:04\.000Z$/);
});

test('Coinbase\'s premium needs both prices: either source shut, no vote of it, and USDT\'s own stays', async () => {
  for (const [shut, usdt] of [['coinbase', true], ['usdt', false]]) { const P = page({ say: (name, T) => { if (name === shut) throw new Error('shut'); return ANSWERS[name](1, T, 302); } }); await P.go(T0 + 5000); const v = P.feed.explain().votes; assert.equal(v[25].vote, null); assert.equal(v[34].vote !== null, usdt); }
  const P = page(); await P.go(T0 + 5000); assert.equal(P.feed.explain().votes[25].vote, 1); assert.equal(P.feed.explain().votes[34].vote, -1, 'USDC dearer: USDT is the cheaper one');
});

test('ETH\'s kept closes and the new ones join: the same marks as when all is asked for at once', async () => {
  const say = (name, T, url) => (name === 'eth' ? Array.from({ length: Number(/limit=(\d+)/.exec(url)[1]) }, (_, i, n = Number(/limit=(\d+)/.exec(url)[1])) => { const t = T - (n - 1 - i) * M5; return [t, '0', '0', '0', String(1500 + 9 * Math.cos(t / 7e6))]; }) : ANSWERS[name](1, T)); // (the same closes whenever asked)
  const P = page({ say }); for (const k of [0, 1, 2, 5, 40]) await P.go(T0 + k * M5 + 5000); const Q = page({ say }); await Q.go(T0 + 40 * M5 + 5000);
  const of = (X) => X.feed.explain().votes.filter((v) => [21, 22].includes(v.no)); assert.deepEqual(of(P), of(Q)); assert.ok(of(P).every((v) => v.vote !== null)); assert.equal(P.saved.kept.eth.closes.length, 300);
  P.saved.kept.eth.closes.length = 10; const S = page({ say, kept: P.saved }); await S.go(T0 + 41 * M5 + 5000); assert.match(S.asked.find((x) => x.name === 'eth').urls[0], /limit=302/, 'too few kept: all of them again');
});

test('a reload: the same count, nothing asked for again; what is kept is small', async () => {
  const P = page(); const a = await P.go(T0 + 5000), Q = page({ kept: P.saved, say: () => { throw new Error('asked again'); } }); assert.deepEqual(Q.look(T0 + 60_000), a); await settle(); assert.equal(Q.asked.length, 0); assert.deepEqual(Q.feed.explain(), P.feed.explain());
  const R = page({ kept: P.saved }); await R.go(T0 + M5 + 5000); assert.deepEqual(R.names(), FAST); assert.equal(P.saved.v, KEPT_FORM); assert.ok(JSON.stringify(P.saved).length < 12_000, `${JSON.stringify(P.saved).length}`);
  assert.deepEqual(page({ kept: { ...P.saved, v: 2 } }).look(T0 + M5 + 6000), { buy: null, sell: null }, 'what the app before kept, with these two against 1, is not shown');
  for (const bad of [{ v: 1, last: { T: T0, shown: { buy: 13, sell: 17 }, marks: {} }, kept: {} }, 'x', 7, { v: KEPT_FORM }, { v: KEPT_FORM, last: {} }]) assert.deepEqual(page({ kept: bad }).look(T0 + 1000), { buy: null, sell: null });
});

test('a source that is shut blocks nothing: its indicators have no vote and it is asked ever more seldom; back again, at once as before', async () => {
  let shut = true; const P = page({ say: (name, T) => { if (shut && ['accounts', 'traders'].includes(name)) throw new Error('HTTP 451'); return ANSWERS[name](1, T, 302); } }), tries = [];
  for (let k = 0; k < 288; k++) { const v = await P.go(T0 + k * M5 + 5000); assert.ok(v.buy > 0); if (P.names(T0 + k * M5).includes('accounts')) tries.push(k); assert.equal(P.feed.explain().votes[13].vote, null); assert.equal(P.feed.explain().votes[32].vote, null); }
  assert.deepEqual(tries.slice(0, 7), [0, 1, 3, 7, 15, 31, 63]); assert.ok(tries.length <= 10); assert.ok(tries.slice(1).every((k, i) => (k - tries[i]) * M5 <= LONGEST_MS));
  shut = false; let back = null; for (let k = 288; k < 450; k++) { await P.go(T0 + k * M5 + 5000); if (back === null && P.feed.explain().votes[13].vote) back = k; } assert.ok(back !== null && back < 288 + 72); assert.ok(P.names(T0 + 449 * M5).includes('accounts'));
  const none = page({ say: () => { throw new Error('offline'); } }), v = await none.go(T0 + 5000); assert.equal(none.feed.explain().votes.filter((x) => x.vote !== null).length, 11, 'the candles\' own eleven'); assert.equal(v.buy + v.sell, 11);
  const without = page({ futures: null }); await without.go(T0 + 5000); assert.ok(!without.names().some((x) => ['accounts', 'traders'].includes(x)));
});

test('what is too old does not vote: a number of another candle, from any source; one missed candle, and what was remembered goes on', async () => {
  const P = page(), known = () => P.feed.explain().votes.filter((v) => v.vote !== null).map((v) => v.no); for (let k = 0; k < 6; k++) await P.go(T0 + k * M5 + 5000); assert.deepEqual([11, 24].filter((no) => known().includes(no)), [11, 24], 'half an hour of readings');
  const say = P.say; P.say = () => { throw new Error('gone'); }; await P.go(T0 + 6 * M5 + 5000); assert.deepEqual(known().filter((no) => no > 10 && no !== 23), []);
  P.say = say; await P.go(T0 + 7 * M5 + 5000); const again = known(); for (const no of [11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 26, 33, 35]) assert.ok(again.includes(no), LIST[no]);
});

test('the first half hour of a new page: the open interest from the second candle, the order book and the skew from the sixth', async () => {
  const P = page(), first = {}; for (let k = 0; k < 8; k++) { await P.go(T0 + k * M5 + 5000); for (const v of P.feed.explain().votes) if (v.vote !== null) first[v.no] ??= k + 1; }
  assert.deepEqual(Object.entries(first).filter(([, k]) => k > 1), [['11', 6], ['12', 2], ['24', 6]]); assert.equal(Object.keys(first).length, 26);
});

test('Gamma Exposure is the dealers\' gamma where every candle closed, on the newest options, against its own average', async () => {
  const P = page({ say: (name, T) => ANSWERS[name](0, T, 302) }); let same = 0; for (let k = 0; k < 150; k++) { await P.go(T0 + k * M5 + 5000); const x = P.feed.explain().votes; assert.ok(Number.isFinite(x[18].value) && Number.isFinite(x[18].middle)); if (x[18].vote === x[0].vote) same++; }
  assert.ok(same >= 140, `calls over the price and puts under it: on the side of the price's own average, ${same} of 150`);
});

test('not known while the data is not live, without the M5 engine\'s candle, or when the last count is more than a candle behind; nothing is asked for then', async () => {
  const P = page(), no = { buy: null, sell: null }; for (const o of [{ live: false }, { ctx: null }, { ctx: { openTime: T0, closed: [] } }, { ctx: { openTime: T0, closed: closed(T0 - M5) } }, { now: NaN }]) { assert.deepEqual(P.look(T0 + 5000, o), no); } assert.deepEqual(P.feed.value(), no); await settle(); assert.equal(P.asked.length, 0); assert.equal(P.feed.explain(), null);
  const a = await P.go(T0 + 5000); assert.deepEqual(P.look(T0 + 9000, { live: false }), no); assert.equal(P.look(T0 + 9000), a); assert.equal(P.look(T0 + 2 * M5 - 1, { ctx: null }), a); assert.deepEqual(P.look(T0 + 2 * M5, { ctx: null }), no); assert.deepEqual(P.look(T0 - 1000, { ctx: null }), no, 'a clock set back');
  const e = P.feed.explain(); assert.equal(e.votes.length, 36); assert.equal(e.votes.filter((v) => v.vote > 0).length, a.buy); assert.equal(e.votes.filter((v) => v.vote < 0).length, a.sell); assert.deepEqual(NO_SOURCE.map((n) => e.votes[n - 1].vote), [null, null, null, null]);
});

test('the network: one address after the other, a rate limit is not carried on, no cookie and no page address goes with it; the browser\'s store may be missing', async () => {
  const real = globalThis.fetch, seen = []; try {
    const with_ = (answers) => { seen.length = 0; globalThis.fetch = async (url, o) => { seen.push([url, o]); const a = answers[seen.length - 1]; if (a instanceof Error) throw a; return { ok: a === 200, status: a, json: async () => ({ from: url }) }; }; };
    with_([500, 200]); assert.deepEqual(await askJson(['a', 'b'], 1000), { from: 'b' }); for (const [, o] of seen) { assert.equal(o.credentials, 'omit'); assert.equal(o.referrerPolicy, 'no-referrer'); assert.equal(o.cache, 'no-store'); assert.ok(o.signal); assert.equal(o.headers, undefined); }
    with_([429, 200]); await assert.rejects(askJson(['a', 'b'], 1000), /429/); assert.equal(seen.length, 1); with_([new TypeError('Failed to fetch')]); await assert.rejects(askJson(['a'], 1000), /Failed/);
    globalThis.fetch = (url, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted')))); await assert.rejects(askJson(['a', 'b'], 5), /aborted/);
  } finally { globalThis.fetch = real; }
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'); try { Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('refused'); } }); assert.equal(browserStore.get(), null); browserStore.set({ a: 1 }); const M = new Map(); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => M.get(k) ?? null, setItem: (k, v) => M.set(k, v) } }); browserStore.set({ v: 1 }); assert.deepEqual(browserStore.get(), { v: 1 }); assert.deepEqual([...M.keys()], [KEPT_KEY]); } finally { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete globalThis.localStorage; }
});

test('the page: one feed, shown in both models; only these addresses, none with a key; no timer, connection, sound or new library; the files are in the offline shell', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'), files = ['src/analyzers/midline.js', 'src/data/midlineFeed.js', 'src/ui/midlineDraw.js'];
  assert.equal(main.match(/new MidlineFeed\(/g).length, 1); assert.match(main, /new MidlineFeed\(\{ futures: FUTURES_REST, /); assert.equal(main.match(/midline: midlineNow\(e\)/g).length, 2, 'with a candle and without'); assert.doesNotMatch(main, /midlineNow[^\n]*sound|Sound[^\n]*midlineNow/i);
  for (const f of files) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /WebSocket|XMLHttp|indexedDB|Audio|Speaker|setInterval|Math\.random|Date\.now/, f); if (f !== 'src/data/midlineFeed.js') assert.doesNotMatch(bare(f), /fetch|https?:|localStorage|setTimeout/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
  const all = Object.values(SOURCES).flatMap((S) => S.urls({ now: T0, T: T0, kept: null, futures: FUTURES })); assert.deepEqual([...new Set(all.map((u) => new URL(u).host))].sort(), ['api.binance.com', 'api.exchange.coinbase.com', 'data-api.binance.vision', 'futures.example', 'www.deribit.com', 'www.okx.com']); for (const u of all) assert.doesNotMatch(u, /key=|token|secret/i);
  assert.equal(MIDLINE.premium, 48);
});
