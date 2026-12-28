/*
 * Bull pennants and bear pennants of M5 for the floating window's chart, found and followed by the
 * engine itself: a pole (a fast, strong leg) and a pennant (a small triangle at its top, its highs
 * falling and its lows rising). Written as the flags (src/analyzers/flags.js) are: the same pole, the
 * same swings, the same ATR, the same life, the same no-repaint rule; only its lower edge rises, where
 * a flag's falls with the upper one.
 *
 * Read from the timeframe's OWN finished candles only, so a pennant is born, confirmed, voided, failed
 * or finished when a candle closes, and never changes inside the running candle; the running candle
 * only gives a DEVELOPING reading (pennantReading: its last touch forming, its edge giving way now,
 * ...), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, PN_ATR candles: src/analyzers/range.js atrSeries),
 * never in a fixed price. A pennant uses the ATR at its pole's foot (the pole itself lifts the ATR),
 * kept for its whole life, so its margins never move after it is born.
 *
 * Swings: the fractal swing highs / lows of the I structure (src/analyzers/structure.js: PN_PIVOT =
 * INTERNAL_PIVOT candles on each side), known once those candles have closed. Written for a bull
 * pennant; a bear pennant is its mirror: `s` is +1 for a bull pennant, −1 for a bear one, and every
 * comparison is made on s × price, so one rule reads both.
 *
 * The pole, as a flag's: a swing high P1 whose foot, the lowest low of the PN_POLE.len[1] candles
 * before it, is PN_POLE.len[0] or more candles back, with nothing above P1 since the foot, and P1 at
 * least PN_POLE.atr ATR (the ATR at the foot) above the foot.
 * A bull pennant is born when a new swing, high or low, is known that is its last touch:
 *  1. the edges: the upper one is the line through P1 and a later swing high P2; the lower one the
 *              line through the lowest low D since P1 and a later swing low E;
 *  2. size:    PN_LEN[0] .. PN_LEN[1] candles from P1 to its birth (35 to 100 minutes of M5);
 *  3. a pause: nothing went above P1 since, price gave back at least PN_DIP ATR and at most PN_BACK
 *              of the pole;
 *  4. closing: from D to the last touch the upper edge falls and the lower one rises by at least
 *              PN_MOVE of their distance at D each, together by PN_CLOSE[0] .. PN_CLOSE[1] of it;
 *  5. clean:   no high between P1 and the last touch is more than PN_TOUCH ATR over the upper edge, no
 *              low between D and it more than that under the lower one, no close beyond either.
 *  A pole gives at most one pennant; a swing above its top ends it.
 *
 * Its life, one finished candle at a time (beyond = above for a bull pennant):
 *  - ARMED     from its birth: the pennant is there, its upper edge not yet broken.
 *  - CONFIRMED a close PN_CONFIRM.atr ATR beyond the upper edge, or the PN_CONFIRM.closes-th close
 *              beyond it in a row (the other engines' own way to call a break).
 *  - VOID      (armed only) the same break of the lower edge, or a close that gives back more than
 *              PN_BACK of the pole ('deep'), or no confirmation within PN_ARM candles of its birth or
 *              before its edges meet ('time').
 *  - FAILED    (confirmed only) a close back at or under the upper edge (carried on, held level past
 *              the tip), before the measured move was reached: the break did not hold.
 *  - DONE      (confirmed only) the measured move was reached ('hit': a wick at the break price plus
 *              the pole's length: geometry, not advice), or PN_RUN candles passed ('stall').
 *  A finished pennant stays on the chart PN_KEEP.end candles (a void one PN_KEEP.void), then it is gone.
 *
 * Which pennant the engine reads (pennantReading), the same way every time: at most ONE. A confirmed
 * one still running first, then an armed one, then one forming now (developing), then one that
 * finished in the last PN_KEEP candles; the newest of its kind.
 *
 * No repaint: a pennant's id is the times of its pole's top and of its last touch; its pole, edges and
 * margins are fixed at birth. A new candle may only confirm, void, fail or finish it.
 *
 * Heavy work once per candle: pennantHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only pennantReading. Measured, not a forecast (README).
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const PN_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const PN_PIVOT = INTERNAL_PIVOT;
/** The pole, as a flag's: its foot `len[0]` .. `len[1]` candles before its top, the top at least `atr` ATR beyond the foot. */
export const PN_POLE = Object.freeze({ len: Object.freeze([3, 10]), atr: 2.5 });
/** Candles from the pole's top to the pennant's birth, fewest and most. */
export const PN_LEN = Object.freeze([7, 20]);
/** The pennant gives back at most this share of the pole. */
export const PN_BACK = 0.5;
/** ... and at least this many ATR (a pause, not a tick). */
export const PN_DIP = 0.5;
/** Each edge closes in by at least this share of their distance at the pennant's lowest low ... */
export const PN_MOVE = 0.1;
/** ... and the two together by this much, least and most (all of it: the tip). */
export const PN_CLOSE = Object.freeze([0.3, 0.9]);
/** A wick may stand this many ATR beyond an edge before the last touch. */
export const PN_TOUCH = 0.2;
/** Armed: the upper edge must break within this many candles of the birth. */
export const PN_ARM = 10;
/** Confirmed: a close `atr` ATR beyond the upper edge, or the `closes`-th close beyond it in a row. */
export const PN_CONFIRM = Object.freeze({ atr: 0.25, closes: 2 });
/** A confirmed pennant runs at most this many candles. */
export const PN_RUN = 24;
/** A finished pennant stays on the chart this many candles: a void one briefly, a failed or done one longer. */
export const PN_KEEP = Object.freeze({ void: 3, end: 6 });
/** Developing marks hold until price is this far (ATR) back: no flicker on the edge. */
export const PN_HOLD = 0.1;
/** Fewest finished candles before any pennant: the ATR, then room for a pole and a pennant. */
export const PN_MIN_CANDLES = PN_ATR + PN_POLE.len[0] + PN_LEN[0] + PN_PIVOT;

