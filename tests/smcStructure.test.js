import test from 'node:test';
import assert from 'node:assert/strict';
import { StructureAnalyzer, MicroSwings, externalStructure, addExternalCandle, structureBreak, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { buildContext, tolerances } from '../src/session/context.js';
import { CandleSession } from '../src/session/candleSession.js';
import { sectionBias } from '../src/engine/sectionBias.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * Internal and external MICRO market structure (Smart Money Concepts), shown in the floating
 * window: each structure break is a BOS (with the trend, or the first one) or a CHoCH (against
 * it); the internal structure from tiny swings inside the candle (a zig-zag of its own at the
 * micro scale), the external one from the swings of the timeframe's micro candles (its
 * calibration blocks: 5m for H1). Shown only: the cards, the section bias and the meter must
 * not change.
 */
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });
const H = 3_600_000;
const M = 60_000;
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

test('SMC labels: the first break and one with the trend = BOS, one against it = CHoCH', () => {
  const st = { trend: 0, bos: 0, choch: 0 };
  assert.deepEqual(structureBreak(st, 1), { trend: 1, bos: 1, choch: 0 });   // first: BOS up
  assert.deepEqual(structureBreak(st, 1), { trend: 1, bos: 1, choch: 0 });   // with the trend: BOS up
  assert.deepEqual(structureBreak(st, -1), { trend: -1, bos: 1, choch: -1 }); // against it: CHoCH down
  assert.deepEqual(structureBreak(st, -1), { trend: -1, bos: -1, choch: -1 }); // BOS down
  assert.deepEqual(structureBreak(st, 1), { trend: 1, bos: -1, choch: 1 });  // CHoCH up, the last BOS stays down
});

test('external structure: fractal swings of finished candles, broken by a close beyond them', () => {
  assert.equal(EXTERNAL_PIVOT, 2);
  const x = externalStructure(CANDLES);
  assert.deepEqual(x.high, { price: 113, t: 8 * H, broken: false });
  assert.deepEqual(x.low, { price: 88, t: 5 * H, broken: true });
  assert.deepEqual([x.trend, x.bos, x.choch], [-1, 1, -1]); // BOS up at candle 8, CHoCH down at candle 11
  // the last 2·EXTERNAL_PIVOT + 1 candles are kept, to go on with the next candle
  assert.deepEqual(x.recent.map((b) => b.t), [7, 8, 9, 10, 11].map((i) => i * H));
  // before candle 11 closed: only the BOS up
  const y = externalStructure(CANDLES.slice(0, 11));
  assert.deepEqual([y.trend, y.bos, y.choch], [1, 1, 0]);
  assert.equal(y.low.broken, false);
  // going on candle by candle gives the same state as reading them all at once
  assert.deepEqual(state(addExternalCandle(y, CANDLES[11])), state(x));
  // a wick beyond the swing is not a break: only the close counts
  const wick = [...CANDLES.slice(0, 8), candle(8, 115, 103, 109)];
  assert.deepEqual([externalStructure(wick).bos, externalStructure(wick).high.broken], [0, false]);
  // a swing needs EXTERNAL_PIVOT finished candles after it: the newest two cannot be one yet
  const fresh = externalStructure(CANDLES.slice(0, 4));
  assert.equal(fresh.high, null);
  // nothing to read: no swings, no breaks
  assert.deepEqual(externalStructure([]), { high: null, low: null, trend: 0, bos: 0, choch: 0, recent: [] });
  assert.deepEqual(externalStructure(null).bos, 0);
  // a broken swing breaks once: later closes beyond it are not new breaks
  const again = externalStructure([...CANDLES.slice(0, 9), candle(9, 118, 110, 116), candle(10, 119, 112, 117)]);
  assert.deepEqual([again.trend, again.bos, again.choch], [1, 1, 0]);
});

