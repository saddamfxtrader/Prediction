/*
 * Triple tops and triple bottoms of M5 for the floating window's chart, found and followed by the
 * engine itself. Written as the double tops (src/analyzers/doubles.js) are: the same swings, the same
 * ATR, the same life, the same no-repaint rule. It is what a double top becomes when a third top
 * comes before its neckline breaks (the double engine calls that one void: 'third').
 *
 * Read from the timeframe's OWN finished candles only, so a pattern is born, confirmed, voided,
 * failed or finished when a candle closes, and never changes inside the running candle; the running
 * candle only gives a DEVELOPING reading (tripleReading: a third top forming, the neckline giving way
 * now, ...), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, TP_ATR candles: src/analyzers/range.js atrSeries),
 * never in a fixed price. A pattern's limits use the ATR at its third top, kept for its whole life,
 * so its margins never move after it is born.
 *
 * Swings: the fractal swing highs / lows of the I structure (src/analyzers/structure.js: TP_PIVOT =
 * INTERNAL_PIVOT candles on each side), known once those candles have closed. Written for a top; a
 * bottom is its mirror: `s` is +1 for a top, −1 for a bottom, and every comparison is made on
 * s × price, so one rule reads both.
 *
 * A triple top is born when a new swing high P3 is known and two earlier swing highs P1 and P2 make,
 * with it:
 *  1. size:     P1 is TP_SPAN[0] .. TP_SPAN[1] candles before P3 (1 hour to 3 hours 20 minutes of M5:
 *               it fits on the chart whole), each side (P1 to P2, P2 to P3) at least TP_SIDE.min
 *               candles and neither more than TP_SIDE.ratio times the other;
 *  2. three humps: no high between two tops reaches the lower of those two; the lowest low of each
 *               side is its trough, and the lower trough's price is the NECKLINE (level);
 *  3. depth:    the lowest top is TP_DEPTH[0] .. TP_DEPTH[1] ATR above the neckline and at least
 *               TP_DEPTH[0] ATR above the higher trough too; the two troughs within TP_TILT of that
 *               height of each other;
 *  4. equal:    the highest and the lowest of the three tops within min(TP_EQ.atr ATR, TP_EQ.share of
 *               the depth) of each other (a middle one that stands out is a head & shoulders);
 *  5. a leg in: within max(P1 to P2, TP_PRIOR) candles before P1 price was at the neckline or beyond
 *               it, and no high between there and P1 went above the tops. The latest such candle is
 *               the pattern's left foot.
 *  A swing that is already a top of a pattern starts no other. Of those that qualify the clearest
 *  wins: the deepest against the gap between its tops.
 *
 * Its life, one finished candle at a time (beyond the neckline = below it for a top):
 *  - ARMED     from its birth: the three tops stand, the neckline not yet broken.
 *  - CONFIRMED a close TP_CONFIRM.atr ATR beyond the neckline, or the TP_CONFIRM.closes-th close
 *              beyond it in a row (the other engines' own way to call a break).
 *  - VOID      (armed only) a close above the highest top ('over'), a fourth swing high at the tops
 *              ('fourth': a range), or no confirmation within clamp(P2 to P3, TP_ARM) candles after
 *              P3 ('time').
 *  - FAILED    (confirmed only) a close back at or inside the neckline before the measured move
 *              was reached: the break did not hold.
 *  - DONE      (confirmed only) the measured move was reached ('hit': a wick at the neckline minus
 *              the pattern's height, the mean of its tops above the neckline: geometry, not advice),
 *              or TP_RUN candles passed without either ('stall').
 *  A finished pattern stays on the chart TP_KEEP.end candles (a void one TP_KEEP.void), then it is gone.
 *
 * Which pattern the engine reads (tripleReading), the same way every time: at most ONE. A confirmed
 * one still running first, then an armed one, then a third top forming now (developing), then one
 * that finished in the last TP_KEEP candles; the newest of its kind. An armed top and an armed bottom
 * at once: price is boxed (the range box shows it), neither armed one.
 *
 * No repaint: a pattern's id is the times of its first and its third top; its points, neckline,
 * height and margins are fixed at birth. A new candle may only confirm, void, fail or finish it.
 *
 * Heavy work once per candle: tripleHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only tripleReading. Measured, not a forecast (README).
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const TP_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const TP_PIVOT = INTERNAL_PIVOT;
/** Candles from the first top to the third, fewest and most (M5: 1 hour to 3 hours 20 minutes). */
export const TP_SPAN = Object.freeze([12, 40]);
/** Each side (top to top) at least `min` candles, neither more than `ratio` times the other. */
export const TP_SIDE = Object.freeze({ min: 4, ratio: 3 });
/** The lowest top above the neckline, in ATR, least and most. */
export const TP_DEPTH = Object.freeze([1, 5]);
/** The two troughs within this share of the depth of each other. */
export const TP_TILT = 0.5;
/** The three tops within the smaller of `atr` ATR and `share` of the depth. */
export const TP_EQ = Object.freeze({ atr: 0.6, share: 0.3 });
/** The leg in: price was at the neckline within max(P1 to P2, TP_PRIOR) candles before the first top. */
export const TP_PRIOR = 12;
/** Armed: the neckline must break within clamp(P2 to P3, TP_ARM[0], TP_ARM[1]) candles after the third top. */
export const TP_ARM = Object.freeze([6, 24]);
/** Confirmed: a close `atr` ATR beyond the neckline, or the `closes`-th close beyond it in a row. */
export const TP_CONFIRM = Object.freeze({ atr: 0.25, closes: 2 });
/** A confirmed pattern runs at most this many candles. */
export const TP_RUN = 24;
/** A finished pattern stays on the chart this many candles: a void one briefly, a failed or done one longer. */
export const TP_KEEP = Object.freeze({ void: 3, end: 6 });
/** Developing marks hold until price is this far (ATR) back: no flicker on the edge. */
export const TP_HOLD = 0.1;
/** Fewest finished candles before any pattern: the ATR, then room for one. */
export const TP_MIN_CANDLES = TP_ATR + TP_SPAN[0] + 2 * TP_PIVOT + 2;

