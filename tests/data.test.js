import test from 'node:test';
import assert from 'node:assert/strict';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { RenderLoop } from '../src/ui/renderLoop.js';
import { aggregateBars } from '../src/session/levels.js';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';

const M = 60_000;
const T = Date.UTC(2026, 0, 5, 8); // 08:00 UTC
const ctx = { atr: 400, sigma1s: 0.00006, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };

/** An exchange that counts every request and answers with nothing. */
function exchange(extra = {}) {
  const calls = [];
  const rec = (name) => async (...args) => { calls.push(name); return extra[name]?.(...args) ?? []; };
  return {
    calls,
    klines: rec('klines'), klineRange: rec('klineRange'), aggTrades: rec('aggTrades'),
    serverTime: async () => { calls.push('serverTime'); return extra.serverTime?.() ?? Date.now(); },
  };
}

const waitFor = async (f, ms = 2000) => {
  for (const end = Date.now() + ms; !f();) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
};

/** 1s bars of [from, to), rising from p, with volume. */
function seconds(from, to, p = 100_000) {
  const out = [];
  for (let t = from; t < to; t += 1000) {
    const o = p; p += Math.sin(t / 7000) * 3;
    out.push({ t, o, h: Math.max(o, p) + 1, l: Math.min(o, p) - 1, c: p, v: 0.5, bv: 0.3, n: 3 });
  }
  return out;
}

test('a new candle starts without the exchange: context prefetched, completed from kept seconds', async () => {
  const ex = exchange();
  const feed = new MarketDataManager({ timeframes: ['M15'], onChange: () => {}, exchange: ex });
  const m15 = feed.engines.M15;
  const open0 = T + 15 * M, next = T + 30 * M;
  // the M15 candle 08:15 runs
  m15.session = new CandleSession(open0, 100_000, ctx, 'M15');
  m15.synced = true;
  m15.builder.reset(next, 100_000);
  // the kept seconds of the whole old candle
  const kept = seconds(open0, next);
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  // the context bars, downloaded at 08:29:30 (their newest bars were still running)
  const at = next - 30_000;
  const old = (step, n, end) => Array.from({ length: n }, (_, i) => ({ t: end - (n - i) * step, o: 100_000, h: 100_050, l: 99_950, c: 100_000, v: 30, bv: 15, n: 9 }));
  // the longer list of 15m candles for the E / I structure (with swings), downloaded with them
  const longer = [...old(15 * M, 299, open0).map((b, i) => ({ ...b, h: b.h + 40 * Math.sin(i / 2), l: b.l + 40 * Math.sin(i / 2), c: b.c + 40 * Math.sin(i / 2) })),
    { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }];
  m15.pre = {
    openTime: next, at,
    bars: {
      candles: [...old(15 * M, 99, open0), { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }],
      structure: longer,
      minutes: [...old(M, 59, next - M), { t: next - M, o: 1, h: 1, l: 1, c: 1, v: 0, bv: 0, n: 0 }],
    },
  };
  feed.now = () => next + 200;
  feed.socket.onMessage('aggTrade', { a: 1, p: '100123', q: '0.4', T: next + 100, E: next + 100, m: false, f: 1, l: 1 });
  await waitFor(() => m15.synced && !m15.syncing);
  assert.deepEqual(ex.calls, [], 'no request at the rollover');
  const s = m15.session;
  assert.equal(s.openTime, next);
  assert.equal(s.open, 100_123, 'the first trade of the candle is its open');
  // the old candle's high / low come from the kept seconds, not from the partial download
  const local = aggregateBars(kept, 15 * M)[0];
  assert.equal(s.context.prevHigh, local.h);
  assert.equal(s.context.prevLow, local.l);
  assert.ok(m15.ctx.local);
  // the E / I structure: the longer list of 15m candles, its running one rebuilt from the kept seconds
  const finished = [...longer.slice(0, -1), local];
  assert.deepEqual(s.context.internal, fractalStructure(finished, { strength: INTERNAL_PIVOT }));
  assert.deepEqual(s.context.external, fractalStructure(finished, { strength: EXTERNAL_PIVOT }));
  assert.ok(s.context.external.high, 'large swings found');
  // the normal volume: the median minute of the last hour (the last minute is rebuilt from the kept seconds)
  assert.equal(s.context.medianMinuteVol, 30);
  // the chart's finished candles: the newest is the old candle, rebuilt from the kept seconds
  assert.deepEqual(m15.ctx.recent.at(-1), { t: open0, o: local.o, h: local.h, l: local.l, c: local.c });
});

