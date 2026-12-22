import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trendStrength, trendTools, windowStrength, trendReading, TREND_MIN_CANDLES, TREND_BANDS, TREND_WEIGHTS, TREND_FLOOR,
  trendNet, trendNets, trendAhead, TREND_BEHIND,
} from '../src/analyzers/trend.js';
import { lifeAt, lifeAhead } from '../src/analyzers/trendLife.js';
import { TrendFeed, TREND_TIMEFRAMES, TREND_RETRY_MS } from '../src/data/trendFeed.js';
import { drawPip, pipLayout, trendOf, chartOf, smcOf, TREND_LEAN, TREND_H, SMC_H } from '../src/ui/pipDraw.js';

/*
 * The trend-strength engine (src/analyzers/trend.js), its one reading per timeframe
 * (trendReading), its candles (src/data/trendFeed.js) and its row in the floating window
 * (src/ui/pipDraw.js), on made-up markets: a quiet random walk, then a last stretch that trends
 * up, down, sideways or jumps once.
 */

/** A seeded random walk of n one-minute candles: each close drift + noise of about ±vol. */
function walk(n, { drift = 0, vol = 50, start = 100_000, t0 = 0, seed = 1 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  let p = start;
  for (let i = 0; i < n; i++) {
    const o = p, c = o + drift + (rnd() - 0.5) * 2 * vol;
    out.push({ t: t0 + i * 60_000, o, c, h: Math.max(o, c) + rnd() * 0.6 * vol, l: Math.min(o, c) - rnd() * 0.6 * vol });
    p = c;
  }
  return out;
}
const BASE = walk(560);
/** The base walk and then n candles of drift (per candle) and noise vol. */
const tail = (drift, n = 14, vol = 50, seed = 7) => [...BASE, ...walk(n, { drift, vol, start: BASE.at(-1).c, t0: BASE.at(-1).t + 60_000, seed })];
const DEPTHS = ['micro', 'middle', 'main'];
const scale = (list, k) => list.map((b) => ({ ...b, o: b.o * k, h: b.h * k, l: b.l * k, c: b.c * k }));

test('trend: every value two digits at most, bullish + bearish never over 99, a length inside its depth', () => {
  for (const drift of [-90, -40, -10, 0, 10, 40, 90]) {
    for (const seed of [3, 7, 11]) {
      const r = trendStrength(tail(drift, 14, 50, seed));
      for (const d of DEPTHS) {
        const x = r[d];
        assert.ok(x, `${d} measured`);
        assert.ok(Number.isInteger(x.bull) && Number.isInteger(x.bear) && x.bull >= 0 && x.bear >= 0, `${d} whole`);
        assert.ok(x.bull + x.bear <= 99, `${d} ${x.bull}+${x.bear} ≤ 99`);
        const [lo, hi] = TREND_BANDS[d];
        assert.ok(x.len >= lo && x.len <= hi, `${d} length ${x.len} in ${lo}–${hi}`);
      }
    }
  }
});

test('trend: a steady rise is bullish at every depth, a steady fall bearish (mirror)', () => {
  const up = trendStrength(tail(40)), down = trendStrength(tail(-40));
  for (const d of DEPTHS) {
    assert.ok(up[d].bull >= 60 && up[d].bear <= 10, `up ${d}: ${up[d].bull}/${up[d].bear}`);
    assert.ok(down[d].bear >= 60 && down[d].bull <= 10, `down ${d}: ${down[d].bull}/${down[d].bear}`);
  }
});

test('trend: sideways is weak on both sides; a stronger rise is stronger', () => {
  const flat = trendStrength(tail(0, 14, 50, 3)), up = trendStrength(tail(40, 14, 50, 3));
  for (const d of DEPTHS) {
    assert.ok(flat[d].bull + flat[d].bear < up[d].bull + up[d].bear, `${d}: chop has less trend`);
    assert.ok(Math.max(flat[d].bull, flat[d].bear) < 60, `${d} chop ${flat[d].bull}/${flat[d].bear}`);
  }
  const weak = trendStrength(tail(15, 14, 50, 3)).main, strong = trendStrength(tail(60, 14, 50, 3)).main;
  assert.ok(strong.bull > weak.bull, `main ${weak.bull} < ${strong.bull}`);
});

test('trend: the same at any price and any volatility (all measured in ATR)', () => {
  for (const drift of [-40, 0, 40]) {
    const list = tail(drift);
    assert.deepEqual(trendStrength(scale(list, 10)), trendStrength(list), `×10, drift ${drift}`);
    assert.deepEqual(trendStrength(scale(list, 0.01)), trendStrength(list), `×0.01, drift ${drift}`);
  }
});

test('trend: one jump is an impulse, weaker than a steady trend of the same move', () => {
  const list = tail(0, 14, 50, 5);
  const e = list.length - 1;
  // a 5-candle window: the same net move, once as four flat candles and one jump, once steady
  const jump = list.slice(0, -5), steady = list.slice(0, -5);
  let p = jump.at(-1).c, q = p;
  for (let i = 0; i < 5; i++) {
    const t = jump.at(-1).t + 60_000;
    const d = i === 2 ? 400 : 0;
    jump.push({ t, o: p, c: p + d, h: p + d + 10, l: p - 10 }); p += d;
    steady.push({ t, o: q, c: q + 80, h: q + 90, l: q - 10 }); q += 80;
  }
  const P = (l) => windowStrength(trendTools(l), e, 5);
  assert.ok(P(jump).k < P(steady).k, `jump ${P(jump).k.toFixed(2)} < steady ${P(steady).k.toFixed(2)}`);
});

test('trend: a dead market (ATR far under its usual) cannot show a full trend', () => {
  const quiet = [...BASE, ...walk(14, { drift: 4, vol: 5, start: BASE.at(-1).c, t0: BASE.at(-1).t + 60_000, seed: 9 })];
  const loud = tail(40, 14, 50, 9);
  assert.ok(trendStrength(quiet).main.bull < trendStrength(loud).main.bull);
  assert.ok(trendStrength(quiet).main.bull + trendStrength(quiet).main.bear <= 60, 'capped');
});

test('trend: too few candles, or no movement to measure by: every depth unknown', () => {
  const none = { micro: null, middle: null, main: null };
  assert.deepEqual(trendStrength([]), none);
  assert.deepEqual(trendStrength(null), none);
  assert.deepEqual(trendStrength(BASE.slice(0, TREND_MIN_CANDLES - 1)), none);
  assert.ok(trendStrength(BASE.slice(0, TREND_MIN_CANDLES)).main, 'enough with the least');
  const flat = Array.from({ length: 80 }, (_, i) => ({ t: i * 60_000, o: 100, h: 100, l: 100, c: 100 }));
  assert.deepEqual(trendStrength(flat), none, 'no range at all: no yardstick');
  const bad = tail(40).map((b, i) => (i % 7 ? b : { ...b, c: NaN }));
  for (const d of DEPTHS) assert.ok(trendStrength(bad)[d], 'broken candles are skipped');
});

test('trend: only the candles given count (a running candle is not passed in)', () => {
  const list = tail(40);
  assert.deepEqual(trendStrength(list.slice(0, -1)), trendStrength(list.slice(0, -1)), 'pure');
  assert.notDeepEqual(trendStrength(list), trendStrength(list.slice(0, -1)), 'each close moves it');
});

test('trend: every depth says how far its lengths agree (0–1); a steady trend\'s lengths agree', () => {
  for (const drift of [-90, -40, 0, 40, 90]) {
    for (const seed of [3, 7, 11]) {
      const r = trendStrength(tail(drift, 14, 50, seed));
      for (const d of DEPTHS) assert.ok(r[d].agree >= 0 && r[d].agree <= 1 && Math.round(r[d].agree * 100) === r[d].agree * 100, `${d} ${r[d].agree}`);
    }
  }
  for (const drift of [40, -40]) {
    const r = trendStrength(tail(drift));
    for (const d of DEPTHS) assert.ok(r[d].agree >= 0.9, `drift ${drift} ${d}: ${r[d].agree}`);
  }
});

// ---------- one reading per timeframe ----------

/** { micro, middle, main } of [bull, bear] (null: unknown). */
const depthsOf = (a, b, c) => Object.fromEntries(DEPTHS.map((d, i) => {
  const x = [a, b, c][i];
  return [d, x ? { bull: x[0], bear: x[1], ...(x[2] != null ? { agree: x[2] } : {}) } : null];
}));

test('reading: base weights ∝ √(mean length): Micro 22 %, Middle 34 %, Main 44 %', () => {
  assert.deepEqual(Object.keys(TREND_WEIGHTS), DEPTHS);
  assert.ok(Math.abs(TREND_WEIGHTS.micro + TREND_WEIGHTS.middle + TREND_WEIGHTS.main - 1) < 1e-12);
  assert.deepEqual(DEPTHS.map((d) => Math.round(100 * TREND_WEIGHTS[d])), [22, 34, 44]);
  assert.ok(Math.abs(TREND_WEIGHTS.main / TREND_WEIGHTS.micro - Math.sqrt(12 / 3)) < 1e-12);
  // all three equally clean: the shares are the base weights
  const r = trendReading(depthsOf([60, 0], [60, 0], [60, 0]));
  for (const d of DEPTHS) assert.ok(Math.abs(r.weight[d] - TREND_WEIGHTS[d]) < 1e-12, d);
});

test('reading: the screenshot\'s numbers: M1 sideways, M5 ▼18, M15 ▼51', () => {
  const m1 = trendReading(depthsOf([27, 9], [16, 8], [16, 8]));
  const m5 = trendReading(depthsOf([16, 34], [7, 32], [10, 22]));
  const m15 = trendReading(depthsOf([9, 37], [7, 70], [5, 58]));
  assert.deepEqual([m1.bull, m1.bear, m1.net, m1.dir, m1.state], [19, 8, 11, 0, 'chop']);
  assert.deepEqual([m5.bull, m5.bear, m5.net, m5.dir, m5.state], [10, 28, -18, -1, 'trend']);
  assert.deepEqual([m15.bull, m15.bear, m15.net, m15.dir, m15.state], [7, 58, -51, -1, 'trend']);
  assert.deepEqual(m15.lean, { micro: -1, middle: -1, main: -1 });
  assert.deepEqual(m1.lean, { micro: 1, middle: 0, main: 0 });
});

test('reading: a muddled depth (two-sided, or its lengths disagree) loses weight, never more than half', () => {
  const clean = trendReading(depthsOf([60, 0, 1], [40, 10], [40, 10]));
  const split = trendReading(depthsOf([60, 0, 0], [40, 10], [40, 10]));
  const ratio = (r) => r.weight.micro / r.weight.main;
  assert.ok(Math.abs(ratio(split) / ratio(clean) - TREND_FLOOR) < 1e-12, 'its lengths cancel out: half its say');
  const both = trendReading(depthsOf([30, 30], [40, 10], [40, 10]));
  assert.ok(Math.abs(ratio(both) / ratio(clean) - TREND_FLOOR) < 1e-12, 'both sides alike: half its say');
  const unknownAgree = trendReading(depthsOf([60, 0], [40, 10], [40, 10]));
  assert.deepEqual(unknownAgree, clean, 'agree unknown counts as 1');
});

test('reading: one clean Micro push cannot make a sideways timeframe strong', () => {
  const r = trendReading(depthsOf([80, 0], [8, 8], [6, 6]));
  assert.ok(r.net > 0 && r.net < 40, `net ${r.net}`);
  const steady = trendReading(depthsOf([80, 0], [75, 2], [70, 4]));
  assert.ok(steady.net >= 70 && steady.state === 'trend', `aligned ${steady.net}`);
});

test('reading: states: pullback (Micro against Main), reversal (Micro and Middle against), chop', () => {
  assert.equal(trendReading(depthsOf([8, 48], [40, 12], [60, 6])).state, 'pullback');
  const rev = trendReading(depthsOf([55, 8], [42, 14], [9, 50]));
  assert.equal(rev.state, 'reversal');
  assert.equal(rev.dir, 0, 'two against one: the reading itself is about even');
  assert.equal(trendReading(depthsOf([14, 11], [9, 12], [7, 8])).state, 'chop');
  assert.equal(trendReading(depthsOf([20, 50], [45, 10], [50, 10])).state, 'pullback');
  // Main without a side: no pullback or reversal, whatever Micro does
  assert.notEqual(trendReading(depthsOf([60, 2], [50, 5], [12, 10])).state, 'reversal');
});

test('reading: whole numbers, bull + bear ≤ 99, a mirror image for the other side', () => {
  const vals = [[0, 0], [99, 0], [0, 99], [50, 49], [49, 50], [27, 9], [7, 70], [33, 33], [12, 3], [61, 14]];
  for (const a of vals) for (const b of vals) for (const c of vals) {
    const r = trendReading(depthsOf(a, b, c));
    assert.ok(Number.isInteger(r.bull) && Number.isInteger(r.bear) && r.bull >= 0 && r.bear >= 0 && r.bull + r.bear <= 99, JSON.stringify([a, b, c, r]));
    assert.equal(r.net, r.bull - r.bear);
    const m = trendReading(depthsOf([a[1], a[0]], [b[1], b[0]], [c[1], c[0]]));
    assert.equal(m.dir + r.dir, 0);
    assert.equal(m.state, r.state);
    assert.ok(Math.abs(m.net + r.net) <= 1, 'mirror (rounding: one point)');
  }
});

test('reading: fewer than two depths known: none; the engine\'s steady rise and fall read as trends', () => {
  assert.equal(trendReading(null), null);
  assert.equal(trendReading(depthsOf(null, null, [60, 4])), null);
  assert.equal(trendReading(depthsOf([60, 4], null, null)), null);
  const two = trendReading(depthsOf(null, [50, 5], [60, 4]));
  assert.ok(two && two.dir === 1 && two.weight.micro === 0 && two.lean.micro === null);
  const up = trendReading(trendStrength(tail(40))), down = trendReading(trendStrength(tail(-40)));
  assert.ok(up.dir === 1 && up.state === 'trend' && up.net >= 50, `up ${up.net}`);
  assert.ok(down.dir === -1 && down.state === 'trend' && down.net <= -50, `down ${down.net}`);
  assert.equal(trendReading(trendStrength(BASE.slice(0, 10))), null, 'too few candles');
});

// ---------- every candle, and a depth's life (the lines on the M5 chart) ----------

test('trendNets: at every past candle the very number the engine gave when it closed, whatever came after; only with all the history the newest one has', () => {
  const list = walk(TREND_BEHIND + 60, { drift: 4, vol: 60, seed: 11 }).map((b, i) => (i > TREND_BEHIND + 30 ? { ...b, o: b.o - 9 * (i - TREND_BEHIND - 30), c: b.c - 11 * (i - TREND_BEHIND - 30), h: b.h, l: b.l - 12 * (i - TREND_BEHIND - 30) } : b));
  const T = trendTools(list), rows = trendNets(T);
  assert.equal(rows.length, 60);
  assert.equal(rows[0].t, list[TREND_BEHIND].t);
  for (const [i, r] of rows.entries()) {
    const card = trendStrength(list.slice(i, TREND_BEHIND + 1 + i)); // what the feed would have measured at that close
    for (const d of DEPTHS) assert.equal(r[d], trendNet(card[d]), `${d} at ${i}`);
  }
  assert.deepEqual(trendNets(T, { from: list.at(-20).t, to: list.at(-5).t }), rows.slice(-20, -5), 'a part: the same numbers');
  assert.deepEqual(trendNets(trendTools(list.slice(0, TREND_BEHIND))), []);
});

test('trendAhead: what the engine would show were the running candle closed now; the tools are afterwards as before', () => {
  const list = tail(22, 16), T = trendTools(list.slice(0, -2)), before = JSON.stringify(T);
  const ahead = trendAhead(T, list.slice(-2));
  assert.deepEqual(ahead.map((r) => r.t), list.slice(-2).map((b) => b.t));
  for (const d of DEPTHS) assert.ok(Math.abs(ahead[1][d] - trendNet(trendStrength(list)[d])) <= 1, `${d}: ${ahead[1][d]}`); // (the usual ATR is that of the finished ones)
  assert.equal(JSON.stringify(T), before);
  assert.deepEqual(trendAhead(T, []), []);
  assert.equal(list.length, 576, 'the caller\'s list is not touched');
});

test('lifeAt: no side → about to form → started → holds → about to end → ended, on the card\'s own limit for a side', () => {
  const run = (vs, prev = null) => { const out = []; for (const v of vs) out.push(prev = lifeAt(prev, v)); return out; };
  const phases = (vs) => run(vs).map((q) => q.phase).join(' ');
  assert.equal(phases([0, 3, 8, 12, 16, 40, 60, 38, 30, 17, 12, 4]), 'off off build build start run run fade fade fade end off');
  assert.equal(phases([0, -3, -8, -12, -16, -40, -60, -38, -30, -17, -12, -4]), 'off off build build start run run fade fade fade end off', 'the mirror image');
  assert.equal(phases([20, 25]), 'run run', 'a side already there when the numbers begin has no start');
  assert.equal(phases([0, 30, -20, -30]), 'off start start run', 'straight to the other side: that one starts');
  assert.equal(phases([0, 40, 24, 30, 35]), 'off start fade fade run', 'back over 85 % of its best: it holds again');
  assert.equal(phases([0, 12, 9]), 'off build off', 'getting weaker again: nothing is coming');
  const ks = run([0, 8, 10, 12, 14]).slice(1).map((q) => q.k);
  assert.ok(ks.every((k, i) => k >= 0 && k <= 1 && (!i || k > ks[i - 1])), `closer and closer: ${ks}`);
  const out = run([0, 60, 38, 30, 20]).slice(2).map((q) => q.k);
  assert.ok(out.every((k, i) => k >= 0.45 && k <= 1 && (!i || k >= out[i - 1])) && out[2] > out[0], `less and less left: ${out}`);
  for (let v = -99; v <= 99; v++) assert.equal(lifeAt(null, v).side, v >= TREND_LEAN ? 1 : v <= -TREND_LEAN ? -1 : 0);
  assert.equal(lifeAt(null, null), null);
  assert.equal(run([0, 60, 0]).at(-1).dir, 1, 'the side that ended');
});

test('lifeAhead: on the running candle nothing has started or ended yet, only what would be', () => {
  const at = (v, side = 0, phase = 'off', peak = 0) => ({ v, side, dir: side || Math.sign(v), phase, k: 0, peak });
  const say = (last, v) => { const q = lifeAhead(last, v); return [q.phase, q.dir, q.from]; };
  assert.deepEqual(say(at(12, 0, 'build'), 20), ['starting', 1, 0]);
  assert.deepEqual(say(at(12, 0, 'build'), 13), ['build', 1, 0]);
  assert.deepEqual(say(at(2), 9), ['off', 1, 0], 'a finished candle has to show it first');
  assert.deepEqual(say(at(30, 1, 'run', 40), 33), ['run', 1, 1]);
  assert.deepEqual(say(at(20, 1, 'fade', 60), 18), ['fade', 1, 1]);
  assert.deepEqual(say(at(20, 1, 'fade', 60), 8), ['ending', 1, 1]);
  assert.deepEqual(say(at(20, 1, 'fade', 60), -30), ['ending', -1, 1]);
  assert.equal(lifeAhead(null, 5), null);
  assert.equal(lifeAhead(at(3), null), null);
});

// ---------- the feed ----------

test('feed: asks each timeframe once per close, measures only finished candles, retries a failure', async () => {
  let now = 15 * 60_000 * 1000 + 2_000; // 2 s after a close of all three
  const asked = [];
  let fail = false;
  const exchange = {
    async klines(interval, { limit }) {
      asked.push(interval);
      if (fail) throw new Error('down');
      const tf = TREND_TIMEFRAMES.find((x) => x.interval === interval);
      const open = Math.floor(now / tf.ms) * tf.ms;
      // the newest `limit`, the running one too (as Binance gives them)
      return walk(limit, { drift: 30, t0: open - (limit - 1) * tf.ms }).map((b, i, a) => ({ ...b, t: open - (a.length - 1 - i) * tf.ms }));
    },
  };
  const feed = new TrendFeed({ now: () => now, exchange });
  feed.tick();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked.sort(), ['15m', '1m', '5m']);
  const v = feed.value();
  for (const id of ['M1', 'M5', 'M15']) assert.ok(v[id]?.main?.bull > v[id].main.bear, `${id} measured`);
  asked.length = 0;
  now += 30_000; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, [], 'nothing closed: nothing asked');
  now += 30_000; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m'], 'the next minute: M1 only');
  // a failure: asked again after the retry time, the old numbers kept meanwhile
  asked.length = 0; fail = true;
  now += 60_000; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m']);
  feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m'], 'not at once');
  assert.ok(feed.value().M1, 'one candle old: still shown');
  now += TREND_RETRY_MS; fail = false; feed.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, ['1m', '1m'], 'asked again');
  // two candles old: not shown
  fail = true; now += 3 * 60_000;
  assert.equal(feed.value().M1, null);
});

