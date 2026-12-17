import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  rsiSeries, rsiHistory, rsiReading, rsiModel, divergenceOf, slopeClass,
  RSI_PERIODS, RSI_MIN_CANDLES, RSI_HISTORY, RSI_PIVOT, RSI_FRESH, RSI_STOCH, RSI_ATR,
} from '../src/analyzers/rsi.js';
import { atrSeries } from '../src/analyzers/range.js';
import { RsiFeed, joinBars, structureBias, RSI_SECONDS_LAG_MS } from '../src/data/rsiFeed.js';
import { SecondStore } from '../src/store/secondStore.js';

/*
 * The RSI engine (src/analyzers/rsi.js): Wilder's RSI 3 / 7 / 14, adaptive zones, the stochastic,
 * divergences and their life, the M5 reading; and its data (src/data/rsiFeed.js), read from what
 * the page already has. On made-up markets: seeded random walks.
 */

const M1 = 60_000, M5 = 300_000, M15 = 900_000;

/** A seeded random walk of n candles every ms: each close drift + noise of about ±vol. */
function walk(n, { ms = M5, drift = 0, vol = 40, start = 90_000, t0 = Date.UTC(2026, 10, 1), seed = 1 } = {}) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  let p = start;
  for (let i = 0; i < n; i++) {
    const o = p, c = o + drift + (rnd() - 0.5) * 2 * vol;
    out.push({ t: t0 + i * ms, o, c, h: Math.max(o, c) + rnd() * 0.6 * vol, l: Math.min(o, c) - rnd() * 0.6 * vol });
    p = c;
  }
  return out;
}

/** Wilder's RSI written out plainly: the simple mean of the first n changes, then Wilder's average. */
function referenceRsi(closes, n) {
  const out = closes.map(() => NaN);
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
  g /= n; l /= n;
  out[n] = g + l > 0 ? 100 - 100 / (1 + g / l) : 50;
  if (l === 0 && g > 0) out[n] = 100;
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
  }
  return out;
}

/** The slow stochastic written out plainly: raw %K over k candles, %K its mean over smooth, %D the mean of %K over d. */
function referenceStoch(bars) {
  const { k, smooth, d } = RSI_STOCH;
  const raw = bars.map((b, i) => {
    if (i < k - 1) return NaN;
    const w = bars.slice(i - k + 1, i + 1), hh = Math.max(...w.map((x) => x.h)), ll = Math.min(...w.map((x) => x.l));
    return hh > ll ? (100 * (b.c - ll)) / (hh - ll) : 50;
  });
  const avg = (xs, i, n) => (i >= n - 1 && xs.slice(i - n + 1, i + 1).every(Number.isFinite) ? xs.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n : NaN);
  const K = raw.map((_, i) => avg(raw, i, smooth));
  const D = K.map((_, i) => avg(K, i, d));
  return { k: K.at(-1), d: D.at(-1) };
}

const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

// ---------- RSI, zones, stochastic, ATR ----------

test('RSI: Wilder\'s RSI 3, 7 and 14, the same as written out plainly; 100 only rising, 0 only falling, 50 flat', () => {
  for (const seed of [1, 5, 9]) {
    const closes = walk(600, { seed }).map((b) => b.c);
    for (const n of RSI_PERIODS) {
      const { values } = rsiSeries(closes, n), ref = referenceRsi(closes, n);
      assert.ok(values.slice(0, n).every(Number.isNaN), 'nothing before n changes');
      for (let i = n; i < closes.length; i++) assert.ok(close(values[i], ref[i]), `RSI ${n} at ${i}: ${values[i]} vs ${ref[i]}`);
    }
  }
  const up = Array.from({ length: 40 }, (_, i) => 100 + i), flat = up.map(() => 100);
  for (const n of RSI_PERIODS) {
    assert.equal(rsiSeries(up, n).values.at(-1), 100);
    assert.equal(rsiSeries(up.map((x) => -x), n).values.at(-1), 0);
    assert.equal(rsiSeries(flat, n).values.at(-1), 50);
  }
});

