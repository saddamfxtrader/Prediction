import test from 'node:test';
import assert from 'node:assert/strict';
import * as PN from '../src/analyzers/pennants.js';
import { INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { patternsOf } from '../src/ui/patternDraw.js';
import { M5, T0, PEN, pennant, penUp, penLo, tailed, next, flip, walk, asOf, allFinite, REAL } from './patternScenes.js';

/*
 * The pennant engine (src/analyzers/pennants.js): the pole and the small triangle after it, its life one close at a time, what the engine reads, the running
 * candle's developing reading, and no repaint. On made-up candles (tests/patternScenes.js) and on real BTCUSDT M5 candles.
 */
const { pennantHistory, pennantReading } = PN, ID = `U${T0 + PEN.top * M5}-${T0 + PEN.end * M5}`, L = 120;
const find = (C, id = ID) => pennantHistory(C, { all: true }).pats.find((P) => P.id === id);
const edge = (p1, i1, p2, i2) => (i) => p1 + ((p2 - p1) * (i - i1)) / (i2 - i1), upOf = (P) => edge(P.tp1, P.ti, P.bp, P.bi), loOf = (P) => edge(P.dp, P.di, P.ep, P.ei);

test('the rules\' numbers: every limit in ATR, candles or shares of the pole, the swings of the I structure', () => {
  assert.deepEqual([PN.PN_ATR, PN.PN_PIVOT, PN.PN_BACK, PN.PN_DIP, PN.PN_MOVE, PN.PN_TOUCH, PN.PN_ARM, PN.PN_RUN, PN.PN_HOLD], [14, INTERNAL_PIVOT, 0.5, 0.5, 0.1, 0.2, 10, 24, 0.1]);
  assert.deepEqual([[...PN.PN_POLE.len], PN.PN_POLE.atr, [...PN.PN_LEN], [...PN.PN_CLOSE], { ...PN.PN_CONFIRM }, { ...PN.PN_KEEP }], [[3, 10], 2.5, [7, 20], [0.3, 0.9], { atr: 0.25, closes: 2 }, { void: 3, end: 6 }]);
  assert.deepEqual([[...PN.PN_STATES], [...PN.PN_WHY], [...PN.PN_LIVE]], [['dev', 'armed', 'confirmed', 'void', 'failed', 'done'], ['deep', 'time', 'back', 'hit', 'stall'], ['break', 'deep', 'back', 'hit']]);
  for (const x of [PN.PN_POLE, PN.PN_POLE.len, PN.PN_LEN, PN.PN_CLOSE, PN.PN_CONFIRM, PN.PN_KEEP, PN.PN_STATES, PN.PN_WHY, PN.PN_LIVE]) assert.ok(Object.isFrozen(x));
});

test('a clean bull pennant: its pole, its two edges through its swings, its tip, born two candles after its last touch; the bear one is its mirror', () => {
  const C = pennant(), H = pennantHistory(C), P = H.pats[0];
  assert.equal(H.pats.length, 1);
  assert.deepEqual([P.id, P.s, P.fi, P.fp, P.ti, P.tp1, P.bi, P.bp, P.di, P.dp, P.ei, P.ep, P.x, P.born, P.tip, P.w, P.L, P.a, P.st, P.why, P.ci, P.end, P.np, P.tp], [ID, 1, 29, 990, 34, 1110, 42, 1094, 38, 1060, 46, 1068, 46, 48, 52, 42, L, 20, 'armed', null, null, null, null, null]);
  assert.deepEqual(pennantHistory(C.slice(0, 48)).pats, [], 'one candle earlier its last touch is no known swing');
  const R = pennantReading(H);
  assert.deepEqual(R.pat, { kind: 'pen', id: ID, s: 1, st: 'armed', why: null, f: 19, p1: 14, p2: 6, d: 10, e: 2, x: 2, ci: null, end: null, tip: -4, fp: 990, p1p: 1110, p2p: 1094, dp: 1060, ep: 1068, np: null, tp: null, live: null });
  assert.deepEqual(patternsOf(R).pat, R.pat, 'the picture takes it whole');
  assert.ok(allFinite(H));
  for (const tail of [[], [penUp(49) + 8], [penLo(49) - 2]]) {
    const A = pennantHistory(tailed(pennant(), tail)).pats[0], B = pennantHistory(flip(tailed(pennant(), tail))).pats[0], m = (x) => (x == null ? null : 2000 - x);
    assert.deepEqual([B.id, B.s, B.fp, B.tp1, B.bp, B.dp, B.ep, B.st, B.why, B.ci, B.end, B.np, B.tp], [`D${ID.slice(1)}`, -1, m(A.fp), m(A.tp1), m(A.bp), m(A.dp), m(A.ep), A.st, A.why, A.ci, A.end, m(A.np), m(A.tp)]);
  }
});

test('its life on finished candles: confirmed (a quarter ATR, or two closes), done (its pole again, or stalled), failed (back inside), void (deep: the other way out; time: its tip reached)', () => {
  const inside = (i) => (penUp(Math.min(i, 52)) + penLo(Math.min(i, 52))) / 2;
  const LIFE = {
    armed: [[1077], 'armed', null, null, null], confirmed: [[1077, 1085], 'confirmed', null, 50, null], two: [[penUp(49) + 2, penUp(50) + 2], 'confirmed', null, 50, null], once: [[penUp(49) + 2, 1077], 'armed', null, null, null],
    deep: [[1077, penLo(50) - 6], 'void', 'deep', null, 50], back: [[1090, 1085, 1070], 'failed', 'back', 49, 51], hit: [[1090, 1150, 1210], 'done', 'hit', 49, 51],
    stall: [[1090, ...Array.from({ length: 24 }, (_, k) => (k % 2 ? 1096 : 1100))], 'done', 'stall', 49, 73], time: [[49, 50, 51, 52].map(inside), 'void', 'time', null, 52],
  };
  for (const [name, [tail, st, why, ci, end]] of Object.entries(LIFE)) {
    const C = tailed(pennant(), tail), P = find(C);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [st, why, ci, end], name);
    if (ci != null) assert.ok(Math.abs(P.np - penUp(ci)) < 1e-9 && Math.abs(P.tp - P.np - L) < 1e-9, `${name}: the break on its edge, the move its pole beyond`);
    for (let e = 50, was = 0; e <= C.length; e++) { // no repaint: a new candle only moves its state on
      const { st: x, why: y, ci: c, end: z, np, tp, ...now } = find(C.slice(0, e)), { st: a, why: b, ci: d, end: f, np: g, tp: h, ...then } = P, rank = { armed: 0, confirmed: 1, void: 2, failed: 2, done: 2 }[x];
      assert.deepEqual(now, then);
      assert.ok(rank >= was);
      was = rank;
    }
  }
  for (const [name, keep] of [['deep', PN.PN_KEEP.void], ['back', PN.PN_KEEP.end], ['hit', PN.PN_KEEP.end]]) { // shown a few candles more
    const C = tailed(pennant(), LIFE[name][0]), end = LIFE[name][4];
    for (let k = 0; k <= keep + 1; k++) next(C, C.at(-1).c + (k % 2 ? 2 : -2), 1);
    for (let e = end + 1; e <= C.length; e++) assert.equal(pennantHistory(C.slice(0, e)).pats.some((P) => P.id === ID), e - 1 - end <= keep, `${name} at ${e - 1}`);
  }
});

