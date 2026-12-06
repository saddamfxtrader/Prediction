/**
 * Pure statistics for tools/measure-sections.mjs (no network, no DOM), so they can be tested.
 *
 * A "series" is one candle's samples of a section, oldest first: numbers 0..100 (bull share)
 * or null (no data). A "lean" is 'bull' | 'bear' | 'even' | null, same dead-zone as the meter.
 */
import { LEAN_BAND } from '../src/engine/consensus.js';

const finite = (x) => x != null && Number.isFinite(x);
export const leanOf = (b) => (!finite(b) ? null : b >= 50 + LEAN_BAND ? 'bull' : b <= 50 - LEAN_BAND ? 'bear' : 'even');

/**
 * Bull ↔ bear switches per 10 minutes. 'even' and null are passed through without counting:
 * bull → even → bear is one switch, bull → even → bull is none.
 * stepSec: seconds between samples.
 */
export function flipRate(series, stepSec) {
  let flips = 0, last = null, seen = 0;
  for (const b of series) {
    const l = leanOf(b);
    if (l == null) continue;
    seen++;
    if (l === 'even') continue;
    if (last && l !== last) flips++;
    last = l;
  }
  const minutes = (seen * stepSec) / 60;
  return minutes > 0 ? (flips / minutes) * 10 : null;
}

/** Counts for P(lean at t+lag = lean at t | lean at t is bull or bear): { same, total }. */
export function persistenceCounts(series, lagSteps) {
  let same = 0, total = 0;
  for (let i = 0; i + lagSteps < series.length; i++) {
    const a = leanOf(series[i]);
    if (a !== 'bull' && a !== 'bear') continue;
    const b = leanOf(series[i + lagSteps]);
    if (b == null) continue;
    total++;
    if (a === b) same++;
  }
  return { same, total };
}

/** Sums for the noise ratio Var(x[t+lag] − x[t]) ÷ Var(x), pooled over candles. */
export function noiseSums(series, lagSteps) {
  const xs = series.filter(finite);
  let dn = 0, d2 = 0;
  for (let i = 0; i + lagSteps < series.length; i++) {
    if (finite(series[i]) && finite(series[i + lagSteps])) { dn++; d2 += (series[i + lagSteps] - series[i]) ** 2; }
  }
  return { n: xs.length, sum: xs.reduce((a, b) => a + b, 0), sum2: xs.reduce((a, b) => a + b * b, 0), dn, d2 };
}

export function noiseRatio(sums) {
  if (sums.n < 2 || !sums.dn) return null;
  const mean = sums.sum / sums.n;
  const v = sums.sum2 / sums.n - mean * mean;
  // the variance of a difference is up to 2 × Var(x): divide by 2 so pure noise ≈ 1, a still series = 0
  return v > 0 ? sums.d2 / sums.dn / (2 * v) : null;
}

/** Spearman rank correlation of paired samples (pairs with a missing value are skipped). */
export function spearman(a, b) {
  const pairs = a.map((x, i) => [x, b[i]]).filter(([x, y]) => finite(x) && finite(y));
  if (pairs.length < 3) return null;
  const rank = (vals) => {
    const idx = vals.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]);
    const r = new Array(vals.length);
    for (let i = 0; i < idx.length;) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; // average rank for ties
      i = j + 1;
    }
    return r;
  };
  const rx = rank(pairs.map((p) => p[0])), ry = rank(pairs.map((p) => p[1]));
  const n = rx.length, mx = (n + 1) / 2;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - mx); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - mx) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Solves A x = b (small dense, Gaussian elimination with pivoting). */
function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/**
 * Logistic regression y ~ 1 + X (Newton / IRLS, small ridge on the slopes).
 * X: rows of features, y: 0/1. Returns coefficients [intercept, ...slopes] or null.
 */
export function fitLogistic(X, y, ridge = 1e-3, iterations = 30) {
  const k = X[0].length + 1;
  let w = new Array(k).fill(0);
  for (let it = 0; it < iterations; it++) {
    const H = Array.from({ length: k }, () => new Array(k).fill(0));
    const g = new Array(k).fill(0);
    for (let i = 0; i < X.length; i++) {
      const x = [1, ...X[i]];
      const p = 1 / (1 + Math.exp(-x.reduce((a, v, j) => a + v * w[j], 0)));
      const s = Math.max(p * (1 - p), 1e-9);
      for (let a = 0; a < k; a++) {
        g[a] += (y[i] - p) * x[a];
        for (let b = 0; b < k; b++) H[a][b] += s * x[a] * x[b];
      }
    }
    for (let a = 1; a < k; a++) { g[a] -= ridge * w[a]; H[a][a] += ridge; }
    const step = solve(H, g);
    if (!step) return null;
    w = w.map((v, j) => v + step[j]);
    if (step.every((d) => Math.abs(d) < 1e-8)) break;
  }
  return w;
}

