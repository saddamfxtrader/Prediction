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
 * The M5 signal, rule 4 (the user's decision, 2026-12-12: build the improvements suggested
 * after rule 3): trend following, top down, in layers. During the running M5 candle it tells
 * how the NEXT M5 candle (the one that opens when this one closes) will close, Up or Down,
 * with a sound. The rule is in src/engine/m5Signal.js, the components, their families and
 * what the rule reads of them in src/engine/agreement.js; README "M5 সিগনাল" gives the reasons.
 *
 * At every `gridSec` second of the running candle between `window.fromSec` and `window.toSec`
 * (the looks) it fires when, at the same second and for `holdSec` seconds in a row:
 *   trend     the E and I structure (CHoCH / BOS) of every timeframe of `trend.tfs` point one way
 *   timing    the internal structure of `trend.timingTf` points that way too (its pull-back ended)
 *   families  no family of cards is against it on `families.tfs` (Balanced, no event or N/A
 *             is no evidence, not against)
 *   recent    the recent components of `recent.tf` lean that way by at least `recent.minNet`
 *   stretch   the running candle's move that way is at most `stretch.maxSigma` σ (not late)
 *   quality   the M5 path's consistency is at least `quality.minConsistency` %
 *   cautions  no caution (WAIT, TURN?, CONFLICT, VOL↑, EARLY) on `cautions.tfs`
 * at most once for each next candle, only with Live data, only while at least `minLeadSec`
 * seconds are left before the next candle opens (a look that came late does not sound), and
 * not once the clock hour (UTC, of the next candle) has `maxPerHour` signals. No hourly
 * minimum: an hour without a signal is right.
 * No probability model: the weights of agreement.js (GROUP_SHARE, the user's order of
 * importance) only make the signal's strength.
 * The fair price of a candle that has not opened is 50%: edge = win rate − 50%.
 * ruleVersion: raised whenever any of this changes (every record keeps the version it was made with).
 */
export const SIGNAL = Object.freeze({
  ruleVersion: 4,
  timeframe: 'M5',
  window: Object.freeze({ fromSec: 180, toSec: 270 }), // the first look leaves 120 s before the next candle opens, the last 30 s
  // every second of the window
  gridSec: 1,
  // a look that comes late (the page stood still) does not sound: at least this many seconds
  // (rounded, as the record's leadSec) must be left before the next candle opens
  minLeadSec: 30,
  // the typical 1-minute move before the running candle (records: volatility, result in σ; the stretch layer)
  sigmaMinutes: 60,
  // the most in one clock hour (the floating window shows "MAX 5/h"); no minimum
  maxPerHour: 5,
  trend: Object.freeze({ tfs: Object.freeze(['M15', 'M5']), timingTf: 'M1' }),
  families: Object.freeze({ tfs: Object.freeze(['M15', 'M5']) }),
  // the limits below were chosen on the training days only (2026-07-01 … 10-14, 58 settings
  // tried; docs/reports/m5-signal-v4.md): the one with the highest lower end of its 95% range
  recent: Object.freeze({ tf: 'M5', minNet: 2 }),
  stretch: Object.freeze({ maxSigma: 1 }),
  quality: Object.freeze({ minConsistency: 30 }),
  cautions: Object.freeze({ tfs: Object.freeze(['M15', 'M5']) }),
  // 1: the look itself (holding 5 or 10 s was no better on the training days)
  holdSec: 1,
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
