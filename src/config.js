/**
 * Settings. Everything that depends on the candle length lives in TIMEFRAMES (one entry per
 * timeframe); the code reads it from there and never hard-codes one timeframe's numbers. The reasons for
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
 *  windows         rolling windows in seconds: short / mid / long (M15: 15 s / 30 s / 3 min)
 *  rangeInterval   bars as long as windows.long (average range of that window); M1's 15s bars
 *                  are built from the kept 1-second bars (no such Binance interval)
 *  checkpoints     minutes into the candle where the Close Estimate is tested
 *  calibration     Close Estimate history: `interval` bars (`blocks` per candle), sigma over
 *                  `lookback` bars before the candle, `days` of history, cached under `cacheKey`
 *  meter           Master Meter weights, thresholds and hysteresis
 */
/** Candles of each timeframe for the SMC structure: room for many 21-candle swings (M15 75 h, M1 5 h). */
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
  M15: tf({
    id: 'M15', label: 'M15', interval: '15m', ms: H / 4,
    contextCandles: 100, contextMinutes: 60,
    windows: { short: 15, mid: 30, long: 180 }, rangeInterval: '3m',
    checkpoints: [4, 8, 11],
    calibration: { interval: '1m', blockMs: 60_000, blocks: 15, lookback: 960, days: 30, cacheKey: 'calibration-M15-1m' },
    /*
     * weights: share of the needle each card section gets (the dashboard shows the sections in
     *   SECTION_ORDER, src/engine/sectionBias.js). `node tools/measure-sections.mjs` measures
     *   flip rate, persistence, skill and redundancy of each section.
     * fast: the sections that react within seconds: the small triangle on the arc (pointerOf
     *   in masterBias.js), and the "turn may be starting" caution. Only their quick factors
     *   count there (FAST_FACTORS in consensus.js), not the whole section.
     */
    meter: meter({
      vwap: 14, flow: 15, structure: 10, volume: 15, price: 11,
      levels: 4, wick: 7, pressure: 7, momentum: 11, liquidity: 6,
    }, {
      minElapsedSec: 30, // no score in the first 30 s
      earlySec: 150,     // "Early in the candle" caution before this (1/6 of the candle)
      sideEnter: 18,     // |score| needed to become Bullish / Bearish
      sideExit: 10,      // hysteresis: a side is kept until |score| drops below this
      rangeEnter: 22,    // sideEnter while the candle is in a RANGE regime (src/engine/regime.js)
    }),
  }),
  /*
   * M5 and M1: the same rules as M15, scaled to the candle (README "টাইমফ্রেম" gives the reason
   * for each number). M5 shares M15's calibration (1-minute bars, 30 days, the same cache):
   * no extra download. M1 calibrates on 5-second blocks built from the exchange's 1s klines
   * (`source`), and reads its blocks / ranges before the open from the kept 1-second bars.
   */
  M5: tf({
    id: 'M5', label: 'M5', interval: '5m', ms: H / 12,
    contextCandles: 300, contextMinutes: 60,
    windows: { short: 10, mid: 20, long: 60 }, rangeInterval: '1m',
    checkpoints: [1, 3, 4],
    calibration: { interval: '1m', blockMs: 60_000, blocks: 5, lookback: 960, days: 30, cacheKey: 'calibration-M15-1m' },
    meter: meter({
      vwap: 12, flow: 15, structure: 8, volume: 15, price: 11,
      levels: 3, wick: 7, pressure: 8, momentum: 13, liquidity: 8,
    }, { minElapsedSec: 20, earlySec: 50, sideEnter: 20, sideExit: 10, rangeEnter: 24 }),
  }),
  M1: tf({
    id: 'M1', label: 'M1', interval: '1m', ms: H / 60,
    contextCandles: 300, contextMinutes: 60,
    windows: { short: 5, mid: 10, long: 15 }, rangeInterval: '15s',
    checkpoints: [0.25, 0.5, 0.75],
    calibration: { interval: '5s', source: '1s', blockMs: 5_000, blocks: 12, lookback: 720, days: 2, cacheKey: 'calibration-M1-5s' },
    meter: meter({
      vwap: 10, flow: 15, structure: 6, volume: 15, price: 11,
      levels: 2, wick: 7, pressure: 9, momentum: 15, liquidity: 10,
    }, { minElapsedSec: 10, earlySec: 10, sideEnter: 22, sideExit: 10, rangeEnter: 26 }),
  }),
});