/** The states tripleReading gives: developing, then the life of a pattern. */
export const TP_STATES = Object.freeze(['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
/** Why a pattern ended (void: over / fourth / time; failed: back; done: hit / stall). */
export const TP_WHY = Object.freeze(['over', 'fourth', 'time', 'back', 'hit', 'stall']);
/** The running candle's developing reading of the pattern shown. */
export const TP_LIVE = Object.freeze(['break', 'over', 'back', 'hit']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
/** A candle's extreme at the tops (high of a top's candle) and at the neckline (its low), × s. */
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const armOf = (P) => Math.min(TP_ARM[1], Math.max(TP_ARM[0], P.i3 - P.i2));
const keepOf = (P) => (P.st === 'void' ? TP_KEEP.void : TP_KEEP.end);
const round = (x, k = 100) => Math.round(x * k) / k;

/** Whether candle j is a swing high (s +1) or low (−1) of k candles on each side: the rule of src/analyzers/structure.js. */
function peakAt(bars, j, k, s) {
  const v = ext(bars[j], s);
  for (let d = 1; d <= k; d++) if (!(v > ext(bars[j - d], s) && v >= ext(bars[j + d], s))) return false;
  return true;
}

/** Between two tops A and B: the trough { i, v }, or null when something there reaches the lower of them. */
function troughOf(bars, A, B, s) {
  let i = -1, v = Infinity;
  const lo = Math.min(A.v, B.v);
  for (let m = A.i + 1; m < B.i; m++) {
    if (ext(bars[m], s) > lo) return null;
    const x = opp(bars[m], s);
    if (x < v) { v = x; i = m; }
  }
  return i < 0 ? null : { i, v };
}

/**
 * The clearest pattern of side s whose third top is C ({ i, v }), with two earlier swings of the list
 * (oldest first) as its first and second, or null: { A, B, T1, T2, vn (the neckline), fi (its left
 * foot), depth, tol }. a: the ATR.
 */
function bornAt(s, list, C, bars, a) {
  let best = null;
  for (let x = list.length - 1; x > 0; x--) {
    const B = list[x], right = C.i - B.i;
    if (right < TP_SIDE.min) continue;
    if (right > TP_SPAN[1]) break;
    if (B.used || Math.abs(B.v - C.v) > TP_EQ.atr * a) continue;
    const T2 = troughOf(bars, B, C, s);
    if (!T2) continue;
    for (let y = x - 1; y >= 0; y--) {
      const A = list[y], left = B.i - A.i, span = C.i - A.i;
      if (span > TP_SPAN[1]) break;
      if (A.used || span < TP_SPAN[0] || left < TP_SIDE.min || Math.max(left, right) > TP_SIDE.ratio * Math.min(left, right)) continue;
      const lo = Math.min(A.v, B.v, C.v), hi = Math.max(A.v, B.v, C.v);
      if (hi - lo > TP_EQ.atr * a) continue;
      const T1 = troughOf(bars, A, B, s);
      if (!T1) continue;
      const vn = Math.min(T1.v, T2.v), high = Math.max(T1.v, T2.v), depth = lo - vn;
      if (lo - high < TP_DEPTH[0] * a || depth > TP_DEPTH[1] * a || high - vn > TP_TILT * depth) continue;
      const tol = Math.min(TP_EQ.atr * a, TP_EQ.share * depth);
      if (hi - lo > tol) continue;
      let fi = -1;
      for (let q = A.i - 1; q >= Math.max(0, A.i - Math.max(left, TP_PRIOR)); q--) {
        if (ext(bars[q], s) > hi) break;
        if (opp(bars[q], s) <= vn) { fi = q; break; }
      }
      if (fi < 0) continue;
      const score = depth / Math.max(hi - lo, 0.05 * a);
      if (!best || score > best.score) best = { A, B, T1, T2, vn, fi, depth, tol, score };
    }
  }
  return best;
}

/** One finished candle i read against a pattern, which it changes in place. */
function step(P, bars, i) {
  if (i <= P.i3) return;
  const b = bars[i], cv = P.s * b.c, a = P.a;
  if (P.st === 'armed') {
    if (cv > Math.max(P.v1, P.v2, P.v3)) { Object.assign(P, { st: 'void', why: 'over', end: i }); return; }
    if (cv < P.vn - TP_CONFIRM.atr * a || (cv < P.vn && P.beyond + 1 >= TP_CONFIRM.closes)) {
      Object.assign(P, { st: 'confirmed', ci: i });
      if (opp(b, P.s) <= P.vn - P.h) Object.assign(P, { st: 'done', why: 'hit', end: i }); // one candle broke it and ran the whole move
      return;
    }
    P.beyond = cv < P.vn ? P.beyond + 1 : 0;
    if (i - P.i3 >= armOf(P)) Object.assign(P, { st: 'void', why: 'time', end: i });
    return;
  }
  if (P.st === 'confirmed') {
    if (opp(b, P.s) <= P.vn - P.h) Object.assign(P, { st: 'done', why: 'hit', end: i });
    else if (cv >= P.vn) Object.assign(P, { st: 'failed', why: 'back', end: i });
    else if (i - P.ci >= TP_RUN) Object.assign(P, { st: 'done', why: 'stall', end: i });
  }
}

/** A pattern as tripleHistory gives it (prices, candle indices). */
function plain(P) {
  const s = P.s;
  return {
    id: P.id, s, fi: P.fi, i1: P.i1, p1: s * P.v1, m1: P.m1, t1: s * P.w1, i2: P.i2, p2: s * P.v2, m2: P.m2, t2: s * P.w2, i3: P.i3, p3: s * P.v3,
    np: s * P.vn, a: P.a, tol: P.tol, h: P.h, tp: s * (P.vn - P.h), born: P.born, st: P.st, why: P.why, ci: P.ci, end: P.end,
  };
}

/** What a third top forming now is read from: the candles and the unused swings it may reach back to, counted from `from`. */
function openAt(peaks, bars, last) {
  const from = Math.max(0, last + 1 - TP_SPAN[1] - Math.max(TP_SPAN[1], TP_PRIOR));
  const near = (s) => peaks[s].filter((S) => last + 1 - S.i <= TP_SPAN[1] && !S.used).map((S) => ({ i: S.i - from, v: S.v }));
  return { from, bars: bars.slice(from).map(({ t, h, l, c }) => ({ t, h, l, c })), tops: near(1), bottoms: near(-1) };
}

/**
 * The triple tops and bottoms of FINISHED candles ({ t, o, h, l, c }, oldest first), read one candle
 * at a time as the rules above say: { t (the newest candle's open time), n (candles read), c (its
 * close), atr (its ATR), pats, open }. pats: every pattern alive at the newest candle or finished in
 * its last TP_KEEP candles, oldest first, each
 *   { id, s (+1 top, −1 bottom), fi (its left foot: candle index), i1, p1, i2, p2, i3, p3 (its tops:
 *     index, price), m1, t1, m2, t2 (its troughs), np (the neckline's price), a (the ATR at its
 *     birth), tol (how far apart its tops may be), h (its height: the mean of its tops beyond the
 *     neckline), tp (the measured move's price), born (the index of the candle it was born on), st,
 *     why (TP_WHY, null while alive), ci (the confirming candle, null none), end (null alive) }
 * open: what a third top forming now is read from (openAt), or null.
 * Indices count from the first candle given. all: every pattern ever born (measures).
 */
export function tripleHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, pats: [], open: null };
  if (n < TP_MIN_CANDLES) return H;
  const atr = atrSeries(bars, TP_ATR), k = TP_PIVOT, pats = [], peaks = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    for (const P of pats) if (P.st === 'armed' || P.st === 'confirmed') step(P, bars, i);
    const j = i - k;
    if (j < k || !(atr[j] > 0)) continue;
    for (const s of [1, -1]) {
      if (!peakAt(bars, j, k, s)) continue;
      const C = { i: j, v: ext(bars[j], s), used: false };
      for (const P of pats) { // a fourth top at the tops of an armed pattern: a range, not a triple
        if (P.s === s && P.st === 'armed' && j > P.i3 && C.v >= Math.min(P.v1, P.v2, P.v3) - P.tol) {
          Object.assign(P, { st: 'void', why: 'fourth', end: i });
          C.used = true;
        }
      }
      const list = peaks[s];
      while (list.length && j - list[0].i > TP_SPAN[1]) list.shift();
      const F = C.used ? null : bornAt(s, list, C, bars, atr[j]);
      if (F) {
        const { A, B, T1, T2 } = F;
        A.used = B.used = C.used = true;
        const P = {
          id: `${s > 0 ? 'T' : 'B'}${bars[A.i].t}-${bars[C.i].t}`, s, fi: F.fi, i1: A.i, v1: A.v, m1: T1.i, w1: T1.v, i2: B.i, v2: B.v, m2: T2.i, w2: T2.v, i3: C.i, v3: C.v,
          vn: F.vn, a: atr[j], tol: F.tol, h: (A.v + B.v + C.v) / 3 - F.vn, born: i, st: 'armed', why: null, beyond: 0, ci: null, end: null,
        };
        pats.push(P);
        for (let m = j + 1; m <= i && (P.st === 'armed' || P.st === 'confirmed'); m++) step(P, bars, m);
      }
      list.push(C);
    }
  }
  const last = n - 1;
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = pats.filter((P) => all || P.end == null || last - P.end <= keepOf(P)).map(plain);
  if (H.atr) H.open = openAt(peaks, bars, last);
  return H;
}