/** The states pennantReading gives: developing, then the life of a pennant. */
export const PN_STATES = Object.freeze(['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
/** Why a pennant ended (void: deep / time; failed: back; done: hit / stall). */
export const PN_WHY = Object.freeze(['deep', 'time', 'back', 'hit', 'stall']);
/** The running candle's developing reading of the pennant shown. */
export const PN_LIVE = Object.freeze(['break', 'deep', 'back', 'hit']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
/** A candle's extreme the pole's way (a bull's high) and the other way (its low), × s. */
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const keepOf = (P) => (P.st === 'void' ? PN_KEEP.void : PN_KEEP.end);
const round = (x, k = 100) => Math.round(x * k) / k;
/** A pennant's upper and lower edge (s-space) at candle i, held level past the tip. */
const upper = (P, i) => P.vt + P.ku * (Math.min(i, P.tip) - P.ti);
const lower = (P, i) => P.vd + P.kl * (Math.min(i, P.tip) - P.di);

/** Whether candle j is a swing high (s +1) or low (−1) of k candles on each side: the rule of src/analyzers/structure.js. */
function peakAt(bars, j, k, s) {
  const v = ext(bars[j], s);
  for (let d = 1; d <= k; d++) if (!(v > ext(bars[j - d], s) && v >= ext(bars[j + d], s))) return false;
  return true;
}

/** The pole whose top is the swing B ({ i, v }) of side s, or null: { i, v, f, fv, a, L }. */
function poleAt(s, B, bars, atr) {
  let f = -1, fv = Infinity;
  for (let m = B.i - 1; m >= Math.max(0, B.i - PN_POLE.len[1]); m--) {
    const v = opp(bars[m], s);
    if (v < fv) { fv = v; f = m; }
  }
  if (f < 0 || B.i - f < PN_POLE.len[0] || !(atr[f] > 0)) return null;
  for (let m = f; m < B.i; m++) if (ext(bars[m], s) > B.v) return null; // the pole's top is its highest
  const L = B.v - fv;
  return L >= PN_POLE.atr * atr[f] ? { i: B.i, v: B.v, f, fv, a: atr[f], L, used: false, dead: false } : null;
}

/**
 * The pennant of pole T (rules 1 and 3 to 5) whose last touch is candle x, or null. highs, lows: the
 * swings after its top ({ i, v }, s-space, oldest first; x's own is the last of its list); bars: the
 * candles, counted as T.i is. Of several second touches the ones that hold every candle: { bi, vb,
 * di, vd, ei, ve, ku, kl, tip, w }.
 */
function shapeOf(T, s, highs, lows, x, bars) {
  let di = -1, vd = Infinity, top = -Infinity;
  for (let m = T.i + 1; m <= x; m++) {
    top = Math.max(top, ext(bars[m], s));
    if (opp(bars[m], s) < vd) { vd = opp(bars[m], s); di = m; }
  }
  if (di < 0 || top > T.v || T.v - vd < PN_DIP * T.a || T.v - vd > PN_BACK * T.L) return null;
  const tol = PN_TOUCH * T.a;
  for (const B of highs) {
    if (!(B.v < T.v)) continue;
    const ku = (B.v - T.v) / (B.i - T.i);
    for (const E of lows) {
      if (E.i - di < 2 || Math.max(B.i, E.i) !== x) continue;
      const kl = (E.v - vd) / (E.i - di), w = T.v + ku * (di - T.i) - vd, n = x - di;
      if (!(w > 0) || !(-ku * n >= PN_MOVE * w) || !(kl * n >= PN_MOVE * w)) continue;
      const gone = ((kl - ku) * n) / w;
      if (gone < PN_CLOSE[0] || gone > PN_CLOSE[1]) continue;
      let clean = true;
      for (let m = T.i + 1; m <= x && clean; m++) {
        const u = T.v + ku * (m - T.i), l = m < di ? -Infinity : vd + kl * (m - di), c = s * bars[m].c;
        clean = ext(bars[m], s) <= u + tol && opp(bars[m], s) >= l - tol && c <= u && c >= l;
      }
      if (clean) return { bi: B.i, vb: B.v, di, vd, ei: E.i, ve: E.v, ku, kl, tip: di + w / (kl - ku), w };
    }
  }
  return null;
}

/** One finished candle i read against a pennant, which it changes in place. */
function step(P, bars, i) {
  if (i <= P.x) return;
  const b = bars[i], cv = P.s * b.c, a = P.a;
  if (P.st === 'armed') {
    const up = upper(P, i), lo = lower(P, i), side = cv > up ? 1 : cv < lo ? -1 : 0;
    P.beyond = side && Math.sign(P.beyond) === side ? P.beyond + side : side;
    const broke = side && ((side > 0 ? cv - up : lo - cv) > PN_CONFIRM.atr * a || Math.abs(P.beyond) >= PN_CONFIRM.closes);
    if ((broke && side < 0) || cv < P.vt - PN_BACK * P.L) { Object.assign(P, { st: 'void', why: 'deep', end: i }); return; }
    if (broke) {
      Object.assign(P, { st: 'confirmed', ci: i, vbk: up });
      if (ext(b, P.s) >= up + P.L) Object.assign(P, { st: 'done', why: 'hit', end: i }); // one candle broke out and ran the whole move
      return;
    }
    if (i >= P.born && (i - P.born >= PN_ARM || i >= Math.floor(P.tip))) Object.assign(P, { st: 'void', why: 'time', end: i });
    return;
  }
  if (P.st === 'confirmed') {
    if (ext(b, P.s) >= P.vbk + P.L) Object.assign(P, { st: 'done', why: 'hit', end: i });
    else if (cv <= upper(P, i)) Object.assign(P, { st: 'failed', why: 'back', end: i });
    else if (i - P.ci >= PN_RUN) Object.assign(P, { st: 'done', why: 'stall', end: i });
  }
}

/** A pennant as pennantHistory gives it (prices, candle indices). */
function plain(P) {
  const s = P.s;
  return {
    id: P.id, s, fi: P.fi, fp: s * P.vf, ti: P.ti, tp1: s * P.vt, bi: P.bi, bp: s * P.vb, di: P.di, dp: s * P.vd, ei: P.ei, ep: s * P.ve, x: P.x, tip: P.tip, w: P.w,
    L: P.L, a: P.a, np: P.vbk == null ? null : s * P.vbk, tp: P.vbk == null ? null : s * (P.vbk + P.L), born: P.born, st: P.st, why: P.why, ci: P.ci, end: P.end,
  };
}

/** The highest of candles from..to that no candle after it (up to `to`) and neither of the two before it passes: a swing that may still come, { i, v }, or null. */
function pending(bars, from, to, s) {
  let j = to;
  for (let m = to - 1; m >= from; m--) if (ext(bars[m], s) >= ext(bars[j], s)) j = m;
  return j >= 2 && [1, 2].every((d) => ext(bars[j], s) > ext(bars[j - d], s)) ? { i: j, v: ext(bars[j], s) } : null;
}

/**
 * The bull and bear pennants of FINISHED candles ({ t, o, h, l, c }, oldest first), read one candle
 * at a time as the rules above say: { t (the newest candle's open time), n (candles read), c (its
 * close), atr (its ATR), pats, open }. pats: every pennant alive at the newest candle or finished in
 * its last PN_KEEP candles, oldest first, each
 *   { id, s (+1 bull, −1 bear), fi, fp (the pole's foot: index, price), ti, tp1 (the pole's top), bi,
 *     bp (the second high), di, dp (the lowest low), ei, ep (the second low), x (its last touch), tip
 *     (where the edges meet, not whole), w (their distance at the lowest low), L (the pole's length),
 *     a (the ATR at the pole's foot), np (the break price on the upper edge, null before), tp (the
 *     measured move's price, null before), born, st, why (PN_WHY, null while alive), ci, end }
 * open: per side the newest pole a pennant may still form on ({ s, T, from, bars, highs, lows }: the
 * candles from two before its top, and its known swings), [bull, bear] with nulls.
 * Indices count from the first candle given. all: every pennant ever born (measures).
 */
export function pennantHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, pats: [], open: [null, null] };
  if (n < PN_MIN_CANDLES) return H;
  const atr = atrSeries(bars, PN_ATR), k = PN_PIVOT, pats = [], poles = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    for (const P of pats) if (P.st === 'armed' || P.st === 'confirmed') step(P, bars, i);
    const j = i - k;
    if (j < k) continue;
    const peak = { 1: peakAt(bars, j, k, 1), [-1]: peakAt(bars, j, k, -1) };
    if (!peak[1] && !peak[-1]) continue;
    for (const s of [1, -1]) {
      const list = poles[s], B = { i: j, v: ext(bars[j], s) }, E = { i: j, v: opp(bars[j], s) };
      while (list.length && i - list[0].i > PN_LEN[1]) list.shift();
      let born = false;
      for (let x = list.length - 1; x >= 0; x--) {
        const T = list[x];
        if (T.dead) continue;
        if (peak[s] && B.v >= T.v) { T.dead = true; continue; } // a swing above the pole's top: the leg goes on, no pennant
        if (peak[s]) T.highs.push(B);
        if (peak[-s]) T.lows.push(E);
        if (born || T.used || i - T.i < PN_LEN[0]) continue;
        const F = shapeOf(T, s, T.highs, T.lows, j, bars);
        if (!F || Math.floor(F.tip) <= i) continue;
        const P = {
          id: `${s > 0 ? 'U' : 'D'}${bars[T.i].t}-${bars[j].t}`, s, fi: T.f, vf: T.fv, ti: T.i, vt: T.v, ...F, x: j, L: T.L, a: T.a,
          st: 'armed', why: null, beyond: 0, ci: null, end: null, vbk: null, born: i,
        };
        T.used = born = true;
        pats.push(P);
        for (let m = j + 1; m <= i && (P.st === 'armed' || P.st === 'confirmed'); m++) step(P, bars, m);
      }
      if (peak[s] && atr[j] > 0) {
        const T = poleAt(s, B, bars, atr);
        if (T) list.push({ ...T, highs: [], lows: [] });
      }
    }
  }
  const last = n - 1;
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = pats.filter((P) => all || P.end == null || last - P.end <= keepOf(P)).map(plain);
  if (H.atr) H.open = [1, -1].map((s) => openAt(s, poles[s], bars, last));
  return H;
}

