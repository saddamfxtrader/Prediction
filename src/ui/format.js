export const NA = 'N/A';
const ok = (x) => x != null && Number.isFinite(x);
const nf = (d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const F = [0, 1, 2, 3].map(nf);
export const num = (x, d = 2) => (ok(x) ? F[d].format(x) : NA);
export const signed = (x, d = 2, suffix = '') => (ok(x) ? `${x > 0 ? '+' : ''}${F[d].format(x)}${suffix}` : NA);
export const usd = (x, d = 2) => (ok(x) ? `$${F[d].format(x)}` : NA);
export const pct = (x, d = 1) => (ok(x) ? `${F[d].format(x)}%` : NA);
export const btc = (x, d = 1) => (ok(x) ? `${F[d].format(x)} ₿` : NA);
export const duration = (sec) => {
  if (!ok(sec)) return NA;
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const tone = (x) => (!ok(x) ? 'na' : x > 0 ? 'bull' : x < 0 ? 'bear' : 'flat');
