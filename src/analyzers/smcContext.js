/*
 * SMC Confluence: the numbers, and the structure's part. Pure: finished candles in, facts out; nothing later than a fact's `born` is needed to know it.
 *
 * The breaks (BOS / CHoCH) are the app's own (src/analyzers/structureScore.js scoreHistory: slots.I and .E of structure.js), only read. Of a break only what was fixed when its candle closed is read:
 * its `next`, `sure` and `life` know the future and are never touched here.
 * A percent of this engine is how much of SMC's conditions is met. It is not a chance to win, and nothing here was measured against what price did afterwards. Why each number is what it is: mockups/smc-confluence/PLAN.md.
 */
export const SMC = Object.freeze({
  // displacement: one candle's body and its share of the range; or up to `run` candles one way; the close within `end` of the move's far end
  disp: Object.freeze({ body: 1.5, share: 0.6, run: 3, sum: 2, end: 0.3, weak: 0.8 }),
  gap: Object.freeze({ least: 0.25, body: 1, implied: 0.7 }), // levels.js zonesOf's own two
  volumeGap: 0.05, // a volume imbalance's least body gap, in ATR
  leave: 3, // liquidity void, ATR one way
  ob: Object.freeze({ back: 3 }), // levels.js: the last opposite candle, at most so many before
  wick: Object.freeze({ share: 0.5, atr: 0.5 }), // rejection block
  base: Object.freeze({ most: 6, body: 0.5, small: 3, strong: 2.5 }), // supply / demand
  overlap: 0.5, // two zones are one POI, two legs one event, from this share of the smaller on
  life: Object.freeze({ M5: 86_400_000, M15: 5 * 86_400_000 }), // a zone's
  pool: Object.freeze({ S15: 5 * 86_400_000, EQ15: 3 * 86_400_000, S5: 12 * 3_600_000, DAY: 86_400_000 }), // levels.js LIFE and liquidity.js keep
  weight: Object.freeze({ PWH: 1, PWL: 1, PMH: 1, PML: 1, PDH: 1, PDL: 1, SESSION: 0.9, EQ15: 0.9, S15: 0.8, RANGE: 0.8, S5: 0.8, EQ5: 0.8 }),
  equal: Object.freeze({ from: 4, to: 60 }), // candles between two equal highs, levels.js
  failWithin: 3, // a break without displacement and gap that closes back in so many candles has failed
  age: Object.freeze({ most: 24, end: 0.4, turn: 12 }), // M5 candles: evidence fades from 1 to `end`; a break's only after `turn`
  range: Object.freeze({ sure: 1, turned: 0.7, early: 0.5, edge: 0.25, low: 0.45, high: 0.55 }),
  ote: Object.freeze({ from: 0.62, to: 0.79, best: 0.705, side: 0.8 }),
  chain: Object.freeze({ shift: 12, back: 24, trigger: 1_800_000, fresh: 6, run: 48 }), // sweep → shift, shift → return (M5 candles), touch → M1 (ms), NEW and RUNNING (M5 candles)
  smt: Object.freeze({ from: 5, to: 72, least: 0.1, near: 2 }),
  delta: Object.freeze({ usual: 100, least: 0.03 }),
  htf: Object.freeze({ H1: 249, H4: 62, least: 40, wing: 2 }),
  room: Object.freeze({ least: 0.2, times: 1.5, hard: 0.6, mid: 0.8 }),
  stop: Object.freeze({ beyond: 0.1, least: 0.5, most: 5 }), target: Object.freeze({ full: 2, part: 1 }),
  score: Object.freeze({ K: 15, least: 0.35, strong: 0.6, whipsaw: 0.6, against: 0.5, share: [1, 0.5, 0], known: 80, ahead: 55 }),
  signal: Object.freeze({ plain: 7, strong: 9, full: 10 }),
  replay: 192, shown: 3,
});
export const MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000, H1: 3_600_000, H4: 14_400_000, D1: 86_400_000 });

/** The newest candle of columns X closed by T (−1: none). */
export function indexAt(X, T) {
  let lo = 0, hi = X.n - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (X.t[m] + X.ms <= T) { at = m; lo = m + 1; } else hi = m - 1; }
  return at;
}
/** Volume that buyers took themselves, as a share, candles a..b; NaN: not known. */
export function takerShare(X, a, b) {
  let v = 0, bv = 0;
  for (let i = Math.max(0, a); i <= b; i++) { v += X.v[i]; bv += X.bv[i]; }
  return v > 0 ? bv / v : NaN;
}

