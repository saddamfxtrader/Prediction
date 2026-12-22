/* One timeframe ready for step 2: candles, the yardsticks, the parts and quarters. */
import { load, trendless, TFS, VAL, GAP } from './candles.js';
import { atrRef, measureTruth, truthOf, runs } from './truth.js';
import { parts } from './score.js';
import { tools } from './evidence.js';

export const DEPTHS = ['micro', 'middle', 'main'];
export { TFS, VAL };

/** The second yardstick: the side of the slope of a centred average (L candles each way, no ZigZag, no ATR turns); sideways as often as in the first one. */
export function truth2(k, ref, L, flatShare) {
  const n = k.n, half = Math.round(L / 2), s = new Float64Array(n + 1), v = new Float64Array(n), out = new Int8Array(n);
  for (let i = 0; i < n; i++) s[i + 1] = s[i] + k.c[i] - k.c[0];
  for (let i = L + 1; i < n - L - 1; i++) v[i] = ((s[i + half + 1] - s[i + 1]) - (s[i] - s[i - half])) / (half * ref[i]) || 0; // the mean after against the mean before
  const a = Float64Array.from(v, Math.abs).sort(), limit = a[Math.floor(flatShare * n)];
  for (let i = 0; i < n; i++) out[i] = v[i] >= limit ? 1 : v[i] <= -limit ? -1 : 0;
  return out;
}

export function setup(tf, { noise = 0, second = false } = {}) {
  const real = load(tf), k = noise ? trendless(real, noise) : real, ref = atrRef(k), yard = measureTruth(real, noise ? atrRef(real) : ref), P = parts(k);
  const truth = {}, truthB = {}, trends = {};
  for (const d of DEPTHS) {
    const t = truthOf(k, ref, yard[d]); truth[d] = t.side; trends[d] = t.trends;
    if (second) { truthB[d] = truth2(k, ref, yard[d].L, t.side.reduce((s, x) => s + (x ? 0 : 1), 0) / k.n); trends[`${d}B`] = runs(truthB[d]); }
  }
  // quarters of the year (three whole months); the first 1000 candles, and those between Train and Validation, left out
  const Q = []; let a = 0;
  const q = (t) => { const d = new Date(t); return d.getUTCFullYear() * 4 + Math.floor(((d.getUTCMonth() + 1) % 12) / 3) + (d.getUTCMonth() === 11 ? 4 : 0); };
  for (let i = 1; i <= k.n; i++) if (i === k.n || q(k.t[i]) !== q(k.t[a])) { Q.push([k.t[a] === VAL ? a + GAP : Math.max(a, 1000), i]); a = i; }
  return { tf, k, ref, yard, P, truth, truthB, trends, Q, T: tools(k, ref) };
}
