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
 * The M5 signal: one rule, all of it in src/engine/m5Signal.js, every number here.
 * Chosen by replaying 100 days of Binance 1-second klines (docs/reports/m5-signal-v1.md): the
 * candidates were compared on the older 70 days only, the chosen one checked once on the
 * newer 30 days.
 *
 * Every `gridSec` seconds of the M5 candle, between `window.fromSec` and `window.toSec`:
 *   z     = ln(price / open) / (σ × √(minutes left)), σ: the typical 1-minute move of the last
 *           `sigmaMinutes` minutes before the candle (RMS of the 1-minute log returns)
 *   fair  = P(Up) from z alone: 1 / (1 + e^−(a + b·z)), a and b from `fair` (second of the
 *           candle, a, b), linear in between: what the market charges for Up
 *   P     = 1 / (1 + e^−(logit(fair) + intercept + Σ weight × feature)), the weights of the
 *           first `model` row whose toSec is at or after the second
 *   side  = Up when P > 0.5, else Down; P(side) and fair(side) the same for that side
 *   fires when P(side) ≥ minProb AND P(side) − fair(side) ≥ minEdge, at most once per candle,
 *   only with Live data.
 * The features (0 when there is no data, as in the replay):
 *   vwap … momentum  the M5 meter's section rows: (bull − 50) / 50, from −1 (all bearish) to +1
 *                    (Liquidity is left out: the 1-second history has no order book)
 *   prevPos          (2 × price − previous M5 high − previous M5 low) / M5 ATR, within ±clip.prevPos
 *   m15Pos           ln(price / M15 open) / (σ × √(minutes left in M15, at least 1)), within ±clip.m15Pos
 *   m5Up, m15Up, m1Up  the Close Estimate (P(Up)) of M5, M15 and M1, minus 0.5
 * ruleVersion: raised whenever any of this changes (every record keeps the version it was made with).
 */
export const SIGNAL = Object.freeze({
  ruleVersion: 1,
  timeframe: 'M5',
  window: Object.freeze({ fromSec: 20, toSec: 240 }), // M5's meter starts at 20 s; at least 60 s left to trade
  gridSec: 5,
  minProb: 0.867,
  minEdge: 0.02,
  sigmaMinutes: 60,
  clip: Object.freeze({ prevPos: 10, m15Pos: 6 }),
  fair: Object.freeze([[5, 0.0028, 1.6681], [30, 0.0052, 1.6495], [60, 0.0078, 1.6322], [90, 0.0044, 1.6185], [120, 0.0018, 1.6460], [150, 0.0002, 1.6906], [180, 0.0144, 1.7004], [210, 0.0079, 1.7268], [240, 0.0187, 1.7082], [270, 0.0111, 1.6131], [295, 0.0026, 0.9589]].map(Object.freeze)),
  model: Object.freeze([
    { toSec: 90, intercept: -0.0012, weights: { vwap: 0.0819, structure: 0.2308, flow: 0.1117, volume: 0.0082, price: 0.2933, levels: 0.0865, pressure: 0.0722, wick: 0.1181, momentum: -0.1224, prevPos: -0.0816, m15Pos: -0.0429, m5Up: -0.5400, m15Up: 0.0456, m1Up: 0.0058 } },
    { toSec: 165, intercept: -0.0026, weights: { vwap: -0.2309, structure: 0.1805, flow: 0.0510, volume: -0.0094, price: 0.7034, levels: 0.0214, pressure: 0.0727, wick: 0.1261, momentum: -0.2257, prevPos: -0.1037, m15Pos: -0.0437, m5Up: -0.1389, m15Up: 0.1337, m1Up: 0.0805 } },
    { toSec: 300, intercept: 0.0084, weights: { vwap: -0.1970, structure: 0.1993, flow: -0.6000, volume: 0.0203, price: 0.7523, levels: 0.1805, pressure: 0.1612, wick: 0.1332, momentum: -0.2653, prevPos: -0.1491, m15Pos: -0.0141, m5Up: 0.1448, m15Up: 0.2312, m1Up: 0.2782 } },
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
