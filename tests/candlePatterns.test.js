import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { candleHistory, candleReading, CD_ATR, CD_LEG, CD_LOW, CD_KEEP, CD_SPAN, CD_MIN_CANDLES, PIN, STAR, INSIDE } from '../src/analyzers/candlePatterns.js';
import { engulfHistory, engulfReading, EG_KEEP } from '../src/analyzers/engulfing.js';
import { atrSeries } from '../src/analyzers/range.js';
import { engulfOf } from '../src/ui/engulfDraw.js';

/*
 * The candle patterns' engine (src/analyzers/candlePatterns.js): the pin bar (hammer, shooting star), the morning and the evening star, the inside bar; found on
 * finished candles only, never repainted; which of them, and of the engulfings, the chart shows. On made-up candles and on real BTCUSDT M5 candles (Binance's
 * public archive, saved in mockups/doubles/data: the app never downloads them).
 */

const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);
const bar = (i, x, up) => ({ t: T0 + i * M5, o: up ? x - 3 : x + 3, h: x + 10, l: x - 10, c: up ? x + 3 : x - 3 });
const at = (i, o, h, l, c) => ({ t: T0 + i * M5, o, h, l, c });
/** 30 flat candles at 1000 (an ATR of about 20) and a fall of four (30..33, the last close 945). */
const fall = () => [...Array(30).fill(1000), 990, 975, 960, 948].map((x, i) => bar(i, x, i < 30 ? i % 2 === 0 : false));
const PI = 34, SI = 36, II = 31;
/** The hammer (34: low 915), the morning star (34..36: low 915, high 947), the inside bar after 30 flat candles (30 the mother: 985..1020, 31). */
const hammer = (fix = {}) => [...fall(), { ...at(PI, 945, 949, 915, 947), ...fix }];
const star = ({ x = {}, y = {}, z = {} } = {}) => [...fall(), { ...at(34, 945, 947, 921, 923), ...x }, { ...at(35, 923, 928, 915, 925), ...y }, { ...at(SI, 925, 944, 923, 942), ...z }];
const inside = ({ m = {}, b = {} } = {}) => [...fall().slice(0, 30), { ...at(30, 1000, 1020, 985, 1018), ...m }, { ...at(II, 1016, 1018, 1008, 1010), ...b }];
const flip = (C, mid = 2000) => C.map((b) => ({ t: b.t, o: mid - b.o, h: mid - b.l, l: mid - b.h, c: mid - b.c }));
function then(C, closes, w = 2) {
  for (const c of closes) { const p = C.at(-1); C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + w, l: Math.min(p.c, c) - w, c }); }
  return C;
}
const kinds = (C) => candleHistory(C, { all: true }).pats.map((P) => [P.kind, P.s, P.i]);
const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));

test('the rules\' numbers: every limit in ATR, candles or shares; they stay as long as an engulfing does', () => {
  assert.deepEqual([CD_ATR, CD_LOW, { ...CD_LEG }, CD_MIN_CANDLES], [14, 12, { candles: 6, atr: 2 }, CD_ATR + CD_LEG.candles + 3]);
  assert.deepEqual([{ ...PIN }, { ...STAR }, { ...INSIDE }], [{ size: 1, tail: 0.6, body: 2, nose: 0.2 }, { body: 0.6, small: 0.35, back: 0.5 }, { mother: 1.5, size: 0.5, wait: 6, keep: 3 }]);
  assert.deepEqual({ ...CD_KEEP }, { ...EG_KEEP });
  assert.deepEqual({ ...CD_SPAN }, { pin: 1, star: 3, in: 2, eng: 2 });
  for (const x of [CD_LEG, CD_KEEP, CD_SPAN, PIN, STAR, INSIDE]) assert.ok(Object.isFrozen(x));
});