/** The newest pole of side s that a pennant may still form on, with what the running candle is read against, or null. */
function openAt(s, poles, bars, last) {
  const T = poles.findLast((x) => !x.used && !x.dead && last + 1 - x.i <= PN_LEN[1]);
  if (!T) return null;
  const from = T.i - 2, near = (list) => list.map((x) => ({ i: x.i - from, v: x.v }));
  return { s, from, t: bars[T.i].t, T: { i: 2, v: T.v, L: T.L, a: T.a }, fi: T.f, fp: s * T.fv, bars: bars.slice(from).map(({ h, l, c }) => ({ h, l, c })), highs: near(T.highs), lows: near(T.lows) };
}

/** The newest event of a pennant (its end, its confirmation, its birth): the newest of a kind is shown. */
const eventOf = (P) => P.end ?? P.ci ?? P.born;

/**
 * What the engine reads of a history H (pennantHistory) and the running candle ({ h, l, c }, or null),
 * or null when there is nothing to read (no ATR). prev: the reading of the last frame. Returns
 * { t (H's newest finished candle), a (the ATR), pat } where pat is null (nothing) or
 *   { kind 'pen', id, s, st (PN_STATES), why, f, p1, p2, d, e, x, ci, end (candles back from the
 *     newest finished candle: −1 is the running one; ci / end null when none), tip (candles back, not
 *     whole), fp, p1p, p2p, dp, ep (prices: the pole's foot and top, the second high, the lowest low,
 *     the second low; the upper edge is the line through p1p and p2p, the lower one through dp and
 *     ep), np (the break price, null before), tp (the measured move's price, null before), live
 *     (PN_LIVE, the running candle's reading: the edge giving way now, the pennant given way the
 *     other side now, back now, the move reached now; null) }
 * For 'dev' x is the pending last touch (a recent candle, or −1 the running one).
 */
