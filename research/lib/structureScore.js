/*
 * RESEARCH PROTOTYPE (not used by the app): the weighted score of the market structure of M1, M5 and M15,
 * as Bullish % and Bearish %. It says which way the structure is heavier, never a chance of winning.
 *
 * Pure: finished candles in, numbers out. No clock, no network, no memory: the time is `asOf` (ms). The
 * structure itself (swings, BOS, CHoCH) is the app's own engine, candle by candle (src/analyzers/structure.js
 * addFractalCandle, not changed and not copied); this file only watches what it does and weighs it.
 *
 *   prepare(candles, cfg)   everything that is fixed once a candle has closed, per slot (timeframe × scope)
 *   scoreAt(P, asOf, opt)   the score at asOf from what had closed by then: nothing later is ever read
 *   scoreStructure({ candles, asOf, cfg })   both: what the app would call
 *
 * scoreAt on a preparation of the whole history gives exactly what a preparation of the candles up to asOf
 * gives (checked in tools/properties.mjs), so a back-test and the live page are the same thing.
 */
import { addFractalCandle, fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../../src/analyzers/structure.js';
import { atrSeries } from '../../src/analyzers/range.js';
import { EQ_ATR } from '../../src/analyzers/levels.js';

export const MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });
export const TFS = Object.freeze(['M1', 'M5', 'M15']);
/** The six slots: timeframe × scope (I internal, E external), with the minutes a swing spans (2k + 1 candles). */
export const SLOTS = Object.freeze(TFS.flatMap((tf) => [['I', INTERNAL_PIVOT], ['E', EXTERNAL_PIVOT]].map(([scope, k]) =>
  Object.freeze({ id: `${tf}-${scope}`, tf, scope, k, minutes: ((2 * k + 1) * MS[tf]) / 60_000 }))));

const freeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };

/** Every number of the engine, in one place. START: the starting values of the instruction (v2), before any change. */
export const START = freeze({
  alpha: 0.5, K: 40, coverage: 0.8, minCandles: 300, lateMax: 2, graceMs: 0,
  rho: { bos: 1, fast: 0.85, late: 0.75, mss: 0.75, choch: 0.6, first: 0.5, fastWithin: { I: 10, E: 30 }, mssQ: 1.25 },
  q: { base: 0.5, body: 0.35, bodyScale: 2, pen: 0.35, penScale: 1.5, clv: 0.3, lo: 0.5, hi: 1.5, spike: 3, spikeMax: 1,
    grind: -0.1, grindBody: 0.25, grindBars: 5, pace: 0.05, multi: 0.1, vol: 0.1, volHi: 1.5, volLo: 0.7, volBars: 20, takerHi: 0.55, takerLo: 0.45 },
  m: { F: { I: 3, E: 5 }, fail: 0.25, hold: 0.15, reclaim: 0.1, reclaimWithin: 12, oppBody: 1, oppClv: 0.3, retest: { I: 20, E: 40 }, atBreak: true,
    M: { FRESH: 1, ACCEPTED: 1.15, RETEST_HELD: 1.25, WEAKENING: 0.6, LEVEL_LOST: 0.8, RECLAIMED: 0.8, FAILED: 0, STRUCTURE_FAILURE: 0 },
    tau: { quick: 0.4, slow: 0.3, structure: 0.5, quickWithin: 2 } },
  u: { choch: 0.5, bos: 0.2, failed: 0.9 },
  c: { lo: 0.6, hi: 1.4, lim: { G4: [-0.15, 0.15], G5: [-0.15, 0.2], G6: [-0.15, 0.1], G7: [-0.2, 0.2], G8: [-0.2, 0], G9: [-0.1, 0.12] },
    prot: 0.1, power: 0.05, powerHi: { I: 2, E: 2 }, powerLo: { I: 1, E: 1 }, dur: 0.05, durHi: { I: 15, E: 40 }, durLo: { I: 5, E: 15 },
    hh: 0.05, failSwing: -0.1, legUp: 0.04, legDown: -0.08, legHi: 1, legLo: 0.6, chain: [0, 0, 0.08, 0.12, 0.12, 0.06],
    flip: [[0.5, -0.1], [1, -0.05]], depth: [[0.382, 0.05], [0.618, 0], [0.786, -0.05], [Infinity, -0.12]], pbCalm: 0.04, pbHard: -0.08, pbLong: -0.05, pbEnd: 0.05,
    withBos: 0.1, against: -0.2, withChoch: 0.12, turning: -0.05, turned: -0.1, low: 0.04, high: -0.06,
    htf: -0.15, wall: -0.08, wallAtr: 0.5, sweep: 0.06, sweepBars: 10, eq: 0.04, fvg: 0.04, obOk: 0.04, obLost: -0.06 },
  d: { half: { I: 12, E: 30 }, unsure: 0.75, floor: 0.35, keep: 6 },
  n: { run: [1, 1, 0.85, 0.7, 0.55], chop: 0.85, chopBars: { I: 40, E: 40 }, late: 0.5 },
  sweep: { w: 0.25, again: 0.35, times: 3, wick: 0.05, same: 0.15, half: 6 },
  dedupe: { r: 0.5, cap: 1.5, slot: { M1: 1.5, M5: 1.5, M15: 1.5 }, item: { M1: Infinity, M5: Infinity, M15: Infinity } }, // item: the most one break may count, × W
  align: { all: 1.1, big: 1.05, order: 0.05, max: 1.15, moves: 2 },
  /** Research only: how much of each part counts (0 = left out, 1 = as given). */
  part: { Q: 1, M: 1, T: 1, U: 1, G4: 1, G5: 1, G6: 1, G7: 1, G8: 1, G9: 1, D: 1, N: 1, SW: 1, DD: 1, AL: 1, W: 1, RHO: 1 },
});

