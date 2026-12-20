import test from 'node:test';
import assert from 'node:assert/strict';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { RenderLoop } from '../src/ui/renderLoop.js';
import { aggregateBars } from '../src/data/barBuilder.js';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { volatilityHistory } from '../src/analyzers/volatility.js';
import { rsiHistory } from '../src/analyzers/rsi.js';
import { CHART_CANDLES } from '../src/config.js';

const M = 60_000;
const T = Date.UTC(2026, 0, 5, 8); // 08:00 UTC

/** An exchange that counts every request and answers with nothing. */
function exchange(extra = {}) {
  const calls = [];
  const rec = (name) => async (...args) => { calls.push(name); return extra[name]?.(...args) ?? []; };
  return {
    calls,
    klines: rec('klines'), klineRange: rec('klineRange'),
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
  const feed = new MarketDataManager({ onChange: () => {}, exchange: ex });
  const m5 = feed.engines.M5;
  const open0 = T + 5 * M, next = T + 10 * M;
  // the M5 candle 08:05 runs
  m5.session = new CandleSession(open0, 100_000, null, 'M5');
  m5.synced = true;
  m5.builder.reset(next, 100_000);
  // the kept seconds of the whole old candle
  const kept = seconds(open0, next);
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  // the 5m candles (with swings), downloaded at 08:09:30: the newest one was still running
  const at = next - 30_000;
  const candles = [...Array.from({ length: 299 }, (_, i) => {
    const w = 40 * Math.sin(i / 2);
    return { t: open0 - (299 - i) * 5 * M, o: 100_000, h: 100_050 + w, l: 99_950 + w, c: 100_000 + w, v: 30, bv: 15, n: 9 };
  }), { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }];
  m5.pre = { openTime: next, at, bars: { candles } };
  feed.now = () => next + 200;
  feed.socket.onMessage('aggTrade', { a: 1, p: '100123', q: '0.4', T: next + 100, E: next + 100, m: false, f: 1, l: 1 });
  await waitFor(() => m5.synced && !m5.syncing);
  assert.deepEqual(ex.calls, [], 'no request at the rollover');
  const s = m5.session;
  assert.equal(s.openTime, next);
  assert.equal(s.open, 100_123, 'the first trade of the candle is its open');
  assert.ok(m5.ctx.local);
  // the E / I structure: the downloaded candles, the running one rebuilt from the kept seconds
  const local = aggregateBars(kept, 5 * M)[0];
  const finished = [...candles.slice(0, -1), local];
  const { context } = m5.ctx;
  assert.deepEqual(context.internal, fractalStructure(finished, { strength: INTERNAL_PIVOT }));
  assert.deepEqual(context.external, fractalStructure(finished, { strength: EXTERNAL_PIVOT }));
  assert.ok(context.external.high, 'large swings found');
  // shown: the directions of the latest BOS / CHoCH, the times of their candles, the swings they broke, and the
  // measured numbers (the ages, the distance to the next CHoCH swing): none of it is known with no break yet
  const shown = (x) => ({ bos: x.bos, choch: x.choch, bosT: x.bosT, chochT: x.chochT, run: x.run, bosBreak: x.bosBreak, chochBreak: x.chochBreak,
    chochAge: null, bosAge: null, flip: null });
  assert.equal(context.internal.bosT, null);
  assert.deepEqual(s.smc.internal, shown(context.internal));
  assert.deepEqual(s.smc.external, shown(context.external));
  // the chart's finished candles: the newest is the old candle, rebuilt from the kept seconds
  assert.equal(m5.ctx.recent.length, CHART_CANDLES);
  assert.deepEqual(m5.ctx.recent.at(-1), { t: open0, o: local.o, h: local.h, l: local.l, c: local.c });
  // the dashboard's chart: every finished candle downloaded (no request of its own), the newest the same; the
  // floating window's are its last CHART_CANDLES
  assert.deepEqual(m5.ctx.history, finished.map(({ t, o, h, l, c }) => ({ t, o, h, l, c })));
  assert.deepEqual(m5.ctx.recent, m5.ctx.history.slice(-CHART_CANDLES));
  // the market's volatility: from the same finished candles, once per candle, no request of its own
  assert.ok(m5.ctx.vol, 'enough candles for it');
  assert.deepEqual(m5.ctx.vol, volatilityHistory(finished));
  assert.equal(m5.ctx.vol.level >= 0 && m5.ctx.vol.level <= 5, true);
  // the RSI engine's M5 history: the same finished candles, once per candle, no request of its own
  assert.ok(m5.ctx.rsi, 'enough candles for it');
  assert.deepEqual(m5.ctx.rsi, rsiHistory(finished, 5 * M));
  assert.equal(m5.ctx.rsi.t, open0, 'up to the candle that just closed');
});

