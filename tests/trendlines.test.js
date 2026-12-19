import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trendlineHistory, trendlineReading, efficiency, TL_MIN_CANDLES, TL_SLOPE, TL_SHOW, TL_STATES, TL_LIVE, TL_KEEP, TL_STRONG,
} from '../src/analyzers/trendlines.js';
import { TrendlineFeed } from '../src/data/trendlineFeed.js';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { aggregateBars } from '../src/data/barBuilder.js';

/*
 * The micro-trendline engine (src/analyzers/trendlines.js) and its feed: lines found from the
 * swings of a small leg, their life on finished candles only (touch, break, false break, retest,
 * end), what the chart shows (at most one line a side and one broken one), the running candle's
 * developing marks, and no repaint: a candle more never moves a line.
 */

const M = 60_000, M5 = 5 * M, T0 = Date.UTC(2026, 0, 5);

/** Candles from mid prices: open and close d around the mid (rising: close above), high and low r around it. */
function fromMids(m, { r = 15, d = 5, t0 = T0 } = {}) {
  return m.map((x, i) => {
    const up = i === 0 || x >= m[i - 1];
    return { t: t0 + i * M5, o: up ? x - d : x + d, h: x + r, l: x - r, c: up ? x + d : x - d };
  });
}
/** A quiet lead-in, then waves of 6 candles (low, three up, three down) whose lows rise `step` a wave: the lows on one line. */
function upMids({ waves = 6, step = 30, A = 120, lead = 30, base = 100_000 } = {}) {
  const m = [];
  for (let i = 0; i < lead; i++) m.push(base + 40 + 25 * Math.sin(i * 1.7));
  for (let k = 0; k < waves; k++) {
    const lo = base + k * step;
    for (let j = 0; j < 6; j++) m.push(j <= 3 ? lo + (A * j) / 3 : lo + A - ((A - step) * (j - 3)) / 3);
  }
  return m;
}
/** The same leg upside down: a falling leg whose highs are on one line. */
const downMids = (o = {}) => upMids(o).map((x) => 2 * 100_000 - x);
/** A seeded random walk whose drift changes every 30 candles: legs up and down, breaks, false breaks, retests. */
function walk(n, seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out = [];
  let p = 100_000, drift = 0;
  for (let i = 0; i < n; i++) {
    if (i % 30 === 0) drift = (rnd() - 0.5) * 40;
    const o = p;
    p += drift + (rnd() - 0.5) * 70;
    out.push({ t: T0 + i * M5, o, h: Math.max(o, p) + rnd() * 25, l: Math.min(o, p) - rnd() * 25, c: p });
  }
  return out;
}
/** Every number in x (deep) is finite. */
const allFinite = (x) => JSON.stringify(x, (k, v) => {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k}: ${v}`);
  return v;
});
/** The line's price at candle index i. */
const at = (L, i) => L.ap + L.slope * (i - L.ai);
/** A candle at index i of a series that starts at T0. */
const bar = (i, o, h, l, c) => ({ t: T0 + i * M5, o, h, l, c });

test('a clean up leg: one rising support through its swing lows, every low a touch, STRONG from its 4th touch', () => {
  const C = fromMids(upMids());
  const H = trendlineHistory(C);
  assert.equal(H.n, C.length);
  assert.equal(H.t, C.at(-1).t);
  assert.ok(H.atr > 0);
  assert.equal(H.lines.length, 1, 'one line, not one per pair of lows');
  const [L] = H.lines;
  assert.equal(L.d, 1, 'a support');
  assert.equal(L.st, 'active');
  assert.equal(L.ap, C[L.ai].l, 'through the swing low itself');
  assert.equal(L.bp, C[L.bi].l);
  assert.equal(L.slope, 5, 'rising 30 a wave of 6 candles');
  assert.deepEqual(L.touches, [30, 36, 42, 48, 54, 60], 'every swing low of the leg');
  assert.equal(L.born, L.bi + 2, 'born when its second swing is known: two candles after it');
  assert.equal(L.id, `S${C[L.ai].t}-${C[L.bi].t}`);
  const R = trendlineReading(H);
  assert.equal(R.t, H.t);
  assert.equal(R.lines.length, 1);
  assert.equal(R.lines[0].st, 'strong');
  assert.ok(R.lines[0].main);
  assert.deepEqual(R.lines[0].touches, L.touches.map((i) => H.n - 1 - i), 'candles back from the newest');
  // its third touch made it ACTIVE, the fourth STRONG; with two it is FORMING
  const third = trendlineReading(trendlineHistory(C.slice(0, 45)));
  assert.equal(third.lines[0].st, 'active');
  assert.equal(TL_STRONG, 4);
  assert.equal(trendlineReading(trendlineHistory(C.slice(0, 51))).lines[0].st, 'strong');
  allFinite(R);
});

test('a clean down leg: one falling resistance through its swing highs (the same rules, mirrored)', () => {
  const C = fromMids(downMids());
  const H = trendlineHistory(C);
  assert.equal(H.lines.length, 1);
  const [L] = H.lines;
  assert.equal(L.d, -1, 'a resistance');
  assert.equal(L.ap, C[L.ai].h);
  assert.equal(L.slope, -5);
  assert.equal(L.touches.length, 6);
  assert.equal(L.id[0], 'R');
  assert.equal(trendlineReading(H).lines[0].st, 'strong');
});

test('no line where there is no leg: a flat market, a level range, too few candles, nothing usable', () => {
  // flat: no ATR, nothing to measure in
  const flat = Array.from({ length: 200 }, (_, i) => bar(i, 100, 100, 100, 100));
  assert.equal(trendlineHistory(flat).lines.length, 0);
  assert.equal(trendlineReading(trendlineHistory(flat)), null);
  // a level range (equal lows and highs): flatter than TL_SLOPE[0] is the range boxes' job
  const range = fromMids(Array.from({ length: 300 }, (_, i) => 100_000 + 80 * Math.sin((2 * Math.PI * i) / 12)));
  assert.equal(trendlineHistory(range).lines.length, 0);
  assert.ok(TL_SLOPE[0] > 0);
  // too few candles: nothing yet, and no ATR
  const C = fromMids(upMids());
  const few = trendlineHistory(C.slice(0, TL_MIN_CANDLES - 1));
  assert.deepEqual(few.lines, []);
  assert.equal(few.atr, null);
  assert.equal(trendlineReading(few), null);
  for (const bad of [undefined, null, 'x', {}, []]) {
    const H = trendlineHistory(bad);
    assert.equal(H.n, 0);
    assert.deepEqual(H.lines, []);
    assert.equal(trendlineReading(H), null);
  }
  assert.equal(trendlineReading(null), null);
  assert.equal(trendlineReading({ lines: [] }), null);
});

test('bad candles (NaN, missing values) are left out; a gap in time is read as the candles given; every number stays finite', () => {
  const C = fromMids(upMids());
  const withBad = [...C.slice(0, 40), { ...C[40], h: NaN }, null, { t: C[41].t }, ...C.slice(41)];
  const H = trendlineHistory(withBad);
  assert.equal(H.n, C.length - 1, 'the bad ones are not counted');
  allFinite(H);
  allFinite(trendlineReading(H, { h: NaN, l: 1, c: 2 }));
  // a gap: 12 candles missing in the middle of the leg; still finite, no throw
  const gap = [...C.slice(0, 44), ...C.slice(56).map((b) => ({ ...b }))];
  const G = trendlineHistory(gap);
  allFinite(G);
  allFinite(trendlineReading(G));
});

test('its life on finished candles: a false break (back within 3 candles), a real break (sure once 1 ATR beyond), a retest from the other side, then its end', () => {
  const C = fromMids(upMids());
  const H0 = trendlineHistory(C), [L0] = H0.lines, a = H0.atr, n = C.length;
  const v = (i) => at(L0, i);
  const add = [];
  // n: closes 0.5 ATR under the line: broken (not sure yet)
  add.push(bar(n, v(n) + 0.3 * a, v(n) + 0.4 * a, v(n) - 0.6 * a, v(n) - 0.5 * a));
  // n+1: back above before price went 1 ATR under: a false break, the line runs on
  add.push(bar(n + 1, v(n + 1) - 0.3 * a, v(n + 1) + 0.5 * a, v(n + 1) - 0.4 * a, v(n + 1) + 0.4 * a));
  // n+2: closes 0.6 ATR under: broken again; n+3: 1.3 ATR under: sure
  add.push(bar(n + 2, v(n + 2) + 0.2 * a, v(n + 2) + 0.3 * a, v(n + 2) - 0.8 * a, v(n + 2) - 0.6 * a));
  add.push(bar(n + 3, v(n + 3) - 0.6 * a, v(n + 3) - 0.5 * a, v(n + 3) - 1.3 * a, v(n + 3) - 1.1 * a));
  // n+4: back up to 0.1 ATR under the line, closes under it: the retest
  add.push(bar(n + 4, v(n + 4) - 0.9 * a, v(n + 4) - 0.1 * a, v(n + 4) - 1.0 * a, v(n + 4) - 0.5 * a));
  const step = (k) => trendlineHistory([...C, ...add.slice(0, k)]).lines.find((L) => L.id === L0.id);
  let L = step(1);
  assert.equal(L.st, 'broken');
  assert.equal(L.brk, n);
  assert.equal(L.sure, false, 'it may still fail');
  L = step(2);
  assert.equal(L.st, 'active', 'a false break: the line runs on');
  assert.deepEqual(L.fails, [n], 'the failed break is kept where it was');
  assert.equal(L.brk, null);
  L = step(3);
  assert.equal(L.st, 'broken');
  assert.equal(L.brk, n + 2);
  L = step(4);
  assert.equal(L.sure, true, 'price went 1 ATR beyond: a real break');
  assert.equal(L.st, 'broken');
  L = step(5);
  assert.equal(L.st, 'retest');
  assert.equal(L.rt, n + 4);
  assert.deepEqual(L.fails, [n]);
  // shown as it is: a broken line of 6 touches is the chart's one broken line
  const R = trendlineReading(trendlineHistory([...C, ...add]));
  const shown = R.lines.find((x) => x.id === L0.id);
  assert.equal(shown.st, 'retest');
  assert.equal(shown.main, false, 'beside the running lines, not one of them');
  assert.deepEqual([shown.brk, shown.rt, shown.fails], [2, 0, [4]], 'candles back');
  // its end: TL_KEEP candles after the retest (price staying under the line)
  const after = Array.from({ length: TL_KEEP }, (_, k) => {
    const i = n + 5 + k;
    return bar(i, v(i) - 1.2 * a, v(i) - 1.0 * a, v(i) - 1.6 * a, v(i) - 1.3 * a);
  });
  assert.ok(trendlineHistory([...C, ...add, ...after.slice(0, TL_KEEP - 1)]).lines.some((x) => x.id === L0.id));
  assert.ok(!trendlineHistory([...C, ...add, ...after]).lines.some((x) => x.id === L0.id), 'gone');
  const all = trendlineHistory([...C, ...add, ...after], { all: true }).lines.find((x) => x.id === L0.id);
  assert.equal(all.st, 'dead');
  assert.equal(all.end, n + 4 + TL_KEEP);
  // or as soon as a candle closes back above it after the real break
  const back = bar(n + 5, v(n + 5) - 0.4 * a, v(n + 5) + 0.6 * a, v(n + 5) - 0.5 * a, v(n + 5) + 0.4 * a);
  assert.ok(!trendlineHistory([...C, ...add, back]).lines.some((x) => x.id === L0.id));
});

test('a close a little beyond is a pierce, not a break; two such closes in a row break it', () => {
  const C = fromMids(upMids());
  const H0 = trendlineHistory(C), [L0] = H0.lines, a = H0.atr, n = C.length;
  const v = (i) => at(L0, i);
  const p1 = bar(n, v(n) + 0.3 * a, v(n) + 0.4 * a, v(n) - 0.2 * a, v(n) - 0.1 * a);
  let L = trendlineHistory([...C, p1]).lines[0];
  assert.equal(L.st, 'active');
  assert.deepEqual(L.pierces, [n]);
  const p2 = bar(n + 1, v(n + 1) - 0.1 * a, v(n + 1) + 0.1 * a, v(n + 1) - 0.2 * a, v(n + 1) - 0.1 * a);
  L = trendlineHistory([...C, p1, p2]).lines[0];
  assert.equal(L.st, 'broken');
  assert.equal(L.brk, n + 1);
});

test('the running candle: developing marks only (touch, pierce, break, retest), held until price is clearly back; the lines never change inside a candle', () => {
  const C = fromMids(upMids());
  const H = trendlineHistory(C), [L] = H.lines, a = H.atr, n = H.n, v = at(L, n);
  const run = (l, c, h = Math.max(c, l) + 0.2 * a) => ({ t: T0 + n * M5, o: c, h, l, c });
  const live = (r, prev = null) => trendlineReading(H, r, prev).lines[0].live;
  assert.equal(live(run(v + 0.1 * a, v + 0.5 * a)), 'touch');
  assert.equal(live(run(v + 1.0 * a, v + 1.4 * a)), null, 'away from it');
  assert.equal(live(run(v - 0.2 * a, v - 0.1 * a)), 'pierce');
  assert.equal(live(run(v - 0.6 * a, v - 0.4 * a)), 'break');
  // held: back just above the line, a pierce or break stays until 0.1 ATR back
  const was = (x) => ({ lines: [{ id: L.id, live: x }] });
  assert.equal(live(run(v - 0.05 * a, v + 0.05 * a), was('pierce')), 'pierce');
  assert.equal(live(run(v - 0.05 * a, v + 0.05 * a), was('break')), 'pierce');
  assert.equal(live(run(v - 0.1 * a, v - 0.05 * a), was('break')), 'break');
  assert.equal(live(run(v + 0.1 * a, v + 0.15 * a), was('pierce')), 'touch');
  assert.equal(live(run(v + 0.1 * a, v + 0.15 * a)), 'touch');
  // the rest of the reading is the finished candles' only
  const strip = (R) => R.lines.map(({ live: _, ...rest }) => rest);
  for (const r of [null, run(v + 0.1 * a, v + 0.5 * a), run(v - 0.6 * a, v - 0.4 * a)]) assert.deepEqual(strip(trendlineReading(H, r)), strip(trendlineReading(H)));
  for (const x of trendlineReading(H, run(v - 0.6 * a, v - 0.4 * a)).lines) assert.ok(x.live === null || TL_LIVE.includes(x.live));
  // a broken line (a real break): the running candle back at it from below, closing under it, is a developing retest
  const w = (i) => at(L, i);
  const broken = [...C, bar(n, w(n) + 0.2 * a, w(n) + 0.3 * a, w(n) - 0.8 * a, w(n) - 0.6 * a),
    bar(n + 1, w(n + 1) - 0.6 * a, w(n + 1) - 0.5 * a, w(n + 1) - 1.3 * a, w(n + 1) - 1.1 * a)];
  const HB = trendlineHistory(broken), vb = at(L, n + 2);
  assert.equal(HB.lines[0].sure, true);
  const back = { t: T0 + (n + 2) * M5, o: vb - 0.9 * a, h: vb - 0.1 * a, l: vb - 1.0 * a, c: vb - 0.5 * a };
  assert.equal(trendlineReading(HB, back).lines[0].live, 'retest');
  assert.equal(trendlineReading(HB, { ...back, h: vb - 0.6 * a, c: vb - 0.8 * a }).lines[0].live, null);
});

test('what the chart shows: at most one running line a side and one broken one, every state known, at every close of a long walk', () => {
  const C = walk(1400);
  const seen = new Set();
  for (let e = 200; e <= C.length; e++) {
    const H = trendlineHistory(C.slice(Math.max(0, e - 999), e));
    const R = trendlineReading(H, C[e] ?? null);
    if (!R) continue;
    assert.ok(R.lines.length <= 2 * TL_SHOW.side + TL_SHOW.events, 'never a crowd');
    for (const d of [1, -1]) assert.ok(R.lines.filter((x) => x.main && x.d === d).length <= TL_SHOW.side);
    assert.ok(R.lines.filter((x) => !x.main).length <= TL_SHOW.events);
    for (const x of R.lines) {
      assert.ok(TL_STATES.includes(x.st), x.st);
      seen.add(x.st);
      if (!x.main) assert.ok(x.touches.length >= 3, 'a broken line is shown only when it had been confirmed');
      if (x.main) {
        const dist = (x.d * (H.c - (x.p0 + x.s * x.b0))) / H.atr;
        assert.ok(dist <= TL_SHOW.far + 1e-6, 'never far from the price');
      }
    }
    allFinite(R);
  }
  for (const st of TL_STATES) assert.ok(seen.has(st), `the walk shows ${st}`);
});

test('a FORMING line (two touches) is shown only while the market moves; a far line is not shown', () => {
  const C = fromMids(upMids({ waves: 2 }));
  const H = trendlineHistory(C);
  assert.equal(H.lines.length, 1);
  assert.equal(H.lines[0].touches.length, 2);
  assert.equal(trendlineReading({ ...H, er: 0.5 }).lines[0].st, 'forming');
  assert.deepEqual(trendlineReading({ ...H, er: 0.1 }).lines, [], 'choppy: hidden');
  assert.deepEqual(trendlineReading({ ...H, c: H.c + 10 * H.atr }).lines, [], 'price far away: hidden');
  assert.ok(efficiency(C, C.length - 1) >= 0 && efficiency(C, C.length - 1) <= 1);
  assert.equal(efficiency(C, 3), null, 'too few closes');
});

test('no repaint: candle by candle, as the app reads it (the newest 999 finished candles), a line\'s two points never move, its touches and failed breaks are never taken back', () => {
  const C = walk(1400, 11);
  const geo = new Map(), hist = new Map();
  let lines = 0, checks = 0;
  for (let e = 120; e <= C.length; e++) {
    const w = C.slice(Math.max(0, e - 999), e);
    const H = trendlineHistory(w);
    for (const L of H.lines) {
      const g = JSON.stringify([w[L.ai].t, L.ap, w[L.bi].t, L.bp, L.slope, L.d, w[L.born].t]);
      if (!geo.has(L.id)) { geo.set(L.id, g); lines++; }
      assert.equal(g, geo.get(L.id), `${L.id} moved at close ${e}`);
      const touches = L.touches.map((i) => w[i].t), fails = L.fails.map((i) => w[i].t);
      const before = hist.get(L.id);
      if (before) {
        for (const t of before.touches) if (t >= w[0].t) assert.ok(touches.includes(t), `${L.id}: a touch was taken back`);
        for (const t of before.fails) assert.ok(fails.includes(t), `${L.id}: a failed break was taken back`);
        if (before.sure) assert.equal(w[L.brk]?.t ?? (L.rt != null ? before.brk : null), before.brk, `${L.id}: a real break moved`);
      }
      hist.set(L.id, { touches, fails, sure: L.sure, brk: L.brk == null ? null : w[L.brk].t });
      checks++;
    }
  }
  assert.ok(lines >= 50 && checks >= 1000, `${lines} lines, ${checks} checks`);
  // the same candles always give the same lines
  assert.deepEqual(trendlineHistory(C.slice(-999)), trendlineHistory(C.slice(-999)));
});

test('the feed: no history, no lines; the last reading of the same candle holds a developing mark, a new candle starts afresh', () => {
  const C = fromMids(upMids());
  const H = trendlineHistory(C), [L] = H.lines, a = H.atr, v = at(L, H.n);
  const run = (c) => ({ t: T0 + H.n * M5, o: c, h: c + 0.2 * a, l: c - 0.05 * a, c });
  const feed = new TrendlineFeed();
  assert.equal(feed.value(), null);
  assert.equal(feed.value({ history: null, running: run(v) }), null);
  assert.equal(feed.value({ history: H, running: run(v - 0.4 * a) }).lines[0].live, 'break');
  assert.equal(feed.value({ history: H, running: run(v + 0.05 * a) }).lines[0].live, 'pierce', 'held: not clearly back yet');
  // a new candle (another history): the old mark is not carried over
  const H2 = { ...H, t: H.t + M5 };
  assert.equal(feed.value({ history: H2, running: run(v + 0.05 * a) }).lines[0].live, 'touch');
  assert.deepEqual(feed.value({ history: H, running: null }), trendlineReading(H));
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
  const T = Date.UTC(2026, 0, 5, 8), open0 = T + 5 * M, next = T + 10 * M;
  m5.session = new CandleSession(open0, 100_000, null, 'M5');
  m5.synced = true;
  m5.builder.reset(next, 100_000);
  const kept = [];
  for (let t = open0, p = 100_000; t < next; t += 1000) {
    const o = p; p += Math.sin(t / 7000) * 3;
    kept.push({ t, o, h: Math.max(o, p) + 1, l: Math.min(o, p) - 1, c: p, v: 0.5, bv: 0.3, n: 3 });
  }
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  const leg = fromMids(upMids({ waves: 8, lead: 200 }), { t0: open0 - 248 * M5 }).map((b) => ({ ...b, v: 30, bv: 15, n: 9 }));
  const candles = [...leg, { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }];
  m5.pre = { openTime: next, at: next - 30_000, bars: { candles } };
  feed.now = () => next + 200;
  feed.socket.onMessage('aggTrade', { a: 1, p: '100123', q: '0.4', T: next + 100, E: next + 100, m: false, f: 1, l: 1 });
  await waitFor(() => m5.synced && !m5.syncing);
  assert.deepEqual(ex.calls, [], 'no request');
  const finished = [...candles.slice(0, -1), aggregateBars(kept, 5 * M)[0]];
  assert.deepEqual(m5.ctx.tl, trendlineHistory(finished));
  assert.equal(m5.ctx.tl.t, open0, 'up to the candle that just closed');
  assert.ok(m5.ctx.tl.lines.length >= 1, 'the leg\'s support');
});
