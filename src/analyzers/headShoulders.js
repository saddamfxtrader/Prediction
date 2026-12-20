/*
 * Head & shoulders tops and inverse head & shoulders (bottoms) of M5 for the floating window's chart,
 * found and followed by the engine itself. Written as the double tops (src/analyzers/doubles.js) are:
 * the same swings, the same ATR, the same life, the same no-repaint rule.
 *
 * Read from the timeframe's OWN finished candles only, so a pattern is born, confirmed, voided,
 * failed or finished when a candle closes, and never changes inside the running candle; the running
 * candle only gives a DEVELOPING reading (hsReading: a right shoulder forming, the neckline giving
 * way now, ...), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, HS_ATR candles: src/analyzers/range.js atrSeries),
 * never in a fixed price. A pattern's limits use the ATR at its right shoulder, kept for its whole
 * life, so its margins never move after it is born.
 *
 * Swings: the fractal swing highs / lows of the I structure (src/analyzers/structure.js: HS_PIVOT =
 * INTERNAL_PIVOT candles on each side), known once those candles have closed. Written for a top; an
 * inverse one is its mirror: `s` is +1 for a top, −1 for a bottom, and every comparison is made on
 * s × price, so one rule reads both.
 *
 * A head & shoulders top is born when a new swing high RS is known and two earlier swing highs, a
 * head H and a left shoulder LS before it, make with it:
 *  1. size:      LS is HS_SPAN[0] .. HS_SPAN[1] candles before RS (50 minutes to 2 hours of M5: it
 *                fits on the chart whole), each side (LS to H, H to RS) at least HS_SIDE.min candles
 *                and neither more than HS_SIDE.ratio times the other (a head in the middle);
 *  2. the shape: no high between LS and RS goes above the head, none between LS and the left trough
 *                above LS, none between the right trough and RS above RS; the lowest low between LS
 *                and H is the left trough T1, between H and RS the right trough T2, and the line
 *                through T1 and T2 is the NECKLINE (it may tilt);
 *  3. height:    the head is HS_DEPTH[0] .. HS_DEPTH[1] ATR above the neckline (below it: a ripple;
 *                above it: a big swing, not a scalper's pattern);
 *  4. a head:    the head stands above the higher shoulder by max(HS_HEAD.atr ATR, HS_HEAD.share of
 *                the height);
 *  5. shoulders: each shoulder at least HS_SHOULDER of the height above the neckline, the two within
 *                min(HS_EQ.atr ATR, HS_EQ.share of the height) of each other;
 *  6. tilt:      the two troughs within HS_TILT of the height of each other (a neckline, not a slope);
 *  7. a leg in:  within max(LS to H, HS_PRIOR) candles before LS price was at the neckline or beyond
 *                it, and no high between there and LS went above LS (a top after a rise). The latest
 *                such candle is the pattern's left foot.
 *  A swing that is already a shoulder or a head of a pattern starts no other. Of the heads and left
 *  shoulders that qualify the clearest wins: the tallest against the gap between its shoulders.
 *
 * Its life, one finished candle at a time (beyond the neckline = below it for a top; the neckline
 * is the line through the troughs, carried on at its tilt):
 *  - ARMED     from its birth: the shape is there, the neckline not yet broken.
 *  - CONFIRMED a close HS_CONFIRM.atr ATR beyond the neckline, or the HS_CONFIRM.closes-th close
 *              beyond it in a row (the range, trendline and double engines' own way to call a break).
 *  - VOID      (armed only) a close above the right shoulder ('over': the shoulder gave way), a new
 *              swing high at the shoulders ('third': a range, not a head & shoulders), or no
 *              confirmation within clamp(H to RS, HS_ARM) candles after RS ('time').
 *  - FAILED    (confirmed only) a close back at or inside the neckline before the measured move
 *              was reached: the break did not hold.
 *  - DONE      (confirmed only) the measured move was reached ('hit': a wick at the neckline where
 *              it broke minus the pattern's height, the head above the neckline: geometry, not
 *              advice), or HS_RUN candles passed without either ('stall').
 *  A finished pattern stays on the chart HS_KEEP.end candles (a void one HS_KEEP.void), then it is gone.
 *
 * Which pattern the engine reads (hsReading), the same way every time (no memory of what was shown
 * before): at most ONE. A confirmed pattern still running first, then an armed one, then a right
 * shoulder forming now (developing), then one that finished in the last HS_KEEP candles; the newest
 * of its kind. An armed top and an armed inverse one at once: price is boxed, neither armed one.
 *
 * No repaint: a pattern's id is the times of its shoulders; its points, neckline, height and margins
 * are fixed at birth. A new candle may only confirm, void, fail or finish it. The same candles always
 * give the same patterns, in a rolling window as in the whole history.
 *
 * Heavy work once per candle: hsHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only hsReading: the running candle against one or two
 * patterns. Measured, not a forecast (README: the placebo test).
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const HS_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const HS_PIVOT = INTERNAL_PIVOT;
/** Candles from the left shoulder to the right one, fewest and most (M5: 50 minutes to 2 hours). */
export const HS_SPAN = Object.freeze([10, 24]);
/** Each side (shoulder to head) at least `min` candles, neither more than `ratio` times the other. */
export const HS_SIDE = Object.freeze({ min: 3, ratio: 2.5 });
/** The head above the neckline, in ATR, least and most. */
export const HS_DEPTH = Object.freeze([1.5, 7]);
/** The head above the higher shoulder by the larger of `atr` ATR and `share` of the height. */
export const HS_HEAD = Object.freeze({ atr: 0.5, share: 0.15 });
/** Each shoulder above the neckline by at least this share of the height. */
export const HS_SHOULDER = 0.35;
/** The two shoulders within the smaller of `atr` ATR and `share` of the height. */
export const HS_EQ = Object.freeze({ atr: 1, share: 0.3 });
/** The two troughs within this share of the height of each other. */
export const HS_TILT = 0.4;
/** The leg in: price was at the neckline within max(LS to H, HS_PRIOR) candles before the left shoulder. */
export const HS_PRIOR = 6;
/** Armed: the neckline must break within clamp(H to RS, HS_ARM[0], HS_ARM[1]) candles after the right shoulder. */
export const HS_ARM = Object.freeze([6, 24]);
/** Confirmed: a close `atr` ATR beyond the neckline, or the `closes`-th close beyond it in a row. */
export const HS_CONFIRM = Object.freeze({ atr: 0.25, closes: 2 });
/** A confirmed pattern runs at most this many candles. */
export const HS_RUN = 24;
/** A finished pattern stays on the chart this many candles: a void one briefly, a failed or done one longer. */
export const HS_KEEP = Object.freeze({ void: 3, end: 6 });
/** Developing marks hold until price is this far (ATR) back: no flicker on the edge. */
export const HS_HOLD = 0.1;
/** Fewest finished candles before any pattern: the ATR, then room for one. */
export const HS_MIN_CANDLES = HS_ATR + HS_SPAN[0] + 2 * HS_PIVOT + 2;