test('a hammer, a morning star, an inside bar, each whole; a shooting star and an evening star: the mirror; not there a candle earlier', () => {
  for (const [C, kind, i, hi, lo, a0] of [[hammer(), 'pin', PI, 949, 915, PI - 1], [star(), 'star', SI, 947, 915, SI - 3]]) {
    const a = atrSeries(C, CD_ATR), t = T0 + i * M5;
    assert.deepEqual(candleHistory(C), { t: C.at(-1).t, n: C.length, atr: a.at(-1), pats: [{ id: `${kind}+${t}`, kind, s: 1, i, hi, lo, a: a[a0], st: 'fresh', end: null }] });
    assert.deepEqual(candleReading(candleHistory(C)).turn, { t: C.at(-1).t, a: Math.round(a.at(-1) * 100) / 100, pat: { kind, id: `${kind}+${t}`, s: 1, st: 'fresh', at: 0, k: CD_SPAN[kind], end: null, hi, lo } });
    assert.deepEqual(candleHistory(flip(C)).pats, [{ id: `${kind}-${t}`, kind, s: -1, i, hi: 2000 - lo, lo: 2000 - hi, a: a[a0], st: 'fresh', end: null }]);
    assert.deepEqual(candleHistory(C.slice(0, -1)).pats, [], 'the running candle is never read');
    assert.equal(candleHistory(C, { all: true }).pats[0].t, t);
  }
  const C = inside(), a = atrSeries(C, CD_ATR), t = T0 + II * M5;
  assert.deepEqual(candleHistory(C).pats, [{ id: `in${t}`, kind: 'in', s: 0, i: II, hi: 1020, lo: 985, a: a[29], st: 'fresh', end: null }]);
  assert.deepEqual(candleReading(candleHistory(C)).inside.pat, { kind: 'in', id: `in${t}`, s: 0, st: 'fresh', at: 0, k: 2, end: null, hi: 1020, lo: 985 });
  assert.equal(candleReading(candleHistory(C)).turn.pat, null);
});

test('each rule of the pin bar, one at a time: too small, the tail too short, the body too large, a nose, no leg, not the lowest low', () => {
  const none = (C) => assert.deepEqual(kinds(C), []);
  assert.deepEqual(kinds(hammer()), [['pin', 1, PI]]);
  assert.deepEqual(kinds(hammer({ o: 947, c: 945 })), [['pin', 1, PI]], 'its body may fall too');
  none(hammer({ h: 947.5, l: 931 })); // under PIN.size ATR
  none(hammer({ o: 937.8, c: 947.8, h: 955 })); // the tail (0.57) under PIN.tail of it
  none(hammer({ o: 939.8, c: 954.2, h: 955 })); // the tail (0.62) under PIN.body bodies (0.36)
  none(hammer({ o: 941, c: 943, h: 955 })); // a nose (0.3) over PIN.nose of it
  none([...fall().slice(0, 30), at(30, 1000, 1003, 975, 1001)]); // no leg before it
  const C = hammer(); C[PI - 3] = { ...C[PI - 3], l: 910 };
  assert.ok(!kinds(C).some(([, , i]) => i === PI), 'a lower low among the last CD_LOW candles');
  const D = hammer(); D[PI - CD_LOW] = { ...D[PI - CD_LOW], l: 910 };
  assert.deepEqual(kinds(D).filter(([, , i]) => i === PI), [['pin', 1, PI]], 'older than CD_LOW candles: not looked at');
});

test('each rule of the star, one at a time: a weak first or last candle, a middle one that is not small, not half taken back, no leg', () => {
  const none = (C) => assert.deepEqual(kinds(C).filter(([k]) => k === 'star'), []);
  assert.deepEqual(kinds(star()), [['star', 1, SI]]);
  none(star({ x: { o: 933 } })); // the first body under STAR.body ATR
  none(star({ y: { c: 932, h: 933 }, z: { o: 932, c: 942 } })); // the middle body over STAR.small of the first
  none(star({ z: { c: 933 } })); // it closes under the middle of the first body (934)
  none(star({ z: { o: 934, c: 943 } })); // the last body under STAR.body ATR
  assert.deepEqual(kinds(star({ y: { c: 921, l: 915 }, z: { o: 921 } })), [['star', 1, SI]], 'the middle one may go either way');
  const flat = fall().slice(0, 30);
  none([...flat, at(30, 1000, 1002, 978, 980), at(31, 980, 984, 976, 981), at(32, 981, 999, 979, 996)]);
});

test('each rule of the inside bar: a small mother, not inside, not small; it waits for a close beyond the mother, that gives it its side, or it just goes', () => {
  const none = (C) => assert.deepEqual(kinds(C).filter(([k]) => k === 'in'), []);
  none(inside({ m: { h: 1013, c: 1012 }, b: { o: 1010, h: 1011, l: 1003, c: 1004 } })); // the mother under INSIDE.mother ATR
  none(inside({ b: { h: 1020 } })); // its high is not under the mother's
  none(inside({ b: { l: 985 } }));
  none(inside({ b: { l: 1000 } })); // over INSIDE.size of the mother
  const run = (closes) => { const C = then(inside(), closes), H = candleHistory(C), P = H.pats.find((p) => p.i === II), R = candleReading(H).inside.pat; return { P, R: R && R.at === C.length - 1 - II ? R : null }; };
  for (const [closes, s] of [[[1015, 1022], 1], [[1005, 990, 983], -1]]) {
    const { P, R } = run(closes);
    assert.deepEqual([P.s, P.st, P.end], [s, 'fresh', II + closes.length], 'the first close beyond the mother');
    assert.deepEqual([R.s, R.end], [s, 0]);
    assert.ok(run([...closes, ...Array(INSIDE.keep).fill(closes.at(-1))]).R, 'kept a little after');
    assert.equal(run([...closes, ...Array(INSIDE.keep + 1).fill(closes.at(-1))]).R, null);
  }
  const waits = Array(INSIDE.wait).fill(1012);
  assert.equal(run(waits).R.s, 0, 'still waiting');
  assert.equal(run([...waits, 1012]).R, null, 'its time is up');
  assert.deepEqual([run([...waits, 1030]).P.s, run([...waits, 1030]).P.end], [0, null], 'a close beyond after that gives it no side');
});

