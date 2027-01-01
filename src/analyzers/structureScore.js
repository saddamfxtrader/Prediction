import { addFractalCandle, fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from './structure.js';
import { atrSeries } from './range.js';

/*
 * The weighted score of the market structure of M1, M5 and M15 together, as Bullish % and Bearish % (100 in all).
 * It says which way the structure is heavier now. It is not a chance that price goes that way, nor a win rate.
 *
 * Pure: finished candles and a time in, numbers out. No clock, no request, nothing kept: whatever happened to a break is read
 * again from the candles every time, so a reload gives the same number, and nothing later than `asOf` is ever read.
 *
 * The structure is the app's own engine, candle by candle (src/analyzers/structure.js addFractalCandle, only called): this
 * file watches the swings and breaks it makes and never decides itself what a BOS or a CHoCH is.
 *
 * Six slots: M1, M5, M15 × I (internal), E (external). Every break still remembered is an item of its side:
 *
 *   W × ρ × Q × M × U × C × D × N
 *     W  the slot's weight: longer swings weigh more       ρ  BOS 1, a CHoCH less until a BOS its way confirms it
 *     Q  how well it broke (its candle)                    M  what became of it since (LIFE, below)
 *     U  the other side broke after it                     C  where it stands: its swing, the trend, the pullback, I against E
 *     D  its age                                           N  whipsaw, no BOS for long, late candles
 *
 * A break that failed counts 0, and a part of its weight goes to the other side (a Transfer item). A side's total: breaks of
 * one quarter hour are one move, told once (each next one half as much); a slot has a cap; the smaller of the two sums. Then
 *
 *   Bullish % = (B + K) ÷ (B + R + 2K) × 100      Strength = (B + R) ÷ (B + R + 2K) × 100: how much evidence there is at all
 *
 * The numbers are in SCORE and nowhere else. Where each comes from, what was tried and what it could not do: README.md and
 * research/README.md. The "#" numbers are those of the 64 places of the README's table; what scores 0 there is not read here.
 */

const freeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };

export const SCORE = freeze({
  K: 50, // what both sides start with: little evidence stays near 50
  coverage: 0.8, // the slots known must hold this share of all the weight, else no percent at all
  minCandles: 400, // finished candles a timeframe needs
  lateMax: 2, graceMs: 60_000, // a timeframe more candles behind than this is left out; a close younger than this is not late yet
  weight: { most: 100, minutes: 315, power: 0.5 }, // W = most × (the minutes a slot's swing spans ÷ those of M15 E) ^ power
  rho: { bos: 1, sureFast: 0.85, sureLate: 0.75, choch: 0.6, first: 0.5, fastWithin: { I: 10, E: 30 } },
  q: {
    base: 0.5, body: 0.35, bodyFull: 2.6, beyond: 0.35, beyondFull: 1.95, place: 0.3, lo: 0.5, hi: 1.5, // Full: in ATRs
    spike: 3, spikeMost: 1, grind: -0.1, grindBody: 0.25, grindBars: 5, pace: 0.05, several: 0.1,
    vol: 0.1, volHigh: 1.5, volLow: 0.7, volBars: 20, takerHigh: 0.55, takerLow: 0.45,
  },
  life: {
    window: { I: 3, E: 4 }, // candles after the break in which it can still fail
    fail: 0.5, hold: 0.15, reclaim: 0.1, reclaimWithin: 12, // in ATRs from the level; candles
    impulseBody: 1, impulsePlace: 0.3, retest: { I: 20, E: 40 },
    M: { FRESH: 1, ACCEPTED: 1.15, RETEST_HELD: 1.25, WEAKENING: 0.6, LEVEL_LOST: 0.8, RECLAIMED: 0.8, FAILED: 0, STRUCTURE_FAILURE: 0 },
    transfer: { quick: 0.4, slow: 0.3, structure: 0.5, quickWithin: 2 },
  },
  u: { choch: 0.5, bos: 0.2, failed: 0.9 },
  c: {
    lo: 0.6, hi: 1.4, lim: { swing: [-0.075, 0.075], trend: [-0.075, 0.1], pullback: [-0.15, 0.1], scope: [-0.1, 0.1] },
    held: 0.05, power: 0.025, powerHigh: { I: 2, E: 5 }, powerLow: { I: 1, E: 3 }, lasted: 0.025, lastedLong: { I: 15, E: 40 }, lastedShort: { I: 5, E: 15 },
    order: 0.025, failedSwing: -0.05, legLong: 0.02, legShort: -0.04, legFull: 1, legWeak: 0.6, chain: [0, 0, 0.04, 0.06, 0.06, 0.03],
    flip: [[0.5, -0.1], [1, -0.05]], depth: [[0.382, 0.05], [0.618, 0], [0.786, -0.05], [Infinity, -0.12]],
    calm: 0.04, calmAt: 0.6, hard: -0.08, hardAt: 1, long: -0.05, longAt: 2, resumed: 0.05,
    bosWithE: 0.05, chochWithE: 0.06, againstE: -0.1, turning: -0.025, turned: -0.05, deepPart: 0.5, good: 0.02, latePart: 0.85, late: -0.03,
  },
  d: { half: { I: 12, E: 30 }, unsure: 0.75, floor: 0.35, keep: 6 }, // half-lives in candles; keep: in half-lives
  n: { whipsaw: [1, 1, 0.85, 0.7, 0.55], chop: 0.85, chopBars: { I: 40, E: 160 }, late: 0.5 },
  move: { ms: 900_000, next: 0.5, most: 1.5 }, // one move: a quarter hour
  slotMost: { M1: 1, M5: 1.5, M15: 1.5 }, // × W, a slot's cap a side
  breakMost: { M1: 1, M5: Infinity, M15: Infinity }, // × W, one break's cap: M1 alone never throws the percent far
  steps: [56, 65], // Strength's three steps: the 33rd and 67th percentile of 560 real days
  lit: { on: 55, off: 52, back: 60 }, // a side is ahead from `on` until it is under `off`, read over the last `back` minutes
});

