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
});
