/* SMC Confluence's data (src/data/smcFeed.js): when it is worked out, what is only read of the other feeds (§16, test 18), its two requests, and what happens when something does not come. Made-up candles (tests/smcMoves.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SmcFeed, CandleSource, enginesOf, SMC_LATE_MS } from '../src/data/smcFeed.js';
import { scoreHistory } from '../src/analyzers/structureScore.js';
import { poolsOf } from '../src/analyzers/liquidity.js';
import { trendlineHistory } from '../src/analyzers/trendlines.js';
import { world, smcAt } from '../src/analyzers/smcConfluence.js';
import { MS } from '../src/analyzers/smcContext.js';
import { SmcSound } from '../src/ui/sound.js';
import { market, windowOf, WAY_A, WAY_B, REVERSAL, simulate, worldOf } from './smcMoves.js';

const raw = (list) => list.map((b) => [b.t, b.o, b.h, b.l, b.c, b.v, 0, 0, 0, b.bv]), wait = () => new Promise((r) => setTimeout(r)), none = async () => { throw new Error('offline'); };
/** The app round the feed: candles of a market as they have come by `now`. ask: the network; fakes: the other feeds. */
function app(S, { ask, ...fakes } = {}) {
  const A = { now: 0, asked: [], structures: { state: { M1: null, M15: null } } };
  A.net = ask ?? (async (urls) => { A.asked.push(urls[0]); const u = new URL(urls[0]).searchParams, eth = u.get('symbol') === 'ETHUSDT', ms = eth ? MS.M5 : MS.D1, list = (eth ? S.eth : S.days) ?? []; return raw(list.filter((b) => b.t <= A.now)).slice(-u.get('limit')); });
  A.feed = new SmcFeed({ structures: A.structures, now: () => A.now, ask: (...x) => A.net(...x), ...fakes });
  /** The candles closed by T are there; the picture is made at `now`. */
  A.come = (T, late = 4000) => { const w = windowOf({ eth: S.m5, days: S.m15, ...Object.fromEntries(Object.entries(S).filter(([, l]) => l)) }, T), T5 = Math.floor(T / MS.M5) * MS.M5; A.structures.state.M1 = { candles: w.m1, last: w.m1.at(-1).t }; if (A.structures.state.M15?.last !== w.m15.at(-1).t) A.structures.state.M15 = { candles: w.m15, last: w.m15.at(-1).t }; if (A.ctx?.openTime !== T5) A.ctx = { openTime: T5, closed: w.m5 }; A.now = T + late; return A.say(); };
  A.say = (live = true) => A.feed.value({ live, ctx: A.ctx });
  /** The app's next turn, half a second later. */
  A.turn = () => { A.now += 500; return A.say(); };
  A.at = async (T) => { A.come(T); await wait(); A.turn(); A.turn(); return A.turn(); }; // (a close takes three turns at most)
  return A;
}
const S = market(1), T0 = S.m5.at(-300).t, engine = (T, more = {}) => { const L = windowOf(S, T); return smcAt(world({ ...L, ...enginesOf(L), ...more }), T); };

test('the answer is the engine\'s; nothing is said while the data is not live or the candle not known', async () => {
  const A = app(S), r = await A.at(T0), a = engine(T0); assert.deepEqual(JSON.parse(JSON.stringify(A.feed.explain())), JSON.parse(JSON.stringify(a)));
  assert.equal(r.signal, a.signal); assert.equal(r.passed, a.passed); assert.deepEqual(r.layers, a.layers.map(({ name, state }) => ({ name, state }))); assert.ok(Object.isFrozen(r)); assert.equal(A.say(), r, 'the same object until a close changes it');
  assert.equal(A.say(false), null, 'not live'); assert.equal(A.feed.value({ live: true, ctx: null }), null); assert.equal(A.feed.value(), null); assert.equal(A.say(), r);
});