export const SCORE_MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });
export const SCORE_TFS = Object.freeze(['M1', 'M5', 'M15']);
const SCOPES = Object.freeze([Object.freeze({ scope: 'I', k: INTERNAL_PIVOT }), Object.freeze({ scope: 'E', k: EXTERNAL_PIVOT })]);
/** The six slots and their weights W (M15 E: 100). */
export const SCORE_SLOTS = Object.freeze(SCORE_TFS.flatMap((tf) => SCOPES.map(({ scope, k }) => {
  const w = SCORE.weight, minutes = ((2 * k + 1) * SCORE_MS[tf]) / 60_000;
  return Object.freeze({ id: `${tf}-${scope}`, tf, scope, k, W: w.most * (minutes / w.minutes) ** w.power });
})));
const W = Object.freeze(Object.fromEntries(SCORE_SLOTS.map((s) => [s.id, s.W])));
const W_ALL = SCORE_SLOTS.reduce((a, s) => a + s.W, 0);
/** The states of a break (LIFE), as the ledger names them. */
export const SCORE_STATES = Object.freeze(Object.keys(SCORE.life.M));

const clip = (x, [lo, hi]) => (x < lo ? lo : x > hi ? hi : x);
const dead = (state) => state === 'FAILED' || state === 'STRUCTURE_FAILURE';
const quarter = (t) => Math.floor(t / SCORE.move.ms);

/* ---------- a timeframe's candles ---------- */

/** Only whole candles in time order, each time once: a bad or out-of-order one is left out, never repaired. */
function wholeOnes(list) {
  const out = [];
  for (const b of Array.isArray(list) ? list : []) {
    if (b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite) && b.h >= b.l && b.l > 0 && (!out.length || b.t > out.at(-1).t)) out.push(b);
  }
  return out;
}

/** The candles as columns, with running sums of the bodies and the volumes (sBody[i]: of the first i candles). */
function columns(list, ms) {
  const n = list.length, col = (f) => Float64Array.from(list, f);
  const X = { n, ms, list, t: col((b) => b.t), o: col((b) => b.o), h: col((b) => b.h), l: col((b) => b.l), c: col((b) => b.c), v: col((b) => b.v ?? NaN), bv: col((b) => b.bv ?? NaN),
    body: col((b) => Math.abs(b.c - b.o)), atr: Float64Array.from(atrSeries(list)) };
  const sums = (src) => { const s = new Float64Array(n + 1); for (let i = 0; i < n; i++) s[i + 1] = s[i] + (Number.isFinite(src[i]) ? src[i] : 0); return s; };
  X.sBody = sums(X.body); X.sVol = sums(X.v);
  return X;
}

/** Where in its range the candle i closed, 0 – 1 the way of side s (0.5 for a candle without a range). */
const placeOf = (X, i, s) => { const span = X.h[i] - X.l[i]; return span > 0 ? (s > 0 ? X.c[i] - X.l[i] : X.h[i] - X.c[i]) / span : 0.5; };

/** The newest candle finished by asOf (−1: none). */
function indexAt(X, asOf) {
  let lo = 0, hi = X.n - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (X.t[m] + X.ms <= asOf) { at = m; lo = m + 1; } else hi = m - 1; }
  return at;
}

/* ---------- a slot: the engine's breaks, and what is fixed about each once its candle has closed ---------- */

