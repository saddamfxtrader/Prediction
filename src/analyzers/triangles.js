/*
 * Triangles (ascending, descending, symmetrical) and wedges (rising, falling) of M5 for the floating
 * window's chart, found and followed by the engine itself: two edges that come closer, price going
 * from one to the other. Written as the double tops (src/analyzers/doubles.js) are: the same swings,
 * the same ATR, the same life, the same no-repaint rule.
 *
 * Read from the timeframe's OWN finished candles only, so a pattern is born, confirmed, voided,
 * failed or finished when a candle closes, and never changes inside the running candle; the running
 * candle only gives a DEVELOPING reading (triangleReading: its last touch forming, an edge giving way
 * now, ...), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, TR_ATR candles: src/analyzers/range.js atrSeries) or a
 * share of the pattern's own width, never a fixed price. A pattern uses the ATR at its last touch,
 * kept for its whole life, so its margins never move after it is born.
 *
 * Swings: the fractal swing highs / lows of the I structure (src/analyzers/structure.js: TR_PIVOT =
 * INTERNAL_PIVOT candles on each side), known once those candles have closed.
 *
 * A pattern is born when a new swing is known that is the last touch of one of its edges: the upper
 * edge is the line through two swing highs, the lower edge the line through two swing lows, and
 *  1. size:     TR_SPAN[0] .. TR_SPAN[1] candles from the first touch to the last (1 hour to 3 hours
 *               20 minutes of M5: it fits on the chart whole), both edges begun by TR_START of the way;
 *  2. width:    at its first touch the edges are TR_WIDE[0] .. TR_WIDE[1] ATR apart (less is noise,
 *               more a big swing);
 *  3. closing:  by the last touch they came closer by TR_CLOSE[0] .. TR_CLOSE[1] of that width (less
 *               is a channel or a range, more leaves no room to break);
 *  4. touches:  the swings within TR_TOUCH ATR of an edge are its touches. Read in order, price went
 *               from one edge to the other at least TR_LEGS times: high, low, high, low, high (or the mirror);
 *  5. clean:    from the first touch to the last no candle closed beyond an edge, no wick went more
 *               than TR_WICK ATR beyond one.
 *  Of several the one with the most touches wins, then the widest. A swing that is already a touch a
 *  pattern's edges were drawn through starts no other.
 *
 * Its form, by how far each edge moves from the first touch to the last (TR_FLAT of the width or less
 * is flat): 'asc' a flat top, the lows rising; 'desc' a flat bottom, the highs falling; 'sym' the
 * highs falling, the lows rising; 'rise' a rising wedge (both rising, the lows faster); 'fall' a
 * falling wedge (both falling, the highs faster).
 *
 * Its life, one finished candle at a time. It may break either way (the books' sides are not
 * assumed: `s` is 0 until it breaks, then +1 up or −1 down):
 *  - ARMED     from its birth: the edges stand, neither broken.
 *  - CONFIRMED a close TR_CONFIRM.atr ATR beyond an edge, or the TR_CONFIRM.closes-th close beyond the
 *              same edge in a row (the other engines' own way to call a break).
 *  - VOID      (armed only) no break by TR_ROOM of the way from its first touch to the tip where the
 *              edges meet, or within TR_ARM candles of its last touch ('time').
 *  - FAILED    (confirmed only) a close back at or inside the edge it broke (carried on, held level
 *              past the tip) before the measured move was reached: the break did not hold.
 *  - DONE      (confirmed only) the measured move was reached ('hit': a wick at the break price plus
 *              the pattern's width at its first touch: geometry, not advice), or TR_RUN candles
 *              passed without either ('stall').
 *  A finished pattern stays on the chart TR_KEEP.end candles (a void one TR_KEEP.void), then it is gone.
 *
 * Which pattern the engine reads (triangleReading), the same way every time: at most ONE. A confirmed
 * one still running first, then an armed one, then one whose last touch is forming now (developing),
 * then one that finished in the last TR_KEEP candles; the newest of its kind.
 *
 * No repaint: a pattern's id is the times of the four swings its edges go through; its edges, width
 * and margins are fixed at birth. A new candle may only confirm, void, fail or finish it.
 *
 * Heavy work once per candle: triangleHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only triangleReading. Measured, not a forecast (README).
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const TR_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const TR_PIVOT = INTERNAL_PIVOT;
/** Candles from the first touch to the last, fewest and most (M5: 1 hour to 3 hours 20 minutes). */
export const TR_SPAN = Object.freeze([12, 40]);
/** Both edges' first touches lie within this share of the way from the first touch to the last. */
export const TR_START = 0.5;
/** The edges' distance at the first touch, in ATR, least and most. */
export const TR_WIDE = Object.freeze([1.5, 7]);
/** How much of that width is gone by the last touch, least and most. */
export const TR_CLOSE = Object.freeze([0.35, 0.8]);
/** An edge that moves this share of the width or less from the first touch to the last is flat. */
export const TR_FLAT = 0.15;
/** A swing within this many ATR of an edge is a touch. */
export const TR_TOUCH = 0.2;
/** Times price went from one edge to the other, fewest: 4 is five touches in turn. */
export const TR_LEGS = 4;
/** A wick may stand this many ATR beyond an edge before the last touch. */
export const TR_WICK = 0.25;
/** Armed: an edge must break within this many candles of the last touch ... */
export const TR_ARM = 24;
/** ... and before this share of the way from the first touch to the tip. */
export const TR_ROOM = 0.9;
/** Confirmed: a close `atr` ATR beyond an edge, or the `closes`-th close beyond the same one in a row. */
export const TR_CONFIRM = Object.freeze({ atr: 0.25, closes: 2 });
/** A confirmed pattern runs at most this many candles. */
export const TR_RUN = 24;
/** A finished pattern stays on the chart this many candles: a void one briefly, a failed or done one longer. */
export const TR_KEEP = Object.freeze({ void: 3, end: 6 });
/** Developing marks hold until price is this far (ATR) back: no flicker on the edge. */
export const TR_HOLD = 0.1;
/** Fewest finished candles before any pattern: the ATR, then room for one. */
export const TR_MIN_CANDLES = TR_ATR + TR_SPAN[0] + 2 * TR_PIVOT;