// ---------- the row in the floating window ----------

test('row: trendOf keeps whole 0–99 numbers, unknown as null, one reading per timeframe, and counts the timeframes that lean', () => {
  const t = trendOf({
    M1: { micro: { bull: 72, bear: 8, agree: 0.9 }, middle: { bull: 58, bear: 15 }, main: { bull: 41, bear: 22 } },
    M5: { micro: { bull: 18, bear: 64 }, middle: { bull: 35, bear: 40 }, main: null },
    M15: { micro: { bull: 120, bear: 1 }, middle: { bull: 5.5, bear: 2 }, main: { bull: 74, bear: 6, agree: 7 } },
  });
  assert.deepEqual(t.tfs.map((x) => x.id), ['M1', 'M5', 'M15']);
  assert.deepEqual(t.tfs[0].tiles[0], { bull: 72, bear: 8, agree: 0.9 });
  assert.deepEqual(t.tfs[0].tiles[1], { bull: 58, bear: 15 });
  assert.equal(t.tfs[1].tiles[2], null);
  assert.equal(t.tfs[2].tiles[0], null, 'over 99');
  assert.equal(t.tfs[2].tiles[1], null, 'not whole');
  assert.deepEqual(t.tfs[2].tiles[2], { bull: 74, bear: 6 }, 'an agree outside 0–1 is dropped');
  assert.equal(TREND_LEAN, 15);
  assert.deepEqual([t.tfs[0].reading.dir, t.tfs[0].reading.state], [1, 'trend'], 'M1: all three bullish');
  assert.deepEqual([t.tfs[1].reading.dir, t.tfs[1].reading.lean.main], [-1, null], 'M5: two depths are enough');
  assert.equal(t.tfs[2].reading, null, 'M15: one depth known, no reading');
  assert.deepEqual([t.up, t.down, t.known, t.aligned], [1, 1, 2, false]);
  const up = { micro: { bull: 70, bear: 5 }, middle: { bull: 60, bear: 8 }, main: { bull: 55, bear: 9 } };
  const all = trendOf({ M1: up, M5: up, M15: up });
  assert.deepEqual([all.up, all.down, all.known, all.aligned], [3, 0, 3, true]);
  assert.deepEqual(trendOf(null), { tfs: ['M1', 'M5', 'M15'].map((id) => ({ id, tiles: [null, null, null], reading: null })), up: 0, down: 0, known: 0, aligned: false });
});