/**
 * One slot read candle by candle through the app's engine. events: its breaks, oldest first; the rest are the engine's state after each
 * candle: trend, run (CHoCHs in a row), standing high / low (NaN: none), last (the newest break so far), lastBos (its candle), weak (a
 * failure swing since the newest break), top / topAt (the furthest price its way since the newest break, and its candle).
 */
function slotOf(X, slot) {
  const { k } = slot, n = X.n, st = fractalStructure([]), events = [], num = () => new Float64Array(n).fill(NaN), int = () => new Int32Array(n).fill(-1);
  const Z = { slot, events, trend: new Int8Array(n), run: new Int8Array(n), high: num(), low: num(), last: int(), lastBos: int(), weak: new Int8Array(n), top: num(), topAt: int() };
  const swings = { 1: [], [-1]: [] }, open = { 1: [], [-1]: [] }, since = { 1: [], [-1]: [] }; // every fractal: the newest two, those not broken yet, those since the newest break
  let chain = 0, origin = NaN; // BOS in a row; where the last break's move began: the swing that protects the trend
  for (let i = 0; i < n; i++) {
    const high0 = st.high, low0 = st.low, highGone = high0?.broken, lowGone = low0?.broken, trend0 = st.trend;
    addFractalCandle(st, X.list[i], k);
    const j = i - k; // the candle that may be a fractal now that k candles have closed after it
    if (j >= k) for (const s of [1, -1]) {
      const p = s > 0 ? X.h : X.l; let is = true;
      for (let d = 1; d <= k && is; d++) is = s * (p[j] - p[j - d]) > 0 && s * (p[j] - p[j + d]) >= 0;
      if (is) for (const list of [swings[s], open[s], since[s]]) list.push(p[j]);
    }
    const crossed = { 1: 0, [-1]: 0 };
    for (const s of [1, -1]) {
      open[s] = open[s].filter((p) => { const gone = s * (X.c[i] - p) > 0; if (gone) crossed[s]++; return !gone; }).slice(-400);
      if (swings[s].length > 60) swings[s].splice(0, swings[s].length - 2);
    }
    const up = st.high?.broken && (st.high !== high0 || !highGone), down = st.low?.broken && (st.low !== low0 || !lowGone);
    if (up || down) {
      const side = up ? 1 : -1, sw = up ? st.high : st.low, L = sw.price, type = st.last, before = events.at(-1);
      let from = Math.max(0, i - Math.round((X.t[i] - sw.t) / X.ms)); while (from < i && X.t[from] < sw.t) from++; // the swing's candle
      // the move that broke it: from its far extreme between the swing and the break
      let ext = side > 0 ? Infinity : -Infinity, extAt = from;
      for (let q = from; q <= i; q++) { const p = side > 0 ? X.l[q] : X.h[q]; if (side * (ext - p) > 0) { ext = p; extAt = q; } }
      chain = type === 'bos' ? (trend0 === side ? chain + 1 : 1) : 0;
      const [h1, h2] = swings[1].slice(-2), [l1, l2] = swings[-1].slice(-2), two = h2 !== undefined && l2 !== undefined;
      events.push({ side, type, first: trend0 === 0, i, t: X.t[i], L, from, A: i > 0 ? X.atr[i - 1] : NaN, chain, ext, extAt, n: events.length, several: crossed[side],
        order: two ? side * (h2 > h1 && l2 > l1 ? 1 : h2 < h1 && l2 < l1 ? -1 : 0) : 0, // HH and HL: +1 its way
        heldBroken: type === 'choch' && Number.isFinite(origin) ? side * (X.c[i] - origin) > 0 : null,
        legBefore: before?.side === side ? Math.abs(L - before.ext) : NaN });
      origin = ext; since[1] = []; since[-1] = [];
    }
    if (events.length) {
      const e = events.at(-1), p = e.side > 0 ? X.h[i] : X.l[i];
      if (e.i === i || e.side * (p - Z.top[i - 1]) >= 0) { Z.top[i] = p; Z.topAt[i] = i; } else { Z.top[i] = Z.top[i - 1]; Z.topAt[i] = Z.topAt[i - 1]; }
    }
    const [a, b] = since[st.trend]?.slice(-2) ?? [];
    Z.trend[i] = st.trend; Z.run[i] = Math.min(9, st.run ?? 0); Z.weak[i] = b !== undefined && st.trend * (b - a) < 0 ? 1 : 0;
    if (st.high && !st.high.broken) Z.high[i] = st.high.price;
    if (st.low && !st.low.broken) Z.low[i] = st.low.price;
    Z.last[i] = events.length - 1; Z.lastBos[i] = (up || down) && st.last === 'bos' ? i : i ? Z.lastBos[i - 1] : -1;
  }
  events.forEach((e, q) => fix(e, events[q + 1], X, slot));
  return Z;
}