/** START with changes: nested objects are merged, lists replaced. */
export function withCfg(changes, base = START) {
  const merge = (a, b) => (Array.isArray(b) || b === null || typeof b !== 'object' ? b
    : Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map((k) => [k, k in b ? merge(a?.[k], b[k]) : a[k]])));
  return freeze(merge(base, changes));
}
/** A slot's base weight: 100 for M15 External, less the shorter its swings are. */
export const weightOf = (slot, cfg) => (cfg.part.W ? 100 * (slot.minutes / 315) ** cfg.alpha : 274 / 6);

const clip = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const good = (b) => b && [b.t, b.o, b.h, b.l, b.c].every(Number.isFinite) && b.h >= b.l && b.l > 0;

/** Only whole candles in time order, each time once: a bad or out-of-order one is left out, never repaired. */
export function clean(list) {
  const out = [];
  for (const b of Array.isArray(list) ? list : []) if (good(b) && (!out.length || b.t > out.at(-1).t)) out.push(b);
  return out;
}

/* ---------- one timeframe: columns ---------- */
function columns(list, ms) {
  const n = list.length, col = () => new Float64Array(n);
  const X = { n, ms, t: col(), o: col(), h: col(), l: col(), c: col(), v: col(), bv: col(), body: col(), atr: Float64Array.from(atrSeries(list)), list };
  for (let i = 0; i < n; i++) {
    const b = list[i];
    X.t[i] = b.t; X.o[i] = b.o; X.h[i] = b.h; X.l[i] = b.l; X.c[i] = b.c; X.v[i] = b.v ?? NaN; X.bv[i] = b.bv ?? NaN; X.body[i] = Math.abs(b.c - b.o);
  }
  const sum = (src) => { const s = new Float64Array(n + 1); for (let i = 0; i < n; i++) s[i + 1] = s[i] + (Number.isFinite(src[i]) ? src[i] : 0); return s; };
  X.sBody = sum(X.body); X.sVol = sum(X.v);
  return X;
}
/** Index of the newest candle finished by `asOf`, −1 none. The candles follow each other (a gap: searched). */
export function indexAt(X, asOf) {
  if (!X.n) return -1;
  let i = Math.floor((asOf - X.ms - X.t[0]) / X.ms);
  if (i >= 0 && i < X.n && X.t[i] + X.ms <= asOf && (i + 1 >= X.n || X.t[i + 1] + X.ms > asOf)) return i;
  let lo = 0, hi = X.n - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (X.t[m] + X.ms <= asOf) { at = m; lo = m + 1; } else hi = m - 1; }
  return at;
}

