import test from 'node:test';
import assert from 'node:assert/strict';
import * as TP from '../src/analyzers/triples.js';
import { INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { patternsOf } from '../src/ui/patternDraw.js';
import { M5, T0, TPL, triple, tailed, next, flip, walk, asOf, allFinite, REAL } from './patternScenes.js';

/*
 * The triple top / bottom engine (src/analyzers/triples.js): three tops at one height and their level neckline, its life one close at a time, what the engine
 * reads, the running candle's developing reading, and no repaint. On made-up candles (tests/patternScenes.js) and on real BTCUSDT M5 candles.
 */
const { tripleHistory, tripleReading } = TP, ID = `T${T0 + 36 * M5}-${T0 + 60 * M5}`, A60 = atrSeries(triple(), 14)[60];
const find = (C, id = ID) => tripleHistory(C, { all: true }).pats.find((P) => P.id === id), count = (C) => tripleHistory(C, { all: true }).pats.length;

test('the rules\' numbers: every limit in ATR, candles or shares of the depth, the swings of the I structure', () => {
  assert.deepEqual([TP.TP_ATR, TP.TP_PIVOT, TP.TP_TILT, TP.TP_PRIOR, TP.TP_RUN, TP.TP_HOLD], [14, INTERNAL_PIVOT, 0.5, 12, 24, 0.1]);
  assert.deepEqual([[...TP.TP_SPAN], { ...TP.TP_SIDE }, [...TP.TP_DEPTH], { ...TP.TP_EQ }, [...TP.TP_ARM], { ...TP.TP_CONFIRM }, { ...TP.TP_KEEP }], [[12, 40], { min: 4, ratio: 3 }, [1, 5], { atr: 0.6, share: 0.3 }, [6, 24], { atr: 0.25, closes: 2 }, { void: 3, end: 6 }]);
  assert.deepEqual([[...TP.TP_STATES], [...TP.TP_WHY], [...TP.TP_LIVE]], [['dev', 'armed', 'confirmed', 'void', 'failed', 'done'], ['over', 'fourth', 'time', 'back', 'hit', 'stall'], ['break', 'over', 'back', 'hit']]);
  for (const x of [TP.TP_SPAN, TP.TP_SIDE, TP.TP_DEPTH, TP.TP_EQ, TP.TP_ARM, TP.TP_CONFIRM, TP.TP_KEEP, TP.TP_STATES, TP.TP_WHY, TP.TP_LIVE]) assert.ok(Object.isFrozen(x));
});

test('a clean triple top: its three tops, its two troughs, its level neckline at the lower one, born two candles after the third top; the bottom is its mirror', () => {
  const C = triple(), H = tripleHistory(C), P = H.pats[0];
  assert.equal(H.pats.length, 1);
  assert.deepEqual([P.id, P.s, P.i1, P.p1, P.m1, P.t1, P.i2, P.p2, P.m2, P.t2, P.i3, P.p3, P.np, P.h, P.tp, P.born, P.a, P.st, P.why, P.ci, P.end], [ID, 1, 36, 1080, 42, 1010, 48, 1080, 54, 1010, 60, 1080, 1010, 70, 940, 62, A60, 'armed', null, null, null]);
  assert.deepEqual(tripleHistory(C.slice(0, 62)).pats, [], 'one candle earlier the third top is no known swing');
  const R = tripleReading(H);
  assert.deepEqual(R.pat, { kind: 'tpl', id: ID, s: 1, st: 'armed', why: null, f: 62 - P.fi, p1: 26, m1: 20, p2: 14, m2: 8, p3: 2, ci: null, end: null, p1p: 1080, m1p: 1010, p2p: 1080, m2p: 1010, p3p: 1080, np: 1010, tp: 940, live: null });
  assert.deepEqual(patternsOf(R).pat, R.pat, 'the picture takes it whole');
  assert.ok(allFinite(H));
  assert.equal(find(triple(1000, [80, 80, 80], [10, 14])).np, 1010, 'the neckline at the lower trough');
  for (const tail of [[], [1000], [1086]]) {
    const A = tripleHistory(tailed(triple(), tail)).pats[0], B = tripleHistory(flip(tailed(triple(), tail))).pats[0], m = (x) => 2000 - x;
    assert.deepEqual([B.id, B.s, B.p1, B.p2, B.p3, B.np, B.tp, B.st, B.why, B.ci, B.end], [`B${ID.slice(1)}`, -1, m(A.p1), m(A.p2), m(A.p3), m(A.np), m(A.tp), A.st, A.why, A.ci, A.end]);
  }
});

test('its life on finished candles: confirmed (a quarter ATR, or two closes), done (its height again, or stalled), failed (back inside), void (over its tops, a fourth top, no break in time)', () => {
  const fourth = [1030, 1050, 1070, 1050, 1030], arm = Math.min(24, Math.max(6, 60 - 48));
  const LIFE = {
    armed: [[1040], 'armed', null, null, null], confirmed: [[1040, 1003], 'confirmed', null, 64, null], two: [[1008, 1007], 'confirmed', null, 64, null], once: [[1008, 1030], 'armed', null, null, null],
    over: [[1060, 1084], 'void', 'over', null, 64], fourth: [fourth, 'void', 'fourth', null, 67], back: [[1000, 995, 1020], 'failed', 'back', 63, 65], hit: [[1000, 960, 935], 'done', 'hit', 63, 65],
    stall: [[1000, ...Array.from({ length: 24 }, (_, k) => (k % 2 ? 992 : 996))], 'done', 'stall', 63, 87], time: [Array.from({ length: arm }, (_, k) => 1040 + (k % 2)), 'void', 'time', null, 60 + arm],
  };
  for (const [name, [tail, st, why, ci, end]] of Object.entries(LIFE)) {
    const C = tailed(triple(), tail), P = find(C);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [st, why, ci, end], name);
    for (let e = 63, was = 0; e <= C.length; e++) { // no repaint: a new candle only moves its state on
      const { st: x, why: y, ci: c, end: z, ...now } = find(C.slice(0, e)), { st: a, why: b, ci: d, end: f, ...then } = P, rank = { armed: 0, confirmed: 1, void: 2, failed: 2, done: 2 }[x];
      assert.deepEqual(now, then);
      assert.ok(rank >= was);
      was = rank;
    }
  }
  for (const [name, keep] of [['over', TP.TP_KEEP.void], ['back', TP.TP_KEEP.end], ['hit', TP.TP_KEEP.end]]) { // shown a few candles more
    const C = tailed(triple(), LIFE[name][0]), end = LIFE[name][4];
    for (let k = 0; k <= keep + 1; k++) next(C, C.at(-1).c + (k % 2 ? 2 : -2), 1);
    for (let e = end + 1; e <= C.length; e++) assert.equal(tripleHistory(C.slice(0, e)).pats.some((P) => P.id === ID), e - 1 - end <= keep, `${name} at ${e - 1}`);
  }
});

