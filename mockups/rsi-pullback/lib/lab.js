/*
 * The bench of the RSI pullback research. Every rule is the same three gates (data/plan.json) plus its own evidence, so all of them are
 * read from one table: every close that could be an entry (a pullback against a remembered agreement is there, the candle closes in
 * the agreement's direction and not beyond X), with every measure of it. A rule is a test of a row; its entry is the first row of a setup that passes.
 * SELL is BUY upside down: prices change their sign and RSI becomes 100 − RSI, so there is one set of rules.
 */
import { kept } from './candles.js';

export const DAY = 86_400_000;
export const SPLIT = { warm: Date.UTC(2021, 0, 13), check: Date.UTC(2025, 11, 1), end: Date.UTC(2026, 5, 1) };
const mirror = (x) => { const y = new Float64Array(x.length); for (let i = 0; i < y.length; i++) y[i] = -x[i]; return y; };
const flip = (x) => { const y = new Float64Array(x.length); for (let i = 0; i < y.length; i++) y[i] = 100 - x[i]; return y; };

/** The share (0 … 100) of the last `n` values that are smaller, at every place. */
function percentile(x, n) {
  const out = new Float64Array(x.length).fill(NaN), sorted = [], at = (v) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; } return lo; };
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i])) continue;
    if (sorted.length >= n) sorted.splice(at(x[i - n]), 1);
    const p = at(x[i]); out[i] = sorted.length >= n / 2 ? (100 * p) / sorted.length : NaN; sorted.splice(p, 0, x[i]);
  }
  return out;
}
function rsi(x, n) { // Wilder's, as the app's rsiSeries, over any column
  const out = new Float64Array(x.length).fill(NaN); let g = 0, l = 0;
  for (let i = 1; i < x.length; i++) { const d = x[i] - x[i - 1], u = Math.max(0, d), w = Math.max(0, -d); if (i <= n) { g += u / n; l += w / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; } if (i >= n) out[i] = g + l > 0 ? (100 * g) / (g + l) : 50; }
  return out;
}
function laguerre(c, g) {
  const out = new Float64Array(c.length); let a = c[0], b = a, d = a, e = a;
  for (let i = 0; i < c.length; i++) { const a0 = a, b0 = b, d0 = d; a = (1 - g) * c[i] + g * a; b = -g * a + a0 + g * b; d = -g * b + b0 + g * d; e = -g * d + d0 + g * e;
    const s = [a - b, b - d, d - e]; let u = 0, w = 0; for (const x of s) if (x > 0) u += x; else w -= x; out[i] = u + w > 0 ? u / (u + w) : 0.5; }
  return out;
}
function smoother(x, n) { // Ehlers' two-pole super smoother
  const a = Math.exp((-Math.SQRT2 * Math.PI) / n), b = 2 * a * Math.cos((Math.SQRT2 * Math.PI) / n), c3 = -a * a, c1 = 1 - b - c3, out = new Float64Array(x.length); let p = 50, q = 50, was = 50;
  for (let i = 0; i < x.length; i++) { const v = Number.isFinite(x[i]) ? x[i] : 50, y = (c1 * (v + was)) / 2 + b * p + c3 * q; q = p; p = y; was = v; out[i] = y; }
  return out;
}
function connors(c, r3) {
  const n = c.length, streak = new Float64Array(n), ret = new Float64Array(n), out = new Float64Array(n);
  for (let i = 1; i < n; i++) { const d = Math.sign(c[i] - c[i - 1]); streak[i] = !d ? 0 : Math.sign(streak[i - 1]) === d ? streak[i - 1] + d : d; ret[i] = c[i] / c[i - 1] - 1; }
  const s = rsi(streak, 2), p = percentile(ret, 100);
  for (let i = 0; i < n; i++) out[i] = (r3[i] + s[i] + p[i]) / 3;
  return out;
}

