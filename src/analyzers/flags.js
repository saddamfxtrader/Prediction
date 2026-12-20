/*
 * Bull flags and bear flags of M5 for the floating window's chart, found and followed by the engine
 * itself: a pole (a fast, strong leg) and a flag (a small channel that leans against it). Written as
 * the double tops (src/analyzers/doubles.js) are: the same swings, the same ATR, the same life, the
 * same no-repaint rule.
 *
 * Read from the timeframe's OWN finished candles only, so a flag is born, confirmed, voided, failed
 * or finished when a candle closes, and never changes inside the running candle; the running candle
 * only gives a DEVELOPING reading (flagReading: a flag's second high forming, its edge giving way
 * now, ...), drawn as developing and never kept.
 *
 * Volatility: every limit is in ATR (Wilder's, FL_ATR candles: src/analyzers/range.js atrSeries),
 * never in a fixed price. A flag uses the ATR at its pole's foot (the pole itself lifts the ATR),
 * kept for its whole life, so its margins never move after it is born.
 *
 * Swings: the fractal swing highs / lows of the I structure (src/analyzers/structure.js: FL_PIVOT =
 * INTERNAL_PIVOT candles on each side), known once those candles have closed. Written for a bull
 * flag; a bear flag is its mirror: `s` is +1 for a bull flag, −1 for a bear flag, and every
 * comparison is made on s × price, so one rule reads both.
 *
 * The pole: a swing high P1 whose foot, the lowest low of the FL_POLE.len[1] candles before it, is
 * FL_POLE.len[0] or more candles back, with nothing above P1 since the foot, and P1 at least
 * FL_POLE.atr ATR (the ATR at the foot) above the foot.
 * A bull flag is born when a later swing high P2 is known and, at that close:
 *  1. size:    the flag runs FL_LEN[0] .. FL_LEN[1] candles from P1 (25 to 75 minutes of M5);
 *  2. a pause: nothing went above P1 since (P2 lower: the flag leans back), price gave back at least
 *              FL_DIP ATR and at most FL_BACK of the pole;
 *  3. a channel: the upper edge is the line through P1 and P2, and no high between them is more than
 *              FL_TOUCH ATR above it; the lower edge is parallel, under every low since P1; the
 *              channel is at least FL_DIP ATR wide, and the upper edge falls no more than FL_BACK of
 *              the pole over the flag.
 *  A pole gives at most one flag; a swing above its top ends it.
 *
 * Its life, one finished candle at a time (beyond = above for a bull flag):
 *  - ARMED     from its birth: the flag is there, its upper edge not yet broken.
 *  - CONFIRMED a close FL_CONFIRM.atr ATR beyond the upper edge, or the FL_CONFIRM.closes-th close
 *              beyond it in a row (the range, trendline and double engines' own way to call a break).
 *  - VOID      (armed only) a close under the lower edge, or one that gives back more than FL_BACK
 *              of the pole ('deep'), or no confirmation within FL_ARM candles of its birth ('time').
 *  - FAILED    (confirmed only) a close back at or under the upper edge (carried on), before the
 *              measured move was reached: the break did not hold.
 *  - DONE      (confirmed only) the measured move was reached ('hit': a wick at the break price plus
 *              the pole's length: geometry, not advice), or FL_RUN candles passed ('stall').
 *  A finished flag stays on the chart FL_KEEP.end candles (a void one FL_KEEP.void), then it is gone.
 *
 * Which flag the engine reads (flagReading), the same way every time: at most ONE. A confirmed flag
 * still running first, then an armed one, then a flag forming now (developing), then one that
 * finished in the last FL_KEEP candles; the newest of its kind. An armed bull flag and an armed bear
 * flag at once: price is boxed, neither armed one.
 *
 * No repaint: a flag's id is the times of its two highs; its pole, edges and margins are fixed at
 * birth. A new candle may only confirm, void, fail or finish it.
 *
 * Heavy work once per candle: flagHistory reads the finished candles (the M5 engine's context
 * download: no request of its own). Per frame only flagReading. Measured, not a forecast (README).
 */
import { atrSeries } from './range.js';
import { INTERNAL_PIVOT } from './structure.js';