test('history: needs RSI_MIN_CANDLES finished candles in time order; the same candles give the same history (a reload shows the same)', () => {
  const bars = walk(700, { seed: 3 });
  assert.equal(rsiHistory(bars.slice(0, RSI_MIN_CANDLES - 1), M5), null);
  assert.ok(rsiHistory(bars.slice(0, RSI_MIN_CANDLES), M5));
  assert.equal(rsiHistory([...bars.slice(0, 300), bars[100]], M5), null, 'out of order');
  assert.equal(rsiHistory(bars, 0), null);
  assert.equal(rsiHistory(null, M5), null);
  const copy = JSON.parse(JSON.stringify(bars));
  const a = rsiHistory(bars, M5), b = rsiHistory(copy, M5);
  assert.deepEqual(a, b);
  assert.deepEqual(bars, copy, 'the candles are not changed');
  assert.equal(a.t, bars.at(-1).t);
  assert.equal(a.close, bars.at(-1).c);
});

test('zones: each RSI\'s 10th and 90th percentile of its last RSI_HISTORY values, not a fixed 30 / 70', () => {
  const bars = walk(900, { seed: 11 }), H = rsiHistory(bars, M5), closes = bars.map((b) => b.c);
  for (const n of RSI_PERIODS) {
    const v = rsiSeries(closes, n).values.slice(-RSI_HISTORY).sort((a, b) => a - b);
    const q = (p) => { const x = (v.length - 1) * p, i = Math.floor(x); return v[i] + (v[i + 1] - v[i]) * (x - i); };
    assert.ok(close(H.zones[n][0], q(0.1)) && close(H.zones[n][1], q(0.9)), `RSI ${n}`);
    assert.ok(H.zones[n][0] < 50 && H.zones[n][1] > 50);
  }
  // the fastest RSI swings widest: its zones are farther out than RSI 14's
  assert.ok(H.zones[3][0] < H.zones[14][0] && H.zones[3][1] > H.zones[14][1]);
});

test('reading: the history stepped by the running candle is exactly a full recount (RSI, stochastic, ATR), every half second', () => {
  for (const seed of [2, 4, 6]) {
    const bars = walk(500, { seed }), H = rsiHistory(bars.slice(0, -2), M5);
    for (const live of [bars.slice(-2), bars.slice(-2, -1)]) {
      const all = [...bars.slice(0, -2), ...live], closes = all.map((b) => b.c);
      const R = rsiReading(H, live);
      assert.equal(R.live, true);
      assert.equal(R.t, live.at(-1).t);
      for (const n of RSI_PERIODS) {
        const ref = referenceRsi(closes, n);
        assert.ok(close(R.v[n], ref.at(-1)) && close(R.prev[n], ref.at(-2)), `RSI ${n}`);
      }
      const st = referenceStoch(all);
      assert.ok(close(R.sto.k, st.k) && close(R.sto.d, st.d), 'stochastic');
      assert.ok(close(R.atr, atrSeries(all, RSI_ATR).at(-1)), 'ATR');
    }
  }
});

test('reading: candles that do not follow the history are not counted (a gap: the finished candles alone)', () => {
  const bars = walk(400, { seed: 8 }), H = rsiHistory(bars.slice(0, -3), M5);
  const alone = rsiReading(H);
  assert.equal(alone.live, false);
  assert.deepEqual(rsiReading(H, [bars.at(-1)]), alone, 'one candle missing before it');
  assert.deepEqual(rsiReading(H, [{ ...bars.at(-3), c: NaN }]), alone, 'a candle that cannot be read');
  const part = rsiReading(H, [bars.at(-3), bars.at(-1)]);
  assert.deepEqual(part, rsiReading(H, [bars.at(-3)]), 'counted up to the gap');
  assert.equal(rsiReading(null, bars), null);
});

