import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, TIMEFRAMES, TIMEFRAME_ORDER, LEVEL_SOURCES, timeframe } from '../src/config.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { buildContext, levelContext, tolerances } from '../src/session/context.js';
import { buildSamples, backtest, estimate, liveZ } from '../src/engine/probability.js';
import { consensus } from '../src/engine/consensus.js';
import { masterBias } from '../src/engine/masterBias.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import { MemoryBackend } from '../src/store/db.js';
import { plan, readCache, writeCache, removeStale, CALIBRATION_KEY, STALE_KEYS } from '../src/store/calibrationCache.js';
import { streamPath } from '../src/data/socket.js';
import { sectionsFor, SECTIONS, windowText } from '../src/ui/cards.js';
import { candleStart } from '../src/core/utils.js';
import { measure, spans } from '../tools/measure-sections.mjs';
import { savedTab, TAB_KEY } from '../src/core/savedTab.js';
import { segmentMinutes } from '../src/analyzers/volume.js';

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

test('config: three timeframes, M15 → M1, with consistent settings', () => {
  assert.deepEqual(TIMEFRAME_ORDER, ['M15', 'M5', 'M1']);
  assert.deepEqual(TIMEFRAME_ORDER.map((id) => TIMEFRAMES[id].interval), ['15m', '5m', '1m']);
  assert.deepEqual(Object.keys(TIMEFRAMES), ['M15', 'M5', 'M1'], 'no H8 / H4 / H1 meter, tab or cell');
  const caches = new Set();
  for (const id of TIMEFRAME_ORDER) {
    const tf = TIMEFRAMES[id];
    assert.equal(tf.id, id);
    assert.equal(tf.sec * 1000, tf.ms);
    // the meter: same sections as the dashboard, whole weights adding to 100
    assert.deepEqual(Object.keys(tf.meter.weights).sort(), [...SECTION_ORDER].sort(), id);
    assert.equal(Object.values(tf.meter.weights).reduce((a, b) => a + b, 0), 100, id);
    assert.ok(tf.meter.sideExit < tf.meter.sideEnter && tf.meter.sideEnter < tf.meter.rangeEnter, id);
    assert.ok(tf.meter.minElapsedSec <= tf.meter.earlySec && tf.meter.earlySec < tf.sec, id);
    // EARLY = the first sixth of the candle (H8 … M15 already); no score in the first two short windows
    assert.equal(tf.meter.earlySec, tf.sec / 6, id);
    if (id !== 'M15') assert.equal(tf.meter.minElapsedSec, 2 * tf.windows.short, id);
    // windows grow and fit inside the candle; the range bars are as long as the long window
    const { short, mid, long } = tf.windows;
    assert.ok(short < mid && mid < long && long <= tf.sec / 4, id);
    assert.ok(tf.checkpoints.every((m, i, a) => m * 60 < tf.sec && (i === 0 || m > a[i - 1])), id);
    // checkpoints sit on whole calibration blocks
    for (const m of tf.checkpoints) assert.equal((m * 60) % tf.calibration.blockSec, 0, `${id} ${m}`);
    // calibration blocks tile the candle exactly, at least two per candle
    assert.equal(tf.calibration.blocks * tf.calibration.blockMs, tf.ms, id);
    assert.ok(tf.calibration.blocks >= 2, id);
    assert.ok(tf.calibration.lookback + 1 <= 1000, id); // one REST request (or the kept seconds) at sync
    caches.add(tf.calibration.cacheKey);
    // finished candles are not kept any more (Candle History was removed)
    for (const gone of ['historyKey', 'historyLimit', 'savedEvents', 'backfill', 'levelsOnly']) assert.equal(tf[gone], undefined, `${id} ${gone}`);
  }
  // M5 reads M15's 1-minute calibration (the same cache, no extra download); M1 its own 5 s blocks
  assert.equal(TIMEFRAMES.M5.calibration.cacheKey, TIMEFRAMES.M15.calibration.cacheKey);
  assert.equal(caches.size, 2);
  assert.equal(TIMEFRAMES.M1.calibration.source, '1s');
  assert.equal(TIMEFRAMES.M1.rangeInterval, '15s');
  assert.equal(CONFIG.historyLimit, undefined);
  assert.equal(CONFIG.meter, undefined, 'no H1 values under old names');
  // M15 kept every old value and key
  const m15 = TIMEFRAMES.M15;
  assert.equal(m15.calibration.cacheKey, CALIBRATION_KEY);
  assert.deepEqual(m15.checkpoints, [4, 8, 11]);
  assert.deepEqual({ ...m15.windows }, { short: 15, mid: 30, long: 180 });
  assert.deepEqual({ ...m15.meter.weights }, { vwap: 14, flow: 15, structure: 10, volume: 15, price: 11, levels: 4, wick: 7, pressure: 7, momentum: 11, liquidity: 6 });
  // an unknown or removed timeframe is M15
  for (const x of [null, undefined, 'nope', 'H1', 'H4', 'H8']) assert.equal(timeframe(x), m15, String(x));
  // H8 / H4 / H1 are level sources only: no meter, windows, calibration
  assert.deepEqual(Object.keys(LEVEL_SOURCES), ['H1', 'H4', 'H8']);
  for (const src of Object.values(LEVEL_SOURCES)) {
    assert.equal(src.levelsOnly, true);
    for (const gone of ['meter', 'windows', 'calibration', 'checkpoints']) assert.equal(src[gone], undefined, `${src.id} ${gone}`);
  }
  // the shorter the candle, the more the fast sections weigh (README: 24 / 29 / 34), the wider
  // the side's hysteresis (enter +2 a step, the same exit) and RANGE asks 4 more than enter
  const fastOf = (id) => TIMEFRAMES[id].meter.fast.reduce((a, k) => a + TIMEFRAMES[id].meter.weights[k], 0);
  assert.deepEqual(TIMEFRAME_ORDER.map(fastOf), [24, 29, 34]);
  assert.deepEqual(TIMEFRAME_ORDER.map((id) => [TIMEFRAMES[id].meter.sideEnter, TIMEFRAMES[id].meter.sideExit, TIMEFRAMES[id].meter.rangeEnter]), [[18, 10, 22], [20, 10, 24], [22, 10, 26]]);
  // the weights themselves change only by hand (tools/apply-weights.mjs); only their shape is
  // fixed: whole numbers, at least 1, adding to 100
  for (const id of TIMEFRAME_ORDER) for (const x of Object.values(TIMEFRAMES[id].meter.weights)) assert.ok(Number.isInteger(x) && x >= 1, id);
});

