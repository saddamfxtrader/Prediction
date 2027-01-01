import { atrSeries } from './range.js';
import { SMALL, classicShapes, historiesOf, ramp } from './patternShapes.js';
import { moveShapes, pivots } from './patternMoves.js';

/*
 * The Pattern Engine (PSC), part 3 of 3: the life of a pattern, what one timeframe says (readFrame), and what the six say together for a scalper on M5 (patternAnswer). Built for one question: does this help a scalper on
 * M5 to a quick and clear decision?
 *
 * 1. A pattern's life, told by finished candles only, so what is said is never taken back: 'ready' (the shape is whole, price has not gone through its trigger) → 'done' (confirmed: a candle closed beyond it) → 'old' (its move
 *    is made or its time is over: it is not shown). 'fail': a candle closed beyond its far end. A fifth, 'form', is only a hint of the running candle (hintOf) and never a part of the score. A confirmed pattern whose price has
 *    closed back behind its trigger stays confirmed, that happened, but weighs half (`back`), and after LIFE.back such closes in a row its time is over.
 * 2. How strong it is, 0 … 1: BASE (the more candles and people behind it, the more) × its shape (q) × its state (ready 0.7) × how fresh it is: half as much after HALF of its own timeframe's candles, so an H4 pattern lives for
 *    days and an M1 one for minutes. Of all the patterns of a timeframe the strongest speaks. Without one the timeframe says only where price goes, and that is never worth more than half a pattern.
 * 3. The score, 0 … 100, is how good the case is, not a chance to win:
 *      40  the M5 pattern: M5 is what is traded;
 *      25  its context: what price did before it (10: a hammer without a fall before it is no turn), where it is (10: at the edge of the last candles, with room to the next M15 … H1 swing) and its volume (5);
 *      35  the other timeframes: M15 13 (where the setup is), M30 6, H1 6, M1 6 (the timing), H4 4 (far away from a trade of minutes). One that points the other way is taken off by as much.
 *    The bigger ones give M5 its background and never outvote it: together 29 to its 65.
 * 4. One move is one proof: a pattern of another timeframe that is made of the same candles as M5's (SAME of its time is inside M5's) counts half.
 * 5. No forced side. When M15 or the bigger ones together have patterns that clearly point the other way the answer is the conflict itself, and the score is 49 at most. What is not known counts nothing.
 */
export const FRAMES = Object.freeze({ H4: 14_400_000, H1: 3_600_000, M30: 1_800_000, M15: 900_000, M5: 300_000, M1: 60_000 });
const TFS = Object.keys(FRAMES);
/** The newest candles read of each timeframe, and the fewest anything is said of. */
export const READ = 400, FEWEST = 60;
export const STATES = Object.freeze(['form', 'ready', 'done', 'fail', 'old']);
/** In candles: a candle pattern waits this long for its trigger; a confirmed one lives this long (small: a candle pattern), a failed one is still shown; closes in a row behind the trigger that end it. */
export const LIFE = Object.freeze({ wait: 6, small: 12, big: 24, failed: 3, back: 6 });
export const HALF = Object.freeze({ small: 4, big: 10 });
export const BASE = Object.freeze({ 'H&S': 1, TPL: 1, DBL: 0.95, FLAG: 0.95, PENN: 0.95, TRI: 0.9, WDG: 0.9, BRK: 0.9, FAKE: 0.9, SWP: 0.85, STAR: 0.85, ENG: 0.8, PIN: 0.75, INS: 0.6, SQZ: 0.6 });
export const WEIGHT = Object.freeze({ pattern: 40, prior: 10, place: 5, room: 5, volume: 5, frames: Object.freeze({ M15: 13, M30: 6, H1: 6, M1: 6, H4: 4 }) });
/** A pattern weaker than `least` is too old or too poor to be told of; a timeframe counts whole from `whole` strength on; patterns of `against` or more can make a conflict, the bigger ones' when they are `big` of their weight against M5. */
export const RULE = Object.freeze({ least: 0.25, whole: 0.7, against: 0.45, big: 0.4, same: 0.6, cap: 49, trend: 0.35 });
const small = (P) => SMALL.includes(P.code), half = (P) => (small(P) ? HALF.small : HALF.big), round = (x) => Math.round(x * 100) / 100;

/**
 * Where the pattern P (the common form of ./patternShapes.js) stands after the last of these finished candles: { st, dir, at (the candle of its last event), trig, out (prices; for the next candle while it waits), edges (while it has no
 * side: the two prices it waits for), back }. Told candle by candle, so more candles never change what was said of the earlier ones.
 */