test('no second inside bar is looked for while one waits in its mother', () => {
  const C = inside(); // (a small candle inside the inside bar's own: its mother is not large; make one inside the first mother that is)
  C.push(at(32, 1010, 1019, 986, 990), at(33, 990, 996, 989, 994));
  assert.deepEqual(kinds(C).filter(([k]) => k === 'in'), [['in', 0, II]]);
});

test('the life of a hammer: fresh from its close, failed at a close under its low, kept 12 candles (a failed one 3 after it failed)', () => {
  const C = then(hammer(), [946, 940, 930, 913, 920, 926, 930, 932, 931, 933, 934, 935, 936, 937]), fail = PI + 4;
  for (let e = PI + 1; e <= C.length; e++) {
    const last = e - 1, H = candleHistory(C.slice(0, e)), P = H.pats.find((p) => p.kind === 'pin' && p.i === PI), R = candleReading(H).turn.pat;
    assert.equal(!!P, last - PI <= CD_KEEP.fresh, `${last}`);
    if (P) assert.deepEqual([P.st, P.end], last >= fail ? ['failed', fail] : ['fresh', null]);
    const shown = last < fail || last - fail <= CD_KEEP.failed;
    if (R?.kind === 'pin' && last - R.at === PI) assert.ok(shown, `shown at ${last}`); else assert.ok(!shown, `not shown at ${last}`);
  }
});

test('which ones the chart shows: the newest of engulfings, pin bars and stars (of one candle the star, then the engulfing); an older one never comes back; an inside bar next to it, but not on a candle of it', () => {
  const H0 = { t: 1, n: 100, atr: 20 }, last = 99, P = (kind, i, o = {}) => ({ id: `${kind}${i}`, kind, s: 1, i, hi: 10, lo: 5, a: 20, st: 'fresh', end: null, ...o });
  const { kind: k, ...eng } = P('eng', 95);
  const read = (pats, eg = []) => { const R = candleReading({ ...H0, pats }, { ...H0, pats: eg }); return [R.turn.pat?.id ?? null, R.inside.pat?.id ?? null]; };
  assert.deepEqual(read([P('pin', 90), P('star', 97)], [eng]), ['star97', null]);
  assert.deepEqual(read([P('pin', 90)], [eng]), ['eng95', null]);
  assert.deepEqual(read([P('star', 95)], [eng]), ['star95', null]);
  assert.deepEqual(read([P('pin', 95)], [eng]), ['eng95', null]);
  assert.deepEqual(read([P('pin', 90)], [{ ...eng, i: 93, st: 'failed', end: last - CD_KEEP.failed - 1 }]), [null, null], 'the newest is gone: nothing, not the older one');
  assert.deepEqual(read([P('pin', 90), P('in', 96)]), ['pin90', 'in96']);
  assert.deepEqual(read([P('pin', 95), P('in', 96)]), ['pin95', null], 'they share a candle');
  assert.deepEqual(read([P('star', 98), P('in', 95)]), ['star98', 'in95'], 'the star begins right after it');
  assert.deepEqual(read([P('star', 98), P('in', 96)]), ['star98', null]);
  // the engulfing as its own engine reads it, with its kind and how many candles it has; histories of other candles are not mixed
  const C = REAL.slice(0, 999), E = engulfHistory(C);
  for (let e = 700; e < 999; e++) {
    const h = candleHistory(C.slice(0, e)), eg = engulfHistory(C.slice(0, e)), own = engulfReading(eg).pat, got = candleReading({ ...h, pats: [] }, eg).turn.pat;
    assert.deepEqual(got, own && { kind: 'eng', k: 2, ...own });
  }
  assert.equal(candleReading({ ...candleHistory(C), pats: [] }, { ...E, t: E.t + 1, pats: [{ ...eng, i: E.n - 1 }] }).turn.pat, null);
  assert.equal(candleReading(candleHistory(C), null).turn.t, C.at(-1).t);
});