test('the two requests: ETH once an M5 candle, the days once a day, no key, and only what is missing', async () => {
  const day = Math.ceil(T0 / MS.D1) * MS.D1, A = app(S), of = (s) => A.asked.filter((u) => u.includes(s)); for (let T = day - 4 * MS.M5; T <= day + 4 * MS.M5; T += MS.M5) { await A.at(T); A.say(); A.say(); }
  assert.equal(of('ETHUSDT').length, 9); assert.equal(of('BTCUSDT').length, 2, 'at the opening and after midnight (UTC)'); assert.match(of('ETHUSDT')[0], /interval=5m&limit=1000$/); assert.match(of('ETHUSDT')[1], /interval=5m&limit=4$/); assert.match(of('BTCUSDT')[0], /interval=1d&limit=63$/); assert.ok(A.asked.every((u) => /^https:\/\/[^/]+\/api\/v3\/klines\?/.test(u) && !/key|sign/i.test(u)));
  assert.equal(A.feed.eth.list.length, 999); assert.ok(A.feed.eth.list.every((b, i, l) => !i || b.t - l[i - 1].t === MS.M5));
});
test('a request waits for the close to settle, holds the answer back only while it is on its way, and a failure is asked again ever more seldom', async () => {
  let go; const T = T0, A = app(S, { ask: () => new Promise((ok, no) => { go = no; }) }); A.come(T, 500); assert.equal(go, undefined, 'too early'); assert.equal(A.say(), null); A.now = T + 1600; assert.equal(A.say(), null, 'on its way'); assert.ok(go);
  const B = app(S, { ask: none }), r = await B.at(T); assert.ok(r, 'without them the rest goes on'); const c = (id) => B.feed.explain().conditions.find((x) => x.id === id); assert.equal(c(25).state, 'MISSING'); assert.equal(B.feed.explain().total, 27);
  let n = 0; const src = new CandleSource({ symbol: 'X', interval: '5m', ms: MS.M5, keep: 9, ask: async () => { n++; throw new Error('no'); } }), tries = []; for (let k = 0; k < 40; k++) { const was = n, t = T + k * MS.M5; src.settled(t, t + 2000); await wait(); assert.equal(src.settled(t, t + 9000), true); if (n > was) tries.push(k); } assert.deepEqual(tries.slice(0, 5), [0, 1, 3, 7, 15]); assert.ok(tries.at(-1) - tries.at(-2) <= 12, 'at least once an hour');
});
test('a hole in the candles: the list begins anew, so no two candles stand side by side that are not', async () => {
  const src = new CandleSource({ symbol: 'ETHUSDT', interval: '5m', ms: MS.M5, keep: 50, ask: async (u) => raw(S.eth.filter((b) => b.t < now)).slice(-new URL(u[0]).searchParams.get('limit')) }); let now = T0; src.settled(T0, T0 + 2000); await wait(); assert.equal(src.list.length, 50);
  now = T0 + 20 * MS.M5; src.settled(now, now + 2000); await wait(); assert.equal(src.list.length, 50); assert.ok(src.list.every((b, i, l) => !i || b.t - l[i - 1].t === MS.M5)); assert.equal(src.list.at(-1).t, now - MS.M5);
  src.ask = async () => raw(S.eth.filter((b) => b.t < now)).slice(-3); now += 20 * MS.M5; src.settled(now, now + 2000); await wait(); assert.equal(src.list.length, 3, 'fewer came than asked for: only what is whole');
});

test('candles that do not come: the last answer stays a minute, then it is not known; what comes late is still worked out', async () => {
  const A = app(S), r = await A.at(T0); A.ctx = { openTime: T0 + MS.M5, closed: windowOf(S, T0 + MS.M5).m5 }; A.now = T0 + MS.M5 + 3000; await (A.say(), wait()); assert.equal(A.say(), r, 'M1\'s last candle has not come'); A.now = T0 + MS.M5 + SMC_LATE_MS - 1; assert.equal(A.say(), r); A.now = T0 + MS.M5 + SMC_LATE_MS; assert.equal(A.say(), null);
  const next = await A.at(T0 + MS.M5); assert.ok(next && next !== r); const quarter = Math.ceil(T0 / MS.M15) * MS.M15 + MS.M15, B = app(S); await B.at(quarter - MS.M5); const old = B.structures.state.M15; B.come(quarter); B.structures.state.M15 = old; const C = app(S); C.come(quarter); C.structures.state.M15 = old; await wait(); for (let i = 0; i < 4; i++) assert.equal(C.turn(), null, 'M15\'s last candle has not come');
});
test('the newest M5 candle is the exchange\'s, made of its five M1 candles, however ours was built', async () => {
  const A = app(S), B = app(S); await A.at(T0); B.come(T0); const last = B.ctx.closed.at(-1); B.ctx = { openTime: T0, closed: [...B.ctx.closed.slice(0, -1), { ...last, o: last.o + 1, h: last.h + 900, v: last.v / 2, bv: 0 }] }; B.feed.last = null; await wait(); B.turn(); B.turn(); B.turn(); assert.deepEqual(B.feed.last.W.m5.at(-1), { ...last }); assert.equal(JSON.stringify(B.feed.explain()), JSON.stringify(A.feed.explain()));
});