/* ---------- one slot: the breaks, as the app's engine makes them, with all that is fixed at the break ---------- */
function slotOf(slot, X, cfg) {
  const { k } = slot, st = fractalStructure([]), events = [], sweeps = [], n = X.n;
  // per candle: the engine's state after it (what the next candle and scoreAt read)
  const trend = new Int8Array(n), run = new Int8Array(n), hiP = new Float64Array(n).fill(NaN), loP = new Float64Array(n).fill(NaN);
  const lastEvent = new Int32Array(n).fill(-1), lastBos = new Int32Array(n).fill(-1), lh = new Int8Array(n), top = new Float64Array(n).fill(NaN), topAt = new Int32Array(n).fill(-1); // top: the furthest price the trend's way since the newest break // lh: a failure swing since the last break
  // every fractal, for HH / HL and for breaks of several swings at once
  const highs = [], lows = [], openHigh = [], openLow = [];
  let chain = 0, prot = NaN, origin = -1, sinceHigh = [], sinceLow = [], sweepUp = null, sweepDn = null;
  const sweepOn = (side, i, L, from, A) => { // a wick beyond a standing swing that closed back inside: one item a level, the newest
    const was = side > 0 ? sweepDn : sweepUp;
    const again = was && was.from === from ? { times: was.times + (i - was.last > 1 ? 1 : 0) } : was && Math.abs(was.L - L) <= cfg.sweep.same * A ? { times: was.times + 1 } : { times: 1 };
    const s = { i, last: i, L, from, side, times: again.times, dead: Infinity, bar15: Math.floor(X.t[i] / MS.M15) };
    if (was && was.from === from) was.dead = Math.min(was.dead, i);
    sweeps.push(s);
    if (side > 0) sweepDn = s; else sweepUp = s;
  };
  for (let i = 0; i < n; i++) {
    const h0 = st.high, l0 = st.low, hb = h0?.broken, lb = l0?.broken, A = i > 0 ? X.atr[i - 1] : NaN;
    // sweeps: against the swings that stood before this candle
    if (A > 0) {
      if (h0 && !hb && X.h[i] >= h0.price + cfg.sweep.wick * A && X.c[i] <= h0.price) sweepOn(-1, i, h0.price, h0.t, A);
      if (l0 && !lb && X.l[i] <= l0.price - cfg.sweep.wick * A && X.c[i] >= l0.price) sweepOn(1, i, l0.price, l0.t, A);
    }
    const trend0 = st.trend;
    addFractalCandle(st, X.list[i], k);
    // a newly known fractal (any, also one the engine does not take as the move's swing)
    const j = i - k;
    if (j >= k) {
      let hi = true, lo = true;
      for (let d = 1; d <= k; d++) {
        if (!(X.h[j] > X.h[j - d] && X.h[j] >= X.h[j + d])) hi = false;
        if (!(X.l[j] < X.l[j - d] && X.l[j] <= X.l[j + d])) lo = false;
      }
      if (hi) { highs.push({ j, price: X.h[j], known: i }); openHigh.push(X.h[j]); sinceHigh.push(X.h[j]); }
      if (lo) { lows.push({ j, price: X.l[j], known: i }); openLow.push(X.l[j]); sinceLow.push(X.l[j]); }
    }
    let nUp = 0, nDn = 0;
    for (let q = openHigh.length - 1; q >= 0; q--) if (X.c[i] > openHigh[q]) { nUp++; openHigh.splice(q, 1); }
    for (let q = openLow.length - 1; q >= 0; q--) if (X.c[i] < openLow[q]) { nDn++; openLow.splice(q, 1); }
    if (openHigh.length > 400) openHigh.shift();
    if (openLow.length > 400) openLow.shift();
    const up = st.high?.broken && (st.high !== h0 || !hb), dn = st.low?.broken && (st.low !== l0 || !lb);
    if (up || dn) {
      const side = up ? 1 : -1, sw = up ? st.high : st.low, L = sw.price, type = st.last;
      const from = Math.max(0, i - Math.round((X.t[i] - sw.t) / X.ms));
      let at = from; while (at < i && X.t[at] < sw.t) at++; // the swing's candle (a gap: searched)
      chain = type === 'bos' ? (trend0 === side ? chain + 1 : 1) : 0;
      // where the move that broke it began: the far extreme between the swing and the break
      let ext = up ? Infinity : -Infinity, extAt = at, far = 0;
      for (let q = at; q <= i; q++) { const p = up ? X.l[q] : X.h[q]; if (up ? p < ext : p > ext) { ext = p; extAt = q; } }
      far = Math.abs(ext - L);
      const e = { slot, side, type, first: trend0 === 0, i, t: X.t[i], L, j: at, A, chain, run: st.run, bar15: Math.floor(X.t[i] / MS.M15), known: at + k,
        ext, extAt, prevProt: prot, id: `${slot.id}#${X.t[i]}`, n: events.length, multi: up ? nUp : nDn, far, legBefore: Math.abs(L - origin) };
      const lastOpp = events.at(-1);
      e.protBroken = type === 'choch' && Number.isFinite(prot) ? (up ? X.c[i] > prot : X.c[i] < prot) : null;
      e.legPrev = lastOpp && lastOpp.side === side ? Math.abs(L - lastOpp.ext) : NaN;
      const hs = highs.filter((q) => q.known <= i).slice(-2), ls = lows.filter((q) => q.known <= i).slice(-2);
      e.hh = hs.length === 2 && ls.length === 2 ? (hs[1].price > hs[0].price && ls[1].price > ls[0].price ? 1 : hs[1].price < hs[0].price && ls[1].price < ls[0].price ? -1 : 0) * side : 0;
      const eh = st.high?.price, el = st.low?.price;
      e.range = [el, eh];
      events.push(e);
      prot = ext; origin = ext; sinceHigh = []; sinceLow = [];
      // a sweep of the broken level is over: price went through it
      if (up && sweepUp) sweepUp.dead = Math.min(sweepUp.dead, i);
      if (dn && sweepDn) sweepDn.dead = Math.min(sweepDn.dead, i);
      if (up) sweepUp = null; else sweepDn = null;
      if (highs.length > 8) highs.splice(0, highs.length - 8);
      if (lows.length > 8) lows.splice(0, lows.length - 8);
    }
    if (events.length) {
      const e = events.at(-1), p = e.side > 0 ? X.h[i] : X.l[i], fresh = e.i === i, was = fresh ? NaN : top[i - 1];
      if (fresh || (e.side > 0 ? p >= was : p <= was)) { top[i] = p; topAt[i] = i; } else { top[i] = was; topAt[i] = topAt[i - 1]; }
    }
    trend[i] = st.trend; run[i] = Math.min(9, st.run ?? 0);
    hiP[i] = st.high && !st.high.broken ? st.high.price : NaN; loP[i] = st.low && !st.low.broken ? st.low.price : NaN;
    lastEvent[i] = events.length - 1;
    lastBos[i] = up || dn ? (st.last === 'bos' ? i : i ? lastBos[i - 1] : -1) : i ? lastBos[i - 1] : -1;
    lh[i] = st.trend > 0 && sinceHigh.length > 1 && sinceHigh.at(-1) < sinceHigh.at(-2) ? 1 : st.trend < 0 && sinceLow.length > 1 && sinceLow.at(-1) > sinceLow.at(-2) ? 1 : 0;
    if (highs.length > 60) highs.splice(0, highs.length - 8);
    if (lows.length > 60) lows.splice(0, lows.length - 8);
  }
  return { slot, events, sweeps, trend, run, hiP, loP, lastEvent, lastBos, lh, top, topAt };
}

/** Break quality Q, with its parts, from what the break candle and those before it were (all closed). */
function quality(e, X, cfg) {
  const q = cfg.q, { i, side, A, L } = e;
  if (!(A > 0)) return { Q: 1, body: 0, pen: 0, clv: 0.5, adj: 0, why: [] };
  const span = X.h[i] - X.l[i], clv = span > 0 ? (side > 0 ? X.c[i] - X.l[i] : X.h[i] - X.c[i]) / span : 0.5;
  const body = X.body[i] / A, pen = Math.abs(X.c[i] - L) / A, why = [];
  let adj = 0;
  const m = Math.min(q.grindBars, i), slow = m > 0 && (X.sBody[i] - X.sBody[i - m]) / m <= q.grindBody * A;
  if (slow) { adj += q.grind; why.push('#15'); }
  else if (i >= 4 && [1, 2, 3].every((d) => side * (X.c[i - d] - X.c[i - d - 1]) > 0)) { adj += q.pace; why.push('#19'); }
  if (e.multi >= 2) { adj += q.multi; why.push('#20'); }
  const nv = Math.min(q.volBars, i), mean = nv ? (X.sVol[i] - X.sVol[i - nv]) / nv : 0;
  if (X.v[i] > 0 && mean > 0 && Number.isFinite(X.bv[i])) {
    const share = side > 0 ? X.bv[i] / X.v[i] : 1 - X.bv[i] / X.v[i], rel = X.v[i] / mean;
    if (rel < q.volLo || share < q.takerLo) { adj -= q.vol; why.push('#21−'); }
    else if (rel >= q.volHi && share >= q.takerHi) { adj += q.vol; why.push('#21+'); }
  }
  let Q = q.base + q.body * Math.min(body / q.bodyScale, 1) + q.pen * Math.min(pen / q.penScale, 1) + q.clv * clv + adj;
  Q = clip(Q, q.lo, q.hi);
  if (body > q.spike) { Q = Math.min(Q, q.spikeMax); why.push('#59'); }
  return { Q, body, pen, clv, adj, why };
}