/** A 2D context that records texts (width 0.6 × size per character). */
function recorder() {
  const texts = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, texts,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, color: this.fillStyle });
    },
  };
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'closePath', 'fill', 'stroke', 'rect', 'setTransform']) ctx[name] = () => {};
  return ctx;
}

test('row: drawn right above the E / I line, one line, inside the picture, no text over another, nothing else moved', () => {
  const lean = {
    M1: { micro: { bull: 72, bear: 8 }, middle: { bull: 58, bear: 15 }, main: { bull: 41, bear: 22 } },
    M5: { micro: { bull: 18, bear: 64 }, middle: { bull: 35, bear: 40 }, main: null },
    M15: { micro: { bull: 55, bear: 20 }, middle: { bull: 61, bear: 14 }, main: { bull: 74, bear: 6 } },
  };
  // sideways, unknown, a reversal starting
  const odd = {
    M1: { micro: { bull: 14, bear: 11 }, middle: { bull: 9, bear: 12 }, main: { bull: 7, bear: 8 } },
    M5: null,
    M15: { micro: { bull: 55, bear: 8 }, middle: { bull: 42, bear: 14 }, main: { bull: 9, bear: 50 } },
  };
  for (const [value, numbers, badge] of [[lean, 3, ['2', '1']], [odd, 2, ['0', '0']]]) {
    for (const [width, height] of [[1280, 720], [960, 960], [1600, 576], [720, 1280]]) {
      const base = { live: true, chart: chartOf([], null), smc: smcOf(null) };
      const c = recorder();
      const L = drawPip(c, { ...base, trend: trendOf(value) }, { width, height, radius: 100 });
      assert.deepEqual(L, pipLayout(width, height, 100, 2, height, [SMC_H, TREND_H]), 'two lines, the trend line TREND_H of a line high');
      assert.equal(L.rows[1].h, Math.round(0.84 * L.line));
      const row = L.rows[1];
      const mine = c.texts.filter((t) => t.y0 >= row.y - 1e-6 && t.y1 <= row.y + row.h + 1e-6);
      assert.equal(mine.filter((t) => /^\d\d$/.test(t.str)).length, numbers, 'one number per timeframe with a reading');
      assert.equal(mine.filter((t) => t.str === '––').length, 3 - numbers, 'unknown: ––');
      for (const id of ['M1', 'M5', 'M15', '▲', '▼', ...badge]) assert.ok(mine.some((t) => t.str === id), id);
      if (value === odd) assert.ok(mine.some((t) => t.str === '≈'), 'sideways: ≈');
      for (const t of mine) assert.ok(t.x0 >= row.x - 1e-6 && t.x1 <= row.x + row.w + 1e-6, `${t.str} inside @ ${width}×${height}`);
      for (let i = 0; i < mine.length; i++) {
        for (let j = i + 1; j < mine.length; j++) {
          const a = mine[i], b = mine[j];
          const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;
          assert.ok(!over, `"${a.str}" over "${b.str}"`);
        }
      }
      for (const t of c.texts) assert.ok(!/undefined|NaN|null|Infinity/.test(t.str), t.str);
      // the E / I line where it always is
      const plain = recorder();
      const L0 = drawPip(plain, base, { width, height, radius: 100 });
      assert.deepEqual(L.smc, L0.smc, 'the E / I line has not moved');
    }
  }
});
