import { PREDICT } from '../config.js';
import { sigmoid, solve, finite } from './math.js';

/**
 * The probability model: logistic regression on top of the Brownian base.
 *   logit P(Up) = b + Σ w_k x_k,   x_0 = logit(Φ(z)) (the base)
 * The BASE model is w = [1, 0, 0, …], b = 0: exactly Φ(z). Every fitted model is pulled
 * towards it (ridge penalty on w − base), so with little or no signal in the data the fit
 * stays at the base instead of inventing an edge.
 */
export const baseParams = (P = PREDICT) => ({
  kind: 'base',
  features: [...P.features],
  w: P.features.map((name) => (name === 'base' ? 1 : 0)),
  b: 0,
});

/** P(Up) for a feature vector. Returns { p, logit, parts } (parts = each feature's contribution in logit units). */
export function predict(x, params) {
  let s = params.b;
  const parts = {};
  params.w.forEach((w, k) => {
    const c = w * x[k];
    parts[params.features[k]] = c;
    s += c;
  });
  return { p: sigmoid(s), logit: s, parts };
}

/** Is a stored params object usable with the current feature list? */
export function validParams(params, P = PREDICT) {
  return Boolean(params) && Array.isArray(params.w) && params.w.length === P.features.length
    && params.features?.join() === P.features.join() && params.w.every(finite) && finite(params.b);
}

/**
 * Fits b and w by Newton's method (IRLS) on rows { x, y }, minimising
 *   −Σ log-likelihood + ridge × (‖w − w0‖² + b²)   (w0 = the base model).
 * The intercept is penalised too: a 5-minute BTC candle has no drift worth betting on, so a
 * constant lean to Up or Down must be earned by a lot of data, not by one trending month.
 * ridge defaults to P.ridgePerCandle × (number of candles): every candle gives ~5 rows that
 * share ONE outcome, so the penalty must grow with the candles, not with the rows.
 * Returns params, or the base when the system cannot be solved.
 */
export function fitLogistic(rows, { P = PREDICT, ridge = null, iterations = 25 } = {}) {
  if (ridge == null) ridge = Math.max(1, P.ridgePerCandle * new Set(rows.map((r) => r.t)).size);
  const d = P.features.length;
  const w0 = baseParams(P).w;
  let beta = [0, ...w0]; // [b, w…]
  for (let it = 0; it < iterations; it++) {
    const g = new Array(d + 1).fill(0);
    const H = Array.from({ length: d + 1 }, () => new Array(d + 1).fill(0));
    for (const r of rows) {
      const z = [1, ...r.x];
      let s = 0;
      for (let k = 0; k <= d; k++) s += beta[k] * z[k];
      const p = sigmoid(s);
      const e = p - r.y, v = Math.max(1e-9, p * (1 - p));
      for (let k = 0; k <= d; k++) {
        g[k] += e * z[k];
        for (let l = k; l <= d; l++) H[k][l] += v * z[k] * z[l];
      }
    }
    for (let k = 0; k <= d; k++) for (let l = 0; l < k; l++) H[k][l] = H[l][k];
    for (let k = 1; k <= d; k++) { g[k] += 2 * ridge * (beta[k] - w0[k - 1]); H[k][k] += 2 * ridge; }
    g[0] += 2 * ridge * beta[0];
    H[0][0] += 2 * ridge;
    if (!P.fitIntercept) { // the constant stays 0: no permanent lean to Up or Down
      g[0] = 0;
      for (let k = 0; k <= d; k++) { H[0][k] = 0; H[k][0] = 0; }
      H[0][0] = 1;
    }
    const step = solve(H, g);
    if (!step) return baseParams(P);
    let max = 0;
    for (let k = 0; k <= d; k++) { beta[k] -= step[k]; max = Math.max(max, Math.abs(step[k])); }
    if (max < 1e-7) break;
  }
  if (!beta.every(finite)) return baseParams(P);
  return { kind: 'fitted', features: [...P.features], b: beta[0], w: beta.slice(1) };
}
