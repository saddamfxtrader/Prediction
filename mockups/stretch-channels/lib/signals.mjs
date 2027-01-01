/*
 * The four measures of "how far has price run" on M5, for the mockups: read by the app's own code (src/ is only read), then their state, their regular divergences and what price did after them. Pure.
 * One rule for all four: a candle that has closed is final, the running one is not. Up is always +: FAIR's sign, which the app has the other way round, is turned here.
 */
import { heatAt } from '../../../src/analyzers/overheat.js';
import { tenMeasures } from '../../../src/analyzers/ten.js';
import { fiveMeasures } from '../../../src/analyzers/fiveMeasures.js';
import { rsiSeries, RSI_PIVOT, RSI_DIV } from '../../../src/analyzers/rsi.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { DIV } from '../../../src/analyzers/divergence.js';

export const M1 = 60_000, M5 = 300_000, M15 = 900_000, DAY = 86_400_000;
/**
 * The four, always in this order. caution, extreme: how far from the middle (0; RSI's 50) the state begins. least: how far apart two swings must be to diverge, the 20th of a hundred of its
 * steps between the swings (the app's own way to choose it, src/analyzers/divergence.js), on these 16 days: tools/measure.mjs. Caution of HEAT and FAIR: as rare as Value Chart's ±6, there too.
 * day: begins anew at 00:00 UTC.
 */
export const LANES = Object.freeze([
  { id: 'AVG', caution: 0.5, extreme: 0.75, least: 0.124 },
  { id: 'RSI', caution: 30, extreme: 39, least: 3.04 },
  { id: 'HEAT', caution: 0.4, extreme: 1, least: 0.111 },
  { id: 'FAIR', caution: 1.7, extreme: 2.86, least: 0.114, day: true },
].map(Object.freeze));
/** What price did after an Extreme is looked at for so many candles, then it stands. */
export const AFTER = 12;

/** The repository's own candles (mockups/trendlines/data/candles.json): [time, open, high, low, close, volume, trades, buy volume]. */
export const candlesOf = (J) => Object.fromEntries(['M1', 'M5', 'M15'].map((k) => [k, J[k].map(([t, o, h, l, c, v, , bv]) => ({ t, o: +o, h: +h, l: +l, c: +c, v: +v, bv: +bv }))]));

/** 0 normal, 1 caution, 2 extreme, with the side's sign. */
export const stateOf = (lane, v) => (Number.isFinite(v) ? Math.sign(v) * (Math.abs(v) >= lane.extreme ? 2 : Math.abs(v) >= lane.caution ? 1 : 0) : 0);
/** How deep a value is, for drawing: 0 in the middle, 0.5 where Caution begins, 1 where Extreme begins, and on. */
export const depthOf = (lane, v) => { const a = Math.abs(v); return Math.sign(v) * (a < lane.caution ? (0.5 * a) / lane.caution : a < lane.extreme ? 0.5 + (0.5 * (a - lane.caution)) / (lane.extreme - lane.caution) : a / lane.extreme); };

/**
 * The four at every M5 close and at every whole minute inside each candle. C: { M1, M5, M15 } finished candles.
 * → { bars: M5's, X: { AVG, RSI, HEAT, FAIR: the value at each close (NaN: not known yet) }, live: { …: [value after 1, 2, 3, 4 minutes] of each candle } }.
 */
export function readLanes(C, { from = 0, minutes = true } = {}) {
  const { M1: a, M5: five, M15: q } = C, n = five.length, blank = () => new Array(n).fill(NaN), X = { AVG: blank(), RSI: blank(), HEAT: blank(), FAIR: blank() }, live = Object.fromEntries(LANES.map((l) => [l.id, Array.from({ length: n }, () => [NaN, NaN, NaN, NaN])]));
  let avg = null; fiveMeasures(a, q, (name, signed, v) => { if (name === 'from average 30') avg = v; });
  const at = new Map(a.map((b, i) => [b.t + M1, i])), closes = five.map((b) => b.c), rsi = rsiSeries(closes, 3).values;
  /** FAIR asks for whole M1 candles up to an M5 close; they do not touch it (only the two pushes read them), so inside a candle their times are moved to where it ends. */
  const fair = (m5, T, k) => { if (k < 240) return NaN; const m1 = a.slice(k - 259 < 0 ? 0 : k - 259, k + 1), off = T - M1 - m1.at(-1).t, m = tenMeasures({ T, m5, m1: off ? m1.map((b) => ({ ...b, t: b.t + off })) : m1 }); return m ? -m.fair : NaN; };
  for (let i = Math.max(from, 1); i < n; i++) {
    const open = five[i].t, past = five.slice(Math.max(0, i - 899), i);
    let run = null;
    for (let k = 1; k <= 5; k++) {
      const m = at.get(open + k * M1); if (m === undefined || (k < 5 && !minutes)) { if (m !== undefined) run = null; if (k < 5) continue; }
      const b = a[m]; if (b && k < 5) run = run ? { ...run, h: Math.max(run.h, b.h), l: Math.min(run.l, b.l), c: b.c, v: run.v + b.v, bv: run.bv + b.bv } : { ...b, t: open };
      const put = (id, v) => { if (k === 5) X[id][i] = v; else live[id][i][k - 1] = v; };
      put('AVG', m >= 989 ? avg[m] : NaN);
      put('RSI', (k === 5 ? rsi[i] : i > 200 && run ? rsiSeries([...closes.slice(i - 200, i), run.c], 3).values.at(-1) : NaN) - 50);
      put('HEAT', m === undefined ? NaN : heatAt(a, m + 1) ?? NaN);
      put('FAIR', m === undefined ? NaN : fair([...past, k === 5 ? five[i] : run], open + M5, m));
    }
  }
  return { bars: five, X, live };
}