test('§16, test 18: what the other feeds keep of the very same candles is read, not worked out again, and says the same', async () => {
  const L = windowOf(S, T0), H = { M1: scoreHistory(L.m1, 'M1'), M5: scoreHistory(L.m5, 'M5'), M15: scoreHistory(L.m15, 'M15') }, tl = trendlineHistory(L.m5), pools = poolsOf(L.m15, L.m5.filter((b) => b.t >= L.m15.at(-1).t + MS.M15)), scores = { histories: {} }, liquidity = { last: null }, A = app(S, { scores, liquidity });
  A.come(T0); const { M1, M15 } = A.structures.state; for (const [tf, list] of [['M1', M1.candles], ['M5', A.ctx.closed], ['M15', M15.candles]]) scores.histories[tf] = { list, history: H[tf] }; A.ctx.tl = tl; liquidity.last = { m15: M15.candles, m5: A.ctx.closed, open: T0, pools }; await wait(); assert.equal(A.turn(), null, 'first what only M15 says, by itself'); assert.equal(A.turn(), null, 'then the rest of the candles'); assert.ok(A.turn());
  const W = A.feed.last.W; for (const tf of ['M1', 'M5', 'M15']) assert.equal(W.H[tf], H[tf], `${tf}: the very object`); assert.equal(W.poolsAt(T0), pools); assert.equal(W.poolsAt(T0 - MS.M5), undefined, 'an older close: its own'); assert.equal(JSON.stringify(A.feed.explain()), JSON.stringify(engine(T0)));
  const B = app(S, { scores: { histories: Object.fromEntries(Object.entries(scores.histories).map(([tf, x]) => [tf, { list: [...x.list], history: { ...x.history, wrong: true } }])) }, liquidity: { last: { ...liquidity.last, open: T0 - MS.M5, pools: null } } }); await B.at(T0); assert.ok(['M1', 'M5', 'M15'].every((tf) => !B.feed.last.W.H[tf].wrong), 'another list\'s results are left alone'); assert.equal(JSON.stringify(B.feed.explain()), JSON.stringify(engine(T0)));
});

test('a close is worked out in short steps, one in a turn: M15\'s own part, the candles, the answer; an M5 close in between without the first; the last answer stays meanwhile', async () => {
  const quarter = Math.ceil(T0 / MS.M15) * MS.M15, A = app(S); await A.at(quarter - MS.M5); const was = A.say(); assert.ok(was);
  assert.equal(A.come(quarter), was); await wait(); const kept = A.feed.quarters; assert.equal(kept.list, A.structures.state.M15.candles, 'M15 is done while ETH is on its way'); assert.equal(A.say(), was); assert.equal(A.feed.half, null, 'the app asks twice in a turn: not two steps in one');
  assert.equal(A.turn(), was); assert.equal(A.feed.half.T5, quarter); assert.equal(A.say(), was); assert.notEqual(A.turn(), was); assert.equal(A.feed.last.T5, quarter); assert.equal(A.feed.quarters, kept);
  A.come(quarter + MS.M5); await wait(); assert.equal(A.feed.half.T5, quarter + MS.M5, 'no first step'); A.turn(); assert.equal(A.feed.last.T5, quarter + MS.M5); assert.equal(A.feed.quarters, kept, 'the same until the next M15 close'); assert.equal(JSON.stringify(A.feed.explain()), JSON.stringify(engine(quarter + MS.M5)));
});