/** Mean log-loss (natural log) of a fitted model on X, y. */
export function logLoss(w, X, y) {
  let sum = 0;
  for (let i = 0; i < X.length; i++) {
    const z = w[0] + X[i].reduce((a, v, j) => a + v * w[j + 1], 0);
    const p = Math.min(1 - 1e-9, Math.max(1e-9, 1 / (1 + Math.exp(-z))));
    sum -= y[i] ? Math.log(p) : Math.log(1 - p);
  }
  return X.length ? sum / X.length : null;
}

/**
 * Incremental skill of a feature beyond z, walk-forward: fit on the first 70% of candles,
 * score on the last 30%. rows: [{ z, x, y }] in time order (x = section bull share − 50, ÷ 50).
 * Returns { base, withX, gain } log-losses; gain > 0 means the section adds information.
 */
export function incrementalSkill(rows) {
  const use = rows.filter((r) => finite(r.z) && finite(r.x) && (r.y === 0 || r.y === 1));
  const cut = Math.floor(use.length * 0.7);
  const train = use.slice(0, cut), testRows = use.slice(cut);
  if (train.length < 50 || testRows.length < 20) return null;
  const y = train.map((r) => r.y), yt = testRows.map((r) => r.y);
  const w0 = fitLogistic(train.map((r) => [r.z]), y);
  const w1 = fitLogistic(train.map((r) => [r.z, r.x]), y);
  if (!w0 || !w1) return null;
  const base = logLoss(w0, testRows.map((r) => [r.z]), yt);
  const withX = logLoss(w1, testRows.map((r) => [r.z, r.x]), yt);
  return { base, withX, gain: base - withX, n: testRows.length };
}

/**
 * Suggested weights: raw = max(0, skill gain) × persistence × uniqueness, where uniqueness
 * = 1 − the largest |correlation| with a section already ranked above it (greedy, by raw
 * skill × persistence). Normalised to whole numbers summing to 100, none above `cap`.
 * stats: { id: { gain, persistence } }, corr: { id: { id: ρ } }.
 * Sections with no usable measure (e.g. Liquidity without history) keep `fixed` weights.
 */
export function suggestWeights(stats, corr, { cap = 25, fixed = {} } = {}) {
  const ids = Object.keys(stats).filter((id) => !(id in fixed));
  const base = Object.fromEntries(ids.map((id) => [id,
    Math.max(0, stats[id].gain ?? 0) * (stats[id].persistence ?? 0)]));
  const order = [...ids].sort((a, b) => base[b] - base[a]);
  const raw = {};
  const done = [];
  for (const id of order) {
    const overlap = Math.max(0, ...done.map((o) => Math.abs(corr[id]?.[o] ?? 0)));
    raw[id] = base[id] * (1 - overlap);
    done.push(id);
  }
  const room = 100 - Object.values(fixed).reduce((a, b) => a + b, 0);
  let total = Object.values(raw).reduce((a, b) => a + b, 0);
  const out = { ...fixed };
  if (!(total > 0)) { for (const id of ids) out[id] = 0; return out; }
  // cap, then share what was cut among the uncapped ones. With only a few sections that
  // show skill the cap cannot hold (3 × 25 < 96), so it is raised just enough to reach 100.
  const live = ids.filter((id) => raw[id] > 0).length;
  cap = Math.max(cap, Math.ceil(room / live));
  let share = Object.fromEntries(ids.map((id) => [id, (raw[id] / total) * room]));
  for (let pass = 0; pass < 10; pass++) {
    const over = ids.filter((id) => share[id] > cap);
    if (!over.length) break;
    const extra = over.reduce((a, id) => a + share[id] - cap, 0);
    for (const id of over) share[id] = cap;
    const free = ids.filter((id) => share[id] < cap && share[id] > 0);
    total = free.reduce((a, id) => a + share[id], 0);
    if (!total) break;
    for (const id of free) share[id] += (share[id] / total) * extra;
  }
  // whole numbers, largest remainder
  const floor = Object.fromEntries(ids.map((id) => [id, Math.floor(share[id])]));
  let left = room - ids.reduce((a, id) => a + floor[id], 0);
  for (const id of [...ids].sort((a, b) => (share[b] - floor[b]) - (share[a] - floor[a]))) {
    if (left <= 0) break;
    if (floor[id] < cap) { floor[id]++; left--; }
  }
  return Object.assign(out, floor);
}

