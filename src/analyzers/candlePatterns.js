/*
 * The small candle patterns of M5 for the floating window's chart, next to the engulfing candles (src/analyzers/engulfing.js):
 *  - Pin bar: one candle with a long tail and a small body at the other end. At the end of a fall a HAMMER (the tail under it), at the end of a rise a
 *    SHOOTING STAR (the tail over it).
 *  - MORNING STAR: three candles at the end of a fall: a strong falling one, a small one, a strong rising one that takes back more than half of the first.
 *    EVENING STAR: the mirror, at the end of a rise.
 *  - INSIDE BAR: a strong candle (the mother) and one that stays wholly between its high and its low. It has no side until price closes beyond the mother.
 * Found by the engine itself, on FINISHED candles only: known when the last of its candles closes, and never changed after (no repaint: its id is that candle's
 * time). The running candle is never read (a tail or a body changes with every trade).
 *
 * Every limit is in ATR (Wilder's, CD_ATR candles: src/analyzers/range.js atrSeries), the ATR of the candle before the pattern's first one, or in shares of the
 * pattern's own candle. A hammer and a morning star, written for s = +1 (the other two: the mirror, every comparison made on s × price):
 *  - a leg before it, as an engulfing's: price fell at least CD_LEG.atr ATR from the highest high of the CD_LEG.candles candles before the pattern to its low,
 *    and that low is the lowest of the last CD_LOW candles;
 *  - hammer:        at least PIN.size ATR high; its lower tail at least PIN.tail of it and PIN.body times its body; its upper one at most PIN.nose of it;
 *  - morning star:  the first candle falls with a body of at least STAR.body ATR; the second one's body is at most STAR.small of the first's; the third one's
 *                   rises, at least STAR.body ATR, and closes beyond the middle of the first one's body.
 * Inside bar: the mother at least INSIDE.mother ATR high; the next candle's high under its high and its low over its low, at most INSIDE.size of its height.
 * Life of the first four ('fresh', then 'failed' at a later close beyond the pattern's far end) and how long they stay: as an engulfing's (CD_KEEP). An inside bar
 * waits ('fresh', s 0) at most INSIDE.wait candles for a close beyond the mother's high or low; that gives it its side ('fresh', s ±1), and it goes INSIDE.keep
 * candles after; when none comes it just goes. A new one is not looked for inside a mother that still waits.
 *
 * Which ones the engine reads (candleReading): of the engulfings, the pin bars and the stars the newest one (of one candle: the star, then the engulfing, then the
 * pin bar), and besides that the newest inside bar, unless they share a candle: then the first alone. Measured, not a forecast (README). Heavy work once per
 * candle (candleHistory, on the M5 engine's context: no request of its own); the reading is a look-up.
 */
import { atrSeries } from './range.js';

/** Candles of the ATR every limit is measured in. */
export const CD_ATR = 14;
/** The leg before a pin bar or a star: at least `atr` ATR over the `candles` candles before it. */
export const CD_LEG = Object.freeze({ candles: 6, atr: 2 });
/** Its low (the mirror: its high) is the extreme of this many candles. */
export const CD_LOW = 12;
/** On the chart: `fresh` candles after its close, a failed one `failed` candles after it failed. */
export const CD_KEEP = Object.freeze({ fresh: 12, failed: 3 });
/** Pin bar: its height in ATR; its tail as a share of it, and against its body; the other wick's largest share. */
export const PIN = Object.freeze({ size: 1, tail: 0.6, body: 2, nose: 0.2 });
/** Star: the first and the last body in ATR; the middle one's largest share of the first; how much of the first the last takes back. */
export const STAR = Object.freeze({ body: 0.6, small: 0.35, back: 0.5 });
/** Inside bar: the mother's height in ATR; the inside one's largest share of it; candles it may wait; candles it stays once it broke. */
export const INSIDE = Object.freeze({ mother: 1.5, size: 0.5, wait: 6, keep: 3 });
/** Fewest finished candles before any pattern. */
export const CD_MIN_CANDLES = CD_ATR + CD_LEG.candles + 3;
/** How many candles each kind is made of: pin bar, star, inside bar (and an engulfing). */
export const CD_SPAN = Object.freeze({ pin: 1, star: 3, in: 2, eng: 2 });
/** Of two that end at one candle the one shown: the star, then the engulfing, then the pin bar. */
const RANK = Object.freeze({ star: 2, eng: 1, pin: 0, in: 0 });