test('without kept seconds the rollover asks the exchange as before', async () => {
  const ex = exchange({ klines: () => [] });
  const feed = new MarketDataManager({ onChange: () => {}, exchange: ex });
  const e = feed.engines.M5;
  e.pre = { openTime: T, at: T - 30_000, bars: { candles: [] } };
  feed.now = () => T + 100;
  e.session = new CandleSession(T - 5 * M, 100_000, null, 'M5');
  e.synced = true;
  e.builder.reset(T, 100_000);
  feed.socket.onMessage('aggTrade', { a: 1, p: '100000', q: '0.4', T: T + 50, E: T + 50, m: false, f: 1, l: 1 });
  await waitFor(() => ex.calls.includes('klines'));
  clearTimeout(e.retryTimer);
});

test('the clock is checked again when trades come from the future, at most every 30 s', async (t) => {
  // Our clock stands still in this test: with a running one a millisecond could pass between
  // stamping a trade and the feed reading the clock, and the latency would be 1 instead of 0.
  t.mock.method(Date, 'now', () => T);
  let shift = 0; // the exchange clock runs `shift` ms ahead of ours
  const ex = exchange({ serverTime: () => Date.now() + shift });
  const feed = new MarketDataManager({ onChange: () => {}, exchange: ex });
  feed.engines.M5.ingest = () => {};
  let a = 1;
  const trade = (E) => feed.socket.onMessage('aggTrade', { a: a++, p: '100000', q: '1', T: E, E, m: false, f: 1, l: 1 });
  trade(Date.now() - 100); // a normal delay
  assert.equal(ex.calls.filter((c) => c === 'serverTime').length, 0);
  shift = 3000;
  trade(Date.now() + 3000); // 3 s ahead of our clock
  assert.equal(feed.status.latency, 0, 'a trade from the future is not shown as a negative delay');
  for (let i = 0; i < 100 && feed.offset !== 3000; i++) await new Promise((r) => setImmediate(r)); // its answer arrives
  assert.equal(feed.offset, 3000);
  trade(Date.now() + 3000);
  assert.equal(ex.calls.filter((c) => c === 'serverTime').length, 1, 'not again within 30 s');
  assert.equal(feed.status.latency, 0, 'latency is never shown negative');
});

test('only trades are read: an order-book message changes nothing', () => {
  const feed = new MarketDataManager({ onChange: () => {}, exchange: exchange() });
  let traded = 0;
  feed.engines.M5.ingest = () => { traded++; };
  const level = (p) => [String(p), '1'];
  feed.socket.onMessage('depth20', { lastUpdateId: 7, bids: [level(99_999)], asks: [level(100_001)] });
  assert.equal(traded, 0);
  assert.equal(feed.price, null);
  feed.socket.onMessage('aggTrade', { a: 1, p: '100000', q: '1', T: Date.now(), E: Date.now(), m: false, f: 1, l: 1 });
  assert.equal(traded, 1);
  assert.equal(feed.price, 100_000);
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