/** The states hsReading gives: developing, then the life of a pattern. */
export const HS_STATES = Object.freeze(['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
/** Why a pattern ended (void: over / third / time; failed: back; done: hit / stall). */
export const HS_WHY = Object.freeze(['over', 'third', 'time', 'back', 'hit', 'stall']);
/** The running candle's developing reading of the pattern shown. */
export const HS_LIVE = Object.freeze(['break', 'over', 'back', 'hit']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
/** A candle's extreme at the shoulders (a top's high) and at the neckline (its low), × s. */
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const armOf = (P) => Math.min(HS_ARM[1], Math.max(HS_ARM[0], P.bi - P.hi));
const keepOf = (P) => (P.st === 'void' ? HS_KEEP.void : HS_KEEP.end);
const round = (x, k = 100) => Math.round(x * k) / k;
/** The neckline of a pattern (s-space) at candle i: the line through its troughs. */
const neck = (P, i) => P.v1 + P.k * (i - P.m1);

/** Whether candle j is a swing high (s +1) or low (−1) of k candles on each side: the rule of src/analyzers/structure.js. */
function peakAt(bars, j, k, s) {
  const v = ext(bars[j], s);
  for (let d = 1; d <= k; d++) if (!(v > ext(bars[j - d], s) && v >= ext(bars[j + d], s))) return false;
  return true;
}

/** The highest extreme of candles from..to (s-space), −Infinity when none. */
function topOf(bars, from, to, s) {
  let v = -Infinity;
  for (let m = from; m <= to; m++) v = Math.max(v, ext(bars[m], s));
  return v;
}

/** The lowest opposite extreme of candles from..to (s-space): { i, v }, i −1 when none. */
function troughOf(bars, from, to, s) {
  let i = -1, v = Infinity;
  for (let m = from; m <= to; m++) {
    const x = opp(bars[m], s);
    if (x < v) { v = x; i = m; }
  }
  return { i, v };
}

/** The left foot: the newest candle within w before the left shoulder L at the neckline line(q) or beyond it, none above `cap` between; −1 none. */
function footOf(bars, L, w, s, line, cap) {
  for (let q = L.i - 1; q >= Math.max(0, L.i - w); q--) {
    if (ext(bars[q], s) > cap) return -1;
    if (opp(bars[q], s) <= line(q)) return q;
  }
  return -1;
}

/**
 * The clearest pattern of side s whose right shoulder is the new swing B ({ i, v }), with earlier
 * swings of the list (oldest first) as its head and left shoulder, or null. a: the ATR at B.
 */
function bornAt(s, list, B, bars, a) {
  let best = null;
  for (let x = list.length - 1; x >= 0; x--) {
    const H = list[x];
    if (B.i - H.i < HS_SIDE.min) continue;
    if (B.i - H.i > HS_SPAN[1]) break;
    if (H.used || H.v <= B.v) continue;
    for (let y = x - 1; y >= 0; y--) {
      const L = list[y], span = B.i - L.i, left = H.i - L.i, right = B.i - H.i;
      if (span > HS_SPAN[1]) break;
      if (L.used || span < HS_SPAN[0] || left < HS_SIDE.min || L.v >= H.v) continue;
      if (Math.max(left, right) > HS_SIDE.ratio * Math.min(left, right)) continue;
      if (topOf(bars, L.i + 1, B.i - 1, s) > H.v) continue; // something between went above the head
      const T1 = troughOf(bars, L.i + 1, H.i - 1, s), T2 = troughOf(bars, H.i + 1, B.i - 1, s);
      if (T1.i < 0 || T2.i < 0) continue;
      if (topOf(bars, L.i + 1, T1.i, s) > L.v || topOf(bars, T2.i, B.i - 1, s) > B.v) continue; // a shoulder is the top of its own leg
      const k = (T2.v - T1.v) / (T2.i - T1.i), line = (i) => T1.v + k * (i - T1.i);
      const h = H.v - line(H.i);
      if (h < HS_DEPTH[0] * a || h > HS_DEPTH[1] * a) continue;
      if (H.v - Math.max(L.v, B.v) < Math.max(HS_HEAD.atr * a, HS_HEAD.share * h)) continue;
      if (L.v - line(L.i) < HS_SHOULDER * h || B.v - line(B.i) < HS_SHOULDER * h) continue;
      const tol = Math.min(HS_EQ.atr * a, HS_EQ.share * h);
      if (Math.abs(L.v - B.v) > tol) continue;
      if (Math.abs(T2.v - T1.v) > HS_TILT * h) continue;
      const fi = footOf(bars, L, Math.max(left, HS_PRIOR), s, line, L.v);
      if (fi < 0) continue;
      const score = h / Math.max(Math.abs(L.v - B.v), 0.05 * a);
      if (!best || score > best.score) best = { L, H, T1, T2, k, h, tol, fi, score };
    }
  }
  if (!best) return null;
  const { L, H, T1, T2, k, h, tol, fi } = best;
  return {
    id: `${s > 0 ? 'H' : 'I'}${bars[L.i].t}-${bars[B.i].t}`, s, L, H, fi, ai: L.i, va: L.v, hi: H.i, vh: H.v, bi: B.i, vb: B.v,
    m1: T1.i, v1: T1.v, m2: T2.i, v2: T2.v, k, a, tol, h, st: 'armed', why: null, beyond: 0, ci: null, end: null, vbk: null,
  };
}

/** One finished candle i read against a pattern, which it changes in place. */
function step(P, bars, i) {
  if (i <= P.bi) return;
  const b = bars[i], cv = P.s * b.c, a = P.a, vn = neck(P, i);
  if (P.st === 'armed') {
    if (cv > P.vb) { Object.assign(P, { st: 'void', why: 'over', end: i }); return; }
    if (cv < vn - HS_CONFIRM.atr * a || (cv < vn && P.beyond + 1 >= HS_CONFIRM.closes)) {
      Object.assign(P, { st: 'confirmed', ci: i, vbk: vn });
      if (opp(b, P.s) <= vn - P.h) Object.assign(P, { st: 'done', why: 'hit', end: i }); // one candle broke it and ran the whole move
      return;
    }
    P.beyond = cv < vn ? P.beyond + 1 : 0;
    if (i - P.bi >= armOf(P)) Object.assign(P, { st: 'void', why: 'time', end: i });
    return;
  }
  if (P.st === 'confirmed') {
    if (opp(b, P.s) <= P.vbk - P.h) Object.assign(P, { st: 'done', why: 'hit', end: i });
    else if (cv >= vn) Object.assign(P, { st: 'failed', why: 'back', end: i });
    else if (i - P.ci >= HS_RUN) Object.assign(P, { st: 'done', why: 'stall', end: i });
  }
}

/** A pattern as hsHistory gives it (prices, candle indices). */
function plain(P, bars, all) {
  const s = P.s;
  return {
    id: P.id, s, fi: P.fi, ai: P.ai, ap: s * P.va, m1: P.m1, p1: s * P.v1, hi: P.hi, hp: s * P.vh, m2: P.m2, p2: s * P.v2, bi: P.bi, bp: s * P.vb,
    a: P.a, tol: P.tol, h: P.h, np: P.vbk == null ? null : s * P.vbk, tp: P.vbk == null ? null : s * (P.vbk - P.h),
    born: P.born, st: P.st, why: P.why, ci: P.ci, end: P.end, ...(all ? { ft: bars[P.fi].t } : {}),
  };
}

/**
 * A right shoulder forming at the newest finished candle (index last), per side: a head and a left
 * shoulder not used yet that make rules 1–7 with the lowest low since the head as the right trough;
 * price has not gone past the shoulders' zone since that trough, no known swing has visited the zone
 * yet (a candle in it with a higher one still pending after it is no swing), and the zone is still
 * reachable within the span. Of several, the one birth would choose. Its pending right shoulder is
 * the highest of the newest HS_PIVOT candles after the trough (they cannot be a known swing yet),
 * or null.
 */
function openAt(s, list, bars, last, a) {
  const k = HS_PIVOT;
  let best = null;
  for (let x = list.length - 1; x >= 0; x--) {
    const H = list[x], right = last + 1 - H.i;
    if (right < HS_SIDE.min) continue;
    if (right > HS_SPAN[1]) break;
    if (H.used) continue;
    const T2 = troughOf(bars, H.i + 1, last, s);
    if (T2.i < 0 || topOf(bars, H.i + 1, last, s) > H.v) continue;
    for (let y = x - 1; y >= 0; y--) {
      const L = list[y], left = H.i - L.i;
      if (last + 1 - L.i > HS_SPAN[1]) break;
      if (L.used || left < HS_SIDE.min || L.v >= H.v || right > HS_SIDE.ratio * left || last + 1 - L.i < HS_SPAN[0]) continue;
      if (topOf(bars, L.i + 1, H.i - 1, s) > H.v) continue;
      const T1 = troughOf(bars, L.i + 1, H.i - 1, s);
      if (T1.i < 0 || topOf(bars, L.i + 1, T1.i, s) > L.v) continue;
      const kk = (T2.v - T1.v) / (T2.i - T1.i), line = (i) => T1.v + kk * (i - T1.i);
      const h = H.v - line(H.i);
      if (h < HS_DEPTH[0] * a || h > HS_DEPTH[1] * a) continue;
      if (H.v - L.v < Math.max(HS_HEAD.atr * a, HS_HEAD.share * h)) continue;
      if (L.v - line(L.i) < HS_SHOULDER * h || Math.abs(T2.v - T1.v) > HS_TILT * h) continue;
      const tol = Math.min(HS_EQ.atr * a, HS_EQ.share * h);
      let known = -Infinity, pend = null;
      for (let m = T2.i + 1; m <= last; m++) {
        const v = ext(bars[m], s);
        if (m <= last - k) known = Math.max(known, v);
        else if (!pend || v > pend.v) pend = { i: m, v };
      }
      if (Math.max(known, pend ? pend.v : -Infinity) > L.v + tol) continue; // price went past the shoulders' zone since the trough
      if (known >= L.v - tol && !(pend && pend.v > known)) continue; // a known swing visited the zone already: that was the right shoulder (or none)
      if (pend && (pend.i - H.i < HS_SIDE.min || pend.i - L.i < HS_SPAN[0])) pend = null; // too near to be the right shoulder (only the running candle can be)
      const fi = footOf(bars, L, Math.max(left, HS_PRIOR), s, line, L.v);
      if (fi < 0) continue;
      const score = h / Math.max(pend ? Math.abs(L.v - pend.v) : tol, 0.05 * a);
      if (best && score <= best.score) continue;
      best = {
        score, id: `${s > 0 ? 'H' : 'I'}${bars[L.i].t}-?`, s, fi, ai: L.i, ap: s * L.v, m1: T1.i, p1: s * T1.v, hi: H.i, hp: s * H.v,
        m2: T2.i, p2: s * T2.v, a, tol, pend: pend ? { i: pend.i, p: s * pend.v } : null,
      };
    }
  }
  if (!best) return null;
  const { score, ...open } = best;
  return open;
}

/**
 * The head & shoulders tops and inverse ones of FINISHED candles ({ t, o, h, l, c }, oldest first),
 * read one candle at a time as the rules above say: { t (the newest candle's open time), n (candles
 * read), c (its close), atr (its ATR), pats, open }. pats: every pattern alive at the newest candle or
 * finished in its last HS_KEEP candles, oldest first, each
 *   { id, s (+1 top, −1 inverse), fi (its left foot: candle index), ai, ap (left shoulder: index,
 *     price), m1, p1 (left trough), hi, hp (head), m2, p2 (right trough), bi, bp (right shoulder),
 *     a (the ATR at its birth), tol (how far apart its shoulders may be), h (its height: the head
 *     beyond the neckline), np (the neckline's price where it broke, null before), tp (the measured
 *     move's price, null before), born (the index of the candle it was born on), st ('armed' |
 *     'confirmed' | 'void' | 'failed' | 'done'), why (HS_WHY, null while alive), ci (the confirming
 *     candle's index, null none), end (the index it ended on, null alive) }
 * open: the right shoulder forming per side (openAt), [top, inverse] with nulls.
 * Indices count from the first candle given. all: every pattern ever born (measures), with ft (its
 * left foot's time).
 */
export function hsHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, pats: [], open: [null, null] };
  if (n < HS_MIN_CANDLES) return H;
  const atr = atrSeries(bars, HS_ATR), k = HS_PIVOT;
  const pats = [], peaks = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    for (const P of pats) if (P.st === 'armed' || P.st === 'confirmed') step(P, bars, i);
    const j = i - k;
    if (j < k || !(atr[j] > 0)) continue;
    for (const s of [1, -1]) {
      if (!peakAt(bars, j, k, s)) continue;
      const B = { i: j, v: ext(bars[j], s), used: false };
      for (const P of pats) { // a new swing at the shoulders of an armed pattern: a range, not a head & shoulders
        if (P.s === s && P.st === 'armed' && j > P.bi && B.v >= Math.min(P.va, P.vb) - P.tol) {
          Object.assign(P, { st: 'void', why: 'third', end: i });
          B.used = true;
        }
      }
      const list = peaks[s];
      while (list.length && j - list[0].i > HS_SPAN[1]) list.shift();
      if (!B.used) {
        const P = bornAt(s, list, B, bars, atr[j]);
        if (P) {
          P.born = i;
          P.L.used = P.H.used = B.used = true;
          delete P.L;
          delete P.H;
          pats.push(P);
          for (let m = B.i + 1; m <= i && (P.st === 'armed' || P.st === 'confirmed'); m++) step(P, bars, m);
        }
      }
      list.push(B);
    }
  }
  const last = n - 1;
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = pats.filter((P) => all || P.end == null || last - P.end <= keepOf(P)).map((P) => plain(P, bars, all));
  if (H.atr) H.open = [openAt(1, peaks[1], bars, last, H.atr), openAt(-1, peaks[-1], bars, last, H.atr)];
  return H;
}

