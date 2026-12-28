import test from 'node:test';
import assert from 'node:assert/strict';
import * as TR from '../src/analyzers/triangles.js';
import { INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { patternsOf } from '../src/ui/patternDraw.js';
import { M5, T0, FORMS, TRI, triangle, triUp, triLo, tailed, next, flip, walk, asOf, allFinite, REAL } from './patternScenes.js';

/*
 * The triangle and wedge engine (src/analyzers/triangles.js): each form found from five touches in turn, its life one close at a time, both ways to break, what
 * the engine reads, the running candle's developing reading, and no repaint. On made-up candles (tests/patternScenes.js) and on real BTCUSDT M5 candles.
 */
const { triangleHistory, triangleReading } = TR, NAMES = Object.keys(FORMS), LAST = 57;
const find = (C, all = true) => triangleHistory(C, { all }).pats.find((P) => P.x0 === TRI.x0 && P.x1 === LAST);
const mid = (f) => (i) => (triUp(f, i) + triLo(f, i)) / 2, at = (E, i) => E.p + E.k * (i - E.i);

test('the rules\' numbers: every limit in ATR, candles or shares of the width, the swings of the I structure', () => {
  assert.deepEqual([TR.TR_ATR, TR.TR_PIVOT, TR.TR_START, TR.TR_FLAT, TR.TR_TOUCH, TR.TR_LEGS, TR.TR_WICK, TR.TR_ARM, TR.TR_ROOM, TR.TR_RUN, TR.TR_HOLD], [14, INTERNAL_PIVOT, 0.5, 0.15, 0.2, 4, 0.25, 24, 0.9, 24, 0.1]);
  assert.deepEqual([[...TR.TR_SPAN], [...TR.TR_WIDE], [...TR.TR_CLOSE], { ...TR.TR_CONFIRM }, { ...TR.TR_KEEP }], [[12, 40], [1.5, 7], [0.35, 0.8], { atr: 0.25, closes: 2 }, { void: 3, end: 6 }]);
  assert.deepEqual([[...TR.TR_FORMS], [...TR.TR_STATES], [...TR.TR_WHY], [...TR.TR_LIVE]], [['asc', 'desc', 'sym', 'rise', 'fall'], ['dev', 'armed', 'confirmed', 'void', 'failed', 'done'], ['time', 'back', 'hit', 'stall'], ['up', 'down', 'back', 'hit']]);
  assert.ok(2 * TR.TR_FLAT < TR.TR_CLOSE[0], 'two flat edges never close in enough: every pattern has one form');
  for (const x of [TR.TR_SPAN, TR.TR_WIDE, TR.TR_CLOSE, TR.TR_CONFIRM, TR.TR_KEEP, TR.TR_FORMS, TR.TR_STATES, TR.TR_WHY, TR.TR_LIVE]) assert.ok(Object.isFrozen(x));
});

test('each form: its edges through its swings, its width, its tip and its five touches, born two candles after the last touch, no side yet', () => {
  for (const f of NAMES) {
    const C = triangle(f), H = triangleHistory(C), a = atrSeries(C, 14), P = H.pats[0];
    assert.equal(H.pats.length, 1, f);
    assert.deepEqual([P.form, P.s, P.st, P.why, P.x0, P.x1, P.n, P.born, P.ci, P.np, P.tp, P.end], [f, 0, 'armed', null, 34, 57, 5, 59, null, null, null, null], f);
    assert.equal(P.a, a[57]);
    for (const i of [34, 46, 57]) assert.ok(Math.abs(at(P.up, i) - triUp(f, i)) < 1e-9 && Math.abs(at(P.up, i) - C[i].h) < 1e-9, `${f}: a high at ${i}`);
    for (const i of [40, 52]) assert.ok(Math.abs(at(P.lo, i) - C[i].l) < 1e-9, `${f}: a low at ${i}`);
    assert.ok(Math.abs(P.w - (triUp(f, 34) - triLo(f, 34))) < 1e-9 && Math.abs(at(P.up, P.tip) - at(P.lo, P.tip)) < 1e-6, `${f}: width and tip`);
    assert.equal(triangleHistory(C.slice(0, 59)).pats.length, 0, 'one candle earlier its last touch is no known swing');
    const R = triangleReading(H).pat, r = (x) => Math.round(x * 100) / 100;
    assert.deepEqual(R, { kind: 'tri', form: f, id: P.id, s: 0, st: 'armed', why: null, x1: 2, ci: null, end: null, tip: r(59 - P.tip), xu: 25, u0: 1090, u1: r(triUp(f, 57)), xl: 19, l0: 1000, l1: r(triLo(f, 57)), np: null, tp: null, side: 0, live: null });
    assert.ok(R.tip < 0 && allFinite(H));
    assert.deepEqual(patternsOf(triangleReading(H)).pat, R, 'the picture takes it whole');
  }
  assert.equal(new Set(NAMES.map((f) => find(triangle(f)).form)).size, 5);
});

test('its life on finished candles, either way out: confirmed (a quarter ATR or two closes), done (the move reached, or stalled), failed (back inside), void (no break in time)', () => {
  const out = { up: (f, i, x) => triUp(f, i) + x, down: (f, i, x) => triLo(f, i) - x };
  for (const f of NAMES) {
    for (const [way, s] of [['up', 1], ['down', -1]]) {
      const edge = (i) => (s > 0 ? triUp(f, i) : triLo(f, i)), w = find(triangle(f)).w, go = (...xs) => tailed(triangle(f), xs.map((x, k) => (x == null ? mid(f)(60 + k) : out[way](f, 60 + k, x))));
      const LIFE = {
        confirmed: [go(null, 8), 'confirmed', null, 61, null], twoCloses: [go(null, 2, 2), 'confirmed', null, 62, null], oneCloseBack: [go(null, 2, null), 'armed', null, null, null],
        back: [go(8, 9, -4), 'failed', 'back', 60, 62], hit: [go(8, 40, w + 20), 'done', 'hit', 60, 62],
        stall: [tailed(go(8), (i) => triUp(f, 60) * (s > 0) + triLo(f, 60) * (s < 0) + s * (i % 2 ? 30 : 24) + (s * FORMS[f][s > 0 ? 0 : 1] > 0 ? FORMS[f][s > 0 ? 0 : 1] * (i - 60) : 0), 24), 'done', 'stall', 60, 84],
      };
      for (const [name, [C, st, why, ci, end]] of Object.entries(LIFE)) {
        const P = find(C);
        assert.ok(P, `${f} ${way} ${name}`);
        assert.deepEqual([P.st, P.why, P.ci, P.end, P.s], [st, why, ci, end, ci == null ? 0 : s], `${f} ${way} ${name}`);
        if (ci != null) assert.ok(Math.abs(P.np - edge(ci)) < 1e-9 && Math.abs(P.tp - P.np - s * P.w) < 1e-9, `${f} ${way} ${name}: the break on its edge, the move its width beyond`);
        for (let e = 60, was = 0; e <= C.length; e++) { // no repaint: a new candle only moves its state on
          const Q = find(C.slice(0, e)), rank = { armed: 0, confirmed: 1, void: 2, failed: 2, done: 2 }[Q.st];
          assert.deepEqual([Q.id, Q.form, Q.up, Q.lo, Q.w, Q.tip, Q.a, Q.born], [P.id, P.form, P.up, P.lo, P.w, P.tip, P.a, P.born]);
          assert.ok(rank >= was);
          was = rank;
        }
      }
    }
    const P0 = find(triangle(f)), room = Math.min(57 + TR.TR_ARM, Math.floor(34 + TR.TR_ROOM * (P0.tip - 34))), P = find(tailed(triangle(f), mid(f), 30));
    assert.deepEqual([P.st, P.why, P.end, P.s], ['void', 'time', room, 0], `${f}: nothing broke in time`);
  }
});

test('mirrored candles give the mirrored form, and a finished pattern stays a few candles (void 3, failed or done 6), then it is gone', () => {
  const other = { asc: 'desc', desc: 'asc', sym: 'sym', rise: 'fall', fall: 'rise' };
  for (const f of NAMES) {
    const P = find(tailed(triangle(f), [triUp(f, 60) + 8])), Q = find(flip(tailed(triangle(f), [triUp(f, 60) + 8])));
    assert.deepEqual([Q.form, Q.s, Q.st, Q.x0, Q.x1, Q.ci], [other[f], -1, P.st, P.x0, P.x1, P.ci]);
    assert.ok(Math.abs(Q.w - P.w) < 1e-9 && Math.abs(Q.tp - (2000 - P.tp)) < 1e-9);
  }
  const ends = { void: [tailed(triangle('sym'), mid('sym'), 45), TR.TR_KEEP.void], failed: [tailed(triangle('sym'), [triUp('sym', 60) + 8, ...Array(12).fill(1030)]), TR.TR_KEEP.end] };
  for (const [st, [C, keep]] of Object.entries(ends)) {
    const { end, id } = find(C);
    for (let e = end + 1; e <= C.length; e++) assert.equal(triangleHistory(C.slice(0, e)).pats.some((P) => P.id === id && P.st === st), e - 1 - end <= keep, `${st} at ${e - 1}`);
  }
});

test('no pattern where there is none: too few candles, a flat market, a channel, a range, four touches, a close beyond an edge, too wide', () => {
  assert.deepEqual([triangleHistory([]).pats, triangleHistory(undefined).n, triangleHistory(triangle().slice(0, TR.TR_MIN_CANDLES - 1)).pats], [[], 0, []]);
  const flat = Array.from({ length: 200 }, (_, i) => ({ t: T0 + i * M5, o: 1000, h: 1010, l: 990, c: i % 2 ? 1003 : 997 }));
  assert.deepEqual(triangleHistory(flat).pats, []);
  assert.equal(triangleReading(triangleHistory(flat)).pat, null);
  const swing = (up, lo, w = 2) => { const C = flat.slice(0, 31); let i = 31; for (const [n, x] of [[4, up(34)], [6, lo(40)], [6, up(46)], [6, lo(52)], [5, up(57)], [2, (up(59) + lo(59)) / 2]]) { const p = C.at(-1).c; for (let k = 1; k <= n; k++, i++) { const c = p + ((x - p) * k) / n; C.push({ t: T0 + i * M5, o: C.at(-1).c, h: Math.max(C.at(-1).c, c) + w, l: Math.min(C.at(-1).c, c) - w, c }); } } return C; };
  const count = (C) => triangleHistory(C, { all: true }).pats.length;
  assert.equal(count(swing((i) => 1090 - 1.5 * (i - 34), (i) => 1000 + (i - 40))), 1, 'edges that close in: a triangle');
  assert.equal(count(swing((i) => 1090 + (i - 34), (i) => 1000 + (i - 40))), 0, 'edges side by side: a channel');
  assert.equal(count(swing(() => 1090, () => 1000)), 0, 'level edges: a range');
  assert.equal(count(swing((i) => 1090 - 1.5 * (i - 34), (i) => 1000 + (i - 40), 0)), 0, 'the same with an ATR of 12.4: more than 7 ATR wide');
  assert.equal(count(triangle('sym').slice(0, 55)), 0, 'four touches');
  const cut = triangle('sym'); cut[49] = { ...cut[49], c: triUp('sym', 49) + 1, h: triUp('sym', 49) + 2 };
  assert.ok(!find(cut), 'a close beyond an edge before the last touch');
  const wick = triangle('sym'); wick[49] = { ...wick[49], h: triUp('sym', 49) + 0.2 * 20 };
  assert.ok(find(wick), 'a wick a fifth of an ATR beyond is let be');
});

test('bad candles are left out; a gap in time is read as the candles given; an unreadable running candle is none', () => {
  const C = tailed(triangle('fall'), [triUp('fall', 60) + 8]), H = triangleHistory(C);
  assert.deepEqual(triangleHistory([...C.slice(0, 10), { t: 1, o: NaN, h: 1, l: 1, c: 1 }, null, 7, { t: 2, o: 1 }, ...C.slice(10)]), H);
  const P = find(C.map((b, i) => (i >= 20 ? { ...b, t: b.t + 3600_000 } : b)));
  assert.deepEqual([P.form, P.st, P.ci], ['fall', 'confirmed', 60]);
  assert.deepEqual(triangleReading(H, { h: 1, l: NaN, c: 1 }), triangleReading(H));
  assert.equal(triangleReading(null), null);
  assert.equal(triangleReading({ pats: [], atr: null, n: 5 }), null);
});

test('what the engine reads: a confirmed one first, then an armed one, then one that just finished, the newest of its kind', () => {
  const H = triangleHistory(triangle()), P = H.pats[0], mk = (o) => ({ ...P, ...o }), read = (pats) => triangleReading({ ...H, pats, open: null }).pat?.id ?? null;
  const armed = mk({ id: 'A' }), newer = mk({ id: 'N', born: 60 }), conf = mk({ id: 'C', st: 'confirmed', s: 1, ci: 58, np: 1055, tp: 1151 }), done = mk({ id: 'D', st: 'done', why: 'hit', s: 1, ci: 58, end: 59, np: 1055, tp: 1151 });
  assert.deepEqual([read([armed, conf, done]), read([armed, done]), read([armed, newer]), read([done]), read([done, mk({ id: 'E', st: 'void', why: 'time', end: 58 })]), read([])], ['C', 'A', 'N', 'D', 'D', null]);
});

test('the running candle: developing marks only, either edge, held until price is clearly back; the pattern never changes inside a candle', () => {
  const f = 'sym', H = triangleHistory(tailed(triangle(f), [mid(f)(60)])), P = H.pats[0], u = at(P.up, 61), l = at(P.lo, 61), hold = TR.TR_HOLD * P.a;
  const live = (HH, c, prev, h = c + 1, lo = c - 1) => triangleReading(HH, { h, l: lo, c }, prev ? { pat: { id: P.id, live: prev } } : null).pat.live;
  assert.deepEqual([live(H, (u + l) / 2), live(H, u + 1), live(H, u - hold + 0.5, 'up'), live(H, u - hold - 0.5, 'up'), live(H, u - hold + 0.5)], [null, 'up', 'up', null, null]);
  assert.deepEqual([live(H, l - 1), live(H, l + hold - 0.5, 'down'), live(H, l + hold + 0.5, 'down')], ['down', 'down', null]);
  const Hc = triangleHistory(tailed(triangle(f), [triUp(f, 60) + 8])), Pc = Hc.pats[0], e = at(Pc.up, 61);
  assert.deepEqual([live(Hc, e + 9), live(Hc, e - 1), live(Hc, e + hold - 0.5, 'back'), live(Hc, e + hold + 0.5, 'back'), live(Hc, e + 20, null, Pc.tp + 1)], [null, 'back', 'back', null, 'hit']);
  const strip = (r) => { const { live: x, ...p } = r.pat; return p; };
  assert.deepEqual(strip(triangleReading(H, { h: 1100, l: 1080, c: 1095 })), strip(triangleReading(H, { h: 1000, l: 980, c: 985 })));
});

test('one forming now: its last touch pending (a recent candle, or the running one), never kept; none once price is beyond an edge; held a little', () => {
  for (const f of NAMES) {
    const H = triangleHistory(triangle(f).slice(0, 58)), y = mid(f)(58), D = triangleReading(H, { h: y + 2, l: y - 6, c: y }).pat, id = triangleHistory(triangle(f)).pats[0].id;
    assert.deepEqual(H.pats, []);
    assert.deepEqual([D.kind, D.form, D.st, D.s, D.side, D.x1, D.xu, D.xl, D.u0, D.l0, D.live, D.ci, D.end], ['tri', f, 'dev', 0, 1, 0, 23, 17, 1090, 1000, null, null, null], f);
    assert.equal(D.id, `${id.split('-').slice(0, 3).join('-')}-?`);
    assert.ok(patternsOf({ t: H.t, a: 1, pat: D }).pat, 'the picture takes it');
    assert.equal(triangleReading(H).pat, null, 'without a running candle: none');
    // the running candle itself as the last touch
    const G = triangleHistory(triangle(f).slice(0, 57)), top = triUp(f, 57), R = triangleReading(G, { h: top, l: top - 12, c: top - 6 }).pat;
    assert.deepEqual([R.st, R.form, R.x1, R.side], ['dev', f, -1, 1], f);
    assert.equal(triangleReading(G, { h: top + 30, l: top - 12, c: top + 28 }).pat, null, `${f}: far over the edge`);
  }
  const G = triangleHistory(triangle('sym').slice(0, 57)), run = (h) => ({ h, l: h - 12, c: h - 6 }), is = (h, prev) => triangleReading(G, run(h), prev)?.pat;
  let h = triUp('sym', 57); while (is(h)) h += 0.25; // just past what makes one
  const was = triangleReading(G, run(h - 0.25));
  assert.ok(is(h, was)?.id === was.pat.id, 'held a little within the candle');
  assert.equal(is(h + 5, was), null);
});

test('no repaint on real data: at every third close, reading the newest 999 finished candles as the app does, every pattern is the very one of a single long run; every reading is whole', () => {
  const byId = new Map(triangleHistory(REAL, { all: true }).pats.map((P) => [P.id, P])), states = new Set();
  let checks = 0, shown = 0;
  for (let e = 999; e <= REAL.length; e += 3) {
    const off = e - 999, last = e - 1, H = triangleHistory(REAL.slice(off, e)), sh = (i) => (i == null ? null : i + off);
    for (const P of H.pats) {
      const F = byId.get(P.id), s = F && asOf(F, last);
      assert.ok(F, `${P.id} at ${last}: not in the long run`);
      assert.deepEqual([P.form, sh(P.x0), sh(P.x1), sh(P.born), sh(P.up.i), P.up.p, P.up.k, sh(P.lo.i), P.lo.p, P.lo.k, P.a, P.st, P.why, sh(P.ci), sh(P.end)], [F.form, F.x0, F.x1, F.born, F.up.i, F.up.p, F.up.k, F.lo.i, F.lo.p, F.lo.k, F.a, s.st, s.why, s.ci, s.end], `${P.id} at ${last}`);
      checks++;
    }
    const run = REAL[e] ?? null, R = triangleReading(H, run), D = patternsOf(R);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) { shown++; states.add(R.pat.st); }
  }
  assert.ok(checks >= 150 && shown >= 150, `${checks} comparisons, ${shown} read`);
  for (const st of TR.TR_STATES) assert.ok(states.has(st) || st === 'void', `${st} read at some close`);
});