test('slope: ±2 for a change of 3 points or more in one candle, ±1 from 1 point, 0 flat', () => {
  assert.deepEqual([5, 3, 2.9, 1, 0.9, 0, -0.9, -1, -2.9, -3, -8, NaN].map(slopeClass), [2, 2, 1, 1, 0, 0, 0, -1, -1, -2, -2, 0]);
});

// ---------- divergences ----------

const swing = (i, price, r3, r7, r14) => ({ i, price, r: { 3: r3, 7: r7, 14: r14 } });

test('divergence: regular (price beyond, RSI not) and hidden (price not beyond, RSI is), from lows and from highs', () => {
  // two lows 10 candles apart, a counter-move of 2 ATR between them
  assert.deepEqual(divergenceOf(swing(0, 100, 20, 30, 35), swing(10, 95, 30, 35, 38), 110, 5, true), { kind: 'R', dir: 1, layers: [3, 7, 14] });
  assert.deepEqual(divergenceOf(swing(0, 100, 20, 30, 35), swing(10, 105, 10, 20, 30), 115, 5, true), { kind: 'H', dir: 1, layers: [3, 7, 14] });
  // two highs
  assert.deepEqual(divergenceOf(swing(0, 100, 80, 70, 65), swing(10, 105, 70, 65, 62), 90, 5, false), { kind: 'R', dir: -1, layers: [3, 7, 14] });
  assert.deepEqual(divergenceOf(swing(0, 100, 80, 70, 65), swing(10, 95, 90, 80, 70), 85, 5, false), { kind: 'H', dir: -1, layers: [3, 7, 14] });
  // coverage: only the periods that show it by their own margin (5 / 3 / 2 points)
  assert.deepEqual(divergenceOf(swing(0, 100, 20, 30, 35), swing(10, 95, 30, 32, 36), 110, 5, true), { kind: 'R', dir: 1, layers: [3] });
});

test('divergence: none too close (< 4 candles) or too far (> 40), without a real counter-move, with prices level, or RSI within its margin', () => {
  const a = swing(0, 100, 20, 30, 35), b = (i, price = 95) => swing(i, price, 30, 35, 38);
  assert.equal(divergenceOf(a, b(3), 110, 5, true), null);
  assert.ok(divergenceOf(a, b(4), 110, 5, true));
  assert.ok(divergenceOf(a, b(40), 110, 5, true));
  assert.equal(divergenceOf(a, b(41), 110, 5, true), null);
  assert.equal(divergenceOf(a, b(10), 103.9, 5, true), null, 'counter-move under 0.8 ATR');
  assert.equal(divergenceOf(a, b(10, 99.6), 110, 5, true), null, 'lows level (within 0.1 ATR)');
  assert.equal(divergenceOf(a, swing(10, 95, 24, 32, 36), 110, 5, true), null, 'RSI not higher by its margin');
  assert.equal(divergenceOf(a, b(10), 110, 0, true), null, 'no ATR');
});

test('divergence: confirmed only RSI_PIVOT finished candles after its swing, and never repainted as more candles close', () => {
  let found = 0;
  for (const seed of [1, 2, 3, 4]) {
    const bars = walk(400, { seed, vol: 60 });
    const seen = new Map();
    for (let n = 300; n <= bars.length; n++) {
      const H = rsiHistory(bars.slice(0, n), M5);
      for (const e of H.events) {
        assert.equal(e.t - e.pivotT, RSI_PIVOT * M5, 'confirmed by the RSI_PIVOT-th candle after the swing');
        assert.ok(e.t <= H.t, 'from finished candles');
        const key = `${e.pivotT}:${e.dir}`;
        const { voidT, ...rest } = e;
        if (seen.has(key)) {
          assert.deepEqual(rest, seen.get(key).rest, 'the same event as when it was first found');
          if (seen.get(key).voidT != null) assert.equal(voidT, seen.get(key).voidT, 'invalidated stays invalidated');
        }
        seen.set(key, { rest, voidT });
        if (voidT != null) assert.ok(voidT > e.t, 'invalidated after it was confirmed');
      }
    }
    found += seen.size;
  }
  assert.ok(found >= 10, `enough divergences to check (${found})`);
});

