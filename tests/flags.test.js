import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  flagHistory, flagReading, FL_ATR, FL_PIVOT, FL_POLE, FL_LEN, FL_BACK, FL_DIP, FL_TOUCH, FL_ARM, FL_CONFIRM, FL_RUN, FL_KEEP, FL_HOLD,
  FL_MIN_CANDLES, FL_STATES, FL_WHY, FL_LIVE,
} from '../src/analyzers/flags.js';
import { INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { patternsOf } from '../src/ui/patternDraw.js';

/*
 * The flag engine (src/analyzers/flags.js): a bull flag (a bear flag: its mirror) found from a
 * pole and a small channel leaning against it, its life one close at a time, what the engine reads,
 * the running candle's developing reading, and no repaint. On made-up candles and on real BTCUSDT M5
 * candles (Binance's public archive, saved in mockups/doubles/data: the app never downloads them).
 */

const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);
const bar = (i, x, up) => ({ t: T0 + i * M5, o: up ? x - 3 : x + 3, h: x + 10, l: x - 10, c: up ? x + 3 : x - 3 });
function next(C, c, w = 5) {
  const p = C.at(-1);
  C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + w, l: Math.min(p.c, c) - w, c });
  return C;
}
/**
 * The bull flag of these tests: 30 flat candles at 1000 (an ATR of exactly 20), a pole of five
 * candles to a high of 1110 (index 34; its foot the low 990 at 29, its length 120), then a flag: a
 * second high of 1100 at 39. The upper edge falls 2 a candle from 1110; the lower edge is 38 under it.
 */
function flagBase() {
  const m = [];
  for (let i = 0; i < 30; i++) m.push(1000);
  m.push(1020, 1040, 1060, 1080, 1100, 1092, 1082, 1076, 1084, 1090, 1080, 1072);
  return m.map((x, i) => bar(i, x, i === 0 || x >= m[i - 1]));
}
function withTail(closes) {
  const C = flagBase();
  for (const c of closes) next(C, c);
  return C;
}
const FOOT = 29, P1 = 34, P2 = 39, BORN = 41;
const up = (i) => 1110 - 2 * (i - P1), low = (i) => up(i) - 38;
/** Every way its life can go, from its birth (41) on, and how it ends. */
const LIFE = {
  armed: { tail: [1075, 1078, 1074], st: 'armed', why: null, ci: null, end: null },
  confirmed: { tail: [1080, 1088, 1100], st: 'confirmed', why: null, ci: 44, end: null }, // a close a quarter ATR over the edge (1090)
  twoCloses: { tail: [1080, 1094, 1093], st: 'confirmed', why: null, ci: 44, end: null }, // two closes over it, neither a quarter ATR
  hit: { tail: [1080, 1088, 1100, 1140, 1180, 1205], st: 'done', why: 'hit', ci: 44, end: 47 }, // the move (1090 + 120) reached
  stall: { tail: [1080, 1088, 1100, ...Array.from({ length: 24 }, (_, k) => (k % 2 ? 1110 : 1120))], st: 'done', why: 'stall', ci: 44, end: 68 },
  back: { tail: [1080, 1088, 1100, 1095, 1084], st: 'failed', why: 'back', ci: 44, end: 46 }, // a close back at the upper edge (1086)
  deep: { tail: [1060, 1052], st: 'void', why: 'deep', ci: null, end: 43 }, // a close under the lower edge (1054)
  time: { tail: [1075, 1072, 1078, 1070, 1074, 1068, 1072, 1066, 1070, 1064], st: 'void', why: 'time', ci: null, end: BORN + FL_ARM },
};
const ID = `U${T0 + P1 * M5}-${T0 + P2 * M5}`;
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
    if (i % 12 === 0) drift = (rnd() - 0.5) * 60;
    const o = p;
    p += drift + (rnd() - 0.5) * 80;
    out.push({ t: T0 + i * M5, o, h: Math.max(o, p) + rnd() * 30, l: Math.min(o, p) - rnd() * 30, c: p });
  }
  return out;
}
const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5
  .map(([t, o, h, l, c]) => ({ t, o, h, l, c }));