/** Q: how well a break broke, from its candle and those before it; why: the numbers of the list that had a part. */
function quality({ i, side, A, L, several }, X) {
  const q = SCORE.q; if (!(A > 0)) return { Q: 1, why: [] };
  const body = X.body[i] / A, beyond = Math.abs(X.c[i] - L) / A, why = []; let adj = 0;
  const m = Math.min(q.grindBars, i);
  if (m > 0 && (X.sBody[i] - X.sBody[i - m]) / m <= q.grindBody * A) { adj += q.grind; why.push('#15'); }
  else if (i >= 4 && [1, 2, 3].every((d) => side * (X.c[i - d] - X.c[i - d - 1]) > 0)) { adj += q.pace; why.push('#19'); }
  if (several >= 2) { adj += q.several; why.push('#20'); }
  const nv = Math.min(q.volBars, i), usual = nv ? (X.sVol[i] - X.sVol[i - nv]) / nv : 0;
  if (X.v[i] > 0 && usual > 0 && Number.isFinite(X.bv[i])) {
    const share = side > 0 ? X.bv[i] / X.v[i] : 1 - X.bv[i] / X.v[i], times = X.v[i] / usual;
    if (times < q.volLow || share < q.takerLow) { adj -= q.vol; why.push('#21−'); }
    else if (times >= q.volHigh && share >= q.takerHigh) { adj += q.vol; why.push('#21+'); }
  }
  let Q = clip(q.base + q.body * Math.min(body / q.bodyFull, 1) + q.beyond * Math.min(beyond / q.beyondFull, 1) + q.place * placeOf(X, i, side) + adj, [q.lo, q.hi]);
  if (body > q.spike) { Q = Math.min(Q, q.spikeMost); why.push('#59'); }
  return { Q, why };
}

/**
 * LIFE: what became of a break, candle by candle after it, `len` candles on: [{ n, state, tau, failN }], a row only when it changes.
 * n: candles since the break; d: the close's distance beyond the broken level in ATRs (of the candle before the break), its way.
 *
 *   FRESH             the break's candle, and until one of the others
 *   WEAKENING         in the window: a close less than `hold` beyond the level, or a strong candle against it (a possible false breakout)
 *   FAILED            in the window: a close `fail` back through the level. tau of the weight goes to the other side
 *   STRUCTURE_FAILURE the same with one strong candle against it: more of it goes over
 *   RECLAIMED         a failed one whose level price took back within `reclaimWithin` candles (once: failing again is for good)
 *   ACCEPTED          two closes in a row at least `hold` beyond the level
 *   RETEST_HELD       price came back to the level, left it again and closed beyond the best close so far
 *   LEVEL_LOST        after the window: a close `fail` back through the level; two closes beyond it make it ACCEPTED again
 */
export function lifeOf({ i, side: s, L, A }, X, scope, len) {
  const m = SCORE.life, T = m.transfer, F = m.window[scope], rows = [{ n: 0, state: 'FRESH', tau: 0, failN: -1 }];
  if (!(A > 0)) return rows;
  let state = 'FRESH', failN = -1, row = 0, best = s * X.c[i], away = (s * (X.c[i] - L)) / A >= m.hold, back = false, held = false, over = false;
  const set = (n, st, tau = 0) => { if (st !== state) { state = st; rows.push({ n, state, tau, failN }); } };
  const tauOf = (n) => (n <= T.quickWithin ? T.quick : T.slow);
  for (let n = 1; n <= len; n++) {
    const q = i + n, c = X.c[q], d = (s * (c - L)) / A, against = (s * (X.o[q] - c)) / A >= m.impulseBody && placeOf(X, q, s) <= m.impulsePlace;
    if (dead(state)) {
      if (over || n - failN > m.reclaimWithin) break;
      if (d >= m.reclaim) set(n, 'RECLAIMED');
      continue;
    }
    if (state === 'RECLAIMED') {
      if (n > 2 * F) break;
      if (d <= -m.fail) { over = true; failN = n; set(n, 'FAILED', tauOf(n)); }
      continue;
    }
    if (d <= -m.fail) {
      row = 0;
      if (n <= F) { failN = n; if (against) set(n, 'STRUCTURE_FAILURE', T.structure); else set(n, 'FAILED', tauOf(n)); }
      else { set(n, 'LEVEL_LOST'); held = false; back = false; }
    } else if (n <= F && (d < m.hold || against)) { set(n, 'WEAKENING'); row = d >= m.hold ? 1 : 0; }
    else if (d >= m.hold) {
      row++;
      if (state === 'LEVEL_LOST') { if (row >= 2) set(n, 'ACCEPTED'); }
      else if (held || (back && s * c > best && n <= m.retest[scope])) { held = true; set(n, 'RETEST_HELD'); }
      else if (row >= 2) set(n, 'ACCEPTED');
      else if (state === 'WEAKENING') set(n, 'FRESH');
      if (away && (s * ((s > 0 ? X.l[q] : X.h[q]) - L)) / A <= m.hold) back = true; // its wick came back to the level
      away = true;
    } else row = 0;
    if (s * c > best) best = s * c;
  }
  return rows;
}

