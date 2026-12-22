/*
 * What a line can be measured from, for every candle and only from the candles up to it. All are signed (+ bullish) and
 * have about the same size at any length on candles without a trend (a sum over n candles is divided by √n), so one
 * limit means the same on every length and timeframe.
 */
const prefix = (x) => { const s = new Float64Array(x.length + 1); for (let i = 0; i < x.length; i++) s[i + 1] = s[i] + x[i]; return s; };

/** Wilder's movement of every candle: { tr, dm: (+DM) − (−DM), pdm, mdm }. */
export function wilder(k) {
  const tr = new Float64Array(k.n), pdm = new Float64Array(k.n), mdm = new Float64Array(k.n), dm = new Float64Array(k.n);
  for (let i = 1; i < k.n; i++) {
    const up = k.h[i] - k.h[i - 1], down = k.l[i - 1] - k.l[i], c = k.c[i - 1];
    tr[i] = Math.max(k.h[i] - k.l[i], Math.abs(k.h[i] - c), Math.abs(k.l[i] - c));
    if (up > down && up > 0) pdm[i] = up; else if (down > up && down > 0) mdm[i] = down;
    dm[i] = pdm[i] - mdm[i];
  }
  return { tr, pdm, mdm, dm };
}

/** The tools of one timeframe. */
export function tools(k, ref) {
  const w = wilder(k), step = new Float64Array(k.n);
  for (let i = 1; i < k.n; i++) step[i] = Math.abs(k.c[i] - k.c[i - 1]);
  return { k, ref, ...w, sDM: prefix(w.dm), sP: prefix(w.pdm), sM: prefix(w.mdm), sTR: prefix(w.tr), sPath: prefix(step), sC: prefix(k.c), sIC: prefix(Float64Array.from(k.c, (c, i) => i * c)), sCC: null, step };
}
const map = (n, from, f) => { const v = new Float64Array(n); for (let i = Math.max(1, from); i < n; i++) v[i] = f(i); return v; };

/** DI over a window: (Σ+DM − Σ−DM) / ΣTR of the last n candles, × √n: ADX's own direction, all candles alike. */
export const di = (T, n) => map(T.k.n, n + 1, (i) => ((T.sDM[i + 1] - T.sDM[i + 1 - n]) / (T.sTR[i + 1] - T.sTR[i + 1 - n] || 1)) * Math.sqrt(n));
/** DI with Wilder's own smoothing (of length n): old candles fade out instead of dropping out of a window. */
export function diSmooth(T, n) {
  const a = 1 / ((n + 1) / 2), v = new Float64Array(T.k.n); let d = 0, t = T.tr[1] || 1;
  for (let i = 1; i < T.k.n; i++) { d += a * (T.dm[i] - d); t += a * (T.tr[i] - t); v[i] = (d / (t || 1)) * Math.sqrt(n); }
  return v;
}
/** The net close move of n candles in ATRref·√n. */
export const move = (T, n) => map(T.k.n, n + 1, (i) => (T.k.c[i] - T.k.c[i - n]) / (T.ref[i] * Math.sqrt(n)) || 0);
/** EMA(n)'s slope. */
export function ema(T, n) {
  const a = 2 / (n + 1), v = new Float64Array(T.k.n); let e = T.k.c[0];
  for (let i = 1; i < T.k.n; i++) { const x = e + a * (T.k.c[i] - e); v[i] = ((x - e) / T.ref[i]) * Math.sqrt(n) || 0; e = x; }
  return v;
}
/** Regression line through the last n closes: { slope (its move over n candles in ATRref·√n), t (its t-value ÷ √n), r2 }. */
export function regression(T, n) {
  const N = T.k.n, slope = new Float64Array(N), t = new Float64Array(N), r2 = new Float64Array(N), mx = (n - 1) / 2, sxx = (n * (n * n - 1)) / 12, c = T.k.c;
  let base = 0, sq = prefix(Float64Array.from(c, (x) => (x - c[0]) ** 2));
  const s1 = prefix(Float64Array.from(c, (x) => x - c[0])), s2 = prefix(Float64Array.from(c, (x, i) => i * (x - c[0])));
  for (let i = n; i < N; i++) {
    base = i - n + 1;
    const sy = s1[i + 1] - s1[base], sxy = s2[i + 1] - s2[base] - base * sy - mx * sy, syy = Math.max(1e-9, sq[i + 1] - sq[base] - (sy * sy) / n), b = sxy / sxx, R = Math.min(0.9999, (sxy * sxy) / (sxx * syy));
    slope[i] = ((b * n) / (T.ref[i] * Math.sqrt(n))) || 0; r2[i] = R; t[i] = Math.sign(b) * Math.sqrt(((n - 2) * R) / (1 - R)) / Math.sqrt(n);
  }
  return { slope, t, r2 };
}
/** Kaufman's efficiency ratio of n candles (0 … 1). */
export const er = (T, n) => map(T.k.n, n + 1, (i) => Math.abs(T.k.c[i] - T.k.c[i - n]) / (T.sPath[i + 1] - T.sPath[i + 1 - n] || 1));
/** KAMA's slope: an average that goes fast when the way is straight. */
export function kama(T, n) {
  const e = er(T, n), v = new Float64Array(T.k.n), fast = 2 / (n / 5 + 1), slow = 2 / (n * 3 + 1); let a = T.k.c[0];
  for (let i = 1; i < T.k.n; i++) { const s = (e[i] * (fast - slow) + slow) ** 2 * (1 / fast) , x = a + Math.min(1, s) * (T.k.c[i] - a); v[i] = ((x - a) / T.ref[i]) * Math.sqrt(n) || 0; a = x; }
  return v;
}
/** Ehlers' SuperSmoother (n) and its slope: less lag for the same calm than an EMA. */
export function superSmoother(T, n) {
  const a = Math.exp((-1.414 * Math.PI) / n), b = 2 * a * Math.cos((1.414 * Math.PI) / n), c2 = b, c3 = -a * a, c1 = 1 - c2 - c3, v = new Float64Array(T.k.n), c = T.k.c; let s1 = c[0], s2 = c[0];
  for (let i = 1; i < T.k.n; i++) { const s = (c1 * (c[i] + c[i - 1])) / 2 + c2 * s1 + c3 * s2; v[i] = ((s - s1) / T.ref[i]) * Math.sqrt(n) || 0; s2 = s1; s1 = s; }
  return v;
}
/** The mean of a measure over several lengths. */
export function mean(list) { const v = new Float64Array(list[0].length); for (const x of list) for (let i = 0; i < v.length; i++) v[i] += x[i] / list.length; return v; }