test('no pennant where there is none: too few candles, a flat market, a short pole, a swing over the pole, too deep, edges side by side (a flag); bad candles are left out', () => {
  assert.deepEqual([pennantHistory([]).pats, pennantHistory(undefined).n, pennantHistory(pennant().slice(0, PN.PN_MIN_CANDLES - 1)).pats], [[], 0, []]);
  const flat = Array.from({ length: 200 }, (_, i) => ({ t: T0 + i * M5, o: 1000, h: 1010, l: 990, c: i % 2 ? 1003 : 997 })), count = (C) => pennantHistory(C, { all: true }).pats.length;
  assert.deepEqual([count(flat), pennantReading(pennantHistory(flat)).pat], [0, null]);
  const scaled = (k) => pennant().map((b, i) => (i < 30 ? b : { t: b.t, o: 1000 + (b.o - 1000) * k, h: 1000 + (b.h - 1000) * k, l: 1000 + (b.l - 1000) * k, c: 1000 + (b.c - 1000) * k }));
  assert.deepEqual([count(scaled(0.45)), count(scaled(0.35))], [1, 0], 'a pole of 3 ATR; one of 2.4');
  const change = (i, o) => { const C = pennant(); C[i] = { ...C[i], ...o }; return C; };
  assert.equal(find(change(38, { l: 1045 })), undefined, 'more than half the pole given back');
  assert.ok(!pennantHistory(change(42, { h: 1112 }), { all: true }).pats.some((P) => P.ti === PEN.top), 'a swing over the pole');
  assert.equal(find(change(46, { l: 1052 })), undefined, 'a second low under the first: its edges run side by side');
  const C = tailed(pennant(), [1090]);
  assert.deepEqual(pennantHistory([...C.slice(0, 10), { t: 1, o: NaN, h: 1, l: 1, c: 1 }, null, 7, { t: 2, o: 1 }, ...C.slice(10)]), pennantHistory(C));
  const G = pennantHistory(C.map((b, i) => (i >= 20 ? { ...b, t: b.t + 3600_000 } : b))).pats[0];
  assert.deepEqual([G.ti, G.x, G.st, G.ci], [34, 46, 'confirmed', 49]);
  assert.deepEqual([pennantReading(null), pennantReading({ pats: [], atr: null, n: 5 })], [null, null]);
  assert.deepEqual(pennantReading(pennantHistory(C), { h: 1, l: NaN, c: 1 }), pennantReading(pennantHistory(C)));
});