/** What is fixed about break e once its candle has closed (Q, its swing, the trend it broke in), and its life; next: the slot's next break. */
function fix(e, next, X, { scope }) {
  const g = SCORE.c, half = SCORE.d.half[scope], sum = (list) => list.reduce((a, [x]) => a + x, 0), tags = (list) => list.map(([, tag]) => tag);
  const { Q, why } = quality(e, X), power = Math.abs(e.ext - e.L) / e.A, lasted = e.i - e.from, swing = [], trend = [];
  if (e.heldBroken != null) swing.push(e.heldBroken ? [g.held, '#8+'] : [-g.held, '#8−']);
  if (power >= g.powerHigh[scope]) swing.push([g.power, '#9+']); else if (power < g.powerLow[scope]) swing.push([-g.power, '#9−']);
  if (lasted >= g.lastedLong[scope]) swing.push([g.lasted, '#10+']); else if (lasted < g.lastedShort[scope]) swing.push([-g.lasted, '#10−']);
  if (e.order) trend.push([e.order * g.order, e.order > 0 ? '#6+' : '#6−']);
  if (e.type === 'bos' && g.chain[e.chain]) trend.push([g.chain[e.chain], e.chain >= g.chain.length - 1 ? '#36' : '#34']);
  e.Q = Q; e.swing = clip(sum(swing), g.lim.swing); e.trend = sum(trend); e.why = [...why, ...tags(swing), ...tags(trend)];
  e.next = next?.i ?? Infinity; // the slot's next break
  e.sure = e.type === 'choch' && next?.type === 'bos' && next.side === e.side ? next.i : Infinity; // the BOS that confirms a CHoCH
  // read on as long as it can count: `keep` half-lives, or until the next break
  e.life = lifeOf(e, X, scope, Math.min(X.n - 1, e.next === Infinity ? X.n - 1 : e.next + Math.ceil(SCORE.d.keep * half) + 1) - e.i);
}

/**
 * One timeframe ready to be scored: its finished candles ({ t, o, h, l, c, v, bv }, oldest first; v and bv: the volume and the takers' buys)
 * read once. Kept by the feed until a new candle comes. tf: 'M1' | 'M5' | 'M15'.
 */
export function scoreHistory(candles, tf) {
  const X = columns(wholeOnes(candles), SCORE_MS[tf]);
  return Object.freeze({ tf, X, slots: Object.fromEntries(SCORE_SLOTS.filter((s) => s.tf === tf).map((s) => [s.scope, slotOf(X, s)])) });
}

/* ---------- the score at a time ---------- */

/** A break's row of its life n candles after it. */
function stateAt(e, n) { let r = e.life[0]; for (const x of e.life) { if (x.n > n) break; r = x; } return r; }
/** The slot's newest break that has not failed by candle i, or null (one of the last dozen). */
function standing(Z, i) {
  for (let q = Z.last[i], seen = 0; q >= 0 && seen < 12; q--, seen++) if (!dead(stateAt(Z.events[q], i - Z.events[q].i).state)) return Z.events[q];
  return null;
}