test('without kept seconds the rollover asks the exchange as before', async () => {
  const ex = exchange({ klines: () => [] });
  const feed = new MarketDataManager({ timeframes: ['M15'], onChange: () => {}, exchange: ex });
  const e = feed.engines.M15;
  e.pre = { openTime: T, at: T - 30_000, bars: { candles: [], structure: [], minutes: [] } };
  feed.now = () => T + 100;
  e.session = new CandleSession(T - 15 * M, 100_000, ctx, 'M15');
  e.synced = true;
  e.builder.reset(T, 100_000);
  feed.socket.onMessage('aggTrade', { a: 1, p: '100000', q: '0.4', T: T + 50, E: T + 50, m: false, f: 1, l: 1 });
  await waitFor(() => ex.calls.includes('klines'));
  clearTimeout(e.retryTimer);
});

test('the clock is checked again when trades come from the future, at most every 30 s', async () => {
  let shift = 0; // the exchange clock runs `shift` ms ahead of ours
  const ex = exchange({ serverTime: () => Date.now() + shift });
  const feed = new MarketDataManager({ timeframes: ['M15'], onChange: () => {}, exchange: ex });
  feed.engines.M15.ingest = () => {};
  let a = 1;
  const trade = (E) => feed.socket.onMessage('aggTrade', { a: a++, p: '100000', q: '1', T: E, E, m: false, f: 1, l: 1 });
  trade(Date.now() - 100); // a normal delay
  assert.equal(ex.calls.filter((c) => c === 'serverTime').length, 0);
  shift = 3000;
  trade(Date.now() + 3000); // 3 s ahead of our clock
  await waitFor(() => Math.abs(feed.offset - 3000) < 200);
  trade(Date.now() + 3000);
  assert.equal(ex.calls.filter((c) => c === 'serverTime').length, 1, 'not again within 30 s');
  assert.equal(feed.status.latency, 0, 'latency is never shown negative');
});

test('the same book (same lastUpdateId) is used once', () => {
  const feed = new MarketDataManager({ timeframes: ['M15'], onChange: () => {}, exchange: exchange() });
  const level = (p) => [String(p), '1'];
  const book = (id) => ({ lastUpdateId: id, bids: Array.from({ length: 20 }, (_, i) => level(99_999 - i)), asks: Array.from({ length: 20 }, (_, i) => level(100_001 + i)) });
  feed.now = () => T + 1000;
  feed.socket.onMessage('depth20', book(7));
  feed.now = () => T + 2000;
  feed.socket.onMessage('depth20', book(7));
  assert.equal(feed.books.recent.length, 1);
  feed.socket.onMessage('depth20', book(8));
  assert.equal(feed.books.recent.length, 2);
});

test('drawing follows live messages even when no timer runs (a throttled phone)', () => {
  let t = 0, drawn = 0;
  const loop = new RenderLoop(() => drawn++, { now: () => t, setTimer: () => {} }); // timers never fire
  for (t = 0; t <= 5000; t += 100) loop.data(); // a trade every 100 ms
  assert.equal(drawn, 11, 'every 500 ms');
  loop.change();
  loop.change();
  assert.equal(drawn, 11, 'the timer path waits for its timer');
});