/** The newest event of a pattern (its end, its confirmation, its birth): the newest of a kind is shown. */
const eventOf = (P) => P.end ?? P.ci ?? P.born;

/**
 * What the engine reads of a history H (hsHistory) and the running candle ({ h, l, c }, or null),
 * or null when there is nothing to read (no ATR). prev: the reading of the last frame (developing
 * marks hold until price is clearly back). Returns { t (H's newest finished candle: the chart draws
 * on its own candles only), a (the ATR), pat } where pat is null (nothing) or
 *   { kind 'hs', id, s, st (HS_STATES), why, f, ls, t1, hd, t2, rs, ci, end (candles back from the
 *     newest finished candle: −1 is the running one; ci / end null when none), lsp, t1p, hdp, t2p,
 *     rsp (prices; the neckline is the line through t1p and t2p), np (the neckline's price where it
 *     broke, null before), tp (the measured move's price, null before), live (HS_LIVE, the running
 *     candle's reading: the neckline giving way now, the shoulder given way now, back inside now,
 *     the move reached now; null) }
 * For 'dev' rs is the pending right shoulder (a recent candle, or −1 the running one).
 * Only `live` and 'dev' depend on the running candle; everything else changes at a close.
 */
export function hsReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, back = (i) => (i == null ? null : last - i);
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const was = prev?.pat ?? null;
  const pats = H.pats;
  const boxed = pats.some((P) => P.s > 0 && P.st === 'armed') && pats.some((P) => P.s < 0 && P.st === 'armed');
  const newest = (xs) => xs.sort((x, y) => eventOf(y) - eventOf(x) || y.s - x.s)[0] ?? null;
  let P = newest(pats.filter((x) => x.st === 'confirmed')) ?? (boxed ? null : newest(pats.filter((x) => x.st === 'armed')));
  let dev = null;
  if (!P && run) dev = devOf(H, run, was);
  if (!P && !dev) P = newest(pats.filter((x) => x.end != null));
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (dev) { out.pat = dev; return out; }
  if (!P) return out;
  out.pat = {
    kind: 'hs', id: P.id, s: P.s, st: P.st, why: P.why, f: back(P.fi), ls: back(P.ai), t1: back(P.m1), hd: back(P.hi), t2: back(P.m2), rs: back(P.bi),
    ci: back(P.ci), end: back(P.end), lsp: round(P.ap), t1p: round(P.p1), hdp: round(P.hp), t2p: round(P.p2), rsp: round(P.bp),
    np: P.np == null ? null : round(P.np), tp: P.tp == null ? null : round(P.tp),
    live: run ? liveOf(P, run, last, was?.id === P.id ? was.live : null) : null,
  };
  return out;
}