/** The displacement that ends at candle i, the shortest that qualifies: { side, i0, i1, size (ATR), weak: the takers were on the other side } or null. */
export function displacementAt(X, i) {
  const D = SMC.disp, side = Math.sign(X.c[i] - X.o[i]);
  if (!side) return null;
  let hi = -Infinity, lo = Infinity;
  for (let n = 1; n <= D.run; n++) {
    const s = i - n + 1;
    if (s < 1 || Math.sign(X.c[s] - X.o[s]) !== side) return null;
    hi = Math.max(hi, X.h[s]); lo = Math.min(lo, X.l[s]);
    const A = X.atr[s - 1], move = side * (X.c[i] - X.o[s]), left = side > 0 ? hi - X.c[i] : X.c[i] - lo;
    if (!(A > 0) || left > D.end * (hi - lo)) continue;
    if (n === 1 ? move >= D.body * A && move >= D.share * (hi - lo) : move >= D.sum * A) {
      const share = takerShare(X, s, i);
      return { side, i0: s, i1: i, size: move / A, weak: Number.isFinite(share) && (side > 0 ? share < 0.5 : share > 0.5) };
    }
  }
  return null;
}

/** Fair value gaps: { side, i: the middle candle, lo, hi, implied }, known when candle i + 1 has closed. */
export function gapsOf(X, disp) {
  const out = [], top = (i) => Math.max(X.o[i], X.c[i]), low = (i) => Math.min(X.o[i], X.c[i]);
  for (let i = 1; i < X.n - 1; i++) {
    const A = X.atr[i], body = Math.abs(X.c[i] - X.o[i]), a = i - 1, c = i + 1;
    if (!(A > 0) || body < SMC.gap.body * A) continue;
    if (X.l[c] - X.h[a] >= SMC.gap.least * A) out.push({ side: 1, i, lo: X.h[a], hi: X.l[c], implied: false });
    if (X.l[a] - X.h[c] >= SMC.gap.least * A) out.push({ side: -1, i, lo: X.h[c], hi: X.l[a], implied: false });
    const d = disp[i];
    if (!d) continue;
    // the wicks of its two neighbours meet but their bodies do not: between the middles of the two wicks
    if (d.side > 0 && X.h[a] >= X.l[c] && top(a) < low(c)) { const lo = (X.h[a] + top(a)) / 2, hi = (X.l[c] + low(c)) / 2; if (hi - lo >= SMC.gap.least * A) out.push({ side: 1, i, lo, hi, implied: true }); }
    if (d.side < 0 && X.l[a] <= X.h[c] && low(a) > top(c)) { const hi = (X.l[a] + low(a)) / 2, lo = (X.h[c] + top(c)) / 2; if (hi - lo >= SMC.gap.least * A) out.push({ side: -1, i, lo, hi, implied: true }); }
  }
  return out;
}

/** Volume imbalances: the bodies of two neighbours apart, their wicks not. (On a market that never closes they hardly happen; only counted.) */
export function volumeGapsOf(X) {
  const out = [];
  for (let i = 1; i < X.n; i++) {
    const A = X.atr[i - 1]; if (!(A > 0)) continue;
    const up = Math.min(X.o[i], X.c[i]) - Math.max(X.o[i - 1], X.c[i - 1]), dn = Math.min(X.o[i - 1], X.c[i - 1]) - Math.max(X.o[i], X.c[i]);
    if (up >= SMC.volumeGap * A && X.l[i] <= X.h[i - 1]) out.push({ side: 1, i }); else if (dn >= SMC.volumeGap * A && X.h[i] >= X.l[i - 1]) out.push({ side: -1, i });
  }
  return out;
}

/** Liquidity voids: candles all one way over 3 ATR or more: { side, i0, i1, from, to }, known at i1 (the run may go on: then a longer one follows). */
export function voidsOf(X) {
  const out = [];
  for (let i = 1, s = 1; i < X.n; i++) {
    const side = Math.sign(X.c[i] - X.o[i]);
    if (i === 1 || side !== Math.sign(X.c[i - 1] - X.o[i - 1])) s = i;
    if (side && X.atr[s - 1] > 0 && side * (X.c[i] - X.o[s]) >= SMC.leave * X.atr[s - 1]) out.push({ side, i0: s, i1: i, from: X.o[s], to: X.c[i] });
  }
  return out;
}

/** How much of a void price has gone back through by candle i, 0 … 1. (A void is an open way, not a wall; only told, never counted.) */
export function filledOf(v, X, i) {
  let back = v.to; for (let q = v.i1 + 1; q <= i; q++) { const x = v.side > 0 ? X.l[q] : X.h[q]; if (v.side * (back - x) > 0) back = x; }
  return Math.min(1, Math.abs(v.to - back) / Math.abs(v.to - v.from));
}

/**
 * The breaks of a slot with what SMC asks of the move that made them. shift: the move had a displacement and left a gap; shiftAt: the close both are known at (Infinity: never).
 * leg: the move, { side, t0, t1 }. failAt: the close from which on the break has failed (Infinity: it has not).
 */