/** The newest event of a pattern (its end, its confirmation, its birth): the newest of a kind is shown. */
const eventOf = (P) => P.end ?? P.ci ?? P.born;

/**
 * What the engine reads of a history H (tripleHistory) and the running candle ({ h, l, c }, or null),
 * or null when there is nothing to read (no ATR). prev: the reading of the last frame. Returns
 * { t (H's newest finished candle), a (the ATR), pat } where pat is null (nothing) or
 *   { kind 'tpl', id, s, st (TP_STATES), why, f, p1, m1, p2, m2, p3, ci, end (candles back from the
 *     newest finished candle: −1 is the running one; ci / end null when none), p1p, m1p, p2p, m2p,
 *     p3p (prices), np (the neckline), tp (the measured move's price, null for 'dev'), live (TP_LIVE,
 *     the running candle's reading: the neckline giving way now, the tops given way now, back inside
 *     now, the move reached now; null) }
 * For 'dev' p3 is the pending third top (a recent candle, or −1 the running one).
 */
export function tripleReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, back = (i) => (i == null ? null : last - i);
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const was = prev?.pat ?? null, pats = H.pats;
  const boxed = pats.some((P) => P.s > 0 && P.st === 'armed') && pats.some((P) => P.s < 0 && P.st === 'armed');
  const newest = (xs) => xs.sort((x, y) => eventOf(y) - eventOf(x) || y.s - x.s)[0] ?? null;
  let P = newest(pats.filter((x) => x.st === 'confirmed')) ?? (boxed ? null : newest(pats.filter((x) => x.st === 'armed')));
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (!P && run) out.pat = devOf(H, run);
  if (out.pat) return out;
  P ??= newest(pats.filter((x) => x.end != null));
  if (!P) return out;
  out.pat = {
    kind: 'tpl', id: P.id, s: P.s, st: P.st, why: P.why, f: back(P.fi), p1: back(P.i1), m1: back(P.m1), p2: back(P.i2), m2: back(P.m2), p3: back(P.i3), ci: back(P.ci), end: back(P.end),
    p1p: round(P.p1), m1p: round(P.t1), p2p: round(P.p2), m2p: round(P.t2), p3p: round(P.p3), np: round(P.np), tp: round(P.tp),
    live: run ? liveOf(P, run, was?.id === P.id ? was.live : null) : null,
  };
  return out;
}

