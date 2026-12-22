/* Scores one line of sides (+1, −1, 0 a candle) against the true trend of one size: the measures of data/plan.json. */
import { median, runs } from './truth.js';
import { VAL, GAP, rng } from './candles.js';

export const pct = (a, b) => (b ? +((100 * a) / b).toFixed(1) : null);
const med = (a) => (a.length ? +median(a).toFixed(2) : null);

/** The scored candles: { all, train, val } as [from, to) lists. */
export function parts(k) {
  let v = k.t.findIndex((t) => t >= VAL);
  if (v < 0) v = k.n;
  return { train: [[GAP, v]], val: [[v + GAP, k.n]], all: [[GAP, v], [v + GAP, k.n]] };
}
const each = (ranges, f) => { for (const [a, b] of ranges) for (let i = a; i < b; i++) f(i); };

/** Counts candle by candle: rows: truth trend with it, against it, without a side; flat: truth sideways, with and without a side. */
export function counts(side, truth, ranges, use = null) {
  const c = { right: 0, wrong: 0, blind: 0, fake: 0, flat: 0 };
  each(ranges, (i) => {
    if (use && !use[i]) return;
    const s = side[i], t = truth[i];
    if (t) { if (s === t) c.right++; else if (s) c.wrong++; else c.blind++; } else if (s) c.fake++; else c.flat++;
  });
  return c;
}
export function shares(c) {
  const t = c.right + c.wrong + c.blind, f = c.fake + c.flat;
  // balanced: the mean of the share right in trends and the share right in sideways (33 / 50 … chance is lower)
  return { right: pct(c.right, t), wrong: pct(c.wrong, t), blind: pct(c.blind, t), false: pct(c.fake, f), balanced: +((50 * c.right) / t + (50 * c.flat) / f).toFixed(1), trendShare: pct(t, t + f) };
}

/** 95 % range of a share over weeks drawn again and again (a week stays whole). f(range) → [part, whole]. */
export function boot(k, ranges, f, times = 400) {
  const W = [], r = rng(11), step = Math.round(604_800_000 / (k.t[1] - k.t[0]));
  for (const [a, b] of ranges) for (let i = a; i + step <= b; i += step) W.push(f([[i, i + step]]));
  const v = [];
  for (let j = 0; j < times; j++) { let p = 0, q = 0; for (let x = 0; x < W.length; x++) { const w = W[Math.floor(r() * W.length)]; p += w[0]; q += w[1]; } v.push((100 * p) / q); }
  v.sort((a, b) => a - b);
  return [+v[Math.floor(0.025 * times)].toFixed(1), +v[Math.floor(0.975 * times)].toFixed(1)];
}

/** Trend by trend: how late it is caught, how often it is lost inside, how late it is let go. */
export function timing(side, trends, k, ranges) {
  const late = [], gone = [], missed = [], breaks = [], held = [], endLate = [], early = [], inside = (r) => ranges.some(([a, b]) => r.from >= a && r.to < b);
  for (const r of trends) {
    if (!inside(r)) continue;
    let i = r.from, lost = 0, on = 0;
    while (i <= r.to && side[i] !== r.dir) i++;
    missed.push(i > r.to ? 1 : 0);
    if (i > r.to) continue;
    const p0 = k.c[r.from - 1], p1 = k.c[r.to];
    late.push(i - r.from);
    gone.push(Math.min(100, Math.max(0, (100 * (k.c[i] - p0)) / (p1 - p0 || 1))));
    for (let j = i; j <= r.to; j++) { if (side[j] === r.dir) on++; else if (side[j - 1] === r.dir) lost++; }
    breaks.push(lost); held.push((100 * on) / (r.to - i + 1));
    if (side[r.to] === r.dir) { let j = r.to + 1; while (j < k.n && side[j] === r.dir) j++; endLate.push(j - 1 - r.to); } else { let j = r.to; while (side[j] !== r.dir) j--; early.push(r.to - j); }
  }
  const mean = (a) => (a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(2) : null);
  return { trends: missed.length, missed: pct(missed.reduce((s, x) => s + x, 0), missed.length), late: med(late), lateMean: mean(late), gone: med(gone), goneMean: mean(gone),
    breaksPerTrend: mean(breaks), unbroken: pct(breaks.filter((x) => !x).length, breaks.length), held: mean(held),
    endedOn: pct(endLate.length, breaks.length), endLate: med(endLate), leftEarlyBy: med(early) };
}

/** The line itself: how long a side lasts, how often one starts. */
export function stability(side, ranges) {
  let starts = 0, flip = 0, short = 0, back = 0, n = 0, on = 0;
  const len = [];
  for (const [a, b] of ranges) {
    const R = runs(side, a, b);
    n += b - a;
    R.forEach((r, j) => {
      const L = r.to - r.from + 1, p = R[j - 1];
      starts++; on += L; len.push(L);
      if (L <= 3) short++;
      if (p && p.to + 1 === r.from) flip++;
      if (p && p.dir === r.dir && r.from - p.to - 1 <= 3) back++;
    });
  }
  return { per100: +((100 * starts) / n).toFixed(1), sided: pct(on, n), lasts: med(len), whipsaw: pct(short, starts), back: pct(back, starts), flip: pct(flip, starts) };
}

/** After a side starts: the close move its way over L candles, in ATRref; against random candles with a random side. */
export function after(side, k, ref, L, ranges) {
  const x = [], y = [], r = rng(5);
  for (const [a, b] of ranges) for (const q of runs(side, a, b)) {
    if (q.from + L >= b) continue;
    x.push((q.dir * (k.c[q.from + L] - k.c[q.from])) / ref[q.from]);
    const i = a + Math.floor(r() * (b - a - L));
    y.push(((r() < 0.5 ? 1 : -1) * (k.c[i + L] - k.c[i])) / ref[i]);
  }
  const sum = (v) => { const m = v.reduce((s, q) => s + q, 0) / v.length, sd = Math.sqrt(v.reduce((s, q) => s + (q - m) ** 2, 0) / v.length); return { mean: +m.toFixed(3), plusMinus: +((1.96 * sd) / Math.sqrt(v.length)).toFixed(3), itsWay: pct(v.filter((q) => q > 0).length, v.length), n: v.length }; };
  return { L, engine: sum(x), random: sum(y) };
}

/** The same runs, each with a random side (never two touching ones alike in a way that joins them: a joined one is fine, it is rare). */
export function randomSides(side, seed = 3) {
  const r = rng(seed), out = new Int8Array(side.length);
  for (const q of runs(side)) out.fill(r() < 0.5 ? 1 : -1, q.from, q.to + 1);
  return out;
}

/** Sides of a number line: ±1 from `limit` on. */
export const sidesOf = (v, limit) => Int8Array.from(v, (x) => (x >= limit ? 1 : x <= -limit ? -1 : 0));

/** EMA(L)'s slope a candle, in ATRref. */
export function emaSlope(k, ref, L) {
  const out = new Float64Array(k.n), a = 2 / (L + 1);
  let e = k.c[0];
  for (let i = 1; i < k.n; i++) { const x = e + a * (k.c[i] - e); out[i] = ref[i] > 0 ? (x - e) / ref[i] : 0; e = x; }
  return out;
}
/** The limit at which the line shows a side in `share` % of the true sideways candles. */
export function limitFor(v, truth, ranges, share) {
  const x = [];
  each(ranges, (i) => { if (!truth[i]) x.push(Math.abs(v[i])); });
  const s = Float64Array.from(x).sort();
  return s[Math.min(s.length - 1, Math.floor((1 - share / 100) * s.length))];
}
