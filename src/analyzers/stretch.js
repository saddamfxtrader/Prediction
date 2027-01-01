import { atrSeries } from './range.js';
import { heatAt, HEAT } from './overheat.js';
import { rsiSeries, RSI_PIVOT, RSI_DIV } from './rsi.js';
import { DIV } from './divergence.js';
import { M1_MS } from './levels.js';

/*
 * The four Stretch Channels of M5 (src/ui/stretchDraw.js): how far price has run from its usual place, by four measures the app already has, each with its own state, its own regular divergences and what price did afterwards. Pure.
 *  - AVG   how far price is from the last 30 minutes' average price, in usual moves (src/analyzers/fiveMeasures.js, "from average 30")
 *  - RSI   RSI 3 of M5 (src/analyzers/rsi.js)
 *  - HEAT  how hot the run on M1 is (src/analyzers/overheat.js, heatAt)
 *  - FAIR  how far price is from the day's average price (VWAP), which begins anew at 00:00 UTC (src/analyzers/ten.js, `fair`, there with the other sign)
 * Above is + in all four. Each has its middle and, as far on both sides, where Caution and where Extreme begin. Of AVG and RSI they are as rare as Value Chart's ±6 and ±8 (26 and 10.5 % of the closes); Extreme of HEAT and FAIR is
 * the limit their own engines have, Caution there as rare as ±6 (3 to 19 December 2026; mockups/stretch-channels/README.md).
 *  - One rule for all: what an M5 candle closed at is final. The running candle is only developing; an Extreme it touched and did not close at is `gone`.
 *  - Divergence: the swings and limits of src/analyzers/divergence.js (RSI_PIVOT, RSI_DIV), for one measure alone. least: how far apart its two swings must be, the 20th of a hundred of its steps, as there. FAIR: only within one UTC day.
 *  - after: what price did the other way in the next candles. History, not a forecast; nothing here was tested against what price did next.
 *  - levels: where price would have to stand now for the measure to be at its upper or lower Extreme. A distance in %, never a price.
 */
export const LANES = Object.freeze([
  { id: 'AVG', middle: 0, caution: 0.5, extreme: 0.75, least: 0.124, digits: 2 },
  { id: 'RSI', middle: 50, caution: 30, extreme: 39, least: 3.04, digits: 0 },
  { id: 'HEAT', middle: 0, caution: 0.4, extreme: 1, least: 0.111, digits: 2 },
  { id: 'FAIR', middle: 0, caution: 1.7, extreme: 2.86, least: 0.114, digits: 2, day: true },
].map(Object.freeze));
export const STRETCH = Object.freeze({
  /** AVG: the minutes of the average, and of the usual move. */
  average: 30, usual: 60,
  rsi: 3,
  /** FAIR: M5 candles the usual move is taken from, and how many it goes over. */
  spread: 288, over: 3,
  /** What price did after an Extreme: looked at for so many candles, then it stands. */
  after: 12,
  /** An Extreme that did not last to its candle's close is told for so many candles. */
  gone: 3,
  /** A level farther away than this share of the price is not told. */
  far: 0.1,
});
const M5 = 300_000, DAY = 86_400_000, IDS = LANES.map((l) => l.id);

/** 0 normal, 1 caution, 2 extreme, with the side's sign (v from the middle). */
export const stateOf = (lane, v) => (Number.isFinite(v) ? Math.sign(v) * (Math.abs(v) >= lane.extreme ? 2 : Math.abs(v) >= lane.caution ? 1 : 0) || 0 : 0);

/** AVG after the M1 candle at index i: how far its close is from the volume-weighted average of the last 30 minutes, in the usual move of the last hour times √30 (of logarithms, as in fiveMeasures.js). NaN: not enough candles, or one missing among them. */
export function averageAt(m1, i) {
  const { average: w, usual } = STRETCH, from = i - usual;
  if (!(from >= 0) || m1[i].t !== m1[from].t + usual * M1_MS) return NaN;
  let sq = 0, v = 0, away = 0;
  const c = Math.log(m1[i].c);
  for (let k = from + 1; k <= i; k++) { const d = Math.log(m1[k].c) - Math.log(m1[k - 1].c); sq += d * d; }
  for (let k = i - w + 1; k <= i; k++) { const b = m1[k]; v += b.v; away += b.v * (c - (Math.log(b.h) + Math.log(b.l) + Math.log(b.c)) / 3); }
  return (v > 0 ? away / v : 0) / (Math.sqrt(sq / usual) + 1e-7) / Math.sqrt(w);
}