test('a saved tab of a removed timeframe (H8) opens M15, and old keys are deleted', () => {
  const store = (init) => {
    const m = new Map(Object.entries(init));
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
  };
  for (const old of ['H8', 'H4', 'H1', 'D1', '']) {
    const s = store({ [TAB_KEY]: old, 'btc-h8-history-v1': '[]', 'btc-levels-sort-v1': 'strength' });
    assert.equal(savedTab(s), 'M15', old);
    assert.equal(s.m.get(TAB_KEY), 'M15', 'replaced in storage too');
    assert.equal(s.m.has('btc-h8-history-v1'), false);
    assert.equal(s.m.get('btc-levels-sort-v1'), 'strength', 'other settings are kept');
  }
  for (const id of TIMEFRAME_ORDER) assert.equal(savedTab(store({ [TAB_KEY]: id })), id);
  assert.equal(savedTab(store({})), 'M15');
  assert.equal(savedTab(null), 'M15');
  assert.equal(savedTab({ getItem() { throw new Error('private mode'); }, setItem() { throw new Error('x'); }, removeItem() {} }), 'M15');
});

test('the Close Estimate caches of H8 / H4 / H1 are deleted; M15 / M5 / M1 keep theirs', async () => {
  const db = new MemoryBackend();
  for (const key of [...STALE_KEYS, CALIBRATION_KEY, TIMEFRAMES.M1.calibration.cacheKey]) await db.setKV(key, { fullAt: T, bars: [[T, 1, 1, 1]] });
  await removeStale(db);
  for (const key of STALE_KEYS) assert.equal(await db.getKV(key), null, key);
  assert.ok(await readCache(db, CALIBRATION_KEY));
  assert.ok(await readCache(db, TIMEFRAMES.M1.calibration.cacheKey));
  assert.deepEqual(STALE_KEYS, ['calibration-5m', 'calibration-H4-15m', 'calibration-H8-30m']);
});

test('one WebSocket carries every timeframe: one trade stream and one book', () => {
  const path = streamPath('BTCUSDT');
  // each timeframe builds its own candle from the trades; no kline streams are needed
  assert.equal(path, 'btcusdt@aggTrade/btcusdt@depth20@1000ms');
  assert.equal(path.match(/aggTrade/g).length, 1);
  assert.equal(path.match(/depth20/g).length, 1);
});

