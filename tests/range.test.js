import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rangeStructure, rangeAt, atrSeries, RANGE_MIN, RANGE_MAX, RANGE_ATR, RANGE_SIZE, POC_BINS,
} from '../src/analyzers/range.js';
import { buildContext } from '../src/session/context.js';
import { CandleSession } from '../src/session/candleSession.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * The M5 consolidation ranges: found on finished candles only, their limits measured in ATR (so
 * the same chart reads the same at any price or volatility), fixed once confirmed (a range never
 * grows), one running at a time, broken by a close beyond it, the POC where its candles traded the
 * most volume, and all of them (with their breakout count) started again at every external CHoCH.
 */
const M5 = TIMEFRAMES.M5.ms;
const bar = (i, o, h, l, c, v = 10) => ({ t: i * M5, o, h, l, c, v, bv: v / 2 });

/** 20 candles rising 10 a candle (true range 14, so ATR 14): no range in them. */
const trend = () => Array.from({ length: 20 }, (_, i) => { const o = 100 + 10 * i; return bar(i, o, o + 12, o - 2, o + 10); });
/**
 * The trend, then candles that stay inside the last trend candle (288 .. 302): a range from
 * candle 19, confirmed when candle 20 closes inside it. Then candle `wick` pokes above and closes
 * back inside (no breakout) and candle `out` closes above (the breakout).
 */
const INSIDE = [[300, 301, 290, 292], [292, 300, 289, 299], [299, 301, 291, 293], [293, 299, 290, 297], [297, 300, 292, 294]];
function chart() {
  const b = trend();
  INSIDE.forEach(([o, h, l, c], k) => b.push(bar(20 + k, o, h, l, c)));
  b.push(bar(25, 294, 306, 293, 301)); // a wick above, closing inside: a sweep
  b.push(bar(26, 301, 312, 300, 310)); // closes above 302: bullish breakout
  return b;
}

test('ATR: Wilder\'s average true range, none before RANGE_ATR candles', () => {
  const a = atrSeries(trend());
  assert.equal(RANGE_ATR, 14);
  assert.ok(a.slice(0, 13).every(Number.isNaN));
  assert.ok(a.slice(13).every((x) => Math.abs(x - 14) < 1e-9), 'true range 14 each candle');
  assert.deepEqual(atrSeries([]), []);
});

/** The newest range of these candles, or undefined. */
const last = (b, opts) => rangeStructure(b, opts).ranges.at(-1);
const box = (r) => [r.start, r.end, r.n, r.hi, r.lo, r.out];

test('a steady trend is no range; candles that stay inside one are, from the candle that confirms it', () => {
  assert.deepEqual(rangeStructure(trend()), { ranges: [], count: null, breakout: null });
  const b = chart();
  assert.equal(last(b.slice(0, 20)), undefined, 'not before a candle closed inside');
  const r = last(b.slice(0, 21));
  assert.deepEqual(box(r), [19 * M5, 20 * M5, 2, 302, 288, null], 'two candles: the trend candle and the one inside it');
  assert.equal(RANGE_MIN, 2);
  assert.equal(RANGE_MAX, 14);
});

test('a range never grows: the candles inside it later change nothing of it', () => {
  const b = chart();
  const first = last(b.slice(0, 21));
  for (let k = 22; k <= 26; k++) {
    const res = rangeStructure(b.slice(0, k));
    assert.equal(res.ranges.length, 1, 'still the one range');
    assert.deepEqual(res.ranges[0], first, `after candle ${k - 1}: the same candles, high, low, POC and profile`);
  }
});

test('a breakout is a close beyond the range: a wick that closes back inside is not', () => {
  const b = chart();
  assert.equal(last(b.slice(0, 26)).out, null, 'the wick above 302 closed at 301');
  const up = rangeStructure(b);
  assert.deepEqual(up.ranges[0].out, { t: 26 * M5, dir: 1 });
  assert.deepEqual(up.breakout, { t: 26 * M5, dir: 1 }, 'the latest breakout (for its sound)');
  // below: the same, mirrored
  const down = [...b.slice(0, 25), bar(25, 294, 295, 280, 285)];
  assert.deepEqual(last(down).out, { t: 25 * M5, dir: -1 });
  // a broken range stays on the list as it was
  const after = rangeStructure([...b, bar(27, 310, 330, 309, 328)]);
  assert.deepEqual(after.ranges.map(box), [[19 * M5, 20 * M5, 2, 302, 288, { t: 26 * M5, dir: 1 }]]);
});

