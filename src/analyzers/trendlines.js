/*
 * Micro trendlines of M5 for the floating window's chart: short diagonal lines along the swing lows
 * of a small rising leg (support) and along the swing highs of a small falling leg (resistance),
 * found and drawn by the engine itself. Read from the timeframe's OWN finished candles only, so a
 * line is born, touched, broken or retested when a candle closes, and never changes inside the
 * running candle; the running candle only gives a DEVELOPING reading (trendlineReading: touching,
 * piercing, breaking now), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, TL_ATR candles, src/analyzers/range.js atrSeries)
 * and every slope in ATR per candle, never in a fixed price, so a quiet market and a wild one are
 * read the same way.
 *
 * Swings: fractal swing lows / highs of TL_PIVOT candles on each side (the 5-candle fractal of the
 * I structure, src/analyzers/structure.js INTERNAL_PIVOT), known once those candles have closed,
 * and only when they stand out: the candles on both sides reach at least TL_PIVOT_ATR above a low
 * (below a high). A dip of a few cents between two dojis is no swing.
 *
 * A line is born when a new swing low B is known (a swing high for resistance), through B and an
 * earlier swing low A, when all of:
 *  1. short:   A is TL_SPAN[0] .. TL_SPAN[1] candles before B (a micro leg: 25 minutes to 3 hours);
 *  2. a slope: rising (falling) by TL_SLOPE[0] .. TL_SLOPE[1] ATR per candle: flatter is a range
 *              (the range boxes show those), steeper is a spike that no line holds;
 *  3. clean:   from A up to the candle now, no candle CLOSED beyond the line, and no wick went more
 *              than TL_WICK ATR beyond it (a line cut by the bodies is no line);
 *  4. a leg:   price moved at least TL_LEG ATR away from the line between A and now (a trend
 *              moves; a line that price only hugs is drift, not a trend).
 * Of the A's that qualify the one with the most touches wins, then the longest. A line as good as
 * one already running (within TL_DUP ATR at the candle now and TL_DUP_SLOPE ATR per candle in
 * slope) is not born twice. Once born, a line's two points never move: a later candle can touch,
 * break or end it, but never redraw it (no repaint).
 *
 * Its life, one finished candle at a time (price beyond = below a support, above a resistance):
 *  - touch:   the candle's low (high) comes within TL_TOUCH ATR of the line, or beyond it, and the
 *             candle closes on the line's side. Touches in consecutive candles are one touch. The
 *             two points are its first touches; a line of 2 touches is FORMING (its third touch
 *             confirms it), 3 is ACTIVE, TL_STRONG or more is STRONG;
 *  - pierce:  a close beyond the line by less than TL_BREAK ATR: not broken yet;
 *  - break:   a close TL_BREAK ATR beyond or more, or the TL_BREAK_CLOSES-th close beyond in a row;
 *  - false break: within TL_FAIL.bars candles of the break a candle closes back on the line's side
 *             before price went TL_FAIL.run ATR beyond (wicks too): the line runs on, the break is
 *             kept as a failed one (as a range's failed breakout, src/analyzers/range.js);
 *  - retest:  after a real break (TL_FAIL.bars candles, or price went TL_FAIL.run ATR beyond) and
 *             once price went TL_RETEST.away ATR away (on an EARLIER candle), a candle comes back to
 *             within TL_RETEST.tol ATR of the line from beyond and closes beyond it: the broken line
 *             held from the other side, within TL_RETEST.bars candles of the break;
 *  - end:     a running line without a touch for TL_STALE candles, older than TL_LIFE, or more than
 *             TL_FAR ATR from the close; a broken line not retested in TL_RETEST.bars candles,
 *             TL_KEEP candles after its retest, or as soon as price closes back across it after a
 *             real break (it means nothing either way then).
 *
 * Which lines the chart shows (trendlineReading), from the lines alive at the newest finished
 * candle, the same way every time (no memory of what was shown before, so nothing flickers):
 * per side the running line with the best score (touches, length, a recent touch, no pierces,
 * near the price), at most TL_SHOW.side per side, none farther than TL_SHOW.far ATR from the
 * price; a FORMING line only while the market moves (the efficiency of the last TL_CHOP.n closes is
 * TL_CHOP.er or more: in a choppy market every two swings make a line, and none means much); and
 * the newest broken or retested line that had been confirmed (3 touches), at most TL_SHOW.events,
 * unless it lies within TL_EVENT_APART ATR of a line shown (two lines in one place read as one).
 *
 * Heavy work once per candle: trendlineHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only trendlineReading, a few lines against the
 * running candle. Measured, not a forecast: a line says where price turned before, nothing more.
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const TL_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const TL_PIVOT = INTERNAL_PIVOT;
/** A swing low's candles on both sides reach at least this far above it (a high's below it), in ATR. */
export const TL_PIVOT_ATR = 0.3;
/** Candles between a line's two points, fewest and most. */
export const TL_SPAN = Object.freeze([5, 36]);
/** A line's slope, ATR per candle, least and most. */
export const TL_SLOPE = Object.freeze([0.03, 0.8]);
/** How far a wick may cross a line between its points, in ATR (no close may). */
export const TL_WICK = 0.15;
/** How far price must move away from the line between its first point and its birth, in ATR. */
export const TL_LEG = 1;
/** A low (high) this close to the line, in ATR, is a touch. */
export const TL_TOUCH = 0.2;
/** A close this far beyond the line, in ATR, breaks it at once. */
export const TL_BREAK = 0.25;
/** Or this many closes beyond it in a row. */
export const TL_BREAK_CLOSES = 2;
/** A break fails when price closes back within `bars` candles before it went `run` ATR beyond. */
export const TL_FAIL = Object.freeze({ bars: 3, run: 1 });
/** A retest: back to within `tol` ATR of the broken line, after price went `away` ATR away, within `bars` candles. */
export const TL_RETEST = Object.freeze({ bars: 12, tol: 0.25, away: 0.5 });
/** Touches that make a line STRONG. */
export const TL_STRONG = 4;
/** A running line ends after this many candles without a touch, */
export const TL_STALE = 30;
/** this many candles after its birth, */
export const TL_LIFE = 120;
/** or this far from the close, in ATR. */
export const TL_FAR = 4;
/** A broken line stays this many candles after its retest. */
export const TL_KEEP = 6;
/** Not born twice: a new line this close to a running one (ATR at the candle now, ATR per candle in slope). */
export const TL_DUP = 0.3;
export const TL_DUP_SLOPE = 0.06;
/** Shown: per side, broken / retested lines, and none farther than `far` ATR from the price. */
export const TL_SHOW = Object.freeze({ side: 1, events: 1, far: 2.5 });
/** A broken or retested line is shown beside a running one of its side only this far from it (ATR at the candle now). */
export const TL_EVENT_APART = 0.6;
/** A FORMING line is shown only while the efficiency ratio of the last n closes is er or more. */
export const TL_CHOP = Object.freeze({ n: 12, er: 0.2 });
/** Fewest finished candles before any line: the ATR, then room for a leg. */
export const TL_MIN_CANDLES = TL_ATR + 2 * TL_PIVOT + TL_SPAN[0] + 2;

