/**
 * Settings. Everything that depends on the candle length lives in TIMEFRAMES (one entry per
 * timeframe); the code reads it from there and never hard-codes H1 numbers. The reasons for
 * each per-timeframe choice are in README.md ("Timeframes").
 */
const H = 3_600_000;

/** Market Master Meter settings of one timeframe (src/engine/consensus.js). */
const meter = (weights, rest) => Object.freeze({
  weights: Object.freeze(weights),
  fast: Object.freeze(['pressure', 'momentum', 'liquidity']),
  minCoverage: 60,   // % of the total weight that must have data, else N/A
  ...rest,
});

/**
 * One timeframe.
 *  interval        Binance kline interval (REST and the kline_<interval> stream)
 *  ms / sec        candle length
 *  historyKey      localStorage key of its finished candles (never shared)
 *  historyLimit    finished candles kept
 *  backfill        finished candles rebuilt in the background after the first sync
 *  contextCandles  candles of this timeframe loaded for ATR, previous high/low and the day's delta
 *  contextMinutes  1m bars before the open for sigma1s and the median minute volume
 *  windows         rolling windows in seconds: short / mid / long (H1: 30s / 1m / 5m)
 *  rangeInterval   kline interval as long as windows.long (average range of that window)
 *  checkpoints     minutes into the candle where the meter, strength and Close Estimate are saved
 *  calibration     Close Estimate history: `interval` bars (`blocks` per candle), sigma over
 *                  `lookback` bars before the candle, `days` of history, cached under `cacheKey`
 *  meter           Master Meter weights, thresholds and hysteresis
 */
const tf = (x) => Object.freeze({
  ...x,
  sec: x.ms / 1000,
  windows: Object.freeze(x.windows),
  checkpoints: Object.freeze(x.checkpoints),
  calibration: Object.freeze({ ...x.calibration, blockSec: x.calibration.blockMs / 1000 }),
});

export const TIMEFRAMES = Object.freeze({
  H8: tf({
    id: 'H8', label: 'H8', interval: '8h', ms: 8 * H,
    historyKey: 'btc-h8-history-v1', historyLimit: 45, savedEvents: 120, backfill: 3,
    contextCandles: 48, contextMinutes: 480,
    windows: { short: 120, mid: 300, long: 1800 }, rangeInterval: '30m',
    checkpoints: [120, 240, 360],
    calibration: { interval: '30m', blockMs: 1_800_000, blocks: 16, lookback: 48, days: 730, cacheKey: 'calibration-H8-30m' },
    meter: meter({
      vwap: 17, flow: 15, structure: 15, volume: 15, price: 12,
      levels: 8, wick: 7, pressure: 5, momentum: 5, liquidity: 1,
    }, { minElapsedSec: 480, earlySec: 4800, sideEnter: 15, sideExit: 10 }),
  }),
  H4: tf({
    id: 'H4', label: 'H4', interval: '4h', ms: 4 * H,
    historyKey: 'btc-h4-history-v1', historyLimit: 60, savedEvents: 120, backfill: 6,
    contextCandles: 48, contextMinutes: 240,
    windows: { short: 60, mid: 180, long: 900 }, rangeInterval: '15m',
    checkpoints: [60, 120, 180],
    calibration: { interval: '15m', blockMs: 900_000, blocks: 16, lookback: 96, days: 365, cacheKey: 'calibration-H4-15m' },
    meter: meter({
      vwap: 16, flow: 14, structure: 15, volume: 15, price: 11,
      levels: 8, wick: 7, pressure: 6, momentum: 6, liquidity: 2,
    }, { minElapsedSec: 240, earlySec: 2400, sideEnter: 15, sideExit: 10 }),
  }),
  H1: tf({
    id: 'H1', label: 'H1', interval: '1h', ms: H,
    historyKey: 'btc-h1-history-v1', historyLimit: 168, savedEvents: 120, backfill: 24,
    contextCandles: 48, contextMinutes: 60,
    windows: { short: 30, mid: 60, long: 300 }, rangeInterval: '5m',
    checkpoints: [15, 30, 45],
    calibration: { interval: '5m', blockMs: 300_000, blocks: 12, lookback: 288, days: 120, cacheKey: 'calibration-5m' },
    /*
     * weights: share of the needle each card section gets, in dashboard order (top to bottom).
     *   PROVISIONAL: set from how each section is built (cumulative vs instant factors),
     *   not yet measured. `node tools/measure-sections.mjs` measures flip rate, persistence,
     *   skill and redundancy; replace these numbers with its suggestion once checked.
     * fast: the sections that react within seconds; drawn as a separate "ghost" mark.
     */
    meter: meter({
      vwap: 15, flow: 14, structure: 14, volume: 14, price: 11,
      levels: 7, wick: 7, pressure: 7, momentum: 7, liquidity: 4,
    }, {
      minElapsedSec: 60, // no score in the first minute
      earlySec: 600,     // "Early in the candle" caution and a dimmed needle before this
      sideEnter: 15,     // |score| needed to become Bullish / Bearish
      sideExit: 10,      // hysteresis: a side is kept until |score| drops below this
    }),
  }),
  M15: tf({
    id: 'M15', label: 'M15', interval: '15m', ms: H / 4,
    historyKey: 'btc-m15-history-v1', historyLimit: 96, savedEvents: 60, backfill: 24,
    contextCandles: 100, contextMinutes: 60,
    windows: { short: 15, mid: 30, long: 180 }, rangeInterval: '3m',
    checkpoints: [4, 8, 11],
    calibration: { interval: '1m', blockMs: 60_000, blocks: 15, lookback: 960, days: 30, cacheKey: 'calibration-M15-1m' },
    meter: meter({
      vwap: 12, flow: 15, structure: 10, volume: 13, price: 10,
      levels: 6, wick: 7, pressure: 10, momentum: 11, liquidity: 6,
    }, { minElapsedSec: 30, earlySec: 150, sideEnter: 18, sideExit: 10 }),
  }),
});

/** Order of the dashboards and of the minimised cards, top to bottom. */
export const TIMEFRAME_ORDER = Object.freeze(['H8', 'H4', 'H1', 'M15']);
export const DEFAULT_TIMEFRAME = 'H1';

/** A timeframe by id (or the object itself); unknown or missing = H1. */
export const timeframe = (x) => (x && typeof x === 'object' ? x : TIMEFRAMES[x] ?? TIMEFRAMES[DEFAULT_TIMEFRAME]);

const H1 = TIMEFRAMES.H1;

export const CONFIG = Object.freeze({
  symbol: 'BTCUSDT',
  // Market-data-only hosts (no API key). Fallbacks are tried in order.
  restHosts: ['https://data-api.binance.vision', 'https://api.binance.com'],
  wsHosts: ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'],
  hourMs: H,
  staleMs: 5_000,
  neutralBandSigma: 0.15,   // |close-open| <= 0.15 × expected candle sigma  => Neutral
  minEffectiveSamples: 40,
  eventLimit: 300,
  // H1 values, kept under their old names (the per-timeframe values are in TIMEFRAMES)
  calibrationDays: H1.calibration.days,
  historyLimit: H1.historyLimit, // one week of finished H1 candles
  meter: H1.meter,
  timeframes: TIMEFRAMES,
});