/** The forms: triangles with a flat top, a flat bottom, neither; the rising and the falling wedge. */
export const TR_FORMS = Object.freeze(['asc', 'desc', 'sym', 'rise', 'fall']);
/** The states triangleReading gives: developing, then the life of a pattern. */
export const TR_STATES = Object.freeze(['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
/** Why a pattern ended (void: time; failed: back; done: hit / stall). */
export const TR_WHY = Object.freeze(['time', 'back', 'hit', 'stall']);
/** The running candle's developing reading of the pattern shown. */
export const TR_LIVE = Object.freeze(['up', 'down', 'back', 'hit']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
/** A candle's extreme at an edge: its high at the upper one (s +1), its low at the lower one (−1), × s. */
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const keepOf = (P) => (P.st === 'void' ? TR_KEEP.void : TR_KEEP.end);
const round = (x, k = 100) => Math.round(x * k) / k;
/** An edge { i, p, k } at candle i. */
const at = (E, i) => E.p + E.k * (i - E.i);
/** The edge an s break goes through, carried on to candle i and held level past the tip. */
const broken = (P, s, i) => at(s > 0 ? P.up : P.lo, Math.min(i, P.tip));

/** Whether candle j is a swing high (s +1) or low (−1) of k candles on each side: the rule of src/analyzers/structure.js. */
function peakAt(bars, j, k, s) {
  const v = ext(bars[j], s);
  for (let d = 1; d <= k; d++) if (!(v > ext(bars[j - d], s) && v >= ext(bars[j + d], s))) return false;
  return true;
}

/** The form of edges that move du and dv (shares of the width) while they come closer. */
function formOf(du, dv) {
  if (du < -TR_FLAT) return dv > TR_FLAT ? 'sym' : dv < -TR_FLAT ? 'fall' : 'desc';
  return du > TR_FLAT ? 'rise' : 'asc';
}

/**
 * The clearest pattern whose last touch is the swing X ({ i, p }) of side s, or null. own, other: the
 * earlier swings of X's side and of the other one, oldest first; bars: candles that hold them all; a:
 * the ATR at X; slack: how much wider the limits are (a developing reading held). It is given as
 * { form, up, lo (the edges { i, p, k }), x0 (first touch), x1 (X), tip, w, n (touches), pts (its four swings) }.
 */
function seek(s, X, own, other, bars, a, slack = 0) {
  let best = null;
  const from = X.i - TR_SPAN[1], near = (list) => list.filter((S) => S.i >= from && S.i < X.i && !S.used);
  const mine = near(own), them = near(other), tol = (TR_TOUCH + slack) * a, wick = (TR_WICK + slack) * a;
  for (const Y of mine) {
    const E = { i: Y.i, p: Y.p, k: (X.p - Y.p) / (X.i - Y.i) };
    for (let q = them.length - 1; q > 0; q--) {
      const D = them[q];
      if (D.i <= Y.i) break; // the other edge's last touch lies between these two
      for (let r = q - 1; r >= 0; r--) {
        const C = them[r], F = { i: C.i, p: C.p, k: (D.p - C.p) / (D.i - C.i) };
        const up = s > 0 ? E : F, lo = s > 0 ? F : E, x0 = Math.min(Y.i, C.i), span = X.i - x0;
        if (span < TR_SPAN[0] || Math.max(Y.i, C.i) - x0 > TR_START * span) continue;
        const w = at(up, x0) - at(lo, x0), du = (up.k * span) / w, dv = (lo.k * span) / w;
        if (!(w >= TR_WIDE[0] * a && w <= TR_WIDE[1] * a) || dv - du < TR_CLOSE[0] - slack || dv - du > TR_CLOSE[1]) continue;
        let clean = true;
        for (let m = x0; m <= X.i && clean; m++) {
          const b = bars[m], u = at(up, m), l = at(lo, m);
          clean = b.h <= u + wick && b.l >= l - wick && b.c <= u && b.c >= l;
        }
        if (!clean) continue;
        const touch = [...mine, X].filter((S) => S.i >= x0 && Math.abs(S.p - at(E, S.i)) <= tol).map((S) => [S.i, 1])
          .concat(them.filter((S) => S.i >= x0 && Math.abs(S.p - at(F, S.i)) <= tol).map((S) => [S.i, 0])).sort((p, z) => p[0] - z[0]);
        let legs = 0;
        for (let m = 1; m < touch.length; m++) legs += touch[m][1] !== touch[m - 1][1] ? 1 : 0;
        if (legs < TR_LEGS || (best && (touch.length < best.n || (touch.length === best.n && w <= best.w)))) continue;
        best = { form: formOf(du, dv), up, lo, x0, x1: X.i, tip: x0 + w / (lo.k - up.k), w, n: touch.length, pts: [Y, C, D, X] };
      }
    }
  }
  return best;
}

/** The last candle a pattern may still break on. */
const lastRoom = (P) => Math.min(P.x1 + TR_ARM, Math.floor(P.x0 + TR_ROOM * (P.tip - P.x0)));

/** One finished candle i read against a pattern, which it changes in place. */
function step(P, bars, i) {
  if (i <= P.x1) return;
  const b = bars[i];
  if (P.st === 'armed') {
    const s = b.c > at(P.up, i) ? 1 : b.c < at(P.lo, i) ? -1 : 0;
    P.beyond = s && Math.sign(P.beyond) === s ? P.beyond + s : s;
    if (s) {
      const v = broken(P, s, i);
      if (s * (b.c - v) > TR_CONFIRM.atr * P.a || Math.abs(P.beyond) >= TR_CONFIRM.closes) {
        Object.assign(P, { st: 'confirmed', s, ci: i, np: v, tp: v + s * P.w });
        if (ext(b, s) >= s * P.tp) Object.assign(P, { st: 'done', why: 'hit', end: i }); // one candle broke out and ran the whole move
        return;
      }
    }
    if (i >= lastRoom(P)) Object.assign(P, { st: 'void', why: 'time', end: i });
    return;
  }
  if (P.st === 'confirmed') {
    if (ext(b, P.s) >= P.s * P.tp) Object.assign(P, { st: 'done', why: 'hit', end: i });
    else if (P.s * (b.c - broken(P, P.s, i)) <= 0) Object.assign(P, { st: 'failed', why: 'back', end: i });
    else if (i - P.ci >= TR_RUN) Object.assign(P, { st: 'done', why: 'stall', end: i });
  }
}

/** A pattern as triangleHistory gives it. */
const plain = ({ beyond, ...P }) => ({ ...P, up: { ...P.up }, lo: { ...P.lo } });

/**
 * The triangles and wedges of FINISHED candles ({ t, o, h, l, c }, oldest first), read one candle at
 * a time as the rules above say: { t (the newest candle's open time), n (candles read), c (its
 * close), atr (its ATR), pats, open }. pats: every pattern alive at the newest candle or finished in
 * its last TR_KEEP candles, oldest first, each
 *   { id, form (TR_FORMS), s (0 until it breaks, then the way it broke), up, lo (its edges: the line
 *     through candle i at price p, k a candle), x0, x1 (its first and last touch), tip (where the
 *     edges meet, not whole), w (its width at x0), n (touches at birth), a (the ATR at x1), born, st,
 *     why (TR_WHY, null while alive), ci (the breaking candle, null none), np (the edge's price there),
 *     tp (the measured move's price, null before), end (null alive) }
 * open: what a last touch forming now is read from (devOf): { from (index of bars[0]), bars, hi, lo
 * (the known swings), pend (the highest and the lowest of the newest TR_PIVOT candles) }, or null.
 * Indices count from the first candle given. all: every pattern ever born (measures).
 */
export function triangleHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, pats: [], open: null };
  if (n < TR_MIN_CANDLES) return H;
  const atr = atrSeries(bars, TR_ATR), k = TR_PIVOT, pats = [], swings = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    for (const P of pats) if (P.st === 'armed' || P.st === 'confirmed') step(P, bars, i);
    const j = i - k;
    if (j < k || !(atr[j] > 0)) continue;
    for (const s of [1, -1]) {
      if (!peakAt(bars, j, k, s)) continue;
      const X = { i: j, p: s * ext(bars[j], s), used: false }, own = swings[s];
      while (own.length && j - own[0].i > TR_SPAN[1]) own.shift();
      const F = seek(s, X, own, swings[-s], bars, atr[j]);
      if (F) {
        const { pts, ...rest } = F, P = { id: `${pts.map((S) => bars[S.i].t).sort((x, y) => x - y).join('-')}`, s: 0, ...rest, a: atr[j], born: i, st: 'armed', why: null, beyond: 0, ci: null, np: null, tp: null, end: null };
        if (lastRoom(P) > i) {
          for (const S of pts) S.used = true;
          pats.push(P);
          for (let m = j + 1; m <= i && (P.st === 'armed' || P.st === 'confirmed'); m++) step(P, bars, m);
        }
      }
      own.push(X);
    }
  }
  const last = n - 1;
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = pats.filter((P) => all || P.end == null || last - P.end <= keepOf(P)).map(plain);
  if (H.atr) H.open = openAt(swings, bars, last);
  return H;
}

