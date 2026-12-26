import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MidlineFeed, SOURCES, COINS, ASK_AFTER_MS, ASK_MS, SLOW_MS, LONGEST_MS, KEPT_KEY, askJson, browserStore } from '../src/data/midlineFeed.js';
import { LIST, MIDLINE, NO_SOURCE, voteOf } from '../src/analyzers/midline.js';

/* The Midline engine's data (src/data/midlineFeed.js): every source's answer over, under and on the Middle Level and without data; who is asked, how often, and what a failure does. */
const M5 = 300_000, H1 = 3_600_000, DAY = 86_400_000, T0 = Date.UTC(2026, 11, 22, 6, 0), FUTURES = 'https://futures.example', iso = (t) => new Date(t).toISOString();
/** M5's finished candles at T, always the same ones for the same time. */
const priceAt = (t) => 50_000 + 300 * Math.sin(t / 9e6), bar = (t) => { const o = priceAt(t), c = priceAt(t + M5); return { t, o, c, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, v: 2, bv: 1.1 }; };
const closed = (T) => Array.from({ length: 1000 }, (_, i) => bar(T - (1000 - i) * M5)), ctxAt = (T) => ({ openTime: T, closed: closed(T) });

/** What each address answers; s: +1 over the Middle Level, −1 under it, 0 on it (of the number itself: 17, 18 and 30 are then turned over). */
const days = (T, n, f) => Array.from({ length: n }, (_, i) => f(T - (T % DAY) - (n - i) * DAY, i === n - 1));
const ANSWERS = {
  book: (s) => ({ bids: [['49999', String(2 + s)], ['49900', '1']], asks: [['50001', '2'], ['50100', '1']] }),
  coins: (s) => COINS.map((_, i) => ({ openPrice: '10', lastPrice: i < 10 + 5 * s ? '11' : '9' })),
  eth: (s, T, limit = 302) => Array.from({ length: limit }, (_, i) => { const t = T - (limit - 1 - i) * M5, back = (T - M5 - t) / M5; return [t, '0', '0', '0', String(s ? priceAt(t + M5) / (30 + s * 0.001 * Math.max(0, 60 - back)) : 1500)]; }),
  perpetual: (s) => ({ result: [{ open_interest: 1000, last: 50_000, funding_8h: 0.0001 * s }] }),
  liquidations: (s, T) => ({ data: [{ details: [{ posSide: 'short', sz: String(2 + s), ts: String(T - H1) }, { posSide: 'long', sz: '2', ts: String(T - H1) }] }] }),
  accounts: (s, T) => [{ longShortRatio: String(1 + 0.2 * s), timestamp: T - M5 }], traders: (s, T) => [{ longShortRatio: String(1 + 0.2 * s), timestamp: T - M5 }],
  options: (s) => ({ result: ['C', 'P'].flatMap((kind) => [45_000, 50_000, 55_000].map((k) => ({ instrument_name: `BTC-29JAN27-${k}-${kind}`, mark_iv: kind === 'C' ? 50 + s : 50, open_interest: kind === 'C' ? (s > 0 ? 9 : s ? 0 : 5) : s > 0 ? 0 : s ? 9 : 5, volume: kind === 'P' ? 2 + s : 2, underlying_price: 50_000, estimated_delivery_price: 50_000 }))) }),
  dvol: (s, T) => ({ result: { data: Array.from({ length: 60 }, (_, i) => [T - (59 - i) * (DAY / 2), 0, 0, 0, 50 + (i === 59 ? s : 0)]) } }),
  chain: (s, T) => ({ data: days(T, 372, (t, end) => ({ time: iso(t), AdrActCnt: String(600_000 + (end ? s : 0)), CapMVRVCur: String(1.5 + (end ? s : 0)), FlowInExNtv: String(100 + s), FlowOutExNtv: '100' })) }),
  stablecoins: (s, T) => ({ data: ['usdc', 'usdt'].flatMap((asset) => days(T, 98, (t, end) => ({ asset, time: iso(t), SplyCur: String(1e11 + (end ? 1e9 * s : 0)) }))) }),
  cot: (s, T) => days(T, 13, (t, end) => ({ report_date_as_yyyy_mm_dd: iso(t), lev_money_positions_long: String(5000 + (end ? s : 0)), lev_money_positions_short: '9000' })).toReversed(),
  fear: (s, T) => ({ data: [{ value: String(50 + s), timestamp: String((T - (T % DAY)) / 1000) }] }),
  etf: (s, T) => [...days(T, 5, (t, end) => ({ gecko_id: 'bitcoin', day: iso(t), total_flow_usd: end ? 1e6 * s : 5 })), { gecko_id: 'ethereum', day: iso(T), total_flow_usd: -77 }],
  curve: (s, T) => ({ series: { docs: [['RIFLGFCY10_N.B', 4], ['RIFLGFCY02_N.B', 3]].map(([series_code, v], j) => { const L = days(T, 260, (t, end) => [iso(t).slice(0, 10), v + (end && !j ? s : 0)]); return { series_code, period: L.map((x) => x[0]), value: L.map((x, i) => (i === 100 ? 'NA' : x[1])) }; }) } }),
};
const nameOf = (url) => Object.entries({ 'depth?': 'book', 'ticker/24hr': 'coins', ETHUSDT: 'eth', 'BTC-PERPETUAL': 'perpetual', 'liquidation-orders': 'liquidations', globalLong: 'accounts', topLong: 'traders', 'kind=option': 'options', volatility_index: 'dvol', AdrActCnt: 'chain', SplyCur: 'stablecoins', 'cftc.gov': 'cot', '/fng/': 'fear', '/flows': 'etf', dbnomics: 'curve', 'nomics.world': 'curve' }).find(([k]) => url.includes(k))[1];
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
const FAST = ['accounts', 'book', 'coins', 'eth', 'liquidations', 'perpetual', 'traders'], HOURLY = ['dvol', 'options'], DAILY = ['chain', 'cot', 'etf', 'fear', 'stablecoins'];

