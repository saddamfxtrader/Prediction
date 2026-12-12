/**
 * Settings. Everything that depends on the candle length lives in TIMEFRAMES (one entry per
 * timeframe); the code reads it from there and never hard-codes one timeframe's numbers.
 *
 * One timeframe:
 *  interval          Binance kline interval (REST)
 *  ms / sec          candle length
 *  contextCandles    candles of this timeframe for ATR, the previous high / low, the swing
 *                    levels and the day's delta
 *  structureCandles  candles of this timeframe (in the same request) for the E / I structure
 *                    (CHoCH / BOS, src/analyzers/structure.js)
 *  contextMinutes    1m bars before the open: the typical 1-second move and minute volume
 *  windows           rolling windows in seconds: short / mid / long (M15: 15 s / 30 s / 3 min)
 *
 * M15: the section's direction (src/session/section.js). M5: the floating window's chart
 * and E / I structure.
 */
const H = 3_600_000;
const tf = (x) => Object.freeze({ ...x, sec: x.ms / 1000, structureCandles: 300, windows: Object.freeze(x.windows) });

export const TIMEFRAMES = Object.freeze({
  M15: tf({
    id: 'M15', label: 'M15', interval: '15m', ms: H / 4,
    contextCandles: 100, contextMinutes: 60,
    windows: { short: 15, mid: 30, long: 180 },
  }),
  M5: tf({
    id: 'M5', label: 'M5', interval: '5m', ms: H / 12,
    contextCandles: 300, contextMinutes: 60,
    windows: { short: 10, mid: 20, long: 60 },
  }),
});

export const TIMEFRAME_ORDER = Object.freeze(['M15', 'M5']);
export const DEFAULT_TIMEFRAME = 'M15';

/** The floating window's chart keeps at most this many finished M5 candles (from the context download). */
export const CHART_CANDLES = 60;

/** A timeframe by id (or the object itself); unknown or missing = M15. */
export const timeframe = (x) => (x && typeof x === 'object' ? x : TIMEFRAMES[x] ?? TIMEFRAMES[DEFAULT_TIMEFRAME]);

export const CONFIG = Object.freeze({
  symbol: 'BTCUSDT',
  // Market-data-only hosts (no API key). Fallbacks are tried in order.
  restHosts: ['https://data-api.binance.vision', 'https://api.binance.com'],
  wsHosts: ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'],
  staleMs: 5_000,
});