test('the shared feed routes trades and books to all timeframes', async () => {
  const { MarketDataManager } = await import('../src/data/marketData.js');
  const feed = new MarketDataManager({ onChange: () => {} });
  // the three shown timeframes, and H8 / H4 / H1 as level sources only (longest first)
  assert.deepEqual(Object.keys(feed.engines), ['H8', 'H4', 'H1', 'M15', 'M5', 'M1']);
  assert.deepEqual(feed.list().filter((e) => !e.tf.levelsOnly).map((e) => e.tf.id), TIMEFRAME_ORDER);
  assert.doesNotMatch(feed.socket.path, /kline/);
  for (const e of feed.list()) assert.equal(e.history, undefined, e.tf.id);
  assert.deepEqual(Object.keys(new MarketDataManager({ timeframes: ['M5'], levelSources: [], onChange: () => {} }).engines), ['M5']);

  // not synced yet: every engine buffers the same trade once
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 });
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 }); // duplicate
  for (const e of feed.list()) assert.equal(e.buffer.length, 1);

  for (const e of feed.list()) e.session = e.tf.levelsOnly ? null : new CandleSession(e.start(T), 100_000, ctx, () => null, e.tf);

  // the book is stored once, and every running candle gets it
  const level = (p, q) => [String(p), String(q)];
  feed.now = () => T + 5000;
  feed.socket.onMessage('depth20', {
    lastUpdateId: 1,
    bids: Array.from({ length: 20 }, (_, i) => level(99_999 - i, 1)),
    asks: Array.from({ length: 20 }, (_, i) => level(100_001 + i, 1)),
  });
  assert.equal(feed.books.recent.length, 1);
  for (const e of feed.list()) if (!e.tf.levelsOnly) assert.equal(e.session.bookT, T + 5000, e.tf.id);
});

for (const id of TIMEFRAME_ORDER) {
  test(`${id}: a full candle replays and texts are clean`, () => {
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
    assert.equal(snap.coverage, 100);
    assert.equal(snap.volume.segments.length, Math.ceil(tf.sec / 60 / segmentMinutes(tf.sec / 60)));
    // momentum windows follow the timeframe
    assert.ok(Number.isFinite(snap.momentum.m30) && Number.isFinite(snap.momentum.m300));
    // the meter uses this timeframe's weights
    const c = consensus(snap);
    for (const r of c.rows) assert.equal(r.weight, tf.meter.weights[r.id]);
    assert.ok(c.ready);
    assert.equal(masterBias(snap).verdict.lead.startsWith(tf.label), true);
    // texts: every card, with this timeframe's labels
    for (const sec of sectionsFor(tf)) for (const row of sec.rows) for (const d of row) {
      const [v, , sub] = d.get(snap);
      assert.doesNotMatch(`${d.label} | ${v} | ${sub}`, BAD, `${id} ${d.label}`);
    }
  });
}

test('card texts name each timeframe\'s windows; M15 texts are unchanged', () => {
  assert.equal(sectionsFor('M15'), SECTIONS);
  assert.equal(sectionsFor('H1'), SECTIONS, 'a removed timeframe reads as M15');
  const labels = (id) => sectionsFor(id).flatMap((s) => s.rows.flat().map((c) => c.label));
  assert.ok(labels('M15').includes('15s Momentum') && labels('M15').includes('30s Momentum') && labels('M15').includes('3m Momentum'));
  assert.ok(labels('M5').includes('10s Momentum') && labels('M5').includes('Buying 20s') && labels('M5').includes('1m Range'));
  assert.ok(labels('M1').includes('5s Momentum') && labels('M1').includes('Selling 15s') && labels('M1').includes('15s Volatility'));
  assert.deepEqual(windowText('M15'), {
    short: '15s', mid: '30s', long: '3m', midS: '30s',
    shortWords: '15 seconds', midWords: '30 seconds', longWords: '3 minutes', base: '60m',
  });
  // the order-book cards keep their fixed 60-second window
  const liq = (id) => sectionsFor(id).find((s) => s.id === 'liquidity').rows.flat();
  const snap = new CandleSession(T, 100_000, ctx, () => null, 'M1').snapshot();
  assert.equal(liq('M1').find((c) => c.label === 'Bid Depth Change').get(snap)[2], 'top 20 vs 60s ago');
});