test('no repaint on a long random walk: close by close from its first candle, a pattern never moves and is never taken back', () => {
  const C = walk(1200, 3), full = triangleHistory(C, { all: true }).pats, byId = new Map(full.map((P) => [P.id, P]));
  assert.ok(full.length >= 5, `${full.length} patterns`);
  for (let e = TR.TR_MIN_CANDLES; e <= C.length; e++) {
    const pats = triangleHistory(C.slice(0, e)).pats, last = e - 1;
    for (const P of pats) { const F = byId.get(P.id), s = asOf(F, last), broke = s.ci != null; assert.deepEqual(P, { ...F, ...s, s: broke ? F.s : 0, np: broke ? F.np : null, tp: broke ? F.tp : null }); }
    for (const F of full) { if (F.born > last) continue; const s = asOf(F, last); assert.equal(pats.some((P) => P.id === F.id), s.end == null || last - s.end <= (s.st === 'void' ? TR.TR_KEEP.void : TR.TR_KEEP.end), `${F.id} at ${last}`); }
  }
});

test('real BTCUSDT M5: every pattern keeps every rule; every form, both ways out and the endings occur', () => {
  const { pats } = triangleHistory(REAL, { all: true }), a = atrSeries(REAL, 14);
  assert.ok(pats.length >= 30, `${pats.length} patterns`);
  for (const P of pats) {
    const span = P.x1 - P.x0, w = at(P.up, P.x0) - at(P.lo, P.x0), du = (P.up.k * span) / w, dv = (P.lo.k * span) / w, eps = 1e-6;
    assert.ok(span >= TR.TR_SPAN[0] && span <= TR.TR_SPAN[1] && P.born === P.x1 + 2 && P.a === a[P.x1] && Math.max(P.up.i, P.lo.i) - P.x0 <= TR.TR_START * span, `${P.id}: size`);
    assert.ok(Math.abs(w - P.w) < eps && w >= TR.TR_WIDE[0] * P.a - eps && w <= TR.TR_WIDE[1] * P.a + eps && dv - du >= TR.TR_CLOSE[0] - eps && dv - du <= TR.TR_CLOSE[1] + eps, `${P.id}: width, closing`);
    const F = TR.TR_FLAT, is = { asc: Math.abs(du) <= F && dv > F, desc: Math.abs(dv) <= F && du < -F, sym: du < -F && dv > F, rise: du > F && dv > du, fall: dv < -F && du < dv };
    assert.deepEqual(NAMES.filter((f) => is[f]), [P.form], `${P.id}: one form, its own`);
    for (let m = P.x0; m <= P.x1; m++) assert.ok(REAL[m].h <= at(P.up, m) + TR.TR_WICK * P.a + eps && REAL[m].l >= at(P.lo, m) - TR.TR_WICK * P.a - eps && REAL[m].c <= at(P.up, m) + eps && REAL[m].c >= at(P.lo, m) - eps, `${P.id}: clean at ${m}`);
    const touch = [];
    for (let j = P.x0; j <= P.x1; j++) for (const s of [1, -1]) {
      const v = (m) => (s > 0 ? REAL[m].h : -REAL[m].l), E = s > 0 ? P.up : P.lo;
      if ([1, 2].every((d) => v(j) > v(j - d) && v(j) >= v(j + d)) && Math.abs(s * v(j) - at(E, j)) <= TR.TR_TOUCH * P.a + eps) touch.push(s);
    }
    assert.ok(touch.filter((s, k) => k && s !== touch[k - 1]).length >= TR.TR_LEGS, `${P.id}: from edge to edge`);
    if (P.ci != null) assert.ok(Math.abs(P.tp - P.np - P.s * P.w) < eps && P.s * (REAL[P.ci].c - P.np) > 0, `${P.id}: break and move`);
  }
  assert.deepEqual([...new Set(pats.map((P) => P.form))].sort(), [...NAMES].sort());
  assert.deepEqual([...new Set(pats.map((P) => P.s))].sort(), [-1, 0, 1]);
  for (const why of TR.TR_WHY) assert.ok(pats.some((P) => P.why === why), why);
});