/** Order of the tabs and of the phone floating window's cells: always M15, M5, M1. */
export const TIMEFRAME_ORDER = Object.freeze(['M15', 'M5', 'M1']);
export const DEFAULT_TIMEFRAME = 'M15';

/**
 * The floating window's small candle charts (src/ui/pipDraw.js) keep at most this many of
 * each timeframe's newest candles, from the context it downloads anyway (no extra request);
 * a chart draws as many of them as fit clearly. Display choice.
 */
export const CHART_CANDLES = 60;

/** A timeframe by id (or the object itself); unknown or missing (e.g. a removed H1) = M15. */
export const timeframe = (x) => (x && typeof x === 'object' ? x : TIMEFRAMES[x] ?? TIMEFRAMES[DEFAULT_TIMEFRAME]);

/*
 * H8, H4 and H1 are no longer shown (no tab, meter, sections, Close Estimate, sound or
 * scoreboard). They stay ONLY as sources of levels for the Levels lists: each one's running
 * open, high / low, VWAP, POC and value area, its previous candle's high / low and its swing
 * and equal highs / lows (TimeframeEngine with `levelsOnly`: one request of 48 candles per
 * candle, no calibration, no analyzers).
 */
const source = (x) => Object.freeze({ ...x, sec: x.ms / 1000, contextCandles: 48, levelsOnly: true });
export const LEVEL_SOURCES = Object.freeze({
  H1: source({ id: 'H1', label: 'H1', interval: '1h', ms: H }),
  H4: source({ id: 'H4', label: 'H4', interval: '4h', ms: 4 * H }),
  H8: source({ id: 'H8', label: 'H8', interval: '8h', ms: 8 * H }),
});

/*
 * The M5 signal, rule 2: during the running M5 candle it tells how the NEXT M5 candle (the one
 * that opens when this one closes) will close, Up or Down, with a sound. One rule, all of it in
 * src/engine/m5Signal.js, every number here. Chosen by replaying 193 days of Binance 1-second
 * klines with the app's own code (docs/reports/m5-signal-v2.md): the candidates were compared
 * on the older 136 days only, the chosen rule checked once on the newer 57 days (52.1% won,
 * 95% 50.7–53.5; strong 54.2%; 3.3 an hour). The next candle is hard to call: expect 52–55%.
 *
 * At every `gridSec` second of the running candle between `window.fromSec` and `window.toSec`
 * (the looks):
 *   features  the running candle, the M5 candles before it, the M5 / M15 / M1 meters, the M5
 *             meter's sections, SMC structure, the levels and the previous candle
 *             (featuresOf in src/engine/m5Signal.js; price moves in σ of one 5-minute candle,
 *             σ = the typical 1-minute move of the last `sigmaMinutes` minutes before the
 *             running candle, RMS of the 1-minute log returns; within ±`clip`)
 *   P         = 1 / (1 + e^−(intercept + Σ weight × feature)): P(next candle Up), the `model`
 *             row of that look (the first whose toSec is at or after the second). The fitted
 *             model weighs the price features only (the running candle and the candles before
 *             it): with the meters, sections, structure and levels added it did worse on the
 *             training days; they are still computed and kept in every record
 *   side      = Up when P ≥ 0.5, else Down; prob = P of that side
 *   fires     at most once for each next candle, only with Live data, only while at least
 *             `minLeadSec` seconds are left before the next candle opens (a look that came
 *             late does not sound), and not once the clock hour (UTC, of the next candle) has
 *             `quota.maxPerHour` signals:
 *               strong: prob ≥ `strong`, at any look
 *               quota:  at the last look (window.toSec) only, when the hour still needs
 *                       signals to reach `quota.minPerHour`: prob ≥ the threshold that, on the
 *                       training days, the needed share of the hour's remaining candles passed
 *                       (`quota.table`: [share, prob]); 0.5 (any side) once every remaining
 *                       candle is needed. An app opened mid-hour needs that much less.
 * The fair price of a candle that has not opened is 50%: edge = prob − 0.5.
 * ruleVersion: raised whenever any of this changes (every record keeps the version it was made with).
 */
