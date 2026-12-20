import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  engulfHistory, engulfReading, EG_ATR, EG_BODY, EG_PREV, EG_OPEN, EG_LEG, EG_LOW, EG_KEEP, EG_MIN_CANDLES, EG_STATES,
} from '../src/analyzers/engulfing.js';
import { atrSeries } from '../src/analyzers/range.js';
import { engulfOf } from '../src/ui/engulfDraw.js';

/*
 * The engulfing engine (src/analyzers/engulfing.js): a candle whose body swallows the one before,
 * against a leg, at its end; found on finished candles only, 'fresh' then maybe 'failed', kept a few
 * candles, at most one read (the newest), never repainted. On made-up candles and on real BTCUSDT M5
 * candles (Binance's public archive, saved in mockups/doubles/data: the app never downloads them).
 */

const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);
const bar = (i, x, up) => ({ t: T0 + i * M5, o: up ? x - 3 : x + 3, h: x + 10, l: x - 10, c: up ? x + 3 : x - 3 });
/**
 * The bullish engulfing of these tests: 30 flat candles at 1000 (an ATR of about 20), a fall of four
 * candles, a falling candle (index 34: 950 → 940, low 935) and the engulfing one (35: 940 → 962, high
 * 965). `fix` changes the two candles before they are made.
 */
function egBase(fix = {}) {
  const m = [];
  for (let i = 0; i < 30; i++) m.push(1000);
  m.push(990, 975, 960, 948);
  const C = m.map((x, i) => bar(i, x, i < 30 ? i % 2 === 0 : false));
  C.push({ t: T0 + 34 * M5, o: 950, h: 953, l: 935, c: 940, ...fix.p });
  C.push({ t: T0 + 35 * M5, o: 940, h: 965, l: 937, c: 962, ...fix.b });
  return C;
}
function then(C, closes) {
  for (const c of closes) {
    const p = C.at(-1);
    C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + 2, l: Math.min(p.c, c) - 2, c });
  }
  return C;
}
const EI = 35, ID = `E+${T0 + EI * M5}`;
const flip = (C, at = 2000) => C.map((b) => ({ t: b.t, o: at - b.o, h: at - b.l, l: at - b.h, c: at - b.c }));
function walk(n, seed = 5) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out = [];
  let p = 100_000, drift = 0;
  for (let i = 0; i < n; i++) {
    if (i % 10 === 0) drift = (rnd() - 0.5) * 60;
    const o = p;
    p += drift + (rnd() - 0.5) * 90;
    out.push({ t: T0 + i * M5, o, h: Math.max(o, p) + rnd() * 30, l: Math.min(o, p) - rnd() * 30, c: p });
  }
  return out;
}
const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5
  .map(([t, o, h, l, c]) => ({ t, o, h, l, c }));

test('the rules\' numbers: every limit in ATR or candles', () => {
  assert.deepEqual([EG_ATR, EG_BODY, EG_PREV, EG_OPEN, EG_LOW], [14, 0.8, 0.15, 0.05, 12]);
  assert.deepEqual({ ...EG_LEG }, { candles: 6, atr: 2 });
  assert.deepEqual({ ...EG_KEEP }, { fresh: 12, failed: 3 });
  assert.equal(EG_MIN_CANDLES, EG_ATR + EG_LEG.candles + 2);
  assert.deepEqual([...EG_STATES], ['fresh', 'failed']);
  for (const x of [EG_LEG, EG_KEEP, EG_STATES]) assert.ok(Object.isFrozen(x));
});

test('a clean bullish engulfing: its candle, the two candles\' high and low, the ATR of the candle before; a bearish one: the mirror', () => {
  const C = egBase(), H = engulfHistory(C), a = atrSeries(C, EG_ATR);
  assert.deepEqual(H, { t: C.at(-1).t, n: C.length, atr: a.at(-1), pats: [{ id: ID, s: 1, i: EI, hi: 965, lo: 935, a: a[EI - 1], st: 'fresh', end: null }] });
  assert.deepEqual(engulfReading(H), { t: C.at(-1).t, a: Math.round(a.at(-1) * 100) / 100, pat: { id: ID, s: 1, st: 'fresh', at: 0, end: null, hi: 965, lo: 935 } });
  // one candle earlier it is not there (the running candle is never read)
  assert.deepEqual(engulfHistory(C.slice(0, -1)).pats, []);
  const B = engulfHistory(flip(C));
  assert.deepEqual(B.pats, [{ id: `E-${T0 + EI * M5}`, s: -1, i: EI, hi: 1065, lo: 1035, a: a[EI - 1], st: 'fresh', end: null }]);
  assert.deepEqual(engulfHistory(C, { all: true }).pats[0].t, T0 + EI * M5);
});

