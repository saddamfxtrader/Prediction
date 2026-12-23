import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  FuturesFeed, futuresKlines, FUTURES_REST, FUTURES_WS, FUTURES_FIRST, FUTURES_FINAL_MS, FUTURES_LATE_MS, FUTURES_OVERLAP, FUTURES_MISSING, FUTURES_RETRY_MS, FUTURES_RETRY_MOST_MS,
  FUTURES_LIMITED_MS, FUTURES_REJOIN_MOST_MS, FUTURES_SILENT_MS,
} from '../src/data/futuresFeed.js';

/*
 * The futures' volumes for the volume engine (src/data/futuresFeed.js): two requests at the start and one connection, nothing asked
 * for again while it brings the candles; what is missing after a gap; a place where the address does not answer. No real network here.
 */

const M5 = 300_000, M15 = 900_000, T0 = Date.UTC(2026, 11, 14, 9);
/** The exchange's own volume of the M5 candle opening at t (thousandths of a coin). */
const vol = (t) => { const x = (Math.floor(t / M5) * 7919) % 90_001; return { v: (10_000 + x) / 1000, bv: (4_000 + (x >> 1)) / 1000 }; };
const r3 = (x) => Math.round(1000 * x) / 1000;
const candle = (t, ms) => { const g = Array.from({ length: ms / M5 }, (_, k) => vol(t + k * M5)); return { t, v: r3(g.reduce((s, x) => s + x.v, 0)), bv: r3(g.reduce((s, x) => s + x.bv, 0)) }; };
/** A world with its own clock: the exchange's answers, the connections made, and the feed. */
function world({ at = T0 + 60_000, fail = () => null, gone = [] } = {}) {
  const W = { now: at, asked: [], sockets: [], changed: 0, fail, gone: new Set(gone) };
  const klines = async (interval, limit) => {
    W.asked.push([interval, limit]);
    const e = W.fail(interval);
    if (e) throw e;
    const ms = interval === '5m' ? M5 : M15, open = Math.floor(W.now / ms) * ms;
    return Array.from({ length: limit }, (_, i) => open - (limit - 1 - i) * ms).filter((t) => !W.gone.has(t)).map((t) => candle(t, ms));
  };
  const connect = (url) => { const ws = { url, closed: false, close() { this.closed = true; } }; W.sockets.push(ws); return ws; };
  W.feed = new FuturesFeed({ now: () => W.now, klines, connect, onChange: () => { W.changed++; } });
  /** Lets the clock run second by second; every: what happens at each. */
  W.go = async (ms, every = () => {}) => { for (const end = W.now + ms; W.now < end;) { W.now += 1000; every(W.now); W.feed.tick(); await null; await null; await null; await null; await null; await null; } };
  W.say = (t, final = false, x = vol(t)) => W.sockets.at(-1).onmessage?.({ data: JSON.stringify({ e: 'kline', k: { t, i: '5m', v: String(x.v), V: String(x.bv), x: final } }) });
  return W;
}
const started = async (o) => { const W = world(o); W.feed.tick(); await W.go(2000); return W; };
/** The connection as it is: the running candle every second, its last message at the close. */
const stream = (W) => (now) => { const open = Math.floor(now / M5) * M5; if (now === open) W.say(open - M5, true); else W.say(open); };

test('the start: two requests, then one connection; the finished candles only, never the running one', async () => {
  const W = world();
  assert.equal(W.feed.loading, true);
  W.feed.tick();
  assert.equal(W.sockets.length, 0, 'no connection before there is a history to go on from');
  await W.go(2000);
  assert.deepEqual(W.asked, [['5m', FUTURES_FIRST['5m']], ['15m', FUTURES_FIRST['15m']]]);
  const F = W.feed;
  assert.deepEqual([F.loading, F.last, F.five.size, F.high.size, W.changed > 0], [false, T0 - M5, 199, 999, true]);
  assert.deepEqual([...F.five.keys()].at(-1), T0 - M5);
  assert.deepEqual([...F.high.keys()].at(-1), T0 - M15);
  assert.deepEqual(F.five.get(T0 - M5), vol(T0 - M5));
  assert.deepEqual(W.sockets.map((s) => s.url), ['wss://fstream.binance.com/market/ws/btcusdt@kline_5m']);
});