export function lifeOf(P, bars) {
  const last = bars.length - 1, s = P.dir, over = (i, st) => ({ st: st === 'fail' && last - i >= LIFE.failed ? 'old' : st, dir: s, at: i, trig: P.trig?.(i) ?? null, out: P.out?.(i) ?? null, edges: null, back: false });
  let ci = P.ci;
  if (P.cut && ci === null) return over(P.cut.i, P.cut.fail ? 'fail' : 'old');
  if (ci === undefined) { // a candle pattern: the closes after it tell
    ci = null;
    for (let i = P.i1 + 1; i <= last && ci === null; i++) {
      const c = s * bars[i].c; if (c < s * P.out(i)) return over(i, 'fail'); if (c > s * P.trig(i)) ci = i; else if (i - P.i1 >= LIFE.wait) return over(i, 'old');
    }
  }
  if (ci === null) {
    if (small(P) && last - P.born >= LIFE.wait) return over(P.born + LIFE.wait, 'old');
    return s ? { st: 'ready', dir: s, at: P.born, trig: P.trig(last + 1), out: P.out(last + 1), edges: null, back: false } : { st: 'ready', dir: 0, at: P.born, trig: null, out: null, edges: P.edges(last + 1), back: false };
  }
  const trig = P.trig(ci), out = P.out(ci); let back = 0;
  if (P.goal !== null && s * (s > 0 ? bars[ci].h : bars[ci].l) >= s * P.goal) return over(ci, 'old'); // one candle made the whole move
  for (let i = ci + 1; i <= last; i++) {
    const b = bars[i];
    if (P.gone === i || s * b.c < s * out) return over(i, 'fail');
    if (P.goal !== null && s * (s > 0 ? b.h : b.l) >= s * P.goal) return over(i, 'old');
    back = s * b.c < s * trig ? back + 1 : 0;
    if (back >= LIFE.back || i - ci >= (small(P) ? LIFE.small : LIFE.big)) return over(i, 'old');
  }
  return { st: 'done', dir: s, at: ci, trig, out, edges: null, back: back > 0 };
}

/** How strong a living pattern is at candle `last`, 0 … 1. */
export const strengthOf = (P, L, last) => (L.st !== 'ready' && L.st !== 'done' ? 0 : BASE[P.code] * P.q * (L.st === 'ready' ? 0.7 : 1) * (L.back ? 0.5 : 1) * 0.5 ** ((last - L.at) / half(P)));

/** Where price goes when no pattern says anything: over 20 candles at least 1.5 ATR, and not only to and fro. */
function driftOf(bars, a) {
  const last = bars.length - 1, net = (bars[last].c - bars[last - 20].c) / a; let path = 0; for (let i = last - 19; i <= last; i++) path += Math.abs(bars[i].c - bars[i - 1].c) / a;
  const dir = Math.abs(net) >= 1.5 && Math.abs(net) >= 0.25 * path ? Math.sign(net) : 0;
  return { dir, q: dir ? Math.min(RULE.trend, 0.1 + 0.05 * Math.abs(net)) : 0.1 };
}

/** The swing prices on side s (+1 above) that no later candle has gone through: what price meets next on that way. */
function openSwings(bars, s) {
  const from = Math.max(0, bars.length - 100), out = []; let top = -Infinity, j = bars.length;
  for (const p of pivots(bars, s).reverse()) { if (p < from) break; while (--j > p) top = Math.max(top, s * (s > 0 ? bars[j].h : bars[j].l)); const v = s * (s > 0 ? bars[p].h : bars[p].l); if (v > top) out.push(s * v); top = Math.max(top, v); }
  return out;
}