/** The swing rule of src/analyzers/divergence.js for one measure x and one way d (+1 bullish: lower lows, −1 bearish): the newer swing at j, told at the close of candle `end`. → { i, j, z } or null. same(i, j): the two may be compared. any: the pair whatever the measure does. */
export function pairAt(C, atr, x, d, j, end, { same = null, any = false, least = 0 } = {}) {
  const p = (i) => (d > 0 ? C[i].l : -C[i].h), y = (i) => (d > 0 ? C[i].h : -C[i].l);
  const swing = (i) => { for (let k = 1; k <= RSI_PIVOT; k++) if (p(i - k) < p(i) || (i + k <= end && p(i + k) < p(i))) return false; return true; };
  for (let q = j + 1; q <= end; q++) if (p(q) < p(j)) return null; // (price went beyond it)
  if (!swing(j)) return null;
  let i = -1;
  for (let q = j - RSI_DIV.minSep; q >= Math.max(RSI_PIVOT, j - RSI_DIV.maxSep); q--) if ((!same || same(q, j)) && swing(q) && (i < 0 || p(q) < p(i))) i = q;
  if (i < 0 || !(p(j) <= p(i) - RSI_DIV.eps * atr[j])) return null;
  let back = -Infinity, deep = Infinity;
  for (let q = i + 1; q < j; q++) { back = Math.max(back, y(q)); deep = Math.min(deep, p(q)); }
  if (back - p(i) < RSI_DIV.swing * atr[j] || deep < p(j)) return null;
  const at = (q) => Math.min(...[q - 1, q, q + 1].filter((k) => k <= end && (!same || same(k, q))).map((k) => d * x[k])), z = at(j) - at(i);
  return any || z >= least ? (Number.isFinite(z) ? { i, j, z } : null) : null;
}
/** Swings of one UTC day only, for the measure that begins anew every day. */
export const sameDay = (C) => (i, j) => Math.floor(C[i]?.t / DAY) === Math.floor(C[j]?.t / DAY);

/**
 * Every regular divergence of one lane, told close by close as the app would: it is developing from the close of its newer swing on, sure RSI_PIVOT closes later (then it never changes), or cancelled at the close
 * at which nothing is left of it. While price goes on to a farther swing on the same side it is the same one going on, not a new one.
 * → [{ d, i, j, from: the close that began it, st: 'sure' | 'cancelled' | 'dev', at: the close that decided it }], oldest first. to: the last candle read (told at its close).
 */
export function divergencesOf(C, atr, x, lane, { from = DIV.warm, to = C.length - 1 } = {}) {
  const out = [], opt = { same: lane.day ? sameDay(C) : null, least: lane.least };
  for (const d of [1, -1]) {
    let open = null;
    for (let e = from; e <= to; e++) {
      let hit = null;
      for (let j = e; j >= e - RSI_PIVOT && j >= from; j--) { const r = pairAt(C, atr, x, d, j, e, opt); if (r) { hit = r; break; } }
      const sure = hit && e - hit.j >= RSI_PIVOT;
      if (sure && !out.some((q) => q.d === d && q.st === 'sure' && q.j === hit.j)) { out.push({ d, i: hit.i, j: hit.j, from: open?.from ?? hit.j, st: 'sure', at: e }); open = null; }
      else if (hit && !sure) open = { d, i: hit.i, j: hit.j, from: open?.from ?? e };
      else if (!hit && open) { out.push({ ...open, st: 'cancelled', at: e }); open = null; }
    }
    if (open) out.push({ ...open, st: 'dev', at: null });
  }
  return out.sort((a, b) => a.j - b.j || a.d - b.d);
}

/** The times a lane was beyond Caution: [{ side, i0, i1: its first and last candle, x0, x1: from its first to its last Extreme candle or null, peak: the candle it was farthest at, v: how far, after }] */
export function spellsOf(C, x, lane, { from = 0, to = C.length - 1 } = {}) {
  const out = []; let s = null;
  for (let i = from; i <= to; i++) {
    const st = stateOf(lane, x[i]), side = Math.sign(st);
    if (s && side !== s.side) { s.ended = true; out.push(s); s = null; }
    if (!side) continue;
    s ??= { side, i0: i, i1: i, x0: null, x1: null, peak: i, v: x[i], ended: false };
    s.i1 = i; if (Math.abs(st) === 2) { s.x0 ??= i; s.x1 = i; } if (Math.abs(x[i]) > Math.abs(s.v)) { s.peak = i; s.v = x[i]; }
  }
  if (s) out.push(s);
  for (const q of out) q.after = q.x0 === null ? null : afterOf(C, q.x0, q.side, to);
  return out;
}
/** What price did the other way after the close at which a spell became Extreme, within the next AFTER candles: { pct, n: candles until it was farthest } or null while they have not all closed. History, never a forecast. */
export function afterOf(C, i, side, to) {
  if (i + AFTER > to) return null;
  const c = C[i].c; let pct = 0, n = 0;
  for (let k = 1; k <= AFTER; k++) { const b = C[i + k], r = side > 0 ? (100 * (c - b.l)) / c : (100 * (b.h - c)) / c; if (r > pct) { pct = r; n = k; } }
  return { pct, n };
}
export { atrSeries, RSI_PIVOT };
