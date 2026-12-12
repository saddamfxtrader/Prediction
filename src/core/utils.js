export const clamp = (x, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, x));
const sum = (a) => a.reduce((s, x) => s + x, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export const rms = (a) => (a.length ? Math.sqrt(sum(a.map((x) => x * x)) / a.length) : null);
export const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const safeDiv = (a, b) => (b ? a / b : null);
export const secondStart = (ms) => Math.floor(ms / 1000) * 1000;

/** Binance REST kline row -> bar. bv = taker-buy (aggressive buy) base volume. */
export const parseKline = (k) => ({
  t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], n: +k[8], bv: +k[9],
});
/** Open time of the candle of length `ms` that contains `t` (UTC-aligned, like Binance). */
export const candleStart = (t, ms) => Math.floor(t / ms) * ms;
/** Whole seconds until that candle closes: 1 … ms / 1000. */
export const secondsToClose = (t, ms) => Math.ceil((candleStart(t, ms) + ms - t) / 1000);