test('divergence: what a running candle shows is only ever developing; confirmed, fading and invalidated come from finished candles', () => {
  const stages = new Set();
  for (const seed of [1, 2, 3]) {
    const bars = walk(400, { seed, vol: 60 });
    for (let n = 300; n < bars.length; n++) {
      const H = rsiHistory(bars.slice(0, n), M5);
      const done = rsiReading(H), now = rsiReading(H, [bars[n]]);
      assert.notEqual(done.div?.stage, 'dev', 'no running candle: nothing developing');
      for (const R of [done, now]) {
        if (!R.div) continue;
        stages.add(R.div.stage);
        if (['conf', 'weak', 'void'].includes(R.div.stage)) {
          const ev = H.events.at(-1);
          assert.deepEqual([R.div.kind, R.div.dir, R.div.layers], [ev.kind, ev.dir, ev.layers], 'the newest event of the finished candles');
          assert.ok(R.div.age <= RSI_FRESH, 'shown while fresh');
        }
      }
    }
  }
  for (const s of ['dev', 'pend', 'conf']) assert.ok(stages.has(s), `stage ${s} seen`);
});

// ---------- the M5 reading (the picture's values) ----------

const ZONES = { 3: [15, 85], 7: [28, 72], 14: [35, 65] };
/** A made-up reading: RSI now and one candle before, the zones above, a stochastic and a divergence. */
const reading = (v, prev = v, { sto = { k: 50, d: 50 }, div = null } = {}) => ({
  t: 0, live: true, v: { 3: v[0], 7: v[1], 14: v[2] }, prev: { 3: prev[0], 7: prev[1], 14: prev[2] }, zones: ZONES, atr: 10, sto, div,
});
const div = (kind, dir, stage, layers = [3, 7, 14]) => ({ kind, dir, layers, stage, age: 0 });

test('M5 reading: exhausted / early from a regular divergence, recovering / pullback from a hidden one, resumed after an invalidated one', () => {
  const at = (d, extra = {}) => rsiModel({ M5: reading([30, 35, 40], [28, 34, 41], { div: d, ...extra }) }).m5;
  assert.deepEqual(at(div('R', 1, 'conf')), { state: 'exhausted', side: -1, stage: 'conf', bounce: { type: 'exh', dir: 1, stage: 'conf' }, fuel: at(div('R', 1, 'conf')).fuel, timing: null, context: null });
  assert.equal(at(div('R', 1, 'weak')).state, 'exhausted');
  assert.deepEqual([at(div('R', 1, 'pend')).state, at(div('R', 1, 'pend')).stage], ['early', 'pend']);
  // developing on one period: developing; on two or more (or with the stochastic turning from its extreme): strengthening
  assert.equal(at(div('R', 1, 'dev', [3])).stage, 'dev');
  assert.equal(at(div('R', 1, 'dev', [3, 7])).stage, 'str');
  assert.equal(at(div('R', 1, 'dev', [3]), { sto: { k: 18, d: 12 } }).stage, 'str');
  assert.deepEqual(at(div('H', 1, 'conf')).bounce, { type: 'pb', dir: 1, stage: 'conf' });
  assert.equal(at(div('H', 1, 'conf')).state, 'recovering');
  assert.equal(at(div('H', -1, 'dev')).state, 'pullback');
  assert.equal(at(div('H', -1, 'dev')).side, -1);
  assert.deepEqual(at(div('R', 1, 'void')), { state: 'resumed', side: -1, stage: 'void', bounce: null, fuel: at(div('R', 1, 'void')).fuel, timing: null, context: null });
});