/** The market as direction d sees it: columns, going up is always "with d". */
export function view(set, d) {
  const s = kept(`${set}-state`), a = kept(`${set}-after`), up = d > 0, V = { n: s.n, d, t: s.t, atr: s.atr, ref: s.ref };
  Object.assign(V, up ? { o: s.o, h: s.h, l: s.l, c: s.c } : { o: mirror(s.o), h: mirror(s.l), l: mirror(s.h), c: mirror(s.c) });
  for (const k of ['side', 'E', 'I', 'main', 'mid', 'mic', 'm15', 'v', 'hv']) V[k] = up ? s[k] : mirror(s[k]);
  for (const k of ['r3', 'r7', 'r14', 'k', 'd', 'h7', 'h14', 'q3', 'q7', 'q14']) V[k === 'd' ? 'kd' : k] = up ? s[k] : flip(s[k]);
  for (const k of ['sure', 'confirmed', 'phase', 'why']) V[k] = s[k];
  V.p3 = percentile(V.r3, 500); V.p7 = percentile(V.r7, 500); V.p14 = percentile(V.r14, 500);
  for (const g of [5, 6, 7, 8]) V[`g${g}`] = laguerre(up ? s.c : s.c, g / 10);
  if (!up) for (const g of [5, 6, 7, 8]) V[`g${g}`] = V[`g${g}`].map((x) => 1 - x);
  V.s7 = smoother(V.r7, 6); V.s14 = smoother(V.r14, 6);
  V.crsi = connors(V.c, V.r3);
  { const m = (V.mean = new Float64Array(s.n)); let sum = 0; for (let i = 0; i < s.n; i++) { m[i] = sum / Math.min(144, i); if (Number.isFinite(s.atr[i])) sum += s.atr[i]; if (i >= 144 && Number.isFinite(s.atr[i - 144])) sum -= s.atr[i - 144]; } } // mean ATR of the 12 hours before
  V.win = up ? a.up : a.dn; V.far = up ? a.fup : a.fdn;
  for (const m of [3, 6, 12]) { V[`m${m}`] = up ? a[`m${m}`] : mirror(a[`m${m}`]); V[`hi${m}`] = up ? a[`hi${m}`] : mirror(a[`lo${m}`]); V[`lo${m}`] = up ? a[`lo${m}`] : mirror(a[`hi${m}`]); }
  return V;
}

export const FIELDS = ['i', 'setup', 'x', 'depth', 'bars', 'since', 'late', 'leg', 'back', 'speed', 'body', 'cpos', 'over', 'tries', 'reds',
  'min3', 'min7', 'min14', 'cum3', 'r3', 'r7', 'r14', 'top7', 'top14', 'd3', 'd7', 'a7', 'd14', 'pc3', 'pc7', 'pc14', 'crsi', 'kmin', 'hook', 'g5', 'g6', 'g7', 'g8', 'g5n', 'g6n', 'g7n', 'g8n', 's7', 's14', 's7up', 's14up',
  'f3', 'f7', 'f14', 'hid3', 'hid7', 'hid14', 'reg3', 'reg7', 'reg14', 'h7', 'h14', 'q3', 'q7', 'q14', 'calm', 'hit', 'best', 'nth', 'age', 'vol', 'imp', 'impx', 'waits', 'strict', 'inner', 'wait', 'sure', 'confirmed', 'm15', 'win', 'far', 'gross', 'm3', 'm6', 'm12', 'hi3', 'hi6', 'hi12', 'lo3', 'lo6', 'lo12', 't', 'd'];

/**
 * Every possible entry of view V. deep / long: a pullback deeper (ATR) or older (candles) than this cancels the setup; fresh: after such a
 * cancel the two engines must first stop agreeing (else the next agreeing close starts a new context); need: 'E' (card = E) or 'EI' (the inner structure too) starts a context.
 */