/** The display states of a line (trendlineReading): running FORMING / ACTIVE / STRONG, then BROKEN, RETEST. */
export const TL_STATES = Object.freeze(['forming', 'active', 'strong', 'broken', 'retest']);
/** The running candle's developing reading of a shown line. */
export const TL_LIVE = Object.freeze(['touch', 'pierce', 'break', 'retest']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);

/** The line's price at candle index m. */
const at = (L, m) => L.ap + L.slope * (m - L.ai);

/**
 * Where a candle is against a line of side d (+1 support, −1 resistance), in ATR a: gc its close
 * (positive: on the line's side), gx its near extreme (the low of a support's candle) and go its far
 * extreme (the high), each positive on the line's side.
 */
function gaps(d, b, v, a) {
  return { gc: (d * (b.c - v)) / a, gx: (d * ((d > 0 ? b.l : b.h) - v)) / a, go: (d * ((d > 0 ? b.h : b.l) - v)) / a };
}

/** Kaufman's efficiency ratio of the n closes up to index i (1: one straight move, near 0: back and forth); null when too few. */
export function efficiency(bars, i, n = TL_CHOP.n) {
  if (i < n) return null;
  let path = 0;
  for (let k = i - n + 1; k <= i; k++) path += Math.abs(bars[k].c - bars[k - 1].c);
  return path > 0 ? Math.abs(bars[i].c - bars[i - n].c) / path : 0;
}