/** FAIR after the M5 candle at index i: how far its close is above the average price of its UTC day, in two usual moves of 15 minutes. NaN: too few candles, or the day's first ones are not there. */
export function fairAt(m5, i) {
  const { spread: n, over } = STRETCH, first = i - n - over + 1, b = m5[i];
  if (!(first >= 0) || b.t !== m5[first].t + (n + over - 1) * M5) return NaN;
  const day = Math.floor(b.t / DAY) * DAY; if (m5[0].t > day) return NaN;
  let pv = 0, v = 0, s = 0, q = 0;
  for (let k = i; k >= 0 && m5[k].t >= day; k--) { const x = m5[k]; pv += (x.v * (x.h + x.l + x.c)) / 3; v += x.v; }
  const moves = Array.from({ length: n }, (_, k) => Math.log(m5[i - k].c) - Math.log(m5[i - k - over].c));
  for (const x of moves) s += x; const mean = s / n; for (const x of moves) q += (x - mean) ** 2;
  return v > 0 ? (Math.log(b.c) - Math.log(pv / v)) / (2 * Math.sqrt(q / (n - 1))) : 0;
}

/**
 * The swing rule of src/analyzers/divergence.js for one measure x and one way d (+1 bullish: price a lower low, the measure a higher one; −1 bearish, the same turned over): its newer swing at j, told when the candle `end` has closed.
 * same(i, j): the two may be compared (null: always). → { i, j } or null.
 */
export function pairAt(C, atr, x, d, j, end, least, same = null) {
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
  const at = (q) => Math.min(...[q - 1, q, q + 1].filter((k) => k <= end && (!same || same(k, q))).map((k) => d * x[k]));
  return at(j) - at(i) >= least ? { i, j } : null;
}
const sameDay = (C) => (i, j) => Math.floor(C[i]?.t / DAY) === Math.floor(C[j]?.t / DAY);

/**
 * Every regular divergence of a lane up to C's last candle, told close by close as it was then: developing from its newer swing on, `sure` RSI_PIVOT closes later (it never changes any more), or `cancelled` at the close at which nothing
 * was left of it. While price goes on to a farther swing on the same side it is the same one. → [{ d, i, j, st: 'sure' | 'cancelled' | 'dev' }], the oldest swing first.
 */
export function divergencesOf(C, atr, x, lane, from) {
  const out = [], same = lane.day ? sameDay(C) : null, end = C.length - 1;
  for (const d of [1, -1]) {
    let open = null, last = -1;
    for (let e = from; e <= end; e++) {
      let hit = null;
      for (let j = e; j >= e - RSI_PIVOT && j >= from && !hit; j--) hit = pairAt(C, atr, x, d, j, e, lane.least, same);
      if (hit && e - hit.j >= RSI_PIVOT) { if (hit.j !== last) { out.push({ d, ...hit, st: 'sure' }); last = hit.j; } open = null; } else if (hit) open = { d, ...hit };
      else if (open) { out.push({ ...open, st: 'cancelled' }); open = null; }
    }
    if (open) out.push({ ...open, st: 'dev' });
  }
  return out.sort((a, b) => a.j - b.j || a.d - b.d);
}

/** What price did the other way after the close of candle i, within the next candles: { pct, n: how many until it was farthest }, or null while they have not all closed. */
export function afterOf(C, i, side) {
  if (i + STRETCH.after >= C.length) return null;
  const c = C[i].c; let pct = 0, n = 0;
  for (let k = 1; k <= STRETCH.after; k++) { const b = C[i + k], r = (100 * (side > 0 ? c - b.l : b.h - c)) / c; if (r > pct) { pct = r; n = k; } }
  return { pct: Math.round(100 * pct) / 100, n };
}

/** The times a lane was at Caution or beyond, one side each: [{ side, t0, t1: its first and last candle, x: it was Extreme, peak: the candle it was farthest at, v: how far, ended, after: afterOf its first Extreme close }]. */
export function spellsOf(C, x, lane) {
  const out = []; let s = null;
  const shut = () => { if (s) out.push(s); s = null; };
  for (let i = 0; i < C.length; i++) {
    const st = stateOf(lane, x[i]), side = Math.sign(st);
    if (s && side !== s.side) { s.ended = true; shut(); }
    if (!side) continue;
    s ??= { side, t0: C[i].t, t1: C[i].t, x: false, peak: C[i].t, v: x[i], ended: false, after: null };
    s.t1 = C[i].t;
    if (Math.abs(x[i]) > Math.abs(s.v)) { s.peak = C[i].t; s.v = x[i]; }
    if (Math.abs(st) === 2 && !s.x) { s.x = true; s.after = afterOf(C, i, side); }
  }
  shut();
  return out;
}