export function possible(V, { deep = 4, long = 24, fresh = false, need = 'E' } = {}) {
  const rows = [], agree = (i) => V.side[i] === 1 && V.E[i] === 1 && (need === 'E' || V.I[i] === 1);
  let on = false, lock = false, x = -1, start = 0, nth = 0, low = 0, lowAt = 0, tries = 0, reds = 0, waits = 0, prevLow = null, setup = 0;
  let mn, first = null; const lows = [];
  const swingLow = (j) => V.l[j] < V.l[j - 1] && V.l[j] < V.l[j - 2] && V.l[j] <= V.l[j + 1] && V.l[j] <= V.l[j + 2];
  const top = (i) => { // a new X at candle i
    x = i; setup++; low = Infinity; lowAt = i; tries = 0; reds = 0; waits = 0; first = null; lows.length = 0;
    mn = { r3: 100, r7: 100, r14: 100, cum: 100, p3: 100, p7: 100, p14: 100, crsi: 100, k: 100, g5: 1, g6: 1, g7: 1, g8: 1, s7: 100, s14: 100, hit: 0, range: 0 };
    for (const p of [3, 7, 14]) mn[`w${p}`] = { low: Infinity, peak: -Infinity, low2: Infinity, done: 0 };
  };
  for (let i = 1000; i < V.n; i++) {
    const A = V.atr[i], ok = agree(i);
    if (lock && !ok) lock = false;
    if (!on) { if (ok && !lock) { on = true; start = i; nth = 0; top(i); } continue; }
    if (V.E[i] !== 1 || V.side[i] === -1) { on = false; continue; }
    const before = V.h[x];
    // the pullback up to this candle, measured from the X before it
    low = V.l[i] < low ? (lowAt = i, V.l[i]) : low;
    if (V.c[i] > V.h[i - 1]) tries++;
    if (V.c[i] < V.o[i]) { reds++; mn.hit = Math.max(mn.hit, (V.o[i] - V.c[i]) / A); }
    if (V.side[i] !== 1) waits++;
    mn.range += (V.h[i] - V.l[i]) / A;
    for (const p of [3, 7, 14]) { const r = V[`r${p}`][i]; if (r < mn[`r${p}`]) { mn[`r${p}`] = r; }
      const w = mn[`w${p}`]; w.now = 0; // Wilder's failure swing: low, bounce, higher low, over the bounce
      if (r < w.low) { w.low = r; w.peak = -Infinity; w.low2 = Infinity; } else if (w.low2 === Infinity ? r > w.peak : false) w.peak = r; else if (w.peak - r >= 4 || w.low2 < Infinity) { w.low2 = Math.min(w.low2, r); if (r > w.peak) { w.now = w.peak - w.low; w.low = w.low2; w.peak = r; w.low2 = Infinity; } } }
    mn.cum = Math.min(mn.cum, (V.r3[i] + V.r3[i - 1]) / 2); mn.k = Math.min(mn.k, V.k[i]); mn.crsi = Math.min(mn.crsi, V.crsi[i]); mn.s7 = Math.min(mn.s7, V.s7[i]); mn.s14 = Math.min(mn.s14, V.s14[i]);
    for (const p of ['p3', 'p7', 'p14', 'g5', 'g6', 'g7', 'g8']) mn[p] = Math.min(mn[p], V[p][i]);
    if (i - 2 > x && swingLow(i - 2)) lows.push(i - 2);
    const depth = (before - low) / A, n = i - x;
    if (depth > deep || n > long) { on = false; lock = fresh; continue; }
    if (V.c[i] > V.o[i] && V.c[i] <= before && depth >= 0.5) {
      let legLow = Infinity, legRange = 0; for (let j = Math.max(1, x - 24); j <= x; j++) legLow = Math.min(legLow, V.l[j]); for (let j = x - 9; j <= x; j++) legRange += (V.h[j] - V.l[j]) / (10 * A);
      let best = 1; while (best < 200 && V.h[x - best] <= before) best++;
      // the swing low before X, for a hidden divergence with d
      let pl = -1; for (let j = x - 1; j > x - 40 && j > 5; j--) if (swingLow(j)) { pl = j; break; }
      const near = (r, j) => Math.min(r[j - 1], r[j], j + 1 <= i ? r[j + 1] : 100), row = {};
      for (const [p, e] of [[3, 5], [7, 3], [14, 2]]) { const r = V[`r${p}`]; row[`hid${p}`] = pl > 0 && low > V.l[pl] + 0.1 * A && near(r, lowAt) < near(r, pl) - e ? 1 : 0;
        const q = lows.filter((j) => j < lowAt - 2).at(-1); row[`reg${p}`] = q && low < V.l[q] - 0.1 * A && near(r, lowAt) > near(r, q) + e ? 1 : 0; }
      Object.assign(row, { i, setup, x, depth, bars: n, since: i - lowAt, late: (V.c[i] - low) / A, leg: (before - legLow) / A, back: (before - low) / Math.max(1e-9, before - legLow), speed: depth / n, body: (V.c[i] - V.o[i]) / A,
        cpos: (V.c[i] - V.l[i]) / Math.max(1e-9, V.h[i] - V.l[i]), over: V.c[i] > V.h[i - 1] ? 1 : 0, tries, reds, min3: mn.r3, min7: mn.r7, min14: mn.r14, cum3: mn.cum, r3: V.r3[i], r7: V.r7[i], r14: V.r14[i],
        top7: Math.max(V.r7[x], V.r7[x - 1], V.r7[x - 2]), top14: Math.max(V.r14[x], V.r14[x - 1], V.r14[x - 2]), d3: V.r3[i] - V.r3[i - 1], d7: V.r7[i] - V.r7[i - 1], a7: V.r7[i] - 2 * V.r7[i - 1] + V.r7[i - 2], d14: V.r14[i] - V.r14[i - 1],
        pc3: mn.p3, pc7: mn.p7, pc14: mn.p14, crsi: mn.crsi, kmin: mn.k, hook: V.k[i] > V.kd[i] ? 1 : 0, g5: mn.g5, g6: mn.g6, g7: mn.g7, g8: mn.g8, g5n: V.g5[i], g6n: V.g6[i], g7n: V.g7[i], g8n: V.g8[i],
        s7: mn.s7, s14: mn.s14, s7up: V.s7[i] > V.s7[i - 1] ? 1 : 0, s14up: V.s14[i] > V.s14[i - 1] ? 1 : 0, f3: mn.w3.now, f7: mn.w7.now, f14: mn.w14.now, h7: V.h7[i], h14: V.h14[i], q3: V.q3[i], q7: V.q7[i], q14: V.q14[i],
        calm: mn.range / n / Math.max(1e-9, legRange), hit: mn.hit, best, nth, age: i - start, vol: A / V.atr[Math.max(0, i - 48)], imp: A / V.mean[i], impx: V.atr[x] / V.mean[x], waits, strict: V.side[i] === 1 ? 1 : 0, inner: V.I[i] === 1 ? 1 : 0, wait: V.side[i] === 0 ? 1 : 0,
        sure: V.sure[i], confirmed: V.confirmed[i], m15: V.m15[i], win: V.win[i], far: V.far[i], gross: V.win[i] || V.m6[i], t: V.t[i], d: V.d });
      for (const m of [3, 6, 12]) { row[`m${m}`] = V[`m${m}`][i]; row[`hi${m}`] = V[`hi${m}`][i]; row[`lo${m}`] = V[`lo${m}`][i]; }
      rows.push(row);
    }
    if (V.h[i] > before) { if (n > 2) nth++; top(i); }
  }
  return rows;
}
/** Rows of both directions as one table of columns, oldest first; setups numbered through. */
export function table(views, opt) {
  const all = views.flatMap((V, q) => possible(V, opt).map((r) => ({ ...r, setup: 2 * r.setup + q }))).filter((r) => r.t >= SPLIT.warm || r.t < Date.UTC(2020, 11, 31)).sort((a, b) => a.t - b.t || b.d - a.d), T = { n: all.length };
  for (const k of FIELDS) { const y = (T[k] = new Float64Array(all.length)); for (let i = 0; i < y.length; i++) y[i] = all[i][k]; }
  return T;
}
/** The entries of a rule: the first row of each setup that passes; gate: 'strict' (the card agrees at the entry) or 'wait' (or it only waits). */
export function entries(T, test, gate = 'strict') {
  const used = new Set(), out = [];
  for (let i = 0; i < T.n; i++) { if (gate === 'strict' ? !T.strict[i] : false) continue; if (used.has(T.setup[i]) || !test(i, T)) continue; used.add(T.setup[i]); if (!Number.isNaN(T.win[i])) out.push(i); }
  return out;
}