/** The pullback of the trend's last standing break e, now: the parts of C and their tags. */
function pullbackOf(e, Z, X, i) {
  const g = SCORE.c, { side: s } = e, out = []; let top = Z.top[i], topAt = Z.topAt[i];
  if (e.n !== Z.last[i]) { top = s > 0 ? -Infinity : Infinity; for (let q = e.i; q <= i; q++) { const p = s > 0 ? X.h[q] : X.l[q]; if (s * (p - top) >= 0) { top = p; topAt = q; } } } // the newest one failed
  const leg = Math.abs(top - e.ext), deep = leg > 0 ? Math.max(0, (s * (top - X.c[i])) / leg) : 0, other = s > 0 ? Z.low[i] : Z.high[i];
  // how deep it went, or how near the next CHoCH is: the worse of the two, once
  let [, part] = g.depth.find(([to]) => deep <= to), tag = part > 0 ? '#41+' : part < 0 ? '#41−' : null;
  if (Number.isFinite(other) && X.atr[i] > 0) {
    const near = g.flip.find(([to]) => Math.abs(X.c[i] - other) / X.atr[i] < to);
    if (near && near[1] < part) { [, part] = near; tag = '#2'; }
  }
  if (tag) out.push([part, tag]);
  const bars = i - topAt, legBars = Math.max(1, topAt - e.extAt);
  if (bars >= 3) {
    const pull = (X.sBody[i + 1] - X.sBody[topAt + 1]) / bars, push = (X.sBody[topAt + 1] - X.sBody[e.extAt]) / (topAt - e.extAt + 1);
    if (push > 0 && pull / push <= g.calmAt) out.push([g.calm, '#43+']); else if (push > 0 && pull / push >= g.hardAt) out.push([g.hard, '#43−']);
    if (bars > g.longAt * legBars) out.push([g.long, '#44']);
  }
  if (bars >= 2 && i >= 3 && s * (X.c[i] - e.ext) > 0 && [1, 2, 3].every((d) => s * (X.c[i] - X.c[i - d]) > 0)) out.push([g.resumed, '#45']);
  return out;
}

/** The items of one slot at its candle i: every break remembered and the weight handed over by failed ones. H: the timeframe; late: candles behind. */
function itemsOf(H, scope, i, late, detail) {
  const { X } = H, Z = H.slots[scope], other = H.slots[scope === 'I' ? 'E' : 'I'], { slot, events } = Z, items = [];
  const g = SCORE.c, r = SCORE.rho, half0 = SCORE.d.half[scope], keep = SCORE.d.keep, newest = Z.last[i], trend = Z.trend[i], most = SCORE.breakMost[slot.tf] * slot.W;
  const live = standing(Z, i), against = standing(other, i); // the last standing break here, and of the timeframe's other scope
  // N: the smallest of the three
  let N = SCORE.n.whipsaw[Math.min(Z.run[i], SCORE.n.whipsaw.length - 1)], whyN = N < 1 ? ['#3'] : [];
  if ((Z.lastBos[i] < 0 ? Infinity : i - Z.lastBos[i]) > SCORE.n.chopBars[scope] && SCORE.n.chop < N) { N = SCORE.n.chop; whyN = ['#58']; }
  if (late > 0 && SCORE.n.late < N) { N = SCORE.n.late; whyN = ['#60']; }
  const bosAfter = { 1: false, [-1]: false }; // a BOS of that side newer than the break being read
  for (let q = newest; q >= 0; q--) {
    const e = events[q], s = e.side, age = i - e.i; if (age > Math.ceil(keep * half0) && q !== newest) break;
    const row = stateAt(e, age), gone = dead(row.state), sure = e.sure <= i;
    // ρ
    let rho = r.bos, whyR = [];
    if (e.first) { rho = r.first; whyR = ['#13']; }
    else if (e.type === 'choch') {
      const fast = e.sure - e.i <= r.fastWithin[scope];
      rho = !sure ? r.choch : fast ? r.sureFast : r.sureLate; whyR = sure ? [fast ? '#4' : '#38'] : ['#40'];
    }
    // U: what the other side did since
    let U = 1;
    if (bosAfter[-s]) U = SCORE.u.bos;
    else {
      let opp = null; for (let k = newest; k > q && !opp; k--) if (events[k].side === -s) opp = events[k];
      if (opp) U = trend === s || dead(stateAt(opp, i - opp.i).state) ? SCORE.u.failed : SCORE.u.choch;
    }
    if (e.type === 'bos') bosAfter[s] = true;
    // C: the trend this break is part of …
    const inTrend = [], inPull = [], inScope = [];
    if (e.legBefore > 0) { // the move it began, as far as it went until the next break (or now), against the one before
      const to = Math.min(i, e.next), p = s > 0 ? X.h : X.l; let top = Z.top[to === e.next ? to - 1 : to]; if (to === e.next && s * (p[to] - top) > 0) top = p[to];
      const share = Math.abs(top - e.ext) / e.legBefore; if (share >= g.legFull) inTrend.push([g.legLong, '#12+']); else if (share < g.legWeak) inTrend.push([g.legShort, '#12−']);
    }
    if (e === live && trend === s) { if (Z.weak[i]) inTrend.push([g.failedSwing, '#11']); inPull.push(...pullbackOf(e, Z, X, i)); }
    // … and internal against external
    if (scope === 'I' && against) {
      if (s === against.side) inScope.push(e.type === 'bos' ? [g.bosWithE, '#46'] : [g.chochWithE, '#48']);
      else {
        const turning = trend === s && live?.side === s && live.type === 'bos' && live.chain >= 2 && e.n >= live.n - live.chain + 1; // two BOS against E: no longer a pullback
        inScope.push(turning ? [g.turning, '#49'] : [g.againstE, '#47']);
      }
      const hi = other.high[e.i], lo = other.low[e.i]; // where in E's range it broke
      if (hi > lo) { const at = (X.c[e.i] - lo) / (hi - lo), far = s > 0 ? at : 1 - at; if (far < g.deepPart) inScope.push([g.good, '#50+']); else if (far > g.latePart) inScope.push([g.late, '#50−']); }
    }
    if (scope === 'E' && e === live && against?.side === -s && against.type === 'bos' && against.chain >= 2 && other.trend[i] === -s) inScope.push([g.turned, '#49']);
    const sum = (list) => list.reduce((a, [x]) => a + x, 0), lim = g.lim;
    const C = clip(1 + e.swing + clip(e.trend + sum(inTrend), lim.trend) + clip(sum(inPull), lim.pullback) + clip(sum(inScope), lim.scope), [g.lo, g.hi]);
    // D
    const half = half0 * (e.type === 'choch' && !sure ? SCORE.d.unsure : 1); let D = 2 ** (-age / half);
    if (q !== newest) { if (age > keep * half) D = 0; } else if (!gone) D = Math.max(D, SCORE.d.floor);
    const base = slot.W * rho, M = SCORE.life.M[row.state], fixed = base * e.Q * C * N, value = Math.min(most, fixed * M * U * D);
    const reasons = detail ? [...whyR, ...e.why, ...[...inTrend, ...inPull, ...inScope].map(([, tag]) => tag), ...whyN] : null;
    if (value > 0 || detail) items.push({ side: s, slot: slot.id, move: quarter(e.t), value,
      ...(detail && { id: `${slot.id}@${e.t}`, type: e.type === 'choch' ? 'CHoCH' : 'BOS', state: row.state, base, q: e.Q, m: M, u: U, c: C, d: D, n: N, age, t: e.t, level: e.L, reasons }) });
    // a failed break's weight handed to the other side, until that side breaks itself
    if (!gone) continue;
    const failed = e.i + row.failN, old = i - failed, d = 2 ** (-old / half);
    let broke = false; for (let k = q + 1; k <= newest && !broke; k++) broke = events[k].side === -s && events[k].i >= failed;
    if (broke || old > keep * half) continue;
    items.push({ side: -s, slot: slot.id, move: quarter(X.t[failed]), value: Math.min(most, row.tau * fixed * d),
      ...(detail && { id: `${slot.id}@${e.t}!`, type: 'Transfer', state: row.state, base, q: e.Q, m: row.tau, u: 1, c: C, d, n: N, age: old, t: X.t[failed], level: e.L,
        reasons: [row.state === 'STRUCTURE_FAILURE' ? '#30' : e.type === 'choch' ? '#28' : '#27', '#29'] }) });
  }
  return items;
}