/** Candles of the ATR every limit is measured in. */
export const FL_ATR = 14;
/** Candles on each side of a swing (the I structure's 5-candle fractal). */
export const FL_PIVOT = INTERNAL_PIVOT;
/** The pole: its foot `len[0]` .. `len[1]` candles before its top, the top at least `atr` ATR beyond the foot. */
export const FL_POLE = Object.freeze({ len: Object.freeze([3, 10]), atr: 2.5 });
/** Candles from the pole's top to the flag's birth, fewest and most. */
export const FL_LEN = Object.freeze([5, 15]);
/** The flag gives back at most this share of the pole. */
export const FL_BACK = 0.5;
/** ... and at least this many ATR (a pause, not a tick); the channel at least this wide. */
export const FL_DIP = 0.5;
/** A high between the flag's two highs may stand this many ATR above its upper edge. */
export const FL_TOUCH = 0.1;
/** Armed: the upper edge must break within this many candles of the birth. */
export const FL_ARM = 10;
/** Confirmed: a close `atr` ATR beyond the upper edge, or the `closes`-th close beyond it in a row. */
export const FL_CONFIRM = Object.freeze({ atr: 0.25, closes: 2 });
/** A confirmed flag runs at most this many candles. */
export const FL_RUN = 24;
/** A finished flag stays on the chart this many candles: a void one briefly, a failed or done one longer. */
export const FL_KEEP = Object.freeze({ void: 3, end: 6 });
/** Developing marks hold until price is this far (ATR) back: no flicker on the edge. */
export const FL_HOLD = 0.1;
/** Fewest finished candles before any flag: the ATR, then room for a pole and a flag. */
export const FL_MIN_CANDLES = FL_ATR + FL_POLE.len[0] + FL_LEN[0] + 2 * FL_PIVOT;