export function pennantReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, back = (i) => (i == null ? null : last - i);
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const was = prev?.pat ?? null, newest = (xs) => xs.sort((x, y) => eventOf(y) - eventOf(x) || y.s - x.s)[0] ?? null;
  let P = newest(H.pats.filter((x) => x.st === 'confirmed')) ?? newest(H.pats.filter((x) => x.st === 'armed'));
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (!P && run) out.pat = devOf(H, run);
  if (out.pat) return out;
  P ??= newest(H.pats.filter((x) => x.end != null));
  if (!P) return out;
  out.pat = {
    kind: 'pen', id: P.id, s: P.s, st: P.st, why: P.why, f: back(P.fi), p1: back(P.ti), p2: back(P.bi), d: back(P.di), e: back(P.ei), x: back(P.x), ci: back(P.ci), end: back(P.end),
    tip: round(last - P.tip), fp: round(P.fp), p1p: round(P.tp1), p2p: round(P.bp), dp: round(P.dp), ep: round(P.ep), np: P.np == null ? null : round(P.np), tp: P.tp == null ? null : round(P.tp),
    live: run ? liveOf(P, run, last, was?.id === P.id ? was.live : null) : null,
  };
  return out;
}

/** The running candle against a pennant: 'break' (closing beyond the armed upper edge now), 'deep' (closing under its lower edge now), 'back' (a confirmed one back at its upper edge now), 'hit' (its move reached now), or null. */
function liveOf(P, run, last, was) {
  const s = P.s, cv = s * run.c, hold = PN_HOLD * P.a, i = Math.min(last + 1, P.tip);
  const up = s * (P.tp1 + ((P.bp - P.tp1) * (i - P.ti)) / (P.bi - P.ti)), lo = s * (P.dp + ((P.ep - P.dp) * (i - P.di)) / (P.ei - P.di));
  if (P.st === 'armed') {
    if (cv < lo + (was === 'deep' ? hold : 0)) return 'deep';
    if (cv > up - (was === 'break' ? hold : 0)) return 'break';
    return null;
  }
  if (P.st === 'confirmed') {
    if (ext(run, s) >= s * P.tp) return 'hit';
    if (cv <= up + (was === 'back' ? hold : 0)) return 'back';
  }
  return null;
}

