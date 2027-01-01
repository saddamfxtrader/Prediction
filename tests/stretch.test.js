import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANES, STRETCH, stateOf, averageAt, fairAt, pairAt, divergencesOf, spellsOf, afterOf, stretchHistory, stretchNow, reach } from '../src/analyzers/stretch.js';
import { heatAt } from '../src/analyzers/overheat.js';
import { fiveMeasures } from '../src/analyzers/fiveMeasures.js';
import { tenMeasures } from '../src/analyzers/ten.js';
import { divergences, DIV } from '../src/analyzers/divergence.js';
import { rsiSeries } from '../src/analyzers/rsi.js';
import { atrSeries } from '../src/analyzers/range.js';
import { StretchFeed, recentStretch, heightOf, STRETCH_OLDER, STRETCH_KEPT, STRETCH_RETRY_MS, STRETCH_LATE_MS } from '../src/data/stretchFeed.js';

/*
 * The four Stretch Channels: the engine (src/analyzers/stretch.js) and its data (src/data/stretchFeed.js), on real BTCUSDT candles of December 2026. Each measure is the one the app already has, number for number; what was told as final is told the
 * same at every later close and after a reload. (The drawing: tests/stretchDraw.test.js.)
 */
const M1_MS = 60_000, M5_MS = 300_000, DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8')), rows = (L) => L.map(([t, o, h, l, c, v, n, bv]) => ({ t, o, h, l, c, v, n, bv })), M1 = rows(DATA.M1), M5 = rows(DATA.M5), M15 = rows(DATA.M15);
const near = (a, b, e = 1e-9, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ${b}`), minute = new Map(M1.map((b, i) => [b.t + M1_MS, i])), lane = (id) => LANES.find((l) => l.id === id);
/** The M5 candles up to index i, and the M1 ones that had closed by its close, as many as the app keeps. */
const upTo = (i, n5 = 999, n1 = STRETCH_KEPT) => { const k = minute.get(M5[i].t + M5_MS); return [M5.slice(Math.max(0, i - n5 + 1), i + 1), M1.slice(Math.max(0, k - n1 + 1), k + 1)]; };
const FIRST = 2500; // (an M5 candle with enough of both before it)

test('the four: their limits, the same on both sides of the middle; the state with its side', () => {
  assert.deepEqual(LANES.map((l) => [l.id, l.middle - l.extreme, l.middle - l.caution, l.middle, l.middle + l.caution, l.middle + l.extreme]), [['AVG', -0.75, -0.5, 0, 0.5, 0.75], ['RSI', 11, 20, 50, 80, 89], ['HEAT', -1, -0.4, 0, 0.4, 1], ['FAIR', -2.86, -1.7, 0, 1.7, 2.86]]);
  const a = lane('AVG'); assert.deepEqual([0, 0.49, 0.5, 0.7499, 0.75, 9, -0.5, -0.75, NaN].map((v) => stateOf(a, v)), [0, 0, 1, 1, 2, 2, -1, -2, 0]);
  assert.deepEqual([0, 0.1, 0.5, 0.75, 1.125, 1.5, 5, -0.6, -1.5, NaN].map((v) => heightOf(a, v)), [0, 0, 0.3, 0.6, 0.8, 1, 1, -0.3, -1, null]);
});

test('each measure is the app\'s own, number for number: AVG the five-minute model\'s, FAIR the ten engines\' with its sign turned', () => {
  const a = M1.slice(3000, 4300), q = M15.filter((b) => b.t + 900_000 <= a.at(-1).t).slice(-1000); let own = null; fiveMeasures(a, q, (name, signed, v) => { if (name === 'from average 30') own = v; });
  for (let i = 60; i < a.length; i += 7) near(averageAt(a, i), own[i], 1e-9, `${i}`); assert.ok(Number.isNaN(averageAt(a, 59))); assert.ok(Number.isNaN(averageAt(a.filter((_, i) => i !== 80), 100)), 'a hole');
  for (let i = FIRST; i < FIRST + 600; i += 13) { const [m5, m1] = upTo(i); near(fairAt(m5, m5.length - 1), -tenMeasures({ T: M5[i].t + M5_MS, m5, m1 }).fair, 1e-9, `${i}`); }
  assert.ok(Number.isNaN(fairAt(M5, 289))); assert.ok(Number.isFinite(fairAt(M5, 300)) || M5[0].t > Math.floor(M5[300].t / 864e5) * 864e5); assert.ok(Number.isNaN(fairAt(M5.slice(0, 900).filter((_, i) => i !== 700), 800)), 'a hole');
});

test('divergence: the very swings of src/analyzers/divergence.js; FAIR never compares two UTC days', () => {
  const C = M5.slice(0, 1500), atr = atrSeries(C), x = rsiSeries(C.map((b) => b.c), 14).values, least = DIV.M5.RSI[0]; let found = 0;
  for (let e = 300; e < 1500; e += 3) { const cut = (L) => L.slice(0, e + 1), got = divergences(cut(C), { RSI: cut(x), ADX: cut(x).map((v) => (v * DIV.M5.ADX[0]) / least), CVD: cut(C).map(() => 0), sum: cut(C).map((_, i) => i), atr: cut(atr) }, 'M5'); // (its other two made to agree, so that RSI alone decides)
    for (const d of [1, -1]) { let mine = null; for (let j = e; j >= e - DIV.keep && !mine; j--) mine = pairAt(C, atr, x, d, j, e, least); const app = got.find((g) => g.d === d); assert.deepEqual(mine && [mine.i, mine.j], app ? [app.i, app.j] : null, `${e} ${d}`); if (app) found++; } }
  assert.ok(found > 50, `${found}`);
  const [m5, m1] = upTo(5900), H = stretchHistory(m5, m1), day = (i) => Math.floor(m5[i].t / 864e5), F = H.lanes[3].divs; assert.ok(F.length > 0); for (const q of F) assert.equal(day(q.i), day(q.j)); assert.ok(H.lanes[1].divs.some((q) => day(q.i) !== day(q.j)), 'the others do');
  for (const l of H.lanes) for (const q of l.divs) assert.ok(['sure', 'cancelled', 'dev'].includes(q.st) && q.j - q.i >= 4 && q.j - q.i <= 40 && (q.st !== 'sure' || q.j <= m5.length - 3));
});

test('what is final stays: states, spells that are over, what came after, divergences sure and cancelled are told the same at every later close', () => {
  const key = (q) => `${q.d} ${q.i} ${q.j} ${q.st}`; let seen = 0;
  for (let i = FIRST; i < 5900; i += 97) {
    const early = stretchHistory(...upTo(i)), late = stretchHistory(...upTo(i + 5 + (i % 40)));
    early.lanes.forEach((a, k) => { const b = late.lanes[k], at = new Map(late.C.map((c, j) => [c.t, b.x[j]])), from = late.C[Math.max(120, b.x.findIndex(Number.isFinite) + 64)].t, t = (H, q) => ({ ...q, i: H.C[q.i].t, j: H.C[q.j].t }), then = new Set(b.divs.map((q) => key(t(late, q)))); // (from: what the later one still knows, and a divergence's whole reach after it)
      early.C.forEach((c, j) => { if (c.t >= from && Number.isFinite(a.x[j])) { near(a.x[j], at.get(c.t), 1e-6, `${i} ${a.id}`); seen++; } });
      for (const s of a.spells) if (s.ended && s.t0 > from) { const z = b.spells.find((q) => q.t0 === s.t0); assert.ok(z && z.t1 === s.t1 && z.peak === s.peak && z.side === s.side && z.x === s.x, `${i} ${a.id}`); if (s.after) assert.deepEqual(z.after, s.after); }
      for (const q of a.divs) if (q.st !== 'dev' && early.C[q.i].t > from && Number.isFinite(a.x[q.i - 64])) assert.ok(then.has(key(t(early, q))), `${i} ${a.id} ${JSON.stringify(q)}`); });
  }
  assert.ok(seen > 50_000, `${seen}`);
});

test('the spells, what price did after one, and an Extreme that did not last: by hand', () => {
  const C = Array.from({ length: 20 }, (_, i) => ({ t: i * M5_MS, o: 100, h: 100.5, l: 99.5, c: 100 })), a = lane('AVG'), x = C.map(() => 0); x[2] = 0.6; x[3] = 0.8; x[4] = 1.5; x[5] = 0.55; x[6] = -0.9; C[9].l = 98; C[12].l = 97.5; C[16].l = 90;
  const [up, down] = spellsOf(C, x, a); assert.deepEqual(up, { side: 1, t0: 2 * M5_MS, t1: 5 * M5_MS, x: true, peak: 4 * M5_MS, v: 1.5, ended: true, after: { pct: 2.5, n: 9 } }, 'twelve candles after the first Extreme close, not the sixteenth'); assert.deepEqual([down.side, down.t0, down.t1, down.ended, down.after], [-1, 6 * M5_MS, 6 * M5_MS, true, { pct: 0.5, n: 1 }]);
  assert.equal(afterOf(C, 7, 1)?.n, 9); assert.equal(afterOf(C, 8, 1), null, 'not told before all twelve have closed'); assert.equal(spellsOf(C.slice(0, 5), x.slice(0, 5), a)[0].ended, false);
  let gone = 0; for (let i = FIRST; i < FIRST + 900; i++) { const H = stretchHistory(...upTo(i, 999, 1000)), k = H.C.length; for (const l of H.lanes) for (const g of l.gone) { gone++; assert.ok(H.C.findIndex((b) => b.t === g.t) >= k - STRETCH.gone); const s = stateOf(lane(l.id), l.x[H.C.findIndex((b) => b.t === g.t)]); assert.notEqual(s, 2 * g.side); } if (gone > 40) break; } assert.ok(gone > 40);
});

test('the value now goes with the price, and at the close it is the closed one\'s; a level\'s distance leads exactly to that level', () => {
  for (let i = FIRST; i < 5900; i += 61) {
    const [m5, m1] = upTo(i - 1), k = minute.get(M5[i].t + M5_MS), H = stretchHistory(m5, m1), done = M1.slice(k - STRETCH_KEPT, k), run1 = M1[k], run5 = M5[i], price = run5.c, N = stretchNow(H, { m1: done, run1, run5, price }), next = stretchHistory(...upTo(i));
    LANES.forEach((L, q) => {
      const n = N[L.id], x = next.lanes[q].x.at(-1); near(n.v, x, 1e-6, `${i} ${L.id}`);
      for (const [side, pct] of [[1, n.up], [0, n.mid], [-1, n.down]]) { if (pct === null) continue; const p = price * (1 + pct / 100), v = stretchNow(H, { m1: done, run1: { ...run1 }, run5: { ...run5 }, price: p })[L.id].v; near(v, side * L.extreme, 1e-3 * L.extreme, `${i} ${L.id} ${side}`); assert.equal(Math.sign(side * L.extreme - n.v), Math.sign(pct) || Math.sign(side * L.extreme - n.v)); }
      assert.ok(n.up === null || n.down === null || n.up > n.down);
    });
  }
  // RSI 3 by hand: gains 0.2 and losses 0.1 on the average, the last close 100; 89 asks for g / (g + l) = 0.89
  const f = (p) => { const d = p - 100, g = (2 * 0.2 + Math.max(0, d)) / 3, l = (2 * 0.1 + Math.max(0, -d)) / 3; return (100 * g) / (g + l) - 50; }; near(reach(f, 39, 100), 0.2 * (0.89 / 0.11) - 0.4, 1e-4); assert.equal(reach((p) => (p - 100) / 1000, 1, 100), null, 'farther than a tenth of the price: not told');
});

test('nothing is guessed: no candles, too few, no running candle or a hole: not known', () => {
  const [m5, m1] = upTo(4000); assert.equal(stretchHistory(null, m1), null); assert.equal(stretchHistory(m5.slice(-20), m1), null); assert.equal(stretchHistory(m5, m1.slice(0, -1)), null, 'the M1 candle of the close is not there yet');
  const late = stretchHistory(m5, m1.slice(0, -1), { late: true }); assert.ok(Number.isNaN(late.lanes[0].x.at(-1)) && Number.isNaN(late.lanes[2].x.at(-1)) && Number.isFinite(late.lanes[1].x.at(-1)) && Number.isFinite(late.lanes[3].x.at(-1)));
  const H = stretchHistory(m5, m1), N = stretchNow(H, { m1, price: 100 }); for (const L of LANES) assert.deepEqual([N[L.id].v, N[L.id].up, N[L.id].mid, N[L.id].down], [null, null, null, null]); const run1 = { ...M1[minute.get(M5[4000].t + M5_MS) + 2] }; assert.equal(stretchNow(H, { m1, run1, price: run1.c }).AVG.v, null, 'not the next minute');
  assert.ok(H.lanes[2].x.slice(0, 380).every(Number.isNaN), 'HEAT needs 961 M1 candles before a close'); for (const id of ['AVG', 'HEAT']) assert.ok(stretchHistory(m5, m1.slice(-999)).lanes.find((l) => l.id === id).x.filter(Number.isFinite).length < 200);
});

// ---- the feed
/** The app at the time `now`: what has closed, the seconds of the running candles (the minute's own shape), and the exchange. */
function app(at, { lag = 1500, fail = () => false } = {}) {
  const A = { now: at, asked: [], changes: 0, state: { M1: { candles: [] } }, bars: new Map() };
  A.set = (now) => { A.now = now; const list = M1.filter((b) => b.t + M1_MS + lag <= now).slice(-999); if (list.at(-1)?.t !== A.state.M1.candles.at(-1)?.t) A.state.M1 = { candles: list }; A.bars.clear(); for (const b of M1.filter((q) => q.t > now - 5 * M1_MS && q.t <= now)) for (let k = 0; k < 60; k++) { const p = k < 15 ? b.o : k < 25 ? b.l : k < 35 ? b.h : b.c; A.bars.set(b.t + k * 1000, { t: b.t + k * 1000, o: p, h: p, l: p, c: p, v: b.v / 60, bv: 0, n: 1 }); } const open = Math.floor(now / M5_MS) * M5_MS; if (A.closed?.at(-1).t !== open - M5_MS) A.closed = M5.filter((b) => b.t < open).slice(-999); A.price = A.bars.get(Math.floor(now / 1000) * 1000 - 1000)?.c; };
  A.feed = () => new StretchFeed({ structures: { state: A.state }, seconds: { bars: A.bars }, now: () => A.now, onChange: () => { A.changes++; }, ask: async (from, to) => { A.asked.push([from, to]); if (fail(A)) throw new Error('no'); return M1.filter((b) => b.t >= from && b.t < to); } });
  Object.defineProperty(A.state, 'M1', { value: A.state.M1, writable: true, enumerable: true }); A.set(at); A.value = (f, o = {}) => f.value({ closed: A.closed, price: A.price, live: true, ...o }); return A;
}
const AT = M5[5000].t, settle = () => new Promise((r) => setTimeout(r, 2));

test('the feed: the older M1 candles are asked for once; before they come AVG and HEAT begin later, nothing else differs; the same after a reload', async () => {
  const A = app(AT + 130_000), f = A.feed(), first = A.value(f), known = (m, id) => m.lanes.find((l) => l.id === id).h.filter((h) => h !== null).length; assert.deepEqual(first.lanes.map((l) => l.id), ['AVG', 'RSI', 'HEAT', 'FAIR']); assert.equal(first.t, AT); assert.ok(known(first, 'HEAT') < 10 && known(first, 'RSI') > 990);
  await settle(); assert.equal(A.changes, 1); const then = A.value(f), kept = A.state.M1.candles[0].t; assert.deepEqual(A.asked, [[kept - STRETCH_OLDER * M1_MS, kept]]); assert.ok(known(then, 'HEAT') > 400 && known(then, 'AVG') > 580); assert.deepEqual(then.lanes[2].h.slice(-5), first.lanes[2].h.slice(-5)); assert.deepEqual(then.lanes[1], first.lanes[1]);
  for (let s = 131; s < 900; s += 7) { A.set(AT + s * 1000); A.value(f); await null; } assert.equal(A.asked.length, 1, 'no second time'); assert.ok(f.m1.every((b, i, L) => !i || b.t === L[i - 1].t + M1_MS) && f.m1.length <= STRETCH_KEPT);
  const g = A.feed(); A.value(g); await settle(); const a = A.value(f), b = A.value(g); assert.deepEqual(b.lanes.map((l) => l.h.slice(-300)), a.lanes.map((l) => l.h.slice(-300)), 'after a reload'); assert.deepEqual(b.lanes.map(({ v, up, mid, down, now }) => [v, up, mid, down, now]), a.lanes.map(({ v, up, mid, down, now }) => [v, up, mid, down, now])); const old = (m) => m.lanes.map((l) => l.divs.filter((q) => q.i > m.t - 250 * M5_MS)); assert.deepEqual(old(b), old(a));
});

test('the feed: what the exchange refuses is asked again after a minute; after a gap anew; candles that do not join are not used', async () => {
  let no = true; const A = app(AT + 130_000, { fail: () => no }), f = A.feed(); A.value(f); await settle(); for (const s of [1, 30, 59]) { A.now = AT + 130_000 + s * 1000; A.value(f); await settle(); } assert.equal(A.asked.length, 1); no = false; A.set(AT + 130_000 + STRETCH_RETRY_MS); A.value(f); await settle(); assert.equal(A.asked.length, 2); assert.equal(f.older, 'there');
  A.set(AT + 1100 * M1_MS + 9000); A.value(f); await settle(); assert.equal(A.asked.length, 3, 'away for longer than the kept candles'); assert.ok(f.m1.every((b, i, L) => !i || b.t === L[i - 1].t + M1_MS));
  const B = app(AT + 130_000), h = B.feed(); h.ask = async (from, to) => M1.filter((b) => b.t >= from && b.t < to - 5 * M1_MS); B.value(h); await settle(); assert.equal(h.older, 'none'); assert.equal(h.m1.length, 999);
  const alone = new StretchFeed({ structures: { state: A.state }, now: () => A.now }); assert.ok(A.value(alone)); assert.equal(new StretchFeed().value({ live: true }), null); assert.equal(new StretchFeed().value(), null);
});

test('the feed at a close: the candle that closed is told as the running one until its M1 candle has come, then for good; no longer than 20 seconds', async () => {
  const A = app(AT + M5_MS - 3000), f = A.feed(); A.value(f); await settle(); assert.equal(A.value(f).t, AT);
  A.set(AT + M5_MS + 500); const wait = A.value(f); assert.equal(wait.t, AT, 'its M1 candle is on its way'); const x = stretchHistory(...upTo(5000)).lanes; wait.lanes.forEach((l, k) => near(l.v, x[k].x.at(-1) + LANES[k].middle, l.id === 'RSI' ? 0.51 : 0.0051, l.id));
  A.set(AT + M5_MS + 1600); const there = A.value(f); assert.equal(there.t, AT + M5_MS); there.lanes.forEach((l, k) => assert.equal(l.h.at(-1), heightOf(LANES[k], x[k].x.at(-1)), l.id));
  const B = app(AT + M5_MS - 3000, { lag: 60_000 }), g = B.feed(); B.value(g); await settle(); B.set(AT + M5_MS + STRETCH_LATE_MS - 1000); assert.equal(B.value(g).t, AT); B.set(AT + M5_MS + STRETCH_LATE_MS + 1000); const late = B.value(g); assert.equal(late.t, AT + M5_MS); assert.equal(late.lanes[2].h.at(-1), null); assert.notEqual(late.lanes[1].h.at(-1), null);
});

test('the feed: not live: nothing of now, the closed ones stay; while the context is fetched the last ones stay; the floating window gets the newest alone', async () => {
  const A = app(AT + 130_000), f = A.feed(); A.value(f); await settle(); const live = A.value(f), off = A.value(f, { live: false }); for (const l of off.lanes) assert.deepEqual([l.v, l.now, l.up, l.mid, l.down], [null, null, null, null, null]); assert.deepEqual(off.lanes.map((l) => l.h), live.lanes.map((l) => l.h)); assert.deepEqual(A.value(f, { closed: null }), live);
  const few = recentStretch(live, 61), from = live.t - 61 * M5_MS; few.lanes.forEach((l, k) => { assert.deepEqual(l.h, live.lanes[k].h.slice(-61)); assert.ok(l.spells.every((s) => s.t1 >= from) && l.divs.every((q) => q.j >= from)); }); assert.equal(few.t, live.t); assert.equal(recentStretch(null, 61), null); assert.ok(JSON.stringify(few).length < 9000, 'small enough to be compared at every drawing');
  for (const l of live.lanes) for (const [k, d] of [['up', 2], ['mid', 2], ['down', 2]]) if (l[k] !== null) assert.equal(l[k], +l[k].toFixed(d)); assert.doesNotMatch(JSON.stringify(live), /\d{5}\.\d/, 'never a price'); assert.ok(heatAt(f.m1) !== null);
});

test('in the app: one feed; its files have no connection, timer or sound of their own, touch none of the files that running paper tests are bound to, and are in the offline shell', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js');
  assert.match(main, /new StretchFeed\(\{ structures, seconds: market\.seconds, ask: \(from, to\) => market\.rest\.klineRange\('1m', 60_000, from, to\)/); assert.match(main, /stretch: recentStretch\(stretch, CHART_CANDLES \+ 1\)/); assert.match(main, /\{ \.\.\.m, stretch: b\.stretch, chart:/);
  for (const f of ['src/analyzers/stretch.js', 'src/data/stretchFeed.js', 'src/ui/stretchDraw.js']) { assert.ok(sw.includes(`'./${f}'`), f); assert.doesNotMatch(bare(f), /fetch\(|https?:|WebSocket|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random/, f); }
  assert.equal(divergencesOf([], [], [], LANES[0], 0).length, 0);
});