/** The states flagReading gives: developing, then the life of a flag. */
export const FL_STATES = Object.freeze(['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
/** Why a flag ended (void: deep / time; failed: back; done: hit / stall). */
export const FL_WHY = Object.freeze(['deep', 'time', 'back', 'hit', 'stall']);
/** The running candle's developing reading of the flag shown. */
export const FL_LIVE = Object.freeze(['break', 'deep', 'back', 'hit']);

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
/** A candle's extreme the pole's way (a bull's high) and the other way (its low), × s. */
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const keepOf = (P) => (P.st === 'void' ? FL_KEEP.void : FL_KEEP.end);
const round = (x, k = 100) => Math.round(x * k) / k;
/** A flag's upper and lower edge (s-space) at candle i. */
const upper = (P, i) => P.vt + P.k * (i - P.ti);
const lower = (P, i) => P.off + P.k * (i - P.ti);

/** Whether candle j is a swing high (s +1) or low (−1) of k candles on each side: the rule of src/analyzers/structure.js. */
function peakAt(bars, j, k, s) {
  const v = ext(bars[j], s);
  for (let d = 1; d <= k; d++) if (!(v > ext(bars[j - d], s) && v >= ext(bars[j + d], s))) return false;
  return true;
}

/** The pole whose top is the swing B ({ i, v }) of side s, or null: { i, v, f, fv, a, L }. */
function poleAt(s, B, bars, atr) {
  let f = -1, fv = Infinity;
  for (let m = B.i - 1; m >= Math.max(0, B.i - FL_POLE.len[1]); m--) {
    const v = opp(bars[m], s);
    if (v < fv) { fv = v; f = m; }
  }
  if (f < 0 || B.i - f < FL_POLE.len[0] || !(atr[f] > 0)) return null;
  for (let m = f; m < B.i; m++) if (ext(bars[m], s) > B.v) return null; // the pole's top is its highest
  const L = B.v - fv;
  return L >= FL_POLE.atr * atr[f] ? { i: B.i, v: B.v, f, fv, a: atr[f], L, used: false, dead: false } : null;
}

/**
 * The channel of a flag with pole T and second high (i2, v2), over candles T.i+1 .. to (s-space
 * highs `hi(m)` and lows `lo(m)`), or null when rules 2–3 are not met: { k, off, w }.
 */
function channel(T, i2, v2, to, hi, lo) {
  const a = T.a;
  if (!(v2 < T.v) || i2 - T.i < 3) return null;
  const k = (v2 - T.v) / (i2 - T.i);
  let off = Infinity, low = Infinity;
  for (let m = T.i + 1; m <= to; m++) {
    if (hi(m) > T.v) return null;
    if (m < i2 && hi(m) > T.v + k * (m - T.i) + FL_TOUCH * a) return null;
    off = Math.min(off, lo(m) - k * (m - T.i));
    low = Math.min(low, lo(m));
  }
  const give = T.v - low, w = T.v - off;
  if (give < FL_DIP * a || give > FL_BACK * T.L || w < FL_DIP * a || -k * (to - T.i) > FL_BACK * T.L) return null;
  return { k, off, w };
}

/** One finished candle i read against a flag, which it changes in place. */
function step(P, bars, i) {
  if (i <= P.bi) return;
  const b = bars[i], cv = P.s * b.c, a = P.a;
  if (P.st === 'armed') {
    const up = upper(P, i);
    if (cv < lower(P, i) || cv < P.vt - FL_BACK * P.L) { Object.assign(P, { st: 'void', why: 'deep', end: i }); return; }
    if (cv > up + FL_CONFIRM.atr * a || (cv > up && P.beyond + 1 >= FL_CONFIRM.closes)) {
      Object.assign(P, { st: 'confirmed', ci: i, vbk: up });
      if (ext(b, P.s) >= up + P.L) Object.assign(P, { st: 'done', why: 'hit', end: i }); // one candle broke out and ran the whole move
      return;
    }
    P.beyond = cv > up ? P.beyond + 1 : 0;
    if (i - P.born >= FL_ARM && i >= P.born) Object.assign(P, { st: 'void', why: 'time', end: i });
    return;
  }
  if (P.st === 'confirmed') {
    if (ext(b, P.s) >= P.vbk + P.L) Object.assign(P, { st: 'done', why: 'hit', end: i });
    else if (cv <= upper(P, i)) Object.assign(P, { st: 'failed', why: 'back', end: i });
    else if (i - P.ci >= FL_RUN) Object.assign(P, { st: 'done', why: 'stall', end: i });
  }
}

/** A flag as flagHistory gives it (prices, candle indices). */
function plain(P, bars, all) {
  const s = P.s;
  return {
    id: P.id, s, fi: P.fi, fp: s * P.vf, ti: P.ti, tp1: s * P.vt, bi: P.bi, bp: s * P.vb, w: P.w, L: P.L, a: P.a,
    np: P.vbk == null ? null : s * P.vbk, tp: P.vbk == null ? null : s * (P.vbk + P.L),
    born: P.born, st: P.st, why: P.why, ci: P.ci, end: P.end, ...(all ? { ft: bars[P.fi].t } : {}),
  };
}

/**
 * A flag forming at the newest finished candle (index last), per side: the newest pole not used yet
 * that nothing has gone above since, still within FL_LEN of its top, whose highest high since its
 * lowest low is among the newest FL_PIVOT candles (not a known swing yet: a pending second high, or
 * none and the running candle may be it). The highs and lows since the pole's top go with it, so
 * the running candle can be read against them (flagReading).
 */
function openAt(s, poles, bars, last) {
  const k = FL_PIVOT;
  for (let x = poles.length - 1; x >= 0; x--) {
    const T = poles[x];
    if (T.used || T.dead || last + 1 - T.i > FL_LEN[1]) continue;
    let d = -1, dv = Infinity, top = -Infinity;
    for (let m = T.i + 1; m <= last; m++) {
      top = Math.max(top, ext(bars[m], s));
      if (opp(bars[m], s) < dv) { dv = opp(bars[m], s); d = m; }
    }
    if (d < 0 || top > T.v) continue;
    let known = -Infinity, pend = null;
    for (let m = d + 1; m <= last; m++) {
      const v = ext(bars[m], s);
      if (m <= last - k) known = Math.max(known, v);
      else if (!pend || v > pend.v) pend = { i: m, v };
    }
    if (known > -Infinity && !(pend && pend.v > known)) continue; // its second high is a known swing already (born, or not a flag)
    if (pend && pend.i - T.i < 3) pend = null;
    const hs = [], ls = [];
    for (let m = T.i + 1; m <= last; m++) { hs.push(s * ext(bars[m], s)); ls.push(s * opp(bars[m], s)); }
    return {
      id: `${s > 0 ? 'U' : 'D'}${bars[T.i].t}-?`, s, fi: T.f, fp: s * T.fv, ti: T.i, tp1: s * T.v, L: T.L, a: T.a,
      pend: pend ? { i: pend.i, p: s * pend.v } : null, hs, ls,
    };
  }
  return null;
}

/**
 * The bull and bear flags of FINISHED candles ({ t, o, h, l, c }, oldest first), read one candle at
 * a time as the rules above say: { t (the newest candle's open time), n (candles read), c (its
 * close), atr (its ATR), pats, open }. pats: every flag alive at the newest candle or finished in
 * its last FL_KEEP candles, oldest first, each
 *   { id, s (+1 bull, −1 bear), fi, fp (the pole's foot: index, price), ti, tp1 (the pole's top),
 *     bi, bp (the flag's second high), w (the channel's width: the lower edge is the upper one moved
 *     w against the pole), L (the pole's length), a (the ATR at the pole's foot), np (the break price
 *     on the upper edge, null before), tp (the measured move's price, null before), born, st, why
 *     (FL_WHY, null while alive), ci (the confirming candle's index, null none), end (null alive) }
 * open: the flag forming per side (openAt), [bull, bear] with nulls.
 * Indices count from the first candle given. all: every flag ever born (measures), with ft (its
 * pole's foot's time).
 */
export function flagHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite);
  const n = bars.length;
  const H = { t: n ? bars[n - 1].t : null, n, c: n ? bars[n - 1].c : null, atr: null, pats: [], open: [null, null] };
  if (n < FL_MIN_CANDLES) return H;
  const atr = atrSeries(bars, FL_ATR), k = FL_PIVOT;
  const pats = [], poles = { 1: [], [-1]: [] };
  for (let i = 0; i < n; i++) {
    for (const P of pats) if (P.st === 'armed' || P.st === 'confirmed') step(P, bars, i);
    const j = i - k;
    if (j < k) continue;
    for (const s of [1, -1]) {
      if (!peakAt(bars, j, k, s)) continue;
      const B = { i: j, v: ext(bars[j], s) };
      const list = poles[s];
      while (list.length && i - list[0].i > FL_LEN[1]) list.shift();
      let born = false;
      for (let x = list.length - 1; x >= 0; x--) {
        const T = list[x];
        if (T.used || T.dead) continue;
        if (B.v >= T.v) { T.dead = true; continue; } // a swing above the pole's top: the leg goes on, no flag
        if (born || i - T.i < FL_LEN[0]) continue;
        const C = channel(T, B.i, B.v, i, (m) => ext(bars[m], s), (m) => opp(bars[m], s));
        if (!C) continue;
        const P = {
          id: `${s > 0 ? 'U' : 'D'}${bars[T.i].t}-${bars[B.i].t}`, s, fi: T.f, vf: T.fv, ti: T.i, vt: T.v, bi: B.i, vb: B.v,
          k: C.k, off: C.off, w: C.w, L: T.L, a: T.a, st: 'armed', why: null, beyond: 0, ci: null, end: null, vbk: null, born: i,
        };
        T.used = born = true;
        pats.push(P);
        for (let m = B.i + 1; m <= i && (P.st === 'armed' || P.st === 'confirmed'); m++) step(P, bars, m);
      }
      if (!born && atr[j] > 0) {
        const T = poleAt(s, B, bars, atr);
        if (T) list.push(T);
      }
    }
  }
  const last = n - 1;
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = pats.filter((P) => all || P.end == null || last - P.end <= keepOf(P)).map((P) => plain(P, bars, all));
  if (H.atr) H.open = [openAt(1, poles[1], bars, last), openAt(-1, poles[-1], bars, last)];
  return H;
}