test('the rules\' numbers: every limit in ATR or candles, the swings of the I structure', () => {
  assert.equal(FL_PIVOT, INTERNAL_PIVOT);
  assert.equal(FL_ATR, 14);
  assert.deepEqual({ len: [...FL_POLE.len], atr: FL_POLE.atr }, { len: [3, 10], atr: 2.5 });
  assert.deepEqual([...FL_LEN], [5, 15]);
  assert.deepEqual([FL_BACK, FL_DIP, FL_TOUCH, FL_ARM, FL_RUN, FL_HOLD], [0.5, 0.5, 0.1, 10, 24, 0.1]);
  assert.deepEqual({ ...FL_CONFIRM }, { atr: 0.25, closes: 2 });
  assert.deepEqual({ ...FL_KEEP }, { void: 3, end: 6 });
  assert.equal(FL_MIN_CANDLES, FL_ATR + FL_POLE.len[0] + FL_LEN[0] + 2 * FL_PIVOT);
  assert.deepEqual([...FL_STATES], ['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
  assert.deepEqual([...FL_WHY], ['deep', 'time', 'back', 'hit', 'stall']);
  assert.deepEqual([...FL_LIVE], ['break', 'deep', 'back', 'hit']);
  for (const x of [FL_POLE, FL_POLE.len, FL_LEN, FL_CONFIRM, FL_KEEP, FL_STATES, FL_WHY, FL_LIVE]) assert.ok(Object.isFrozen(x));
});

test('a clean bull flag: its pole, its two highs, its channel, the ATR of the pole\'s foot, born two candles after its second high', () => {
  const C = withTail(LIFE.armed.tail), H = flagHistory(C), a = atrSeries(C, FL_ATR);
  assert.equal(H.pats.length, 1);
  const P = H.pats[0];
  assert.deepEqual(P, {
    id: ID, s: 1, fi: FOOT, fp: 990, ti: P1, tp1: 1110, bi: P2, bp: 1100, w: 38, L: 120, a: 20, np: null, tp: null,
    born: BORN, st: 'armed', why: null, ci: null, end: null,
  });
  assert.equal(P.a, a[FOOT], 'the ATR at the pole\'s foot, kept');
  assert.equal(H.atr, a.at(-1));
  allFinite(H);
  const R = flagReading(H), last = C.length - 1;
  assert.deepEqual(R, {
    t: C.at(-1).t, a: Math.round(H.atr * 100) / 100,
    pat: { kind: 'flag', id: ID, s: 1, st: 'armed', why: null, f: last - FOOT, p1: last - P1, p2: last - P2, ci: null, end: null, fp: 990, p1p: 1110, p2p: 1100, w: 38, np: null, tp: null, live: null },
  });
  // one candle earlier its second high is not a known swing yet: no flag
  assert.equal(flagHistory(C.slice(0, BORN)).pats.length, 0);
});

test('its life on finished candles: armed, confirmed (a quarter ATR or two closes), done (the move reached, or stalled), failed (back at the edge), void (under the lower edge, out of time)', () => {
  for (const [name, L] of Object.entries(LIFE)) {
    const C = withTail(L.tail), P = flagHistory(C, { all: true }).pats.find((p) => p.id === ID);
    assert.ok(P, name);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [L.st, L.why, L.ci, L.end], name);
    if (P.ci != null) assert.deepEqual([P.np, P.tp], [up(P.ci), up(P.ci) + 120], `${name}: the break on the upper edge, the move a pole's length beyond`);
    let was = -1;
    for (let e = BORN + 1; e <= C.length; e++) {
      const Q = flagHistory(C.slice(0, e), { all: true }).pats.find((p) => p.id === ID);
      assert.ok(Q, `${name} at ${e}`);
      assert.deepEqual([Q.fi, Q.ti, Q.bi, Q.fp, Q.tp1, Q.bp, Q.w, Q.L, Q.a, Q.born], [P.fi, P.ti, P.bi, P.fp, P.tp1, P.bp, P.w, P.L, P.a, P.born]);
      const rank = { armed: 0, confirmed: 1, void: 2, failed: 2, done: 2 }[Q.st];
      assert.ok(rank >= was, `${name}: ${Q.st} at ${e}`);
      was = rank;
    }
  }
  assert.equal(LIFE.stall.end - LIFE.stall.ci, FL_RUN);
  assert.ok(LIFE.deep.tail.at(-1) < low(LIFE.deep.end) && LIFE.back.tail.at(-1) <= up(LIFE.back.end));
});

test('a bear flag: the same rules mirrored, every way its life can go', () => {
  for (const [name, L] of Object.entries(LIFE)) {
    const P = flagHistory(flip(withTail(L.tail)), { all: true }).pats.find((p) => p.id === `D${T0 + P1 * M5}-${T0 + P2 * M5}`);
    assert.ok(P, name);
    assert.deepEqual([P.s, P.fp, P.tp1, P.bp, P.w, P.L, P.a], [-1, 1010, 890, 900, 38, 120, 20], name);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [L.st, L.why, L.ci, L.end], name);
    if (P.ci != null) assert.deepEqual([P.np, P.tp], [2000 - up(P.ci), 2000 - up(P.ci) - 120], name);
  }
});

