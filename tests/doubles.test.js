import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  doubleHistory, doubleReading, DB_ATR, DB_PIVOT, DB_SPAN, DB_DEPTH, DB_EQ, DB_PRIOR, DB_ARM, DB_CONFIRM, DB_RUN, DB_KEEP,
  DB_HOLD, DB_MIN_CANDLES, DB_STATES, DB_WHY, DB_LIVE,
} from '../src/analyzers/doubles.js';
import { INTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { atrSeries } from '../src/analyzers/range.js';
import { DoubleFeed } from '../src/data/doubleFeed.js';
import { doublesOf } from '../src/ui/doubleDraw.js';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { aggregateBars } from '../src/data/barBuilder.js';

/*
 * The double top / bottom engine (src/analyzers/doubles.js) and its feed: an M (a W) found from
 * the swings of finished candles, its life one close at a time (armed, confirmed, void, failed,
 * done), what the chart shows (at most one), the running candle's developing reading, and no
 * repaint: a candle more never moves a pattern. On made-up candles and on real BTCUSDT M5 candles
 * (Binance's public archive, saved in mockups/doubles/data: the app itself never downloads them).
 */

const M = 60_000, M5 = 5 * M, T0 = Date.UTC(2026, 0, 5);
const bar = (i, o, h, l, c, t0 = T0) => ({ t: t0 + i * M5, o, h, l, c });
/** The next candle of C: from the last close to c, its wicks w beyond them. */
function next(C, c, w = 5) {
  const p = C.at(-1);
  C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + w, l: Math.min(p.c, c) - w, c });
  return C;
}
/**
 * The M of these tests: `lead` flat candles at `at` (no swing; every candle 20 high: an ATR of 20),
 * a rise to the first top (high at + 50, index lead + 8), a fall to the trough (low at − 10: the
 * neckline, lead + 14) and a rise to the second top (high at + 50, lead + 20). Depth 3 ATR, the tops
 * alike, height 60, the measured move at − 70.
 */