test('every indicator from outside, from its source\'s own answer: over its Middle Level, under it, exactly on it, and nothing in the answer', () => {
  const C = closed(T0), read = (name, s) => { const K = SOURCES[name].read(ANSWERS[name](s, T0), { now: T0 + 5000, T: T0, C, kept: null }); return K; }, seen = new Set();
  for (const name of Object.keys(SOURCES)) for (const no of SOURCES[name].nos) {
    seen.add(no); if ([12, 19, 22].includes(no)) continue; // (below)
    const [over, under, on] = [1, -1, 0].map((s) => voteOf(no, read(name, s).marks[no])), turn = [17, 18, 30].includes(no) ? -1 : 1;
    assert.equal(over, turn, `${LIST[no]} over`); assert.equal(under, -turn, `${LIST[no]} under`); if (name !== 'eth') assert.equal(on, 0, `${LIST[no]} on it`);
  }
  assert.deepEqual([...seen, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 23, ...NO_SOURCE].sort((a, b) => a - b), Array.from({ length: 36 }, (_, i) => i + 1), 'all 36: a source, the candles, or none at all');
  assert.equal(voteOf(19, read('options', 1).marks[19]), 1, 'calls alone'); assert.equal(voteOf(19, read('options', -1).marks[19]), -1, 'puts alone');
  const perp = (oi, last, kept) => voteOf(12, SOURCES.perpetual.read({ result: [{ open_interest: oi, last, funding_8h: 0 }] }, { T: T0, kept }).marks[12]), was = { at: T0 - M5, now: { oi: 100, price: 10 } }; assert.deepEqual([perp(110, 11, was), perp(110, 9, was), perp(100, 11, was)], [1, -1, 0]); assert.equal(perp(110, 11, null), null); assert.equal(perp(110, 11, { ...was, at: T0 - 2 * M5 }), null, 'only against the candle before');
  const empty = { book: {}, coins: [], eth: [], perpetual: { result: [{}] }, liquidations: { data: [] }, accounts: [], traders: [], options: { result: [] }, dvol: { result: { data: [[T0, 0, 0, 0, 50]] } }, chain: { data: [{ time: iso(T0) }] }, stablecoins: { data: ['usdc', 'usdt'].map((asset) => ({ asset, time: iso(T0), SplyCur: null })) }, cot: [{ report_date_as_yyyy_mm_dd: iso(T0) }], fear: { data: [{ timestamp: '1' }] }, etf: [{ gecko_id: 'bitcoin', day: iso(T0), total_flow_usd: null }], curve: { series: { docs: ['CY10', 'CY02'].map((series_code) => ({ series_code, period: ['2026-12-10'], value: [4] })) } } };
  for (const [name, x] of Object.entries(empty)) for (const no of SOURCES[name].nos) assert.equal(voteOf(no, SOURCES[name].read(x, { now: T0, T: T0, C, kept: null })?.marks[no]), null, LIST[no]);
  assert.equal(SOURCES.accounts.read([{ longShortRatio: '2', timestamp: T0 - H1 }], { T: T0, now: T0 }), null, 'an old ratio');
});