/**
 * One side's total of the items ({ side, slot, move, value }): the smaller of the sum by moves (the largest whole, each next one `next` of
 * the one before, a move at most `most` × its largest) and the sum by slots (each at most its cap). Gives each item its `dedupe`.
 */
export function sideTotal(items, side) {
  const { next, most } = SCORE.move, moves = new Map(), slots = {}; let byMove = 0, bySlot = 0;
  for (const q of items) {
    if (q.side !== side || !(q.value > 0)) continue;
    if (!moves.has(q.move)) moves.set(q.move, []);
    moves.get(q.move).push(q); slots[q.slot] = (slots[q.slot] ?? 0) + q.value;
  }
  for (const list of moves.values()) {
    list.sort((a, b) => b.value - a.value || (a.slot < b.slot ? -1 : 1));
    const sum = list.reduce((a, q, k) => a + q.value * next ** k, 0), cap = most * list[0].value, f = sum > cap ? cap / sum : 1;
    list.forEach((q, k) => { q.dedupe = f * next ** k; });
    byMove += Math.min(sum, cap);
  }
  for (const s of SCORE_SLOTS) if (slots[s.id]) bySlot += Math.min(slots[s.id], SCORE.slotMost[s.tf] * s.W);
  return Math.min(byMove, bySlot);
}

/** The percents of two totals: { bull (exact), bullPct, bearPct (whole, 100 in all: the larger one rounded, so both sides are treated alike), strength }. K: what both start with. */
export function percents(B, R, K = SCORE.K) {
  const all = B + R + 2 * K, bull = (100 * (B + K)) / all, large = Math.round(Math.max(bull, 100 - bull)), bullPct = bull >= 50 ? large : 100 - large;
  return { bull, bullPct, bearPct: 100 - bullPct, strength: (100 * (B + R)) / all };
}