test('M5 reading without a divergence: strong, lead, weakening, pullback (not against the structure), mixed', () => {
  const at = (v, prev, bias = null) => rsiModel({ M5: reading(v, prev) }, { bias }).m5;
  assert.deepEqual([at([75, 66, 62], [74, 65, 61]).state, at([75, 66, 62], [74, 65, 61]).side, at([75, 66, 62], [74, 65, 61]).stage], ['strong', 1, 'trend']);
  assert.equal(at([25, 34, 38], [26, 35, 39]).state, 'strong');
  assert.equal(at([25, 34, 38], [26, 35, 39]).side, -1);
  assert.equal(at([55, 53, 54], [54, 52, 53]).state, 'lead', 'on a side, not far');
  assert.deepEqual([at([60, 58, 60], [66, 61, 60]).state, at([60, 58, 60], [66, 61, 60]).stage], ['weakening', 'watch']);
  // RSI 14 held on the buyers' side, RSI 3 down at its low zone: a pullback to watch, unless the structure is down
  assert.equal(at([12, 45, 58], [12, 45, 58]).state, 'pullback');
  assert.equal(at([12, 45, 58], [12, 45, 58], 1).state, 'pullback');
  assert.notEqual(at([12, 45, 58], [12, 45, 58], -1).state, 'pullback');
  assert.deepEqual(at([50, 50, 50], [50, 50, 50]), { state: 'mixed', side: 0, stage: 'none', bounce: null, fuel: null, timing: null, context: null });
  assert.equal(at([52, 50, 51], [52, 50, 51]).state, 'mixed', 'too close to 50 for a side');
  assert.equal(rsiModel({}).m5, null, 'M5 unknown');
  assert.equal(rsiModel({ M1: reading([50, 50, 50]) }).m5, null);
});

test('fuel: 0–99, more with RSI 14 farther on its side and RSI 7 speeding up; a regular divergence against the side takes some off', () => {
  const fuel = (v, prev, d) => rsiModel({ M5: reading(v, prev, { div: d }) }).m5.fuel;
  const strong = fuel([70, 66, 63], [66, 62, 61]), weak = fuel([56, 54, 54], [57, 55, 54]);
  assert.ok(strong > weak, `${strong} > ${weak}`);
  for (const f of [strong, weak]) assert.ok(Number.isInteger(f) && f >= 0 && f <= 99);
  // sellers exhausted by a confirmed bullish divergence: the sellers' fuel is lower than without it
  const base = rsiModel({ M5: reading([30, 35, 40], [32, 37, 41]) }).m5;
  assert.equal(base.side, -1);
  const exh = rsiModel({ M5: reading([30, 35, 40], [32, 37, 41], { div: div('R', 1, 'conf') }) }).m5;
  assert.ok(exh.fuel < base.fuel, `${exh.fuel} < ${base.fuel}`);
});

test('M1 timing and M15 context of the M5 move: ready / wait / late, with / neutral / against; unknown without them', () => {
  const m5 = reading([30, 35, 40], [28, 34, 41], { div: div('R', 1, 'conf') }); // a bullish exhaustion bounce
  const at = (m1, m15) => rsiModel({ M1: m1, M5: m5, M15: m15 }).m5;
  assert.equal(at(reading([60, 52, 50], [52, 50, 50], { sto: { k: 40, d: 30 } }), null).timing, 'ready');
  assert.equal(at(reading([60, 52, 50], [62, 52, 50], { sto: { k: 40, d: 30 } }), null).timing, 'wait', 'RSI 3 not turning up');
  assert.equal(at(reading([90, 70, 60], [80, 66, 58]), null).timing, 'late', 'RSI 3 already at its high zone');
  assert.equal(at(null, null).timing, null);
  assert.equal(at(null, reading([60, 60, 60])).context, 'with');
  assert.equal(at(null, reading([40, 40, 40])).context, 'against');
  assert.equal(at(null, reading([50, 50, 51])).context, 'neutral');
  assert.equal(at(null, reading([40, 40, 40], undefined, { div: div('R', 1, 'conf') })).context, 'with', 'its own divergence that way');
  assert.equal(at(null, null).context, null);
});

