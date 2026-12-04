export const NA = 'N/A';
const ok = (x) => x != null && Number.isFinite(x);
const nf = (d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const F = [0, 1, 2, 3].map(nf);
/** Rounds to d places first, so a tiny negative never prints as "-0.0". */
const round = (x, d) => { const r = Number(x.toFixed(d)); return r === 0 ? 0 : r; };
const f = (x, d) => F[d].format(round(x, d));
export const num = (x, d = 2) => (ok(x) ? f(x, d) : NA);
export const signed = (x, d = 2, suffix = '') => (ok(x) ? `${round(x, d) > 0 ? '+' : ''}${f(x, d)}${suffix}` : NA);
export const usd = (x, d = 2) => (ok(x) ? `$${f(x, d)}` : NA);
export const pct = (x, d = 1) => (ok(x) ? `${f(x, d)}%` : NA);
export const btc = (x, d = 1) => (ok(x) ? `${f(x, d)} ₿` : NA);
export const duration = (sec) => {
  if (!ok(sec)) return NA;
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
/** 24-hour HH:MM in every locale (slicing a 12-hour string loses AM/PM). */
export const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const tone = (x) => (!ok(x) ? 'na' : x > 0 ? 'bull' : x < 0 ? 'bear' : 'flat');
