import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIV, DIV_MIN, divSeries, divergences } from '../src/analyzers/divergence.js';
import { MIDLINE, ownMarks } from '../src/analyzers/midline.js';
import { RSI_PIVOT, RSI_DIV } from '../src/analyzers/rsi.js';
import { DivergenceFeed, runningBar, DIV_ROWS, DIV_HOLD } from '../src/data/divergenceFeed.js';
import { TL_ROW_LAG_MS } from '../src/data/trendlineRowFeed.js';

/*
 * The regular divergences of M1, M5 and M15 (src/analyzers/divergence.js, src/data/divergenceFeed.js) on real BTC/USDT candles with their
 * volumes (mockups/trendlines/data: the app never downloads them): only regular ones, told by the price's and the indicators' own swings,
 * both ways alike; what is sure never changes, what the running candle makes is told apart; and no guess for what is not known.
 */
const DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, TFS = Object.keys(MS), C = Object.fromEntries(TFS.map((id) => [id, DATA[id].map(([t, o, h, l, c, v, , bv]) => ({ t, o, h, l, c, v, bv }))]));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
/** The divergences at the close of candle e, of a window of candles (as the app keeps them). */
const at = (L, e, tf, o) => { const w = L.slice(Math.max(0, e - 399), e + 1); return divergences(w, divSeries(w), tf, o).map((x) => ({ ...x, w })); };
/** A made market: straight legs from price to price, `n` candles each; the volume and who bought, by leg. */
const legs = (...L) => { const out = []; let p = L[0]; for (const [to, n, v = 10, buy = 0.5] of L.slice(1)) { for (let k = 0; k < n; k++) { const o = p, c = p + (to - p) / (n - k); out.push({ t: out.length * 60_000, o, c, h: Math.max(o, c) + 0.2, l: Math.min(o, c) - 0.2, v, bv: v * buy }); p = c; } } return out; };

test('the indicators are the Midline\'s own, to the number, with the periods their measures were taken at', () => {
  assert.deepEqual([MIDLINE.rsi, MIDLINE.dmi, MIDLINE.volume], [14, 8, 14], 'the Midline has new periods: DIV\'s [least, full] must be measured again (mockups/divergence-rows/tools/select.mjs)');
  const L = C.M5.slice(-999), A = divSeries(L), m = ownMarks(L, L.at(-1).t + MS.M5);
  near(A.RSI.at(-1), m[3][0]); near(A.ADX.at(-1), m[2][0]); near(A.VOL.at(-1), m[5][0]); near(A.CVD.at(-1), m[6][0]);
  for (const X of Object.values(A)) assert.equal(X.length, L.length);
  for (const tf of TFS) { const own = Object.keys(DIV[tf]); assert.equal(own.length, 3); assert.ok(own.every((k) => A[k])); }
  assert.deepEqual(Object.keys(DIV.M1), ['RSI', 'CVD', 'VOL']); for (const tf of ['M5', 'M15']) assert.deepEqual(Object.keys(DIV[tf]), ['RSI', 'CVD', 'ADX']);
  // the measures are those the choosing gave (2025; to three figures)
  const OF = { RSI: '3 RSI', CVD: '6 CVD', VOL: '5 Volume (rising share)', ADX: '2 ADX (+DI − −DI)' };
  for (const tf of TFS) { const S = JSON.parse(readFileSync(new URL(`../mockups/divergence-rows/data/select-${tf}.json`, import.meta.url), 'utf8')); assert.deepEqual(Object.keys(DIV[tf]).map((k) => OF[k]).sort(), S.kept.slice().sort()); for (const [k, [least, full]] of Object.entries(DIV[tf])) assert.deepEqual([least, full], [S[2025][OF[k]].least, S[2025][OF[k]].full], `${tf} ${k}`); }
});

