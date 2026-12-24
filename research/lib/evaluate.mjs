/* AUC of the scores with day-block bootstrap limits, and their paired differences. A score is read to 0.1 %, so a day is a small table and 1000 resamples are quick. */
import { split } from './pool.mjs';
const DAY = 864e5, BINS = 2001;
export async function scores(period, sets, { step = 5, base, warm = 30, parts } = {}) {
  const rs = await split(new URL('./evalJob.mjs', import.meta.url).href, { step, sets, base, end: period.to, after: 0 }, { ...period, warm, parts });
  // a label may be found in the next piece's time: pieces overlap in what they read, not in what they give
  const cat = (f, T = Float32Array) => { const l = rs.map(f), o = new T(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
  return { t: cat((r) => r.t, Float64Array), t1: cat((r) => r.t1, Int8Array), t1At: cat((r) => r.t1At, Float64Array), t2: cat((r) => r.t2, Int8Array), a: cat((r) => r.a), c: cat((r) => r.c), s: Object.fromEntries(Object.keys(sets).map((k) => [k, cat((r) => r.scores[k])])), g: Object.fromEntries(Object.keys(sets).map((k) => [k, cat((r) => r.strength[k])])) };
}
/** Tables of a score per block of days: how many ups and downs at each value. keep(i): only some moments. */
export function tables(D, label, list, { scale = 20, block = 1, keep = () => true } = {}) {
  const t0 = Math.floor(D.t[0] / DAY), days = new Map();
  for (let i = 0; i < D.t.length; i++) { const y = D[label][i]; if (!y || !keep(i)) continue; const d = Math.floor((Math.floor(D.t[i] / DAY) - t0) / block); (days.get(d) ?? days.set(d, []).get(d)).push(i); }
  const ids = [...days.keys()];
  return ids.map((d) => list.map((s, k) => { const up = new Float64Array(BINS), dn = new Float64Array(BINS); for (const i of days.get(d)) { const v = s[i]; if (!Number.isFinite(v)) continue; const b = Math.max(0, Math.min(BINS - 1, Math.round(v * (Array.isArray(scale) ? scale[k] : scale)))); if (D[label][i] > 0) up[b]++; else dn[b]++; } return sparse(up, dn); }));
}
const sparse = (up, dn) => { const at = [], u = [], d = []; for (let b = 0; b < up.length; b++) if (up[b] || dn[b]) { at.push(b); u.push(up[b]); d.push(dn[b]); } return { at, u, d }; };
function aucOf(U, D) { let below = 0, sum = 0, nu = 0, nd = 0; for (let b = 0; b < U.length; b++) { if (U[b]) { sum += U[b] * (below + D[b] / 2); nu += U[b]; } below += D[b]; } nd = below; return nu && nd ? sum / (nu * nd) : NaN; }
/** AUC of each score and its 95 % limits; diff[k]: score 0 less score k, paired. */
export function auc(tab, { times = 1000, seed = 7 } = {}) {
  const m = tab[0].length, n = tab.length; let s = seed; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const once = (w) => Array.from({ length: m }, (_, k) => { const U = new Float64Array(BINS), D = new Float64Array(BINS); for (let d = 0; d < n; d++) { if (!w[d]) continue; const q = tab[d][k]; for (let b = 0; b < q.at.length; b++) { U[q.at[b]] += w[d] * q.u[b]; D[q.at[b]] += w[d] * q.d[b]; } } return aucOf(U, D); });
  const real = once(new Float64Array(n).fill(1)), boot = []; for (let r = 0; r < times; r++) { const w = new Float64Array(n); for (let d = 0; d < n; d++) w[Math.floor(rnd() * n)]++; boot.push(once(w)); }
  const lim = (f) => { const v = boot.map(f).sort((a, b) => a - b); return [v[Math.floor(0.025 * times)], v[Math.floor(0.975 * times)]]; };
  return { blocks: n, auc: real, ci: real.map((_, k) => lim((b) => b[k])), diff: real.map((x, k) => real[0] - x), diffCi: real.map((_, k) => lim((b) => b[0] - b[k])) };
}
export const jumps = (D, k, minutes = 5) => { const s = D.s[k], v = []; for (let i = 1; i < s.length; i++) if (D.t[i] - D.t[i - 1] === minutes * 6e4 && Number.isFinite(s[i]) && Number.isFinite(s[i - 1])) v.push(Math.abs(s[i] - s[i - 1])); v.sort((a, b) => a - b); return { med: v[v.length >> 1], p95: v[Math.floor(0.95 * v.length)], max: v.at(-1), over25: v.filter((x) => x > 25).length, n: v.length }; };