/** One candle of the finished M1 candles a … b (indices), as the running M5 candle was after the last of them. */
const joined = (m1, a, b, t) => { const r = { ...m1[a], t }; for (let k = a + 1; k <= b; k++) { const x = m1[k]; r.h = Math.max(r.h, x.h); r.l = Math.min(r.l, x.l); r.c = x.c; r.v += x.v; } return r; };

/**
 * All that the finished candles say, once per M5 candle. m5: its finished candles, m1: finished ones, both the oldest first ({ t, o, h, l, c, v }). null: too few, or the M1 candle that closed with M5's last one is not there yet
 * (late: it is not waited for any more, and what needs it is not known at that close).
 * → { t: the last candle's open time, C, atr, lanes: [{ id, x: the value at every candle of C, from the middle (NaN: not known), spells, divs, gone: [{ t, side }] }] }.
 */
export function stretchHistory(m5, m1, { late = false } = {}) {
  const n = m5?.length ?? 0, last = m5?.[n - 1];
  if (n < DIV.warm) return null;
  const at = new Map((m1 ?? []).map((b, i) => [b.t + M1_MS, i])), closeOf = (i) => at.get(m5[i].t + M5);
  if (closeOf(n - 1) === undefined && !late) return null;
  const atr = atrSeries(m5), closes = m5.map((b) => b.c), rsi = rsiSeries(closes, STRETCH.rsi).values, X = Object.fromEntries(IDS.map((id) => [id, new Array(n).fill(NaN)]));
  for (let i = 0; i < n; i++) {
    const k = closeOf(i);
    X.RSI[i] = rsi[i] - 50; X.FAIR[i] = fairAt(m5, i);
    if (k !== undefined) { X.AVG[i] = averageAt(m1, k); X.HEAT[i] = heatAt(m1, k + 1) ?? NaN; }
  }
  // inside the newest candles, minute by minute: an Extreme that was not there any more at the close
  const inside = Object.fromEntries(IDS.map((id) => [id, []]));
  for (let i = Math.max(1, n - STRETCH.gone); i < n; i++) {
    const end = closeOf(i); if (end === undefined || !(m1[end - 4]?.t === m5[i].t)) continue;
    const seen = Object.fromEntries(IDS.map((id) => [id, []]));
    for (let k = end - 4; k < end; k++) {
      const b = joined(m1, end - 4, k, m5[i].t), list = [...m5.slice(Math.max(0, i - 2 * STRETCH.spread), i), b];
      seen.AVG.push(averageAt(m1, k)); seen.HEAT.push(heatAt(m1, k + 1)); seen.RSI.push(rsiSeries([...closes.slice(Math.max(0, i - 200), i), b.c], STRETCH.rsi).values.at(-1) - 50); seen.FAIR.push(fairAt(list, list.length - 1));
    }
    for (const lane of LANES) { const s = seen[lane.id].map((v) => stateOf(lane, v)).find((q) => Math.abs(q) === 2); if (s && stateOf(lane, X[lane.id][i]) !== s) inside[lane.id].push({ t: m5[i].t, side: Math.sign(s) }); }
  }
  return { t: last.t, C: m5, atr, lanes: LANES.map((lane) => {
    const x = X[lane.id], known = x.findIndex(Number.isFinite), from = Math.max(DIV.warm, known < 0 ? n : known + RSI_PIVOT + 1);
    return { id: lane.id, x, spells: spellsOf(m5, x, lane), divs: divergencesOf(m5, atr, x, lane, from), gone: inside[lane.id] };
  }) };
}

