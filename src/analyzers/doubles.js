/*
 * Double tops (an M) and double bottoms (a W) of M5 for the floating window's chart, found and
 * followed by the engine itself.
 *
 * Read from the timeframe's OWN finished candles only, so a pattern is born, confirmed, voided,
 * failed or finished when a candle closes, and never changes inside the running candle; the running
 * candle only gives a DEVELOPING reading (doubleReading: a second top forming, the neckline giving
 * way now, ...), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, DB_ATR candles: src/analyzers/range.js atrSeries),
 * never in a fixed price. A pattern's limits use the ATR at its second top, kept for its whole life,
 * so its margins never move after it is born.
 *
 * Swings: the fractal swing highs / lows of the I structure (src/analyzers/structure.js: DB_PIVOT =
 * INTERNAL_PIVOT candles on each side, a high above the ones before it and not below the ones after
 * it), known once those candles have closed. Written for a top; a bottom is its mirror (lows for
 * highs, below for above): `s` is +1 for a top, −1 for a bottom, and every comparison is made on
 * s × price, so one rule reads both.
 *
 * A double top is born when a new swing high P2 is known and an earlier swing high P1 makes, with it:
 *  1. size:     P1 is DB_SPAN[0] .. DB_SPAN[1] candles before P2 (30 minutes to 2½ hours of M5: a
 *               scalper's pattern that fits on the chart);
 *  2. an M:     no high between them reaches the lower of the two tops; the lowest low between them
 *               is the trough, and its price is the NECKLINE (level);
 *  3. depth:    the lower top is DB_DEPTH[0] .. DB_DEPTH[1] ATR above the neckline (a dip of less
 *               than an ATR is noise; a fall of more than five is a big swing, not a double top);
 *  4. equal:    the two tops are within min(DB_EQ.atr ATR, DB_EQ.share of the depth) of each other
 *               (as a Fibonacci-style retracement: the second rally retraces 75–125% of the fall
 *               from P1 to the trough, and never more than half an ATR off);
 *  5. a leg in: within max(span, DB_PRIOR) candles before P1, price was at the neckline or beyond
 *               it (the M stands on its neckline: a top after a rise, not a shelf inside a range),
 *               and no high between there and P1 went above the tops. The latest such candle is the
 *               pattern's left foot.
 *  A swing that is already a top of a pattern (or voided one as its third top) starts no other.
 *  Of the P1's that qualify the clearest wins: the deepest against the gap between its tops.
 *
 * Its life, one finished candle at a time (beyond the neckline = below it for a top):
 *  - ARMED     from its birth: the M is there, the neckline not yet broken.
 *  - CONFIRMED a close DB_CONFIRM.atr ATR beyond the neckline, or the DB_CONFIRM.closes-th close
 *              beyond it in a row (the range and trendline engines' own way to call a break).
 *  - VOID      (armed only) a close above the higher top ('over': the tops gave way, the second
 *              one too high), a third swing high at the tops ('third': a triple top or a range, not
 *              a double), or no confirmation within clamp(span, DB_ARM) candles after P2 ('time').
 *  - FAILED    (confirmed only) a close back at or inside the neckline before the measured move
 *              was reached: the break did not hold.
 *  - DONE      (confirmed only) the measured move was reached ('hit': a wick at the neckline minus
 *              the pattern's height, the mean of its tops above the neckline: geometry, not advice),
 *              or DB_RUN candles passed without either ('stall').
 *  A finished pattern stays on the chart DB_KEEP.end candles (a void one DB_KEEP.void), then it is gone.
 *
 * Which pattern the chart shows (doubleReading), the same way every time (no memory of what was
 * shown before): at most ONE. A confirmed pattern still running first, then an armed one, then a
 * second top forming now (developing), then one that finished in the last DB_KEEP candles; the
 * newest of its kind. When an armed top and an armed bottom stand at once price is boxed (a range:
 * the range box shows it), so neither armed one is shown.
 *
 * No repaint: a pattern's id is the times of its two tops; its points, neckline, height and
 * margins are fixed at birth. A new candle may only confirm, void, fail or finish it. The same
 * candles always give the same patterns, in a rolling window as in the whole history.
 *
 * Heavy work once per candle: doubleHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only doubleReading: the running candle against one or
 * two patterns. Measured, not a forecast (mockups/doubles/README.md: the placebo test).
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const DB_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const DB_PIVOT = INTERNAL_PIVOT;
/** Candles from the first top to the second, fewest and most (M5: 30 minutes to 2½ hours). */
export const DB_SPAN = Object.freeze([6, 30]);
/** The lower top above the neckline, in ATR, least and most. */
export const DB_DEPTH = Object.freeze([1, 5]);
/** The two tops within the smaller of `atr` ATR and `share` of the depth. */
export const DB_EQ = Object.freeze({ atr: 0.5, share: 0.25 });
/** The leg in: price was at the neckline within max(span, DB_PRIOR) candles before the first top. */
export const DB_PRIOR = 6;
/** Armed: the neckline must break within clamp(span, DB_ARM[0], DB_ARM[1]) candles after the second top. */
export const DB_ARM = Object.freeze([6, 24]);
/** Confirmed: a close `atr` ATR beyond the neckline, or the `closes`-th close beyond it in a row. */
export const DB_CONFIRM = Object.freeze({ atr: 0.25, closes: 2 });
/** A confirmed pattern runs at most this many candles. */
export const DB_RUN = 24;
/** A finished pattern stays on the chart this many candles: a void one briefly (its cross says it went void), a failed or done one longer. */
export const DB_KEEP = Object.freeze({ void: 3, end: 6 });
/** Developing marks hold until price is this far (ATR) back: no flicker on the edge. */
export const DB_HOLD = 0.1;
/** Fewest finished candles before any pattern: the ATR, then room for one. */
export const DB_MIN_CANDLES = DB_ATR + DB_SPAN[0] + 2 * DB_PIVOT + 2;

