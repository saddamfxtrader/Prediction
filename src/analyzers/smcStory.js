/*
 * SMC Confluence: what surrounds the setup. Pure. H1's and H4's direction and CRT (whole hours of M15 candles), New York's clock (killzones, the Silver Bullet), Power of Three,
 * SMT against ETH, the takers' share (Delta), CISD and the shift on M1. The clock has no direction, so it is never in the score.
 */
import { groupCandles } from './levels.js';
import { addFractalCandle, fractalStructure } from './structure.js';
import { zonedParts, zonedTime, sessionInstances } from '../session/tradingSessions.js';
import { SMC, MS, indexAt, takerShare } from './smcContext.js';

const NY = 'America/New_York', HOUR = MS.H1;

/** H1 or H4 of M15 candles: the candles, and after each the direction of its structure and the leg of its latest break. */
export function hoursOf(m15, tf) {
  const list = groupCandles(m15, MS.M15, MS[tf]), ms = MS[tf], st = fractalStructure([]), trend = new Int8Array(list.length), legs = new Array(list.length).fill(null); let leg = null;
  list.forEach((b, i) => {
    const was = [st.high, st.high?.broken, st.low, st.low?.broken]; addFractalCandle(st, b, SMC.htf.wing);
    for (const [side, sw, gone] of [[1, st.high, st.high === was[0] && was[1]], [-1, st.low, st.low === was[2] && was[3]]]) if (sw?.broken && !gone) { // the move that broke it
      let j = i; while (j > 0 && list[j].t > sw.t) j--; let at = j, p = side > 0 ? Infinity : -Infinity; for (let q = j; q <= i; q++) { const x = side > 0 ? list[q].l : list[q].h; if (side * (p - x) > 0) { p = x; at = q; } }
      leg = { side, t0: list[at].t, t1: b.t + ms };
    }
    trend[i] = st.trend; legs[i] = leg;
  });
  return { list, ms, trend, legs };
}
/** The last whole hour candle closed by T (−1: none). */
const hourAt = (H, T) => { let lo = 0, hi = H.list.length - 1, at = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (H.list[m].t + H.ms <= T) { at = m; lo = m + 1; } else hi = m - 1; } return at; };
/** Its direction at T: { side, leg, n: the candles it was read from }. */
export function biasAt(H, T) { const i = hourAt(H, T); return i < 0 ? { side: 0, leg: null, n: 0 } : { side: H.trend[i], leg: H.legs[i], n: Math.min(i + 1, H.ms === MS.H1 ? SMC.htf.H1 : SMC.htf.H4) }; }
/** Candle Range Theory at T: the last whole candle went beyond one end of the one before and closed inside it: { side, target, t0, t1 } or null. */
export function crtAt(H, T) {
  const i = hourAt(H, T); if (i < 1) return null;
  const c = H.list[i], p = H.list[i - 1]; if (p.t + H.ms !== c.t || T - (c.t + H.ms) >= H.ms) return null;
  const under = c.l < p.l, over = c.h > p.h; if (under === over || !(c.c > p.l && c.c < p.h)) return null;
  return under ? { side: 1, target: p.h, t0: c.t, t1: c.t + H.ms } : { side: -1, target: p.l, t0: c.t, t1: c.t + H.ms };
}

/** The clock at T: { zone: LONDON | NEW YORK | SILVER BULLET | null, open: a session is open, weekend } (New York's own time, summer time by itself). all: the sessions round T, here and below (asked for when not given). */
export function clockAt(T, all = null) {
  const { h, wd } = zonedParts(T, NY), weekend = wd === 0 || wd === 6;
  const zone = weekend ? null : h >= 2 && h < 5 ? 'LONDON' : h === 10 || h === 14 ? 'SILVER BULLET' : h >= 7 && h < 11 ? 'NEW YORK' : null;
  return { zone, weekend, open: (all ?? sessionInstances(T, T + 1)).some((s) => s.start <= T && s.end > T) };
}
/** Whether an instant is in the first three hours of London's or New York's session. */
export const earlyIn = (T, all = null) => justIn(T, all).some((s) => s.id !== 'asia' && T - s.start <= 3 * HOUR);
/** The sessions the candle that closed at T was in. */
const justIn = (T, all) => (all ? all.filter((s) => s.start < T && s.end >= T) : sessionInstances(T - 1, T));

/** Midnight in New York, the beginning of the day T is in. */
const midnightOf = (T) => { const p = zonedParts(T - 1, NY); return zonedTime(p.y, p.m, p.d, 0, 0, NY); };
/** The M15 candle that opened that day (its open: the midnight open), or null. */
export const midnightAt = (T, m15At) => m15At(midnightOf(T)) ?? null;

/**
 * Power of Three on the New York day of T: Asia's range, one side of it swept by London or New York (MANIPULATION), then an M5 close on the other side of the midnight open (DISTRIBUTION).
 * → { state, side, sweep } ; side 0 until the distribution.
 */