/** What a last touch forming now is read from: the candles and the unused swings it may reach back to, counted from `from`. */
function openAt(swings, bars, last) {
  const from = Math.max(0, last + 1 - TR_SPAN[1]), of = (s) => swings[s].filter((S) => S.i >= from && !S.used).map((S) => ({ i: S.i - from, p: S.p }));
  return { from, bars: bars.slice(from).map(({ t, h, l, c }) => ({ t, h, l, c })), hi: of(1), lo: of(-1) };
}

/** The newest event of a pattern (its end, its break, its birth): the newest of a kind is shown. */
const eventOf = (P) => P.end ?? P.ci ?? P.born;

/**
 * What the engine reads of a history H (triangleHistory) and the running candle ({ h, l, c }, or null),
 * or null when there is nothing to read (no ATR). prev: the reading of the last frame. Returns
 * { t (H's newest finished candle), a (the ATR), pat } where pat is null (nothing) or
 *   { kind 'tri', form, id, s, st (TR_STATES), why, x1 (its last touch), ci, end (candles back from the newest
 *     finished candle: −1 is the running one; ci / end null when none), tip (candles back, not whole:
 *     ahead of the chart it is under 0), xu, u0, xl, l0 (where each edge begins, the older of the two
 *     swings it goes through: candles back, price), u1, l1 (the edges' prices at x1), np, tp (the break's price and the measured move's, null before), live (TR_LIVE, the
 *     running candle's reading: closing over the upper edge now, under the lower one now, a broken
 *     one back inside now, the move reached now; null) }
 * For 'dev' x1 is the pending last touch (a recent candle, or −1 the running one) and side the edge it is on.
 */