test('each rule, one at a time: a doji before, a small body, a gap up, no leg, not the lowest low', () => {
  const none = (C) => assert.deepEqual(engulfHistory(C).pats, []);
  const a = atrSeries(egBase(), EG_ATR)[EI - 1];
  none(egBase({ p: { o: 942, c: 940 } })); // the body before: 2, under EG_PREV ATR
  none(egBase({ b: { c: 940 + EG_BODY * a - 1, h: 965 } })); // the engulfing body under EG_BODY ATR
  assert.equal(engulfHistory(egBase({ b: { c: 940 + EG_BODY * a + 11 } })).pats.length, 1);
  none(egBase({ b: { o: 940 + EG_OPEN * a + 1 } })); // it opens more than EG_OPEN ATR over the last close
  assert.equal(engulfHistory(egBase({ b: { o: 939 } })).pats.length, 1, 'opening a little lower is fine');
  // no leg: the same two candles straight after the flat candles
  const flat = Array.from({ length: 30 }, (_, i) => bar(i, 1000, i % 2 === 0));
  flat.push({ t: T0 + 30 * M5, o: 1000, h: 1003, l: 985, c: 990 }, { t: T0 + 31 * M5, o: 990, h: 1015, l: 987, c: 1012 });
  none(flat);
  // a lower low among the last EG_LOW candles
  const C = egBase();
  C[EI - EG_LOW + 2] = { ...C[EI - EG_LOW + 2], l: 930 };
  none(C);
  const D = egBase();
  D[EI - EG_LOW] = { ...D[EI - EG_LOW], l: 930 };
  assert.equal(engulfHistory(D).pats.length, 1, 'older than EG_LOW candles: not looked at');
});

test('its life: fresh from its close, failed at a close under its low, kept 12 candles (a failed one 3 after it failed), never checked after', () => {
  const C = then(egBase(), [960, 950, 945, 932, 940, 945, 950, 955, 950, 945, 950, 955, 958, 960]);
  for (let e = EI + 1; e <= C.length; e++) {
    const H = engulfHistory(C.slice(0, e)), last = e - 1, P = H.pats.find((p) => p.id === ID);
    const R = engulfReading(H);
    if (last - EI > EG_KEEP.fresh) { assert.equal(P, undefined, `gone at ${last}`); assert.equal(R.pat, null); continue; }
    assert.ok(P, `kept at ${last}`);
    assert.deepEqual([P.st, P.end], last >= 39 ? ['failed', 39] : ['fresh', null], `${last}`);
    const shown = last < 39 || last - 39 <= EG_KEEP.failed;
    assert.equal(R.pat?.id ?? null, shown ? ID : null, `shown at ${last}`);
    if (shown) assert.deepEqual([R.pat.at, R.pat.end], [last - EI, last >= 39 ? last - 39 : null]);
  }
  // a close under its low after its 12 candles: it is not failed (it is gone)
  const L = then(egBase(), [960, 962, 965, 968, 970, 966, 964, 962, 960, 958, 956, 954, 952, 930]);
  assert.equal(engulfHistory(L, { all: true }).pats.find((p) => p.id === ID).st, 'fresh');
});

test('at most one read: the newest; when it is gone an older one never comes back', () => {
  const H = engulfHistory(egBase());
  const P = H.pats[0];
  const read = (pats, n = H.n) => engulfReading({ ...H, n, pats })?.pat?.id ?? null;
  const older = { ...P, id: 'old', i: EI - 3 }, newer = { ...P, id: 'new', s: -1, i: EI - 1 };
  assert.equal(read([older, newer]), 'new');
  assert.equal(read([newer, older]), 'new');
  const failed = { ...newer, st: 'failed', end: EI };
  assert.equal(read([older, failed], EI + 1 + EG_KEEP.failed), 'new');
  assert.equal(read([older, failed], EI + 2 + EG_KEEP.failed), null, 'the newest is done: nothing, not the older one');
  assert.equal(read([]), null);
});

test('nothing where there is none: too few candles, a flat market; bad candles left out; every number finite', () => {
  assert.deepEqual(engulfHistory([]).pats, []);
  assert.equal(engulfHistory(null).n, 0);
  assert.deepEqual(engulfHistory(egBase().slice(0, EG_MIN_CANDLES - 1)).pats, []);
  const flat = Array.from({ length: 300 }, (_, i) => bar(i, 1000, i % 2 === 0));
  assert.deepEqual(engulfHistory(flat).pats, []);
  assert.equal(engulfReading(engulfHistory(flat)).pat, null);
  const C = egBase();
  const dirty = [...C.slice(0, 5), { t: 1, o: 1, h: Infinity, l: 1, c: 1 }, undefined, 'x', ...C.slice(5)];
  assert.deepEqual(engulfHistory(dirty), engulfHistory(C));
  assert.equal(engulfReading(null), null);
  assert.equal(engulfReading({ pats: [], atr: NaN, n: 3 }), null);
  JSON.stringify(engulfHistory(REAL), (k, v) => { if (typeof v === 'number') assert.ok(Number.isFinite(v), k); return v; });
});

