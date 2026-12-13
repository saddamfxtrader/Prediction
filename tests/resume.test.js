import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryBackend } from '../src/store/db.js';
import { SecondStore, SECOND_RETAIN_MS } from '../src/store/secondStore.js';
import { MarketSocket } from '../src/data/socket.js';
import { MarketDataManager } from '../src/data/marketData.js';

/*
 * Coming back to the app (Home, another app, the floating window) must not download
 * every second of the running candle again: the kept 1-second bars are reused and only
 * the seconds the page missed are fetched; the socket reconnects at once.
 */
const T = Date.UTC(2026, 0, 5, 10, 43); // M5 opened at 10:40
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Two trades in every second: a buy, then a sell. The exchange 1s kline is made of the same two. */
const price = (s) => 100_000 + Math.round(40 * Math.sin(s / 97_000) * 100) / 100 + ((s / 1000) % 7);
const tradesOf = (s) => [
  { a: 2 * (s / 1000), p: String(price(s)), q: '0.1', T: s + 100, E: s + 100, m: false, f: 1, l: 1 },
  { a: 2 * (s / 1000) + 1, p: String(price(s) + 1.5), q: '0.2', T: s + 600, E: s + 600, m: true, f: 1, l: 1 },
];
const kline = (s) => {
  const o = price(s), c = o + 1.5;
  return { t: s, o, h: c, l: o, c, v: 0.30000000000000004, bv: 0.1, n: 2 };
};
const liveTrade = (d) => ({ price: +d.p, qty: +d.q, time: d.T, buyerIsMaker: d.m, count: 1 });

test('kept seconds: only whole seconds from the live stream, never the first or a guessed one', () => {
  const store = new SecondStore(new MemoryBackend(), async () => []);
  const s0 = T;
  for (const s of [s0, s0 + 1000, s0 + 2000]) for (const d of tradesOf(s)) store.trade(liveTrade(d));
  // s0: the stream started inside it (earlier trades missed); s0+2000: still open
  assert.deepEqual([...store.bars.keys()], [s0 + 1000]);
  assert.deepEqual(store.bars.get(s0 + 1000), kline(s0 + 1000));

  // quiet seconds are kept only once a later trade proves them quiet
  for (const d of tradesOf(s0 + 5000)) store.trade(liveTrade(d));
  assert.deepEqual([...store.bars.keys()], [s0 + 1000, s0 + 2000, s0 + 3000, s0 + 4000]);
  assert.equal(store.bars.get(s0 + 3000).c, price(s0 + 2000) + 1.5);

  // the stream broke: the open second is dropped, and the next one starts a new stream
  store.broken();
  for (const s of [s0 + 9000, s0 + 10_000]) for (const d of tradesOf(s)) store.trade(liveTrade(d));
  assert.deepEqual(store.gaps(s0, s0 + 11_000), [[s0, s0 + 1000], [s0 + 5000, s0 + 11_000]]);
});

test('kept seconds: missing ones downloaded once, quiet ones filled, kept two M5 candles (10 min)', async () => {
  assert.equal(SECOND_RETAIN_MS, 600_000);
  const calls = [];
  const fetch = async (from, to) => {
    calls.push([from, to]);
    await sleep(5);
    const out = [];
    for (let s = from; s < to; s += 1000) if ((s / 1000) % 10 !== 3) out.push(kline(s)); // :x3 = no trades
    return out;
  };
  const backend = new MemoryBackend();
  const store = new SecondStore(backend, fetch);
  const now = () => T + 3_600_000;
  // two callers ask together: the 15 minutes they share are fetched once
  await Promise.all([store.fill(T, T + 1_800_000, now), store.fill(T + 900_000, T + 1_800_000, now)]);
  const fetched = calls.reduce((n, [a, b]) => n + (b - a) / 1000, 0);
  assert.equal(fetched, 1800);
  const { bars, end } = store.run(T, T + 1_800_000);
  assert.equal(end, T + 1_800_000);
  assert.equal(bars.length, 1800);
  const quiet = bars.find((b) => (b.t / 1000) % 10 === 3);
  assert.deepEqual(quiet, { t: quiet.t, o: quiet.o, h: quiet.o, l: quiet.o, c: quiet.o, v: 0, bv: 0, n: 0 });
  assert.equal(quiet.o, store.bars.get(quiet.t - 1000).c);

  // a reload: the next page gets them from the cache and downloads nothing
  await store.flush();
  const next = new SecondStore(backend, fetch);
  await next.load(T - 1000);
  calls.length = 0;
  await next.fill(T, T + 1_800_000, now);
  assert.deepEqual(calls, []);
  assert.deepEqual(next.run(T, T + 1_800_000).bars, bars);

  // only what the exchange has as final is asked for: never the second still open
  calls.length = 0;
  await next.fill(T + 1_800_000, T + 1_810_000, () => T + 1_806_500);
  assert.deepEqual(calls, [[T + 1_800_000, T + 1_804_000]]);

  await next.prune(T + 1_810_000 + SECOND_RETAIN_MS);
  assert.equal(next.bars.size, 0);
  assert.deepEqual(await backend.secondsFrom(0), []);
});

