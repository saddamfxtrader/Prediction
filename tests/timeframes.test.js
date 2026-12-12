import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMEFRAMES, TIMEFRAME_ORDER, timeframe } from '../src/config.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { buildContext, tolerances } from '../src/session/context.js';
import { streamPath } from '../src/data/socket.js';
import { votesOf } from '../src/session/section.js';
import { secondsToClose } from '../src/core/utils.js';

const T = Date.UTC(2026, 0, 5, 8); // 08:00 UTC: an open time of both timeframes
const ctx = { atr: 400, sigma1s: 0.00006, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };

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

test('config: two timeframes, M15 (the section) and M5 (the floating window), with consistent settings', () => {
  assert.deepEqual(TIMEFRAME_ORDER, ['M15', 'M5']);
  assert.deepEqual(Object.keys(TIMEFRAMES), ['M15', 'M5']);
  assert.deepEqual(TIMEFRAME_ORDER.map((id) => TIMEFRAMES[id].interval), ['15m', '5m']);
  for (const id of TIMEFRAME_ORDER) {
    const tf = TIMEFRAMES[id];
    assert.equal(tf.id, id);
    assert.equal(tf.sec * 1000, tf.ms);
    // windows grow and fit inside the candle
    const { short, mid, long } = tf.windows;
    assert.ok(short < mid && mid < long && long <= tf.sec / 4, id);
    // nothing of the removed features is left in the settings
    for (const gone of ['meter', 'calibration', 'checkpoints', 'rangeInterval', 'levelsOnly']) assert.equal(tf[gone], undefined, `${id} ${gone}`);
  }
  assert.deepEqual({ ...TIMEFRAMES.M15.windows }, { short: 15, mid: 30, long: 180 });
  // an unknown or removed timeframe is M15
  for (const x of [null, undefined, 'nope', 'M1', 'H1']) assert.equal(timeframe(x), TIMEFRAMES.M15, String(x));
});

test('one WebSocket carries both timeframes: one trade stream and one book', () => {
  const path = streamPath('BTCUSDT');
  assert.equal(path, 'btcusdt@aggTrade/btcusdt@depth20@1000ms');
});

test('the shared feed routes trades and books to both timeframes', async () => {
  const { MarketDataManager } = await import('../src/data/marketData.js');
  const feed = new MarketDataManager({ onChange: () => {} });
  assert.deepEqual(Object.keys(feed.engines), ['M15', 'M5']);
  assert.doesNotMatch(feed.socket.path, /kline/);
  assert.deepEqual(Object.keys(new MarketDataManager({ timeframes: ['M5'], onChange: () => {} }).engines), ['M5']);

  // not synced yet: every engine buffers the same trade once
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 });
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 }); // duplicate
  for (const e of feed.list()) assert.equal(e.buffer.length, 1);

  for (const e of feed.list()) e.session = new CandleSession(e.start(T), 100_000, ctx, e.tf);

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
  test(`${id}: a full candle replays, with the windows of its timeframe`, () => {
    const tf = TIMEFRAMES[id];
    const s = new CandleSession(T, 100_000, ctx, tf);
    assert.equal(s.closeTime, T + tf.ms - 1);
    const all = bars(tf);
    replay(s, all);
    // a bar of the next candle is refused
    assert.equal(s.addBar({ ...all[0], t: T + tf.ms }), false);
    const snap = s.snapshot();
    assert.equal(s.bars, tf.sec);
    assert.ok(Number.isFinite(snap.momentum.m30) && Number.isFinite(snap.momentum.m300));
    assert.ok(votesOf(snap).some((v) => v === 1 || v === -1), id);
  });
}

test('context and tolerances are measured on the timeframe\'s own candles', () => {
  const tf = TIMEFRAMES.M5;
  const candles = Array.from({ length: 20 }, (_, i) => ({ t: T - (19 - i) * tf.ms, o: 100, h: 140, l: 60, c: 100, v: 10, bv: 6 }));
  const c = buildContext({ openTime: T, candles, minutes: [] }, tf);
  assert.equal(c.atr, 80);
  assert.equal(c.prevHigh, 140);
  assert.equal(c.priorDayDelta, null, 'only 20 of the day\'s 96 five-minute candles: unknown, not guessed');
  assert.deepEqual(Object.keys(c).sort(), ['atr', 'external', 'internal', 'levels', 'medianMinuteVol', 'prevHigh', 'prevLow', 'priorDayDelta', 'sigma1s']);
  assert.ok(tolerances(100_000, null, 'M15').touchTol > tolerances(100_000, null, 'M5').touchTol);
  assert.deepEqual(tolerances(100_000, 400, 'M5'), tolerances(100_000, 400));
});

test('time to the M15 close: whole seconds to the next quarter hour (UTC), on the given clock', () => {
  const M15 = TIMEFRAMES.M15.ms, open = Date.UTC(2026, 0, 5, 10, 15);
  assert.equal(secondsToClose(open, M15), 900);                  // the candle has just opened
  assert.equal(secondsToClose(open + 137_500, M15), 763);        // 12:42.5 left: shown as 12:43
  assert.equal(secondsToClose(open + M15 - 1, M15), 1);          // its last millisecond
  assert.equal(secondsToClose(open + M15, M15), 900);            // the next candle
});