/** The newest event of a flag (its end, its confirmation, its birth): the newest of a kind is shown. */
const eventOf = (P) => P.end ?? P.ci ?? P.born;

/**
 * What the engine reads of a history H (flagHistory) and the running candle ({ h, l, c }, or null),
 * or null when there is nothing to read (no ATR). prev: the reading of the last frame. Returns
 * { t (H's newest finished candle), a (the ATR), pat } where pat is null (nothing) or
 *   { kind 'flag', id, s, st (FL_STATES), why, f, p1, p2, ci, end (candles back from the newest
 *     finished candle: −1 is the running one; ci / end null when none), fp, p1p, p2p (prices: the
 *     pole's foot and top, the flag's second high; the upper edge is the line through p1p and p2p),
 *     w (the channel's width), np (the break price, null before), tp (the measured move's price, null
 *     before), live (FL_LIVE, the running candle's reading: the edge giving way now, the flag given
 *     way the other side now, back now, the move reached now; null) }
 * For 'dev' p2 is the pending second high (a recent candle, or −1 the running one).
 */
export function flagReading(H, running = null, prev = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, back = (i) => (i == null ? null : last - i);
  const run = running && [running.h, running.l, running.c].every(Number.isFinite) ? running : null;
  const was = prev?.pat ?? null;
  const pats = H.pats;
  const boxed = pats.some((P) => P.s > 0 && P.st === 'armed') && pats.some((P) => P.s < 0 && P.st === 'armed');
  const newest = (xs) => xs.sort((x, y) => eventOf(y) - eventOf(x) || y.s - x.s)[0] ?? null;
  let P = newest(pats.filter((x) => x.st === 'confirmed')) ?? (boxed ? null : newest(pats.filter((x) => x.st === 'armed')));
  let dev = null;
  if (!P && run) dev = devOf(H, run);
  if (!P && !dev) P = newest(pats.filter((x) => x.end != null));
  const out = { t: H.t, a: round(H.atr), pat: null };
  if (dev) { out.pat = dev; return out; }
  if (!P) return out;
  out.pat = {
    kind: 'flag', id: P.id, s: P.s, st: P.st, why: P.why, f: back(P.fi), p1: back(P.ti), p2: back(P.bi), ci: back(P.ci), end: back(P.end),
    fp: round(P.fp), p1p: round(P.tp1), p2p: round(P.bp), w: round(P.w), np: P.np == null ? null : round(P.np), tp: P.tp == null ? null : round(P.tp),
    live: run ? liveOf(P, run, last, was?.id === P.id ? was.live : null) : null,
  };
  return out;
}