const finite = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite);
const ext = (b, s) => (s > 0 ? b.h : -b.l);
const opp = (b, s) => (s > 0 ? b.l : -b.h);
const round = (x, k = 100) => Math.round(x * k) / k;

/** Whether candles i0..i stand at the end of a leg against s: their low, the lowest of CD_LOW candles, under the highest high before them by enough. */
function legAt(bars, i0, i, s, a) {
  let low = Infinity, high = -Infinity;
  for (let m = i0; m <= i; m++) low = Math.min(low, opp(bars[m], s));
  for (let m = i0 - CD_LEG.candles; m < i0; m++) high = Math.max(high, ext(bars[m], s));
  if (high - low < CD_LEG.atr * a) return false;
  for (let m = i - CD_LOW + 1; m < i0; m++) if (opp(bars[m], s) < low) return false;
  return true;
}

/** Whether candle i is a pin bar of side s (+1 a hammer, −1 a shooting star). */
function pinAt(bars, i, s, a) {
  const b = bars[i], high = b.h - b.l, body = Math.abs(b.c - b.o), tail = Math.min(s * b.o, s * b.c) - opp(b, s), nose = ext(b, s) - Math.max(s * b.o, s * b.c);
  return high >= PIN.size * a && tail >= PIN.tail * high && tail >= PIN.body * body && nose <= PIN.nose * high && legAt(bars, i, i, s, a);
}

/** Whether candles i−2..i are a star of side s (+1 a morning star, −1 an evening star). */
function starAt(bars, i, s, a) {
  const [x, y, z] = [bars[i - 2], bars[i - 1], bars[i]], first = -s * (x.c - x.o), last = s * (z.c - z.o);
  return first >= STAR.body * a && last >= STAR.body * a && Math.abs(y.c - y.o) <= STAR.small * first && s * z.c > s * x.c + STAR.back * first && legAt(bars, i - 2, i, s, a);
}

/**
 * The candle patterns of FINISHED candles ({ t, o, h, l, c }, oldest first): { t (the newest candle's open time), n (candles read), atr (its ATR), pats }.
 * pats: those that may still be on the chart, oldest first, each
 *   { id, kind ('pin' | 'star' | 'in'), s (+1 bullish, −1 bearish, 0 an inside bar that waits), i (its last candle's index), hi, lo (its candles' high and low),
 *     a (the ATR before it), st ('fresh' | 'failed'), end (the index of the close it failed or broke at, null none) }
 * all: every one ever found (measures), with t (its last candle's time).
 */