test('by hand: a lower low on less and less selling is bullish, the same turned over bearish; without a lower low, or when the indicators go down too, nothing', () => {
  // a hard fall, a bounce, then a slow slide a little lower, then three candles up (the first opens at the low, so the low is its too)
  const bull = legs(200, [203, 40], [197, 40], [200, 30], [185, 6, 60, 0.1], [191, 8], [184, 20, 8, 0.6], [186, 3]), n = bull.length;
  const [x, ...rest] = at(bull, n - 1, 'M1'); assert.equal(rest.length, 0); assert.deepEqual([x.d, x.sure, x.k, x.of, x.names], [1, true, 2, 3, ['RSI', 'CVD']]); assert.ok(x.w[x.j].l < x.w[x.i].l); assert.equal(x.t, bull[n - 3].t); assert.ok(x.n >= 2 && x.pct >= 33);
  const bear = bull.map((b) => ({ ...b, o: 400 - b.o, c: 400 - b.c, h: 400 - b.l, l: 400 - b.h, bv: b.v - b.bv })), [y] = at(bear, n - 1, 'M1'); assert.deepEqual([y.d, y.pct, y.n, y.k, y.t], [-1, x.pct, x.n, x.k, x.t]);
  // the older low stays the lower one (a HIDDEN one, if anything): never told
  const higher = legs(200, [203, 40], [197, 40], [200, 30], [185, 6, 60, 0.1], [191, 8], [186, 20, 8, 0.6], [188, 3]); assert.deepEqual(at(higher, higher.length - 1, 'M1').filter((q) => q.d > 0), []);
  // a lower low as hard as the first: they agree with price
  const hard = legs(200, [203, 40], [197, 40], [200, 30], [192, 14, 8, 0.45], [195, 8], [180, 6, 90, 0.05], [182, 3]); assert.deepEqual(at(hard, hard.length - 1, 'M1').filter((q) => q.d > 0), []);
});

test('on real candles every one is a regular divergence by the rules, both ways alike, and what is sure never changes until it ends', () => {
  const seen = { M1: 0, M5: 0, M15: 0 };
  for (const tf of TFS) {
    const L = C[tf].slice(-2600), P = 2 * L[0].c, A = divSeries(L), turned = L.map((b) => ({ ...b, o: P - b.o, h: P - b.l, l: P - b.h, c: P - b.c, bv: b.v - b.bv })), T = divSeries(turned), sure = new Map();
    for (let e = 200; e < L.length; e++) {
      const w = L.slice(0, e + 1), D = divergences(w, A, tf), M = divergences(turned.slice(0, e + 1), T, tf), key = (x, s = 1) => [s * x.d, x.i, x.j, x.pct, x.n, x.k, x.sure].join();
      assert.deepEqual(M.map((x) => key(x, -1)).sort(), D.map((x) => key(x)).sort()); assert.ok(D.length < 2 || (D[0].j >= D[1].j && D[0].d !== D[1].d));
      for (const { d, i, j, t, k, sure: s, pct, n, of, names } of D) {
        seen[tf]++; const far = (X, q) => { const V = X.slice(q - 1, Math.min(e, q + 1) + 1); return d > 0 ? Math.min(...V) : Math.max(...V); }, low = (q) => (d > 0 ? w[q].l : -w[q].h);
        assert.ok(low(j) < low(i), 'price: a lower low, a higher high'); for (const q of names) assert.ok(d * (far(A[q], j) - far(A[q], i)) >= 0, `${q}: the other way`);
        assert.ok(j - i >= RSI_DIV.minSep && j - i <= RSI_DIV.maxSep); for (let q = i + 1; q <= e; q++) assert.ok(low(q) >= low(j), 'the farthest since, and it holds'); for (const q of [i, j]) for (let m = 1; m <= RSI_PIVOT; m++) assert.ok(low(q - m) >= low(q));
        assert.equal(t, w[j].t); assert.equal(k, e - j); assert.equal(s, k >= RSI_PIVOT); assert.ok(k <= DIV.keep); assert.equal(of, 3); assert.equal(n, names.length); assert.ok(n >= DIV.least && pct >= Math.round(50 * n / 3) && pct <= Math.min(99, Math.round(100 * n / 3)));
        if (s) { const id = `${d}${j}`, now = `${i} ${pct} ${names}`; assert.equal(sure.get(id) ?? now, now); sure.set(id, now); }
      }
    }
    assert.ok(sure.size > 15, `${tf}: ${sure.size}`);
  }
  assert.ok(TFS.every((tf) => seen[tf] > 200), JSON.stringify(seen));
});

