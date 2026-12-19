import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMEFRAMES, TIMEFRAME_ORDER, timeframe, CHART_CANDLES } from '../src/config.js';
import { CandleSession, replay } from '../src/session/candleSession.js';
import { buildContext } from '../src/session/context.js';
import { streamPath } from '../src/data/socket.js';

const T = Date.UTC(2026, 0, 5, 8); // 08:00 UTC: an M5 open time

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

test('config: one timeframe, M5 (the floating window); nothing of M15 is left', () => {
  assert.deepEqual(TIMEFRAME_ORDER, ['M5']);
  assert.deepEqual(Object.keys(TIMEFRAMES), ['M5']);
  const tf = TIMEFRAMES.M5;
  assert.deepEqual({ ...tf }, { id: 'M5', label: 'M5', interval: '5m', ms: 300_000, structureCandles: 1000, sec: 300 });
  assert.ok(tf.structureCandles <= 1000, 'one request: Binance gives at most 1000 candles');
  assert.equal(TIMEFRAMES.M15, undefined);
  assert.ok(CHART_CANDLES <= tf.structureCandles, 'the chart is drawn from the same download');
  // an unknown or removed timeframe is M5
  for (const x of [null, undefined, 'nope', 'M1', 'M15', 'H1']) assert.equal(timeframe(x), tf, String(x));
});

test('one WebSocket: only the trade stream (no order book)', () => {
  assert.equal(streamPath('BTCUSDT'), 'btcusdt@aggTrade');
});

test('the feed routes each trade once to the M5 timeframe', async () => {
  const { MarketDataManager } = await import('../src/data/marketData.js');
  const feed = new MarketDataManager({ onChange: () => {} });
  assert.deepEqual(Object.keys(feed.engines), ['M5']);
  assert.doesNotMatch(feed.socket.path, /kline|depth/);
  assert.deepEqual(Object.keys(new MarketDataManager({ timeframes: ['M15', 'M5'], onChange: () => {} }).engines), ['M5']);
  // not synced yet: the engine buffers the trade once
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 });
  feed.socket.onMessage('aggTrade', { a: 10, p: '100000', q: '0.5', T, E: T, m: false, f: 1, l: 2 }); // duplicate
  for (const e of feed.list()) assert.equal(e.buffer.length, 1);
});

test('M5: a full candle replays; a bar of the next candle is refused', () => {
  const tf = TIMEFRAMES.M5;
  const s = new CandleSession(T, 100_000, null, tf);
  assert.equal(s.closeTime, T + tf.ms - 1);
  const all = bars(tf);
  replay(s, all);
  assert.equal(s.addBar({ ...all[0], t: T + tf.ms }), false);
  assert.equal(s.bars, tf.sec);
  assert.equal(s.current, all.at(-1).c);
  assert.equal(s.high, Math.max(100_000, ...all.map((b) => b.h)));
  assert.equal(s.low, Math.min(100_000, ...all.map((b) => b.l)));
});

test('context: only the E / I structure and the range of the timeframe\'s own finished candles', () => {
  const tf = TIMEFRAMES.M5;
  const candles = Array.from({ length: 20 }, (_, i) => ({ t: T - (19 - i) * tf.ms, o: 100, h: 140, l: 60, c: 100, v: 10, bv: 6 }));
  const c = buildContext({ openTime: T, candles });
  assert.deepEqual(Object.keys(c).sort(), ['external', 'internal', 'last', 'range']);
  assert.ok(c.internal && c.external && c.range);
});
