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
  /*
   * M5: the timeframe that is actually traded (Binance Prediction "BTC Up or Down 5M").
   * Its dashboard is the detail view behind the floating window; the trade decision itself
   * comes from PREDICT (below), not from the meter. Windows are scaled for a 300 s candle:
   * 10 s / 30 s / 60 s. The Close Estimate shares the M15 1m-bar cache (same interval, days
   * and lookback), so it costs no extra download.
   * meter weights: PROVISIONAL (not measured), copied from M15 and tilted to the fast sections.
   */
  M5: tf({
    id: 'M5', label: 'M5', interval: '5m', ms: H / 12,
    historyKey: 'btc-m5-history-v1', historyLimit: 288, savedEvents: 40, backfill: 12,
    contextCandles: 100, contextMinutes: 60,
    windows: { short: 10, mid: 30, long: 60 }, rangeInterval: '1m',
    checkpoints: [1, 2, 3, 4],
    calibration: { interval: '1m', blockMs: 60_000, blocks: 5, lookback: 960, days: 30, cacheKey: 'calibration-M15-1m' },
    meter: meter({
      vwap: 10, flow: 15, structure: 8, volume: 10, price: 10,
      levels: 6, wick: 6, pressure: 13, momentum: 12, liquidity: 10,
    }, { minElapsedSec: 15, earlySec: 60, sideEnter: 18, sideExit: 10 }),
  }),
  H8: tf({
    id: 'H8', label: 'H8', interval: '8h', ms: 8 * H,
    historyKey: 'btc-h8-history-v1', historyLimit: 45, savedEvents: 120, backfill: 3,
    contextCandles: 48, contextMinutes: 480,
    windows: { short: 120, mid: 300, long: 1800 }, rangeInterval: '30m',
    checkpoints: [120, 240, 360],
    calibration: { interval: '30m', blockMs: 1_800_000, blocks: 16, lookback: 48, days: 730, cacheKey: 'calibration-H8-30m' },
    meter: meter({
      vwap: 18, flow: 15, structure: 16, volume: 13, price: 13,
      levels: 9, wick: 7, pressure: 5, momentum: 3, liquidity: 1,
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
      vwap: 17, flow: 15, structure: 15, volume: 13, price: 12,
      levels: 9, wick: 7, pressure: 6, momentum: 4, liquidity: 2,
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
      vwap: 16, flow: 15, structure: 14, volume: 12, price: 12,
      levels: 8, wick: 7, pressure: 7, momentum: 5, liquidity: 4,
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
      vwap: 13, flow: 15, structure: 11, volume: 11, price: 11,
      levels: 7, wick: 7, pressure: 10, momentum: 9, liquidity: 6,
    }, { minElapsedSec: 30, earlySec: 150, sideEnter: 18, sideExit: 10 }),
  }),
});

/**
 * Timeframes that RUN (one engine and one dashboard each), in tab order.
 * M5 is traded; M15 and H1 are context (the trend the 5-minute candle sits in).
 * H8 and H4 are no longer run: an 8-hour candle says almost nothing about the next five
 * minutes, and their engines downloaded 1–2 years of bars and redrew four dashboards on the
 * phone. Their settings stay above so old history and tests keep working.
 */
export const TIMEFRAME_ORDER = Object.freeze(['M5', 'M15', 'H1']);
/** Every timeframe the code knows (including the ones that are not run). */
export const ALL_TIMEFRAMES = Object.freeze(['M5', 'M15', 'H1', 'H4', 'H8']);
/** Default for code that is given no timeframe: unchanged (H1), so old callers behave as before. */
export const DEFAULT_TIMEFRAME = 'H1';
/** Tab shown on first visit. */
export const START_TIMEFRAME = 'M5';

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
  silentReconnectMs: 15_000, // open socket with no message for this long = reconnect
  resumeReconnectMs: 4_000,  // the same, right after the page becomes visible again
  neutralBandSigma: 0.15,   // |close-open| <= 0.15 × expected candle sigma  => Neutral
  minEffectiveSamples: 40,
  eventLimit: 300,
  // H1 values, kept under their old names (the per-timeframe values are in TIMEFRAMES)
  calibrationDays: H1.calibration.days,
  historyLimit: H1.historyLimit, // one week of finished H1 candles
  meter: H1.meter,
  timeframes: TIMEFRAMES,
});

/**
 * The 5-minute prediction (src/predict/). Every number the trade decision uses is here.
 * "measured" = set from data; "assumption" = not measured, a reasoned default; "rule" =
 * a product rule that must match Binance Prediction. See README.md ("M5 prediction").
 */