export const SIGNAL = Object.freeze({
  ruleVersion: 2,
  timeframe: 'M5',
  window: Object.freeze({ fromSec: 180, toSec: 270 }), // the first look leaves 120 s before the next candle opens, the last 30 s
  gridSec: 15,
  // a look that comes late (the page stood still) does not sound: at least this many seconds
  // (rounded, as the record's leadSec) must be left before the next candle opens
  minLeadSec: 30,
  sigmaMinutes: 60,
  strong: 0.54,
  quota: Object.freeze({
    minPerHour: 3,
    maxPerHour: 5,
    table: Object.freeze([[0.02, 0.5526], [0.05, 0.543], [0.1, 0.5349], [0.15, 0.53], [0.2, 0.5265], [0.25, 0.5236], [0.3, 0.5211], [0.4, 0.517], [0.5, 0.5135], [0.6, 0.5104], [0.7, 0.5077], [0.8, 0.5051], [0.9, 0.5026]].map(Object.freeze)),
  }),
  clip: Object.freeze({ move: 6, range: 8, volume: 3, levelAtr: 5, prev: 10 }),
  // fitted on the 136 training days (2026-06-01 … 10-14), one row per look; weights per unit of
  // each feature (FEATURES; the ones not listed weigh 0)
  model: Object.freeze([
    { toSec: 180, intercept: -0.03172, weights: { pr: -0.03798, uw: -0.01544, lw: -0.03422, imb: 0.00528, vr: 0.01361, r1: 0.00436, r2: 0.01402, r3: 0.0011, r12: -0.0351, imb1: -0.02719, range1: 0.01773, pos12: 0.01505, m15pos: 0.00855, h1pos: -0.01845 } },
    { toSec: 195, intercept: -0.04036, weights: { pr: -0.03927, uw: 0.01095, lw: -0.01399, imb: 0.01397, vr: 0.00702, r1: 0.00462, r2: 0.01448, r3: 0.00152, r12: -0.03315, imb1: -0.02789, range1: 0.01609, pos12: 0.00045, m15pos: 0.00878, h1pos: -0.01786 } },
    { toSec: 210, intercept: -0.03734, weights: { pr: -0.03955, uw: 0.01802, lw: -0.03068, imb: 0.01353, vr: 0.01026, r1: 0.00603, r2: 0.01551, r3: 0.00208, r12: -0.03097, imb1: -0.0274, range1: 0.01613, pos12: -0.01501, m15pos: 0.00752, h1pos: -0.01766 } },
    { toSec: 225, intercept: -0.04455, weights: { pr: -0.04446, uw: 0.0247, lw: -0.01219, imb: 0.03006, vr: 0.00234, r1: 0.00524, r2: 0.01462, r3: 0.00147, r12: -0.03316, imb1: -0.02972, range1: 0.01594, pos12: -0.00006, m15pos: 0.00747, h1pos: -0.01786 } },
    { toSec: 240, intercept: -0.04961, weights: { pr: -0.04054, uw: 0.02566, lw: -0.00328, imb: 0.00749, vr: -0.00343, r1: 0.00479, r2: 0.01448, r3: 0.0013, r12: -0.0339, imb1: -0.02657, range1: 0.01658, pos12: 0.00544, m15pos: 0.00748, h1pos: -0.01792 } },
    { toSec: 255, intercept: -0.04938, weights: { pr: -0.0452, uw: 0.02662, lw: -0.00631, imb: 0.02122, vr: -0.00296, r1: 0.00476, r2: 0.01428, r3: 0.00106, r12: -0.03473, imb1: -0.02836, range1: 0.01678, pos12: 0.00821, m15pos: 0.00725, h1pos: -0.01785 } },
    { toSec: 270, intercept: -0.04721, weights: { pr: -0.04712, uw: 0.03383, lw: -0.01787, imb: 0.01335, vr: 0.00059, r1: 0.00445, r2: 0.01453, r3: 0.0011, r12: -0.03467, imb1: -0.0269, range1: 0.01639, pos12: 0.00808, m15pos: 0.00701, h1pos: -0.01797 } },
  ].map((r) => Object.freeze({ ...r, weights: Object.freeze(r.weights) }))),
});

export const CONFIG = Object.freeze({
  symbol: 'BTCUSDT',
  // Market-data-only hosts (no API key). Fallbacks are tried in order.
  restHosts: ['https://data-api.binance.vision', 'https://api.binance.com'],
  wsHosts: ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'],
  hourMs: H,
  staleMs: 5_000,
  neutralBandSigma: 0.15,   // |close-open| <= 0.15 × expected candle sigma  => Neutral
  minEffectiveSamples: 40,
  timeframes: TIMEFRAMES,
});