test('no repaint on real data: at every close, reading the newest 999 finished candles as the app does, every engulfing is the very one of a single long run; every reading is whole', () => {
  const full = engulfHistory(REAL, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  const KEPT = 999;
  let checks = 0, shown = 0;
  const states = new Set();
  for (let e = KEPT; e <= REAL.length; e++) {
    const off = e - KEPT, last = e - 1, H = engulfHistory(REAL.slice(off, e));
    for (const p of H.pats) {
      const f = byId.get(p.id);
      assert.ok(f, `${p.id} at ${last}: not in the long run`);
      const failed = f.end != null && f.end <= last;
      assert.deepEqual([p.s, p.i + off, p.hi, p.lo, p.a, p.st, p.end == null ? null : p.end + off], [f.s, f.i, f.hi, f.lo, f.a, failed ? 'failed' : 'fresh', failed ? f.end : null], `${p.id} at ${last}`);
      checks++;
    }
    for (const f of full.pats) if (f.i <= last && last - f.i <= EG_KEEP.fresh) assert.ok(H.pats.some((p) => p.id === f.id), `${f.id} kept at ${last}`);
    const R = engulfReading(H), D = engulfOf(R);
    assert.ok(R && D, `a reading at ${last}`);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) { shown++; states.add(R.pat.st); }
  }
  assert.ok(checks >= 500, `${checks} comparisons`);
  assert.ok(shown >= 500, `${shown} closes with an engulfing read`);
  for (const st of EG_STATES) assert.ok(states.has(st), `${st} read at some close`);
});

test('no repaint on a long random walk: close by close from its first candle, an engulfing never moves and is never taken back', () => {
  const C = walk(2000, 9);
  const full = engulfHistory(C, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  assert.ok(full.pats.length >= 5, `${full.pats.length} engulfings`);
  let checks = 0;
  for (let e = EG_MIN_CANDLES; e <= C.length; e++) {
    const H = engulfHistory(C.slice(0, e)), last = e - 1;
    for (const p of H.pats) {
      const { t, ...f } = byId.get(p.id);
      const failed = f.end != null && f.end <= last;
      assert.deepEqual(p, { ...f, st: failed ? 'failed' : 'fresh', end: failed ? f.end : null }, `${p.id} at ${last}`);
      checks++;
    }
    assert.equal(H.pats.length, full.pats.filter((f) => f.i <= last && last - f.i <= EG_KEEP.fresh).length, `${last}`);
  }
  assert.ok(checks >= 60, `${checks} comparisons`);
});

test('real BTCUSDT M5: every engulfing keeps every rule; both kinds and both states occur', () => {
  const H = engulfHistory(REAL, { all: true }), a = atrSeries(REAL, EG_ATR);
  assert.ok(H.pats.length >= 50, `${H.pats.length} engulfings`);
  for (const P of H.pats) {
    const s = P.s, p = REAL[P.i - 1], b = REAL[P.i], v = (x) => s * x;
    assert.equal(P.a, a[P.i - 1]);
    assert.ok(v(p.c - p.o) <= -EG_PREV * P.a && v(b.c - b.o) >= EG_BODY * P.a && Math.abs(b.c - b.o) > Math.abs(p.c - p.o), `${P.id}: bodies`);
    assert.ok(v(b.c) > v(p.o) && v(b.o) <= v(p.c) + EG_OPEN * P.a, `${P.id}: engulfs`);
    assert.deepEqual([P.hi, P.lo], [Math.max(p.h, b.h), Math.min(p.l, b.l)]);
    const end = s > 0 ? P.lo : P.hi;
    let high = -Infinity;
    for (let m = P.i - 1 - EG_LEG.candles; m <= P.i - 2; m++) high = Math.max(high, s > 0 ? REAL[m].h : -REAL[m].l);
    assert.ok(high - v(end) >= EG_LEG.atr * P.a - 1e-9, `${P.id}: a leg`);
    for (let m = P.i - EG_LOW + 1; m <= P.i; m++) assert.ok(v(s > 0 ? REAL[m].l : REAL[m].h) >= v(end), `${P.id}: at its end`);
    if (P.end != null) {
      assert.ok(P.end > P.i && P.end - P.i <= EG_KEEP.fresh && v(REAL[P.end].c) < v(end), `${P.id}: failed`);
      for (let m = P.i + 1; m < P.end; m++) assert.ok(v(REAL[m].c) >= v(end));
    }
  }
  assert.deepEqual([...new Set(H.pats.map((p) => p.s))].sort(), [-1, 1]);
  assert.deepEqual([...new Set(H.pats.map((p) => p.st))].sort(), ['failed', 'fresh']);
});
