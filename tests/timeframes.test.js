import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, TIMEFRAMES, TIMEFRAME_ORDER, ALL_TIMEFRAMES, timeframe } from '../src/config.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { buildContext, tolerances } from '../src/session/context.js';
import { buildSamples, backtest, estimate, liveZ } from '../src/engine/probability.js';
import { consensus } from '../src/engine/consensus.js';
import { masterBias } from '../src/engine/masterBias.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import { HistoryStore } from '../src/store/history.js';
import { MemoryBackend } from '../src/store/db.js';
import { plan, readCache, writeCache, CALIBRATION_KEY } from '../src/store/calibrationCache.js';
import { backfillHours, missingCandles, missingHours } from '../src/data/backfill.js';
import { streamPath, KLINE_INTERVALS } from '../src/data/socket.js';
import { sectionsFor, SECTIONS, windowText } from '../src/ui/cards.js';
import { BRIEF_IDS, sectionBrief } from '../src/ui/briefs.js';
import { candleStart } from '../src/core/utils.js';
import { measure, spans } from '../tools/measure-sections.mjs';

const H = 3_600_000;
const T = Date.UTC(2026, 0, 5, 8); // 08:00 UTC: an open time of every timeframe
const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const BAD = /undefined|NaN|null|Infinity|N\/A\S|(^|[^\d.])-0(\.0+)?(?![\d.])/;