/** Deterministic pseudo-random numbers 0..1 (same seed = same report, run after run). */
export function seeded(seed = 1) {
  let s = Math.max(1, Math.floor(seed)) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * Mean of `values` with a 95% confidence interval from a circular block bootstrap.
 * values must be in time order: whole blocks of neighbouring candles are resampled
 * together, so calm and wild stretches of the market are not treated as independent
 * coin flips (which would make the interval too narrow). block: candles per block
 * (default ∛n). Returns { mean, lo, hi, n }, or null with fewer than 2 values.
 */
export function blockBootstrapCI(values, { reps = 2000, level = 0.95, block = null, seed = 1 } = {}) {
  const v = values.filter(finite);
  const n = v.length;
  if (n < 2) return null;
  const L = Math.max(1, Math.min(n, block ?? Math.round(Math.cbrt(n))));
  const rnd = seeded(seed);
  const means = new Float64Array(reps);
  for (let r = 0; r < reps; r++) {
    let sum = 0, k = 0;
    while (k < n) {
      const start = Math.floor(rnd() * n);
      for (let j = 0; j < L && k < n; j++, k++) sum += v[(start + j) % n];
    }
    means[r] = sum / n;
  }
  means.sort();
  const a = (1 - level) / 2;
  return {
    mean: v.reduce((x, y) => x + y, 0) / n,
    lo: means[Math.floor(a * (reps - 1))],
    hi: means[Math.ceil((1 - a) * (reps - 1))],
    n,
  };
}

/** Log-loss (natural log) of one prediction. */
function lossOf(w, x, y) {
  const z = w[0] + x.reduce((a, v, j) => a + v * w[j + 1], 0);
  const p = Math.min(1 - 1e-9, Math.max(1e-9, 1 / (1 + Math.exp(-z))));
  return y ? -Math.log(p) : -Math.log(1 - p);
}

/**
 * Does x tell anything about the close that z (price vs open, in sigmas) does not?
 * Walk-forward in time order, like trading: the candles are cut into `folds` blocks;
 * each block is predicted by models fitted only on the blocks before it (z alone, and
 * z + x). Every candle after the first block is scored once, on data it never saw.
 *   gain, lo, hi  mean log-loss gain of adding x, with its 95% interval (> 0 = helps)
 *   coef          slope of x in a fit on all candles: > 0 means a bullish x makes a green
 *                 close MORE likely than z alone says; < 0 means the opposite (x points
 *                 the wrong way)
 *   foldsAgree    share of the folds whose slope has the same sign as coef
 * rows: [{ z, x, y }] in time order. null when there are too few candles.
 */
export function walkForwardSkill(rows, { folds = 5, minTrain = 20, reps, seed } = {}) {
  const use = rows.filter((r) => finite(r.z) && finite(r.x) && (r.y === 0 || r.y === 1));
  const size = Math.floor(use.length / folds);
  if (size < minTrain) return null;
  const diffs = [], coefs = [];
  for (let f = 1; f < folds; f++) {
    const train = use.slice(0, f * size);
    const test = use.slice(f * size, f === folds - 1 ? use.length : (f + 1) * size);
    const y = train.map((r) => r.y);
    const w0 = fitLogistic(train.map((r) => [r.z]), y);
    const w1 = fitLogistic(train.map((r) => [r.z, r.x]), y);
    if (!w0 || !w1) continue;
    coefs.push(w1[2]);
    for (const r of test) diffs.push(lossOf(w0, [r.z], r.y) - lossOf(w1, [r.z, r.x], r.y));
  }
  const ci = blockBootstrapCI(diffs, { reps, seed });
  const all = fitLogistic(use.map((r) => [r.z, r.x]), use.map((r) => r.y));
  if (!ci || !all) return null;
  const coef = all[2];
  return {
    gain: ci.mean, lo: ci.lo, hi: ci.hi, n: ci.n, coef,
    foldsAgree: coefs.length ? coefs.filter((c) => Math.sign(c) === Math.sign(coef)).length / coefs.length : null,
  };
}

/**
 * Plain verdict of a walkForwardSkill() result:
 *   'helps'    the whole interval is above 0 and x points the right way
 *   'reversed' the whole interval is above 0 but x points the wrong way
 *   'hurts'    the whole interval is below 0 (adding x makes the forecast worse)
 *   'unproven' the interval includes 0 (cannot be told apart from luck)
 */
export function verdictOf(sk) {
  if (!sk || !finite(sk.lo) || !finite(sk.hi)) return null;
  if (sk.lo > 0) return sk.coef > 0 ? 'helps' : 'reversed';
  if (sk.hi < 0) return 'hurts';
  return 'unproven';
}

/**
 * The forward test: models fitted ONLY on the candles before a fixed date (train) predict
 * the candles after it (test), which nobody had seen when the date was set. Same measure as
 * walkForwardSkill (log-loss gain of adding x to z, 95% interval), but the direction (coef)
 * is the one learned before the date, so a later reversal shows as 'reversed' or 'hurts'.
 * null when there are fewer than minTest new candles (or too few to fit on).
 */
export function forwardSkill(train, test, { minTrain = 50, minTest = 30, reps, seed } = {}) {
  const ok = (r) => finite(r.z) && finite(r.x) && (r.y === 0 || r.y === 1);
  const fit = train.filter(ok), use = test.filter(ok);
  if (fit.length < minTrain || use.length < minTest) return null;
  const y = fit.map((r) => r.y);
  const w0 = fitLogistic(fit.map((r) => [r.z]), y);
  const w1 = fitLogistic(fit.map((r) => [r.z, r.x]), y);
  if (!w0 || !w1) return null;
  const ci = blockBootstrapCI(use.map((r) => lossOf(w0, [r.z], r.y) - lossOf(w1, [r.z, r.x], r.y)), { reps, seed });
  return ci && { gain: ci.mean, lo: ci.lo, hi: ci.hi, n: ci.n, coef: w1[2] };
}