/** The context of the pattern P on its own candles, each 0 … 1: { prior, place, volume (null: not known) }. */
function contextOf(P, L, bars, atr) {
  const s = L.dir, a = atr[Math.max(14, P.i0)] || atr.at(-1), i0 = P.i0, value = (b, far) => s * (far === s > 0 ? b.h : b.l), slice = (from, to) => bars.slice(Math.max(0, from), to); let prior, place;
  if (P.kind === 'rev') {
    const end = Math.min(...slice(i0, P.i1 + 1).map((b) => value(b, false))), before = slice(i0 - 20, i0 + 1), top = Math.max(...before.map((b) => value(b, true))); prior = ramp((top - end) / a, 1, 4);
    const all = slice(P.i1 - 99, P.i1 + 1), foot = Math.min(...all.map((b) => value(b, false))), head = Math.max(...all.map((b) => value(b, true))); place = ramp(-(end - foot) / (head - foot || 1), -0.5, -0.15);
  } else {
    const from = Math.max(0, i0 - (P.kind === 'cont' ? 20 : 30)), net = (s * (bars[i0].c - bars[from].c)) / a; prior = P.kind === 'cont' ? ramp(net, -1, 2) : ramp(net, -2, 1);
    const last = slice(-50), mean = last.reduce((q, b) => q + b.c, 0) / last.length; place = ramp((s * (bars.at(-1).c - mean)) / atr.at(-1), 0, 1);
  }
  const e = L.st === 'done' ? L.at : P.i1, usual = slice(e - 20, e), sum = usual.reduce((q, b) => q + b.v, 0);
  return { prior, place, volume: usual.length === 20 && sum > 0 && Number.isFinite(bars[e].v) ? ramp((20 * bars[e].v) / sum, 0.8, 1.8) : null };
}

/**
 * What one timeframe says at its last close. candles: finished ones, oldest first ({ t, o, h, l, c, v }); ms: how long one is. → null: too few, or a hole in the last FEWEST; else
 *   { t, close, atr, code, name, dir, st ('ready' | 'done' | 'fail' | 'none'), q (its strength), trig, out, edges ([upper, lower]: what it waits for, or without a pattern the last 20 candles' high and low), back, kind,
 *     also: the next strongest living pattern of another kind or side { code, name, dir, st }, or null, from, to (the time its pattern is made of), context, swings: { up, down }, H (historiesOf's, for hintOf) }
 */
export function readFrame(candles, ms) {
  const bars = (candles ?? []).slice(-READ), n = bars.length, last = n - 1;
  if (n < FEWEST || bars[last].t - bars[n - FEWEST].t !== (FEWEST - 1) * ms || !bars.every((b) => [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite))) return null;
  const atr = atrSeries(bars, 14), a = atr[last]; if (!(a > 0)) return null;
  const from = last - 2 * LIFE.big - 30, H = historiesOf(bars), alive = []; let best = null, lost = null;
  for (const P of [...classicShapes(bars, H, from), ...moveShapes(bars, atr, from)]) {
    const L = lifeOf(P, bars), q = strengthOf(P, L, last);
    if (q >= RULE.least) alive.push({ P, L, q });
    if (q >= RULE.least && (!best || q > best.q || (q === best.q && L.at > best.L.at))) best = { P, L, q };
    if (L.st === 'fail' && (!lost || L.at > lost.L.at)) lost = { P, L, q: 0.2 };
  }
  const drift = driftOf(bars, a), near = bars.slice(-20), rims = [Math.max(...near.map((b) => b.h)), Math.min(...near.map((b) => b.l))], base = { t: bars[last].t, close: bars[last].c, atr: a, drift: drift.dir, swings: { up: openSwings(bars, 1), down: openSwings(bars, -1) }, H };
  const x = best ?? lost;
  if (!x) return { ...base, code: ['DN', 'FLAT', 'UP'][drift.dir + 1], name: ['FALLING', 'SIDEWAYS', 'RISING'][drift.dir + 1], dir: drift.dir, st: 'none', q: drift.q, trig: null, out: null, edges: rims, back: false, kind: null, also: null, from: null, to: null, context: null };
  const { P, L, q } = x, failed = !best, next = alive.filter((o) => o.P.code !== P.code || o.L.dir !== L.dir).sort((a, b) => b.q - a.q)[0];
  return {
    ...base, code: P.code, name: P.name, dir: failed ? 0 : L.dir, st: L.st, q, trig: failed ? null : L.trig, out: failed ? null : L.out, edges: failed ? rims : L.edges, back: L.back, kind: P.kind, also: next ? { code: next.P.code, name: next.P.name, dir: next.L.dir, st: next.L.st } : null,
    from: bars[P.i0].t, to: bars[L.st === 'done' ? L.at : P.i1].t + ms, context: !failed && L.dir ? contextOf(P, L, bars, atr) : null,
  };
}

