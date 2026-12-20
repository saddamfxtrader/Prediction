import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  hsHistory, hsReading, HS_ATR, HS_PIVOT, HS_SPAN, HS_SIDE, HS_DEPTH, HS_HEAD, HS_SHOULDER, HS_EQ, HS_TILT, HS_PRIOR, HS_ARM,
  HS_CONFIRM, HS_RUN, HS_KEEP, HS_HOLD, HS_MIN_CANDLES, HS_STATES, HS_WHY, HS_LIVE,
} from '../src/analyzers/headShoulders.js';
import { INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { patternsOf } from '../src/ui/patternDraw.js';

/*
 * The head & shoulders engine (src/analyzers/headShoulders.js): a top (an inverse one: a bottom)
 * found from the swings of finished candles, its life one close at a time (armed, confirmed, void,
 * failed, done), what the engine reads (at most one), the running candle's developing reading, and
 * no repaint: a candle more never moves a pattern. On made-up candles and on real BTCUSDT M5 candles
 * (Binance's public archive, saved in mockups/doubles/data: the app itself never downloads them).
 */

const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);
const bar = (i, x, up, t0 = T0) => ({ t: t0 + i * M5, o: up ? x - 3 : x + 3, h: x + 10, l: x - 10, c: up ? x + 3 : x - 3 });
/** The next candle of C: from the last close to c, its wicks w beyond them. */
function next(C, c, w = 5) {
  const p = C.at(-1);
  C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + w, l: Math.min(p.c, c) - w, c });
  return C;
}
/**
 * The head & shoulders of these tests: `lead` flat candles at `at` (an ATR of about 20), a rise to
 * the left shoulder (high at + 50, index lead + 6), the left trough (low at − 10, lead + 10), the head
 * (high at + 90, lead + 15), the right trough (low at − 10, lead + 20) and the right shoulder (high
 * at + 50, lead + 24). Neckline flat at at − 10, height 100, the measured move at at − 110.
 */