export function breaksOf(H, scope, disp, gaps) {
  const { X, slots } = H, out = [];
  const byMiddle = new Map(); for (const g of gaps) if (!g.implied) (byMiddle.get(g.i) ?? byMiddle.set(g.i, []).get(g.i)).push(g);
  for (const e of slots[scope].events) {
    const s = e.side, close = X.t[e.i] + X.ms; let d = null, gap = null;
    for (let i = e.extAt; i <= e.i; i++) if (disp[i]?.side === s && disp[i].i0 >= e.extAt && (!d || disp[i].size > d.size)) d = disp[i];
    for (let i = Math.max(1, e.extAt); i <= e.i && !gap; i++) gap = byMiddle.get(i)?.find((g) => g.side === s) ?? null;
    const shiftAt = d && gap ? Math.max(close, X.t[gap.i] + 2 * X.ms) : Infinity;
    out.push({ side: s, type: e.type, scope, first: e.first, i: e.i, close, L: e.L, ext: e.ext, extAt: e.extAt, full: e.heldBroken === true, order: e.order, disp: d, gap, shiftAt,
      leg: { side: s, t0: X.t[e.extAt], t1: close }, failAt: Infinity });
  }
  for (const b of out) {
    if (b.shiftAt < Infinity) continue; // (its failure is that of its zones: smcZones.js)
    for (let n = 1; n <= SMC.failWithin && b.i + n < X.n; n++) if (b.side * (X.c[b.i + n] - b.L) < 0) { b.failAt = X.t[b.i + n] + X.ms; break; }
  }
  return out;
}

/**
 * The dealing range of a timeframe's external structure after each candle (columns). dir 0: no break yet; sure: 1 after a BOS, 0.7 just turned, 0.5 an early CHoCH against it that did not take the protected swing.
 * held / heldAt: the protected swing and its candle; end / endAt: the weak end, the farthest price since; at: the break its direction comes from (index in breaks), or −1.
 */
export function rangesOf(X, breaks) {
  const n = X.n, R = { dir: new Int8Array(n), sure: new Float64Array(n), held: new Float64Array(n).fill(NaN), heldAt: new Int32Array(n).fill(-1), end: new Float64Array(n).fill(NaN), endAt: new Int32Array(n).fill(-1), at: new Int32Array(n).fill(-1) };
  let dir = 0, sure = 0, held = NaN, heldAt = -1, end = NaN, endAt = -1, at = -1, k = 0;
  const far = (s, a, b) => { let p = s > 0 ? -Infinity : Infinity, j = a; for (let q = a; q <= b; q++) { const x = s > 0 ? X.h[q] : X.l[q]; if (s * (x - p) >= 0) { p = x; j = q; } } return [p, j]; };
  for (let i = 0; i < n; i++) {
    let turned = false;
    if (dir) {
      const x = dir > 0 ? X.h[i] : X.l[i]; if (dir * (x - end) >= 0) { end = x; endAt = i; }
      if (dir * (X.c[i] - held) < 0) { // a close beyond the protected swing: it turns on this very candle, its old weak end is protected now
        dir = -dir; sure = SMC.range.turned; held = end; heldAt = endAt; [end, endAt] = far(dir, heldAt, i); turned = true; at = -1; // (of no break yet)
      }
    }
    for (; k < breaks.length && breaks[k].i === i; k++) {
      const b = breaks[k];
      if (!dir || b.side === dir) {
        at = k; sure = b.type === 'bos' ? SMC.range.sure : SMC.range.turned;
        if (!turned) { dir = b.side; held = b.ext; heldAt = b.extAt; [end, endAt] = far(dir, heldAt, i); }
      } else sure = SMC.range.early;
    }
    R.dir[i] = dir; R.sure[i] = sure; R.held[i] = held; R.heldAt[i] = heldAt; R.end[i] = end; R.endAt[i] = endAt; R.at[i] = at;
  }
  return R;
}
/** The range after candle i: { dir, sure, lo, hi, held, end, at }, or null: not known. */
export function rangeAt(R, i) {
  if (i < 0 || !R.dir[i]) return null;
  const dir = R.dir[i], held = R.held[i], end = R.end[i];
  return { dir, sure: R.sure[i], lo: dir > 0 ? held : end, hi: dir > 0 ? end : held, held, end, at: R.at[i], t0: R.heldAt[i] };
}
/** Where a price is in a range: 0 its low, 1 its high. */
export const placeIn = (r, p) => (r && r.hi > r.lo ? (p - r.lo) / (r.hi - r.lo) : NaN);
/** Evidence that fades with age (M5 candles): 1, then `end` at 24, then nothing. */
export const fade = (age) => (age < 0 || age > SMC.age.most ? 0 : 1 - ((1 - SMC.age.end) * age) / SMC.age.most);
/** Two legs are the same move: one way, and at least half of the shorter one's time is the other's too. */
export const sameLeg = (a, b) => { if (!a || !b || a.side !== b.side) return false; const both = Math.min(a.t1, b.t1) - Math.max(a.t0, b.t0), short = Math.min(a.t1 - a.t0, b.t1 - b.t0); return both > 0 && both >= SMC.overlap * short; };