test('a finished flag stays a few candles (void 3, failed or done 6), then it is gone', () => {
  for (const [name, keep] of [['deep', FL_KEEP.void], ['back', FL_KEEP.end], ['hit', FL_KEEP.end]]) {
    const L = LIFE[name], C = withTail(L.tail);
    for (let k = 0; k <= keep + 1; k++) next(C, C.at(-1).c + (k % 2 ? 2 : -2), 1);
    for (let e = L.end + 1; e <= C.length; e++) {
      const H = flagHistory(C.slice(0, e)), last = e - 1;
      assert.equal(H.pats.some((p) => p.id === ID), last - L.end <= keep, `${name} at ${last}`);
    }
  }
});

test('no flag where there is none: too few candles, a flat market, a short pole, a swing over the pole, too deep, too long', () => {
  assert.deepEqual(flagHistory([]).pats, []);
  assert.equal(flagHistory(undefined).n, 0);
  assert.deepEqual(flagHistory(withTail(LIFE.armed.tail).slice(0, FL_MIN_CANDLES - 1)).pats, []);
  const flat = Array.from({ length: 200 }, (_, i) => bar(i, 1000, i % 2 === 0));
  assert.deepEqual(flagHistory(flat).pats, []);
  assert.equal(flagReading(flagHistory(flat)).pat, null);
  const count = (C) => flagHistory(C, { all: true }).pats.length;
  // a pole of 2.4 ATR (48.5 for an ATR of 20): the same flag drawn at 0.35 of its size from 1000 on
  const short = withTail(LIFE.armed.tail).map((b, i) => {
    if (i < 30) return b;
    const f = (x) => 1000 + (x - 1000) * 0.35;
    return { t: b.t, o: f(b.o), h: f(b.h), l: f(b.l), c: f(b.c) };
  });
  assert.equal(count(short), 0);
  assert.equal(count(withTail(LIFE.armed.tail).map((b, i) => (i < 30 ? b : { t: b.t, o: 1000 + (b.o - 1000) * 0.45, h: 1000 + (b.h - 1000) * 0.45, l: 1000 + (b.l - 1000) * 0.45, c: 1000 + (b.c - 1000) * 0.45 }))), 1, 'at 0.45 (a pole of 2.5 ATR) it is a flag');
  // a swing high over the pole's top between its top and the second high: the leg went on
  const over = flagBase();
  over[37] = { ...over[37], h: 1112 };
  for (const c of LIFE.armed.tail) next(over, c);
  assert.ok(!flagHistory(over, { all: true }).pats.some((p) => p.ti === P1));
  // too deep: a low more than half the pole (60) under its top
  const deep = flagBase();
  deep[37] = { ...deep[37], l: 1045 };
  for (const c of LIFE.armed.tail) next(deep, c);
  assert.equal(count(deep), 0);
  // too long: the flag's second high 16 candles after the pole's top
  const m = [];
  for (let i = 0; i < 30; i++) m.push(1000);
  m.push(1020, 1040, 1060, 1080, 1100);
  for (let k = 1; k <= 14; k++) m.push(1100 - 2 * k - (k % 2 ? 6 : 0));
  m.push(1078, 1090, 1080, 1070, 1068);
  const long = m.map((x, i) => bar(i, x, i === 0 || x >= m[i - 1]));
  assert.ok(!flagHistory(long, { all: true }).pats.some((p) => p.born - p.ti > FL_LEN[1]));
});