function hsBase({ lead = 30, at = 1000, t0 = T0 } = {}) {
  const m = [];
  for (let i = 0; i < lead; i++) m.push(at);
  for (let k = 0; k <= 6; k++) m.push(at + (40 * k) / 6);
  for (let k = 1; k <= 4; k++) m.push(at + 40 - 10 * k);
  for (let k = 1; k <= 5; k++) m.push(at + 16 * k);
  for (let k = 1; k <= 5; k++) m.push(at + 80 - 16 * k);
  for (let k = 1; k <= 4; k++) m.push(at + 10 * k);
  return m.map((x, i) => bar(i, x, i === 0 || x >= m[i - 1], t0));
}
function withTail(closes, o) {
  const C = hsBase(o);
  for (const c of closes) next(C, c);
  return C;
}
const LS = 36, T1 = 40, HD = 45, T2 = 50, RS = 54;
/** Every way its life can go, from its right shoulder on (index 54; born at 56), and how it ends. */
const LIFE = {
  armed: { tail: [1030, 1015, 1005], st: 'armed', why: null, ci: null, end: null },
  confirmed: { tail: [1030, 1015, 1000, 980], st: 'confirmed', why: null, ci: 58, end: null }, // a close a quarter ATR beyond 990
  twoCloses: { tail: [1030, 1015, 1000, 988, 987], st: 'confirmed', why: null, ci: 59, end: null }, // two closes beyond, neither a quarter ATR
  hit: { tail: [1030, 1015, 1000, 980, 950, 920, 895], st: 'done', why: 'hit', ci: 58, end: 61 }, // the measured move (890) reached
  stall: { tail: [1030, 1015, 1000, 980, ...Array.from({ length: 26 }, (_, k) => (k % 2 ? 975 : 982))], st: 'done', why: 'stall', ci: 58, end: 82 },
  back: { tail: [1030, 1015, 1000, 980, 985, 992], st: 'failed', why: 'back', ci: 58, end: 60 }, // a close back at the neckline
  over: { tail: [1030, 1020, 1035, 1055], st: 'void', why: 'over', ci: null, end: 58 }, // a close above the right shoulder
  third: { tail: [1030, 1020, 1030, 1045, 1035, 1025, 1020], st: 'void', why: 'third', ci: null, end: 60 }, // a new swing high at the shoulders (58)
  time: { tail: [1030, 1020, 1010, 1015, 1005, 1012, 1008, 1015, 1010, 1006], st: 'void', why: 'time', ci: null, end: 63 }, // no break in 9 candles
};
const ID = `H${T0 + LS * M5}-${T0 + RS * M5}`;
const flip = (C, at = 2000) => C.map((b) => ({ t: b.t, o: at - b.o, h: at - b.l, l: at - b.h, c: at - b.c }));
const allFinite = (x) => JSON.stringify(x, (k, v) => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k}: ${v}`);
  return v;
});
const asOf = (f, last) => ({
  st: f.end != null && f.end <= last ? f.st : f.ci != null && f.ci <= last ? 'confirmed' : 'armed',
  why: f.end != null && f.end <= last ? f.why : null,
  ci: f.ci != null && f.ci <= last ? f.ci : null,
  end: f.end != null && f.end <= last ? f.end : null,
});
function walk(n, seed = 5) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out = [];
  let p = 100_000, drift = 0;
  for (let i = 0; i < n; i++) {
    if (i % 12 === 0) drift = (rnd() - 0.5) * 30;
    const o = p;
    p += drift + (rnd() - 0.5) * 80;
    out.push({ t: T0 + i * M5, o, h: Math.max(o, p) + rnd() * 30, l: Math.min(o, p) - rnd() * 30, c: p });
  }
  return out;
}
const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5
  .map(([t, o, h, l, c]) => ({ t, o, h, l, c }));

test('the rules\' numbers: every limit in ATR or candles, the swings of the I structure', () => {
  assert.equal(HS_PIVOT, INTERNAL_PIVOT);
  assert.equal(HS_ATR, 14);
  assert.deepEqual([...HS_SPAN], [10, 24]);
  assert.deepEqual({ ...HS_SIDE }, { min: 3, ratio: 2.5 });
  assert.deepEqual([...HS_DEPTH], [1.5, 7]);
  assert.deepEqual({ ...HS_HEAD }, { atr: 0.5, share: 0.15 });
  assert.equal(HS_SHOULDER, 0.35);
  assert.deepEqual({ ...HS_EQ }, { atr: 1, share: 0.3 });
  assert.equal(HS_TILT, 0.4);
  assert.equal(HS_PRIOR, 6);
  assert.deepEqual([...HS_ARM], [6, 24]);
  assert.deepEqual({ ...HS_CONFIRM }, { atr: 0.25, closes: 2 });
  assert.equal(HS_RUN, 24);
  assert.deepEqual({ ...HS_KEEP }, { void: 3, end: 6 });
  assert.equal(HS_HOLD, 0.1);
  assert.equal(HS_MIN_CANDLES, HS_ATR + HS_SPAN[0] + 2 * HS_PIVOT + 2);
  assert.deepEqual([...HS_STATES], ['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
  assert.deepEqual([...HS_WHY], ['over', 'third', 'time', 'back', 'hit', 'stall']);
  assert.deepEqual([...HS_LIVE], ['break', 'over', 'back', 'hit']);
  for (const x of [HS_SPAN, HS_SIDE, HS_DEPTH, HS_HEAD, HS_EQ, HS_ARM, HS_CONFIRM, HS_KEEP, HS_STATES, HS_WHY, HS_LIVE]) assert.ok(Object.isFrozen(x));
});

test('a clean head & shoulders top: its points, neckline, height and margins in ATR, born two candles after its right shoulder', () => {
  const C = withTail(LIFE.armed.tail), H = hsHistory(C), a = atrSeries(C, HS_ATR);
  assert.equal(H.pats.length, 1);
  const P = H.pats[0];
  assert.equal(P.id, ID);
  assert.deepEqual([P.s, P.ai, P.m1, P.hi, P.m2, P.bi, P.born], [1, LS, T1, HD, T2, RS, RS + HS_PIVOT]);
  assert.deepEqual([P.ap, P.p1, P.hp, P.p2, P.bp, P.h], [1050, 990, 1090, 990, 1050, 100]);
  assert.equal(P.a, a[RS], 'the ATR at the right shoulder, kept');
  assert.equal(P.tol, Math.min(HS_EQ.atr * P.a, HS_EQ.share * 100));
  assert.ok(P.fi < LS && C[P.fi].l <= 990, 'its left foot at the neckline before the left shoulder');
  assert.deepEqual([P.st, P.why, P.ci, P.end, P.np, P.tp], ['armed', null, null, null, null, null]);
  assert.equal(H.atr, a.at(-1));
  allFinite(H);
  const R = hsReading(H);
  const last = C.length - 1;
  assert.deepEqual(R.pat, {
    kind: 'hs', id: ID, s: 1, st: 'armed', why: null, f: last - P.fi, ls: last - LS, t1: last - T1, hd: last - HD, t2: last - T2, rs: last - RS,
    ci: null, end: null, lsp: 1050, t1p: 990, hdp: 1090, t2p: 990, rsp: 1050, np: null, tp: null, live: null,
  });
  assert.equal(R.t, C.at(-1).t);
  // one candle earlier the right shoulder is not a known swing yet: no pattern
  assert.equal(hsHistory(C.slice(0, RS + HS_PIVOT)).pats.length, 0);
});

test('an inverse head & shoulders: the same rules mirrored, every way its life can go', () => {
  for (const [name, L] of Object.entries(LIFE)) {
    const C = flip(withTail(L.tail)), H = hsHistory(C, { all: true });
    const P = H.pats.find((p) => p.id === `I${T0 + LS * M5}-${T0 + RS * M5}`);
    assert.ok(P, name);
    assert.deepEqual([P.s, P.ap, P.p1, P.hp, P.p2, P.bp, P.h], [-1, 950, 1010, 910, 1010, 950, 100], name);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [L.st, L.why, L.ci, L.end], name);
    if (P.ci != null) assert.deepEqual([P.np, P.tp], [1010, 1110], name);
  }
});

test('its life on finished candles: armed, confirmed (a quarter ATR or two closes), done (the move reached, or stalled), failed (back inside), void (over the right shoulder, a third shoulder, out of time)', () => {
  for (const [name, L] of Object.entries(LIFE)) {
    const C = withTail(L.tail), P = hsHistory(C, { all: true }).pats.find((p) => p.id === ID);
    assert.ok(P, name);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [L.st, L.why, L.ci, L.end], name);
    if (P.ci != null) assert.deepEqual([P.np, P.tp], [990, 890], `${name}: the break on the neckline, the move its height beyond`);
    // close by close: the state only moves forward, and the points never move
    let was = -1;
    for (let e = RS + HS_PIVOT + 1; e <= C.length; e++) {
      const Q = hsHistory(C.slice(0, e), { all: true }).pats.find((p) => p.id === ID);
      assert.ok(Q, `${name} at ${e}`);
      assert.deepEqual([Q.ai, Q.m1, Q.hi, Q.m2, Q.bi, Q.ap, Q.p1, Q.hp, Q.p2, Q.bp, Q.h, Q.a], [P.ai, P.m1, P.hi, P.m2, P.bi, P.ap, P.p1, P.hp, P.p2, P.bp, P.h, P.a]);
      const rank = { armed: 0, confirmed: 1, void: 2, failed: 2, done: 2 }[Q.st];
      assert.ok(rank >= was, `${name}: ${Q.st} at ${e}`);
      was = rank;
    }
  }
  // the arming window is the head-to-shoulder width clamped to HS_ARM
  assert.equal(LIFE.time.end - RS, Math.min(HS_ARM[1], Math.max(HS_ARM[0], RS - HD)));
  assert.equal(LIFE.stall.end - LIFE.stall.ci, HS_RUN);
});

test('a finished pattern stays a few candles (void 3, failed or done 6), then it is gone', () => {
  for (const [name, keep] of [['over', HS_KEEP.void], ['back', HS_KEEP.end], ['hit', HS_KEEP.end]]) {
    const L = LIFE[name], C = withTail(L.tail);
    for (let k = 0; k <= keep + 1; k++) next(C, C.at(-1).c + (k % 2 ? 2 : -2));
    for (let e = L.end + 1; e <= C.length; e++) {
      const H = hsHistory(C.slice(0, e)), last = e - 1;
      assert.equal(H.pats.some((p) => p.id === ID), last - L.end <= keep, `${name} at ${last}`);
    }
  }
});

test('no pattern where there is none: too few candles, a flat market, shoulders not alike, a head no higher, too wide, no leg in', () => {
  assert.deepEqual(hsHistory([]).pats, []);
  assert.equal(hsHistory(null).n, 0);
  assert.deepEqual(hsHistory(withTail(LIFE.armed.tail).slice(0, HS_MIN_CANDLES - 1)).pats, []);
  const flat = Array.from({ length: 200 }, (_, i) => bar(i, 1000, i % 2 === 0));
  assert.deepEqual(hsHistory(flat).pats, []);
  assert.equal(hsReading(hsHistory(flat)).pat, null);
  const change = (fix) => { const C = withTail(LIFE.armed.tail); fix(C); return hsHistory(C).pats.length; };
  // the right shoulder 25 above the left (more than HS_EQ: min(1 ATR, 30% of the height))
  assert.equal(change((C) => { C[RS].h += 25; C[RS].c += 20; }), 0);
  // the head only 5 above the shoulders
  assert.equal(change((C) => { for (const i of [HD - 1, HD, HD + 1]) C[i].h = Math.min(C[i].h, 1052 + (i === HD ? 3 : 0)); }), 0);
  // a high above the head between the shoulders: no head
  assert.equal(change((C) => { C[T2 - 1].h = 1095; }), 0);
  // no leg in: price stayed above the neckline before the left shoulder
  assert.equal(change((C) => { for (let i = 0; i < LS; i++) { C[i].l = Math.max(C[i].l, 1001); C[i].o = Math.max(C[i].o, 1003); C[i].c = Math.max(C[i].c, 1003); } }), 0);
  // too wide: the same shape stretched (each candle twice) has its shoulders 37 candles apart
  const wide = [];
  for (const b of hsBase()) wide.push(b, { ...b });
  wide.forEach((b, i) => { b.t = T0 + i * M5; });
  for (const c of [1030, 1015, 1005]) next(wide, c);
  assert.ok(!hsHistory(wide, { all: true }).pats.some((p) => p.bi - p.ai > HS_SPAN[1]));
});

test('bad candles (NaN, missing values, not candles) are left out; a gap in time is read as the candles given; every number stays finite', () => {
  const C = withTail(LIFE.confirmed.tail);
  const dirty = [...C.slice(0, 10), { t: 1, o: NaN, h: 1, l: 1, c: 1 }, null, 'x', { t: 2 }, ...C.slice(10)];
  assert.deepEqual(hsHistory(dirty), hsHistory(C));
  const gap = C.map((b, i) => (i >= 20 ? { ...b, t: b.t + 3600_000 } : b));
  const P = hsHistory(gap).pats[0];
  assert.deepEqual([P.ai, P.hi, P.bi, P.st, P.ci], [LS, HD, RS, 'confirmed', 58]);
  allFinite(hsHistory(gap));
  // a running candle with NaN reads as none
  const H = hsHistory(C);
  assert.deepEqual(hsReading(H, { h: NaN, l: 1, c: 1 }), hsReading(H));
  assert.equal(hsReading(null), null);
  assert.equal(hsReading({ pats: [], atr: 0, n: 5 }), null);
});

test('what the engine reads: a confirmed one first, then an armed one, then a right shoulder forming now, then one that just finished; an armed top and an armed inverse one at once: neither armed one', () => {
  const H = hsHistory(withTail(LIFE.armed.tail));
  const P = H.pats[0];
  const mk = (o) => ({ ...P, ...o });
  const read = (pats) => hsReading({ ...H, pats, open: [null, null] })?.pat;
  const armed = mk({ id: 'A' }), conf = mk({ id: 'C', st: 'confirmed', ci: 57, np: 990, tp: 890 }), done = mk({ id: 'D', st: 'done', why: 'hit', ci: 56, end: 57, np: 990, tp: 890 });
  assert.equal(read([armed, conf, done]).id, 'C');
  assert.equal(read([armed, done]).id, 'A');
  assert.equal(read([done]).id, 'D');
  const inv = mk({ id: 'B', s: -1 });
  assert.equal(read([armed, inv]), null, 'boxed: no armed one');
  assert.equal(read([armed, inv, done]).id, 'D', 'boxed: the finished one shows');
  assert.equal(read([armed, inv, conf]).id, 'C', 'a confirmed one shows even then');
  assert.equal(read([]), null);
});

test('the running candle: developing marks only, held until price is clearly back; the pattern never changes inside a candle', () => {
  const H = hsHistory(withTail(LIFE.armed.tail)), a = H.pats[0].a, run = (c, h = c + 2, l = c - 2) => ({ h, l, c });
  const live = (c, prev) => hsReading(H, run(c), prev ? { pat: { id: ID, live: prev } } : null).pat.live;
  assert.equal(live(1000), null);
  assert.equal(live(985), 'break', 'closing beyond the neckline now');
  assert.equal(live(990 + HS_HOLD * a - 1, 'break'), 'break', 'held: not clearly back yet');
  assert.equal(live(990 + HS_HOLD * a + 1, 'break'), null);
  assert.equal(live(1055), 'over', 'past the right shoulder now');
  const Hc = hsHistory(withTail(LIFE.confirmed.tail));
  const lc = (c, l = c - 2, prev) => hsReading(Hc, run(c, c + 2, l), prev ? { pat: { id: ID, live: prev } } : null).pat.live;
  assert.equal(lc(975), null);
  assert.equal(lc(991), 'back');
  assert.equal(lc(990 - HS_HOLD * Hc.pats[0].a + 1, undefined, 'back'), 'back');
  assert.equal(lc(900, 888), 'hit', 'the move reached now');
  // the rest of the reading is the same whatever the running candle does
  const strip = (r) => { const { live: x, ...p } = r.pat; return p; };
  assert.deepEqual(strip(hsReading(H, run(985))), strip(hsReading(H, run(1040))));
});

test('a right shoulder forming now: drawn from the running candle or a recent one, never kept; none past the shoulders; held a little at its lower edge', () => {
  const C = hsBase().slice(0, RS - 2); // the rise to the right shoulder, three candles short (the newest high 1020)
  const H = hsHistory(C), last = C.length - 1;
  assert.deepEqual(H.pats, []);
  const O = H.open[0];
  assert.ok(O, 'a right shoulder may be forming');
  assert.deepEqual([O.ai, O.m1, O.hi, O.m2, O.ap, O.hp], [LS, T1, HD, T2, 1050, 1090]);
  const dev = hsReading(H, { h: 1048, l: 1030, c: 1045 }).pat;
  assert.deepEqual([dev.st, dev.kind, dev.id, dev.rs, dev.rsp, dev.tp], ['dev', 'hs', `H${T0 + LS * M5}-?`, -1, 1048, null]);
  assert.deepEqual([dev.ls, dev.t1, dev.hd, dev.t2], [last - LS, last - T1, last - HD, last - T2]);
  assert.equal(hsReading(H, { h: 1075, l: 1040, c: 1070 }).pat, null, 'past the shoulders: not this one');
  assert.equal(hsReading(H, { h: 1020, l: 1010, c: 1015 }).pat, null, 'not up to the shoulders yet');
  const lo = 1050 - O.tol;
  assert.equal(hsReading(H, { h: lo - 1, l: lo - 20, c: lo - 5 }).pat, null);
  const was = { pat: { st: 'dev', id: O.id } };
  assert.equal(hsReading(H, { h: lo - 1, l: lo - 20, c: lo - 5 }, was).pat?.st, 'dev', 'held a little at its lower edge');
  // a finished one is never beaten by nothing: no running candle, no developing one
  assert.equal(hsReading(H).pat, null);
});

test('no repaint on real data: at every close, reading the newest 999 finished candles as the app does, every pattern is the very one of a single long run; every reading is whole', () => {
  const full = hsHistory(REAL, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  const KEPT = 999;
  let checks = 0, shown = 0;
  const states = new Set();
  for (let e = KEPT; e <= REAL.length; e++) {
    const off = e - KEPT, last = e - 1, H = hsHistory(REAL.slice(off, e));
    for (const p of H.pats) {
      if (p.fi < 60) continue; // born from swings at the window's very edge (the long run had older ones)
      const f = byId.get(p.id);
      assert.ok(f, `${p.id} at ${last}: not in the long run`);
      const s = asOf(f, last), sh = (i) => (i == null ? null : i + off);
      assert.deepEqual(
        [sh(p.fi), sh(p.ai), sh(p.m1), sh(p.hi), sh(p.m2), sh(p.bi), sh(p.born), p.ap, p.p1, p.hp, p.p2, p.bp, p.h, p.a, p.tol, p.st, p.why, sh(p.ci), sh(p.end)],
        [f.fi, f.ai, f.m1, f.hi, f.m2, f.bi, f.born, f.ap, f.p1, f.hp, f.p2, f.bp, f.h, f.a, f.tol, s.st, s.why, s.ci, s.end], `${p.id} at ${last}`);
      if (s.ci != null) assert.deepEqual([p.np, p.tp], [f.np, f.tp]);
      checks++;
    }
    const run = REAL[e];
    const R = hsReading(H, run ? { h: run.h, l: run.l, c: run.c } : null), D = patternsOf(R);
    assert.ok(R && D, `a reading at ${last}`);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) { shown++; states.add(R.pat.st); }
  }
  assert.ok(checks >= 300, `${checks} comparisons`);
  assert.ok(shown >= 300, `${shown} closes with a pattern read`);
  for (const st of HS_STATES) assert.ok(states.has(st), `${st} read at some close`);
  assert.deepEqual(hsHistory(REAL.slice(-999)), hsHistory(REAL.slice(-999)));
});

test('no repaint on a long random walk: close by close from its first candle, a pattern never moves and is never taken back', () => {
  const C = walk(1500, 11);
  const full = hsHistory(C, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  assert.ok(full.pats.length >= 5, `${full.pats.length} patterns`);
  let checks = 0;
  for (let e = HS_MIN_CANDLES; e <= C.length; e++) {
    const H = hsHistory(C.slice(0, e)), last = e - 1;
    for (const p of H.pats) {
      const f = byId.get(p.id);
      assert.ok(f, p.id);
      const { ft, ...whole } = f;
      const s = asOf(f, last);
      assert.deepEqual(p, { ...whole, ...s, np: s.ci == null ? null : f.np, tp: s.ci == null ? null : f.tp }, `${p.id} at ${last}`);
      checks++;
    }
    for (const f of full.pats) {
      if (f.born > last) continue;
      const s = asOf(f, last), keep = s.end == null || last - s.end <= (s.st === 'void' ? HS_KEEP.void : HS_KEEP.end);
      assert.equal(H.pats.some((p) => p.id === f.id), keep, `${f.id} at ${last}`);
    }
  }
  assert.ok(checks >= 100, `${checks} comparisons`);
});

test('real BTCUSDT M5: every pattern keeps every rule, both kinds and the endings occur', () => {
  const H = hsHistory(REAL, { all: true }), a = atrSeries(REAL, HS_ATR), k = HS_PIVOT;
  assert.ok(H.pats.length >= 20, `${H.pats.length} patterns`);
  const ext = (b, s) => (s > 0 ? b.h : -b.l), opp = (b, s) => (s > 0 ? b.l : -b.h);
  for (const P of H.pats) {
    const s = P.s, v = (x) => s * x;
    for (const j of [P.ai, P.hi, P.bi]) { // swings of the I structure
      for (let d = 1; d <= k; d++) assert.ok(ext(REAL[j], s) > ext(REAL[j - d], s) && ext(REAL[j], s) >= ext(REAL[j + d], s), `${P.id}: a swing at ${j}`);
    }
    const span = P.bi - P.ai, left = P.hi - P.ai, right = P.bi - P.hi;
    assert.ok(span >= HS_SPAN[0] && span <= HS_SPAN[1] && Math.min(left, right) >= HS_SIDE.min && Math.max(left, right) <= HS_SIDE.ratio * Math.min(left, right), P.id);
    assert.equal(P.a, a[P.bi]);
    const line = (i) => v(P.p1) + ((v(P.p2) - v(P.p1)) * (i - P.m1)) / (P.m2 - P.m1);
    assert.ok(Math.abs(P.h - (v(P.hp) - line(P.hi))) < 1e-6, `${P.id}: height`);
    assert.ok(P.h >= HS_DEPTH[0] * P.a - 1e-9 && P.h <= HS_DEPTH[1] * P.a + 1e-9, P.id);
    assert.ok(v(P.hp) - Math.max(v(P.ap), v(P.bp)) >= Math.max(HS_HEAD.atr * P.a, HS_HEAD.share * P.h) - 1e-9, `${P.id}: a head`);
    assert.ok(v(P.ap) - line(P.ai) >= HS_SHOULDER * P.h - 1e-9 && v(P.bp) - line(P.bi) >= HS_SHOULDER * P.h - 1e-9, `${P.id}: shoulders`);
    assert.ok(Math.abs(v(P.ap) - v(P.bp)) <= P.tol + 1e-9 && P.tol === Math.min(HS_EQ.atr * P.a, HS_EQ.share * P.h), `${P.id}: alike`);
    assert.ok(Math.abs(v(P.p2) - v(P.p1)) <= HS_TILT * P.h + 1e-9, `${P.id}: tilt`);
    for (let m = P.ai + 1; m < P.bi; m++) assert.ok(ext(REAL[m], s) <= v(P.hp), `${P.id}: nothing above the head`);
    assert.ok(opp(REAL[P.fi], s) <= line(P.fi) + 1e-9 && P.fi < P.ai && P.ai - P.fi <= Math.max(left, HS_PRIOR), `${P.id}: a leg in`);
    if (P.ci != null) assert.ok(Math.abs(v(P.np) - line(P.ci)) < 1e-6 && Math.abs(v(P.tp) - (v(P.np) - P.h)) < 1e-6, `${P.id}: break and move`);
  }
  const kinds = new Set(H.pats.map((p) => p.s)), ends = new Set(H.pats.map((p) => p.why));
  assert.deepEqual([...kinds].sort(), [-1, 1]);
  for (const why of ['over', 'back', 'hit']) assert.ok(ends.has(why), why);
});