test('a count is made once a closed candle, a moment after the close, and stays until the next one is there', async () => {
  const P = page(), at = T0 + ASK_AFTER_MS; P.T = T0; assert.deepEqual(P.look(at - 1), { buy: null, sell: null }); assert.equal(P.asked.length, 0, 'not before the candle is final');
  const a = await P.go(at); assert.ok(Object.isFrozen(a)); assert.equal(P.news, 1); assert.deepEqual(P.names(), [...FAST, ...HOURLY, ...DAILY, 'curve'].sort()); assert.ok(a.buy > 0 && a.sell > 0); assert.ok(a.buy + a.sell >= 28 && a.buy + a.sell <= 32);
  P.say = (name, T, url) => ANSWERS[name](-1, T, 302); for (const s of [1, 60, 200, 290]) assert.equal(await P.go(at + s * 1000), a, 'the same object: nothing moves inside the candle'); assert.equal(P.asked.length, 15);
  P.T = T0 + M5; assert.equal(P.look(T0 + M5 + 1000), a, 'the last one stays until the new one is there'); const b = await P.go(T0 + M5 + ASK_AFTER_MS); assert.notDeepEqual(b, a); assert.deepEqual(P.names(T0 + M5), FAST, 'an hour\'s and a day\'s numbers are kept'); assert.equal(P.news, 2);
});

test('while the answers are on their way the last count stays; an answer that never comes holds nothing up longer than its time', async () => {
  const P = page(); await P.go(T0 + 5000); const a = P.look(T0 + 6000); let let1; P.say = (name, T, url) => (name === 'book' ? new Promise((_, no) => { let1 = no; }) : ANSWERS[name](1, T, 302)); assert.equal(await P.go(T0 + M5 + 5000), a); let1(new Error('timeout')); await settle();
  const b = P.look(T0 + M5 + 16_000); assert.notEqual(b, a); assert.equal(P.feed.explain().T, T0 + M5); assert.equal(P.feed.explain().votes[10].vote, null, 'the order book has no vote'); assert.ok(P.asked.every((x) => x.ms === (x.name === 'curve' ? SLOW_MS : ASK_MS))); assert.ok(ASK_MS <= 10_000);
  const Q = page({ say: (name, T) => (name === 'curve' ? new Promise(() => {}) : ANSWERS[name](1, T, 302)) }); assert.ok((await Q.go(T0 + 5000)).buy > 0, 'nobody waits for the big one');
});

test('the page\'s clock may stand on half a millisecond: the addresses get whole numbers', async () => {
  const P = page(); await P.go(T0 + 5000.5); assert.match(P.asked.find((x) => x.name === 'dvol').urls[0], /start_timestamp=\d+&end_timestamp=\d+&/); assert.equal(P.asked.length, 15);
});