/** Whether candle j is a swing low (side +1) or high (−1) of k candles on each side that stands out by TL_PIVOT_ATR × a. */
function swingAt(bars, j, k, side, a) {
  const b = bars[j];
  let far = Infinity;
  for (const dir of [-1, 1]) {
    let reach = -Infinity;
    for (let s = 1; s <= k; s++) {
      const o = bars[j + dir * s];
      if (side > 0 ? !(dir < 0 ? b.l < o.l : b.l <= o.l) : !(dir < 0 ? b.h > o.h : b.h >= o.h)) return false;
      reach = Math.max(reach, side > 0 ? o.h - b.l : b.h - o.l);
    }
    far = Math.min(far, reach);
  }
  return far >= TL_PIVOT_ATR * a;
}

/**
 * The best line through the new swing B and an earlier swing of the same kind (pts, oldest first),
 * checked against the candles up to index i: { ai, ap, bi, bp, slope, touches } or null.
 */
function bestLine(d, pts, B, bars, i, a) {
  let best = null;
  for (let k = pts.length - 1; k >= 0; k--) {
    const A = pts[k], span = B.i - A.i;
    if (span < TL_SPAN[0]) continue;
    if (span > TL_SPAN[1]) break;
    const slope = (B.p - A.p) / span, sa = (d * slope) / a;
    if (sa < TL_SLOPE[0] || sa > TL_SLOPE[1]) continue;
    const L = { ai: A.i, ap: A.p, slope };
    let ok = true, leg = 0, last = A.i;
    const touches = [A.i];
    for (let m = A.i + 1; m <= i && ok; m++) {
      const g = gaps(d, bars[m], at(L, m), a);
      if (g.gc < 0 || g.gx < -TL_WICK) ok = false;
      else {
        leg = Math.max(leg, g.go);
        if (m === B.i) { if (m - last > 1 || touches.length === 1) touches.push(m); else touches[touches.length - 1] = m; last = m; }
        else if (g.gx <= TL_TOUCH) { if (m - last > 1) touches.push(m); last = m; }
      }
    }
    if (!ok || leg < TL_LEG) continue;
    if (!touches.includes(B.i)) touches.push(B.i);
    touches.sort((x, y) => x - y);
    const score = touches.length * 100 + span;
    if (!best || score > best.score) best = { ai: A.i, ap: A.p, bi: B.i, bp: B.p, slope, touches, last, score };
  }
  return best;
}

/** One finished candle i (ATR a) read against a line, which it changes in place. */
function step(L, bars, i, a) {
  const g = gaps(L.d, bars[i], at(L, i), a);
  if (L.st === 'active') {
    if (g.gc < -TL_BREAK || (g.gc < 0 && L.beyond + 1 >= TL_BREAK_CLOSES)) {
      Object.assign(L, { st: 'broken', brk: i, run: Math.max(0, -g.gx), beyond: 0, sure: false });
      return;
    }
    if (g.gc < 0) { L.beyond++; L.pierces.push(i); return; }
    L.beyond = 0;
    if (g.gx <= TL_TOUCH) {
      if (i - L.last > 1) L.touches.push(i);
      L.last = i;
    } else if (i - L.last > TL_STALE || i - L.born > TL_LIFE || g.gc > TL_FAR) { L.st = 'dead'; L.end = i; }
    return;
  }
  if (L.st === 'broken') {
    const away = L.run; // how far price went beyond before this candle: a retest comes back after it went away, never on the same candle
    L.run = Math.max(L.run, -g.gx);
    if (!L.sure) {
      if (g.gc >= 0 && L.run < TL_FAIL.run) { // back on its side before it went far: a false break
        L.fails.push(L.brk);
        Object.assign(L, { st: 'active', last: i, brk: null, run: 0 });
        return;
      }
      if (i - L.brk >= TL_FAIL.bars || L.run >= TL_FAIL.run) L.sure = true;
    }
    if (L.sure) {
      if (g.gc >= 0) { L.st = 'dead'; L.end = i; return; } // closed back across after a real break
      if (away >= TL_RETEST.away && g.go >= -TL_RETEST.tol && i > L.brk) { L.st = 'retest'; L.rt = i; return; }
      if (i - L.brk > TL_RETEST.bars) { L.st = 'dead'; L.end = i; }
    }
    return;
  }
  if (L.st === 'retest') {
    if (g.gc >= 0 || i - L.rt >= TL_KEEP) { L.st = 'dead'; L.end = i; }
  }
}