export const STATES = Object.freeze(['FRESH', 'ACCEPTED', 'RETEST_HELD', 'WEAKENING', 'LEVEL_LOST', 'RECLAIMED', 'FAILED', 'STRUCTURE_FAILURE']);
/** What happened to a break after it, candle by candle: [{ n, state, tau, failN }], a row only when it changes. `len`: candles after it to read. */
export function lifeOf(e, X, cfg, len) {
  const m = cfg.m, { i, side: s, L, A, slot } = e, F = m.F[slot.scope], rows = [{ n: 0, state: 'FRESH', tau: 0, failN: -1 }];
  if (!(A > 0)) return rows;
  let state = 'FRESH', failN = -1, tau = 0, acc = 0, high = s * X.c[i], away = s * (X.c[i] - L) / A >= m.hold, ready = false, held = false, final = false;
  const set = (n, st, t = 0) => { if (st !== state || t !== tau) { state = st; tau = t; rows.push({ n, state, tau, failN }); } };
  if (m.atBreak && !away) set(0, 'WEAKENING');
  for (let n = 1; n <= len; n++) {
    const q = i + n, c = X.c[q], d = (s * (c - L)) / A, span = X.h[q] - X.l[q];
    const loc = span > 0 ? (s > 0 ? c - X.l[q] : X.h[q] - c) / span : 0.5, opp = (s * (X.o[q] - c)) / A >= m.oppBody && loc <= m.oppClv;
    if (state === 'FAILED' || state === 'STRUCTURE_FAILURE') {
      if (final || n - failN > m.reclaimWithin) break;
      if (d >= m.reclaim) { tau = -1; set(n, 'RECLAIMED'); }
      continue;
    }
    if (state === 'RECLAIMED') {
      if (n > 2 * F) break;
      if (d <= -m.fail) { final = true; failN = n; set(n, 'FAILED', n <= m.tau.quickWithin ? m.tau.quick : m.tau.slow); }
      continue;
    }
    if (d <= -m.fail) {
      acc = 0;
      if (n <= F) { failN = n; set(n, opp ? 'STRUCTURE_FAILURE' : 'FAILED', opp ? m.tau.structure : n <= m.tau.quickWithin ? m.tau.quick : m.tau.slow); }
      else { set(n, 'LEVEL_LOST'); held = false; ready = false; }
    } else if (n <= F && (d < m.hold || opp)) { set(n, 'WEAKENING'); acc = d >= m.hold ? 1 : 0; }
    else if (d >= m.hold) {
      acc++;
      if (state === 'LEVEL_LOST') { if (acc >= 2) set(n, 'ACCEPTED'); }
      else if (held) set(n, 'RETEST_HELD');
      else if (ready && s * c > high && n <= m.retest[slot.scope]) { held = true; set(n, 'RETEST_HELD'); }
      else if (acc >= 2) { if (state !== 'RETEST_HELD') set(n, 'ACCEPTED'); }
      else if (state === 'WEAKENING') set(n, 'FRESH');
      // the return to the level: this candle's wick within `hold` of it, after price had been away
      if (away && (s * ((s > 0 ? X.l[q] : X.h[q]) - L)) / A <= m.hold) ready = true;
      away = true;
    } else acc = 0;
    if (s * c > high) high = s * c;
  }
  return rows;
}

/* ---------- M15's gaps and order blocks, each with its life (the rules of src/analyzers/levels.js zonesOf) ---------- */
export function zoneLives(X) {
  const out = [], { n, atr, o, h, l, c } = X;
  const firstClose = (from, test) => { for (let q = from; q < Math.min(n, from + 400); q++) if (test(c[q])) return q; return Infinity; };
  for (let i = 1; i < n - 1; i++) {
    const A = atr[i]; if (!(A > 0)) continue;
    const body = Math.abs(c[i] - o[i]);
    if (body >= A) {
      if (h[i - 1] < l[i + 1] && l[i + 1] - h[i - 1] >= 0.25 * A) out.push({ kind: 'FVG', side: 1, at: i, born: i + 1, dead: firstClose(i + 2, (x) => x < h[i - 1]) });
      if (l[i - 1] > h[i + 1] && l[i - 1] - h[i + 1] >= 0.25 * A) out.push({ kind: 'FVG', side: -1, at: i, born: i + 1, dead: firstClose(i + 2, (x) => x > l[i - 1]) });
    }
    if (i >= 5 && body >= 1.5 * A) {
      const up = c[i] > o[i]; let ex = up ? -Infinity : Infinity;
      for (let q = i - 5; q < i; q++) ex = up ? Math.max(ex, h[q]) : Math.min(ex, l[q]);
      if (up ? c[i] > ex : c[i] < ex) {
        let ob = -1; for (let q = i - 1; q >= Math.max(0, i - 3) && ob < 0; q--) if (up ? c[q] < o[q] : c[q] > o[q]) ob = q;
        if (ob >= 0) out.push({ kind: 'OB', side: up ? 1 : -1, at: i, ob, born: i + 1, dead: firstClose(i + 1, (x) => (up ? x < l[ob] : x > h[ob])) });
      }
    }
  }
  return out;
}

/** The zones made by the move of break e (from its far extreme to the break candle), its way. */
function zonesIn(zones, e) {
  let lo = 0, hi = zones.length; while (lo < hi) { const m = (lo + hi) >> 1; if (zones[m].at < e.extAt) lo = m + 1; else hi = m; }
  const out = []; for (let q = lo; q < zones.length && zones[q].at <= e.i; q++) if (zones[q].side === e.side) out.push(zones[q]);
  return out;
}