test('bad candles are left out; a gap in time is read as the candles given; every number stays finite', () => {
  const C = withTail(LIFE.confirmed.tail);
  const dirty = [...C.slice(0, 10), { t: 1, o: NaN, h: 1, l: 1, c: 1 }, null, 7, { t: 2, o: 1 }, ...C.slice(10)];
  assert.deepEqual(flagHistory(dirty), flagHistory(C));
  const gap = C.map((b, i) => (i >= 20 ? { ...b, t: b.t + 3600_000 } : b));
  const P = flagHistory(gap).pats[0];
  assert.deepEqual([P.ti, P.bi, P.st, P.ci], [P1, P2, 'confirmed', 44]);
  allFinite(flagHistory(gap));
  const H = flagHistory(C);
  assert.deepEqual(flagReading(H, { h: 1, l: NaN, c: 1 }), flagReading(H));
  assert.equal(flagReading(null), null);
  assert.equal(flagReading({ pats: [], atr: null, n: 5 }), null);
});

test('what the engine reads: a confirmed flag first, then an armed one, then a flag forming now, then one that just finished; an armed bull flag and an armed bear flag at once: neither armed one', () => {
  const H = flagHistory(withTail(LIFE.armed.tail));
  const P = H.pats[0];
  const mk = (o) => ({ ...P, ...o });
  const read = (pats) => flagReading({ ...H, pats, open: [null, null] }).pat?.id ?? null;
  const armed = mk({ id: 'A' }), conf = mk({ id: 'C', st: 'confirmed', ci: 44, np: 1090, tp: 1210 }), done = mk({ id: 'D', st: 'done', why: 'hit', ci: 43, end: 44, np: 1090, tp: 1210 });
  assert.equal(read([armed, conf, done]), 'C');
  assert.equal(read([armed, done]), 'A');
  assert.equal(read([done]), 'D');
  assert.equal(read([done, mk({ id: 'E', st: 'void', why: 'deep', end: 43 })]), 'D', 'the newest finished one');
  const bear = mk({ id: 'B', s: -1 });
  assert.equal(read([armed, bear]), null, 'boxed');
  assert.equal(read([armed, bear, done]), 'D');
  assert.equal(read([armed, bear, conf]), 'C');
  assert.equal(read([]), null);
});

test('the running candle: developing marks only, held until price is clearly back; the flag never changes inside a candle', () => {
  const H = flagHistory(withTail(LIFE.armed.tail)), last = H.n - 1, hold = FL_HOLD * 20;
  const live = (c, prev, h = c + 2, l = c - 2) => flagReading(H, { h, l, c }, prev ? { pat: { id: ID, live: prev } } : null).pat.live;
  assert.equal(live(1075), null);
  assert.equal(live(up(last + 1) + 1), 'break', 'closing over the upper edge now');
  assert.equal(live(up(last + 1) - hold + 1, 'break'), 'break', 'held');
  assert.equal(live(up(last + 1) - hold - 1, 'break'), null);
  assert.equal(live(low(last + 1) - 1), 'deep', 'closing under the lower edge now');
  assert.equal(live(low(last + 1) + hold - 1, 'deep'), 'deep');
  const Hc = flagHistory(withTail(LIFE.confirmed.tail)), lc = Hc.n - 1;
  const cl = (c, prev, h = c + 2) => flagReading(Hc, { h, l: c - 2, c }, prev ? { pat: { id: ID, live: prev } } : null).pat.live;
  assert.equal(cl(1100), null);
  assert.equal(cl(up(lc + 1)), 'back', 'back at the upper edge now: as a close it would fail the flag');
  assert.equal(cl(up(lc + 1) + hold - 1, 'back'), 'back');
  assert.equal(cl(up(lc + 1) + hold + 1, 'back'), null);
  assert.equal(cl(1200, null, 1210), 'hit');
  const strip = (r) => { const { live: x, ...p } = r.pat; return p; };
  assert.deepEqual(strip(flagReading(H, { h: 1100, l: 1080, c: 1095 })), strip(flagReading(H, { h: 1060, l: 1040, c: 1045 })));
});