export function triangleReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, back = (i) => (i == null ? null : last - i);
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const was = prev?.pat ?? null, newest = (xs) => xs.sort((x, y) => eventOf(y) - eventOf(x) || y.x0 - x.x0)[0] ?? null;
  let P = newest(H.pats.filter((x) => x.st === 'confirmed')) ?? newest(H.pats.filter((x) => x.st === 'armed'));
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (!P && run) out.pat = devOf(H, run, was);
  if (out.pat) return out;
  P ??= newest(H.pats.filter((x) => x.end != null));
  if (!P) return out;
  out.pat = {
    kind: 'tri', form: P.form, id: P.id, s: P.s, st: P.st, why: P.why, x1: back(P.x1), ci: back(P.ci), end: back(P.end), ...edges(P, last),
    np: P.np == null ? null : round(P.np), tp: P.tp == null ? null : round(P.tp), side: 0, live: run ? liveOf(P, run, last, was?.id === P.id ? was.live : null) : null,
  };
  return out;
}

/** The edges as a reading gives them. */
const edges = ({ up, lo, x1, tip }, last) => ({ tip: round(last - tip), xu: last - up.i, u0: round(up.p), u1: round(at(up, x1)), xl: last - lo.i, l0: round(lo.p), l1: round(at(lo, x1)) });