/* ---------- everything fixed once closed ---------- */
export function prepare(candles, cfg = START, { tail = 0 } = {}) {
  const X = {}, S = {};
  for (const tf of TFS) X[tf] = columns(clean(candles[tf]), MS[tf]);
  for (const slot of SLOTS) S[slot.id] = slotOf(slot, X[slot.tf], cfg);
  const P = { X, S, cfg, W: Object.fromEntries(SLOTS.map((s) => [s.id, weightOf(s, cfg)])), zones: zoneLives(X.M15) };
  P.total = SLOTS.reduce((a, s) => a + P.W[s.id], 0);
  for (const slot of SLOTS) fixed(P, S[slot.id], X[slot.tf]);
  if (tail) P.tail = tail;
  return P;
}
/** The parts of each break that never change after it: Q, G4, the fixed part of G5 and G7, its state's life. */
function fixed(P, Z, X) {
  const { cfg } = P, { slot, events } = Z, scope = slot.scope, half = cfg.d.half[scope], g = cfg.c;
  // M15's equal highs / lows (levels.js's rule), for #62
  const swings = slot.tf === 'M15' ? fractals(X, INTERNAL_PIVOT) : null;
  events.forEach((e, k) => {
    Object.assign(e, quality(e, X, cfg));
    const next = events[k + 1]?.i ?? Infinity, end = Math.min(X.n - 1, next === Infinity ? X.n - 1 : Math.max(next, e.i) + Math.ceil(cfg.d.keep * half) + 1);
    e.lifeEnd = end;
    e.life = lifeOf(e, X, cfg, end - e.i);
    // the BOS that confirms a CHoCH: the next break of the slot, the same way
    const nx = events[k + 1];
    e.sureAt = e.type === 'choch' && nx?.type === 'bos' && nx.side === e.side ? nx.i : Infinity;
    // the first opposite break after it, the first opposite BOS
    e.nextAt = next;
    // G4: the broken swing
    let g4 = 0; const why4 = [];
    if (e.protBroken != null) { g4 += e.protBroken ? g.prot : -g.prot; why4.push(e.protBroken ? '#8+' : '#8−'); }
    const pow = e.far / e.A; if (pow >= g.powerHi[scope]) { g4 += g.power; why4.push('#9+'); } else if (pow < g.powerLo[scope]) { g4 -= g.power; why4.push('#9−'); }
    const age = e.i - e.j; if (age >= g.durHi[scope]) { g4 += g.dur; why4.push('#10+'); } else if (age < g.durLo[scope]) { g4 -= g.dur; why4.push('#10−'); }
    e.pow = pow; e.age0 = age; e.g4 = clip(g4, ...g.lim.G4); e.why4 = why4;
    // G5, the fixed part: HH / HL and the row of BOS
    let g5 = e.hh * g.hh; const why5 = e.hh ? [e.hh > 0 ? '#6+' : '#6−'] : [];
    if (e.type === 'bos') { const b = g.chain[e.chain] ?? 0; if (b) { g5 += b; why5.push(e.chain >= 5 ? '#36' : '#34'); } }
    e.g5 = g5; e.why5 = why5;
    // #50: where in the external range it broke is filled in by link()
    if (swings) e.eq = equalAt(e, swings, X);
  });
}
function fractals(X, k) {
  const out = [];
  for (let j = k; j < X.n - k; j++) {
    let hi = true, lo = true;
    for (let d = 1; d <= k; d++) { if (!(X.h[j] > X.h[j - d] && X.h[j] >= X.h[j + d])) hi = false; if (!(X.l[j] < X.l[j - d] && X.l[j] <= X.l[j + d])) lo = false; }
    if (hi) out.push({ j, high: true, price: X.h[j], known: j + k }); if (lo) out.push({ j, high: false, price: X.l[j], known: j + k });
  }
  return out;
}
/** Whether break e closed beyond an equal high (low): two M15 swings within EQ_ATR of each other, 4 – 60 candles apart, one of them the swing it broke. */
function equalAt(e, swings, X) {
  let lo = 0, hi = swings.length; while (lo < hi) { const m = (lo + hi) >> 1; if (swings[m].j < e.j - 60) lo = m + 1; else hi = m; }
  const tol = EQ_ATR * X.atr[e.j];
  for (let q = lo; q < swings.length && swings[q].j <= e.i; q++) {
    const s = swings[q], gap = Math.abs(s.j - e.j);
    if (s.high !== e.side > 0 || gap < 4 || gap > 60 || s.known > e.i) continue;
    if (Math.abs(s.price - e.L) <= tol && e.side * (X.c[e.i] - s.price) > 0) return true;
  }
  return false;
}

/* ---------- the score at a time ---------- */
const stateAt = (e, n) => { const L = e.life; let r = L[0]; for (let q = 1; q < L.length && L[q].n <= n; q++) r = L[q]; return r; };

/** The last break of a slot that still stands (not failed) at candle i, or null. */
function lastLive(Z, i) {
  for (let k = i >= 0 ? Z.lastEvent[i] : -1, seen = 0; k >= 0 && seen < 12; k--, seen++) {
    const e = Z.events[k], s = stateAt(e, i - e.i).state;
    if (s !== 'FAILED' && s !== 'STRUCTURE_FAILURE') return e;
  }
  return null;
}

/**
 * The score at asOf. detail: also the ledger (one row an item, with its factors and the numbers of the list that made them).
 * out: { status, asOf, bull, bear (exact), bullPct, bearPct (whole numbers), strength, B, R, ledger, adjustments }.
 */