test('back in the foreground: a silent socket reconnects at once, a live one is left alone', () => {
  const made = [];
  const real = globalThis.WebSocket;
  globalThis.WebSocket = class { constructor(url) { this.url = url; made.push(this); } close() {} };
  try {
    let closed = 0;
    const s = new MarketSocket({ onOpen() {}, onClose() { closed++; }, onMessage() {} });
    s.connect();
    s.wake();
    assert.equal(made.length, 1, 'live: untouched');
    s.lastMessageAt = Date.now() - 60_000; // the phone stopped it in the background
    s.attempt = 5;                         // the backoff would wait 30 s
    s.wake();
    assert.equal(made.length, 2);
    assert.equal(closed, 1);
    assert.equal(s.attempt, 0);
    s.ws = null; // closed earlier, waiting for its retry
    s.wake();
    assert.equal(made.length, 3);
    clearTimeout(s.retryTimer);
  } finally {
    globalThis.WebSocket = real;
  }
});

test('reconnect in the same candle: only the missed seconds are downloaded, the candle is whole', { timeout: 30_000 }, async () => {
  const calls = { seconds: [], context: 0, limits: [] };
  let feed;
  const ms = { '5m': 300_000 };
  const exchange = {
    serverTime: async () => feed.now(),
    klines: async (interval, { startTime, endTime, limit = 500 } = {}) => {
      calls.context++;
      calls.limits.push(`${interval}:${limit}`);
      const step = ms[interval];
      const last = Math.floor((endTime ?? feed.now()) / step) * step;
      const first = startTime ?? last - (limit - 1) * step;
      const out = [];
      for (let t = first; t <= last && out.length < limit; t += step) {
        const o = 100_000 + ((t / step) % 5) * 10;
        out.push({ t, o, h: o + 60, l: o - 60, c: o + 5, v: 50, bv: 26, n: 900 });
      }
      return out;
    },
    klineRange: async (interval, step, from, to) => {
      assert.equal(interval, '1s');
      calls.seconds.push([from, to]);
      const out = [];
      for (let s = from; s < to; s += 1000) out.push(kline(s));
      return out;
    },
  };
  feed = new MarketDataManager({ onChange() {}, exchange });
  feed.offset = T - Date.now();

  // the live stream, 3 s behind (so the exchange 1s klines before it are already final)
  let sent = T - 3000, on = true;
  const pump = setInterval(() => {
    if (!on) return;
    for (; sent + 1000 <= feed.now() - 3000; sent += 1000) {
      for (const d of tradesOf(sent)) feed.socket.onMessage('aggTrade', d);
    }
  }, 20);
  const synced = async () => {
    for (let i = 0; i < 300 && !feed.list().every((e) => e.synced); i++) await sleep(20);
    assert.ok(feed.list().every((e) => e.synced), feed.list().map((e) => e.error).join());
  };
  try {
    feed.socket.onOpen();
    await synced();
    // first start: each second fetched once, from the M5 candle's open
    const seen = new Set();
    for (const [a, b] of calls.seconds) for (let s = a; s < b; s += 1000) { assert.ok(!seen.has(s)); seen.add(s); }
    assert.ok(seen.has(Math.floor(T / 300_000) * 300_000) && seen.has(T - 3000), 'the M5 candle from its open');
    assert.ok(!seen.has(Math.floor(T / 300_000) * 300_000 - 1000), 'nothing before it');
    assert.deepEqual(feed.list().map((e) => e.tf.id), ['M5']);
    // the timeframe's own candles: 1000 of them in one request, for the E / I structure and the chart
    assert.deepEqual(calls.limits, ['5m:1000'], calls.limits.join());
    for (const e of feed.list()) {
      const { internal, external } = e.ctx.context;
      assert.ok(internal && external, e.tf.id);
      assert.ok(e.session.smc.internal && e.session.smc.external, e.tf.id);
    }

    // Home button: the phone closes the socket; 5 s pass with no trades
    await sleep(300);
    const context = calls.context, before = calls.seconds.length;
    on = false;
    feed.socket.onClose();
    assert.equal(feed.status.connection, 'offline');
    await sleep(100);
    sent += 5000;
    feed.offset += 5000;
    on = true;
    feed.socket.onOpen();
    const back = Date.now();
    await synced();
    assert.ok(Date.now() - back < 2000, `ready in ${Date.now() - back} ms`);
    assert.equal(calls.context, context, 'the context of the candle is not asked for again');
    const again = calls.seconds.slice(before).reduce((n, [a, b]) => n + (b - a) / 1000, 0);
    assert.ok(again > 0 && again <= 10, `${again} seconds downloaded again`);

    // the rebuilt candle holds every second since its open, live or downloaded
    await sleep(300);
    for (const e of feed.list()) {
      const s = e.session;
      const want = [];
      for (let t = s.openTime; t <= s.lastBarT; t += 1000) want.push(kline(t));
      assert.equal(s.bars, want.length, `${e.tf.id}: one bar for each second, none missing or twice`);
      assert.equal(s.current, want.at(-1).c, e.tf.id);
      assert.equal(s.high, Math.max(s.open, ...want.map((k) => k.h)), e.tf.id);
      assert.equal(s.low, Math.min(s.open, ...want.map((k) => k.l)), e.tf.id);
      assert.ok(s.lastBarT >= T + 5000 - 6000, e.tf.id);
    }
  } finally {
    clearInterval(pump);
    for (const e of feed.list()) clearTimeout(e.retryTimer);
  }
});