/** Every value of a model: only whole numbers of at most two digits, the reading's words, and true / false / null. */
function discrete(x, path = 'model') {
  if (x === null || typeof x === 'boolean') return;
  if (typeof x === 'number') { assert.ok(Number.isInteger(x) && x >= -2 && x <= 99, `${path}: ${x}`); return; }
  if (typeof x === 'string') { assert.match(x, /^[a-zA-Z]{1,10}$/, path); return; }
  if (Array.isArray(x)) { x.forEach((v, i) => discrete(v, `${path}[${i}]`)); return; }
  assert.equal(typeof x, 'object', path);
  for (const [k, v] of Object.entries(x)) {
    assert.doesNotMatch(k, /price|level|zone[A-Z]|support|resist|high$|low$/i, `${path}.${k}: no price level in the picture`);
    discrete(v, `${path}.${k}`);
  }
}

test('the picture\'s values: whole numbers and words only (no price, no level), the same for the same candles', () => {
  for (const seed of [1, 3, 5, 7]) {
    const m1 = walk(400, { ms: M1, seed, vol: 15 }), m5 = walk(400, { seed: seed + 1 }), m15 = walk(400, { ms: M15, seed: seed + 2, vol: 80 });
    const R = (bars, ms) => rsiReading(rsiHistory(bars.slice(0, -1), ms), bars.slice(-1));
    for (const bias of [null, 1, -1]) {
      const model = rsiModel({ M1: R(m1, M1), M5: R(m5, M5), M15: R(m15, M15) }, { bias });
      discrete(model);
      assert.deepEqual(model, rsiModel({ M1: R(m1, M1), M5: R(m5, M5), M15: R(m15, M15) }, { bias }));
      for (const id of ['M1', 'M5', 'M15']) {
        assert.equal(model[id].r.length, 3);
        assert.ok(model[id].zone.every((z) => [-1, 0, 1].includes(z)));
      }
    }
  }
});

// ---------- its data (src/data/rsiFeed.js) ----------

test('feed helpers: shorter candles joined into one; the structure\'s direction: its CHoCH, else its BOS', () => {
  assert.deepEqual(joinBars([{ o: 1, h: 3, l: 0.5, c: 2 }, { o: 2, h: 4, l: 1, c: 1.5 }], 60), { t: 60, o: 1, h: 4, l: 0.5, c: 1.5 });
  assert.equal(joinBars([], 0), null);
  assert.equal(structureBias({ bos: 1, choch: -1 }), -1);
  assert.equal(structureBias({ bos: -1, choch: 0 }), -1);
  assert.equal(structureBias({ bos: 0, choch: 0 }), 0);
  assert.equal(structureBias(null), 0);
});

/** The kept seconds of [from, to): 1-second bars along the walk's candle (open → close). */
function secondsOf(store, bar, from, to) {
  for (let t = from; t < to; t += 1000) {
    const k = (t - bar.t) / M1, p = bar.o + (bar.c - bar.o) * k;
    store.bars.set(t, { t, o: p, h: p + 1, l: p - 1, c: p });
  }
}