/** How much of its weight a timeframe's reading R gives to side s, −1 … 1. M: the M5 reading (its candles are not counted twice), or null. */
export function shareOf(R, s, M = null) {
  if (!R || !R.dir) return 0;
  const inside = M?.from != null && R.from !== null && R.dir === M.dir ? Math.max(0, Math.min(R.to, M.to) - Math.max(R.from, M.from)) / (R.to - R.from) : 0;
  return s * R.dir * Math.min(1, R.q / RULE.whole) * (inside >= RULE.same ? 0.5 : 1);
}

/** How far it is to the nearest swing of M15, M30 and H1 that stands in the way, 0 (at it) … 1 (2.5 ATR of M5 or more, or none); null: none of them is known. */
function roomOf(M, s, reads) {
  const known = ['M15', 'M30', 'H1'].map((tf) => reads[tf]).filter(Boolean); if (!known.length) return null;
  const way = known.flatMap((R) => (s > 0 ? R.swings.up : R.swings.down)).map((p) => s * (p - M.close)).filter((d) => d > 0);
  return way.length ? ramp(Math.min(...way) / M.atr, 0.5, 2.5) : 1;
}

/**
 * What the six timeframes say together. reads: { H4, H1, M30, M15, M5, M1 }: readFrame's, null: not known. →
 *   { kind, dir, score, agree, parts, rival, word, sub }
 *   kind   'side': M5 has a pattern with a side, and nothing clearly against it; 'clash': the timeframes contradict each other (rival: the one against M5); 'calm': M5 has none; 'wait': M5 is not known
 *   score  0 … 100, null without a side on M5; parts: { pattern, prior, place, room, volume, frames: { M15, … } }, the points it is the sum of; agree: how many of the six are on its side
 */
export function patternAnswer(reads) {
  const M = reads?.M5 ?? null, others = Object.keys(WEIGHT.frames), missing = TFS.filter((tf) => !reads?.[tf]), none = { dir: 0, score: null, agree: 0, parts: null, rival: null };
  if (!M) return { ...none, kind: 'wait', word: 'LOADING', sub: missing.length < TFS.length ? missing.slice(0, 3).join(' ') : '' };
  if (!M.dir || !M.context) {
    const lead = ['M15', 'M30', 'H1', 'H4'].map((tf) => [tf, reads[tf]]).find(([, R]) => R && R.dir && R.st !== 'none' && R.q >= RULE.against);
    return { ...none, kind: 'calm', word: M.st === 'ready' ? 'NO SIDE YET' : 'NO PATTERN', sub: lead ? { tf: lead[0], dir: lead[1].dir, code: lead[1].code } : `M5 ${M.st === 'none' ? M.name : M.st === 'fail' ? `${M.code} FAILED` : M.code}` };
  }
  const s = M.dir, W = WEIGHT, C = M.context, share = Object.fromEntries(others.map((tf) => [tf, shareOf(reads[tf], s, M)]));
  const parts = { pattern: W.pattern * M.q, prior: W.prior * C.prior, place: W.place * C.place, room: W.room * (roomOf(M, s, reads) ?? 0), volume: W.volume * (C.volume ?? 0), frames: Object.fromEntries(others.map((tf) => [tf, round(W.frames[tf] * share[tf])])) };
  const against = (tf) => { const R = reads[tf]; return Boolean(R) && R.dir === -s && R.st !== 'none' && R.q >= RULE.against; }, bigger = ['M30', 'H1', 'H4'], heavy = bigger.reduce((q, tf) => q + W.frames[tf], 0), big = bigger.reduce((q, tf) => q + W.frames[tf] * share[tf], 0) / heavy;
  const clash = against('M15') || (big <= -RULE.big && bigger.some(against)), sum = parts.pattern + parts.prior + parts.place + parts.room + parts.volume + others.reduce((q, tf) => q + parts.frames[tf], 0);
  const score = Math.min(clash ? RULE.cap : 100, Math.max(0, Math.round(sum))), agree = TFS.filter((tf) => reads[tf]?.dir === s).length, side = s > 0 ? 'BULL' : 'BEAR';
  for (const k of ['pattern', 'prior', 'place', 'room', 'volume']) parts[k] = round(parts[k]);
  if (clash) { const rival = ['M15', ...bigger].filter(against).sort((x, y) => parts.frames[x] - parts.frames[y])[0]; return { kind: 'clash', dir: 0, score, agree, parts, rival, word: 'CONFLICT', sub: '' }; }
  return { kind: 'side', dir: s, score, agree, parts, rival: null, word: M.st === 'ready' ? `${side} SETUP` : score >= 50 ? `${side}ISH` : `WEAK ${side}`, sub: `${agree}/6 AGREE` };
}