test('no pattern where there is none: too few candles, a flat market, a higher middle top (Head & Shoulders), a lower third top, a leaning neckline, too shallow; bad candles are left out', () => {
  assert.deepEqual([tripleHistory([]).pats, tripleHistory(undefined).n, tripleHistory(triple().slice(0, TP.TP_MIN_CANDLES - 1)).pats], [[], 0, []]);
  const flat = Array.from({ length: 200 }, (_, i) => ({ t: T0 + i * M5, o: 1000, h: 1010, l: 990, c: i % 2 ? 1003 : 997 }));
  assert.deepEqual([count(flat), tripleReading(tripleHistory(flat)).pat], [0, null]);
  assert.deepEqual([count(triple(1000, [80, 110, 80])), count(triple(1000, [80, 80, 55])), count(triple(1000, [80, 80, 80], [10, 50])), count(triple(1000, [40, 40, 40], [22, 22]))], [0, 0, 0, 0]);
  assert.equal(count(triple(1000, [80, 88, 82], [10, 15])), 1, 'nearly one height is one height');
  const C = tailed(triple(), [1000]);
  assert.deepEqual(tripleHistory([...C.slice(0, 10), { t: 1, o: NaN, h: 1, l: 1, c: 1 }, null, 7, { t: 2, o: 1 }, ...C.slice(10)]), tripleHistory(C));
  const G = tripleHistory(C.map((b, i) => (i >= 20 ? { ...b, t: b.t + 3600_000 } : b))).pats[0];
  assert.deepEqual([G.i1, G.i3, G.st, G.ci], [36, 60, 'confirmed', 63]);
  assert.deepEqual([tripleReading(null), tripleReading({ pats: [], atr: null, n: 5 })], [null, null]);
  assert.deepEqual(tripleReading(tripleHistory(C), { h: 1, l: NaN, c: 1 }), tripleReading(tripleHistory(C)));
});

