export const secondStart = (ms) => Math.floor(ms / 1000) * 1000;

/** Binance REST kline row -> bar. bv = taker-buy (aggressive buy) base volume. */
export const parseKline = (k) => ({
  t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], n: +k[8], bv: +k[9],
});
/** Open time of the candle of length `ms` that contains `t` (UTC-aligned, like Binance). */
export const candleStart = (t, ms) => Math.floor(t / ms) * ms;