test('the running candle: what it says is what its close at that price would, but never sure of itself; an indicator that agreed lets go only at half of its least', () => {
  let lives = 0, kept = 0;
  for (const tf of TFS) for (let e = C[tf].length - 900; e < C[tf].length; e++) {
    const run = at(C[tf], e, tf, { running: true }), shut = at(C[tf], e, tf), last = Math.min(e, 399), say = (L) => L.filter((x) => last - x.j <= DIV.keep).map((x) => [x.d, x.t, x.pct, x.n]);
    assert.deepEqual(say(run), say(shut)); for (const x of run) { assert.equal(x.k, Math.max(0, last - 1 - x.j)); const y = shut.find((q) => q.t === x.t && q.d === x.d); if (y && x.k) assert.equal(y.k, x.k + 1); }
    for (const x of run) if (x.w.length - 1 - x.j <= 2) { lives++; assert.equal(x.sure, false); }
    const w = C[tf].slice(e - 399, e + 1), A = divSeries(w), names = Object.keys(DIV[tf]);
    for (const d of [1, -1]) for (const j of [w.length - 1, w.length - 2]) { const more = divergences(w, A, tf, { running: true, held: { d, t: w[j].t, names } }).find((x) => x.d === d), less = run.find((x) => x.d === d); if (more && !less) { kept++; assert.equal(more.sure, false); assert.equal(more.j, j); } assert.ok(!less || (more && more.n >= less.n)); }
  }
  assert.ok(lives > 30 && kept > 3, `${lives} ${kept}`);
});

/* The feed. Second k of an M1 candle: open → low → high → close, its volume evenly; every 7th without a trade. */
const one = new Map(C.M1.map((b) => [b.t, b]));
function second(t) {
  const m = one.get(t - (t % 60_000)), k = (t % 60_000) / 1000; if (!m) return undefined;
  const p = k < 20 ? m.o + ((m.l - m.o) * k) / 20 : k < 41 ? m.l + ((m.h - m.l) * (k - 20)) / 21 : m.h + ((m.c - m.h) * (k - 41)) / 18;
  return k % 7 === 5 ? { t, o: 1, h: 1, l: 1, c: 1, v: 0, bv: 0, n: 0 } : { t, o: p, h: p, l: p, c: p, v: m.v / 52, bv: m.bv / 52, n: 3 }; // (a price far off where nobody traded)
}
const lists = new Map(), finished = (id, now) => { const end = Math.floor((now - C[id][0].t) / MS[id]), key = id + end; if (!lists.has(key)) lists.set(key, C[id].slice(Math.max(0, end - 999), end)); return lists.get(key); };
const END = C.M5.at(-1).t, world = (now, { late = 0, skip = () => false } = {}) => ({ structures: { state: { M1: { candles: finished('M1', now - late) }, M15: { candles: finished('M15', now - late) } } }, seconds: { bars: { get: (t) => (t + 1000 <= now && t >= now - 600_000 && !skip(t) ? second(t) : undefined) } } });
const read = (now, o, m5 = finished('M5', now - (o?.late ?? 0))) => new DivergenceFeed(world(now, o)).value({ now, m5 });

test('the feed: each row from its own candles and the running one with its volume; the running M5 and M15 candles are their finished minutes and the seconds after them', () => {
  assert.deepEqual(DIV_ROWS.map((r) => [r.id, r.ms]), Object.entries(MS)); let told = 0;
  for (let n = 0; n < 220; n++) {
    const now = END - 37_000 - n * 7 * 60_000 - (n % 9) * 5000, v = read(now), sec = Math.floor(now / 1000) * 1000; assert.deepEqual(Object.keys(v), TFS);
    for (const { id, ms } of DIV_ROWS) {
      const L = finished(id, now), t = L.at(-1).t + ms, run = runningBar({ m1: finished('M1', now), bars: world(now).seconds.bars, open: t, ms, now }), parts = [];
      let s = t; if (id !== 'M1') for (; s + 60_000 <= sec; s += 60_000) parts.push(one.get(s)); for (; s < sec; s += 1000) { const b = second(s); if (b.n) parts.push(b); }
      assert.equal(run.t, t); assert.equal(run.o, parts[0].o); assert.equal(run.c, parts.at(-1).c); assert.equal(run.h, Math.max(...parts.map((b) => b.h))); assert.equal(run.l, Math.min(...parts.map((b) => b.l))); near(run.v, parts.reduce((a, b) => a + b.v, 0)); near(run.bv, parts.reduce((a, b) => a + b.bv, 0));
      const W = [...L, run], [x] = divergences(W, divSeries(W), id, { running: true }); assert.deepEqual(v[id], x ? { d: x.d, pct: x.pct, n: x.n, of: 3, k: x.k, sure: x.sure } : {}); if (x) told++;
    }
  }
  assert.ok(told > 40, `${told}`);
});