test('requests: once a candle, an hour, a day, a week; a whole day of them counted', async () => {
  const P = page(); for (let T = T0; T < T0 + DAY; T += M5) await P.go(T + 5000);
  const n = (name) => P.asked.filter((x) => x.name === name).length; for (const name of FAST) assert.equal(n(name), 288, name); for (const name of HOURLY) assert.equal(n(name), 24, name); for (const name of DAILY) assert.equal(n(name), 2, `${name}: at the start and the next morning`); assert.equal(n('curve'), 1);
  for (let T = T0 + DAY; T < T0 + DAY + H1; T += M5) assert.ok(P.names(T).length <= 9); const late = P.asked.filter((x) => x.name === 'chain' && x.T > T0 + H1); assert.deepEqual(late.map((x) => iso(x.T).slice(11, 16)), ['05:00']);
  const eth = P.asked.filter((x) => x.name === 'eth').map((x) => Number(/limit=(\d+)/.exec(x.urls[0])[1])); assert.equal(eth[0], 302); assert.deepEqual([...new Set(eth.slice(1))], [4], 'then only the new candle');
  const R = page({ kept: P.saved }), T = T0 + 8 * DAY; await R.go(T + 5000); assert.ok(R.names().includes('curve'), 'a week later');
});

test('ETH\'s kept closes and the new ones join: the same marks as when all is asked for at once', async () => {
  const say = (name, T, url) => (name === 'eth' ? Array.from({ length: Number(/limit=(\d+)/.exec(url)[1]) }, (_, i, n = Number(/limit=(\d+)/.exec(url)[1])) => { const t = T - (n - 1 - i) * M5; return [t, '0', '0', '0', String(1500 + 9 * Math.cos(t / 7e6))]; }) : ANSWERS[name](1, T)); // (the same closes whenever asked)
  const P = page({ say }); for (const k of [0, 1, 2, 5, 40]) await P.go(T0 + k * M5 + 5000); const Q = page({ say }); await Q.go(T0 + 40 * M5 + 5000);
  const of = (X) => X.feed.explain().votes.filter((v) => [21, 22].includes(v.no)); assert.deepEqual(of(P), of(Q)); assert.ok(of(P).every((v) => v.vote !== null)); assert.equal(P.saved.kept.eth.closes.length, 300);
  P.saved.kept.eth.closes.length = 10; const S = page({ say, kept: P.saved }); await S.go(T0 + 41 * M5 + 5000); assert.match(S.asked.find((x) => x.name === 'eth').urls[0], /limit=302/, 'too few kept: all of them again');
});

test('a reload: the same count, nothing asked for again; what is kept is small', async () => {
  const P = page(); const a = await P.go(T0 + 5000), Q = page({ kept: P.saved, say: () => { throw new Error('asked again'); } }); assert.deepEqual(Q.look(T0 + 60_000), a); await settle(); assert.equal(Q.asked.length, 0); assert.deepEqual(Q.feed.explain(), P.feed.explain());
  const R = page({ kept: P.saved }); await R.go(T0 + M5 + 5000); assert.deepEqual(R.names(), FAST); assert.ok(JSON.stringify(P.saved).length < 12_000, `${JSON.stringify(P.saved).length}`);
  for (const bad of [{ v: 2, last: { T: T0 } }, 'x', 7, { v: 1 }, { v: 1, last: {} }]) assert.deepEqual(page({ kept: bad }).look(T0 + 1000), { buy: null, sell: null });
});