/** A deterministic rising, wavy candle of tf: one 1s bar per second. */
function bars(tf, open = 100_000, drift = 0.05) {
  let x = 5, p = open, o = open;
  const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: tf.sec }, (_, i) => {
    p += drift + 4 * Math.sin(i / 37) * 0.05 + (r() - 0.5) * 2;
    const b = { t: T + i * 1000, o, h: Math.max(o, p) + 0.5, l: Math.min(o, p) - 0.5, c: p, v: 0.2, bv: 0.12, n: 2 };
    o = p;
    return b;
  });
}
const memStorage = () => {
  const mem = new Map();
  return { mem, getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
};

test('config: M5 traded, M15 + H1 context run; every known timeframe has consistent settings', () => {
  assert.deepEqual(TIMEFRAME_ORDER, ['M5', 'M15', 'H1']);
  assert.deepEqual(KLINE_INTERVALS, ['5m', '15m', '1h']);
  assert.deepEqual(ALL_TIMEFRAMES, ['M5', 'M15', 'H1', 'H4', 'H8']);
  const keys = new Set(), caches = new Map();
  for (const id of ALL_TIMEFRAMES) {
    const tf = TIMEFRAMES[id];
    assert.equal(tf.id, id);
    assert.equal(tf.sec * 1000, tf.ms);
    // the meter: same sections as the dashboard, whole weights adding to 100
    assert.deepEqual(Object.keys(tf.meter.weights).sort(), [...SECTION_ORDER].sort(), id);
    assert.equal(Object.values(tf.meter.weights).reduce((a, b) => a + b, 0), 100, id);
    assert.ok(tf.meter.sideExit < tf.meter.sideEnter, id);
    assert.ok(tf.meter.minElapsedSec < tf.meter.earlySec && tf.meter.earlySec < tf.sec, id);
    // windows grow and fit inside the candle; checkpoints are inside the candle
    const { short, mid, long } = tf.windows;
    assert.ok(short < mid && mid < long && long < tf.sec / 4, id);
    assert.ok(tf.checkpoints.every((m, i, a) => m * 60 < tf.sec && (i === 0 || m > a[i - 1])), id);
    // calibration blocks tile the candle exactly
    assert.equal(tf.calibration.blocks * tf.calibration.blockMs, tf.ms, id);
    assert.ok(tf.calibration.lookback + 1 <= 1000, id); // one REST request at sync
    keys.add(tf.historyKey);
    // a calibration cache may be shared only by timeframes that ask for exactly the same bars
    const spec = (c) => `${c.interval}/${c.blockMs}/${c.days}/${c.lookback}`;
    const seen = caches.get(tf.calibration.cacheKey);
    if (seen) assert.equal(spec(tf.calibration), seen, id);
    caches.set(tf.calibration.cacheKey, spec(tf.calibration));
  }
  assert.equal(keys.size, 5, 'every timeframe has its own history key');
  assert.equal(caches.size, 4, 'M5 shares the identical M15 1m cache; the rest are separate');
  assert.equal(TIMEFRAMES.M5.calibration.cacheKey, TIMEFRAMES.M15.calibration.cacheKey);
  // H1 kept every old value and key
  const h1 = TIMEFRAMES.H1;
  assert.equal(h1.historyKey, 'btc-h1-history-v1');
  assert.equal(h1.calibration.cacheKey, CALIBRATION_KEY);
  assert.equal(h1.historyLimit, 168);
  assert.deepEqual(h1.checkpoints, [15, 30, 45]);
  assert.deepEqual({ ...h1.windows }, { short: 30, mid: 60, long: 300 });
  assert.deepEqual({ ...h1.meter.weights }, { vwap: 16, flow: 15, structure: 14, volume: 12, price: 12, levels: 8, wick: 7, pressure: 7, momentum: 5, liquidity: 4 });
  assert.equal(CONFIG.meter, h1.meter);
  assert.equal(timeframe(null), h1);
  assert.equal(timeframe('nope'), h1);
  // slow sections weigh more on long candles, fast ones more on short candles
  const w = (id, k) => TIMEFRAMES[id].meter.weights[k];
  const fast = (id) => w(id, 'pressure') + w(id, 'momentum') + w(id, 'liquidity');
  assert.ok(fast('H8') < fast('H4') && fast('H4') < fast('H1') && fast('H1') < fast('M15') && fast('M15') < fast('M5'));
});

test('one WebSocket carries every running timeframe: one trade stream, one book, three klines', () => {
  const path = streamPath('BTCUSDT');
  assert.equal(path, 'btcusdt@aggTrade/btcusdt@kline_5m/btcusdt@kline_15m/btcusdt@kline_1h/btcusdt@depth20@1000ms');
  assert.equal(path.match(/aggTrade/g).length, 1);
  assert.equal(path.match(/depth20/g).length, 1);
});

test('the shared feed routes trades and books to all timeframes, klines to their own', async () => {
  const { MarketDataManager } = await import('../src/data/marketData.js');
  const histories = Object.fromEntries(TIMEFRAME_ORDER.map((id) => [id, new HistoryStore(memStorage(), id)]));
  const feed = new MarketDataManager({ histories, onChange: () => {} });
  assert.deepEqual(Object.keys(feed.engines), TIMEFRAME_ORDER);
  assert.match(feed.socket.path, /kline_5m\/.*kline_15m\/.*kline_1h/);
  assert.ok(feed.predictor, 'the M5 engine carries the 5-minute predictor');
  assert.equal(feed.engines.M5.observer, feed.predictor);
  for (const id of TIMEFRAME_ORDER) assert.equal(feed.engines[id].history, histories[id]);

  // not synced yet: every engine buffers the same trade once
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 });
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 }); // duplicate
  for (const e of feed.list()) assert.equal(e.buffer.length, 1);

  // a kline only reaches the timeframe of its interval
  for (const e of feed.list()) e.session = new CandleSession(e.start(T), 100_000, ctx, () => null, e.tf);
  feed.socket.onMessage('kline_15m', { k: { t: T, x: true, o: '1', h: '2', l: '0.5', c: '1.5' } });
  assert.deepEqual(feed.engines.M15.officialClose, { t: T, o: 1, h: 2, l: 0.5, c: 1.5 });
  for (const id of ['M5', 'H1']) assert.equal(feed.engines[id].officialClose, null, id);

  // the book is stored once, and every running candle gets it
  const level = (p, q) => [String(p), String(q)];
  feed.now = () => T + 5000;
  feed.socket.onMessage('depth20', {
    lastUpdateId: 1,
    bids: Array.from({ length: 20 }, (_, i) => level(99_999 - i, 1)),
    asks: Array.from({ length: 20 }, (_, i) => level(100_001 + i, 1)),
  });
  assert.equal(feed.books.recent.length, 1);
  for (const e of feed.list()) assert.equal(e.session.bookT, T + 5000, e.tf.id);
});

