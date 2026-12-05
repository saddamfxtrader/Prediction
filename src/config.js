export const CONFIG = Object.freeze({
  symbol: 'BTCUSDT',
  // Market-data-only hosts (no API key). Fallbacks are tried in order.
  restHosts: ['https://data-api.binance.vision', 'https://api.binance.com'],
  wsHosts: ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'],
  hourMs: 3_600_000,
  staleMs: 5_000,
  calibrationDays: 120,
  neutralBandSigma: 0.15,   // |close-open| <= 0.15 × expected hourly sigma  => Neutral
  minEffectiveSamples: 40,
  historyLimit: 168,        // one week of finished H1 candles
  eventLimit: 300,
  /**
   * Market Master Meter (src/engine/consensus.js).
   * weights: share of the needle each card section gets, in dashboard order (top to bottom).
   *   PROVISIONAL: set from how each section is built (cumulative vs instant factors),
   *   not yet measured. `node tools/measure-sections.mjs` measures flip rate, persistence,
   *   skill and redundancy; replace these numbers with its suggestion once checked.
   * fast: the sections that react within seconds; drawn as a separate "ghost" mark.
   */
  meter: Object.freeze({
    weights: Object.freeze({
      vwap: 16, flow: 15, structure: 14, volume: 12, price: 12,
      levels: 8, wick: 7, pressure: 7, momentum: 5, liquidity: 4,
    }),
    fast: Object.freeze(['pressure', 'momentum', 'liquidity']),
    minCoverage: 60,   // % of the total weight that must have data, else N/A
    minElapsedSec: 60, // no score in the first minute
    earlySec: 600,     // "Early in the candle" caution and a dimmed needle before this
    sideEnter: 15,     // |score| needed to become Bullish / Bearish
    sideExit: 10,      // hysteresis: a side is kept until |score| drops below this
  }),
});