export function threeAt(T, { X5, sweeps, m15At, all = null }) {
  const none = { state: 'NONE', side: 0, sweep: null }; if ([0, 6].includes(zonedParts(T - 1, NY).wd)) return none;
  const start = midnightOf(T), open = m15At(start); if (!open) return none;
  let state = none, at = Infinity; // (of two sides swept, the one whose distribution came first)
  for (const w of sweeps) {
    if (w.t <= start || w.t > T) continue;
    const s = w.sessions.find((x) => x.id === 'asia' && x.end > start - 2 * HOUR && x.end <= w.t); if (!s) continue; // (this day's own Asia)
    if (!justIn(w.t, all).some((x) => x.id !== 'asia')) continue;
    if (at === Infinity) state = { state: 'MANIPULATION', side: 0, sweep: w };
    for (let i = w.i; i < X5.n && X5.t[i] + MS.M5 <= Math.min(T, at - 1); i++) if (w.side * (X5.c[i] - open.o) > 0) { at = X5.t[i] + MS.M5; state = { state: 'DISTRIBUTION', side: w.side, sweep: w }; break; }
  }
  return state;
}

/** SMT at a leg's start (M5 candle j, its low for an up leg): the swing before it, on BTC and on ETH; only one of the two went farther. → side or 0; null: ETH not known. */
export function smtOf(X, E, j, side) {
  if (!E) return null;
  const p = side > 0 ? X.l : X.h, e = side > 0 ? E.l : E.h, S = SMC.smt, A = X.atr[j - 1]; if (!(A > 0)) return 0;
  let k = -1; for (let q = j - S.from; q >= Math.max(2, j - S.to) && k < 0; q--) if ([1, 2].every((d) => side * (p[q - d] - p[q]) > 0 && side * (p[q + d] - p[q]) >= 0)) k = q;
  if (k < 0) return 0;
  const at = (q) => { const m = indexAt(E, X.t[q] + X.ms); if (m < 0 || E.t[m] !== X.t[q]) return NaN; let x = e[m]; for (let d = -S.near; d <= S.near; d++) if (e[m + d] !== undefined && X.t[j] + X.ms >= E.t[m + d] + X.ms && side * (x - e[m + d]) > 0) x = e[m + d]; return x; };
  const m = indexAt(E, X.t[j] + X.ms), B = E.atr[m - 1], b = (side * (p[k] - p[j])) / A, h = (side * (at(k) - at(j))) / B; // > 0: it went farther than the swing before
  if (!Number.isFinite(h)) return null;
  return (b >= S.least && h <= -S.least) || (h >= S.least && b <= -S.least) ? side : 0;
}

/** Delta since the zone was reached (M5 candle a) until b: the takers' share against the 100 candles before: { side, by } ; null: volumes not known. */
export function deltaAt(X, a, b) {
  const now = takerShare(X, a, b), usual = takerShare(X, a - SMC.delta.usual, a - 1); if (!Number.isFinite(now) || !Number.isFinite(usual) || a < SMC.delta.usual) return null;
  const by = now - usual; return { side: by >= SMC.delta.least ? 1 : by <= -SMC.delta.least ? -1 : 0, by: Math.abs(by) };
}

/**
 * M1 since a zone was reached: the shift (an internal CHoCH its way, mss: with displacement and gap), and CISD: a close beyond the open of the last run of two or more candles that went into the zone.
 * touch: the close of the M1 candle that reached it; edge: the zone's near edge; T: until. breaks1: M1's internal breaks (smcContext.js breaksOf). → { shift: null | { at, mss, leg }, cisd: null | { at } }
 */
export function minuteAt(X, breaks1, { side, touch, edge, T }) {
  const last = Math.min(T, touch + SMC.chain.trigger); let shift = null, cisd = null, lo = 0, hi = breaks1.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (breaks1[m].close < touch) lo = m + 1; else hi = m; }
  for (let q = lo; q < breaks1.length && breaks1[q].close <= last && !shift; q++) { const b = breaks1[q]; if (b.side === side && b.type === 'choch') shift = { at: b.close, mss: b.shiftAt <= T, leg: b.leg }; }
  const a = indexAt(X, touch), z = indexAt(X, last); let run = 0, ref = NaN, open = NaN, deep = false;
  for (let i = Math.max(0, a - 30); i <= z; i++) {
    const s = Math.sign(X.c[i] - X.o[i]);
    if (s === -side) { if (!run) { open = X.o[i]; deep = false; } run++; if (side * ((side > 0 ? X.l[i] : X.h[i]) - edge) <= 0) deep = true; if (run >= 2 && deep) { ref = open; cisd = null; } } else run = 0;
    if (i >= a && !cisd && side * (X.c[i] - ref) > 0) cisd = { at: X.t[i] + X.ms };
  }
  return { shift, cisd };
}
