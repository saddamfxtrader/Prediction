/** Small numeric helpers for the 5-minute prediction. Pure functions. */

/** Standard normal CDF (erf approximation, |error| < 1.5e-7). */
export function normCdf(x) {
  if (!Number.isFinite(x)) return x > 0 ? 1 : 0;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

export const sigmoid = (x) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)));

/** logit with the probability clipped to [eps, 1 − eps]. */
export function logit(p, eps = 1e-4) {
  const q = Math.min(1 - eps, Math.max(eps, p));
  return Math.log(q / (1 - q));
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const finite = (x) => typeof x === 'number' && Number.isFinite(x);

/** Root mean square of ln(c / o) of bars; null when empty. */
export function rmsLogReturn(bars) {
  let s = 0, n = 0;
  for (const b of bars) {
    if (!(b.o > 0 && b.c > 0)) continue;
    const r = Math.log(b.c / b.o);
    s += r * r;
    n++;
  }
  return n ? Math.sqrt(s / n) : null;
}

export function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Solves A x = b (A square, small) by Gaussian elimination with partial pivoting. */
export function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-12) return null;
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      if (!f) continue;
      for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