export function scoreAt(P, asOf, { detail = false, only = null } = {}) {
  const { cfg, X, S, W } = P, pt = cfg.part, g = cfg.c, idx = {}, late = {};
  let have = 0, stale = false;
  for (const tf of TFS) {
    const i = indexAt(X[tf], asOf), want = Math.floor((asOf - cfg.graceMs) / MS[tf]) * MS[tf] - MS[tf];
    late[tf] = i < 0 ? Infinity : Math.max(0, Math.round((want - X[tf].t[i]) / MS[tf]));
    const ok = i + 1 >= cfg.minCandles && late[tf] <= cfg.lateMax && (!only || only.includes(tf));
    if (i >= 0 && late[tf] > cfg.lateMax) stale = true;
    idx[tf] = ok ? i : -1;
    if (ok) have += W[`${tf}-I`] + W[`${tf}-E`];
  }
  if (!only && have / P.total < cfg.coverage) return { status: stale ? 'stale' : 'insufficient', asOf, bull: null, bear: null, bullPct: null, bearPct: null, strength: null, B: 0, R: 0, ledger: [], adjustments: [] };
  const items = [];
  // the way each timeframe leans: its External's last standing break
  const E = {}; for (const tf of TFS) E[tf] = idx[tf] >= 0 ? lastLive(S[`${tf}-E`], idx[tf]) : null;
  const m15 = E.M15, atr15 = idx.M15 >= 0 ? X.M15.atr[idx.M15] : NaN;
  for (const slot of SLOTS) {
    const i = idx[slot.tf]; if (i < 0) continue;
    const Z = S[slot.id], x = X[slot.tf], half0 = cfg.d.half[slot.scope], w0 = W[slot.id], newest = Z.lastEvent[i], close = x.c[i], atr = x.atr[i];
    // N: one number a slot, the smallest of the three
    const runs = cfg.n.run, sinceBos = Z.lastBos[i] < 0 ? Infinity : i - Z.lastBos[i];
    let N = runs[Math.min(Z.run[i], runs.length - 1)], whyN = N < 1 ? ['#3'] : [];
    if (sinceBos > cfg.n.chopBars[slot.scope] && cfg.n.chop < N) { N = cfg.n.chop; whyN = ['#58']; }
    if (late[slot.tf] > 0 && cfg.n.late < N) { N = cfg.n.late; whyN = ['#60']; }
    N = 1 + (N - 1) * pt.N;
    const live = lastLive(Z, i), trendNow = Z.trend[i], most = cfg.dedupe.item[slot.tf] * w0;
    // the newest opposite CHoCH of the slot's trend, and whether it has failed (for U)
    const keep = Math.ceil(cfg.d.keep * half0);
    let bosUp = false, bosDn = false; // a BOS of that side newer than the break being read
    for (let k = newest; k >= 0; k--) {
      const e = Z.events[k], n = i - e.i;
      if (n > keep && k !== newest) break;
      const st = stateAt(e, n), dead = st.state === 'FAILED' || st.state === 'STRUCTURE_FAILURE', s = e.side;
      const sure = e.type === 'choch' && e.sureAt <= i;
      // ρ
      let rho = 1, whyR = 'BOS';
      if (e.first) { rho = cfg.rho.first; whyR = '#13'; }
      else if (e.type === 'choch') {
        if (sure) { const quick = e.sureAt - e.i <= cfg.rho.fastWithin[slot.scope]; rho = quick ? cfg.rho.fast : cfg.rho.late; whyR = quick ? '#4' : '#38'; }
        else if (e.Q >= cfg.rho.mssQ) { rho = cfg.rho.mss; whyR = '#39'; } else { rho = cfg.rho.choch; whyR = 'CHoCH'; }
      }
      rho = 1 + (rho - 1) * pt.RHO;
      // U: what the other side did since
      let U = 1;
      if (s > 0 ? bosDn : bosUp) U = cfg.u.bos;
      else if (e.nextAt <= i) {
        // breaks came after it and no opposite BOS among them
        let opp = null; for (let q = newest; q > k; q--) if (Z.events[q].side === -s) { opp = Z.events[q]; break; }
        if (opp) {
          const os = stateAt(opp, i - opp.i).state;
          U = trendNow === s || os === 'FAILED' || os === 'STRUCTURE_FAILURE' ? cfg.u.failed : cfg.u.choch;
        }
      }
      if (e.type === 'bos') { if (s > 0) bosUp = true; else bosDn = true; }
      U = 1 + (U - 1) * pt.U;
      // C
      const why = []; let g4 = 0, g5 = 0, g6 = 0, g7 = 0, g8 = 0, g9 = 0;
      g4 = e.g4; g5 = e.g5;
      if (detail) why.push(...e.why, ...e.why4, ...e.why5);
      const isLive = e === live;
      // #12 the leg this break began, as far as it has gone until the next break of the slot (or now)
      if (e.legPrev > 0) {
        const p = s > 0 ? x.h : x.l, to = Math.min(i, e.nextAt); // until the next break its own running extreme, that candle included
        let top = Z.top[to === e.nextAt ? to - 1 : to]; if (to === e.nextAt && (s > 0 ? p[to] > top : p[to] < top)) top = p[to];
        const ratio = Math.abs(top - e.ext) / e.legPrev;
        if (ratio >= g.legHi) { g5 += g.legUp; if (detail) why.push('#12+'); } else if (ratio < g.legLo) { g5 += g.legDown; if (detail) why.push('#12−'); }
      }
      if (isLive && trendNow === s) {
        if (Z.lh[i]) { g5 += g.failSwing; if (detail) why.push('#11'); }
        // G6: the pullback of the move of this break, now
        const from = e.extAt; let top, topAt;
        if (k === newest) { top = Z.top[i]; topAt = Z.topAt[i]; }
        else { top = s > 0 ? -Infinity : Infinity; topAt = e.i; for (let q = e.i; q <= i; q++) { const p = s > 0 ? x.h[q] : x.l[q]; if (s > 0 ? p >= top : p <= top) { top = p; topAt = q; } } }
        const leg = Math.abs(top - e.ext), dep = leg > 0 ? clip((s * (top - close)) / leg, 0, 9) : 0;
        let a = 0, tag = '';
        for (const [lim, v] of g.depth) if (dep <= lim) { a = v; tag = v > 0 ? '#41+' : v < 0 ? '#41−' : ''; break; }
        const other = s > 0 ? Z.loP[i] : Z.hiP[i], dist = Number.isFinite(other) && atr > 0 ? Math.abs(close - other) / atr : null;
        if (dist != null) for (const [lim, v] of g.flip) if (dist < lim) { if (v < a || a > 0) { a = v < a ? v : a > 0 ? v : a; tag = '#2'; } break; }
        g6 += a; if (detail && tag) why.push(tag);
        const pb = i - topAt, legBars = Math.max(1, topAt - from);
        if (pb >= 3 && legBars >= 1) {
          const bp = (x.sBody[i + 1] - x.sBody[topAt + 1]) / pb, bl = (x.sBody[topAt + 1] - x.sBody[from]) / (topAt - from + 1);
          if (bl > 0) { const r = bp / bl; if (r <= 0.6) { g6 += g.pbCalm; if (detail) why.push('#43+'); } else if (r >= 1) { g6 += g.pbHard; if (detail) why.push('#43−'); } }
          if (pb > 2 * legBars) { g6 += g.pbLong; if (detail) why.push('#44'); }
        }
        if (pb >= 2 && i >= 3 && s * (close - e.ext) > 0 && [1, 2, 3].every((d) => s * (close - x.c[i - d]) > 0)) { g6 += g.pbEnd; if (detail) why.push('#45'); }
      }
      // G7: internal against external of the same timeframe
      const ext = E[slot.tf];
      if (slot.scope === 'I' && ext) {
        const es = ext.side;
        if (e.type === 'bos' && s === es) { g7 += g.withBos; if (detail) why.push('#46'); }
        else if (e.type === 'choch' && s === es) { g7 += g.withChoch; if (detail) why.push('#48'); }
        else if (s !== es) {
          const turning = trendNow === -es && live && live.side === -es && live.type === 'bos' && live.chain >= 2;
          g7 += turning && e.n >= live.n - live.chain + 1 ? g.turning : g.against; if (detail) why.push(turning ? '#49' : '#47');
        }
        const ZE = S[`${slot.tf}-E`], hp = ZE.hiP[e.i], lp = ZE.loP[e.i];
        if (hp > lp) { const at = (x.c[e.i] - lp) / (hp - lp), q = s > 0 ? at : 1 - at; if (q < 0.5) { g7 += g.low; if (detail) why.push('#50+'); } else if (q > 0.85) { g7 += g.high; if (detail) why.push('#50−'); } }
      }
      if (slot.scope === 'E' && isLive) {
        const ZI = S[`${slot.tf}-I`], li = lastLive(ZI, i);
        if (li && li.side === -s && li.type === 'bos' && li.chain >= 2 && ZI.trend[i] === -s) { g7 += g.turned; if (detail) why.push('#49E'); }
      }
      // G8: M15 against it
      if (slot.tf !== 'M15' && m15 && m15.side === -s) {
        g8 += g.htf; if (detail) why.push('#54');
        if (atr15 > 0 && Math.abs(m15.ext - close) / atr15 < g.wallAtr) { g8 += g.wall; if (detail) why.push('#56'); }
      }
      // G9: M15's other evidence
      if (slot.tf === 'M15') {
        if (e.type === 'choch') { for (let q = Z.sweeps.length - 1; q >= 0; q--) { const w = Z.sweeps[q]; if (w.i > e.i) continue; if (w.i < e.i - g.sweepBars) break; if (w.side === s) { g9 += g.sweep; if (detail) why.push('#61'); break; } } }
        if (e.eq) { g9 += g.eq; if (detail) why.push('#62'); }
        const zs = (e.zones ??= zonesIn(P.zones, e));
        if (zs.some((q) => q.kind === 'FVG' && q.born <= i && q.dead > i)) { g9 += g.fvg; if (detail) why.push('#63'); }
        let ob = null; for (const q of zs) if (q.kind === 'OB' && q.born <= i) ob = q;
        if (ob) { g9 += ob.dead > i ? g.obOk : g.obLost; if (detail) why.push(ob.dead > i ? '#64+' : '#64−'); }
      }
      const L = g.lim, C = clip(1 + pt.G4 * clip(g4, ...L.G4) + pt.G5 * clip(g5, ...L.G5) + pt.G6 * clip(g6, ...L.G6) + pt.G7 * clip(g7, ...L.G7) + pt.G8 * clip(g8, ...L.G8) + pt.G9 * clip(g9, ...L.G9), g.lo, g.hi);
      // D
      const half = half0 * (e.type === 'choch' && !sure ? cfg.d.unsure : 1);
      let D = 2 ** (-n / half);
      if (n > cfg.d.keep * half && k !== newest) D = 0;
      if (k === newest && !dead && D < cfg.d.floor) D = cfg.d.floor;
      if (!pt.D) D = D > 0 ? 1 : 0;
      const Q = 1 + (e.Q - 1) * pt.Q, base = w0 * rho * Q * C * N;
      let M = cfg.m.M[st.state]; if (!pt.M) M = 1; else if (!dead) M = 1 + (M - 1) * pt.M;
      const v = Math.min(most, base * M * U * D);
      if (v > 0 || detail) items.push({ side: s, slot: slot.id, bar15: e.bar15, v, ...(detail ? { id: e.id, type: e.type === 'choch' ? 'CHoCH' : 'BOS', state: st.state, base: w0 * rho, w: w0, rho, whyR, q: Q, m: M, u: U, c: C, d: D, n: N, age: n, t: e.t, L: e.L, reasons: [...why, ...whyN], g: { g4, g5: clip(g5, ...L.G5), g6: clip(g6, ...L.G6), g7: clip(g7, ...L.G7), g8: clip(g8, ...L.G8), g9: clip(g9, ...L.G9) } } : {}) });
      if (dead && st.tau > 0 && pt.M && pt.T) {
        const fi = e.i + st.failN; let again = false;
        for (let q = k + 1; q <= newest; q++) if (Z.events[q].side === -s && Z.events[q].i >= fi) { again = true; break; }
        const fa = i - fi, fd = 2 ** (-fa / half);
        if (!again && fa <= cfg.d.keep * half) items.push({ side: -s, slot: slot.id, bar15: Math.floor(x.t[fi] / MS.M15), v: Math.min(most, st.tau * pt.T * base * (pt.D ? fd : 1)), ...(detail ? { id: `${e.id}!`, type: 'Transfer', state: st.state, base: w0 * rho, w: w0, rho, whyR, q: Q, m: st.tau, u: 1, c: C, d: fd, n: N, age: fa, t: x.t[fi], L: e.L, reasons: [st.tau >= 0.5 ? '#30' : e.type === 'choch' ? '#28' : '#27', '#29'], g: {} } : {}) });
      }
    }
    // the sweeps: a wick beyond a standing swing that closed back inside
    if (pt.SW && cfg.sweep.w > 0) {
      const lim = cfg.d.keep * cfg.sweep.half, seen = { 1: false, [-1]: false }, Q = Z.sweeps;
      let lo = 0, hi = Q.length; while (lo < hi) { const md = (lo + hi) >> 1; if (Q[md].i <= i) lo = md + 1; else hi = md; }
      for (let q = lo - 1; q >= 0 && i - Q[q].i <= lim; q--) {
        const w = Q[q]; if (seen[w.side] || w.dead <= i) continue;
        seen[w.side] = true;
        const share = w.times >= cfg.sweep.times ? cfg.sweep.again : cfg.sweep.w, d = 2 ** (-(i - w.i) / cfg.sweep.half);
        items.push({ side: w.side, slot: slot.id, bar15: w.bar15, v: pt.SW * share * w0 * d * N, ...(detail ? { id: `${slot.id}~${x.t[w.i]}`, type: 'Sweep', state: w.times >= cfg.sweep.times ? 'REPEATED' : 'SWEEP', base: w0 * share, w: w0, rho: share, whyR: w.times >= cfg.sweep.times ? '#33' : '#32', q: 1, m: 1, u: 1, c: 1, d, n: N, age: i - w.i, t: x.t[w.i], L: w.L, reasons: [], g: {} } : {}) });
      }
    }
  }
  return total(P, items, { asOf, E, idx, detail });
}

