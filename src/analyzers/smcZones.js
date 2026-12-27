/*
 * SMC Confluence: every zone and its one life. Pure.
 *   FVG, IFVG, IMPL (implied) · OB, BRK (breaker), MIT (mitigation) · REJ (rejection) · DEM (demand), SUP (supply)
 * Each: { kind, tf, side: +1 price is said to rise from it, lo, hi, born, end: too old from then on, leg: the move that made it, midAt: the close beyond its middle, badAt: the close beyond its far edge, tags }.
 * State at T, of closes of its own timeframe: FRESH, TAPPED (an M5 candle after `born` reached it), MITIGATED, INVALID, EXPIRED. INVALID may give birth to the opposite one.
 * An order block needs all three: a displacement, a gap left, and structure broken by that move. Without the third it is only a candidate, never shown or counted: a mitigation block comes of it.
 */
import { SMC, MS, indexAt } from './smcContext.js';

export const BLOCKS = Object.freeze(['OB', 'BRK', 'MIT']), GAPS = Object.freeze(['FVG', 'IFVG', 'IMPL']);
const near = (z) => (z.side > 0 ? z.hi : z.lo), far = (z) => (z.side > 0 ? z.lo : z.hi);

/** The closes that ended a zone's freshness: first beyond its middle, first beyond its far edge; from candle a on, until it is too old. */
function live(z, X, a) {
  const c = X.c, s = z.side, mid = s * ((z.lo + z.hi) / 2), edge = s * far(z), last = indexAt(X, z.end); let i = a; z.midAt = Infinity; z.badAt = Infinity; z.badI = -1;
  while (i <= last && s * c[i] >= mid) i++; // (the middle comes before the far edge)
  if (i > last) return z; z.midAt = X.t[i] + X.ms;
  while (i <= last && s * c[i] >= edge) i++;
  if (i <= last) { z.badAt = X.t[i] + X.ms; z.badI = i; }
  return z;
}
/** The move that ended at candle i one way: from the farthest price the other way of the 12 candles before. */
function moveTo(X, i, side) {
  let j = i, p = side > 0 ? Infinity : -Infinity; for (let q = Math.max(0, i - 12); q <= i; q++) { const x = side > 0 ? X.l[q] : X.h[q]; if (side * (p - x) > 0) { p = x; j = q; } }
  return { side, t0: X.t[j], t1: X.t[i] + X.ms };
}

