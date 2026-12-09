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
 *  interval        Binance kline interval (REST)
 *  ms / sec        candle length
 *  contextCandles  candles of this timeframe loaded for ATR, previous high/low and the day's delta
 *  structureCandles  candles of this timeframe loaded (in the same request) for the SMC
 *                  internal / external structure of the floating window (src/analyzers/structure.js)
 *  contextMinutes  1m bars before the open for sigma1s and the median minute volume
 *  windows         rolling windows in seconds: short / mid / long (H1: 30s / 1m / 5m)
 *  rangeInterval   kline interval as long as windows.long (average range of that window)
 *  checkpoints     minutes into the candle where the Close Estimate is tested (and the scoreboard measures)
 *  calibration     Close Estimate history: `interval` bars (`blocks` per candle), sigma over
 *                  `lookback` bars before the candle, `days` of history, cached under `cacheKey`
 *  meter           Master Meter weights, thresholds and hysteresis
 */
/** Candles of each timeframe for the SMC structure: room for many 21-candle swings (M15 75 h, H8 100 days). */
const STRUCTURE_CANDLES = 300;
const tf = (x) => Object.freeze({
  structureCandles: STRUCTURE_CANDLES,
  ...x,
  sec: x.ms / 1000,
  windows: Object.freeze(x.windows),
  checkpoints: Object.freeze(x.checkpoints),
  calibration: Object.freeze({ ...x.calibration, blockSec: x.calibration.blockMs / 1000 }),
});

export const TIMEFRAMES = Object.freeze({
  H8: tf({
    id: 'H8', label: 'H8', interval: '8h', ms: 8 * H,
    contextCandles: 48, contextMinutes: 480,
    windows: { short: 120, mid: 300, long: 1800 }, rangeInterval: '30m',
    checkpoints: [120, 240, 360],
    calibration: { interval: '30m', blockMs: 1_800_000, blocks: 16, lookback: 48, days: 730, cacheKey: 'calibration-H8-30m' },
    meter: meter({
      vwap: 17, flow: 15, structure: 15, volume: 15, price: 12,
      levels: 8, wick: 7, pressure: 5, momentum: 5, liquidity: 1,
    }, { minElapsedSec: 480, earlySec: 4800, sideEnter: 15, sideExit: 10, rangeEnter: 20 }),
  }),
  H4: tf({
    id: 'H4', label: 'H4', interval: '4h', ms: 4 * H,
    contextCandles: 48, contextMinutes: 240,
    windows: { short: 60, mid: 180, long: 900 }, rangeInterval: '15m',
    checkpoints: [60, 120, 180],
    calibration: { interval: '15m', blockMs: 900_000, blocks: 16, lookback: 96, days: 365, cacheKey: 'calibration-H4-15m' },
    meter: meter({
      vwap: 16, flow: 14, structure: 15, volume: 15, price: 11,
      levels: 8, wick: 7, pressure: 6, momentum: 6, liquidity: 2,
    }, { minElapsedSec: 240, earlySec: 2400, sideEnter: 15, sideExit: 10, rangeEnter: 20 }),
  }),
  H1: tf({
    id: 'H1', label: 'H1', interval: '1h', ms: H,
    contextCandles: 48, contextMinutes: 60,
    windows: { short: 30, mid: 60, long: 300 }, rangeInterval: '5m',
    checkpoints: [15, 30, 45],
    calibration: { interval: '5m', blockMs: 300_000, blocks: 12, lookback: 288, days: 120, cacheKey: 'calibration-5m' },
    /*
     * weights: share of the needle each card section gets, in dashboard order (top to bottom).
     *   PROVISIONAL: set from how each section is built (cumulative vs instant factors),
     *   not yet measured. `node tools/measure-sections.mjs` measures flip rate, persistence,
     *   skill and redundancy; replace these numbers with its suggestion once checked.
     * fast: the sections that react within seconds: the small triangle on the arc (pointerOf
     *   in masterBias.js), and the "turn may be starting" caution. Only their quick factors
     *   count there (FAST_FACTORS in consensus.js), not the whole section.
     */
    meter: meter({
      vwap: 17, structure: 15, flow: 14, volume: 14, price: 11,
      levels: 8, pressure: 7, wick: 5, momentum: 5, liquidity: 4,
    }, {
      minElapsedSec: 60, // no score in the first minute
      earlySec: 600,     // "Early in the candle" caution before this
      sideEnter: 15,     // |score| needed to become Bullish / Bearish
      sideExit: 10,      // hysteresis: a side is kept until |score| drops below this
      rangeEnter: 20,    // sideEnter while the candle is in a RANGE regime (src/engine/regime.js)
    }),
  }),
  M15: tf({
    id: 'M15', label: 'M15', interval: '15m', ms: H / 4,
    contextCandles: 100, contextMinutes: 60,
    windows: { short: 15, mid: 30, long: 180 }, rangeInterval: '3m',
    checkpoints: [4, 8, 11],
    calibration: { interval: '1m', blockMs: 60_000, blocks: 15, lookback: 960, days: 30, cacheKey: 'calibration-M15-1m' },
    meter: meter({
      vwap: 14, flow: 15, structure: 10, volume: 15, price: 11,
      levels: 4, wick: 7, pressure: 7, momentum: 11, liquidity: 6,
    }, { minElapsedSec: 30, earlySec: 150, sideEnter: 18, sideExit: 10, rangeEnter: 22 }),
  }),
});

/** Order of the tabs and of the phone floating window's cells. */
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
  // H1 values, kept under their old names (the per-timeframe values are in TIMEFRAMES)
  calibrationDays: H1.calibration.days,
  meter: H1.meter,
  timeframes: TIMEFRAMES,
});