test('nothing where there is none: too few candles, a flat market; bad candles left out', () => {
  assert.deepEqual([candleHistory([]).pats, candleHistory(null).n, candleHistory(hammer().slice(0, CD_MIN_CANDLES - 1)).pats], [[], 0, []]);
  const flat = Array.from({ length: 300 }, (_, i) => bar(i, 1000, i % 2 === 0));
  assert.deepEqual(kinds(flat), []);
  const C = star();
  assert.deepEqual(candleHistory([...C.slice(0, 5), { t: 1, o: 1, h: Infinity, l: 1, c: 1 }, undefined, 'x', ...C.slice(5)]), candleHistory(C));
  for (const bad of [null, {}, { pats: [], atr: NaN, n: 3 }]) assert.equal(candleReading(bad), null);
});

test('no repaint on real data: at every close, reading the newest 999 finished candles as the app does, every pattern is the very one of a single long run; every reading is whole', () => {
  const full = new Map(candleHistory(REAL, { all: true }).pats.map((p) => [p.id, p])), seen = {};
  let checks = 0;
  for (let e = 999; e <= REAL.length; e++) {
    const off = e - 999, last = e - 1, C = REAL.slice(off, e), H = candleHistory(C), R = candleReading(H, engulfHistory(C));
    for (const p of H.pats) {
      // (the oldest candles of a window: an inside bar may wait in a mother the window does not reach back to; far off the chart)
      const f = full.get(p.id), ended = f?.end != null && f.end <= last;
      assert.ok(f, `${p.id} at ${last}: not in the long run`);
      assert.deepEqual([p.s, p.i + off, p.hi, p.lo, p.st, p.end == null ? null : p.end + off], [f.kind === 'in' && !ended ? 0 : f.s, f.i, f.hi, f.lo, f.kind !== 'in' && ended ? 'failed' : 'fresh', ended ? f.end : null], `${p.id} at ${last}`);
      checks++;
    }
    for (const r of [R.turn, R.inside]) {
      assert.deepEqual(engulfOf(r), r, `the picture takes the reading whole at ${last}`);
      if (r.pat) seen[`${r.pat.kind} ${r.pat.st}`] = (seen[`${r.pat.kind} ${r.pat.st}`] ?? 0) + 1;
    }
  }
  assert.ok(checks >= 1000, `${checks} comparisons`);
  for (const k of ['pin fresh', 'pin failed', 'star fresh', 'star failed', 'eng fresh', 'in fresh']) assert.ok(seen[k] > 5, `${k}: ${seen[k]}`);
});

test('real BTCUSDT M5: every pattern keeps every rule; every kind and both sides occur', () => {
  const pats = candleHistory(REAL, { all: true }).pats, a = atrSeries(REAL, CD_ATR), seen = new Set();
  for (const P of pats) {
    seen.add(`${P.kind}${P.s}`);
    const i0 = P.i - CD_SPAN[P.kind] + 1, own = REAL.slice(i0, P.i + 1);
    assert.deepEqual([P.a, P.hi, P.lo], [a[i0 - 1], Math.max(...own.map((b) => b.h)), Math.min(...own.map((b) => b.l))]);
    if (P.kind === 'in') {
      const [m, b] = own;
      assert.ok(b.h < m.h && b.l > m.l && m.h - m.l >= INSIDE.mother * P.a && b.h - b.l <= INSIDE.size * (m.h - m.l));
      if (P.s) assert.ok(P.s > 0 ? REAL[P.end].c > P.hi : REAL[P.end].c < P.lo);
      continue;
    }
    const end = P.s > 0 ? P.lo : P.hi, before = REAL.slice(i0 - CD_LEG.candles, i0);
    assert.ok((P.s > 0 ? Math.max(...before.map((b) => b.h)) - end : end - Math.min(...before.map((b) => b.l))) >= CD_LEG.atr * P.a - 1e-9, `${P.id}: a leg`);
    for (const b of REAL.slice(P.i - CD_LOW + 1, i0)) assert.ok(P.s > 0 ? b.l >= end : b.h <= end, `${P.id}: at its end`);
    if (P.st === 'failed') assert.ok(P.end > P.i && P.end - P.i <= CD_KEEP.fresh && (P.s > 0 ? REAL[P.end].c < end : REAL[P.end].c > end));
  }
  for (const k of ['pin1', 'pin-1', 'star1', 'star-1', 'in0', 'in1', 'in-1']) assert.ok(seen.has(k), [...seen].join());
});