/** The running candle against a pattern: 'break' (closing beyond the armed neckline now), 'over' (closing past the right shoulder now), 'back' (a confirmed one back inside now), 'hit' (its move reached now), or null. */
function liveOf(P, run, last, was) {
  const s = P.s, cv = s * run.c, hold = HS_HOLD * P.a;
  const k = (s * P.p2 - s * P.p1) / (P.m2 - P.m1), vn = s * P.p1 + k * (last + 1 - P.m1);
  if (P.st === 'armed') {
    if (cv > s * P.bp - (was === 'over' ? hold : 0)) return 'over';
    if (cv < vn + (was === 'break' ? hold : 0)) return 'break';
    return null;
  }
  if (P.st === 'confirmed') {
    if (opp(run, s) <= s * P.tp) return 'hit';
    if (cv >= vn - (was === 'back' ? hold : 0)) return 'back';
  }
  return null;
}

/** A right shoulder forming now (H.open against the running candle), as a reading's pattern, or null. */
function devOf(H, run, was) {
  const last = H.n - 1;
  for (const O of H.open) {
    if (!O) continue;
    const s = O.s, va = s * O.ap, hold = was?.st === 'dev' && was.id === O.id ? HS_HOLD * O.a : 0;
    const r = ext(run, s), pv = O.pend ? s * O.pend.p : -Infinity;
    const z = Math.max(r, pv);
    if (s * run.c > va + O.tol || z > va + O.tol || z < va - O.tol - hold) continue;
    const onRun = r >= pv;
    return {
      kind: 'hs', id: O.id, s, st: 'dev', why: null, f: last - O.fi, ls: last - O.ai, t1: last - O.m1, hd: last - O.hi, t2: last - O.m2,
      rs: onRun ? -1 : last - O.pend.i, ci: null, end: null, lsp: round(O.ap), t1p: round(O.p1), hdp: round(O.hp), t2p: round(O.p2), rsp: round(s * z),
      np: null, tp: null, live: null,
    };
  }
  return null;
}