/** A timeframe's zones. breaks: those of both its structures (smcContext.js breaksOf); sweeps: M5's, for the rejection blocks (M5 only). */
export function zonesOf(X, tf, { disp, gaps, breaks, sweeps = [] }) {
  const out = [], life = SMC.life[tf], ms = X.ms, closeOf = (i) => X.t[i] + ms, bar = (i) => ({ lo: X.l[i], hi: X.h[i] });
  const put = (z, i) => { z.tf = tf; z.end = z.born + life; z.tags ??= []; live(z, X, i + 1); out.push(z); return z; }; // i: the candle it is known at
  /** What becomes of a zone that failed: the other way, from that close on. */
  const turn = (z, kind, more = {}) => (z.badI >= 0 ? put({ kind, side: -z.side, lo: z.lo, hi: z.hi, born: z.badAt, leg: moveTo(X, z.badI, -z.side), from: z.kind, ...more }, z.badI) : null);
  for (const g of gaps) {
    if (g.i + 1 >= X.n) continue;
    const z = put({ kind: g.implied ? 'IMPL' : 'FVG', side: g.side, lo: g.lo, hi: g.hi, born: closeOf(g.i + 1), leg: { side: g.side, t0: X.t[g.i - 1], t1: closeOf(g.i + 1) }, mid: g.i }, g.i + 1);
    if (!g.implied) turn(z, 'IFVG');
  }
  // order blocks: one a candle, of the first displacement after it
  const byStart = new Map(), sorted = [...breaks].sort((a, b) => a.i - b.i), gapAt = new Map();
  for (const g of gaps) if (!g.implied) gapAt.set(`${g.side}:${g.i}`, g);
  const from = { 1: [], [-1]: [] }; for (const b of sorted) from[b.side].push(b);
  const seek = { 1: 0, [-1]: 0 };
  for (const d of disp) {
    if (!d) continue;
    const s = d.side; let j = -1; for (let q = d.i0 - 1; q >= Math.max(0, d.i0 - SMC.ob.back) && j < 0; q--) if (s * (X.c[q] - X.o[q]) < 0) j = q;
    if (j < 0 || byStart.has(`${s}:${j}`)) continue;
    let gap = null; for (let q = Math.max(1, d.i0); q <= d.i1 + 1 && !gap; q++) gap = gapAt.get(`${s}:${q}`) ?? null; // (the gap's middle candle is of the displacement, or the one after it)
    if (!gap || gap.i + 1 >= X.n) continue;
    byStart.set(`${s}:${j}`, true);
    const Z = bar(j), edge = s > 0 ? Z.lo : Z.hi; let bad = -1; for (let q = j + 1; q < X.n && X.t[q] < X.t[j] + life; q++) if (s * (X.c[q] - edge) < 0) { bad = q; break; }
    while (seek[s] < from[s].length && from[s][seek[s]].i < d.i0) seek[s]++;
    let b = null; for (let q = seek[s]; q < from[s].length && (bad < 0 || from[s][q].i < bad) && closeOf(from[s][q].i) <= X.t[j] + life; q++) if (from[s][q].extAt <= d.i0) { b = from[s][q]; break; }
    const known = Math.max(b?.i ?? 0, gap.i + 1, d.i1);
    if (b && (bad < 0 || bad > known) && known < X.n) { // valid
      const z = put({ kind: 'OB', side: s, ...Z, born: closeOf(known), leg: b.leg, brk: b, at: j }, known);
      const br = turn(z, 'BRK', { at: j });
      if (br) turn(br, 'OB', { at: j, tags: ['RECLAIMED'] });
    } else if (!b && bad > gap.i + 1) { // the move never took the high (low) before it: a candidate that failed
      put({ kind: 'MIT', side: -s, ...Z, born: closeOf(bad), leg: moveTo(X, bad, -s), at: j, from: 'CAND' }, bad);
    }
  }
  // names for the blocks of one move, and one born inside an older valid one
  const legs = new Map(); for (const z of out) if (z.kind === 'OB' && z.brk) (legs.get(z.brk) ?? legs.set(z.brk, []).get(z.brk)).push(z);
  for (const list of legs.values()) { list.sort((a, b) => a.at - b.at); list[0].tags.push('EXTREME'); if (list.length > 1) list.at(-1).tags.push('DECISIONAL'); }
  const OBs = out.filter((z) => z.kind === 'OB').sort((a, b) => a.born - b.born);
  OBs.forEach((z, i) => { for (let q = i - 1; q >= 0 && z.born - OBs[q].born < life; q--) { const o = OBs[q]; if (o.side === z.side && o.at !== z.at && o.badAt > z.born && Math.min(z.hi, o.hi) - Math.max(z.lo, o.lo) >= SMC.overlap * (z.hi - z.lo)) { z.tags.push('PROPULSION'); break; } } });
  // supply and demand: a base of small candles, then a displacement
  const seen = new Set();
  for (const d of disp) {
    if (!d) continue;
    const s = d.side, A = (q) => X.atr[q - 1]; let a = d.i0; while (a > 1 && d.i0 - a < SMC.base.most && X.body[a - 1] <= SMC.base.body * A(a - 1)) a--;
    const n = d.i0 - a; if (!n || seen.has(d.i0)) continue; seen.add(d.i0);
    let lo = Infinity, hi = -Infinity, top = -Infinity, low = Infinity; for (let q = a; q < d.i0; q++) { lo = Math.min(lo, X.l[q]); hi = Math.max(hi, X.h[q]); top = Math.max(top, X.o[q], X.c[q]); low = Math.min(low, X.o[q], X.c[q]); }
    const Z = s > 0 ? { lo, hi: top } : { lo: low, hi }; if (!(Z.hi > Z.lo)) continue;
    let b = null; for (const x of breaks) if (x.side === s && x.i >= d.i0 && x.extAt <= d.i0 && x.i <= d.i1 + 1) { b = x; break; }
    const before = a >= 4 ? Math.sign(X.c[a - 1] - X.c[a - 4]) : 0;
    put({ kind: s > 0 ? 'DEM' : 'SUP', side: s, ...Z, born: closeOf(d.i1), leg: { side: s, t0: X.t[a], t1: closeOf(d.i1) }, brkAt: b?.close ?? Infinity, small: n <= SMC.base.small && d.size >= SMC.base.strong, type: `${before > 0 ? 'R' : 'D'}B${s > 0 ? 'R' : 'D'}` }, d.i1);
  }
  // rejection: the sweep's own candle, when its wick is long
  if (tf === 'M5') for (const w of sweeps) {
    const q = w.at, range = X.h[q] - X.l[q], low = Math.min(X.o[q], X.c[q]), top = Math.max(X.o[q], X.c[q]), wick = w.side > 0 ? low - X.l[q] : X.h[q] - top;
    if (!(X.atr[q - 1] > 0) || wick < SMC.wick.share * range || wick < SMC.wick.atr * X.atr[q - 1]) continue;
    put({ kind: 'REJ', side: w.side, lo: w.side > 0 ? X.l[q] : top, hi: w.side > 0 ? low : X.h[q], born: w.t, leg: null, sweep: w }, w.i);
  }
  out.sort((a, b) => a.born - b.born || a.side - b.side || a.side * (far(a) - far(b)) || a.side * (near(a) - near(b)) || (a.kind < b.kind ? -1 : 1));
  return out;
}