for (const id of TIMEFRAME_ORDER) {
  test(`${id}: a full candle replays, saves its own checkpoints and texts are clean`, () => {
    const tf = TIMEFRAMES[id];
    const s = new CandleSession(T, 100_000, ctx, () => null, tf);
    assert.equal(s.closeTime, T + tf.ms - 1);
    const all = bars(tf);
    replay(s, all);
    // a bar of the next candle is refused
    assert.equal(s.addBar({ ...all[0], t: T + tf.ms }), false);
    const snap = s.snapshot();
    assert.equal(snap.timeframe, id);
    assert.equal(snap.candleSec, tf.sec);
    assert.equal(snap.elapsedSec, tf.sec);
    assert.equal(snap.volume.segments.length, { M15: 15, M5: 5 }[id] ?? 12);
    // momentum windows follow the timeframe
    assert.ok(Number.isFinite(snap.momentum.m30) && Number.isFinite(snap.momentum.m300));
    // the meter uses this timeframe's weights
    const c = consensus(snap);
    for (const r of c.rows) assert.equal(r.weight, tf.meter.weights[r.id]);
    assert.ok(c.ready);
    assert.equal(masterBias(snap).verdict.lead.startsWith(tf.label), true);
    // texts: every card and brief, with this timeframe's labels
    for (const sec of sectionsFor(tf)) for (const row of sec.rows) for (const d of row) {
      const [v, , sub] = d.get(snap);
      assert.doesNotMatch(`${d.label} | ${v} | ${sub}`, BAD, `${id} ${d.label}`);
    }
    for (const b of BRIEF_IDS) for (const [l, v] of sectionBrief(b, snap).flat()) assert.doesNotMatch(`${l} ${v}`, BAD, `${id} ${b}`);

    const rec = s.finalize({ o: 100_000, h: snap.high, l: snap.low, c: snap.current });
    assert.equal(rec.timeframe, id);
    assert.equal(rec.coverage, 100);
    assert.deepEqual(Object.keys(rec.checkpoints).map(Number), [...tf.checkpoints]);
    for (const m of tf.checkpoints) {
      const cp = rec.checkpoints[m];
      assert.ok(Math.abs(cp.elapsedSec - m * 60) <= 1, `${id} ${m}`);
      assert.ok(Number.isFinite(cp.consensus.net), `${id} ${m}`);
    }
    assert.equal(rec.result, 'Green');
    assert.ok(rec.events.length <= tf.savedEvents);
  });
}

test('card and brief texts name each timeframe\'s windows; H1 texts are unchanged', () => {
  assert.equal(sectionsFor('H1'), SECTIONS);
  const labels = (id) => sectionsFor(id).flatMap((s) => s.rows.flat().map((c) => c.label));
  assert.ok(labels('H1').includes('30s Momentum') && labels('H1').includes('Buying 5m'));
  assert.ok(labels('M15').includes('15s Momentum') && labels('M15').includes('30s Momentum') && labels('M15').includes('3m Momentum'));
  assert.ok(labels('H4').includes('Buying 3m') && labels('H4').includes('15m Range'));
  assert.ok(labels('H8').includes('30m Volatility') && labels('H8').includes('Selling 5m'));
  assert.deepEqual(windowText('H1'), {
    short: '30s', mid: '1m', long: '5m', midS: '60s',
    shortWords: '30 seconds', midWords: '1 minute', longWords: '5 minutes', base: '60m',
  });
  // the order-book cards keep their fixed 60-second window
  const liq = (id) => sectionsFor(id).find((s) => s.id === 'liquidity').rows.flat();
  const snap = new CandleSession(T, 100_000, ctx, () => null, 'H8').snapshot();
  assert.equal(liq('H8').find((c) => c.label === 'Bid Depth Change').get(snap)[2], 'top 20 vs 60s ago');
  const brief = (id) => sectionBrief('pressure', new CandleSession(T, 100_000, ctx, () => null, id).snapshot()).flat().map((x) => x[0]);
  assert.deepEqual([brief('H1')[0], brief('M15')[0], brief('H8')[0]], ['Buy1m', 'Buy30s', 'Buy5m']);
});

test('context and tolerances are measured on the timeframe\'s own candles', () => {
  const tf = TIMEFRAMES.H4;
  const candles = Array.from({ length: 20 }, (_, i) => ({ t: T - (19 - i) * tf.ms, o: 100, h: 140, l: 60, c: 100, v: 10, bv: 6 }));
  const c = buildContext({ openTime: T, candles, minutes: [], blocks: [] }, tf);
  assert.equal(c.atr, 80);
  assert.equal(c.prevHigh, 140);
  assert.equal(c.atr1h, undefined); // H1-only alias
  assert.equal(c.priorDayDelta, 4); // two 4h candles before 08:00 UTC × (2×6−10)
  assert.ok(tolerances(100_000, null, 'H8').touchTol > tolerances(100_000, null, 'M15').touchTol);
  assert.deepEqual(tolerances(100_000, 400, 'H4'), tolerances(100_000, 400));
});

