/*
 * SMC Confluence: liquidity. The pools (each from when it is known), and what M5 candles did to them: GRAB (a wick beyond, closed inside), SWEEP (one or two closes beyond, then back inside), BREAK (price stayed).
 * Settled when a candle closes and never renamed. The limits are levels.js's and range.js's own. A pool is taken once.
 */
import { groupCandles, swingsOf, EQ_ATR, SWEEP_ATR } from './levels.js';
import { BREAK_MARGIN, BREAK_CLOSES } from './range.js';
import { sessionInstances } from '../session/tradingSessions.js';
import { SMC, MS, indexAt } from './smcContext.js';

const DAY = MS.D1, HIGH = { asia: 'ASH', london: 'LOH', ny: 'NYH' }, LOW = { asia: 'ASL', london: 'LOL', ny: 'NYL' };

/** Equal highs (lows) of swings, levels.js's rule: { side, price, born }. */
function equals(swings, atr) {
  const out = [];
  for (const high of [true, false]) {
    const list = swings.filter((s) => s.high === high);
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const gap = list[b].j - list[a].j; if (gap > SMC.equal.to) break; if (gap < SMC.equal.from) continue;
      if (Math.abs(list[a].price - list[b].price) <= EQ_ATR * atr[list[b].j]) { out.push({ side: high ? 1 : -1, price: (high ? Math.max : Math.min)(list[a].price, list[b].price), born: list[b].born }); break; }
    }
  }
  return out;
}

/** The finished sessions of M15 candles with their high and low: { id, start, end, hi, lo }. all: the sessions that meet these candles, and later ones (worked out here when not given). */
export function sessionsOf(m15, all = null) {
  if (!m15.length) return [];
  const at = new Map(m15.map((b, i) => [b.t, i])), last = m15.at(-1).t + MS.M15;
  return (all ?? sessionInstances(m15[0].t, last)).flatMap((s) => {
    const a = at.get(s.start), n = Math.round((s.end - s.start) / MS.M15);
    if (a === undefined || s.end > last || m15[a + n - 1]?.t !== s.end - MS.M15) return [];
    let hi = -Infinity, lo = Infinity; for (let i = a; i < a + n; i++) { hi = Math.max(hi, m15[i].h); lo = Math.min(lo, m15[i].l); }
    return [{ id: s.id, start: s.start, end: s.end, hi, lo }];
  });
}

/** The previous week's and month's high and low (UTC, the week from Monday), from daily candles; only whole ones. */
export function longPools(days) {
  const out = [], of = (key, next) => {
    const m = new Map(); for (const d of days ?? []) { const k = key(d.t); (m.get(k) ?? m.set(k, []).get(k)).push(d); }
    for (const [k, list] of m) { const end = next(k); if (list.length !== Math.round((end - k) / DAY)) continue; out.push([k, end, Math.max(...list.map((b) => b.h)), Math.min(...list.map((b) => b.l))]); }
  };
  const add = (names, life) => { for (const [, end, hi, lo] of out.splice(0)) all.push({ side: 1, price: hi, born: end, life, kind: names[0], w: SMC.weight[names[0]], external: true }, { side: -1, price: lo, born: end, life, kind: names[1], w: SMC.weight[names[1]], external: true }); }, all = [];
  of((t) => { const d = Math.floor(t / DAY); return (d - ((d + 3) % 7)) * DAY; }, (k) => k + 7 * DAY); add(['PWH', 'PWL'], 7 * DAY);
  of((t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }, (k) => { const d = new Date(k); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); }); add(['PMH', 'PML'], 31 * DAY);
  return all;
}

/** Whether the candles closed by `end` went beyond a pool since it is known: read off the highest high and the lowest low from each candle on, gone through once for all pools. */
function farthest(list, ms, end) {
  let n = list.length; while (n && list[n - 1].t + ms > end) n--;
  const hi = new Float64Array(n + 1).fill(-Infinity), lo = new Float64Array(n + 1).fill(Infinity); for (let i = n - 1; i >= 0; i--) { hi[i] = Math.max(hi[i + 1], list[i].h); lo[i] = Math.min(lo[i + 1], list[i].l); }
  return (p) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (list[m].t < p.born) a = m + 1; else b = m; } return p.side > 0 ? hi[a] > p.price : lo[a] < p.price; };
}

