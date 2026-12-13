import test from 'node:test';
import assert from 'node:assert/strict';
import { fractalStructure, addFractalCandle, structureBreak, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { buildContext } from '../src/session/context.js';
import { rangeStructure } from '../src/analyzers/range.js';
import { CandleSession } from '../src/session/candleSession.js';
import { TIMEFRAMES, TIMEFRAME_ORDER } from '../src/config.js';

/*
 * Internal and external market structure (SMC), shown in the floating window:
 * each structure break is a BOS (with the trend, or the first one) or a CHoCH (against it). Both
 * are read from the timeframe's OWN finished candles, as on its chart: the internal structure
 * from small swings (5-candle fractals), the external one from large swings (21-candle
 * fractals); a candle close beyond a swing breaks it.
 */
const H = 3_600_000;
const candle = (i, h, l, c, step = H) => ({ t: i * step, o: (h + l) / 2, h, l, c, v: 10, bv: 5 });

/**
 * Finished candles: swing high 110 (candle 2), swing low 88 (candle 5), a close above 110
 * (candle 8: the first break, BOS up), swing high 113 (candle 8), then a close below 88
 * (candle 11: against the up trend, CHoCH down).
 */
const SHAPE = [
  [100, 90, 95], [105, 95, 100], [110, 100, 105], [108, 98, 100],
  [104, 94, 96], [100, 88, 90], [102, 92, 100], [106, 96, 104],
  [113, 103, 112], [111, 100, 102], [105, 92, 95], [98, 85, 86],
];
const candles = (step = H) => SHAPE.map(([h, l, c], i) => candle(i, h, l, c, step));
const CANDLES = candles();
const state = (x) => ({ high: x.high, low: x.low, trend: x.trend, bos: x.bos, choch: x.choch });
/** What the floating window gets of a structure (src/session/candleSession.js). */
const shown = (x) => ({ bos: x.bos, choch: x.choch, bosT: x.bosT, chochT: x.chochT, bosBreak: x.bosBreak, chochBreak: x.chochBreak });

/**
 * A chart of `n` candles of length `step`: large waves (a top every 40 candles, ±600) with
 * small waves on them (every 6 candles, ±90), so the small swings and the large ones differ;
 * `drift` a candle makes it rise.
 */
const waves = (n, step, from = 0, drift = 0) => Array.from({ length: n }, (_, k) => {
  const i = from + k;
  const mid = (x) => 100_000 + drift * x + 600 * Math.sin((2 * Math.PI * x) / 40) + 90 * Math.sin((2 * Math.PI * x) / 6);
  const o = mid(i - 1), c = mid(i);
  return { t: i * step, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c, v: 10, bv: 5 };
});

test('SMC labels: the first break and one with the trend = BOS, one against it = CHoCH (their times kept)', () => {
  const st = { trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: [] };
  const labels = (x) => ({ trend: x.trend, bos: x.bos, choch: x.choch, bosT: x.bosT, chochT: x.chochT, chochs: [...x.chochs] });
  const at = (bosT, ...all) => ({ bosT, chochT: all.at(-1) ?? null, chochs: all });
  assert.deepEqual(labels(structureBreak(st, 1, 1)), { trend: 1, bos: 1, choch: 0, ...at(1) });            // first: BOS up
  assert.deepEqual(labels(structureBreak(st, 1, 2)), { trend: 1, bos: 1, choch: 0, ...at(2) });            // with the trend: BOS up
  assert.deepEqual(labels(structureBreak(st, -1, 3)), { trend: -1, bos: 1, choch: -1, ...at(2, 3) });      // against it: CHoCH down
  assert.deepEqual(labels(structureBreak(st, -1, 4)), { trend: -1, bos: -1, choch: -1, ...at(4, 3) });     // BOS down: the CHoCH stays at 3
  assert.deepEqual(labels(structureBreak(st, 1, 5)), { trend: 1, bos: -1, choch: 1, ...at(4, 3, 5) });     // CHoCH up, the last BOS stays down (older)
  assert.deepEqual(labels(structureBreak(st, -1, 7)), { trend: -1, bos: -1, choch: -1, ...at(4, 3, 5, 7) }); // every CHoCH time is kept, oldest first
  // a state without the list (as built before) gets one at its first CHoCH
  assert.deepEqual(structureBreak({ trend: 1, bos: 1, choch: 0, chochT: null }, -1, 9).chochs, [9]);
  // the swing each one broke: { dir, t (the breaking candle), price, from (the swing's candle) }
  const sw = { trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: [] };
  structureBreak(sw, 1, 10, { price: 120, t: 4, broken: true });
  assert.deepEqual(sw.bosBreak, { dir: 1, t: 10, price: 120, from: 4 });
  structureBreak(sw, -1, 12, { price: 95, t: 8 });
  assert.deepEqual([sw.chochBreak, sw.bosBreak], [{ dir: -1, t: 12, price: 95, from: 8 }, { dir: 1, t: 10, price: 120, from: 4 }]);
  assert.equal(structureBreak(sw, -1, 13).bosBreak, null, 'no swing given: none');
});

test('fractal structure: swings of finished candles, broken by a close beyond them', () => {
  assert.equal(INTERNAL_PIVOT, 2);
  assert.equal(EXTERNAL_PIVOT, 10);
  const x = fractalStructure(CANDLES, { strength: INTERNAL_PIVOT });
  assert.deepEqual(x.high, { price: 113, t: 8 * H, broken: false });
  assert.deepEqual(x.low, { price: 88, t: 5 * H, broken: true });
  assert.deepEqual([x.trend, x.bos, x.choch], [-1, 1, -1]); // BOS up at candle 8, CHoCH down at candle 11
  assert.equal(x.chochT, 11 * H, 'the time of the CHoCH candle');
  assert.equal(x.bosT, 8 * H, 'the time of the BOS candle');
  assert.deepEqual(x.chochs, [11 * H]);
  // the swings they broke: the high 110 (candle 2) at candle 8, the low 88 (candle 5) at candle 11
  assert.deepEqual(x.bosBreak, { dir: 1, t: 8 * H, price: 110, from: 2 * H });
  assert.deepEqual(x.chochBreak, { dir: -1, t: 11 * H, price: 88, from: 5 * H });
  assert.deepEqual(x.recent.map((b) => b.t), [7, 8, 9, 10, 11].map((i) => i * H));
  // before candle 11 closed: only the BOS up
  const y = fractalStructure(CANDLES.slice(0, 11));
  assert.deepEqual([y.trend, y.bos, y.choch], [1, 1, 0]);
  assert.equal(y.chochT, null, 'no CHoCH yet');
  assert.equal(y.low.broken, false);
  // going on candle by candle gives the same state as reading them all at once
  assert.deepEqual(state(addFractalCandle(y, CANDLES[11], INTERNAL_PIVOT)), state(x));
  // a wick beyond the swing is not a break: only the close counts
  const wick = [...CANDLES.slice(0, 8), candle(8, 115, 103, 109)];
  assert.deepEqual([fractalStructure(wick).bos, fractalStructure(wick).high.broken], [0, false]);
  // a swing needs INTERNAL_PIVOT finished candles after it: the newest two cannot be one yet
  assert.equal(fractalStructure(CANDLES.slice(0, 4)).high, null);
  // nothing to read: no swings, no breaks
  assert.deepEqual(fractalStructure([]), { high: null, low: null, trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: [],
    chochBreak: null, bosBreak: null, recent: [] });
  assert.deepEqual(fractalStructure(null).bos, 0);
  // a broken swing breaks once: later closes beyond it are not new breaks
  const again = fractalStructure([...CANDLES.slice(0, 9), candle(9, 118, 110, 116), candle(10, 119, 112, 117)]);
  assert.deepEqual([again.trend, again.bos, again.choch], [1, 1, 0]);
  // the small swings of these 12 candles are no external swing: that needs 10 candles on each side
  const big = fractalStructure(CANDLES, { strength: EXTERNAL_PIVOT });
  assert.deepEqual([big.high, big.low, big.bos, big.choch], [null, null, 0, 0]);
});

test('internal = the small swings, external = the large ones, on the same candles', () => {
  // a rising market: every large top above the one before (each is the move's new high)
  const chart = waves(300, H, 0, 10);
  const swings = (strength) => {
    const st = fractalStructure([], { strength });
    const highs = [];
    for (const b of chart) {
      const before = st.high;
      addFractalCandle(st, b, strength);
      if (st.high && st.high !== before) highs.push(st.high.t / H);
    }
    return highs;
  };
  const small = swings(INTERNAL_PIVOT), large = swings(EXTERNAL_PIVOT);
  // one large top every 40 candles; the small waves (every 6) make many more internal swings
  assert.ok(large.length >= 6 && large.length <= 8, `${large.length} external swing highs`);
  assert.ok(small.length >= 3 * large.length, `${small.length} internal vs ${large.length} external`);
  for (const t of large) assert.ok(small.includes(t), 'every large top is a small one too');
  // the gaps between external swing highs are the large wave (40 candles)
  for (let i = 1; i < large.length; i++) assert.ok(Math.abs(large[i] - large[i - 1] - 40) <= 6, `${large[i] - large[i - 1]}`);
});

test('context: both from this timeframe\'s own finished candles', () => {
  for (const id of TIMEFRAME_ORDER) {
    const tf = TIMEFRAMES[id];
    assert.equal(tf.structureCandles, 1000, id);
    assert.ok(tf.structureCandles >= 10 * (2 * EXTERNAL_PIVOT + 1), `${id}: room for many large swings`);
    const open = 300 * tf.ms;
    const own = waves(300, tf.ms);
    const running = { ...waves(1, tf.ms, 300)[0], h: 200_000, l: 1, c: 150_000 }; // not finished: not read
    const ctx = buildContext({ openTime: open, candles: [...own, running] });
    assert.deepEqual(Object.keys(ctx).sort(), ['external', 'internal', 'range'], id);
    assert.deepEqual(ctx.internal, fractalStructure(own, { strength: INTERNAL_PIVOT }), id);
    assert.deepEqual(ctx.external, fractalStructure(own, { strength: EXTERNAL_PIVOT }), id);
    // the ranges kept and their breakouts since the latest E and I CHoCH, of the same finished candles
    const external = ctx.external.chochs, internal = ctx.internal.chochs;
    assert.ok(external.length >= 1 && external.at(-1) === ctx.external.chochT, `${id}: an external CHoCH`);
    assert.ok(internal.length >= 1 && internal.at(-1) === ctx.internal.chochT, `${id}: an internal CHoCH`);
    assert.deepEqual(ctx.range, rangeStructure(own, { external, internal }), id);
    assert.ok(ctx.external.high && ctx.external.low, `${id}: large swings found`);
  }
  const empty = buildContext({ openTime: 12 * H, candles: [] });
  assert.deepEqual([empty.internal, empty.external, empty.range], [null, null, null]);
});

test('inside the candle the structure stays as the finished candles left it; the close counts at the next candle', () => {
  // M5, as on its chart: a rise with higher highs and lows, then a pullback in the running
  // candle. The pullback is below the open, but no 5m close has broken a swing low: I stays up.
  const tf = TIMEFRAMES.M5;
  const rise = [[100, 90, 95], [104, 94, 102], [110, 100, 108], [107, 99, 101], [106, 97, 104],
    [115, 104, 113], [114, 106, 108], [112, 103, 106], [120, 108, 118]]
    .map(([h, l, c], i) => candle(i, 100_000 + 10 * h, 100_000 + 10 * l, 100_000 + 10 * c, tf.ms));
  const open = rise.length * tf.ms;
  const ctx = buildContext({ openTime: open, candles: rise });
  assert.deepEqual([ctx.internal.trend, ctx.internal.bos, ctx.internal.choch], [1, 1, 0]); // BOS up, no CHoCH
  const before = JSON.stringify(ctx.internal);
  const s = new CandleSession(open, 101_180, ctx, tf);
  let o = 101_180;
  // the running candle falls far below the last internal swing low (100 970) and stays there
  for (let i = 0; i < 300; i++) {
    const c = Math.max(100_800, 101_180 - i * 2);
    s.addBar({ t: open + i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv: 0.04, n: 2 });
    o = c;
  }
  assert.deepEqual(s.smc.internal, shown(ctx.internal));
  assert.deepEqual(s.smc.internal.bos, 1);
  assert.equal(JSON.stringify(ctx.internal), before, 'the context is not changed');
  // the candle closes there: at the next candle its close (100 800) has broken the swing low = CHoCH down
  const next = buildContext({ openTime: open + tf.ms, candles: [...rise, candle(rise.length, 101_200, 100_790, 100_800, tf.ms)] });
  assert.deepEqual([next.internal.trend, next.internal.bos, next.internal.choch], [-1, 1, -1]);
  // without finished candles in the context: nothing to show (drawn as "–")
  assert.deepEqual(new CandleSession(0, 100, null).smc, { internal: null, external: null });
  assert.deepEqual(new CandleSession(0, 100, buildContext({ openTime: 0 })).smc, { internal: null, external: null });
});

test('a BOS is a close beyond the move\'s own high, not beyond a lower high inside its pullback (and the low going down)', () => {
  // up: BOS at candle 5 (the high 110), a new high 125 (candle 7), a pullback with a lower high
  // 119 (candle 11) and a higher low 104 (candle 10); candle 14 closes at 120, above 119 but below
  // 125: no BOS; candle 15 closes at 126, above 125: the BOS, of the swing 125
  const UP = [[100, 90, 95], [104, 94, 102], [110, 100, 108], [107, 99, 101], [106, 96, 98], [112, 100, 111],
    [120, 108, 118], [125, 115, 123], [122, 112, 114], [118, 108, 110], [114, 104, 106], [119, 107, 117],
    [118, 109, 112], [117, 110, 116], [121, 114, 120], [127, 118, 126]];
  for (const dir of [1, -1]) {
    // going down: the same chart upside down (300 − price), so every high is a low
    const bars = UP.map(([h, l, c], i) => (dir > 0 ? candle(i, h, l, c) : candle(i, 300 - l, 300 - h, 300 - c)));
    const p = (x) => (dir > 0 ? x : 300 - x);
    const ext = dir > 0 ? 'high' : 'low', other = dir > 0 ? 'low' : 'high';
    const st = fractalStructure(bars.slice(0, 14));
    assert.deepEqual([st.trend, st.bos, st.choch, st.bosT], [dir, dir, 0, 5 * H], `${dir}: the first BOS, at candle 5`);
    // the lower high (candle 11) is a swing, known now, but the move's high 125 (candle 7) stands
    assert.deepEqual(st[ext], { price: p(125), t: 7 * H, broken: false }, `${dir}: the move's own extreme stands`);
    // the other side is the latest swing as before (the CHoCH level): the higher low 104 (candle 10)
    assert.deepEqual(st[other], { price: p(104), t: 10 * H, broken: false }, `${dir}: the latest swing on the other side`);
    // candle 14: beyond the lower high, not beyond the move's high: no BOS
    addFractalCandle(st, bars[14], INTERNAL_PIVOT);
    assert.equal(st.bosT, 5 * H, `${dir}: no BOS at candle 14`);
    // candle 15: beyond the move's high: the BOS, of that swing
    addFractalCandle(st, bars[15], INTERNAL_PIVOT);
    assert.deepEqual([st.trend, st.bos, st.choch, st.bosT], [dir, dir, 0, 15 * H], `${dir}: BOS at candle 15`);
    assert.deepEqual(st.bosBreak, { dir, t: 15 * H, price: p(125), from: 7 * H });
    assert.deepEqual(st, fractalStructure(bars), `${dir}: candle by candle = all at once`);
  }
  // once the move's high is broken, the next swing high takes its place
  const after = fractalStructure([...UP, [124, 117, 119], [123, 116, 118], [122, 112, 113]].map(([h, l, c], i) => candle(i, h, l, c)));
  assert.deepEqual(after.high, { price: 127, t: 15 * H, broken: false });
});
