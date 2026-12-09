import test from 'node:test';
import assert from 'node:assert/strict';
import { StructureAnalyzer, fractalStructure, addFractalCandle, structureBreak, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { buildContext } from '../src/session/context.js';
import { CandleSession } from '../src/session/candleSession.js';
import { sectionBias } from '../src/engine/sectionBias.js';
import { TIMEFRAMES, TIMEFRAME_ORDER } from '../src/config.js';

/*
 * Internal and external market structure (Smart Money Concepts), shown in the floating window:
 * each structure break is a BOS (with the trend, or the first one) or a CHoCH (against it). Both
 * are read from the timeframe's OWN finished candles, as on its chart: the internal structure
 * from small swings (5-candle fractals), the external one from large swings (21-candle
 * fractals); a candle close beyond a swing breaks it. Shown only: the cards, the section bias
 * and the meter must not change.
 */
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });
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
const shown = (x) => ({ trend: x.trend, bos: x.bos, choch: x.choch, high: x.high?.price ?? null, low: x.low?.price ?? null });

/**
 * A chart of `n` candles of length `step`: large waves (a top every 40 candles, ±$600) with
 * small waves on them (every 6 candles, ±$90), so the small swings and the large ones differ.
 */
const waves = (n, step, from = 0) => Array.from({ length: n }, (_, k) => {
  const i = from + k;
  const mid = (x) => 100_000 + 600 * Math.sin((2 * Math.PI * x) / 40) + 90 * Math.sin((2 * Math.PI * x) / 6);
  const o = mid(i - 1), c = mid(i);
  return { t: i * step, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c, v: 10, bv: 5 };
});

test('SMC labels: the first break and one with the trend = BOS, one against it = CHoCH', () => {
  const st = { trend: 0, bos: 0, choch: 0 };
  assert.deepEqual(structureBreak(st, 1), { trend: 1, bos: 1, choch: 0 });   // first: BOS up
  assert.deepEqual(structureBreak(st, 1), { trend: 1, bos: 1, choch: 0 });   // with the trend: BOS up
  assert.deepEqual(structureBreak(st, -1), { trend: -1, bos: 1, choch: -1 }); // against it: CHoCH down
  assert.deepEqual(structureBreak(st, -1), { trend: -1, bos: -1, choch: -1 }); // BOS down
  assert.deepEqual(structureBreak(st, 1), { trend: 1, bos: -1, choch: 1 });  // CHoCH up, the last BOS stays down
});

test('fractal structure: swings of finished candles, broken by a close beyond them', () => {
  assert.equal(INTERNAL_PIVOT, 2);
  assert.equal(EXTERNAL_PIVOT, 10);
  const x = fractalStructure(CANDLES, { strength: INTERNAL_PIVOT });
  assert.deepEqual(x.high, { price: 113, t: 8 * H, broken: false });
  assert.deepEqual(x.low, { price: 88, t: 5 * H, broken: true });
  assert.deepEqual([x.trend, x.bos, x.choch], [-1, 1, -1]); // BOS up at candle 8, CHoCH down at candle 11
  assert.deepEqual(x.recent.map((b) => b.t), [7, 8, 9, 10, 11].map((i) => i * H));
  // before candle 11 closed: only the BOS up
  const y = fractalStructure(CANDLES.slice(0, 11));
  assert.deepEqual([y.trend, y.bos, y.choch], [1, 1, 0]);
  assert.equal(y.low.broken, false);
  // going on candle by candle gives the same state as reading them all at once
  assert.deepEqual(state(addFractalCandle(y, CANDLES[11], INTERNAL_PIVOT)), state(x));
  // a wick beyond the swing is not a break: only the close counts
  const wick = [...CANDLES.slice(0, 8), candle(8, 115, 103, 109)];
  assert.deepEqual([fractalStructure(wick).bos, fractalStructure(wick).high.broken], [0, false]);
  // a swing needs INTERNAL_PIVOT finished candles after it: the newest two cannot be one yet
  assert.equal(fractalStructure(CANDLES.slice(0, 4)).high, null);
  // nothing to read: no swings, no breaks
  assert.deepEqual(fractalStructure([]), { high: null, low: null, trend: 0, bos: 0, choch: 0, recent: [] });
  assert.deepEqual(fractalStructure(null).bos, 0);
  // a broken swing breaks once: later closes beyond it are not new breaks
  const again = fractalStructure([...CANDLES.slice(0, 9), candle(9, 118, 110, 116), candle(10, 119, 112, 117)]);
  assert.deepEqual([again.trend, again.bos, again.choch], [1, 1, 0]);
  // the small swings of these 12 candles are no external swing: that needs 10 candles on each side
  const big = fractalStructure(CANDLES, { strength: EXTERNAL_PIVOT });
  assert.deepEqual([big.high, big.low, big.bos, big.choch], [null, null, 0, 0]);
});

test('internal = the small swings, external = the large ones, on the same candles', () => {
  const chart = waves(300, H);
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
  assert.ok(small.length >= 4 * large.length, `${small.length} internal vs ${large.length} external`);
  for (const t of large) assert.ok(small.includes(t), 'every large top is a small one too');
  // the gaps between external swing highs are the large wave (40 candles)
  for (let i = 1; i < large.length; i++) assert.ok(Math.abs(large[i] - large[i - 1] - 40) <= 6, `${large[i] - large[i - 1]}`);
});