const W = SMC.weight, L = SMC.pool, pool = (P) => (side, price, born, life, kind, w, external, more) => P.push({ side, price, born, life, kind, w, external, ...more });
/** The pools that only M15 candles make, the same until the next of them has closed: { first: the days' and sessions', then: the swings' and equal ones', last: the range's }. */
export function poolsOfQuarters({ m15, X15, range15, sessions }) {
  const first = [], then = [], last = []; let add = pool(first);
  for (const d of groupCandles(m15, MS.M15, DAY)) { add(1, d.h, d.t + DAY, L.DAY, 'PDH', W.PDH, true); add(-1, d.l, d.t + DAY, L.DAY, 'PDL', W.PDL, true); }
  for (const s of sessions) { add(1, s.hi, s.end, L.DAY, HIGH[s.id], W.SESSION, true, { session: s }); add(-1, s.lo, s.end, L.DAY, LOW[s.id], W.SESSION, true, { session: s }); }
  const s15 = swingsOf(m15, 2, MS.M15); add = pool(then);
  for (const s of s15) add(s.high ? 1 : -1, s.price, s.born, L.S15 - (s.born - s.t), s.high ? 'BSL' : 'SSL', W.S15, true);
  for (const e of equals(s15, X15.atr)) add(e.side, e.price, e.born, L.EQ15, e.side > 0 ? 'EQH' : 'EQL', W.EQ15, true);
  add = pool(last);
  for (let i = 1; i < X15.n; i++) if (range15.dir[i] && (range15.held[i] !== range15.held[i - 1] || range15.dir[i] !== range15.dir[i - 1])) add(-range15.dir[i], range15.held[i], X15.t[i] + MS.M15, L.S15, 'RANGE', W.RANGE, true);
  return { first, then, last };
}
/** Every pool of the candles, by when it is known: { side: +1 above (BSL), −1 below (SSL), price, born, life, kind, w, external }. range15: rangesOf M15's external structure; quarters: poolsOfQuarters' of these very M15 candles, where they are kept. */
export function poolsKnown({ m5, m15, X5, X15, range15, sessions, days, quarters = null }) {
  const Q = quarters ?? poolsOfQuarters({ m15, X15, range15, sessions }), P = [...Q.first, ...longPools(days), ...Q.then], add = pool(P), s5 = swingsOf(m5, 2, MS.M5);
  for (const s of s5) add(s.high ? 1 : -1, s.price, s.born, L.S5, s.high ? 'iBSL' : 'iSSL', W.S5, false);
  for (const e of equals(s5, X5.atr)) add(e.side, e.price, e.born, L.S5, e.side > 0 ? 'iEQH' : 'iEQL', W.EQ5, false);
  P.push(...Q.last);
  // a pool older than the M5 candles kept: whether price has traded beyond it since is asked of the M15 (or the daily) candles, or it would come back to life
  const t5 = X5.n ? X5.t[0] : 0, t15 = m15[0]?.t ?? t5, past = farthest(m15, MS.M15, t5), pastDay = farthest(days ?? [], DAY, t15 + DAY);
  return P.filter((p) => p.born >= t5 || p.born + p.life <= t5 || !(past(p) || (p.born < t15 && pastDay(p)))).sort((a, b) => a.born - b.born);
}

/**
 * What M5 candles did to the pools. breaks: M5's own structure breaks (one that fails gives a sweep of its swing too).
 * → { sweeps: [{ i, i0: its first candle beyond, t: the close it is settled at, side: the way it speaks (+1: sell stops below were taken), kind, price: the farthest price, at: that candle, w, names, external, sessions, key }], broken }
 */