/**
 * The trendlines of FINISHED candles ({ t, o, h, l, c }, oldest first), read one candle at a time
 * as the rules above say: { t (the newest candle's open time), n (candles read), c (its close),
 * atr (its ATR), er (the efficiency of its last TL_CHOP.n closes), lines }. lines: every line
 * still alive at the newest candle, oldest first, each
 *   { id, d (+1 support, −1 resistance), ai, ap (its first point: candle index, price), bi, bp (its
 *     second point), slope (price per candle), born (the index of the candle it was born on),
 *     st ('active' | 'broken' | 'retest'), touches (indices), pierces (indices of closes a little
 *     beyond), fails (indices of the candles of breaks that failed), brk (the break's index, null
 *     none), sure (the break is real), rt (the retest's index, null none) }
 * Indices count from the first candle given. The same candles always give the same lines, and a
 * candle more never moves a line: it may only add a touch, break, retest or end it.
 * all: also the lines that ended (st 'dead', with end), for measures (mockups/trendlines/tools/scan.mjs).
 */
export function trendlineHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, er: null, lines: [] };
  if (n < TL_MIN_CANDLES) return H;
  const atr = atrSeries(bars, TL_ATR), k = TL_PIVOT;
  const lines = [], pts = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    const a = atr[i];
    if (!(a > 0)) continue;
    for (const L of lines) if (L.st !== 'dead') step(L, bars, i, a);
    const j = i - k;
    if (j < k) continue;
    for (const d of [1, -1]) {
      if (!swingAt(bars, j, k, d, a)) continue;
      const P = pts[d], B = { i: j, p: d > 0 ? bars[j].l : bars[j].h };
      while (P.length && j - P[0].i > TL_SPAN[1]) P.shift();
      const best = bestLine(d, P, B, bars, i, a);
      P.push(B);
      if (!best) continue;
      const dup = lines.some((L) => L.d === d && L.st === 'active' && Math.abs(at(L, i) - at(best, i)) <= TL_DUP * a
        && Math.abs(L.slope - best.slope) <= TL_DUP_SLOPE * a);
      if (dup) continue;
      lines.push({ id: `${d > 0 ? 'S' : 'R'}${bars[best.ai].t}-${bars[best.bi].t}`, d, ai: best.ai, ap: best.ap, bi: best.bi, bp: best.bp,
        slope: best.slope, born: i, st: 'active', touches: best.touches, last: best.last, beyond: 0, pierces: [], fails: [],
        brk: null, run: 0, sure: false, rt: null, end: null });
    }
  }
  const last = n - 1;
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.er = efficiency(bars, last);
  H.lines = lines.filter((L) => all || L.st !== 'dead').map((L) => ({
    id: L.id, d: L.d, ai: L.ai, ap: L.ap, bi: L.bi, bp: L.bp, slope: L.slope, born: L.born, st: L.st,
    touches: L.touches.slice(), pierces: L.pierces.slice(), fails: L.fails.slice(), brk: L.brk, sure: L.sure, rt: L.rt,
    ...(all ? { end: L.end } : {}),
  }));
  return H;
}

/** A line's score among the running ones (higher is shown first): touches, length, a recent touch, no pierces, near the price. */
function scoreOf(L, last, dist) {
  const span = Math.min(40, L.touches.at(-1) - L.ai);
  return (L.touches.length - 2) * 1.2 + span / 20 - (last - L.touches.at(-1)) / 24 - L.pierces.length * 0.4 - dist * 0.3;
}

const round = (x, k = 100) => Math.round(x * k) / k;