test('the connection brings every candle: nothing is asked for again; three M5 candles are the exchange\'s M15 candle; the lists stay as long, a new Map each time', async () => {
  const W = await started(), n = W.asked.length, five = W.feed.five, high = W.feed.high;
  await W.go(65 * 60_000, stream(W));
  assert.equal(W.asked.length, n, 'no request in 65 minutes');
  assert.equal(W.sockets.length, 1);
  const F = W.feed, last = Math.floor(W.now / M5) * M5 - M5;
  assert.equal(F.last, last);
  assert.deepEqual([F.five.size, F.high.size], [200, 999]);
  for (const [t, x] of F.five) assert.deepEqual(x, vol(t));
  for (const [t, x] of F.high) { const { v, bv } = candle(t, M15); assert.deepEqual(x, { v, bv }); }
  assert.equal([...F.high.keys()].at(-1), Math.floor((last + M5) / M15) * M15 - M15);
  assert.ok(F.five !== five && F.high !== high && five.size === 199 && high.size === 999, 'the Maps handed out are never changed');
  // the running candle: what the last message said, and when
  assert.deepEqual(F.running, { t: last + M5, ...vol(last + M5), at: W.now });
});

test('a candle that did not come by itself is asked for, with the few before it; a long gap: everything is read anew', async () => {
  const W = await started(), n = W.asked.length;
  await W.go(T0 + M5 - W.now + FUTURES_LATE_MS - 1000, (now) => W.say(Math.floor(now / M5) * M5));
  assert.equal(W.asked.length, n, `not before ${FUTURES_LATE_MS} ms after the close`);
  await W.go(2000, (now) => W.say(Math.floor(now / M5) * M5));
  assert.deepEqual(W.asked.slice(n), [['5m', 1 + FUTURES_OVERLAP + 1]]);
  assert.equal(W.feed.last, T0);
  // the phone slept for 40 minutes
  W.now += 40 * 60_000;
  await W.go(2000);
  assert.deepEqual(W.asked.at(-1), ['5m', 8 + FUTURES_OVERLAP + 1]);
  assert.equal(W.feed.last, Math.floor(W.now / M5) * M5 - M5);
  assert.equal([...W.feed.high.keys()].at(-1), Math.floor(W.now / M15) * M15 - M15, 'the M15 candles go on too');
  // for a day
  const m = W.asked.length;
  W.now += (FUTURES_MISSING + 100) * M5;
  await W.go(2000);
  assert.deepEqual(W.asked.slice(m), [['5m', FUTURES_FIRST['5m']], ['15m', FUTURES_FIRST['15m']]]);
  assert.equal(W.feed.last, Math.floor(W.now / M5) * M5 - M5);
  for (const [t, x] of W.feed.five) assert.deepEqual(x, vol(t));
});

test('an answer that is too fresh: a candle closed less than a moment ago is not final yet', async () => {
  const W = world({ at: T0 + FUTURES_FINAL_MS - 1000 });
  W.feed.tick();
  await null; await null; await null; await null; await null; await null;
  assert.equal(W.feed.last, T0 - 2 * M5);
  await W.go(FUTURES_RETRY_MS + 1000);
  assert.equal(W.feed.last, T0 - M5, 'asked for a little later');
});

test('a candle nobody traded in is left out by the exchange: it counts as one without volume', async () => {
  const W = await started({ gone: [T0 - 7 * M5] });
  assert.deepEqual(W.feed.five.get(T0 - 7 * M5), { v: 0, bv: 0 });
  assert.equal(W.feed.five.size, 199);
});

test('where the address does not answer (451): it is asked ever more seldom, no connection is made, and it is known at once that there is nothing', async () => {
  const W = world({ fail: () => Object.assign(new Error('HTTP 451'), { rateLimited: false }) }), times = [];
  W.feed.tick();
  await W.go(1000);
  assert.deepEqual([W.feed.loading, W.feed.last, W.sockets.length, W.changed], [false, null, 0, 1]);
  let n = W.asked.length;
  await W.go(3 * 3_600_000, () => { if (W.asked.length > n) { n = W.asked.length; times.push(W.now); } });
  const waits = times.slice(1).map((t, i) => t - times[i]);
  assert.ok(waits[0] < waits[1] && waits.every((w) => w <= FUTURES_RETRY_MOST_MS + 2000), `${waits}`);
  assert.ok(times.length < 25, `${times.length} tries in three hours`);
  assert.equal(W.sockets.length, 0);
  // the address answers again: everything is there
  W.fail = () => null;
  await W.go(FUTURES_RETRY_MOST_MS + 5000);
  assert.equal(W.feed.last, Math.floor(W.now / M5) * M5 - M5);
  assert.ok(W.sockets.length > 0);
});