test('a page opened anew says what the one that has run says, at M5 closes and M1 closes', async () => {
  const A = app(S), R = simulate(worldOf(S), 3000, S.m5.length - 1), busy = R.ended.filter((e) => e.S.touchI >= 0 && e.S.touch > T0 && e.S.touch < T0 + 200 * MS.M5)[0]; assert.ok(busy); const from = Math.floor(busy.S.touch / MS.M5) * MS.M5 - 6 * MS.M5; let awake = 0;
  for (let T = from; T <= from + 14 * MS.M5; T += MS.M1) { await A.at(T); awake += A.feed.last.wake; if (T % (3 * MS.M1) && !A.feed.last.wake) continue; const B = app(S); await B.at(T); assert.equal(JSON.stringify(A.feed.explain()), JSON.stringify(B.feed.explain()), new Date(T).toISOString()); }
  assert.ok(awake > 0, 'price was in a setup\'s zone');
});

test('an error in here is this feed\'s alone: no answer for this candle, one line in the console, and the next candle is worked out', async (t) => {
  const said = t.mock.method(console, 'error', () => {}), A = app(S, { levels: { get cache() { throw new Error('broken'); } } }); assert.equal(await A.at(T0), null); A.say(); A.say(); assert.equal(said.mock.callCount(), 1); assert.equal(A.feed.explain(), null); assert.equal(A.feed.news(), null);
  A.feed.levels = null; assert.ok(await A.at(T0 + MS.M5));
});

test('news(): the new signal with the close it was given or raised at, until it is no longer NEW', async () => {
  const W = { ...WAY_A() }, A = app(W, { ask: none }), end = W.m1.at(-1).t + MS.M1, seen = []; assert.equal(A.feed.news(), null);
  for (let T = end - 30 * MS.M1; T <= end; T += MS.M1) { const r = await A.at(T), n = A.feed.news(); assert.equal(Boolean(n), r?.stage === 'NEW'); if (n && !seen.some((x) => x.t === n.t && x.grade === n.grade)) { assert.equal(n.t, T, 'told at the very close it was born at'); seen.push(n); } }
  assert.ok(seen.length >= 2); assert.ok(seen.every((n, i) => n.side === 1 && n.setup === seen[0].setup && (!i || n.grade > seen[i - 1].grade))); assert.equal(seen.at(-1).grade, 3);
});

test('its sound: a signal and each rise once, at the close they come with, while the data is live; nothing else of its life sounds', async () => {
  for (const make of [WAY_A, REVERSAL, WAY_B]) {
    const W = make(), A = app(W, { ask: none }), end = W.m1.at(-1).t + MS.M1, heard = [], kept = new Map(), storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }, speaker = { play(notes) { heard.push(notes); } }, played = [], stages = new Set();
    let sound = new SmcSound({ speaker, storage });
    for (let T = end - 40 * MS.M1; T <= end; T += MS.M1) { await A.at(T); for (const [dt, live] of [[4000, false], [9000, true], [31_000, true], [50_000, true]]) { A.now = T + dt; const r = A.say(live), n = sound.check(r && A.feed.news(), A.now); if (r) stages.add(r.stage); if (n) played.push([n, A.feed.news().t === T, dt]); if (dt === 31_000) sound = new SmcSound({ speaker, storage }); } } // (the page loaded anew every minute)
    assert.ok(stages.has('NEW')); assert.equal(heard.length, played.length); const heights = played.map(([n]) => n); assert.deepEqual(heights, [...new Set(heights)].sort((a, b) => a - b), 'BUY, then only higher'); assert.ok(heights.length >= 1 && heights.length <= 3); for (const [, own, dt] of played) assert.ok(own && dt === 9000);
  }
});

test('features(): worked out once an answer, only when asked for', async () => {
  const A = app(S); assert.equal(A.feed.features(), null); await A.at(T0); const f = A.feed.features(); assert.equal(f.length, 53); assert.equal(A.feed.features(), f); await A.at(T0 + MS.M5); assert.notEqual(A.feed.features(), f);
});