/** The running candle against a pattern: 'up' / 'down' (closing beyond an armed edge now), 'back' (a broken one back inside now), 'hit' (its move reached now), or null. */
function liveOf(P, run, last, was) {
  const i = last + 1, hold = TR_HOLD * P.a;
  if (P.st === 'armed') {
    if (run.c > at(P.up, i) - (was === 'up' ? hold : 0)) return 'up';
    if (run.c < at(P.lo, i) + (was === 'down' ? hold : 0)) return 'down';
    return null;
  }
  if (P.st === 'confirmed') {
    if (ext(run, P.s) >= P.s * P.tp) return 'hit';
    if (P.s * (run.c - broken(P, P.s, i)) <= (was === 'back' ? hold : 0)) return 'back';
  }
  return null;
}

/** A pattern whose last touch is forming now (the extreme of the newest TR_PIVOT finished candles and the running one, no known swing yet), as a reading's pattern, or null. */
function devOf(H, run, was) {
  const O = H.open;
  if (!O) return null;
  const last = H.n - 1, bars = [...O.bars, run], e = bars.length - 1;
  let best = null;
  for (const s of [1, -1]) {
    let j = e;
    for (let m = e - 1; m >= Math.max(0, e - TR_PIVOT); m--) if (ext(bars[m], s) >= ext(bars[j], s)) j = m;
    if (j < TR_PIVOT || [1, 2].some((d) => !(ext(bars[j], s) > ext(bars[j - d], s)))) continue; // no swing whatever comes
    const X = { i: j, p: s * ext(bars[j], s) }, own = s > 0 ? O.hi : O.lo, other = s > 0 ? O.lo : O.hi;
    const idOf = (F) => `${F.pts.slice(0, 3).map((S) => O.bars[S.i].t).sort((x, y) => x - y).join('-')}-?`;
    let F = seek(s, X, own, other, bars, H.atr);
    if (!F && was?.st === 'dev') { F = seek(s, X, own, other, bars, H.atr, TR_HOLD); if (F && idOf(F) !== was.id) F = null; }
    if (!F || run.c > at(F.up, e) || run.c < at(F.lo, e) || (best && F.n <= best.F.n)) continue;
    best = { F, s, id: idOf(F) };
  }
  if (!best) return null;
  const { F, s, id } = best, shift = (E) => ({ ...E, i: E.i + O.from }), P = { up: shift(F.up), lo: shift(F.lo), x1: F.x1 + O.from, tip: F.tip + O.from };
  return { kind: 'tri', form: F.form, id, s: 0, st: 'dev', why: null, x1: last - P.x1, ci: null, end: null, ...edges(P, last), np: null, tp: null, side: s, live: null };
}