/** One side's total: the same move counted once (by quarter hour), each slot capped, the smaller of the two ways. */
export function sideTotal(items, side, cfg, W) {
  const mine = items.filter((q) => q.side === side && q.v > 0), moves = new Map(), slots = new Map();
  for (const q of mine) { (moves.get(q.bar15) ?? moves.set(q.bar15, []).get(q.bar15)).push(q); slots.set(q.slot, (slots.get(q.slot) ?? 0) + q.v); }
  const r = cfg.part.DD ? cfg.dedupe.r : 1;
  let byMove = 0;
  for (const list of moves.values()) {
    list.sort((a, b) => b.v - a.v || (a.slot < b.slot ? -1 : 1));
    let f = 1, sum = 0;
    for (const q of list) { q.dedupe = f; sum += f * q.v; f *= r; }
    const cap = cfg.part.DD ? cfg.dedupe.cap * list[0].v : Infinity;
    if (sum > cap) { const k = cap / sum; for (const q of list) q.dedupe *= k; sum = cap; }
    byMove += sum;
  }
  let bySlot = 0; for (const [id, v] of slots) bySlot += Math.min(v, cfg.dedupe.slot[id.slice(0, id.indexOf('-'))] * W[id]);
  return { byMove, bySlot, sum: cfg.part.DD ? Math.min(byMove, bySlot) : bySlot, moves: moves.size };
}

