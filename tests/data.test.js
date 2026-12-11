import test from 'node:test';
import assert from 'node:assert/strict';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { LevelSession } from '../src/session/levelSession.js';
import { LEVEL_SOURCES } from '../src/config.js';
import { DayContext } from '../src/data/dayContext.js';
import { FuturesFeed, LIQ_BURST_USD } from '../src/data/futures.js';
import { RenderLoop } from '../src/ui/renderLoop.js';
import { diag } from '../src/core/diag.js';
import { aggregateBars } from '../src/session/levels.js';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';

const H = 3_600_000, M = 60_000, DAY = 86_400_000;
const T = Date.UTC(2026, 0, 5, 8); // 08:00 UTC
const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };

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
  const feed = new MarketDataManager({ timeframes: ['M15'], levelSources: ['H1'], onChange: () => {}, exchange: ex, futures: { prune() {}, checkAlive() {}, wake() {} } });
  const m15 = feed.engines.M15, h1 = feed.engines.H1;
  const open0 = T + 15 * M, next = T + 30 * M;
  // the H1 candle runs (a level source: its open is a level for M15), the M15 candle 08:15 runs
  h1.session = new LevelSession(T, 100_030, { atr: ctx.atr, levels: [] }, LEVEL_SOURCES.H1);
  h1.synced = true;
  h1.builder.reset(next, 100_000);
  m15.session = new CandleSession(open0, 100_000, ctx, () => null, 'M15');
  m15.synced = true;
  m15.builder.reset(next, 100_000);
  // the kept seconds of the whole old candle
  const kept = seconds(open0, next);
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  // the context bars, downloaded at 08:29:30 (their newest bars were still running)
  const at = next - 30_000;
  const old = (step, n, end) => Array.from({ length: n }, (_, i) => ({ t: end - (n - i) * step, o: 100_000, h: 100_050, l: 99_950, c: 100_000, v: 30, bv: 15, n: 9 }));
  // the longer list of 15m candles for the SMC structure (with swings), downloaded with them
  const longer = [...old(15 * M, 299, open0).map((b, i) => ({ ...b, h: b.h + 40 * Math.sin(i / 2), l: b.l + 40 * Math.sin(i / 2), c: b.c + 40 * Math.sin(i / 2) })),
    { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }];
  m15.pre = {
    openTime: next, at,
    bars: {
      candles: [...old(15 * M, 99, open0), { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }],
      structure: longer,
      minutes: [...old(M, 59, next - M), { t: next - M, o: 1, h: 1, l: 1, c: 1, v: 0, bv: 0, n: 0 }],
      blocks: old(M, 960, next - M),
      ranges: old(3 * M, 48, next - 3 * M),
    },
  };
  // same-hour volume: the same 15 minutes on the last days were much busier
  m15.calBars = Array.from({ length: 14 * 1440 }, (_, i) => {
    const t = next - DAY * 14 + i * M;
    const busy = ((t % DAY) - (next % DAY) + DAY) % DAY < 15 * M;
    return { t, o: 1, c: 1, v: busy ? 300 : 30 };
  });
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
  // the SMC structure: the longer list of 15m candles, its running one rebuilt from the kept seconds
  const finished = [...longer.slice(0, -1), local];
  assert.deepEqual(s.context.internal, fractalStructure(finished, { strength: INTERNAL_PIVOT }));
  assert.deepEqual(s.context.external, fractalStructure(finished, { strength: EXTERNAL_PIVOT }));
  assert.ok(s.context.external.high, 'large swings found');
  // volume base: the same hours on the last days (300 / minute) beat the last hour's 30
  assert.equal(s.context.volumeBase.used, 'sameHour');
  assert.equal(s.context.medianMinuteVol, 300);
  assert.equal(s.context.volumeBase.recent, 30);
  // the larger timeframe's open is a level of the smaller candle
  assert.ok(s.levels.some((l) => l.label.includes('H1 Open') && l.price === 100_030));
  assert.ok(diag.entries.some((e) => /M15 synced .*prefetched/.test(e.msg)));
});

test('without kept seconds the rollover asks the exchange as before', async () => {
  const ex = exchange({ klines: () => [] });
  const feed = new MarketDataManager({ timeframes: ['M15'], onChange: () => {}, exchange: ex, futures: { prune() {}, checkAlive() {}, wake() {} } });
  const e = feed.engines.M15;
  e.pre = { openTime: T, at: T - 30_000, bars: { candles: [], minutes: [], blocks: [], ranges: [] } };
  feed.now = () => T + 100;
  e.session = new CandleSession(T - 15 * M, 100_000, ctx, () => null, 'M15');
  e.synced = true;
  e.builder.reset(T, 100_000);
  feed.socket.onMessage('aggTrade', { a: 1, p: '100000', q: '0.4', T: T + 50, E: T + 50, m: false, f: 1, l: 1 });
  await waitFor(() => ex.calls.includes('klines'));
  clearTimeout(e.retryTimer);
});