/**
 * What the chart shows of a history H (trendlineHistory) and the running candle ({ h, l, c }, or
 * null), or null when there is nothing to show (no line, no ATR). prev: the reading of the last
 * frame (its developing states hold until price is clearly back: no flicker on the edge).
 * Returns { t (H's newest finished candle: the chart draws the lines only on its own candles),
 * a (the ATR), lines }, each line
 *   { id, d, b0, p0 (its first point: candles back from the newest finished candle, price),
 *     s (price per candle), touches (candles back), fails (candles back of failed breaks),
 *     st (TL_STATES), brk (candles back of its break, null none), sure, rt (of its retest, null),
 *     main (true: its side's best line; false: a broken or retested one shown beside them),
 *     live (TL_LIVE: the running candle touches / pierces / breaks / retests it; null none) }
 * Only the live states depend on the running candle; everything else changes at a close.
 */
export function trendlineReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.lines) || !(H.atr > 0) || !Number.isFinite(H.c) || !H.n) return null;
  const last = H.n - 1, a = H.atr, c = H.c;
  const back = (i) => last - i;
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const prevLive = new Map((prev?.lines ?? []).map((x) => [x.id, x.live]));
  const shown = [];
  for (const d of [1, -1]) {
    const cands = H.lines.filter((L) => L.d === d && L.st === 'active').map((L) => {
      const dist = (d * (c - at(L, last))) / a;
      return { L, dist, score: scoreOf(L, last, dist) };
    }).filter((x) => x.dist >= -TL_BREAK && x.dist <= TL_SHOW.far && (x.L.touches.length >= 3 || (H.er ?? 0) >= TL_CHOP.er));
    cands.sort((x, y) => y.score - x.score || x.L.born - y.L.born);
    for (const x of cands.slice(0, TL_SHOW.side)) shown.push({ L: x.L, main: true });
  }
  // the newest broken or retested line that had been confirmed (3 touches), unless it lies on a line shown (one line, not two)
  const near = (L) => shown.some(({ L: M }) => M.d === L.d && Math.abs(at(M, last) - at(L, last)) <= TL_EVENT_APART * a);
  const events = H.lines.filter((L) => (L.st === 'broken' || L.st === 'retest') && L.touches.length >= 3 && !near(L))
    .sort((x, y) => (y.rt ?? y.brk) - (x.rt ?? x.brk));
  for (const L of events.slice(0, TL_SHOW.events)) shown.push({ L, main: false });
  if (!shown.length) return { t: H.t, a: round(a), lines: [] };
  return {
    t: H.t,
    a: round(a),
    lines: shown.map(({ L, main }) => {
      const st = L.st === 'active' ? (L.touches.length >= TL_STRONG ? 'strong' : L.touches.length >= 3 ? 'active' : 'forming') : L.st;
      return {
        id: L.id, d: L.d, b0: back(L.ai), p0: round(L.ap), s: round(L.slope, 1e4), touches: L.touches.map(back), fails: L.fails.map(back),
        st, brk: L.brk == null ? null : back(L.brk), sure: Boolean(L.sure), rt: L.rt == null ? null : back(L.rt), main,
        live: run ? liveOf(L, at(L, last + 1), run, a, prevLive.get(L.id) ?? null) : null,
      };
    }),
  };
}

/**
 * The running candle against a shown line whose price at the running candle is v: 'break' (closing
 * TL_BREAK ATR beyond now), 'pierce' (beyond by less), 'touch' (its low / high reached the line),
 * for a broken line 'retest' (back at it from beyond), or null. A 'break' or 'pierce' holds until
 * the price is 0.1 ATR back on the line's side (no flicker on the edge).
 */
function liveOf(L, v, run, a, was) {
  const g = gaps(L.d, run, v, a);
  if (L.st === 'active') {
    const hold = (was === 'break' || was === 'pierce') ? 0.1 : 0;
    if (g.gc < -TL_BREAK) return 'break';
    if (g.gc < hold) return was === 'break' && g.gc < 0 ? 'break' : 'pierce';
    return g.gx <= TL_TOUCH ? 'touch' : null;
  }
  if (L.st === 'broken' && L.sure && g.go >= -TL_RETEST.tol && g.gc < 0) return 'retest';
  return null;
}