/** The states doubleReading gives: developing, then the life of a pattern. */
export const DB_STATES = Object.freeze(['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
/** Why a pattern ended (void: over / third / time; failed: back; done: hit / stall). */
export const DB_WHY = Object.freeze(['over', 'third', 'time', 'back', 'hit', 'stall']);
/** The running candle's developing reading of the pattern shown. */
export const DB_LIVE = Object.freeze(['break', 'over', 'back', 'hit']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
/** A candle's extreme at the tops (high of a top's candle) and at the neckline (its low), × s. */
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const armOf = (P) => Math.min(DB_ARM[1], Math.max(DB_ARM[0], P.bi - P.ai));
const keepOf = (P) => (P.st === 'void' ? DB_KEEP.void : DB_KEEP.end);
const round = (x, k = 100) => Math.round(x * k) / k;

/** Whether candle j is a swing high (s +1) or low (−1) of k candles on each side: the rule of src/analyzers/structure.js. */
function peakAt(bars, j, k, s) {
  const v = ext(bars[j], s);
  for (let d = 1; d <= k; d++) if (!(v > ext(bars[j - d], s) && v >= ext(bars[j + d], s))) return false;
  return true;
}

/**
 * The clearest pattern of side s whose second top is the new swing B ({ i, v }), with an earlier
 * swing of the list (oldest first) as its first top, or null. a: the ATR at B.
 */
function bornAt(s, list, B, bars, a) {
  let best = null;
  for (let x = list.length - 1; x >= 0; x--) {
    const A = list[x], span = B.i - A.i;
    if (span < DB_SPAN[0]) continue;
    if (span > DB_SPAN[1]) break;
    if (A.used) continue;
    let top = -Infinity, mi = -1, mv = Infinity;
    for (let m = A.i + 1; m < B.i; m++) {
      top = Math.max(top, ext(bars[m], s));
      const v = opp(bars[m], s);
      if (v < mv) { mv = v; mi = m; }
    }
    const lo = Math.min(A.v, B.v), hi = Math.max(A.v, B.v);
    if (mi < 0 || top > lo) continue; // something between reached the lower top: no M
    const depth = lo - mv;
    if (depth < DB_DEPTH[0] * a || depth > DB_DEPTH[1] * a) continue;
    const tol = Math.min(DB_EQ.atr * a, DB_EQ.share * depth);
    if (hi - lo > tol) continue;
    const w = Math.max(span, DB_PRIOR);
    let fi = -1, over = false;
    for (let q = A.i - 1; q >= Math.max(0, A.i - w); q--) {
      if (ext(bars[q], s) > hi) { over = true; break; }
      if (opp(bars[q], s) <= mv) { fi = q; break; }
    }
    if (over || fi < 0) continue;
    const score = depth / Math.max(hi - lo, 0.05 * a);
    if (!best || score > best.score) best = { A, mi, mv, fi, depth, tol, score };
  }
  if (!best) return null;
  const { A, mi, mv, fi, tol } = best;
  return {
    id: `${s > 0 ? 'T' : 'B'}${bars[A.i].t}-${bars[B.i].t}`, s, A, ai: A.i, va: A.v, bi: B.i, vb: B.v, mi, vn: mv, fi, a, tol,
    h: (A.v + B.v) / 2 - mv, st: 'armed', why: null, beyond: 0, ci: null, end: null,
  };
}

/** One finished candle i read against a pattern, which it changes in place. */
function step(P, bars, i) {
  if (i <= P.bi) return;
  const b = bars[i], cv = P.s * b.c, a = P.a;
  if (P.st === 'armed') {
    if (cv > Math.max(P.va, P.vb)) { Object.assign(P, { st: 'void', why: 'over', end: i }); return; }
    if (cv < P.vn - DB_CONFIRM.atr * a || (cv < P.vn && P.beyond + 1 >= DB_CONFIRM.closes)) {
      Object.assign(P, { st: 'confirmed', ci: i });
      if (opp(b, P.s) <= P.vn - P.h) Object.assign(P, { st: 'done', why: 'hit', end: i }); // one candle broke it and ran the whole move
      return;
    }
    P.beyond = cv < P.vn ? P.beyond + 1 : 0;
    if (i - P.bi >= armOf(P)) Object.assign(P, { st: 'void', why: 'time', end: i });
    return;
  }
  if (P.st === 'confirmed') {
    if (opp(b, P.s) <= P.vn - P.h) Object.assign(P, { st: 'done', why: 'hit', end: i });
    else if (cv >= P.vn) Object.assign(P, { st: 'failed', why: 'back', end: i });
    else if (i - P.ci >= DB_RUN) Object.assign(P, { st: 'done', why: 'stall', end: i });
  }
}

/** A pattern as doubleHistory gives it (prices, candle indices). */
function plain(P, bars, all) {
  const s = P.s;
  return {
    id: P.id, s, fi: P.fi, ai: P.ai, ap: s * P.va, mi: P.mi, np: s * P.vn, bi: P.bi, bp: s * P.vb, a: P.a, tol: P.tol, h: P.h,
    tp: s * (P.vn - P.h), born: P.born, st: P.st, why: P.why, ci: P.ci, end: P.end, ...(all ? { ft: bars[P.fi].t } : {}),
  };
}

/**
 * A second top forming at the newest finished candle (index last), per side: a swing P1 not used
 * yet whose trough since is deep enough, that price has not gone past since, whose zone no known
 * swing has visited yet (a candle in it with a higher one still pending after it is no swing), with
 * the leg in of rule 5; of several, the one birth would choose (the deepest trough for the closest
 * tops). Its pending second top is the highest of the newest DB_PIVOT candles after the trough
 * (they cannot be a known swing yet), or null.
 */
function openAt(s, list, bars, last, a) {
  const k = DB_PIVOT;
  let best = null;
  for (let x = list.length - 1; x >= 0; x--) {
    const A = list[x];
    if (last + 1 - A.i > DB_SPAN[1]) break;
    if (A.used || last + 1 - A.i < DB_SPAN[0]) continue;
    let mi = -1, mv = Infinity, top = -Infinity;
    for (let m = A.i + 1; m <= last; m++) {
      top = Math.max(top, ext(bars[m], s));
      const v = opp(bars[m], s);
      if (v < mv) { mv = v; mi = m; }
    }
    const depth = A.v - mv;
    if (mi < 0 || depth < DB_DEPTH[0] * a || depth > DB_DEPTH[1] * a) continue;
    const tol = Math.min(DB_EQ.atr * a, DB_EQ.share * depth);
    if (top > A.v + tol) continue; // price went too high since: not this top
    let known = -Infinity, pend = null;
    for (let m = mi + 1; m <= last; m++) {
      const v = ext(bars[m], s);
      if (m <= last - k) known = Math.max(known, v);
      else if (!pend || v > pend.v) pend = { i: m, v };
    }
    if (known >= A.v - tol && !(pend && pend.v > known)) continue; // its zone was visited by a known swing already: that was the second top (or none)
    if (pend && pend.i - A.i < DB_SPAN[0]) pend = null; // too near this P1 to be its second top (only the running candle can be)
    const w = Math.max(last + 1 - A.i, DB_PRIOR);
    let fi = -1, over = false;
    for (let q = A.i - 1; q >= Math.max(0, A.i - w); q--) {
      if (ext(bars[q], s) > A.v + tol) { over = true; break; }
      if (opp(bars[q], s) <= mv) { fi = q; break; }
    }
    if (over || fi < 0) continue;
    // as at birth: the deepest trough for the closest tops wins (with no pending top yet, against its tolerance)
    const score = depth / Math.max(pend ? Math.abs(A.v - pend.v) : tol, 0.05 * a);
    if (best && score <= best.score) continue;
    best = { score, id: `${s > 0 ? 'T' : 'B'}${bars[A.i].t}-?`, s, fi, ai: A.i, ap: s * A.v, mi, np: s * mv, a, tol, pend: pend ? { i: pend.i, p: s * pend.v } : null };
  }
  if (!best) return null;
  const { score, ...open } = best;
  return open;
}

/**
 * The double tops and bottoms of FINISHED candles ({ t, o, h, l, c }, oldest first), read one candle
 * at a time as the rules above say: { t (the newest candle's open time), n (candles read), c (its
 * close), atr (its ATR), pats, open }. pats: every pattern alive at the newest candle or finished in
 * its last DB_KEEP candles (DB_KEEP.void for a void one, DB_KEEP.end else), oldest first, each
 *   { id, s (+1 top, −1 bottom), fi (its left foot: candle index), ai, ap (first top: index, price),
 *     mi, np (the trough: index, and the neckline's price), bi, bp (second top), a (the ATR at its
 *     birth), tol (how far apart its tops may be), h (its height: the mean of its tops beyond the
 *     neckline), tp (the measured move's price), born (the index of the candle it was born on),
 *     st ('armed' | 'confirmed' | 'void' | 'failed' | 'done'), why (DB_WHY, null while alive),
 *     ci (the confirming candle's index, null none), end (the index it ended on, null alive) }
 * open: the second top forming per side (openAt), [top, bottom] with nulls.
 * Indices count from the first candle given. all: every pattern ever born (measures), with ft (its
 * left foot's time).
 */
export function doubleHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, pats: [], open: [null, null] };
  if (n < DB_MIN_CANDLES) return H;
  const atr = atrSeries(bars, DB_ATR), k = DB_PIVOT;
  const pats = [], peaks = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    for (const P of pats) if (P.st === 'armed' || P.st === 'confirmed') step(P, bars, i);
    const j = i - k;
    if (j < k || !(atr[j] > 0)) continue;
    for (const s of [1, -1]) {
      if (!peakAt(bars, j, k, s)) continue;
      const B = { i: j, v: ext(bars[j], s), used: false };
      for (const P of pats) { // a third top at the tops of an armed pattern: a triple top or a range, not a double
        if (P.s === s && P.st === 'armed' && j > P.bi && B.v >= Math.min(P.va, P.vb) - P.tol) {
          Object.assign(P, { st: 'void', why: 'third', end: i });
          B.used = true;
        }
      }
      const list = peaks[s];
      while (list.length && j - list[0].i > DB_SPAN[1]) list.shift();
      if (!B.used) {
        const P = bornAt(s, list, B, bars, atr[j]);
        if (P) {
          P.born = i;
          P.A.used = B.used = true;
          delete P.A;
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
 * What the chart shows of a history H (doubleHistory) and the running candle ({ h, l, c }, or null),
 * or null when there is nothing to read (no ATR). prev: the reading of the last frame (developing
 * marks hold until price is clearly back). Returns { t (H's newest finished candle: the chart draws
 * on its own candles only), a (the ATR), pat } where pat is null (nothing shown) or
 *   { id, s, st (DB_STATES), why, f, p1, tr, p2, ci, end (candles back from the newest finished
 *     candle: −1 is the running one; ci / end null when none), p1p, trp, p2p (prices; trp is the
 *     neckline), tp (the measured move's price), live (DB_LIVE, the running candle's reading: the
 *     neckline giving way now, the tops given way now, back inside now, the move reached now; null) }
 * For 'dev' p2 is the pending second top (a recent candle, or −1 the running one) and tp is null.
 * Only `live` and 'dev' depend on the running candle; everything else changes at a close.
 */
export function doubleReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, back = (i) => (i == null ? null : last - i);
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const was = prev?.pat ?? null;
  const pats = H.pats;
  const armedTop = pats.some((P) => P.s > 0 && P.st === 'armed'), armedBottom = pats.some((P) => P.s < 0 && P.st === 'armed');
  const boxed = armedTop && armedBottom;
  const newest = (xs) => xs.sort((x, y) => eventOf(y) - eventOf(x) || y.s - x.s)[0] ?? null;
  let P = newest(pats.filter((x) => x.st === 'confirmed')) ?? (boxed ? null : newest(pats.filter((x) => x.st === 'armed')));
  let dev = null;
  if (!P && run) dev = devOf(H, run, was);
  if (!P && !dev) P = newest(pats.filter((x) => x.end != null));
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (dev) { out.pat = dev; return out; }
  if (!P) return out;
  out.pat = {
    id: P.id, s: P.s, st: P.st, why: P.why, f: back(P.fi), p1: back(P.ai), tr: back(P.mi), p2: back(P.bi), ci: back(P.ci), end: back(P.end),
    p1p: round(P.ap), trp: round(P.np), p2p: round(P.bp), tp: round(P.tp),
    live: run ? liveOf(P, run, was?.id === P.id ? was.live : null) : null,
  };
  return out;
}

/** The running candle against a pattern: 'break' (closing beyond the armed neckline now), 'over' (closing past the tops now), 'back' (a confirmed one back inside now), 'hit' (its move reached now), or null. */
function liveOf(P, run, was) {
  const s = P.s, cv = s * run.c, vn = s * P.np, top = Math.max(s * P.ap, s * P.bp), hold = DB_HOLD * P.a;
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

/** A second top forming now (H.open against the running candle), as a reading's pattern, or null. */
function devOf(H, run, was) {
  const last = H.n - 1;
  for (const O of H.open) {
    if (!O) continue;
    const s = O.s, va = s * O.ap, hold = was?.st === 'dev' && was.id === O.id ? DB_HOLD * O.a : 0;
    const r = ext(run, s), pv = O.pend ? s * O.pend.p : -Infinity;
    const z = Math.max(r, pv);
    if (s * run.c > va + O.tol || z > va + O.tol || z < va - O.tol - hold) continue;
    const onRun = r >= pv;
    return {
      id: O.id, s, st: 'dev', why: null, f: last - O.fi, p1: last - O.ai, tr: last - O.mi, p2: onRun ? -1 : last - O.pend.i, ci: null, end: null,
      p1p: round(O.ap), trp: round(O.np), p2p: round(s * z), tp: null, live: null,
    };
  }
  return null;
}