export function sweepsOf(X, pools, breaks) {
  const live = { 1: [], [-1]: [] }, found = new Map(), broken = []; let k = 0;
  const near = { 1: Infinity, [-1]: Infinity }, due = { 1: Infinity, [-1]: Infinity }, open = { 1: false, [-1]: false }; // of a side's pools: the nearest, the first to grow too old, and whether price is beyond one: most candles have nothing to do with any of them
  const say = (i, side, kind, i0, p) => {
    const id = `${side}:${i}`, e = found.get(id), names = p.kind;
    let price = side > 0 ? Infinity : -Infinity, at = i; for (let q = i0; q <= i; q++) { const x = side > 0 ? X.l[q] : X.h[q]; if (side * (price - x) >= 0) { price = x; at = q; } }
    if (!e) { found.set(id, { i, i0, t: X.t[i] + X.ms, side, kind, price, at, w: p.w, names: [names], external: p.external, sessions: p.session ? [p.session] : [] }); return; }
    if (p.w > e.w || (p.w === e.w && p.external && !e.external)) { e.w = p.w; e.names.unshift(names); e.kind = kind; } else e.names.push(names);
    if (side * (e.price - price) > 0) { e.price = price; e.at = at; } e.i0 = Math.min(e.i0, i0); e.external ||= p.external; if (p.session) e.sessions.push(p.session);
  };
  const failing = new Map(); for (const b of breaks) if (b.failAt < Infinity) { const i = b.i + Math.round((b.failAt - b.close) / X.ms); (failing.get(i) ?? failing.set(i, []).get(i)).push(b); }
  for (let i = 1; i < X.n; i++) {
    const A = X.atr[i - 1], t = X.t[i];
    for (; k < pools.length && pools[k].born <= t; k++) { const p = pools[k], s = p.side, end = p.born + p.life; live[s].push({ ...p, run: 0, from: -1, key: s * p.price, end }); near[s] = Math.min(near[s], s * p.price); due[s] = Math.min(due[s], end); }
    if (!(A > 0)) continue;
    for (const s of [1, -1]) { // s: +1 pools above
      const edge = s > 0 ? X.h[i] : X.l[i], c = X.c[i], far = s * edge; if (!open[s] && far < near[s] && t < due[s]) continue;
      const list = live[s]; let keep = 0;
      for (const p of list) {
        if (!p.run) { if (t >= p.end) continue; if (far < p.key) { list[keep++] = p; continue; } }
        const pen = (s * (edge - p.price)) / A, cb = (s * (c - p.price)) / A;
        if (cb >= BREAK_MARGIN || (cb > 0 && p.run + 1 >= BREAK_CLOSES)) { broken.push({ i, side: s, price: p.price, external: p.external, w: p.w, kind: p.kind, session: p.session }); continue; }
        if (cb > 0) { if (!p.run) p.from = i; p.run++; list[keep++] = p; continue; }
        if (p.run) say(i, -s, 'SWEEP', p.from, p); else if (pen >= SWEEP_ATR) say(i, -s, 'GRAB', i, p); else list[keep++] = p; // (a touch of less: nothing was taken)
      }
      list.length = keep; let n = Infinity, d = Infinity, o = false; for (const p of list) { if (p.key < n) n = p.key; if (p.end < d) d = p.end; if (p.run) o = true; } near[s] = n; due[s] = d; open[s] = o;
    }
    for (const b of failing.get(i) ?? []) { // a break that failed: its swing's stops were taken, however far it had closed beyond
      let was = null; for (let q = broken.length - 1; q >= 0 && broken[q].i >= b.i && !was; q--) if (broken[q].side === b.side && broken[q].price === b.L) was = broken[q];
      if (was || !found.get(`${-b.side}:${i}`)) say(i, -b.side, 'SWEEP', b.i, was ?? { kind: b.side > 0 ? 'iBSL' : 'iSSL', w: SMC.weight.S5, external: false });
    }
  }
  const sweeps = [...found.values()].sort((a, b) => a.i - b.i);
  for (const e of sweeps) { e.names = [...new Set(e.names)]; e.key = `SWEEP:${e.price}:${e.t}`; }
  return { sweeps, broken };
}

/** The first small pullback's low after a shift (an M5 swing, on the way to the zone whose near edge is `near`): { state: NONE | WAITING | TAKEN, price, at: the close it was taken at, low: how far that went }. */
export function inducementAt(X, side, from, near, T) {
  const to = indexAt(X, T), p = side > 0 ? X.l : X.h, best = (j) => { for (let d = 1; d <= 2; d++) if (!(side * (p[j - d] - p[j]) > 0) || !(side * (p[j + d] - p[j]) >= 0)) return false; return true; };
  for (let j = from + 1; j + 2 <= to; j++) {
    if (!best(j) || !(side * (p[j] - near) > 0)) continue;
    for (let q = j + 3; q <= to; q++) if (side * (p[j] - p[q]) > 0) return { state: 'TAKEN', price: p[j], i: q, at: X.t[q] + X.ms, low: p[q] };
    return { state: 'WAITING', price: p[j], i: -1, at: Infinity, low: NaN };
  }
  return { state: 'NONE', price: NaN, i: -1, at: Infinity, low: NaN };
}