test('volatility, not price: the same chart at another price or another volatility reads the same', () => {
  const b = chart();
  const base = last(b);
  for (const [k, shift] of [[37, 5000], [0.05, 0], [400, 90_000]]) {
    const scaled = b.map((x) => ({ ...x, o: x.o * k + shift, h: x.h * k + shift, l: x.l * k + shift, c: x.c * k + shift }));
    const r = last(scaled);
    assert.deepEqual([r.start, r.n, r.out], [base.start, base.n, base.out], `× ${k}`);
    assert.ok(Math.abs(r.hi - (base.hi * k + shift)) < 1e-6 && Math.abs(r.lo - (base.lo * k + shift)) < 1e-6);
    assert.ok(Math.abs(r.poc - (base.poc * k + shift)) < 1e-6);
  }
  // the same box after a quiet trend (ATR 3.5) is far too wide for its volatility: no range
  const quiet = trend().map((x, i) => { const o = 200 + 2.5 * i; return bar(i, o, o + 3, o - 0.5, o + 2.5); });
  const lastO = quiet.at(-1).o, wide = [...quiet, bar(20, lastO + 2.4, lastO + 2.9, lastO - 12, lastO - 10), bar(21, lastO - 10, lastO + 2, lastO - 11, lastO - 2)];
  assert.deepEqual(rangeStructure(wide).ranges, []);
  // and no smallest size: the same two candles a thousand times smaller are still a range
  const tiny = chart().slice(0, 21).map((x) => ({ ...x, o: 1 + x.o / 1e6, h: 1 + x.h / 1e6, l: 1 + x.l / 1e6, c: 1 + x.c / 1e6 }));
  assert.equal(last(tiny).n, 2);
});

test('every range: 2..14 of its own candles, tight, sideways, respected; one at a time, never overlapping', () => {
  // a seeded random walk at three price levels and volatilities: many ranges of many lengths
  const lengths = new Set();
  for (const [p0, vol] of [[100_000, 60], [2_000, 0.8], [30, 0.02]]) {
    const b = walk(1500, p0, vol, 7);
    const atr = atrSeries(b);
    const { ranges } = rangeStructure(b);
    assert.ok(ranges.length > 100, `${ranges.length} ranges`);
    ranges.forEach((r, k) => {
      lengths.add(r.n);
      assert.ok(r.n >= RANGE_MIN && r.n <= RANGE_MAX, `${r.n} candles`);
      const s = b.findIndex((x) => x.t === r.start), own = b.slice(s, s + r.n);
      assert.equal(r.end, own.at(-1).t, 'it spans exactly its own candles');
      assert.equal(Math.max(...own.map((x) => x.h)), r.hi);
      assert.equal(Math.min(...own.map((x) => x.l)), r.lo);
      assert.ok(r.hi - r.lo <= RANGE_SIZE * Math.sqrt(r.n) * atr[s - 1] + 1e-9, 'tight for its volatility');
      const lastC = own.at(-1);
      assert.ok(lastC.h <= Math.max(...own.slice(0, -1).map((x) => x.h)) && lastC.l >= Math.min(...own.slice(0, -1).map((x) => x.l)), 'the newest candle inside');
      assert.ok(r.poc > r.lo && r.poc < r.hi);
      assert.equal(r.profile.length, POC_BINS);
      assert.equal(r.profile[r.pocBin], 1);
      assert.ok(r.profile.every((x) => x >= 0 && x <= 1));
      // it ran until the first close beyond it, every candle between closed inside it
      const iOut = r.out ? b.findIndex((x) => x.t === r.out.t) : b.length;
      for (let j = s + r.n; j < iOut; j++) assert.ok(b[j].c <= r.hi && b[j].c >= r.lo, 'inside until the breakout');
      if (r.out) assert.equal(r.out.dir, b[iOut].c > r.hi ? 1 : -1);
      // the next one begins after this one's breakout: no overlap, no bigger range around it
      const next = ranges[k + 1];
      if (next) assert.ok(r.out && next.start > r.out.t, 'one at a time, the next after the breakout candle');
      else if (!r.out) assert.equal(k, ranges.length - 1, 'only the newest can still run');
    });
  }
  assert.ok(lengths.size >= 6 && [...lengths].some((n) => n >= 8), `lengths found: ${[...lengths].sort((a, b) => a - b)}`);
  // rangeAt itself: the longest qualifying window
  const b = chart(), atr = atrSeries(b);
  assert.deepEqual(rangeAt(b, atr, 20), { s: 19, n: 2, hi: 302, lo: 288 });
  assert.equal(rangeAt(b, atr, 20, 20), null, 'not before `from`');
});