/** A pennant forming now (its last touch pending: the extreme of the newest PN_PIVOT finished candles and the running one, no known swing yet), as a reading's pattern, or null. */
function devOf(H, run) {
  const last = H.n - 1;
  for (const O of H.open) {
    if (!O) continue;
    const { s, T, from } = O, bars = [...O.bars, run], e = bars.length - 1, back = (i) => last - from - i;
    if (e - T.i < PN_LEN[0] - PN_PIVOT) continue;
    for (const side of [s, -s]) {
      const X = pending(bars, Math.max(T.i + 1, e - PN_PIVOT), e, side);
      if (!X) continue;
      const mine = { i: X.i, v: side === s ? X.v : -X.v };
      const F = shapeOf(T, s, side === s ? [...O.highs, mine] : O.highs, side === s ? O.lows : [...O.lows, mine], X.i, bars);
      if (!F) continue;
      const i = Math.min(e, F.tip), cv = s * run.c;
      if (cv > T.v + F.ku * (i - T.i) || cv < F.vd + F.kl * (i - F.di)) continue; // closing beyond an edge now: not forming
      return {
        kind: 'pen', id: `${s > 0 ? 'U' : 'D'}${O.t}-?`, s, st: 'dev', why: null, f: last - O.fi, p1: back(T.i), p2: back(F.bi), d: back(F.di), e: back(F.ei), x: back(X.i), ci: null, end: null,
        tip: round(back(F.tip)), fp: round(O.fp), p1p: round(s * T.v), p2p: round(s * F.vb), dp: round(s * F.vd), ep: round(s * F.ve), np: null, tp: null, live: null,
      };
    }
  }
  return null;
}