test('the clock is checked again when trades come from the future, at most every 30 s', async () => {
  let shift = 0; // the exchange clock runs `shift` ms ahead of ours
  const ex = exchange({ serverTime: () => Date.now() + shift });
  const feed = new MarketDataManager({ timeframes: ['M15'], levelSources: [], onChange: () => {}, exchange: ex, futures: { prune() {}, checkAlive() {}, wake() {} } });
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
  const feed = new MarketDataManager({ timeframes: ['M15'], onChange: () => {}, exchange: exchange(), futures: { prune() {}, checkAlive() {}, wake() {} } });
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

test('day context: yesterday, today and sessions; today\'s VWAP runs on between downloads', async () => {
  const day = T - (T % DAY);
  const hours = Array.from({ length: 56 }, (_, i) => {
    const t = day - 2 * DAY + i * H;
    return { t, o: 100_000, h: 100_000 + (i % 24) * 10, l: 99_000 + i, c: 100_000, v: 10, bv: 5 };
  });
  const fives = Array.from({ length: 600 }, (_, i) => {
    const t = T - 600 * 300_000 + i * 300_000;
    return { t, o: 100_000, h: 100_010, l: 99_990, c: 100_000, v: 2, bv: 1 };
  });
  const days = Array.from({ length: 40 }, (_, i) => {
    const o = 90_000 + i * 100;
    return { t: day - (39 - i) * DAY, o, h: o + 500 + (i % 3) * 10, l: o - 500 - (i % 4) * 10, c: o + 100, v: 1000, bv: 500 };
  });
  const ex = exchange({ klines: (iv) => (iv === '1h' ? hours : iv === '1d' ? days : fives) });
  const d = new DayContext(ex);
  await d.refresh(T);
  await d.refresh(T + 1000); // fresh: not again
  assert.equal(ex.calls.length, 3);
  const labels = d.levels(T).map((l) => l.label);
  for (const want of ['Yesterday High', 'Yesterday Low', 'Today High', 'Asia High', 'Yesterday POC']) assert.ok(labels.includes(want), want);
  const before = d.vwap(T);
  assert.ok(Math.abs(before - 100_000) < 1);
  d.trade({ time: T + 1000, price: 101_000, qty: 100 });
  assert.ok(d.vwap(T + 2000) > before + 100, 'live trades move it');
  const ladder = d.dashboardLevels(T + 2000, T);
  assert.ok(ladder.some((l) => l.label === 'Day VWAP' && l.live && l.same === `vwap@${day}`));
  // the day, week and month opens and last week's range (the Levels list only, not the candle's)
  const period = Object.fromEntries(d.periodLevels(T).map((l) => [l.label, l]));
  const week = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
  const lastWeek = days.filter((b) => b.t >= week - 7 * DAY && b.t < week);
  const month = Date.UTC(new Date(day).getUTCFullYear(), new Date(day).getUTCMonth(), 1);
  assert.equal(period['Daily Open'].price, days[39].o);
  assert.equal(period['Weekly Open'].price, days.find((b) => b.t === week).o);
  assert.equal(period['Prev Week High'].price, Math.max(...lastWeek.map((b) => b.h)));
  assert.equal(period['Prev Week Low'].price, Math.min(...lastWeek.map((b) => b.l)));
  assert.equal(period['Monthly Open'].price, days.find((b) => b.t === month).o);
  assert.equal(period['Weekly Open'].same, `open@${week}`);
  assert.ok(!labels.some((l) => /Open|Week/.test(l)), 'not in the candle\'s own levels');
  // the daily bars failing does not lose the day's levels
  const d2 = new DayContext(exchange({ klines: (iv) => { if (iv === '1d') throw new Error('x'); return iv === '1h' ? hours : fives; } }));
  await d2.refresh(T);
  assert.ok(d2.levels(T).length > 0);
  assert.deepEqual(d2.periodLevels(T).map((l) => l.label), ['Daily Open']); // from the hourly bars
});

test('futures feed: perp delta, liquidations and a burst, shown only when switched on', () => {
  class FakeSocket { constructor(o) { this.o = o; this.connects = 0; } connect() { this.connects++; } stop() {} wake() {} checkAlive() {} }
  const f = new FuturesFeed({ Socket: FakeSocket });
  assert.deepEqual(f.window(T, T + M), { on: false });
  f.start();
  f.start();
  assert.equal(f.socket.connects, 1);
  f.message('aggTrade', { T: T + 1000, q: '2', m: false });
  f.message('aggTrade', { T: T + 2000, q: '0.5', m: true });
  f.message('forceOrder', { E: T + 3000, o: { S: 'SELL', q: '20', ap: '100000', z: '20', T: T + 3000 } });
  f.message('forceOrder', { E: T + 4000, o: { S: 'BUY', q: '1', p: '100000', T: T + 4000 } });
  const w = f.window(T, T + M);
  assert.equal(w.delta, 1.5);
  assert.equal(w.buyShare, 80);
  assert.equal(w.liqLong, 2_000_000);
  assert.equal(w.liqShort, 100_000);
  assert.equal(w.burst, 2_100_000 >= LIQ_BURST_USD);
  f.stop();
  assert.deepEqual(f.window(T, T + M), { on: false });
});

test('drawing follows live messages even when no timer runs (a throttled phone)', () => {
  let t = 0, drawn = 0;
  const loop = new RenderLoop(() => drawn++, { now: () => t, setTimer: () => {} }); // timers never fire
  for (t = 0; t <= 5000; t += 100) loop.data(); // a trade every 100 ms
  assert.equal(drawn, 11, 'every 500 ms');
  loop.change();
  loop.change();
  assert.equal(drawn, 11, 'the timer path waits for its timer');
  assert.ok(diag.frames.render.count >= 11);
  assert.equal(diag.frames.render.maxGap, 500);
});

test('diagnostics: a ring buffer with counters, caught errors and a JSON report', () => {
  const n = diag.entries.length;
  diag.caught('test place')(new Error('boom'));
  assert.equal(diag.entries.length, n + 1);
  assert.match(diag.entries.at(-1).msg, /test place: boom/);
  for (let i = 0; i < 400; i++) diag.log('info', `x${i}`);
  assert.equal(diag.entries.length, 300);
  const r = JSON.parse(JSON.stringify(diag.report()));
  assert.ok(r.counts.warn >= 1 && r.entries.length === 300);
});