test('external structure is MICRO: the swings of the micro candles (calibration blocks), not of the timeframe\'s own candles', () => {
  for (const [id, step] of [['H8', 1_800_000], ['H4', 900_000], ['H1', 300_000], ['M15', 60_000]]) {
    const tf = TIMEFRAMES[id];
    assert.equal(tf.calibration.blockMs, step, `${id}: micro candles`);
    const blocks = candles(step);
    const open = 12 * step;
    const running = candle(12, 200, 80, 190, step); // the running block is not finished: not used
    // the timeframe's own candles say something else (one long rise): they are not read
    const own = Array.from({ length: 12 }, (_, i) => candle(i - 12, 100 + 10 * i, 90 + 10 * i, 95 + 10 * i, tf.ms));
    const ctx = buildContext({ openTime: open, candles: own, minutes: [], blocks: [...blocks, running] }, tf);
    assert.deepEqual(ctx.external, externalStructure(blocks), id);
    // the internal micro scale: ATR(14) of the same blocks
    const tr = blocks.slice(-15).slice(1).map((b, i) => Math.max(b.h - b.l, Math.abs(b.h - blocks.slice(-15)[i].c), Math.abs(b.l - blocks.slice(-15)[i].c)));
    assert.ok(Math.abs(ctx.microAtr - tr.reduce((a, b) => a + b, 0) / tr.length) < 1e-9, id);
  }
  const empty = buildContext({ openTime: 12 * H, candles: CANDLES, minutes: [], blocks: [] }, TIMEFRAMES.H1);
  assert.equal(empty.external, null);
  assert.equal(empty.microAtr, null);
});

test('external micro structure inside the running candle: micro candles built from 1s bars, broken by their close', () => {
  const external = externalStructure(candles(M)); // 1-minute micro candles: trend down, swing high 113 unbroken
  const open = 12 * M;
  const x = new StructureAnalyzer(open, 100, tol, { hold: 60, external, micro: { blockMs: M } });
  let t = open;
  const run = (price, sec) => { for (let k = 0; k < sec; k++) { x.update({ t, o: price, h: price, l: price, c: price, v: 0.1, bv: 0.05, n: 2 }); t += 1000; } };
  // minute 12: well beyond 113, but it closes back inside: a sweep, the swing stays
  run(100, 5); run(120, 30); run(105, 25);
  let s = x.snapshot(105);
  assert.deepEqual(s.external, { trend: -1, bos: 1, choch: -1, high: 113, low: 88 });
  // minute 13: beyond again; nothing counts before the micro candle closes ...
  run(118, 59);
  assert.deepEqual([x.snapshot(118).external.trend, x.snapshot(118).external.choch], [-1, -1]);
  // ... and its close above 113 breaks it against the down trend: CHoCH up (its last second closes it)
  run(118, 1);
  s = x.snapshot(118);
  assert.deepEqual([s.external.trend, s.external.bos, s.external.choch], [1, 1, 1]);
  // the micro candle before it (minute 11, low 85) is now a fractal swing low
  assert.equal(s.external.low, 85);
  // the swing breaks once; a micro candle whose last second had no trade is closed by the next bar
  run(125, 50);
  t += 10_000;
  run(126, 10);
  assert.deepEqual([x.snapshot(126).external.choch, x.snapshot(126).external.bos], [1, 1]);
  // a close below the new swing low (85) with the up trend: CHoCH down
  run(80, 60);
  s = x.snapshot(80);
  assert.deepEqual([s.external.trend, s.external.bos, s.external.choch], [-1, 1, -1]);
  // the context's state is not changed (a rebuilt candle starts from it again)
  assert.deepEqual([external.trend, external.high.broken, external.recent.length], [-1, false, 5]);
  // without finished micro candles: no external structure (drawn as "–", no event)
  assert.equal(new StructureAnalyzer(0, 100, tol).snapshot(100).external, null);
  // without a micro candle length the context's state is shown as it is
  const still = new StructureAnalyzer(open, 100, tol, { external });
  for (let k = 0; k < 180; k++) still.update({ t: open + k * 1000, o: 130, h: 130, l: 130, c: 130, v: 0.1, bv: 0.05, n: 2 });
  assert.deepEqual([still.snapshot(130).external.trend, still.snapshot(130).external.choch], [-1, -1]);
});