test('a source that is shut blocks nothing: its indicators have no vote and it is asked ever more seldom; back again, at once as before', async () => {
  let shut = true; const P = page({ say: (name, T) => { if (shut && ['accounts', 'traders'].includes(name)) throw new Error('HTTP 451'); return ANSWERS[name](1, T, 302); } }), tries = [];
  for (let k = 0; k < 288; k++) { const v = await P.go(T0 + k * M5 + 5000); assert.ok(v.buy > 0); if (P.names(T0 + k * M5).includes('accounts')) tries.push(k); assert.equal(P.feed.explain().votes[13].vote, null); assert.equal(P.feed.explain().votes[32].vote, null); }
  assert.deepEqual(tries.slice(0, 7), [0, 1, 3, 7, 15, 31, 63]); assert.ok(tries.length <= 10); assert.ok(tries.slice(1).every((k, i) => (k - tries[i]) * M5 <= LONGEST_MS));
  shut = false; let back = null; for (let k = 288; k < 450; k++) { await P.go(T0 + k * M5 + 5000); if (back === null && P.feed.explain().votes[13].vote) back = k; } assert.ok(back !== null && back < 288 + 72); assert.ok(P.names(T0 + 449 * M5).includes('accounts'));
  const none = page({ say: () => { throw new Error('offline'); } }), v = await none.go(T0 + 5000); assert.equal(none.feed.explain().votes.filter((x) => x.vote !== null).length, 11, 'the candles\' own eleven'); assert.equal(v.buy + v.sell, 11);
  const without = page({ futures: null }); await without.go(T0 + 5000); assert.ok(!without.names().some((x) => ['accounts', 'traders'].includes(x)));
});

test('what is too old does not vote: a fast number of another candle, an hour\'s after three, a day\'s after days', async () => {
  const P = page(); await P.go(T0 + 5000); P.say = () => { throw new Error('gone'); }; const known = async (T) => { await P.go(T + 5000); return P.feed.explain().votes.filter((v) => v.vote !== null).map((v) => v.no); };
  const next = await known(T0 + M5); for (const no of [11, 12, 14, 15, 16, 20, 21, 22, 33]) assert.ok(!next.includes(no), LIST[no]); for (const no of [13, 17, 18, 19, 24, 26, 27, 28, 30, 31, 35, 36]) assert.ok(next.includes(no), LIST[no]);
  const later = await known(T0 + 4 * H1); for (const no of [17, 19, 24]) assert.ok(!later.includes(no), LIST[no]); assert.ok(later.includes(18)); const week = await known(T0 + 8 * DAY); assert.deepEqual(week.filter((no) => [13, 18, 26, 27, 28, 30, 31, 35, 36].includes(no)), [13, 28]); assert.deepEqual((await known(T0 + 60 * DAY)).filter((no) => no > 10 && no !== 23), []);
});

test('Gamma Exposure follows the price of every candle, against the level of the last hour', async () => {
  const P = page({ say: (name, T) => (name === 'options' ? { result: [[52_000, 'P'], [54_000, 'C']].map(([k, c]) => ({ instrument_name: `BTC-29JAN27-${k}-${c}`, mark_iv: 40, open_interest: 9, volume: 1, underlying_price: 53_000, estimated_delivery_price: 53_000 })) } : ANSWERS[name](1, T, 302)) });
  await P.go(T0 + 5000); const x = P.feed.explain().votes[18]; assert.equal(x.value, closed(T0).at(-1).c); assert.ok(x.middle > 50_000 && x.middle < 56_000); assert.equal(x.vote, -1); await P.go(T0 + M5 + 5000); const y = P.feed.explain().votes[18]; assert.equal(y.middle, x.middle); assert.equal(y.value, closed(T0 + M5).at(-1).c);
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
  const all = Object.values(SOURCES).flatMap((S) => S.urls({ now: T0, T: T0, kept: null, futures: FUTURES })); assert.deepEqual([...new Set(all.map((u) => new URL(u).host))].sort(), ['api.alternative.me', 'api.binance.com', 'api.db.nomics.world', 'community-api.coinmetrics.io', 'data-api.binance.vision', 'etfs.llama.fi', 'futures.example', 'publicreporting.cftc.gov', 'www.deribit.com', 'www.okx.com']); for (const u of all) assert.doesNotMatch(u, /key=|token|secret/i);
  assert.equal(MIDLINE.mvrv, 365);
});