function total(P, items, { asOf, E, detail }) {
  const { cfg, W } = P, up = sideTotal(items, 1, cfg, W), dn = sideTotal(items, -1, cfg, W);
  // alignment: the three timeframes' external direction
  const d = (tf) => E[tf]?.side ?? 0, a = cfg.align, al = { 1: 1, [-1]: 1 };
  if (d('M5') && d('M5') === d('M15') && cfg.part.AL) {
    const s = d('M15'), all = d('M1') === s, list = all ? [E.M1, E.M5, E.M15] : [E.M5, E.M15];
    if (new Set(list.map((e) => e.bar15)).size >= a.moves) {
      let f = all ? a.all : a.big;
      if (all) { const t = ['M1', 'M5', 'M15'].map((tf) => turnOf(P, tf, E[tf])); if (t[0] < t[1] && t[1] < t[2]) f += a.order; }
      al[s] = 1 + (Math.min(f, a.max) - 1) * cfg.part.AL;
    }
  }
  const B = up.sum * al[1], R = dn.sum * al[-1], K = cfg.K, bull = (100 * (B + K)) / (B + R + 2 * K), bear = 100 - bull;
  const big = Math.round(Math.max(bull, bear)), bullPct = bull >= bear ? big : 100 - big;
  const out = { status: 'ok', asOf, bull, bear, bullPct, bearPct: 100 - bullPct, strength: (100 * (B + R)) / (B + R + 2 * K), B, R };
  if (detail) {
    out.ledger = items.map((q) => ({ ...q, final: q.v * (q.dedupe ?? 1) }));
    out.adjustments = [];
    for (const [s, x] of [[1, up], [-1, dn]]) {
      const laid = out.ledger.reduce((p, q) => p + (q.side === s ? q.final : 0), 0);
      if (Math.abs(x.sum - laid) > 1e-9) out.adjustments.push({ side: s, kind: 'cap', value: x.sum - laid });
      if (al[s] !== 1) out.adjustments.push({ side: s, kind: 'alignment', value: x.sum * (al[s] - 1) });
    }
    out.E = Object.fromEntries(TFS.map((tf) => [tf, E[tf]?.side ?? 0]));
  }
  return out;
}
/** When a timeframe's External began to lean the way its last standing break does: the first break of that row. */
function turnOf(P, tf, e) {
  const list = P.S[`${tf}-E`].events; let k = e.n; while (k > 0 && list[k].type !== 'choch' && list[k - 1].side === e.side) k--;
  return list[k].t + MS[tf];
}

/** What the app would call: finished candles { M1, M5, M15 } ({ t, o, h, l, c, v, bv }, oldest first) and the time. */
export const scoreStructure = ({ candles, asOf, cfg = START, detail = true }) => scoreAt(prepare(candles, cfg), asOf, { detail });