/**
 * The score at asOf from three histories (scoreHistory; null: not there): only candles closed by then are read, so an earlier asOf gives
 * exactly what was known then. detail: with the ledger. →
 * { status: 'ok' | 'insufficient' | 'stale', asOf, bullPct, bearPct, strength, bull, B, R, ledger, adjustments }: the percents null unless ok.
 * ledger: an item a row { id, slot, side, type, state, base (W × ρ), q, m, u, c, d, n, value, dedupe, final, age, t, level, reasons };
 * adjustments: { side, kind: 'cap', value }, what the slots' caps took. Both together are B and R exactly.
 */
export function scoreAt(histories, asOf, { detail = false } = {}) {
  const at = {}; let have = 0, stale = false;
  for (const tf of SCORE_TFS) {
    const X = histories?.[tf]?.X, ms = SCORE_MS[tf], i = X ? indexAt(X, asOf) : -1; if (i < 0) continue;
    const late = Math.max(0, Math.round((Math.floor((asOf - SCORE.graceMs) / ms) * ms - ms - X.t[i]) / ms));
    if (late > SCORE.lateMax) { stale = true; continue; }
    if (i + 1 >= SCORE.minCandles) { at[tf] = { i, late }; have += W[`${tf}-I`] + W[`${tf}-E`]; }
  }
  if (have / W_ALL < SCORE.coverage) return { status: stale ? 'stale' : 'insufficient', asOf, bullPct: null, bearPct: null, strength: null, bull: null, B: 0, R: 0, ledger: [], adjustments: [] };
  const items = SCORE_SLOTS.flatMap(({ tf, scope }) => (at[tf] ? itemsOf(histories[tf], scope, at[tf].i, at[tf].late, detail) : []));
  const B = sideTotal(items, 1), R = sideTotal(items, -1), out = { status: 'ok', asOf, ...percents(B, R), B, R, ledger: [], adjustments: [] };
  if (!detail) return out;
  out.ledger = items.map(({ dedupe = 1, move, ...q }) => ({ ...q, dedupe, final: q.value * dedupe }));
  for (const [side, total] of [[1, B], [-1, R]]) {
    const laid = out.ledger.reduce((a, q) => a + (q.side === side ? q.final : 0), 0);
    if (Math.abs(total - laid) > 1e-9) out.adjustments.push({ side, kind: 'cap', value: total - laid });
  }
  return out;
}

/**
 * One timeframe by itself, for the meter (src/data/timesFeed.js): the Bullish % (whole) of its own two slots, I and E, by the very rules above, in candles and ATRs as they all are; ms: how long its candle is. Its slots weigh what M15's do, so
 * that every timeframe is told alike. candles: its finished ones, oldest first; read at the newest one's close. null: fewer than minCandles.
 */
export function frameScore(candles, ms) {
  const X = columns(wholeOnes(candles), ms), i = X.n - 1, own = SCORE_SLOTS.filter((s) => s.tf === 'M15');
  if (X.n < SCORE.minCandles) return null;
  const H = { tf: 'M15', X, slots: Object.fromEntries(own.map((s) => [s.scope, slotOf(X, s)])) }, items = own.flatMap(({ scope }) => itemsOf(H, scope, i, 0, false));
  return percents(sideTotal(items, 1), sideTotal(items, -1)).bullPct;
}

/** The whole score from candles: { M1, M5, M15 } lists of finished candles, and the time. */
export function scoreStructure({ candles, asOf }) {
  return scoreAt(Object.fromEntries(SCORE_TFS.map((tf) => [tf, scoreHistory(candles?.[tf], tf)])), asOf, { detail: true });
}

/** Strength as shown: 1 little, 2 middling, 3 much evidence, 0 not known. */
export const strengthStep = (strength) => (Number.isFinite(strength) ? 1 + SCORE.steps.filter((x) => strength >= x).length : 0);

/**
 * The side ahead at asOf (+1, −1, 0 none): from 55 % on until it is under 52 %, so a card does not flicker around one number. Nothing is
 * kept for it: the last hour's M1 closes are read again each time, so a reload lights the same card.
 */
export function sideAhead(histories, asOf) {
  const { on, off, back } = SCORE.lit; let side = 0;
  for (let k = back - 1; k >= 0; k--) {
    const { status, bull } = scoreAt(histories, asOf - k * SCORE_MS.M1);
    if (status !== 'ok') { side = 0; continue; }
    if (side && (side > 0 ? bull : 100 - bull) < off) side = 0;
    if (!side) side = bull >= on ? 1 : bull <= 100 - on ? -1 : 0;
  }
  return side;
}