test('feed: M1 from the structure feed\'s candles and the running minute from the kept seconds and the price now; no request of its own', () => {
  const m1 = walk(400, { ms: M1, seed: 4, vol: 15, t0: Date.UTC(2026, 10, 3) });
  const open = m1.at(-1).t, now = open + 25_000, price = m1.at(-1).o + 3;
  const structures = { state: { M1: { candles: m1.slice(0, -1), last: m1.at(-2).t }, M15: { candles: [], last: null } } };
  const seconds = new SecondStore(null, () => { throw new Error('no download'); });
  secondsOf(seconds, m1.at(-1), open, now - 1000);
  const feed = new RsiFeed({ structures, seconds });
  const v = feed.value({ now, price });
  const run = seconds.run(open, now), bar = joinBars(run.bars, open);
  const want = rsiReading(rsiHistory(m1.slice(0, -1), M1), [{ ...bar, h: Math.max(bar.h, price), l: Math.min(bar.l, price), c: price }]);
  assert.deepEqual(v.M1, rsiModel({ M1: want }).M1);
  assert.equal(v.M5, null);
  assert.equal(v.M15, null);
  assert.equal(v.m5, null);
  // the history is computed once per finished candle, not every half second
  const H = feed.cache.M1.history;
  feed.value({ now: now + 500, price });
  assert.equal(feed.cache.M1.history, H);
  // seconds missing for longer than RSI_SECONDS_LAG_MS: no running candle (the finished ones alone)
  const late = feed.value({ now: now + RSI_SECONDS_LAG_MS + 2000, price });
  assert.deepEqual(late.M1, rsiModel({ M1: rsiReading(H) }).M1);
  // more than two candles old: unknown (as the E / I line)
  assert.equal(feed.value({ now: open + 2 * M1 + 1000, price }).M1, null);
});

test('feed: M15\'s running candle from the finished M5 candles of the quarter hour and the running M5 one; M5 from the M5 engine\'s history', () => {
  const t0 = Date.UTC(2026, 10, 3);
  const m5 = walk(1200, { seed: 6, t0 }), m15 = [];
  for (let i = 0; i + 3 <= m5.length; i += 3) m15.push(joinBars(m5.slice(i, i + 3), m5[i].t));
  // now: in the second M5 candle of the last quarter hour
  const q = m15.at(-1).t, running = { ...m5.at(-2), t: q + M5 }, recent = m5.slice(-60, -3).concat([m5.at(-3)]);
  const structures = { state: { M1: { candles: [], last: null }, M15: { candles: m15.slice(0, -1), last: m15.at(-2).t } } };
  const feed = new RsiFeed({ structures, seconds: new SecondStore(null, null) });
  const history = rsiHistory(m5.slice(-600, -2), M5);
  const v = feed.value({ now: q + M5 + 60_000, price: running.c, m5: { history, recent, running }, bias: { bos: -1, choch: 1 } });
  const want15 = rsiReading(rsiHistory(m15.slice(0, -1), M15), [joinBars([m5.at(-3), running], q)]);
  assert.deepEqual(v.M15, rsiModel({ M15: want15 }).M15);
  const want5 = rsiReading(history, [running]);
  assert.deepEqual(v, rsiModel({ M1: null, M5: want5, M15: want15 }, { bias: 1 }));
  // a finished M5 candle of the quarter missing: M15 without a running candle
  const holes = feed.value({ now: q + M5 + 60_000, price: running.c, m5: { history, recent: recent.slice(0, -1), running } });
  assert.deepEqual(holes.M15, rsiModel({ M15: rsiReading(rsiHistory(m15.slice(0, -1), M15)) }).M15);
});

test('boundaries: the RSI engine makes no request and reads the other engines only; no price level anywhere in it', () => {
  const src = ['../src/analyzers/rsi.js', '../src/data/rsiFeed.js'].map((p) => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB']) {
    assert.ok(!src.includes(word), `no ${word}`);
  }
  const imports = [...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [
    ['./range.js', 'atrSeries'],
    ['../analyzers/rsi.js', 'rsiHistory, rsiReading, rsiModel'],
    ['../core/utils.js', 'candleStart'],
  ], 'only the ATR from the range engine (no box, no POC), nothing from the structure engine');
  for (const word of ['support', 'resistance', 'liquidity', 'fibonacci', 'pivotPoint', 'orderBlock', 'poc', 'demand', 'supply']) {
    assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), `no ${word} in the code`);
  }
});
