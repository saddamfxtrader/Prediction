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
/**
 * The Close Estimate as whole percentages that add to 100: UP is rounded, DN is the rest, so
 * UP 50.5% / DN 49.5% shows as 51 / 49, never 51 / 50. null without a finite share.
 */
export const upDownPct = (up) => {
  if (!ok(up)) return null;
  const u = Math.round(Math.min(1, Math.max(0, up)) * 100);
  return { up: u, down: 100 - u };
};
export const btc = (x, d = 1) => (ok(x) ? `${f(x, d)} ₿` : NA);
/** mm:ss up to one hour (60:00 included); h:mm:ss above it (long spans such as the app's uptime). */
export const duration = (sec) => {
  if (!ok(sec)) return NA;
  const s = Math.max(0, Math.floor(sec));
  const two = (x) => String(x).padStart(2, '0');
  if (s > 3600) return `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return `${two(Math.floor(s / 60))}:${two(s % 60)}`;
};
/** 24-hour HH:MM in every locale (slicing a 12-hour string loses AM/PM). */
export const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const tone = (x) => (!ok(x) ? 'na' : x > 0 ? 'bull' : x < 0 ? 'bear' : 'flat');

/**
 * Below this change (score points in the short window) the speed arrow is grey, on the
 * dashboard and in the floating window alike (pipModel VEL_STRONG): a colour means the score
 * is really moving. A third of the Bullish/Bearish threshold (15). Display choice.
 */
export const VELOCITY_FLAT = 5;
/** "▲+8", "▼-6" or "►0": the score's change over the last short window; '' without one. */
export function velocityText(v) {
  if (!v || !ok(v.delta)) return '';
  const r = Math.round(v.delta);
  if (Math.abs(v.delta) < 1 || r === 0) return '►0';
  return `${r > 0 ? '▲' : '▼'}${signed(r, 0)}`;
}
/** 'bull' | 'bear' | 'flat' | 'na' for the speed arrow. */
export const velocityTone = (v) => (!v || !ok(v.delta) ? 'na'
  : Math.abs(v.delta) < VELOCITY_FLAT ? 'flat' : v.delta > 0 ? 'bull' : 'bear');
