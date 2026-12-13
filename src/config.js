/**
 * Settings. Everything that depends on the candle length lives in TIMEFRAMES (one entry per
 * timeframe); the code reads it from there and never hard-codes one timeframe's numbers.
 *
 * One timeframe:
 *  interval          Binance kline interval (REST)
 *  ms / sec          candle length
 *  structureCandles  candles of this timeframe for the E / I structure (CHoCH / BOS,
 *                    src/analyzers/structure.js) and its ranges, one request (Binance gives at
 *                    most 1000); the chart shows the newest of them. 1000 M5 candles (about 3½
 *                    days) hold every trend's start: with 300 the oldest candle leaving the
 *                    window could turn a CHoCH into a BOS, or drop it, with nothing happening
 *
 * M5: the floating window's chart and E / I structure.
 */
const H = 3_600_000;
const tf = (x) => Object.freeze({ ...x, sec: x.ms / 1000 });

export const TIMEFRAMES = Object.freeze({
  M5: tf({ id: 'M5', label: 'M5', interval: '5m', ms: H / 12, structureCandles: 1000 }),
});

export const TIMEFRAME_ORDER = Object.freeze(['M5']);
export const DEFAULT_TIMEFRAME = 'M5';

/** The floating window's chart keeps at most this many finished M5 candles (from the context download). */
export const CHART_CANDLES = 60;

/** A timeframe by id (or the object itself); unknown or missing = M5. */
export const timeframe = (x) => (x && typeof x === 'object' ? x : TIMEFRAMES[x] ?? TIMEFRAMES[DEFAULT_TIMEFRAME]);

export const CONFIG = Object.freeze({
  symbol: 'BTCUSDT',
  // Market-data-only hosts (no API key). Fallbacks are tried in order.
  restHosts: ['https://data-api.binance.vision', 'https://api.binance.com'],
  wsHosts: ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'],
  staleMs: 5_000,
});