/** How each lane's value goes with the price of the running candles: { id: (price) → value }, each as its own measure above says it, but with everything that does not go with the price added up once. m1, run1: the finished M1 candles and the one running after them; run5: the running M5 candle right after H's. What is not known: no entry. */
function following(H, m1, run1, run5) {
  const out = {}, ln = Math.log, typical = (b, p) => [Math.max(b.h, p), Math.min(b.l, p), p];
  if (run5?.t === H.t + M5) {
    const n = H.C.length, pc = H.C[n - 1].c, k = STRETCH.rsi, ends = rsiSeries(H.C.slice(-200).map((b) => b.c), k).state;
    if (ends) out.RSI = (p) => { const d = p - pc, g = (ends.g * (k - 1) + Math.max(0, d)) / k, l = (ends.l * (k - 1) + Math.max(0, -d)) / k; return (g + l > 0 ? (100 * g) / (g + l) : 50) - 50; };
    const { spread, over } = STRETCH, five = [...H.C.slice(-2 * spread), run5], e = five.length - 1;
    if (Number.isFinite(fairAt(five, e))) {
      const day = Math.floor(run5.t / DAY) * DAY, back = ln(five[e - over].c); let pv = 0, v = 0, s1 = 0, s2 = 0;
      for (let i = e - 1; i >= 0 && five[i].t >= day; i--) { const x = five[i]; pv += (x.v * (x.h + x.l + x.c)) / 3; v += x.v; }
      for (let i = 1; i < spread; i++) { const x = ln(five[e - i].c) - ln(five[e - i - over].c); s1 += x; s2 += x * x; }
      out.FAIR = (p) => { const c = ln(p), x = c - back, a = s1 + x, q = (s2 + x * x - (a * a) / spread) / (spread - 1), [h, l] = typical(run5, p), w = v + run5.v; return w > 0 ? (c - ln((pv + (run5.v * (h + l + p)) / 3) / w)) / (2 * Math.sqrt(q)) : 0; };
    }
  }
  const last = m1?.at(-1);
  if (run1 && last && run1.t === last.t + M1_MS) {
    const { average, usual } = STRETCH, e = m1.length, pc = ln(last.c);
    if (e >= usual && last.t === m1[e - usual].t + (usual - 1) * M1_MS) {
      let sq = 0, v = 0, vt = 0;
      for (let i = e - usual + 1; i < e; i++) { const d = ln(m1[i].c) - ln(m1[i - 1].c); sq += d * d; }
      for (let i = e - average + 1; i < e; i++) { const b = m1[i]; v += b.v; vt += (b.v * (ln(b.h) + ln(b.l) + ln(b.c))) / 3; }
      out.AVG = (p) => { const c = ln(p), d = c - pc, [h, l] = typical(run1, p), w = v + run1.v; return (w > 0 ? c - (vt + (run1.v * (ln(h) + ln(l) + c)) / 3) / w : 0) / (Math.sqrt((sq + d * d) / usual) + 1e-7) / Math.sqrt(average); };
    }
    if (heatAt(m1) !== null && m1[e - HEAT.usual].t === last.t - (HEAT.usual - 1) * M1_MS) {
      const keep = 0.5 ** (1 / HEAT.half); let all = 0, heat = 0;
      for (let i = e - HEAT.usual + 1; i < e; i++) { const r = ln(m1[i].c / m1[i - 1].c); all += Math.abs(r); if (i > e - HEAT.warm) heat = heat * keep + (1 - keep) * r; }
      out.HEAT = (p) => { const r = ln(p) - pc, sum = all + Math.abs(r); return sum > 0 ? (heat * keep + (1 - keep) * r) / (sum / HEAT.usual) : 0; };
    }
  }
  return out;
}

/** How far (%) price must go from p for f to be `want`, up when it is under it now: by halving (f rises with the price). null: farther than STRETCH.far. */
export function reach(f, want, p) {
  const up = f(p) < want, end = p * (1 + (up ? STRETCH.far : -STRETCH.far));
  if (f(end) < want === up) return null;
  let a = p, b = end;
  for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (f(m) < want === up) a = m; else b = m; }
  return 100 * (b / p - 1);
}

/**
 * What goes with the running candles: { id: { v: the value now, from the middle (null: not known), up, mid, down: how far (%) price is from where it would be at the upper Extreme, the middle and the lower Extreme (null: not known, or very far), divs: the
 * divergences as the running candle has them } }. H: stretchHistory's; m1: the finished M1 candles; run1: the M1 candle running after them, run5: the M5 candle running after H's (each with its volume; null: not known); price: now.
 */
export function stretchNow(H, { m1, run1 = null, run5 = null, price }) {
  const F = following(H, m1, run1, run5), n = H.C.length, C = run5 ? [...H.C, run5] : null, atr = run5 ? [...H.atr, H.atr.at(-1)] : null;
  return Object.fromEntries(LANES.map((lane, k) => {
    const f = F[lane.id], v = f && price > 0 ? f(price) : NaN, L = H.lanes[k];
    if (!Number.isFinite(v)) return [lane.id, { v: null, up: null, mid: null, down: null, divs: L.divs }];
    let divs = L.divs;
    if (C) for (const d of [1, -1]) { const hit = pairAt(C, atr, [...L.x, v], d, n, n, lane.least, lane.day ? sameDay(C) : null); if (hit) divs = [...divs.filter((q) => q.d !== d || q.st !== 'dev'), { d, ...hit, st: 'dev' }]; }
    return [lane.id, { v, up: reach(f, lane.extreme, price), mid: reach(f, 0, price), down: reach(f, -lane.extreme, price), divs }];
  }));
}
