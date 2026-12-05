export const clamp = (x, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, x));
export const sum = (a) => a.reduce((s, x) => s + x, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export const rms = (a) => (a.length ? Math.sqrt(sum(a.map((x) => x * x)) / a.length) : null);
export const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const safeDiv = (a, b) => (b ? a / b : null);
export const hourStart = (ms) => Math.floor(ms / 3_600_000) * 3_600_000;
export const secondStart = (ms) => Math.floor(ms / 1000) * 1000;

/** Binance REST kline row -> bar. bv = taker-buy (aggressive buy) base volume. */
export const parseKline = (k) => ({
  t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], n: +k[8], bv: +k[9],
});
/** Open time of the candle of length `ms` that contains `t` (UTC-aligned, like Binance). */
export const candleStart = (t, ms) => Math.floor(t / ms) * ms;

/** 30 → "30s", 60 → "1m", 300 → "5m", 3600 → "1h". */
export const shortDuration = (sec) => (sec < 60 ? `${sec}s` : sec % 3600 === 0 ? `${sec / 3600}h` : `${sec / 60}m`);
/** 30 → "30 seconds", 60 → "1 minute", 300 → "5 minutes". */
export const longDuration = (sec) => {
  if (sec < 60) return `${sec} seconds`;
  if (sec % 3600 === 0) return sec === 3600 ? '1 hour' : `${sec / 3600} hours`;
  return sec === 60 ? '1 minute' : `${sec / 60} minutes`;
};