test('Close Estimate calibrates on each timeframe\'s own blocks and beats no-skill', () => {
  for (const id of ['H4', 'M15']) {
    const tf = TIMEFRAMES[id];
    const { blockMs, blocks } = tf.calibration;
    let x = 7, price = 100_000;
    const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
    const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
    const start = candleStart(T - 400 * tf.ms, tf.ms);
    const series = Array.from({ length: 2400 * blocks }, (_, i) => {
      const o = price;
      price = o * Math.exp(0.001 * normal());
      return { t: start + i * blockMs, o, c: price };
    });
    const samples = buildSamples(series, undefined, tf);
    assert.ok(samples.length > 2000, id);
    assert.ok(samples.every((s) => s.t % tf.ms === 0 && s.z.length === blocks - 1), id);
    const lo = estimate(samples, tf.sec / 2, -1, 0.25, tf), hi = estimate(samples, tf.sec / 2, 1, 0.25, tf);
    assert.ok(lo.bull < hi.bull, id);
    const bt = backtest(samples, tf);
    assert.deepEqual(bt.map((r) => r.minute), [...tf.checkpoints]);
    for (const r of bt) assert.ok(r.brier < r.baseline, `${id} ${r.minute}m`);
    assert.equal(liveZ(100, 100, 0.001, 10, tf), 0);
  }
});

test('the four histories never mix: own keys, own limits, clear one keeps the others', () => {
  const storage = memStorage();
  const stores = Object.fromEntries(TIMEFRAME_ORDER.map((id) => [id, new HistoryStore(storage, id)]));
  const record = (id, openTime) => ({
    timeframe: id, openTime, result: 'Green', ohlc: { o: 1, h: 2, l: 0, c: 2 }, strength: {}, wick: {}, volume: {}, behavior: {}, events: [], checkpoints: {},
  });
  for (const id of TIMEFRAME_ORDER) {
    const tf = TIMEFRAMES[id];
    for (let i = 0; i < tf.historyLimit + 5; i++) stores[id].save(record(id, T - i * tf.ms));
  }
  assert.deepEqual([...storage.mem.keys()].sort(), TIMEFRAME_ORDER.map((id) => TIMEFRAMES[id].historyKey).sort());
  for (const id of TIMEFRAME_ORDER) {
    const again = new HistoryStore(storage, id);
    assert.equal(again.records.length, TIMEFRAMES[id].historyLimit, id);
    assert.ok(again.records.every((r) => r.timeframe === id), id);
    assert.equal(again.stats().length, TIMEFRAMES[id].checkpoints.length);
    assert.deepEqual(again.stats().map((x) => x.minute), [...TIMEFRAMES[id].checkpoints]);
  }
  // the same open time (08:00) exists in all four without overwriting another
  for (const id of TIMEFRAME_ORDER) assert.ok(new HistoryStore(storage, id).has(T), id);
  stores.M15.clear();
  assert.equal(new HistoryStore(storage, 'M15').records.length, 0);
  for (const id of ['M5', 'H1']) assert.equal(new HistoryStore(storage, id).records.length, TIMEFRAMES[id].historyLimit, id);
  // a record of another timeframe in a key is ignored (old H1 records have no timeframe field)
  storage.setItem(TIMEFRAMES.M15.historyKey, JSON.stringify([record('H8', T), record('M15', T + 1)]));
  assert.deepEqual(new HistoryStore(storage, 'M15').records.map((r) => r.timeframe), ['M15']);
  storage.setItem(TIMEFRAMES.H1.historyKey, JSON.stringify([{ ...record('H1', T), timeframe: undefined }]));
  assert.equal(new HistoryStore(storage, 'H1').records.length, 1);
});

test('calibration caches are separate per timeframe (M5 reads the identical M15 one)', async () => {
  const db = new MemoryBackend();
  const own = ALL_TIMEFRAMES.filter((id) => id !== 'M5');
  for (const id of own) {
    const { cacheKey, blockMs } = TIMEFRAMES[id].calibration;
    await writeCache(db, { fullAt: T, bars: [[T, 1, own.indexOf(id)]] }, cacheKey);
    assert.equal(blockMs > 0, true);
  }
  for (const id of own) {
    const c = await readCache(db, TIMEFRAMES[id].calibration.cacheKey);
    assert.equal(c.bars[0][2], own.indexOf(id), id);
  }
  assert.equal((await readCache(db, TIMEFRAMES.M5.calibration.cacheKey)).bars[0][2], own.indexOf('M15'));
  assert.equal((await readCache(db)).bars[0][2], own.indexOf('H1')); // default key = H1
  // incremental plan uses the timeframe's bar length
  const { blockMs, lookback } = TIMEFRAMES.H4.calibration;
  const cached = { fullAt: T, bars: [[T - 10 * blockMs, 1, 1], [T - blockMs, 1, 1]] };
  assert.deepEqual(plan(cached, T + 1000, T - 10 * blockMs, T + blockMs, { step: blockMs, lookback }), { full: false, start: T, end: T + blockMs });
});