test('what the engine reads: a confirmed one first, then an armed one, then one that just finished; an armed top and an armed bottom at once: neither', () => {
  const H = tripleHistory(triple()), mk = (o) => ({ ...H.pats[0], ...o }), read = (pats) => tripleReading({ ...H, pats, open: null }).pat?.id ?? null;
  const armed = mk({ id: 'A' }), newer = mk({ id: 'N', born: 63 }), bottom = mk({ id: 'B', s: -1 }), conf = mk({ id: 'C', st: 'confirmed', ci: 61 }), done = mk({ id: 'D', st: 'done', why: 'hit', ci: 61, end: 62 });
  assert.deepEqual([read([armed, conf, done]), read([armed, done]), read([armed, newer]), read([armed, bottom]), read([armed, bottom, done]), read([armed, bottom, conf]), read([done, mk({ id: 'E', st: 'void', why: 'over', end: 61 })]), read([])], ['C', 'A', 'N', null, 'D', 'C', 'D', null]);
});

test('the running candle: developing marks only, held until price is clearly back; the pattern never changes inside a candle', () => {
  const H = tripleHistory(triple()), hold = TP.TP_HOLD * A60;
  const live = (HH, c, prev, l = c - 1) => tripleReading(HH, { h: c + 1, l, c }, prev ? { pat: { id: ID, live: prev } } : null).pat.live;
  assert.deepEqual([live(H, 1050), live(H, 1009), live(H, 1010 + hold - 0.5, 'break'), live(H, 1010 + hold + 0.5, 'break'), live(H, 1081), live(H, 1080 - hold + 0.5, 'over'), live(H, 1080 - hold - 0.5, 'over')], [null, 'break', 'break', null, 'over', 'over', null]);
  const Hc = tripleHistory(tailed(triple(), [1000]));
  assert.deepEqual([live(Hc, 995), live(Hc, 1011), live(Hc, 1010 - hold + 0.5, 'back'), live(Hc, 1010 - hold - 0.5, 'back'), live(Hc, 950, null, 939)], [null, 'back', 'back', null, 'hit']);
  const strip = (r) => { const { live: x, ...p } = r.pat; return p; };
  assert.deepEqual(strip(tripleReading(H, { h: 1060, l: 1040, c: 1045 })), strip(tripleReading(H, { h: 1100, l: 1080, c: 1095 })));
});

test('a third top forming now: a recent candle, or the running one, never kept; none once price is over the tops or under the neckline', () => {
  const H = tripleHistory(triple().slice(0, 61)), D = tripleReading(H, { h: 1072, l: 1060, c: 1064 });
  assert.deepEqual(H.pats, []);
  assert.deepEqual([D.pat.id, D.pat.kind, D.pat.s, D.pat.st, D.pat.p1, D.pat.m1, D.pat.p2, D.pat.m2, D.pat.p3, D.pat.p3p, D.pat.np, D.pat.tp, D.pat.live], [`T${T0 + 36 * M5}-?`, 'tpl', 1, 'dev', 24, 18, 12, 6, 0, 1080, 1010, null, null]);
  assert.deepEqual(patternsOf(D).pat, D.pat);
  const G = tripleHistory(triple().slice(0, 60)), dev = (h, l, c) => tripleReading(G, { h, l, c }).pat;
  assert.deepEqual([dev(1082, 1070, 1075).p3, dev(1082, 1070, 1075).p3p], [-1, 1082], 'the running candle as the third top');
  assert.equal(dev(1120, 1070, 1115), null, 'far over the tops');
  assert.equal(tripleReading(H).pat, null, 'without a running candle: none');
});