/** Its spread on candles without a trend (the twin's, over Train): the unit "one ordinary noise". */
export function spread(v, a, b) { let s = 0; for (let i = a; i < b; i++) s += v[i] * v[i]; return Math.sqrt(s / (b - a)); }

/**
 * Evidence added up candle by candle (a hidden Markov filter): how likely the market is now rising, going nowhere or
 * falling, from every close move so far; strong moves turn it quickly, weak ones slowly. o: { drift (a trend's mean move
 * a candle, ATRref), spread (a candle's), stay (candles a trend lasts), flat (candles sideways lasts), over (share of
 * trends that end in sideways) }. → P(rising) − P(falling), −1 … 1; calm: P(nowhere) is put there when given.
 */
export function filter(T, o, calm = null) {
  const n = T.k.n, v = new Float64Array(n), c = T.k.c, g = o.drift / o.spread ** 2, h = o.drift ** 2 / (2 * o.spread ** 2), a = 1 / o.stay, b = 1 / o.flat;
  let up = 1 / 3, no = 1 / 3, dn = 1 / 3;
  for (let i = 1; i < n; i++) {
    const x = Math.max(-4 * o.spread, Math.min(4 * o.spread, (c[i] - c[i - 1]) / T.ref[i] || 0));
    const u0 = up * (1 - a) + (no * b) / 2 + dn * a * (1 - o.over), d0 = dn * (1 - a) + (no * b) / 2 + up * a * (1 - o.over), n0 = no * (1 - b) + (up + dn) * a * o.over;
    const u = u0 * Math.exp(g * x - h), d = d0 * Math.exp(-g * x - h), s = u + d + n0;
    up = u / s; dn = d / s; no = n0 / s; v[i] = up - dn; if (calm) calm[i] = no;
  }
  return v;
}
/** What the filter needs, read from the true trend on Train. */
export function filterFrom(T, truth, a, b) {
  let up = 0, n = 0, runs = 0, flat = 0, flats = 0, over = 0, sq = 0;
  for (let i = a + 1; i < b; i++) { const x = (T.k.c[i] - T.k.c[i - 1]) / T.ref[i], t = truth[i]; sq += Math.min(16, x * x); if (t) { up += t * x; n++; if (truth[i + 1] !== t) { runs++; if (!truth[i + 1]) over++; } } else { flat++; if (truth[i + 1]) flats++; } }
  return { drift: up / n, spread: Math.sqrt(sq / (b - a)), stay: n / runs, flat: flat / flats, over: over / runs };
}