test('context: both from this timeframe\'s own finished candles (the longer structure list), on every timeframe', () => {
  for (const id of TIMEFRAME_ORDER) {
    const tf = TIMEFRAMES[id];
    assert.equal(tf.structureCandles, 300, id);
    assert.ok(tf.structureCandles >= 10 * (2 * EXTERNAL_PIVOT + 1), `${id}: room for many large swings`);
    const open = 300 * tf.ms;
    const own = waves(300, tf.ms);
    const running = { ...waves(1, tf.ms, 300)[0], h: 200_000, l: 1, c: 150_000 }; // not finished: not read
    // the micro candles (calibration blocks) say something else: they are not read any more
    const blocks = Array.from({ length: 50 }, (_, i) => candle(i, 100 + i, 90 + i, 95 + i, tf.calibration.blockMs));
    const ctx = buildContext({ openTime: open, candles: own.slice(-tf.contextCandles), structure: [...own, running], minutes: [], blocks }, tf);
    assert.deepEqual(ctx.internal, fractalStructure(own, { strength: INTERNAL_PIVOT }), id);
    assert.deepEqual(ctx.external, fractalStructure(own, { strength: EXTERNAL_PIVOT }), id);
    assert.ok(ctx.external.high && ctx.external.low, `${id}: large swings found`);
    // the rest of the context is the same as from its usual candles alone
    const usual = buildContext({ openTime: open, candles: own.slice(-tf.contextCandles), minutes: [], blocks }, tf);
    const { internal: a, external: b, ...rest } = ctx;
    const { internal: c, external: d, ...restUsual } = usual;
    assert.deepEqual(rest, restUsual, id);
    // without the longer list: the usual candles
    assert.deepEqual(c, fractalStructure(own.slice(-tf.contextCandles), { strength: INTERNAL_PIVOT }), id);
  }
  const empty = buildContext({ openTime: 12 * H, candles: [], minutes: [], blocks: [] }, TIMEFRAMES.H1);
  assert.deepEqual([empty.internal, empty.external], [null, null]);
});

test('inside the candle the structure stays as the finished candles left it; the close counts at the next candle', () => {
  // M15, as on its chart: a rise with higher highs and lows, then a pullback in the running
  // candle. The pullback is below the open, but no 15m close has broken a swing low: I stays up.
  const tf = TIMEFRAMES.M15;
  const rise = [[100, 90, 95], [104, 94, 102], [110, 100, 108], [107, 99, 101], [106, 97, 104],
    [115, 104, 113], [114, 106, 108], [112, 103, 106], [120, 108, 118]]
    .map(([h, l, c], i) => candle(i, 100_000 + 10 * h, 100_000 + 10 * l, 100_000 + 10 * c, tf.ms));
  const open = rise.length * tf.ms;
  const ctx = buildContext({ openTime: open, candles: rise, minutes: [], blocks: [] }, tf);
  assert.deepEqual([ctx.internal.trend, ctx.internal.bos, ctx.internal.choch], [1, 1, 0]); // BOS up, no CHoCH
  const before = JSON.stringify(ctx.internal);
  const s = new CandleSession(open, 101_180, { ...ctx, atr: 100, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 6 }, undefined, tf);
  let o = 101_180;
  // the running candle falls far below the last internal swing low (100 970) and stays there
  for (let i = 0; i < 600; i++) {
    const c = Math.max(100_800, 101_180 - i * 2);
    s.addBar({ t: open + i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv: 0.04, n: 2 });
    o = c;
  }
  const snap = s.snapshot();
  assert.deepEqual(snap.structure.internal, shown(ctx.internal));
  assert.deepEqual(snap.structure.internal.bos, 1);
  assert.equal(JSON.stringify(ctx.internal), before, 'the context is not changed');
  // the candle closes there: at the next candle its close (100 800) has broken the swing low = CHoCH down
  const next = buildContext({ openTime: open + tf.ms, candles: [...rise, candle(rise.length, 101_200, 100_790, 100_800, tf.ms)], minutes: [], blocks: [] }, tf);
  assert.deepEqual([next.internal.trend, next.internal.bos, next.internal.choch], [-1, 1, -1]);
  // without finished candles in the context: nothing to show (drawn as "–")
  const none = new StructureAnalyzer(0, 100, tol).snapshot(100);
  assert.deepEqual([none.internal, none.external], [null, null]);
});

test('the structure levels are shown only: cards, section bias and meter are the same with or without them', () => {
  const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
  const near = CANDLES.map((b) => ({ ...b, h: b.h + 99_900, l: b.l + 99_900, c: b.c + 99_900 }));
  const internal = fractalStructure(near, { strength: INTERNAL_PIVOT });
  const external = fractalStructure(waves(300, H), { strength: EXTERNAL_PIVOT });
  const run = (context) => {
    const s = new CandleSession(0, 100_000, context);
    let o = 100_000;
    for (let i = 0; i < 900; i++) {
      const c = 100_000 + Math.round(40 * Math.sin(i / 25)) + i / 3;
      s.addBar({ t: i * 1000, o, h: Math.max(o, c) + 2, l: Math.min(o, c) - 2, c, v: 0.1, bv: 0.06, n: 2 });
      o = c;
    }
    return s.snapshot();
  };
  const plain = run(ctx), smc = run({ ...ctx, internal, external });
  assert.deepEqual([plain.structure.internal, plain.structure.external], [null, null]);
  assert.ok(smc.structure.internal.trend !== 0 && smc.structure.external.trend !== 0);
  const { internal: a, external: b, ...restPlain } = plain.structure;
  const { internal: c, external: d, ...restSmc } = smc.structure;
  assert.deepEqual(restSmc, restPlain);
  assert.deepEqual(sectionBias('structure', smc), sectionBias('structure', plain));
  assert.equal(smc.consensus.net, plain.consensus.net);
  assert.deepEqual(smc.consensus.rows, plain.consensus.rows);
});