function mBase({ lead = 30, at = 1000, t0 = T0 } = {}) {
  const m = [];
  for (let i = 0; i < lead; i++) m.push(at);
  for (let k = 0; k <= 8; k++) m.push(at + 5 * k);
  for (let k = 1; k <= 6; k++) m.push(at + 40 - (40 * k) / 6);
  for (let k = 1; k <= 6; k++) m.push(at + (40 * k) / 6);
  return m.map((x, i) => {
    const up = i === 0 || x >= m[i - 1];
    return bar(i, up ? x - 3 : x + 3, x + 10, x - 10, up ? x + 3 : x - 3, t0);
  });
}
/** The M, then a candle to each close of `closes`. */
function withTail(closes, o) {
  const C = mBase(o);
  for (const c of closes) next(C, c);
  return C;
}
/** Every way the M's life can go, from its second top on (index 50), and how it ends. */
const LIFE = {
  armed: { tail: [1030, 1015, 1005], st: 'armed', why: null, ci: null, end: null },
  confirmed: { tail: [1030, 1015, 1000, 980], st: 'confirmed', why: null, ci: 54, end: null }, // a close a quarter ATR beyond
  twoCloses: { tail: [1030, 1015, 1000, 988, 987], st: 'confirmed', why: null, ci: 55, end: null }, // two closes beyond, neither a quarter ATR
  hit: { tail: [1030, 1015, 1000, 980, 960, 945, 925], st: 'done', why: 'hit', ci: 54, end: 57 }, // the measured move (930) reached
  stall: { tail: [1030, 1015, 1000, 980, ...Array.from({ length: 26 }, (_, k) => (k % 2 ? 975 : 982))], st: 'done', why: 'stall', ci: 54, end: 78 },
  back: { tail: [1030, 1015, 1000, 980, 985, 992], st: 'failed', why: 'back', ci: 54, end: 56 }, // a close back at the neckline
  over: { tail: [1030, 1020, 1035, 1055], st: 'void', why: 'over', ci: null, end: 54 }, // a close above the tops
  third: { tail: [1030, 1020, 1030, 1047, 1035, 1025, 1020], st: 'void', why: 'third', ci: null, end: 56 }, // a third swing high at the tops (54)
  time: { tail: [1030, 1020, 1010, 1015, 1005, 1012, 1008, 1015, 1010, 1006, 1012, 1009, 1014], st: 'void', why: 'time', ci: null, end: 62 }, // no break in 12 candles
};
const ID = `T${T0 + 38 * M5}-${T0 + 50 * M5}`;
/** The same candles upside down: a W for an M. */
const flip = (C, at = 2000) => C.map((b) => ({ t: b.t, o: at - b.o, h: at - b.l, l: at - b.h, c: at - b.c }));
const round = (x) => Math.round(x * 100) / 100;
/** Every number in x (deep) is finite. */
const allFinite = (x) => JSON.stringify(x, (k, v) => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k}: ${v}`);
  return v;
});
/** A pattern's state as of candle `last`, from its whole life (the long run). */
const asOf = (f, last) => ({
  st: f.end != null && f.end <= last ? f.st : f.ci != null && f.ci <= last ? 'confirmed' : 'armed',
  why: f.end != null && f.end <= last ? f.why : null,
  ci: f.ci != null && f.ci <= last ? f.ci : null,
  end: f.end != null && f.end <= last ? f.end : null,
});
/** A seeded random walk whose drift changes every 12 candles: tops, bottoms, breaks and failures. */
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
/** Real BTCUSDT M5 candles (Binance's public archive), oldest first. */
const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5
  .map(([t, o, h, l, c]) => ({ t, o, h, l, c }));

test('the rules\' numbers: every limit in ATR or candles, the swings of the I structure', () => {
  assert.equal(DB_PIVOT, INTERNAL_PIVOT);
  assert.equal(DB_ATR, 14);
  assert.deepEqual([DB_SPAN, DB_DEPTH, DB_EQ, DB_PRIOR, DB_ARM, DB_CONFIRM, DB_RUN, DB_KEEP, DB_HOLD],
    [[6, 30], [1, 5], { atr: 0.5, share: 0.25 }, 6, [6, 24], { atr: 0.25, closes: 2 }, 24, { void: 3, end: 6 }, 0.1]);
  assert.equal(DB_MIN_CANDLES, DB_ATR + DB_SPAN[0] + 2 * DB_PIVOT + 2);
  assert.deepEqual(DB_STATES, ['dev', 'armed', 'confirmed', 'void', 'failed', 'done']);
  assert.deepEqual(DB_WHY, ['over', 'third', 'time', 'back', 'hit', 'stall']);
  assert.deepEqual(DB_LIVE, ['break', 'over', 'back', 'hit']);
  for (const x of [DB_SPAN, DB_DEPTH, DB_EQ, DB_ARM, DB_CONFIRM, DB_KEEP, DB_STATES, DB_WHY, DB_LIVE]) assert.ok(Object.isFrozen(x));
});

test('a clean M: one double top, its points, neckline, height and margins in ATR, born two candles after its second top', () => {
  const C = withTail(LIFE.armed.tail);
  const H = doubleHistory(C);
  assert.equal(H.n, C.length);
  assert.equal(H.t, C.at(-1).t);
  assert.equal(H.c, C.at(-1).c);
  assert.ok(H.atr > 0);
  assert.equal(H.pats.length, 1, 'one pattern, nothing from the flat lead-in');
  assert.deepEqual(H.pats[0], {
    id: ID, s: 1, fi: 30, ai: 38, ap: 1050, mi: 44, np: 990, bi: 50, bp: 1050,
    a: 20, tol: 10, h: 60, tp: 930, born: 52, st: 'armed', why: null, ci: null, end: null,
  }, 'the left foot is the last candle at the neckline before the first top; the ATR is the one at the second top');
  const last = C.length - 1;
  assert.deepEqual(doubleReading(H), {
    t: H.t, a: round(H.atr),
    pat: { id: ID, s: 1, st: 'armed', why: null, f: last - 30, p1: last - 38, tr: last - 44, p2: last - 50, ci: null, end: null, p1p: 1050, trp: 990, p2p: 1050, tp: 930, live: null },
  });
  // one candle earlier the second top is not a known swing yet: no pattern (a second top forming is only developing)
  assert.deepEqual(doubleHistory(C.slice(0, 52)).pats, []);
});

test('a clean W: the same rules mirrored, every way its life can go', () => {
  for (const [name, L] of Object.entries(LIFE)) {
    const top = doubleHistory(withTail(L.tail)), bottom = doubleHistory(flip(withTail(L.tail)));
    assert.equal(bottom.pats.length, top.pats.length, name);
    bottom.pats.forEach((B, k) => {
      const T = top.pats[k];
      assert.equal(B.id, `B${T.id.slice(1)}`);
      assert.equal(B.s, -1);
      for (const key of ['ap', 'np', 'bp', 'tp']) assert.equal(B[key], 2000 - T[key], `${name} ${key}`);
      for (const key of ['fi', 'ai', 'mi', 'bi', 'a', 'tol', 'h', 'born', 'st', 'why', 'ci', 'end']) assert.deepEqual(B[key], T[key], `${name} ${key}`);
    });
  }
});

test('its life on finished candles: armed, confirmed (a quarter ATR or two closes), done (the move reached, or stalled), failed (back inside), void (over the tops, a third top, out of time)', () => {
  for (const [name, L] of Object.entries(LIFE)) {
    const C = withTail(L.tail);
    const P = doubleHistory(C).pats.find((p) => p.id === ID);
    assert.deepEqual([P.st, P.why, P.ci, P.end], [L.st, L.why, L.ci, L.end], name);
    // close by close: the state the rules give as of that close, never another
    for (let e = 53; e <= C.length; e++) {
      const Q = doubleHistory(C.slice(0, e)).pats.find((p) => p.id === ID);
      const want = asOf(L, e - 1);
      assert.deepEqual([Q.st, Q.why, Q.ci, Q.end], [want.st, want.why, want.ci, want.end], `${name} at ${e - 1}`);
      for (const key of ['fi', 'ai', 'ap', 'mi', 'np', 'bi', 'bp', 'a', 'tol', 'h', 'tp', 'born']) assert.equal(Q[key], P[key], `${name} ${key} at ${e - 1}`);
    }
  }
  // the reasons are only the known ones, each with its state
  for (const L of Object.values(LIFE)) {
    if (L.st === 'void') assert.ok(['over', 'third', 'time'].includes(L.why));
    if (L.st === 'failed') assert.equal(L.why, 'back');
    if (L.st === 'done') assert.ok(['hit', 'stall'].includes(L.why));
  }
});

test('a finished pattern stays a few candles (void 3, failed or done 6), then it is gone', () => {
  const kept = (L, flat) => {
    const C = withTail(L.tail), out = [];
    for (let k = 0; k <= 9; k++) {
      out.push(doubleHistory(C).pats.some((p) => p.id === ID));
      next(C, flat);
    }
    return out;
  };
  const days = (n) => Array.from({ length: 10 }, (_, k) => k <= n);
  assert.deepEqual(kept(LIFE.over, 1055), days(DB_KEEP.void));
  assert.deepEqual(kept(LIFE.hit, 925), days(DB_KEEP.end));
  assert.deepEqual(kept(LIFE.back, 992), days(DB_KEEP.end));
});

test('no pattern where there is no M: too few candles, a flat market, no range at all, tops not alike, a dip too shallow, no leg in', () => {
  const C = withTail(LIFE.armed.tail);
  for (let n = 0; n < DB_MIN_CANDLES; n++) {
    const H = doubleHistory(C.slice(0, n));
    assert.deepEqual(H, { t: n ? C[n - 1].t : null, n, c: n ? C[n - 1].c : null, atr: null, pats: [], open: [null, null] });
    assert.equal(doubleReading(H, C[n]), null, 'nothing to read yet');
  }
  // a flat market: an ATR, no swing, nothing shown
  const F = doubleHistory(mBase({ lead: 300 }).slice(0, 300));
  assert.equal(F.atr, 20);
  assert.deepEqual([F.pats, F.open], [[], [null, null]]);
  assert.deepEqual(doubleReading(F, { h: 1010, l: 990, c: 1000 }), { t: F.t, a: 20, pat: null });
  // no range at all: no ATR, nothing read
  const still = doubleHistory(Array.from({ length: 100 }, (_, i) => bar(i, 1000, 1000, 1000, 1000)));
  assert.equal(still.atr, null);
  assert.equal(doubleReading(still), null);
  // the M changed in one way at a time (its first top is candle 38)
  const pats = (B) => {
    for (const c of [1030, 1015, 1005]) next(B, c);
    return doubleHistory(B).pats.filter((p) => p.ai === 38);
  };
  const change = (i0, i1, f) => mBase().map((b, i) => (i >= i0 && i <= i1 ? f(b) : b));
  assert.equal(pats(mBase()).length, 1, 'the M itself');
  const up = (d) => (b) => ({ t: b.t, o: b.o + d, h: b.h + d, l: b.l + d, c: b.c + d });
  assert.equal(pats(change(50, 50, up(12))).length, 0, 'the second top 12 above the first (more than half an ATR): not alike');
  assert.equal(pats(change(50, 50, up(9))).length, 1, '9 above: alike');
  assert.equal(pats(change(39, 49, (b) => ({ t: b.t, o: 1043, h: 1046, l: 1040, c: 1043 }))).length, 0, 'a dip of 10 (less than an ATR): no trough');
  assert.equal(pats(change(0, 37, (b) => ({ t: b.t, o: 1035, h: 1045, l: 1025, c: 1035 }))).length, 0, 'never at the neckline before the first top: a shelf, not a top after a rise');
});

test('bad candles (NaN, missing values, not candles) are left out; a gap in time is read as the candles given; every number stays finite', () => {
  const C = withTail(LIFE.hit.tail);
  const dirty = [...C];
  dirty.splice(40, 0, { t: NaN, o: 1, h: 2, l: 0, c: 1 }, null, { ...C[40], h: NaN }, { t: C[40].t, o: 1000 }, 'x', undefined);
  dirty.splice(10, 0, { ...C[10], c: Infinity });
  assert.deepEqual(doubleHistory(dirty), doubleHistory(C));
  allFinite(doubleHistory(dirty).pats);
  // a gap: ten candles of the lead-in missing (a pause in the data): the same pattern by the same times, at indices ten less
  const P = doubleHistory(C).pats[0], G = doubleHistory([...C.slice(0, 5), ...C.slice(15)]).pats[0];
  assert.equal(G.id, P.id);
  for (const k of ['ap', 'np', 'bp', 'tp', 'h', 'a', 'tol', 'st', 'why']) assert.equal(G[k], P[k], k);
  for (const k of ['fi', 'ai', 'mi', 'bi', 'born', 'ci', 'end']) assert.equal(G[k], P[k] - 10, k);
  // a running candle with a NaN: read as no running candle
  const H = doubleHistory(mBase().slice(0, 50));
  assert.equal(doubleReading(H, { h: 1048, l: 1033, c: 1044 }).pat.st, 'dev');
  assert.deepEqual(doubleReading(H, { h: 1048, l: NaN, c: 1044 }), doubleReading(H, null));
  // nothing usable
  for (const bad of [undefined, null, 'x', 1, {}, [null, 1, 'x']]) {
    const B = doubleHistory(bad);
    assert.deepEqual([B.n, B.pats, B.open], [0, [], [null, null]]);
    assert.equal(doubleReading(B), null);
  }
  for (const bad of [undefined, null, 'x', {}, { pats: null, atr: 20, n: 5 }, { pats: [], atr: 0, n: 5 }, { pats: [], atr: NaN, n: 5 }, { pats: [], atr: 20, n: 0 }]) {
    assert.equal(doubleReading(bad), null);
  }
});

test('what the chart shows: at most one pattern; a confirmed one first, then an armed one, then a second top forming now, then one that just finished; the newest of its kind; an armed top and an armed bottom at once (boxed): neither armed one', () => {
  const H = doubleHistory(mBase().slice(0, 50)); // no pattern, a second top forming (H.open)
  const base = { s: 1, fi: 10, ai: 15, ap: 1050, mi: 20, np: 990, bi: 25, bp: 1050, a: 20, tol: 10, h: 60, tp: 930, born: 27, st: 'armed', why: null, ci: null, end: null };
  const P = (id, o = {}) => ({ ...base, id, ...o });
  const show = (pats, run = null) => doubleReading({ ...H, pats }, run).pat?.id ?? null;
  const forming = { h: 1048, l: 1033, c: 1044 };
  const conf = P('C', { st: 'confirmed', ci: 30 }), conf2 = P('C2', { st: 'confirmed', ci: 33 }), armed = P('A', { born: 40 });
  const armed2 = P('A2', { born: 44 }), bottom = P('W', { s: -1, ap: 990, np: 1050, bp: 990, tp: 1110, born: 41 });
  const done = P('D', { st: 'done', why: 'hit', ci: 30, end: 35 }), gone = P('V', { st: 'void', why: 'over', end: 38 });
  assert.equal(show([armed, conf]), 'C', 'confirmed before armed, even an older one');
  assert.equal(show([conf, conf2]), 'C2', 'the newest confirmed');
  assert.equal(show([armed2, armed]), 'A2', 'the newest armed');
  assert.equal(show([done, armed]), 'A', 'armed before finished');
  assert.equal(show([done, gone]), 'V', 'the newest finished');
  assert.equal(show([armed, bottom]), null, 'boxed: neither armed one');
  assert.equal(show([armed, bottom, done]), 'D', 'boxed: the finished one instead');
  assert.equal(show([armed, bottom, conf]), 'C', 'a confirmed one is shown, boxed or not');
  assert.equal(show([], forming), `T${T0 + 38 * M5}-?`, 'a second top forming now');
  assert.equal(show([done], forming), `T${T0 + 38 * M5}-?`, 'forming before finished');
  assert.equal(show([armed], forming), 'A', 'armed before forming');
  assert.equal(show([armed, bottom], forming), `T${T0 + 38 * M5}-?`, 'boxed: forming');
  assert.equal(show([done]), 'D', 'no running candle: nothing forming');
  // the newest finished candle's offsets, and nothing changes but `live` with the running candle
  const R = doubleReading({ ...H, pats: [conf] });
  assert.deepEqual(R.pat, { id: 'C', s: 1, st: 'confirmed', why: null, f: 39, p1: 34, tr: 29, p2: 24, ci: 19, end: null, p1p: 1050, trp: 990, p2p: 1050, tp: 930, live: null });
});

test('the running candle: developing marks only (the neckline giving way now, the tops given way now, back inside now, the move reached now), held until price is clearly back; the pattern never changes inside a candle', () => {
  const H = doubleHistory(withTail(LIFE.armed.tail)), hold = DB_HOLD * 20;
  const run = (c, h = c + 2, l = c - 2) => ({ h, l, c });
  const live = (X, r, prev = null) => doubleReading(X, r, prev).pat.live;
  assert.equal(live(H, run(1005)), null);
  assert.equal(live(H, run(985)), 'break');
  const was = doubleReading(H, run(985));
  assert.equal(live(H, run(990 + hold / 2), was), 'break', 'held: not clearly back');
  assert.equal(live(H, run(990 + hold / 2)), null, 'no last frame: back');
  assert.equal(live(H, run(990 + 2 * hold), was), null, 'clearly back');
  assert.equal(live(H, run(990 + hold / 2), { ...was, pat: { ...was.pat, id: 'another' } }), null, 'another pattern\'s mark is not held');
  assert.equal(live(H, run(1052)), 'over');
  const over = doubleReading(H, run(1052));
  assert.equal(live(H, run(1050 - hold / 2), over), 'over');
  assert.equal(live(H, run(1050 - hold / 2)), null);
  const strip = (R) => ({ ...R, pat: { ...R.pat, live: null } });
  for (const c of [900, 985, 1005, 1052, 1200]) assert.deepEqual(strip(doubleReading(H, run(c))), doubleReading(H), `the pattern at a running close of ${c}`);
  // confirmed: back inside now, the move reached now
  const K = doubleHistory(withTail(LIFE.confirmed.tail));
  assert.equal(live(K, run(975)), null);
  assert.equal(live(K, run(991)), 'back');
  const back = doubleReading(K, run(991));
  assert.equal(live(K, run(990 - hold / 2), back), 'back');
  assert.equal(live(K, run(990 - hold / 2)), null);
  assert.equal(live(K, run(940, 945, 929)), 'hit');
  assert.equal(live(K, run(940, 945, 931)), null);
  // a finished pattern has no developing mark
  assert.equal(live(doubleHistory(withTail(LIFE.back.tail)), run(985)), null);
  assert.equal(live(doubleHistory(withTail(LIFE.hit.tail)), run(900, 905, 880)), null);
});

test('a second top forming now: drawn from the running candle or a recent one, never kept; none past the tops; held a little at its lower edge', () => {
  const C = mBase().slice(0, 50), H = doubleHistory(C), last = 49;
  assert.deepEqual(H.pats, []);
  const [O] = H.open;
  assert.equal(O.id, `T${C[38].t}-?`, 'the id of its first top: the pattern it becomes keeps it');
  assert.ok(ID.startsWith(O.id.slice(0, -1)));
  assert.deepEqual(doubleReading(H, { h: 1048, l: 1033, c: 1044 }).pat, {
    id: O.id, s: 1, st: 'dev', why: null, f: last - 30, p1: last - 38, tr: last - 44, p2: -1, ci: null, end: null,
    p1p: 1050, trp: 990, p2p: 1048, tp: null, live: null,
  }, 'on the running candle');
  const recent = doubleReading(H, { h: 1030, l: 1020, c: 1025 }).pat;
  assert.deepEqual([recent.p2, recent.p2p], [0, 1043.33], 'below the zone now: the newest finished candle\'s high is the one forming');
  assert.equal(doubleReading(H, { h: 1070, l: 1033, c: 1065 }).pat, null, 'past the tops: none');
  // its lower edge (the first top less its tolerance): held by the last frame, a little
  const E = doubleHistory(mBase().slice(0, 49));
  const dev = doubleReading(E, { h: 1041, l: 1030, c: 1035 });
  assert.equal(dev.pat.st, 'dev');
  assert.equal(doubleReading(E, { h: 1039, l: 1030, c: 1035 }).pat, null);
  assert.equal(doubleReading(E, { h: 1039, l: 1030, c: 1035 }, dev).pat.st, 'dev', 'held');
  assert.equal(doubleReading(E, { h: 1037, l: 1030, c: 1035 }, dev).pat, null, 'clearly below');
  // never kept: the history is the same whatever the running candle did
  assert.deepEqual(doubleHistory(C), H);
});

test('no repaint on real data: at every close, reading the newest 999 finished candles as the app does, every pattern is the very one of a single long run (points, prices, margins, state as of that close); every reading is whole', () => {
  const full = doubleHistory(REAL, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  const KEPT = 999;
  let checks = 0, shown = 0;
  const states = new Set();
  for (let e = KEPT; e <= REAL.length; e++) {
    const off = e - KEPT, last = e - 1, H = doubleHistory(REAL.slice(off, e));
    for (const p of H.pats) {
      const f = byId.get(p.id);
      assert.ok(f, `${p.id} at ${last}: not in the long run`);
      const s = asOf(f, last);
      assert.deepEqual(
        [p.fi + off, p.ai + off, p.mi + off, p.bi + off, p.born + off, p.ap, p.np, p.bp, p.tp, p.h, p.a, p.tol, p.st, p.why, p.ci == null ? null : p.ci + off, p.end == null ? null : p.end + off],
        [f.fi, f.ai, f.mi, f.bi, f.born, f.ap, f.np, f.bp, f.tp, f.h, f.a, f.tol, s.st, s.why, s.ci, s.end], `${p.id} at ${last}`);
      checks++;
    }
    const run = REAL[e];
    const R = doubleReading(H, run ? { h: run.h, l: run.l, c: run.c } : null), D = doublesOf(R);
    assert.ok(R && D, `a reading at ${last}`);
    assert.equal(D.pat == null, R.pat == null, `the picture takes the reading whole at ${last}`);
    if (R.pat) { shown++; states.add(R.pat.st); }
  }
  assert.ok(checks >= 500, `${checks} comparisons`);
  assert.ok(shown >= 300, `${shown} closes with a pattern shown`);
  for (const st of DB_STATES) assert.ok(states.has(st), `${st} shown at some close`);
  // the same candles always give the same patterns
  assert.deepEqual(doubleHistory(REAL.slice(-999)), doubleHistory(REAL.slice(-999)));
});

test('no repaint on a long random walk: close by close from its first candle, a pattern never moves and is never taken back', () => {
  const C = walk(900);
  const full = doubleHistory(C, { all: true }), byId = new Map(full.pats.map((p) => [p.id, p]));
  assert.ok(full.pats.length >= 10, `${full.pats.length} patterns`);
  let checks = 0;
  for (let e = DB_MIN_CANDLES; e <= C.length; e++) {
    const H = doubleHistory(C.slice(0, e)), last = e - 1;
    for (const p of H.pats) {
      const f = byId.get(p.id);
      assert.ok(f, p.id);
      const { ft, ...whole } = f;
      assert.deepEqual(p, { ...whole, ...asOf(f, last) }, `${p.id} at ${last}`);
      checks++;
    }
    // every pattern born by now and not long finished is there
    for (const f of full.pats) {
      if (f.born > last) continue;
      const s = asOf(f, last), keep = s.end == null || last - s.end <= (s.st === 'void' ? DB_KEEP.void : DB_KEEP.end);
      assert.equal(H.pats.some((p) => p.id === f.id), keep, `${f.id} at ${last}`);
    }
  }
  assert.ok(checks >= 100, `${checks} comparisons`);
});

test('real BTCUSDT M5: every pattern keeps every rule (swings, size, an M, depth, alike tops, a leg in), both kinds and every ending occur', () => {
  const H = doubleHistory(REAL, { all: true }), atr = atrSeries(REAL, DB_ATR), k = DB_PIVOT;
  const ext = (b, s) => (s > 0 ? b.h : -b.l), opp = (b, s) => (s > 0 ? b.l : -b.h);
  const swing = (j, s) => { for (let d = 1; d <= k; d++) if (!(ext(REAL[j], s) > ext(REAL[j - d], s) && ext(REAL[j], s) >= ext(REAL[j + d], s))) return false; return true; };
  assert.ok(H.pats.length >= 50, `${H.pats.length} patterns`);
  assert.equal(new Set(H.pats.map((p) => p.id)).size, H.pats.length, 'one pattern an id');
  const tops = new Set();
  for (const p of H.pats) {
    const s = p.s, va = s * p.ap, vb = s * p.bp, vn = s * p.np, span = p.bi - p.ai, depth = Math.min(va, vb) - vn;
    assert.equal(p.id, `${s > 0 ? 'T' : 'B'}${REAL[p.ai].t}-${REAL[p.bi].t}`);
    assert.ok(swing(p.ai, s) && swing(p.bi, s), `${p.id}: both tops are swings`);
    assert.equal(p.ap, s > 0 ? REAL[p.ai].h : REAL[p.ai].l);
    assert.equal(p.bp, s > 0 ? REAL[p.bi].h : REAL[p.bi].l);
    assert.ok(span >= DB_SPAN[0] && span <= DB_SPAN[1], `${p.id}: ${span} candles`);
    assert.equal(p.a, atr[p.bi], 'the ATR at the second top');
    for (let m = p.ai + 1; m < p.bi; m++) assert.ok(ext(REAL[m], s) <= Math.min(va, vb), `${p.id}: nothing between reaches the lower top`);
    assert.equal(vn, Math.min(...REAL.slice(p.ai + 1, p.bi).map((b) => opp(b, s))), 'the neckline is the trough');
    assert.equal(opp(REAL[p.mi], s), vn);
    assert.ok(depth >= DB_DEPTH[0] * p.a - 1e-9 && depth <= DB_DEPTH[1] * p.a + 1e-9, `${p.id}: depth ${depth / p.a} ATR`);
    assert.equal(p.tol, Math.min(DB_EQ.atr * p.a, DB_EQ.share * depth));
    assert.ok(Math.abs(va - vb) <= p.tol + 1e-9, `${p.id}: tops alike`);
    assert.ok(p.fi < p.ai && p.fi >= p.ai - Math.max(span, DB_PRIOR) && opp(REAL[p.fi], s) <= vn, `${p.id}: a leg in`);
    assert.equal(p.h, (va + vb) / 2 - vn);
    assert.equal(p.tp, s * (vn - p.h));
    assert.equal(p.born, p.bi + k, 'born when its second top is known');
    assert.ok(!tops.has(`${s}${p.ai}`) && !tops.has(`${s}${p.bi}`), `${p.id}: a swing is a top of one pattern only`);
    tops.add(`${s}${p.ai}`).add(`${s}${p.bi}`);
    // its life, as the rules say
    if (p.st === 'void') assert.ok(['over', 'third', 'time'].includes(p.why) && p.ci == null && p.end > p.bi);
    if (p.st === 'failed') assert.ok(p.why === 'back' && p.ci > p.bi && p.end > p.ci);
    if (p.st === 'done') assert.ok(['hit', 'stall'].includes(p.why) && p.ci > p.bi && p.end >= p.ci);
    if (p.st === 'confirmed' || p.st === 'armed') assert.ok(p.why == null && p.end == null);
    if (p.ci != null) assert.ok(p.ci - p.bi <= Math.min(DB_ARM[1], Math.max(DB_ARM[0], span)), `${p.id}: confirmed in time`);
    if (p.st === 'done' && p.why === 'stall') assert.equal(p.end - p.ci, DB_RUN);
  }
  assert.ok(H.pats.some((p) => p.s > 0) && H.pats.some((p) => p.s < 0), 'tops and bottoms');
  for (const why of DB_WHY) assert.ok(H.pats.some((p) => p.why === why), `some end '${why}'`);
});

test('the feed: no history, nothing; the last reading of the same candle holds a developing mark; a new candle starts afresh', () => {
  const H = doubleHistory(withTail(LIFE.armed.tail)), run = (c) => ({ h: c + 2, l: c - 2, c });
  const feed = new DoubleFeed();
  assert.equal(feed.value(), null);
  assert.equal(feed.value({ history: null, running: run(985) }), null);
  assert.equal(feed.value({ history: H, running: run(985) }).pat.live, 'break');
  assert.equal(feed.value({ history: H, running: run(991) }).pat.live, 'break', 'held: not clearly back yet');
  assert.equal(feed.value({ history: H, running: run(993) }).pat.live, null, 'clearly back');
  feed.value({ history: H, running: run(985) });
  assert.equal(feed.value({ history: { ...H, t: H.t + M5 }, running: run(991) }).pat.live, null, 'a new candle: the old mark is not carried over');
  feed.value({ history: H, running: run(985) });
  assert.equal(feed.value({ history: null }), null);
  assert.equal(feed.value({ history: H, running: run(991) }).pat.live, null, 'no history in between: afresh');
  assert.deepEqual(feed.value({ history: H, running: null }), doubleReading(H));
});

test('boundaries: the engine, its feed and its drawing make no request, keep nothing and write no word; the engine takes only the ATR and the swing size from the other engines', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const files = ['../src/analyzers/doubles.js', '../src/data/doubleFeed.js', '../src/ui/doubleDraw.js'];
  const src = files.map(read).join('\n');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB', 'setInterval', 'setTimeout', 'Date.now', 'fillText', 'globalAlpha']) {
    assert.ok(!src.includes(word), `no ${word}`);
  }
  const imports = [...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [['./range.js', 'atrSeries'], ['./structure.js', 'INTERNAL_PIVOT'], ['../analyzers/doubles.js', 'doubleReading']]);
  const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const word of ['buy', 'sell', 'entry', 'stop', 'target', 'profit', 'reliable', 'signal', 'win']) {
    assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(code), `no ${word} in the code: geometry, not advice`);
  }
});

/** An exchange that counts every request and answers with nothing. */
function exchange() {
  const calls = [];
  const rec = (name) => async () => { calls.push(name); return []; };
  return { calls, klines: rec('klines'), klineRange: rec('klineRange'), serverTime: async () => { calls.push('serverTime'); return Date.now(); } };
}
const waitFor = async (f, ms = 2000) => {
  for (const end = Date.now() + ms; !f();) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
};

test('the M5 engine makes the history once per candle from the same finished candles as the chart, with no request of its own', async () => {
  const ex = exchange();
  const feed = new MarketDataManager({ onChange: () => {}, exchange: ex });
  const m5 = feed.engines.M5;
  const T = Date.UTC(2026, 0, 5, 8), open0 = T + 5 * M, next0 = T + 10 * M;
  m5.session = new CandleSession(open0, 100_000, null, 'M5');
  m5.synced = true;
  m5.builder.reset(next0, 100_000);
  const kept = [];
  for (let t = open0, p = 100_000; t < next0; t += 1000) {
    const o = p; p += Math.sin(t / 7000) * 3;
    kept.push({ t, o, h: Math.max(o, p) + 1, l: Math.min(o, p) - 1, c: p, v: 0.5, bv: 0.3, n: 3 });
  }
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  const lead = 230, leg = mBase({ lead, at: 100_000, t0: open0 - (lead + 24) * M5 });
  for (const c of [100_030, 100_015, 100_005]) next(leg, c);
  const candles = [...leg.map((b) => ({ ...b, v: 30, bv: 15, n: 9 })), { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }];
  m5.pre = { openTime: next0, at: next0 - 30_000, bars: { candles } };
  feed.now = () => next0 + 200;
  feed.socket.onMessage('aggTrade', { a: 1, p: '100123', q: '0.4', T: next0 + 100, E: next0 + 100, m: false, f: 1, l: 1 });
  await waitFor(() => m5.synced && !m5.syncing);
  assert.deepEqual(ex.calls, [], 'no request');
  const finished = [...candles.slice(0, -1), aggregateBars(kept, 5 * M)[0]];
  assert.deepEqual(m5.ctx.dbl, doubleHistory(finished));
  assert.equal(m5.ctx.dbl.t, open0, 'up to the candle that just closed');
  assert.ok(m5.ctx.dbl.pats.some((p) => p.id === `T${leg[lead + 8].t}-${leg[lead + 20].t}`), 'the M');
  // the rest of the context is as it was
  assert.ok('tl' in m5.ctx && 'rsi' in m5.ctx && 'vol' in m5.ctx);
});