test('a flag forming now: its second high pending (a recent candle, or the running one), never kept; none once price is over the pole or too deep', () => {
  const C = flagBase().slice(0, P2 + 1), H = flagHistory(C), last = C.length - 1;
  assert.deepEqual(H.pats, []);
  const O = H.open[0];
  assert.ok(O && H.open[1] == null);
  assert.deepEqual([O.id, O.ti, O.fi, O.tp1, O.L, O.a, O.pend], [`U${T0 + P1 * M5}-?`, P1, FOOT, 1110, 120, 20, { i: P2, p: 1100 }]);
  const dev = (h, l, c) => flagReading(H, { h, l, c }).pat;
  assert.deepEqual(dev(1095, 1080, 1085), {
    kind: 'flag', id: O.id, s: 1, st: 'dev', why: null, f: last - FOOT, p1: last - P1, p2: 0, ci: null, end: null, fp: 990, p1p: 1110, p2p: 1100, w: 38, np: null, tp: null, live: null,
  });
  const run = dev(1105, 1090, 1100);
  assert.deepEqual([run.p2, run.p2p, run.w], [-1, 1105, 41.5], 'the running candle as the second high');
  assert.equal(dev(1115, 1090, 1110), null, 'over the pole: no flag');
  assert.equal(dev(1060, 1045, 1050), null, 'more than half the pole given back: no flag');
  assert.equal(flagReading(H).pat, null);
});

test('no repaint on real data: at every close, reading the newest 999 finished candles as the app does, every flag is the very one of a single long run; every reading is whole', () => {
  const full = flagHistory(REAL, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  const KEPT = 999;
  let checks = 0, shown = 0;
  const states = new Set();
  for (let e = KEPT; e <= REAL.length; e++) {
    const off = e - KEPT, last = e - 1, H = flagHistory(REAL.slice(off, e));
    for (const p of H.pats) {
      if (p.fi < 60) continue;
      const f = byId.get(p.id);
      assert.ok(f, `${p.id} at ${last}: not in the long run`);
      const s = asOf(f, last), sh = (i) => (i == null ? null : i + off);
      assert.deepEqual(
        [sh(p.fi), sh(p.ti), sh(p.bi), sh(p.born), p.fp, p.tp1, p.bp, p.w, p.L, p.a, p.st, p.why, sh(p.ci), sh(p.end)],
        [f.fi, f.ti, f.bi, f.born, f.fp, f.tp1, f.bp, f.w, f.L, f.a, s.st, s.why, s.ci, s.end], `${p.id} at ${last}`);
      if (s.ci != null) assert.deepEqual([p.np, p.tp], [f.np, f.tp]);
      checks++;
    }
    const run = REAL[e];
    const R = flagReading(H, run ? { h: run.h, l: run.l, c: run.c } : null), D = patternsOf(R);
    assert.ok(R && D, `a reading at ${last}`);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) { shown++; states.add(R.pat.st); }
  }
  assert.ok(checks >= 300, `${checks} comparisons`);
  assert.ok(shown >= 300, `${shown} closes with a flag read`);
  for (const st of FL_STATES) assert.ok(states.has(st), `${st} read at some close`);
});