test('not known is null, never a guess: no candles, too few, old ones; a second missing leaves the finished candles\' word; while M5\'s are fetched its last ones stay', () => {
  const now = END - 37_000; const NONE = { M1: null, M5: null, M15: null }; assert.deepEqual(new DivergenceFeed().value({ now }), NONE); assert.deepEqual(new DivergenceFeed(world(now)).value({}), NONE); assert.deepEqual(new DivergenceFeed(world(now)).value(), NONE);
  assert.equal(read(now, {}, finished('M5', now).slice(-DIV_MIN + 1)).M5, null); assert.ok(read(now, {}, finished('M5', now).slice(-DIV_MIN)).M5);
  assert.equal(read(now, { late: 3 * MS.M5 }).M5, null); assert.equal(read(now, { late: 3 * MS.M1 }).M1, null); assert.equal(read(now, { late: 3 * MS.M15 }).M15, null); assert.ok(read(now, { late: 3 * MS.M1 }).M15); assert.ok(read(now, { late: MS.M1 }).M1);
  for (let n = 0; n < 60; n++) { const t = END - 21_000 - n * 11 * 60_000, v = read(t, { skip: (s) => s < t - TL_ROW_LAG_MS - 2000 && s >= t - 30_000 }); for (const { id } of DIV_ROWS) { const L = finished(id, t), [x] = divergences(L, divSeries(L), id); assert.deepEqual(v[id], x ? { d: x.d, pct: x.pct, n: x.n, of: 3, k: x.k, sure: x.sure } : {}); } }
  const W = world(now), F = new DivergenceFeed(W), a = F.value({ now, m5: finished('M5', now) }); assert.deepEqual(F.value({ now, m5: null }), a);
});

test('second by second: the same said twice, the % of what is not sure moves in steps, and what is sure is the closed candles\' own', () => {
  let unsure = 0, moved = 0; const minutes = []; for (let e = C.M1.length - 400; e < C.M1.length - 5 && minutes.length < 14; e++) if (C.M1[e].t < END && at(C.M1, e, 'M1', { running: true }).some((x) => x.k === 0 && !x.sure)) { minutes.push(C.M1[e].t); e += 4; }
  for (const start of minutes) { const F = new DivergenceFeed(), was = {};
    for (let now = start + 500; now < start + 4 * 60_000; now += 2000) { Object.assign(F, world(now)); const m5 = finished('M5', now), v = F.value({ now, m5 }); assert.deepEqual(F.value({ now, m5 }), v);
      for (const { id } of DIV_ROWS) { const x = v[id], y = was[id], t = F.rows[id].held?.t; if (x.sure) { const L = finished(id, now), s = divergences(L, divSeries(L), id).find((q) => q.t === t && q.d === x.d); assert.deepEqual([x.pct, x.n, x.k], [s.pct, s.n, s.k]); }
        if (x.sure === false) { unsure++; if (y?.x.sure === false && y.t === t && y.x.d === x.d && y.x.n === x.n && y.x.pct !== x.pct) { moved++; assert.ok(Math.abs(y.x.pct - x.pct) >= DIV_HOLD, `${y.x.pct} ${x.pct}`); } }
        was[id] = { x, t }; } } }
  assert.ok(unsure > 100 && moved > 3, `${unsure} ${moved}`);
});