/** The running candle against a flag: 'break' (closing beyond the armed upper edge now), 'deep' (closing under its lower edge now), 'back' (a confirmed one back at its upper edge now), 'hit' (its move reached now), or null. */
function liveOf(P, run, last, was) {
  const s = P.s, cv = s * run.c, hold = FL_HOLD * P.a;
  const k = (s * P.bp - s * P.tp1) / (P.bi - P.ti), up = s * P.tp1 + k * (last + 1 - P.ti);
  if (P.st === 'armed') {
    if (cv < up - P.w + (was === 'deep' ? hold : 0)) return 'deep';
    if (cv > up - (was === 'break' ? hold : 0)) return 'break';
    return null;
  }
  if (P.st === 'confirmed') {
    if (ext(run, s) >= s * P.tp) return 'hit';
    if (cv <= up + (was === 'back' ? hold : 0)) return 'back';
  }
  return null;
}

/** A flag forming now (H.open against the running candle: its second high pending, or the running candle itself), as a reading's pattern, or null. */
function devOf(H, run) {
  const last = H.n - 1;
  for (const O of H.open) {
    if (!O) continue;
    const s = O.s, r = ext(run, s), pv = O.pend ? s * O.pend.p : -Infinity;
    const onRun = r >= pv, i2 = onRun ? last + 1 : O.pend.i, v2 = Math.max(r, pv);
    const T = { i: O.ti, v: s * O.tp1, L: O.L, a: O.a };
    const hi = (m) => (m === last + 1 ? r : s * O.hs[m - O.ti - 1]), lo = (m) => (m === last + 1 ? opp(run, s) : s * O.ls[m - O.ti - 1]);
    const C = channel(T, i2, v2, last + 1, hi, lo);
    if (!C) continue;
    return {
      kind: 'flag', id: O.id, s, st: 'dev', why: null, f: last - O.fi, p1: last - O.ti, p2: onRun ? -1 : last - O.pend.i, ci: null, end: null,
      fp: round(O.fp), p1p: round(O.tp1), p2p: round(s * v2), w: round(C.w), np: null, tp: null, live: null,
    };
  }
  return null;
}