test('internal micro structure: tiny swings the meter\'s zig-zag does not see, held for the short window', () => {
  // the micro zig-zag alone: legs of $8, breaks beyond by $0.5 held 30 s
  const z = new MicroSwings(100_000, { rejectDist: 8, crossTol: 0.5 }, 30_000);
  let t = 0, prev = 100_000;
  const go = (target, hold = 0) => {
    const step = Math.sign(target - prev) * 2;
    if (step) for (let p = prev + step; step > 0 ? p <= target : p >= target; p += step) z.update(p, (t += 1000));
    for (let k = 0; k < hold; k++) z.update(target, (t += 1000));
    prev = target;
  };
  go(100_020); go(100_008); // swing high 100 020, then swing low 100 008
  assert.deepEqual(z.state(), { trend: 0, bos: 0, choch: 0 });
  go(100_022, 20); // beyond the high, but not yet held for 30 s
  assert.deepEqual(z.state(), { trend: 0, bos: 0, choch: 0 });
  go(100_022, 15); // held: the first break = BOS up
  assert.deepEqual(z.state(), { trend: 1, bos: 1, choch: 0 });
  go(100_000, 40); // below the swing low 100 008, held: against the trend = CHoCH down
  assert.deepEqual(z.state(), { trend: -1, bos: 1, choch: -1 });

  // in a candle: the micro scale comes from the micro candles' ATR (context.microAtr), the hold
  // from the timeframe's short window; the meter's zig-zag (20% of the H1 ATR = $80) sees none of it
  const tf = TIMEFRAMES.H1;
  const ctx = { atr1h: 400, microAtr: 40, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
  const micro = tolerances(100_000, 40, { sec: tf.calibration.blockSec });
  assert.equal(micro.rejectDist, 8);
  assert.ok(micro.rejectDist < tolerances(100_000, 400, tf).rejectDist / 4 + 1e-9, 'a quarter of the meter\'s swing or less');
  const s = new CandleSession(0, 100_000, ctx);
  let o = 100_000, i = 0;
  prev = 100_000;
  const feed = (target, hold = 0) => {
    const step = Math.sign(target - prev) * 2;
    const add = (c) => { s.addBar({ t: (i++) * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0.1, bv: 0.05, n: 2 }); o = c; };
    if (step) for (let p = prev + step; step > 0 ? p <= target : p >= target; p += step) add(p);
    for (let k = 0; k < hold; k++) add(target);
    prev = target;
  };
  feed(100_020); feed(100_008); feed(100_022, tf.windows.short + 2);
  let snap = s.snapshot();
  assert.deepEqual(snap.structure.internal, { trend: 1, bos: 1, choch: 0 });
  feed(100_000, tf.windows.short + 2);
  snap = s.snapshot();
  assert.deepEqual(snap.structure.internal, { trend: -1, bos: 1, choch: -1 });
  // the cards' counts (the meter's zig-zag) are untouched: no swing of $80, no BOS, no CHoCH
  assert.deepEqual([snap.structure.bosUp, snap.structure.bosDown, snap.structure.chochUp, snap.structure.chochDown], [0, 0, 0, 0]);
});

test('internal structure without a micro scale: the held breaks of a zig-zag at the analyzer\'s own scale, labelled as SMC', () => {
  const x = new StructureAnalyzer(0, 100_000, tol, { hold: 0 });
  assert.deepEqual(x.snapshot(100_000).internal, { trend: 0, bos: 0, choch: 0 }); // nothing yet
  // the path of newSections.test.js: breaks up, up, down (against: CHoCH), down
  const path = [100_100, 100_000, 100_150, 100_050, 100_200, 99_900, 100_000, 99_700, 99_850];
  let i = 0, prev = 100_000;
  const seen = [];
  for (const target of path) {
    const step = Math.sign(target - prev) * 10;
    for (let p = prev + step; step > 0 ? p <= target : p >= target; p += step) {
      x.update(bar(i++, p - step, p));
      const s = x.snapshot(p).internal;
      if (!seen.length || JSON.stringify(seen[seen.length - 1]) !== JSON.stringify(s)) seen.push(s);
    }
    prev = target;
  }
  assert.deepEqual(seen, [
    { trend: 0, bos: 0, choch: 0 },
    { trend: 1, bos: 1, choch: 0 },    // BOS up
    { trend: -1, bos: 1, choch: -1 },  // CHoCH down
    { trend: -1, bos: -1, choch: -1 }, // BOS down
  ]);
  // the existing counts are unchanged: every held break counts as a BOS, CHoCH = against the last one
  const s = x.snapshot(prev);
  assert.deepEqual([s.bosUp, s.bosDown, s.chochUp, s.chochDown], [2, 2, 0, 1]);
});

test('the structure levels are shown only: cards, section bias and meter are the same with or without them', () => {
  const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 6, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
  // an external swing high just above the open, so the external structure breaks during the candle
  const external = externalStructure(CANDLES.map((b) => ({ ...b, h: b.h + 99_900, l: b.l + 99_900, c: b.c + 99_900 })));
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
  const plain = run(ctx), smc = run({ ...ctx, external });
  assert.equal(plain.structure.external, null);
  assert.ok(smc.structure.external.trend !== 0);
  const { internal: a, external: b, ...restPlain } = plain.structure;
  const { internal: c, external: d, ...restSmc } = smc.structure;
  assert.deepEqual(restSmc, restPlain);
  assert.deepEqual(c, a);
  assert.deepEqual(sectionBias('structure', smc), sectionBias('structure', plain));
  assert.equal(smc.consensus.net, plain.consensus.net);
  assert.deepEqual(smc.consensus.rows, plain.consensus.rows);
});