test('no repaint on real data: at every third close, reading the newest 999 finished candles as the app does, every pattern is the very one of a single long run; every reading is whole', () => {
  const byId = new Map(tripleHistory(REAL, { all: true }).pats.map((P) => [P.id, P])), states = new Set(), INDEX = ['fi', 'i1', 'm1', 'i2', 'm2', 'i3', 'born'], SAME = ['s', 'p1', 't1', 'p2', 't2', 'p3', 'np', 'tp', 'h', 'a'];
  let checks = 0;
  for (let e = 999; e <= REAL.length; e += 3) {
    const off = e - 999, last = e - 1, H = tripleHistory(REAL.slice(off, e)), sh = (i) => (i == null ? null : i + off);
    for (const P of H.pats) {
      const F = byId.get(P.id), s = F && asOf(F, last);
      assert.ok(F, `${P.id} at ${last}: not in the long run`);
      assert.deepEqual([...INDEX.map((k) => sh(P[k])), ...SAME.map((k) => P[k]), P.st, P.why, sh(P.ci), sh(P.end)], [...INDEX.map((k) => F[k]), ...SAME.map((k) => F[k]), s.st, s.why, s.ci, s.end], `${P.id} at ${last}`);
      checks++;
    }
    const R = tripleReading(H, REAL[e] ?? null), D = patternsOf(R);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) states.add(R.pat.st);
  }
  assert.ok(checks >= 15 && states.size >= 4, `${checks} comparisons, ${[...states]}`);
});

test('no repaint on a long random walk: close by close from its first candle, a pattern never moves and is never taken back', () => {
  let seen = 0;
  for (const seed of [12, 18, 22]) {
    const C = walk(900, seed), full = tripleHistory(C, { all: true }).pats, byId = new Map(full.map((P) => [P.id, P]));
    seen += full.length;
    for (let e = TP.TP_MIN_CANDLES; e <= C.length; e++) {
      const pats = tripleHistory(C.slice(0, e)).pats, last = e - 1;
      for (const P of pats) { const F = byId.get(P.id); assert.deepEqual(P, { ...F, ...asOf(F, last) }); }
      for (const F of full) { if (F.born > last) continue; const s = asOf(F, last); assert.equal(pats.some((P) => P.id === F.id), s.end == null || last - s.end <= (s.st === 'void' ? TP.TP_KEEP.void : TP.TP_KEEP.end), `${F.id} at ${last}`); }
    }
  }
  assert.ok(seen >= 9, `${seen} patterns`);
});

test('real BTCUSDT M5: every pattern keeps every rule, tops and bottoms occur', () => {
  const { pats } = tripleHistory(REAL, { all: true }), a = atrSeries(REAL, 14), eps = 1e-6;
  assert.ok(pats.length >= 5, `${pats.length} patterns`);
  for (const P of pats) {
    const s = P.s, ext = (m) => (s > 0 ? REAL[m].h : -REAL[m].l), opp = (m) => (s > 0 ? REAL[m].l : -REAL[m].h), tops = [P.p1, P.p2, P.p3].map((x) => s * x), hi = Math.max(...tops), l = P.i2 - P.i1, r = P.i3 - P.i2;
    for (const [j, p] of [[P.i1, P.p1], [P.i2, P.p2], [P.i3, P.p3]]) { assert.equal(ext(j), s * p); for (const d of [1, 2]) assert.ok(ext(j) > ext(j - d) && ext(j) >= ext(j + d), `${P.id}: a swing at ${j}`); }
    assert.ok(P.i3 - P.i1 >= 12 && P.i3 - P.i1 <= 40 && Math.min(l, r) >= TP.TP_SIDE.min && Math.max(l, r) <= TP.TP_SIDE.ratio * Math.min(l, r) && P.born === P.i3 + 2 && P.a === a[P.i3], `${P.id}: size`);
    const v1 = Math.min(...REAL.slice(P.i1 + 1, P.i2).map((b, m) => opp(P.i1 + 1 + m))), v2 = Math.min(...REAL.slice(P.i2 + 1, P.i3).map((b, m) => opp(P.i2 + 1 + m)));
    assert.deepEqual([s * P.t1, s * P.t2, s * P.np], [v1, v2, Math.min(v1, v2)], `${P.id}: its troughs, its neckline`);
    assert.ok(P.h >= TP.TP_DEPTH[0] * P.a - eps && P.h <= TP.TP_DEPTH[1] * P.a + eps && Math.abs(v1 - v2) <= TP.TP_TILT * P.h + eps, `${P.id}: depth, a level neckline`);
    assert.ok(hi - Math.min(...tops) <= Math.min(0.6 * P.a, 0.3 * P.h) + eps, `${P.id}: one height`);
    assert.ok(Math.abs(P.h - (tops[0] + tops[1] + tops[2]) / 3 + s * P.np) < eps && Math.abs(s * (P.np - P.tp) - P.h) < eps, `${P.id}: height and move`);
  }
  assert.deepEqual([...new Set(pats.map((P) => P.s))].sort(), [-1, 1]);
});