export const PREDICT = Object.freeze({
  timeframe: 'M5',
  candleSec: 300,

  // ---- Product rules: Binance "BTC Up or Down 5m" → Rules (read from the app, 2026-12-06) ----
  // "Up" if the BTC/USDT price at the end of the 5 minutes is GREATER than at the beginning,
  // "Down" if LOWER, exactly equal → the market resolves 50-50. Price source: the Chainlink
  // BTC/USDT data stream = the MID-price ((bid + ask) / 2) of Binance's BTCUSDT top of book.
  /** rule (verified): an exact tie pays half to both sides. 'half' | 'up' | 'down'. */
  tie: 'half',
  /** Default payout (profit per 1 staked when right). 1.0 = 100% = buying a share at 50¢.
   *  The user can change it in the M5 dashboard; break-even = 1 / (1 + payout). */
  payout: 1.0,
  payoutKey: 'btc-m5-payout-v1',
  /**
   * How the price of a share is judged. Binance Prediction runs on Predict.fun, where the
   * share price moves with the odds every second (verified on the app: Up 1% / Down 99%
   * late in a candle; the "Win" of a 1 USDT One-Tap follows the live price).
   *  'market' (default): you can not buy a share much below its fair price, and the fair
   *     price from the position alone is Φ(z). So the probability needed is the HIGHER of
   *     1 / (1 + payout) and Φ(z) of that side + marketSpread / 2. Only information beyond
   *     the position (order flow, trend …) can create an edge.
   *  'fixed': the payout really is fixed whatever the price does (then the position alone
   *     is an edge). Use only if Binance's own rules say so.
   */
  pricing: 'market',
  pricingKey: 'btc-m5-pricing-v1',
  /** rule/assumption: seconds after the open during which a NEW trade is considered.
   *  Shares are priced by the market, so late in the window a 100% payout is no longer on
   *  offer; signals after toSec are not shown and never sound. Changeable in the dashboard. */
  entry: Object.freeze({ fromSec: 5, toSec: 240 }),
  entryKey: 'btc-m5-entry-v1',

  // ---- Base model: where the price is versus the strike, in sigmas of the time left ----
  /** 1m bars before the candle's open used for sigma (2 hours). assumption */
  sigmaLookbackMin: 120,
  /** Floor for the time left in the z formula (s), so z does not explode in the last seconds. */
  minRemainingSec: 5,
  /** assumption, NOT measured: price noise of the settlement versus what this page sees, in
   *  basis points. The settlement IS Binance BTCUSDT (Chainlink's top-of-book mid-price), so
   *  the only differences are mid vs last trade (≤ half a 1¢ spread) and the exact moment
   *  Chainlink samples the start and end price (about a second: ~0.1 bps of BTC movement).
   *  0.2 bps ≈ $1–2 keeps a price a dollar above the strike from looking like a sure Up. */
  basisBps: 0.2,

  // ---- Logistic correction on top of the base (fitted, walk-forward) ----
  /** Feature names, in the order of the fitted coefficients (src/predict/features.js). */
  features: Object.freeze(['base', 'mom1', 'flow1', 'flow3', 'trend15', 'trend60', 'prev5', 'volr']),
  /** Minutes of 1m history downloaded to fit the model (30 days). */
  fitDays: 30,
  /** Decision points inside each historical candle (seconds after the open). Whole minutes,
   *  because the training data are 1m bars: at a minute boundary every trailing window is
   *  exact, so the training features are the same numbers the live tape gives. */
  fitPointsSec: Object.freeze([0, 60, 120, 180, 240]),
  /** L2 penalty of the logistic fit per candle of training data (all features are in sigma
   *  units). Chosen on synthetic data: strong enough that 8 days of a pure random walk give
   *  no out-of-sample gain, weak enough that a planted flow signal is still found. */
  ridgePerCandle: 0.05,
  /** Walk-forward: number of time-ordered folds; each is tested on a model fitted only on the folds before it. */
  folds: 5,
  /** The fitted model is used only if its out-of-sample log-loss beats the base model by at least this much (nats per sample). */
  minLogLossGain: 0.0005,
  /** Cache of the 1m bars (with volumes) and of the fitted model, IndexedDB keys. */
  barsKey: 'm5-bars-1m-v1',
  modelKey: 'm5-model-v2', // v2: refit without the constant (fitIntercept)
  /**
   * Fit a constant (a lean to Up or Down for every candle)? NO. Measured on the first real
   * 30 days (2026-11-10 → 12-05): Up won only 47.9% and the fit learned a constant of
   * −0.051 (≈ 1.3 points towards Down on every prediction). That is the month's trend, not a
   * lasting edge: it would bet Down by habit when the market turns. A 5-minute BTC candle has
   * no drift worth betting on, so the constant is fixed at 0.
   */
  fitIntercept: false,
  refitHours: 6,

  // ---- Decision ----
  /** assumption: spread of the share price (Up price + Down price − 1); half of it is added
   *  to the fair price in 'market' pricing (live and in the backtest). */
  marketSpread: 0.02,
  /** Minimum edge over break-even (probability points) to show UP / DOWN. assumption, revisited by the backtest */
  minEdge: 0.05,
  /** A signal must hold this long before it is shown (s), so one tick does not flash a call. */
  confirmSec: 3,
  /** And is dropped when the edge falls below minEdge - this (hysteresis). */
  edgeExit: 0.02,
  /** No trade when realised sigma of a 1m bar is below this (bps): too quiet, the settlement
   *  noise and the spread decide the outcome. assumption */
  minSigmaBps: 3,
  /** No trade when the last 60 s moved more than this many 1m-sigmas (news spike: the model's
   *  sigma is out of date). assumption */
  shockSigma: 4,
  /** No trade when the 1m-sigma of the last 15 minutes is this many times the 2-hour one
   *  (volatility regime change). assumption */
  volRegimeMax: 2.5,
  /** Data older than this (ms) = STALE: no signal at all. */
  staleMs: 4_000,

  /** Forward test: the first signal of every candle and its result (localStorage). */
  journalKey: 'btc-m5-journal-v1',
  journalLimit: 2000,

  // ---- Sound ----
  /** Sound only when the edge is at least this (stricter than minEdge). assumption */
  soundEdge: 0.08,
  /** At most this many sounds per 5-minute candle. */
  soundsPerCandle: 1,
  /** Sounds stop this many seconds before entry.toSec, so there is time to place the trade. */
  soundLeadSec: 20,
});