/**
 * The chart with a strong breakout (candle 26 closes at 333, far above 302), then a pause up
 * there (candles 27-29 inside 326 .. 335): a new range from candle 27, confirmed by candle 28.
 */
const TOP = [[333, 335, 326, 328], [328, 334, 327, 331], [331, 334, 327, 329]];
const strong = () => [...chart().slice(0, 26), bar(26, 301, 335, 300, 333), ...TOP.map(([o, h, l, c], k) => bar(27 + k, o, h, l, c))];

test('all ranges are kept; a broken one is never taken into a bigger one', () => {
  const res = rangeStructure(strong());
  assert.deepEqual(res.ranges.map(box), [
    [19 * M5, 20 * M5, 2, 302, 288, { t: 26 * M5, dir: 1 }],
    [27 * M5, 28 * M5, 2, 335, 326, null],
  ]);
  // a weak breakout (8 above the range) and a pause: the old range stays as it was, nothing grows around it
  const weak = rangeStructure([...chart(), bar(27, 310, 312, 305, 307)]);
  assert.deepEqual(weak.ranges.map(box), [[19 * M5, 20 * M5, 2, 302, 288, { t: 26 * M5, dir: 1 }]]);
  // a failed breakout, back inside: a new range only from the candle after the breakout
  const failed = [...chart().slice(0, 26), bar(26, 301, 304, 300, 303), bar(27, 303, 303, 292, 296), bar(28, 296, 301, 291, 297)];
  const f = rangeStructure(failed).ranges;
  assert.deepEqual(box(f[0]), [19 * M5, 20 * M5, 2, 302, 288, { t: 26 * M5, dir: 1 }]);
  assert.ok(f.slice(1).every((r) => r.start > 26 * M5), JSON.stringify(f.map(box)));
});

test('every external CHoCH drops all ranges and starts the count again; none counted without one', () => {
  // range 1 (19-20) breaks up at candle 26, then range 2 (27-28) breaks down at candle 29
  const b = [...strong().slice(0, 29), bar(29, 329, 330, 318, 320)];
  const all = rangeStructure(b);
  assert.deepEqual(all.ranges.map((r) => [r.start / M5, r.out.dir]), [[19, 1], [27, -1]]);
  assert.equal(all.count, null, 'no CHoCH yet: no count');
  assert.deepEqual(all.breakout, { t: 29 * M5, dir: -1 });
  assert.deepEqual(rangeStructure(b, { resets: [0] }).count, { up: 1, down: 1 });
  // a CHoCH on candle 26: range 1 (broken on that very candle) is dropped and not counted
  const at26 = rangeStructure(b, { resets: [26 * M5] });
  assert.deepEqual([at26.ranges.map((r) => r.start / M5), at26.count], [[27], { up: 0, down: 1 }]);
  assert.deepEqual(rangeStructure(b, { resets: [10 * M5, 26 * M5] }), at26, 'an older CHoCH changes nothing after the latest');
  // on the CHoCH candle itself: nothing on the chart, 0/0, but its breakout is still there for the sound
  const on = rangeStructure(b.slice(0, 27), { resets: [26 * M5] });
  assert.deepEqual(on, { ranges: [], count: { up: 0, down: 0 }, breakout: { t: 26 * M5, dir: 1 } });
  // a CHoCH on candle 21, while range 1 runs: it is dropped too; ranges start again after 21
  const run = rangeStructure(b, { resets: [21 * M5] });
  assert.ok(run.ranges.every((r) => r.start > 21 * M5));
  assert.deepEqual(run.count, { up: run.ranges.filter((r) => r.out?.dir === 1).length, down: run.ranges.filter((r) => r.out?.dir === -1).length });
});