/** The first M5 candle after a zone was known that reached it (its close; Infinity: none), for all zones. */
export function touches(zones, X5) {
  const { t, h, l, n } = X5;
  for (const z of zones) {
    const { lo, hi, born } = z, stop = Math.min(z.end, z.badAt); let i = indexAt(X5, born) + 1; z.tapAt = Infinity;
    while (i < n && t[i] < born) i++;
    while (i < n && (l[i] > hi || h[i] < lo) && t[i] < stop) i++;
    if (i < n && t[i] < stop) z.tapAt = t[i] + MS.M5;
  }
  return zones;
}
/** A zone's state at T. */
export function stateAt(z, T) {
  if (z.born > T) return null;
  if (z.badAt <= T) return 'INVALID';
  if (T > z.end) return 'EXPIRED';
  if (z.midAt <= T) return 'MITIGATED';
  return z.tapAt <= T ? 'TAPPED' : 'FRESH';
}
/** Whether one of the last three M5 candles (up to index q5) reached a zone, none of them older than it. */
export function touchedLately(z, X5, q5) { for (let i = Math.max(0, q5 - 2); i <= q5; i++) if (X5.t[i] >= z.born && X5.l[i] <= z.hi && X5.h[i] >= z.lo) return true; return false; }
/** How strong a supply or demand zone is at T, 1 – 3. */
export function strengthAt(z, X5, T) {
  let n = 0; for (let i = indexAt(X5, z.born) + 1, in0 = false; i < X5.n && X5.t[i] + MS.M5 <= T && n < 2; i++) { const now = X5.l[i] <= z.hi && X5.h[i] >= z.lo; if (now && !in0) n++; in0 = now; }
  return Math.max(1, Math.min(3, 1 + (z.brkAt <= T ? 1 : 0) + (z.small ? 1 : 0) - (n >= 2 ? 1 : 0)));
}
/** The zones known at T that are not too old, of a list in order of `born`. */
export function knownAt(zones, T, life) {
  let lo = 0, hi = zones.length; while (lo < hi) { const m = (lo + hi) >> 1; if (zones[m].born <= T) lo = m + 1; else hi = m; }
  const out = []; for (let q = lo - 1; q >= 0 && T - zones[q].born <= life; q--) out.push(zones[q]);
  return out;
}
/** Balanced price range: whether an opposite gap still standing lies over this one. */
export const balanced = (z, zones, T) => GAPS.includes(z.kind) && zones.some((o) => o.side === -z.side && o.kind === 'FVG' && o.born <= T && Math.min(o.hi, z.hi) > Math.max(o.lo, z.lo));
export { near, far };