/** The running candle against a pattern: 'break' (closing beyond the armed neckline now), 'over' (closing past the tops now), 'back' (a confirmed one back inside now), 'hit' (its move reached now), or null. */
function liveOf(P, run, was) {
  const s = P.s, cv = s * run.c, vn = s * P.np, top = Math.max(s * P.p1, s * P.p2, s * P.p3), hold = TP_HOLD * P.a;
  if (P.st === 'armed') {
    if (cv > top - (was === 'over' ? hold : 0)) return 'over';
    if (cv < vn + (was === 'break' ? hold : 0)) return 'break';
    return null;
  }
  if (P.st === 'confirmed') {
    if (opp(run, s) <= s * P.tp) return 'hit';
    if (cv >= vn - (was === 'back' ? hold : 0)) return 'back';
  }
  return null;
}

/** A third top forming now (the extreme of the newest TP_PIVOT finished candles and the running one, no known swing yet), as a reading's pattern, or null. */
function devOf(H, run) {
  const O = H.open;
  if (!O) return null;
  const last = H.n - 1, bars = [...O.bars, run], e = bars.length - 1, back = (i) => last - O.from - i;
  for (const s of [1, -1]) {
    let j = e;
    for (let m = e - 1; m >= Math.max(0, e - TP_PIVOT); m--) if (ext(bars[m], s) >= ext(bars[j], s)) j = m;
    if (j < TP_PIVOT || [1, 2].some((d) => !(ext(bars[j], s) > ext(bars[j - d], s)))) continue; // no swing whatever comes
    const C = { i: j, v: ext(bars[j], s) }, F = bornAt(s, s > 0 ? O.tops : O.bottoms, C, bars, H.atr);
    if (!F || s * run.c > Math.max(F.A.v, F.B.v, C.v) || s * run.c < F.vn) continue;
    return {
      kind: 'tpl', id: `${s > 0 ? 'T' : 'B'}${O.bars[F.A.i].t}-?`, s, st: 'dev', why: null, f: back(F.fi), p1: back(F.A.i), m1: back(F.T1.i), p2: back(F.B.i), m2: back(F.T2.i), p3: back(j), ci: null, end: null,
      p1p: round(s * F.A.v), m1p: round(s * F.T1.v), p2p: round(s * F.B.v), m2p: round(s * F.T2.v), p3p: round(s * C.v), np: round(s * F.vn), tp: null, live: null,
    };
  }
  return null;
}
