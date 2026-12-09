import test from 'node:test';
import assert from 'node:assert/strict';
import { StructureAnalyzer, externalStructure, structureBreak, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { buildContext } from '../src/session/context.js';
import { CandleSession } from '../src/session/candleSession.js';
import { sectionBias } from '../src/engine/sectionBias.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * Internal and external market structure (Smart Money Concepts), shown in the floating window:
 * each structure break is a BOS (with the trend, or the first one) or a CHoCH (against it), the
 * internal structure from the swings inside the candle, the external one from the timeframe's
 * finished candles. Shown only: the cards, the section bias and the meter must not change.
 */
const tol = { touchTol: 12, leaveDist: 40, rejectDist: 80, crossTol: 4, priceBin: 50 };
const bar = (i, o, c, v = 0.1, bv = v / 2, n = 2) => ({ t: i * 1000, o, h: Math.max(o, c), l: Math.min(o, c), c, v, bv, n });
const H = 3_600_000;
const candle = (i, h, l, c) => ({ t: i * H, o: (h + l) / 2, h, l, c, v: 10, bv: 5 });

/**
 * Finished H1 candles: swing high 110 (candle 2), swing low 88 (candle 5), a close above 110
 * (candle 8: the first break, BOS up), swing high 113 (candle 8), then a close below 88
 * (candle 11: against the up trend, CHoCH down).
 */
const CANDLES = [
  candle(0, 100, 90, 95), candle(1, 105, 95, 100), candle(2, 110, 100, 105), candle(3, 108, 98, 100),
  candle(4, 104, 94, 96), candle(5, 100, 88, 90), candle(6, 102, 92, 100), candle(7, 106, 96, 104),
  candle(8, 113, 103, 112), candle(9, 111, 100, 102), candle(10, 105, 92, 95), candle(11, 98, 85, 86),
];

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
  // before candle 11 closed: only the BOS up
  const y = externalStructure(CANDLES.slice(0, 11));
  assert.deepEqual([y.trend, y.bos, y.choch], [1, 1, 0]);
  assert.equal(y.low.broken, false);
  // a wick beyond the swing is not a break: only the close counts
  const wick = [...CANDLES.slice(0, 8), candle(8, 115, 103, 109)];
  assert.deepEqual([externalStructure(wick).bos, externalStructure(wick).high.broken], [0, false]);
  // a swing needs EXTERNAL_PIVOT finished candles after it: the newest two cannot be one yet
  const fresh = externalStructure(CANDLES.slice(0, 4));
  assert.equal(fresh.high, null);
  // nothing to read: no swings, no breaks
  assert.deepEqual(externalStructure([]), { high: null, low: null, trend: 0, bos: 0, choch: 0 });
  assert.deepEqual(externalStructure(null).bos, 0);
  // a broken swing breaks once: later closes beyond it are not new breaks
  const again = externalStructure([...CANDLES.slice(0, 9), candle(9, 118, 110, 116), candle(10, 119, 112, 117)]);
  assert.deepEqual([again.trend, again.bos, again.choch], [1, 1, 0]);
});

test('external structure is part of the candle context (finished candles only)', () => {
  const tf = TIMEFRAMES.H1;
  const open = 12 * H;
  const running = candle(12, 200, 80, 190); // the running candle is not finished: not used
  const ctx = buildContext({ openTime: open, candles: [...CANDLES, running], minutes: [], blocks: [] }, tf);
  assert.deepEqual(ctx.external, externalStructure(CANDLES));
  assert.equal(buildContext({ openTime: open, candles: [], minutes: [], blocks: [] }, tf).external, null);
});

test('external structure inside the running candle: a close beyond that holds breaks it; a sweep does not', () => {
  const external = externalStructure(CANDLES); // trend down, swing high 113 unbroken
  const x = new StructureAnalyzer(0, 100, tol, { hold: 60, external });
  let t = 0;
  const hold = (price, sec) => { for (let k = 0; k < sec; k++) x.update(bar(t++, price, price)); };
  hold(100, 5);
  hold(120, 30);  // beyond 113 + crossTol, then back inside within a minute: a sweep
  hold(105, 5);
  let s = x.snapshot(105);
  assert.deepEqual(s.external, { trend: -1, bos: 1, choch: -1, high: 113, low: 88 });
  hold(118, 61);  // beyond again, held for a minute: a break against the down trend = CHoCH up
  s = x.snapshot(118);
  assert.deepEqual([s.external.trend, s.external.bos, s.external.choch], [1, 1, 1]);
  // the swing breaks once; the context's state is not changed (a rebuilt candle starts from it again)
  hold(125, 120);
  assert.deepEqual([x.snapshot(125).external.choch, x.snapshot(125).external.bos], [1, 1]);
  assert.deepEqual([external.trend, external.high.broken], [-1, false]);
  // without finished candles: no external structure (drawn as "–", no event)
  assert.equal(new StructureAnalyzer(0, 100, tol).snapshot(100).external, null);
});

test('internal structure: the held breaks of the zig-zag inside the candle, labelled as SMC', () => {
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