test('what the engine reads: a confirmed one first, then an armed one, then one that just finished, the newest of its kind', () => {
  const H = pennantHistory(pennant()), mk = (o) => ({ ...H.pats[0], ...o }), read = (pats) => pennantReading({ ...H, pats, open: [null, null] }).pat?.id ?? null;
  const armed = mk({ id: 'A' }), newer = mk({ id: 'N', born: 49 }), conf = mk({ id: 'C', st: 'confirmed', ci: 47, np: 1084, tp: 1204 }), done = mk({ id: 'D', st: 'done', why: 'hit', ci: 47, end: 48, np: 1084, tp: 1204 });
  assert.deepEqual([read([armed, conf, done]), read([armed, done]), read([armed, newer]), read([done]), read([done, mk({ id: 'E', st: 'void', why: 'deep', end: 47 })]), read([])], ['C', 'A', 'N', 'D', 'D', null]);
});

test('the running candle: developing marks only, held until price is clearly back; the pennant never changes inside a candle', () => {
  const H = pennantHistory(pennant()), u = penUp(49), l = penLo(49), hold = PN.PN_HOLD * 20;
  const live = (HH, c, prev, h = c + 1) => pennantReading(HH, { h, l: c - 1, c }, prev ? { pat: { id: ID, live: prev } } : null).pat.live;
  assert.deepEqual([live(H, 1075), live(H, u + 1), live(H, u - hold + 0.5, 'break'), live(H, u - hold - 0.5, 'break'), live(H, l - 1), live(H, l + hold - 0.5, 'deep'), live(H, l + hold + 0.5, 'deep')], [null, 'break', 'break', null, 'deep', 'deep', null]);
  const Hc = pennantHistory(tailed(pennant(), [1090])), e = penUp(50);
  assert.deepEqual([live(Hc, 1095), live(Hc, e - 1), live(Hc, e + hold - 0.5, 'back'), live(Hc, e + hold + 0.5, 'back'), live(Hc, 1190, null, 1201)], [null, 'back', 'back', null, 'hit']);
  const strip = (r) => { const { live: x, ...p } = r.pat; return p; };
  assert.deepEqual(strip(pennantReading(H, { h: 1100, l: 1080, c: 1095 })), strip(pennantReading(H, { h: 1060, l: 1040, c: 1045 })));
});

test('one forming now: its last touch pending (a recent candle, or the running one), never kept; none once price is beyond an edge', () => {
  const H = pennantHistory(pennant().slice(0, 47)), D = pennantReading(H, { h: 1078, l: 1070, c: 1075 });
  assert.deepEqual(H.pats, []);
  assert.deepEqual(D.pat, { kind: 'pen', id: `U${T0 + PEN.top * M5}-?`, s: 1, st: 'dev', why: null, f: 17, p1: 12, p2: 4, d: 8, e: 0, x: 0, ci: null, end: null, tip: -6, fp: 990, p1p: 1110, p2p: 1094, dp: 1060, ep: 1068, np: null, tp: null, live: null });
  assert.deepEqual(patternsOf(D).pat, D.pat);
  const G = pennantHistory(pennant().slice(0, 46)), R = pennantReading(G, { h: 1074, l: 1067, c: 1072 }).pat;
  assert.deepEqual([R.st, R.x, R.ep], ['dev', -1, 1067], 'the running candle as the second low');
  assert.equal(pennantReading(H, { h: 1100, l: 1070, c: 1098 }).pat, null, 'closing over the upper edge now');
  assert.equal(pennantReading(H).pat, null, 'without a running candle: none');
});