export function candleHistory(candles, { all = false } = {}) {
  const bars = (Array.isArray(candles) ? candles : []).filter(finite), n = bars.length, H = { t: n ? bars[n - 1].t : null, n, atr: null, pats: [] };
  if (n < CD_MIN_CANDLES) return H;
  const atr = atrSeries(bars, CD_ATR), last = n - 1, pats = [];
  let mother = null; // the inside bar that waits
  const give = (kind, s, i, a) => {
    const own = bars.slice(i - CD_SPAN[kind] + 1, i + 1), P = { id: `${kind}${s > 0 ? '+' : s < 0 ? '-' : ''}${bars[i].t}`, kind, s, i, hi: Math.max(...own.map((b) => b.h)), lo: Math.min(...own.map((b) => b.l)), a, st: 'fresh', end: null, ...(all ? { t: bars[i].t } : {}) };
    pats.push(P);
    return P;
  };
  for (let i = Math.max(CD_LEG.candles + 2, CD_LOW - 1); i < n; i++) {
    const c = bars[i].c;
    for (let k = pats.length - 1; k >= 0 && i - pats[k].i <= CD_KEEP.fresh; k--) {
      const P = pats[k];
      if (P.kind !== 'in' && P.st === 'fresh' && P.s * c < P.s * (P.s > 0 ? P.lo : P.hi)) Object.assign(P, { st: 'failed', end: i });
    }
    if (mother) {
      const s = c > mother.hi ? 1 : c < mother.lo ? -1 : 0;
      if (s) Object.assign(mother, { s, end: i });
      if (s || i - mother.i >= INSIDE.wait) mother = null;
    }
    for (const s of [1, -1]) {
      if (atr[i - 3] > 0 && starAt(bars, i, s, atr[i - 3])) give('star', s, i, atr[i - 3]);
      if (atr[i - 1] > 0 && pinAt(bars, i, s, atr[i - 1])) give('pin', s, i, atr[i - 1]);
    }
    const a = atr[i - 2], m = bars[i - 1], b = bars[i];
    if (!mother && a > 0 && m.h - m.l >= INSIDE.mother * a && b.h < m.h && b.l > m.l && b.h - b.l <= INSIDE.size * (m.h - m.l)) mother = give('in', 0, i, a);
  }
  H.atr = atr[last] > 0 ? atr[last] : null;
  H.pats = all ? pats : pats.filter((P) => last - P.i <= CD_KEEP.fresh);
  return H;
}

/** Whether a pattern is still on the chart after candle `last`. */
const kept = (P, last) => (P.kind === 'in' ? (P.end == null ? last - P.i <= INSIDE.wait : last - P.end <= INSIDE.keep) : last - P.i <= CD_KEEP.fresh && (P.end == null || last - P.end <= CD_KEEP.failed));

/**
 * What the chart shows of a history H (candleHistory) and of the engulfings of the same candles (EH, engulfHistory's; null none): null when there is nothing to
 * read (no ATR), else { turn, inside }, each { t (the newest finished candle), a (the ATR), pat } where pat is null (none) or
 *   { kind ('eng' | 'pin' | 'star' | 'in'), id, s, st, at (its last candle, candles back from the newest finished one), k (how many candles it is made of),
 *     end (the close it failed or broke at, candles back; null none), hi, lo (prices) }
 * turn: the newest of the engulfings, the pin bars and the stars, while it is kept (an older one never comes back after a newer one is gone); inside: the inside bar.
 */
export function candleReading(H, EH = null) {
  if (!H || !Array.isArray(H.pats) || !(H.atr > 0) || !H.n) return null;
  const last = H.n - 1, base = { t: H.t, a: round(H.atr) };
  const eng = EH && Array.isArray(EH.pats) && EH.t === H.t && EH.n === H.n ? EH.pats.map((P) => ({ ...P, kind: 'eng' })) : [];
  const rank = (P) => 3 * P.i + RANK[P.kind], newest = (list) => list.reduce((x, y) => (!x || rank(y) > rank(x) ? y : x), null);
  const show = (P) => (!P || !kept(P, last) ? null : { kind: P.kind, id: P.id, s: P.s, st: P.st, at: last - P.i, k: CD_SPAN[P.kind], end: P.end == null ? null : last - P.end, hi: round(P.hi), lo: round(P.lo) });
  const turn = show(newest([...eng, ...H.pats.filter((P) => P.kind !== 'in')])), inside = show(newest(H.pats.filter((P) => P.kind === 'in')));
  const shared = turn && inside && inside.at < turn.at + turn.k && turn.at < inside.at + inside.k;
  return { turn: { ...base, pat: turn }, inside: { ...base, pat: shared ? null : inside } };
}