test('no repaint on a long random walk: close by close from its first candle, a flag never moves and is never taken back', () => {
  const C = walk(1500, 3);
  const full = flagHistory(C, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  assert.ok(full.pats.length >= 5, `${full.pats.length} flags`);
  let checks = 0;
  for (let e = FL_MIN_CANDLES; e <= C.length; e++) {
    const H = flagHistory(C.slice(0, e)), last = e - 1;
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
      const s = asOf(f, last), keep = s.end == null || last - s.end <= (s.st === 'void' ? FL_KEEP.void : FL_KEEP.end);
      assert.equal(H.pats.some((p) => p.id === f.id), keep, `${f.id} at ${last}`);
    }
  }
  assert.ok(checks >= 100, `${checks} comparisons`);
});

test('real BTCUSDT M5: every flag keeps every rule, both kinds and the endings occur', () => {
  const H = flagHistory(REAL, { all: true }), a = atrSeries(REAL, FL_ATR), k = FL_PIVOT;
  assert.ok(H.pats.length >= 20, `${H.pats.length} flags`);
  const ext = (b, s) => (s > 0 ? b.h : -b.l), opp = (b, s) => (s > 0 ? b.l : -b.h);
  for (const P of H.pats) {
    const s = P.s, v = (x) => s * x;
    for (const j of [P.ti, P.bi]) {
      for (let d = 1; d <= k; d++) assert.ok(ext(REAL[j], s) > ext(REAL[j - d], s) && ext(REAL[j], s) >= ext(REAL[j + d], s), `${P.id}: a swing at ${j}`);
    }
    // the pole
    assert.ok(P.ti - P.fi >= FL_POLE.len[0] && P.ti - P.fi <= FL_POLE.len[1], `${P.id}: pole length`);
    for (let m = P.ti - FL_POLE.len[1]; m < P.ti; m++) assert.ok(opp(REAL[m], s) >= v(P.fp), `${P.id}: the foot is the lowest`);
    for (let m = P.fi; m < P.ti; m++) assert.ok(ext(REAL[m], s) <= v(P.tp1), `${P.id}: the top is the highest`);
    assert.equal(P.a, a[P.fi]);
    assert.ok(Math.abs(P.L - (v(P.tp1) - v(P.fp))) < 1e-6 && P.L >= FL_POLE.atr * P.a - 1e-9, `${P.id}: a strong pole`);
    // the flag
    assert.ok(P.born - P.ti >= FL_LEN[0] && P.born - P.ti <= FL_LEN[1] && P.bi - P.ti >= 3 && P.born === P.bi + k, `${P.id}: size`);
    const kk = (v(P.bp) - v(P.tp1)) / (P.bi - P.ti), edge = (m) => v(P.tp1) + kk * (m - P.ti);
    assert.ok(kk < 0, `${P.id}: leans back`);
    let lowest = Infinity;
    for (let m = P.ti + 1; m <= P.born; m++) {
      assert.ok(ext(REAL[m], s) <= v(P.tp1), `${P.id}: nothing over the pole`);
      if (m < P.bi) assert.ok(ext(REAL[m], s) <= edge(m) + FL_TOUCH * P.a + 1e-9, `${P.id}: under the upper edge`);
      assert.ok(opp(REAL[m], s) >= edge(m) - P.w - 1e-6, `${P.id}: over the lower edge`);
      lowest = Math.min(lowest, opp(REAL[m], s));
    }
    const give = v(P.tp1) - lowest;
    assert.ok(give >= FL_DIP * P.a - 1e-9 && give <= FL_BACK * P.L + 1e-9 && P.w >= FL_DIP * P.a - 1e-9, `${P.id}: a pause`);
    assert.ok(-kk * (P.born - P.ti) <= FL_BACK * P.L + 1e-9, `${P.id}: the edge falls little`);
    if (P.ci != null) assert.ok(Math.abs(v(P.np) - edge(P.ci)) < 1e-6 && Math.abs(v(P.tp) - v(P.np) - P.L) < 1e-6, `${P.id}: break and move`);
  }
  const kinds = new Set(H.pats.map((p) => p.s)), ends = new Set(H.pats.map((p) => p.why));
  assert.deepEqual([...kinds].sort(), [-1, 1]);
  for (const why of ['deep', 'time', 'back', 'hit']) assert.ok(ends.has(why), why);
});