test('context and tolerances are measured on the timeframe\'s own candles', () => {
  const tf = TIMEFRAMES.M5;
  const candles = Array.from({ length: 20 }, (_, i) => ({ t: T - (19 - i) * tf.ms, o: 100, h: 140, l: 60, c: 100, v: 10, bv: 6 }));
  const c = buildContext({ openTime: T, candles, minutes: [], blocks: [] }, tf);
  assert.equal(c.atr, 80);
  assert.equal(c.prevHigh, 140);
  assert.equal(c.atr1h, undefined); // no H1 alias any more
  assert.equal(c.priorDayDelta, null, 'only 20 of the day\'s 96 five-minute candles: unknown, not guessed');
  assert.ok(tolerances(100_000, null, 'M15').touchTol > tolerances(100_000, null, 'M1').touchTol);
  assert.deepEqual(tolerances(100_000, 400, 'M5'), tolerances(100_000, 400));
  // a level source (H4): the same ATR, previous candle and swings, nothing else
  const h4 = LEVEL_SOURCES.H4;
  const big = Array.from({ length: 48 }, (_, i) => ({ t: T - (47 - i) * h4.ms, o: 100, h: 140 + (i % 7) * 5, l: 60 - (i % 5) * 4, c: 100, v: 10, bv: 6 }));
  const lc = levelContext({ openTime: T, candles: big }, h4);
  const full = buildContext({ openTime: T, candles: big, minutes: [], blocks: [] }, { ...TIMEFRAMES.M15, ...h4, id: 'H4' });
  assert.deepEqual(Object.keys(lc).sort(), ['atr', 'levels', 'prevHigh', 'prevLow']);
  assert.equal(lc.atr, full.atr);
  assert.equal(lc.prevHigh, full.prevHigh);
  assert.deepEqual(lc.levels, full.levels);
  assert.ok(lc.levels.length > 0 && lc.levels.every((l) => l.label.endsWith(' H4')));
});

test('Close Estimate calibrates on each timeframe\'s own blocks and beats no-skill', () => {
  for (const id of ['M15', 'M5', 'M1']) {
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

test('calibration caches: M15 and M5 share one, M1 has its own', async () => {
  const db = new MemoryBackend();
  const keys = [...new Set(TIMEFRAME_ORDER.map((id) => TIMEFRAMES[id].calibration.cacheKey))];
  for (const [i, key] of keys.entries()) await writeCache(db, { fullAt: T, bars: [[T, 1, i, 1]] }, key);
  for (const [i, key] of keys.entries()) assert.equal((await readCache(db, key)).bars[0][2], i, key);
  assert.equal((await readCache(db)).bars[0][2], keys.indexOf(TIMEFRAMES.M15.calibration.cacheKey)); // default key = M15's
  // incremental plan uses the timeframe's bar length
  const { blockMs, lookback } = TIMEFRAMES.M1.calibration;
  const cached = { fullAt: T, bars: [[T - 10 * blockMs, 1, 1, 1], [T - blockMs, 1, 1, 1]] };
  assert.deepEqual(plan(cached, T + 1000, T - 10 * blockMs, T + blockMs, { step: blockMs, lookback }), { full: false, start: T, end: T + blockMs });
});

test('measure-sections runs per timeframe with spans scaled to the candle', { timeout: 120_000 }, async () => {
  const m15 = spans('M15');
  assert.deepEqual(m15.buckets, [[30, 150], [150, 300], [300, 600], [600, 900]]);
  assert.deepEqual(m15.checkpoints, [240, 480, 660]);
  assert.equal(m15.persistLag, 150);
  assert.equal(m15.noiseLag, 15);
  assert.deepEqual(spans('M5').checkpoints, [60, 180, 240]);
  assert.deepEqual(spans('M1').checkpoints, [15, 30, 45]);
  assert.deepEqual(spans('M1').buckets, [[10, 20], [20, 40], [40, 60]], 'no empty bucket');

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

test('durations: mm:ss for every candle', async () => {
  const { duration } = await import('../src/ui/format.js');
  assert.equal(duration(TIMEFRAMES.M15.sec), '15:00');
  assert.equal(duration(65), '01:05');
  assert.equal(duration(TIMEFRAMES.M1.sec - 1), '00:59');
});