test('POC: the price where the range\'s own candles traded the most volume, fixed with the range', () => {
  // the range is candles 19-20 (288 .. 302): a heavy candle 20 trading near the top, or the bottom
  const b = trend().map((x) => ({ ...x, v: 1 }));
  const at = (r) => (r.poc - r.lo) / (r.hi - r.lo);
  const high = last([...b, bar(20, 300, 301, 294, 299, 1000)]);
  const low = last([...b, bar(20, 290, 296, 289, 291, 1000)]);
  assert.deepEqual([high.start, high.n, low.start, low.n], [19 * M5, 2, 19 * M5, 2], 'the same range');
  assert.ok(at(high) > 0.7 && high.poc >= 298 && high.poc <= 301, `near the top: ${high.poc}`);
  assert.ok(at(low) < 0.3 && low.poc >= 289 && low.poc <= 292, `near the bottom: ${low.poc}`);
  // heavy candles inside it later, near its bottom: the POC and the profile stay as they were
  const later = last([...b, bar(20, 300, 301, 294, 299, 1000), ...[0, 1, 2].map((k) => bar(21 + k, 290, 291, 289, 290, 50_000))]);
  assert.deepEqual([later.poc, later.profile], [high.poc, high.profile]);
  // without volume every candle counts once
  const none = chart().slice(0, 25).map(({ v, ...x }) => x);
  const r = last(none);
  assert.ok(r.poc > r.lo && r.poc < r.hi);
});

test('context: the ranges of finished candles only, all started again at every E CHoCH', () => {
  const b = walk(1200, 100_000, 60, 3);
  let prev = null, resets = 0;
  for (let k = 300; k <= b.length; k++) {
    const openTime = k * M5;
    const ctx = buildContext({ openTime, candles: [...b.slice(0, k), { ...b[k - 1], t: openTime, h: 1e9, l: 1, c: 5e8 }] });
    const { chochT } = ctx.external;
    const { ranges, count } = ctx.range;
    if (chochT == null) { assert.equal(count, null); prev = null; continue; }
    assert.ok(ranges.every((r) => r.start > chochT), 'only ranges after the latest E CHoCH');
    assert.deepEqual(count, { up: ranges.filter((r) => r.out?.dir === 1).length, down: ranges.filter((r) => r.out?.dir === -1).length });
    if (chochT === (k - 1) * M5) {
      // the CHoCH candle just closed: all ranges gone, 0/0
      resets++;
      assert.deepEqual([ranges, count], [[], { up: 0, down: 0 }]);
    } else if (prev && prev.chochT === chochT) {
      // between two CHoCHs the ranges seen stay as they were (a breakout may be added), new ones only after them
      prev.ranges.forEach((r, i) => assert.deepEqual({ ...ranges[i], out: r.out }, r, 'never grows'));
      assert.ok(ranges.length >= prev.ranges.length && ranges.length <= prev.ranges.length + 1);
    }
    prev = { chochT, ranges };
  }
  assert.ok(resets >= 3, `${resets} E CHoCHs`);
  // the running candle (the huge one above) is never read: the session shows the context's ranges
  const open = 600 * M5;
  const ctx = buildContext({ openTime: open, candles: b.slice(0, 600) });
  const s = new CandleSession(open, b[599].c, ctx, 'M5');
  assert.deepEqual([s.ranges, s.breakouts, s.breakout], [ctx.range.ranges, ctx.range.count, ctx.range.breakout]);
  const none = new CandleSession(0, 100, null);
  assert.deepEqual([none.ranges, none.breakouts, none.breakout], [[], null, null]);
});

/** A seeded random walk of n M5 candles around p0, with calm and busy spells (volatility clusters). */
function walk(n, p0, vol, seed) {
  let x = seed >>> 0;
  const rnd = () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [];
  let p = p0;
  for (let i = 0; i < n; i++) {
    const sigma = vol * (Math.sin(i / 37) > 0.3 ? 2.2 : 0.7);
    const o = p, c = o + (rnd() - 0.5) * 2 * sigma;
    const h = Math.max(o, c) + rnd() * sigma * 0.8, l = Math.min(o, c) - rnd() * sigma * 0.8;
    out.push({ t: i * M5, o, h, l, c, v: 5 + rnd() * 20, bv: 3 });
    p = c;
  }
  return out;
}