test('a rate limit: at least a minute without a request', async () => {
  const W = world({ fail: () => Object.assign(new Error('HTTP 429'), { rateLimited: true }) });
  W.feed.tick();
  await W.go(1000);
  const n = W.asked.length;
  await W.go(FUTURES_LIMITED_MS - 2000);
  assert.equal(W.asked.length, n);
  await W.go(4000);
  assert.ok(W.asked.length > n);
});

test('the connection breaks or falls silent: made anew, ever more seldom while it does not hold; the running candle unknown meanwhile; an old one\'s words are not heard', async () => {
  const W = await started();
  W.say(T0);
  assert.ok(W.feed.running);
  const old = W.sockets[0], heard = old.onmessage;
  old.onclose();
  assert.equal(W.feed.running, null);
  await W.go(2000);
  assert.equal(W.sockets.length, 2);
  heard({ data: JSON.stringify({ k: { t: T0, i: '5m', v: '1', V: '1', x: false } }) });
  assert.equal(W.feed.running, null);
  await W.go(FUTURES_SILENT_MS + 5000);
  assert.equal(W.sockets.length, 3, 'silent: made anew');
  assert.equal(W.sockets[1].closed, true);
  const n = W.sockets.length;
  await W.go(20 * 60_000, () => W.sockets.at(-1).onclose?.());
  assert.ok(W.sockets.length - n <= 6 + (20 * 60_000) / FUTURES_REJOIN_MOST_MS, `${W.sockets.length - n} in twenty minutes`);
  // the candles that closed meanwhile were asked for one by one
  assert.equal(W.feed.last, Math.floor((W.now - FUTURES_LATE_MS) / M5) * M5 - M5);
});

test('broken messages change nothing', async () => {
  const W = await started(), ws = W.sockets[0], before = [W.feed.five, W.feed.last];
  for (const data of ['', '{', 'null', '{"k":null}', '{"k":{"i":"1m","t":1}}', JSON.stringify({ k: { i: '5m', t: T0, v: 'x', V: '1', x: true } }), JSON.stringify({ k: { i: '5m', t: 'x', v: '1', V: '1', x: true } })]) ws.onmessage({ data });
  W.say(T0 + 3 * M5, true); // a finished candle after a gap: not joined to ours, the missing ones are asked for
  assert.deepEqual([W.feed.five, W.feed.last], before);
  assert.equal(W.feed.five, before[0]);
});

test('the request: the official address of BTCUSDT\'s futures candles; the volume and the takers\' buying of each; a refusal is an error, a rate limit is told apart', async () => {
  const real = globalThis.fetch, urls = [];
  let res = { ok: true, status: 200, json: async () => [[T0, '1', '2', '0', '1', '12.3450', T0 + M5 - 1, '9', 7, '4.5670', '5', '0'], [T0 + M5, '1', '2', '0', '1', '0.1', 0, '9', 7, '0', '5', '0']] };
  globalThis.fetch = async (url) => { urls.push(url); return res; };
  try {
    assert.deepEqual(await futuresKlines('5m', 2), [{ t: T0, v: 12.345, bv: 4.567 }, { t: T0 + M5, v: 0.1, bv: 0 }]);
    assert.deepEqual(urls, ['https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=5m&limit=2']);
    res = { ok: false, status: 451 };
    await assert.rejects(futuresKlines('5m', 2), (e) => !e.rateLimited);
    res = { ok: false, status: 429 };
    await assert.rejects(futuresKlines('5m', 2), (e) => e.rateLimited);
  } finally {
    globalThis.fetch = real;
  }
});

test('boundaries: only the volume engine gets it; no address but the futures\' two; no other source file speaks to the futures', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8'), src = read('../src/data/futuresFeed.js');
  assert.deepEqual([...new Set(src.match(/(https|wss):\/\/[a-z.]+/g))], ['https://fapi.binance.com', 'wss://fstream.binance.com']);
  assert.deepEqual([FUTURES_REST, FUTURES_WS], ['https://fapi.binance.com', 'wss://fstream.binance.com/market/ws']);
  const users = [];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) { if (e.isDirectory()) walk(`${dir}${e.name}/`); else if (e.name.endsWith('.js') && e.name !== 'futuresFeed.js' && /futuresFeed|fapi\.|fstream\./.test(read(`${dir}${e.name}`))) users.push(e.name); } };
  walk('../src/');
  assert.deepEqual(users.sort(), ['main.js', 'volumeFeed.js']);
  assert.ok(!/import[^;]*futuresFeed/.test(read('../src/data/volumeFeed.js')), 'the volume feed is only handed it');
  assert.match(read('../src/main.js'), /new VolumeFeed\(\{ structures, seconds: market\.seconds, futures \}\)/);
});