test('M15 backfill rebuilds its own candles into its own history only', async () => {
  const tf = TIMEFRAMES.M15;
  const storage = memStorage();
  const history = new HistoryStore(storage, 'M15');
  const h1 = new HistoryStore(storage, 'H1');
  const now = T + 4 * tf.ms;
  assert.deepEqual(missingCandles(history, now, 3), [T + tf.ms, T + 2 * tf.ms, T + 3 * tf.ms]);
  assert.equal(missingCandles(history, now).length, tf.backfill);
  assert.deepEqual(missingHours(h1, T + 2 * H, 2), [T, T + H]);
  const k = (t, o, c) => ({ t, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c, v: 10, bv: 6, n: 100 });
  const calls = [];
  const api = {
    klines: async (interval) => {
      calls.push(['klines', interval]);
      if (interval === '15m') return Array.from({ length: 120 }, (_, i) => k(T - 100 * tf.ms + i * tf.ms, 100_000, 100_010));
      return Array.from({ length: 1000 }, (_, i) => k(now - (1000 - i) * 180_000, 100_000, 100_001));
    },
    klineRange: async (interval, step, from, to) => {
      calls.push(['range', interval]);
      const out = [];
      for (let t = from; t < to && out.length < 4000; t += step) out.push(k(t, 100_000, 100_000 + ((t / step) % 3)));
      return out;
    },
  };
  const saved = await backfillHours([T + tf.ms, T + 3 * tf.ms], { api, history, books: null, getSamples: () => null });
  assert.equal(saved, 2);
  assert.deepEqual(history.records.map((r) => [r.timeframe, r.openTime, r.backfilled]), [['M15', T + 3 * tf.ms, true], ['M15', T + tf.ms, true]]);
  assert.equal(h1.records.length, 0);
  assert.equal(new HistoryStore(storage, 'H1').records.length, 0);
  // M15 asked for 15m candles, 1m and 3m context bars, and 1s seconds of 15 minutes
  assert.ok(calls.some(([, i]) => i === '15m') && calls.some(([, i]) => i === '1m') && calls.some(([, i]) => i === '3m'));
  assert.ok(!calls.some(([, i]) => i === '1h' || i === '5m'));
});

test('measure-sections runs per timeframe with spans scaled to the candle', { timeout: 120_000 }, async () => {
  const h1 = spans('H1');
  assert.deepEqual(h1.buckets, [[60, 600], [600, 1200], [1200, 2400], [2400, 3600]]);
  assert.deepEqual(h1.checkpoints, [900, 1800, 2700]);
  assert.equal(h1.persistLag, 600);
  assert.equal(h1.noiseLag, 60);
  assert.deepEqual(spans('H8').checkpoints, [7200, 14_400, 21_600]);

  const S = 1000;
  const now = Date.UTC(2026, 0, 10, 0, 7);
  const p = (sec) => 100_000 + 300 * Math.sin(sec / 700) + 120 * Math.sin(sec / 130) + 20 * Math.sin(sec * 1.7);
  const source = {
    serverTime: async () => now,
    klineRange: async (interval, step, from, to) => {
      const out = [];
      for (let t = from; t < to; t += step) {
        const a = t / S, b = (t + step) / S - 1;
        const o = p(a), c = p(b);
        const v = 0.1 * (step / S);
        out.push({ t, o, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, c, v, bv: v * (0.5 + 0.15 * Math.sign(p(b) - p(b - 1))), n: 3 });
      }
      return out;
    },
  };
  const r = await measure({ source, days: 1, step: 30, tf: 'M15' });
  assert.equal(r.timeframe, 'M15');
  assert.equal(r.candles, 96);
  assert.deepEqual(Object.keys(r.sections.vwap.buckets), ['0.5-2.5m', '2.5-5m', '5-10m', '10-15m']);
  assert.deepEqual(Object.keys(r.sections.vwap.skill), ['4m', '8m', '11m']);
  assert.deepEqual(r.currentWeights, TIMEFRAMES.M15.meter.weights);
  assert.equal(r.suggestedWeights.liquidity, TIMEFRAMES.M15.meter.weights.liquidity);
  assert.equal(Object.values(r.suggestedWeights).reduce((a, b) => a + b, 0), 100);
});

test('durations: mm:ss up to one hour (H1 unchanged), h:mm:ss for H4/H8 candles', async () => {
  const { duration } = await import('../src/ui/format.js');
  assert.equal(duration(3600), '60:00');
  assert.equal(duration(65), '01:05');
  assert.equal(duration(3601), '1:00:01');
  assert.equal(duration(TIMEFRAMES.H8.sec - 1), '7:59:59');
});
