/*
 * The true trend, seen afterwards (data/plan.json "truth"): for scoring only, never an engine's input. Per size: a
 * ZigZag on ATR, and inside its swings the stretches that go nowhere are Sideways. Every candle: +1, −1 or 0.
 */
import { atrSeries } from '../../../src/analyzers/range.js';
import { VAL } from './candles.js';

/** The sizes (the centre of each, in candles): those asked for, and those the present engine measures (√2·4, √5·9, √10·14). */
export const SIZES = Object.freeze({ now3: 3, now7: 7, now12: 12, micro: 7, middle: 26, main: 110 });

/** ATRref: the median ATR(14) of the 200 candles up to each. */
export function atrRef(k) {
  const atr = atrSeries(Array.from({ length: k.n }, (_, i) => ({ h: k.h[i], l: k.l[i], c: k.c[i], o: k.o[i] })), 14), out = new Float64Array(k.n), w = [];
  const at = (x) => { let a = 0, b = w.length; while (a < b) { const m = (a + b) >> 1; if (w[m] < x) a = m + 1; else b = m; } return a; };
  for (let i = 0; i < k.n; i++) {
    const x = atr[i];
    if (Number.isFinite(x)) w.splice(at(x), 0, x);
    if (Number.isFinite(atr[i - 200])) w.splice(at(atr[i - 200]), 1);
    out[i] = w.length ? w[w.length >> 1] : NaN;
  }
  return out;
}

/** The ZigZag's turning candles: [{ i, dir (the way of the swing that starts there) }]. */
export function zigzag(k, ref, m, from = 20, to = k.n) {
  const { h, l } = k, P = [];
  let dir = 0, hi = from, lo = from;
  for (let i = from + 1; i < to; i++) {
    if (dir >= 0 && h[i] >= h[hi]) hi = i;
    else if (dir <= 0 && l[i] <= l[lo]) lo = i;
    else if (dir >= 0 && h[hi] - l[i] > m * ref[i]) { P.push({ i: hi, dir: -1 }); dir = -1; lo = i; }
    else if (dir <= 0 && h[i] - l[lo] > m * ref[i]) { P.push({ i: lo, dir: 1 }); dir = 1; hi = i; }
    if (!dir) { if (h[i] >= h[hi]) hi = i; if (l[i] <= l[lo]) lo = i; }
  }
  return P;
}
export const median = (a) => { const s = Float64Array.from(a).sort(); return s.length ? s[s.length >> 1] : NaN; };
const swings = (P) => P.slice(1).map((p, j) => p.i - P[j].i);

/** Per size: m (the ZigZag's ATRs) and unit (the market's typical close move of L candles, in ATRref·√L), from Train only. */
export function measureTruth(k, ref) {
  let end = k.t.findIndex((t) => t >= VAL);
  if (end < 0) end = k.n;
  return Object.fromEntries(Object.entries(SIZES).map(([id, L]) => {
    let a = 0.3, b = 40;
    for (let j = 0; j < 14; j++) { const m = Math.sqrt(a * b); if (median(swings(zigzag(k, ref, m, 20, end))) < L) a = m; else b = m; }
    const u = [];
    for (let i = 300; i < end - L; i += 3) u.push(Math.abs(k.c[i + L] - k.c[i]) / (ref[i] * Math.sqrt(L)));
    return [id, { L, m: +Math.sqrt(a * b).toFixed(2), unit: +median(u).toFixed(3) }];
  }));
}

/** The true side of every candle (Int8Array) and its trends [{ from, to, dir }] for one size. */
export function truthOf(k, ref, { L, m, unit }, limit = 1) {
  const P = zigzag(k, ref, m), side = new Int8Array(k.n), half = Math.max(1, Math.round(L / 2));
  for (let j = 0; j + 1 < P.length; j++) {
    const a = P[j].i, b = P[j + 1].i, d = P[j].dir, on = [];
    for (let i = a + 1; i <= b; i++) {
      const s = Math.max(a, i - half), e = Math.min(b, i + half);
      on.push(d * (k.c[e] - k.c[s]) >= limit * unit * ref[i] * Math.sqrt(e - s) ? 1 : 0);
    }
    for (const want of [0, 1]) { // short pauses, then short pushes
      for (let i = 0; i < on.length;) {
        let e = i;
        while (e < on.length && on[e] === on[i]) e++;
        if (on[i] === want && e - i < L / 2 && (want ? i > 0 || e < on.length : i > 0 && e < on.length)) on.fill(1 - want, i, e);
        i = e;
      }
    }
    on.forEach((x, q) => { side[a + 1 + q] = x ? d : 0; });
  }
  return { side, trends: runs(side), turns: P };
}

/** Stretches with one side: [{ from, to (its last candle), dir }]. */
export function runs(side, a = 0, b = side.length) {
  const out = [];
  for (let i = a; i < b;) { let e = i; while (e + 1 < b && side[e + 1] === side[i]) e++; if (side[i]) out.push({ from: i, to: e, dir: side[i] }); i = e + 1; }
  return out;
}