test('no repaint on real data: at every third close, reading the newest 999 finished candles as the app does, every pennant is the very one of a single long run; every reading is whole', () => {
  const byId = new Map(pennantHistory(REAL, { all: true }).pats.map((P) => [P.id, P])), states = new Set(), INDEX = ['fi', 'ti', 'bi', 'di', 'ei', 'x', 'born'], SAME = ['s', 'fp', 'tp1', 'bp', 'dp', 'ep', 'w', 'L', 'a'];
  let checks = 0;
  for (let e = 999; e <= REAL.length; e += 3) {
    const off = e - 999, last = e - 1, H = pennantHistory(REAL.slice(off, e)), sh = (i) => (i == null ? null : i + off);
    for (const P of H.pats) {
      const F = byId.get(P.id), s = F && asOf(F, last);
      assert.ok(F, `${P.id} at ${last}: not in the long run`);
      assert.deepEqual([...INDEX.map((k) => sh(P[k])), ...SAME.map((k) => P[k]), P.st, P.why, sh(P.ci), sh(P.end)], [...INDEX.map((k) => F[k]), ...SAME.map((k) => F[k]), s.st, s.why, s.ci, s.end], `${P.id} at ${last}`);
      checks++;
    }
    const R = pennantReading(H, REAL[e] ?? null), D = patternsOf(R);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) states.add(R.pat.st);
  }
  assert.ok(checks >= 10 && states.size >= 4, `${checks} comparisons, ${[...states]}`);
});

test('no repaint on a long random walk: close by close from its first candle, a pennant never moves and is never taken back', () => {
  let seen = 0;
  for (const seed of [2, 23, 26, 57]) {
    const C = walk(900, seed), full = pennantHistory(C, { all: true }).pats, byId = new Map(full.map((P) => [P.id, P]));
    seen += full.length;
    for (let e = PN.PN_MIN_CANDLES; e <= C.length; e++) {
      const pats = pennantHistory(C.slice(0, e)).pats, last = e - 1;
      for (const P of pats) { const F = byId.get(P.id), s = asOf(F, last); assert.deepEqual(P, { ...F, ...s, np: s.ci == null ? null : F.np, tp: s.ci == null ? null : F.tp }); }
      for (const F of full) { if (F.born > last) continue; const s = asOf(F, last); assert.equal(pats.some((P) => P.id === F.id), s.end == null || last - s.end <= (s.st === 'void' ? PN.PN_KEEP.void : PN.PN_KEEP.end), `${F.id} at ${last}`); }
    }
  }
  assert.ok(seen >= 7, `${seen} pennants`);
});

test('real BTCUSDT M5: every pennant keeps every rule', () => {
  const { pats } = pennantHistory(REAL, { all: true }), a = atrSeries(REAL, 14), eps = 1e-6;
  assert.ok(pats.length >= 5, `${pats.length} pennants`);
  for (const P of pats) {
    const s = P.s, ext = (m) => (s > 0 ? REAL[m].h : -REAL[m].l), opp = (m) => (s > 0 ? REAL[m].l : -REAL[m].h), up = (i) => s * upOf(P)(i), lo = (i) => s * loOf(P)(i), len = P.x - P.ti;
    assert.ok(P.ti - P.fi >= 3 && P.ti - P.fi <= 10 && P.a === a[P.fi] && Math.abs(P.L - s * (P.tp1 - P.fp)) < eps && P.L >= 2.5 * P.a - eps, `${P.id}: a strong pole`);
    assert.ok(P.born === P.x + 2 && P.x === Math.max(P.bi, P.ei) && P.born - P.ti >= PN.PN_LEN[0] && P.born - P.ti <= PN.PN_LEN[1] && P.di < P.ei && P.tip > P.born, `${P.id}: size`);
    assert.ok(up(P.ti + 1) < up(P.ti) && lo(P.ti + 1) > lo(P.ti) && Math.abs(up(P.tip) - lo(P.tip)) < 1e-3 * P.a, `${P.id}: the edges close in from both sides`);
    let low = Infinity;
    for (let m = P.ti + 1; m <= P.x; m++) {
      assert.ok(ext(m) <= s * P.tp1 + eps && ext(m) <= up(m) + PN.PN_TOUCH * P.a + eps, `${P.id}: under the upper edge at ${m}`);
      if (m >= P.di) assert.ok(opp(m) >= lo(m) - PN.PN_TOUCH * P.a - eps, `${P.id}: over the lower edge at ${m}`);
      low = Math.min(low, opp(m));
    }
    assert.ok(s * P.tp1 - low <= PN.PN_BACK * P.L + eps && s * P.tp1 - low >= PN.PN_DIP * P.a - eps && len > 0, `${P.id}: a pause`);
    if (P.ci != null) assert.ok(Math.abs(s * P.np - up(P.ci)) < eps && Math.abs(s * (P.tp - P.np) - P.L) < eps, `${P.id}: break and move`);
  }
  assert.deepEqual([...new Set(pats.map((P) => P.s))].sort(), [-1, 1]);
});
