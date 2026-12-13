import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rangeStructure, rangeAt, atrSeries, RANGE_MIN, RANGE_MAX, RANGE_ATR, RANGE_SIZE, POC_BINS,
} from '../src/analyzers/range.js';
import { buildContext } from '../src/session/context.js';
import { CandleSession } from '../src/session/candleSession.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * The M5 consolidation range: found on finished candles only, its limits measured in ATR (so the
 * same chart reads the same at any price or volatility), one range at a time, broken by a close
 * beyond it, its POC where the most volume traded, and its breakouts counted from the latest
 * external CHoCH on.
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

test('a steady trend is no range; candles that stay inside one are, from the candle that confirms it', () => {
  assert.deepEqual(rangeStructure(trend()), { latest: null, count: null });
  const b = chart();
  assert.equal(rangeStructure(b.slice(0, 20)).latest, null, 'not before a candle closed inside');
  const r = rangeStructure(b.slice(0, 21)).latest;
  assert.deepEqual([r.start, r.n, r.hi, r.lo, r.out], [19 * M5, 2, 302, 288, null], 'two candles: the trend candle and the one inside it');
  // more candles inside it do not change it (the box is fixed once confirmed)
  const later = rangeStructure(b.slice(0, 25)).latest;
  assert.deepEqual([later.start, later.n, later.hi, later.lo, later.out], [19 * M5, 2, 302, 288, null]);
  assert.equal(RANGE_MIN, 2);
  assert.equal(RANGE_MAX, 14);
});

test('a breakout is a close beyond the range: a wick that closes back inside is not', () => {
  const b = chart();
  assert.equal(rangeStructure(b.slice(0, 26)).latest.out, null, 'the wick above 302 closed at 301');
  assert.deepEqual(rangeStructure(b).latest.out, { t: 26 * M5, dir: 1 });
  // below: the same, mirrored
  const down = [...b.slice(0, 25), bar(25, 294, 295, 280, 285)];
  assert.deepEqual(rangeStructure(down).latest.out, { t: 25 * M5, dir: -1 });
  // a broken range stays as it was until a new one is confirmed
  const after = rangeStructure([...b, bar(27, 310, 330, 309, 328)]).latest;
  assert.deepEqual([after.start, after.out], [19 * M5, { t: 26 * M5, dir: 1 }]);
});

test('volatility, not price: the same chart at another price or another volatility reads the same', () => {
  const b = chart();
  const base = rangeStructure(b).latest;
  for (const [k, shift] of [[37, 5000], [0.05, 0], [400, 90_000]]) {
    const scaled = b.map((x) => ({ ...x, o: x.o * k + shift, h: x.h * k + shift, l: x.l * k + shift, c: x.c * k + shift }));
    const r = rangeStructure(scaled).latest;
    assert.deepEqual([r.start, r.n, r.out], [base.start, base.n, base.out], `× ${k}`);
    assert.ok(Math.abs(r.hi - (base.hi * k + shift)) < 1e-6 && Math.abs(r.lo - (base.lo * k + shift)) < 1e-6);
    assert.ok(Math.abs(r.poc - (base.poc * k + shift)) < 1e-6);
  }
  // the same box after a quiet trend (ATR 3.5) is far too wide for its volatility: no range
  const quiet = trend().map((x, i) => { const o = 200 + 2.5 * i; return bar(i, o, o + 3, o - 0.5, o + 2.5); });
  const lastO = quiet.at(-1).o, wide = [...quiet, bar(20, lastO + 2.4, lastO + 2.9, lastO - 12, lastO - 10), bar(21, lastO - 10, lastO + 2, lastO - 11, lastO - 2)];
  assert.equal(rangeStructure(wide).latest, null);
});

test('the longest window wins, never more than RANGE_MAX candles; every range is tight, sideways and respected', () => {
  // a seeded random walk at three price levels and volatilities: many ranges of many lengths
  const lengths = new Set();
  for (const [p0, vol] of [[100_000, 60], [2_000, 0.8], [30, 0.02]]) {
    const b = walk(1500, p0, vol, 7);
    const atr = atrSeries(b);
    for (let end = 40; end <= b.length; end += 9) {
      const { latest: r } = rangeStructure(b.slice(0, end));
      if (!r) continue;
      lengths.add(r.n);
      assert.ok(r.n >= RANGE_MIN && r.n <= RANGE_MAX, `${r.n} candles`);
      const s = b.findIndex((x) => x.t === r.start), own = b.slice(s, s + r.n);
      assert.equal(Math.max(...own.map((x) => x.h)), r.hi);
      assert.equal(Math.min(...own.map((x) => x.l)), r.lo);
      assert.ok(r.hi - r.lo <= RANGE_SIZE * Math.sqrt(r.n) * atr[s - 1] + 1e-9, 'tight for its volatility');
      const last = own.at(-1);
      assert.ok(last.h <= Math.max(...own.slice(0, -1).map((x) => x.h)) && last.l >= Math.min(...own.slice(0, -1).map((x) => x.l)), 'the newest candle inside');
      assert.ok(r.poc > r.lo && r.poc < r.hi);
      assert.equal(r.profile.length, POC_BINS);
      assert.equal(r.profile[r.pocBin], 1);
      assert.ok(r.profile.every((x) => x >= 0 && x <= 1));
      if (r.out) assert.ok(r.out.t > r.start && (r.out.dir === 1 || r.out.dir === -1));
    }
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

test('one range at a time: a new one replaces the broken one, and may enclose it', () => {
  const b = strong();
  assert.deepEqual(rangeStructure(b.slice(0, 28)).latest.out, { t: 26 * M5, dir: 1 }, 'the old one, broken, until the new one');
  const res = rangeStructure(b);
  assert.deepEqual(Object.keys(res).sort(), ['count', 'latest'], 'no list of old ranges is kept');
  assert.deepEqual([res.latest.start, res.latest.n, res.latest.out], [27 * M5, 2, null]);
  assert.deepEqual([res.latest.hi, res.latest.lo], [335, 326]);
  // a weak breakout (8 above the range, ATR about 13) and a pause: one bigger range around both
  const weak = rangeStructure([...chart(), bar(27, 310, 312, 305, 307)]).latest;
  assert.ok(weak.start === 19 * M5 && weak.n > 2 && weak.hi === 312 && weak.out === null, JSON.stringify(weak));
  // a failed breakout: back inside, and a bigger range around the old one and its breakout
  const failed = [...b.slice(0, 26), bar(26, 301, 304, 300, 303), bar(27, 303, 303, 292, 296), bar(28, 296, 301, 291, 297)];
  const big = rangeStructure(failed).latest;
  assert.ok(big.start >= 19 * M5 && big.start < 26 * M5 && big.n > 2, `a bigger range: from candle ${big.start / M5}, ${big.n} candles`);
  assert.ok(big.hi >= 303 && big.out === null);
});

test('breakouts are counted from the latest external CHoCH on (none without one)', () => {
  // range 1 breaks up at candle 26, then range 2 (27-28) breaks down at candle 29
  const b = [...strong().slice(0, 29), bar(29, 329, 330, 318, 320)];
  assert.deepEqual(rangeStructure(b).latest.out, { t: 29 * M5, dir: -1 });
  assert.equal(rangeStructure(b).count, null);
  assert.deepEqual(rangeStructure(b, { since: 0 }).count, { up: 1, down: 1 });
  assert.deepEqual(rangeStructure(b, { since: 26 * M5 }).count, { up: 1, down: 1 }, 'a breakout on the CHoCH candle counts');
  assert.deepEqual(rangeStructure(b, { since: 27 * M5 }).count, { up: 0, down: 1 });
  assert.deepEqual(rangeStructure(b, { since: 30 * M5 }).count, { up: 0, down: 0 });
});

test('POC: the price where the range traded the most volume', () => {
  // the range 288 .. 302 is confirmed at candle 20; three heavy candles trade near its top, or its bottom
  const b = chart().slice(0, 21).map((x) => ({ ...x, v: 1 }));
  const at = (r) => (r.poc - r.lo) / (r.hi - r.lo);
  const heavy = (o, h, l, c) => [0, 1, 2].map((k) => bar(21 + k, o, h, l, c, 500));
  const high = rangeStructure([...b, ...heavy(299, 301, 298, 300)]).latest;
  const low = rangeStructure([...b, ...heavy(290, 291, 289, 290)]).latest;
  assert.deepEqual([high.start, low.start], [19 * M5, 19 * M5], 'the same range');
  assert.ok(at(high) > 0.7 && high.poc >= 298 && high.poc <= 301, `near the top: ${high.poc}`);
  assert.ok(at(low) < 0.3 && low.poc >= 289 && low.poc <= 291, `near the bottom: ${low.poc}`);
  const plain = chart().slice(0, 25);
  // without volume every candle counts once
  const none = plain.map(({ v, ...x }) => x);
  const r = rangeStructure(none).latest;
  assert.ok(r.poc > r.lo && r.poc < r.hi);
  // candles after the breakout do not change the POC any more
  const full = chart();
  const broken = rangeStructure(full).latest;
  const later = rangeStructure([...full, bar(27, 310, 315, 289, 312, 10_000)]).latest;
  assert.equal(later.poc, broken.poc);
});

test('context: the range of finished candles only; the count starts again at every E CHoCH', () => {
  const b = walk(1200, 100_000, 60, 3);
  let prevT, prevCount = null, resets = 0;
  for (let k = 300; k <= b.length; k++) {
    const openTime = k * M5;
    const ctx = buildContext({ openTime, candles: [...b.slice(0, k), { ...b[k - 1], t: openTime, h: 1e9, l: 1, c: 5e8 }] });
    const { chochT } = ctx.external;
    const count = ctx.range.count;
    if (chochT == null) { assert.equal(count, null); continue; }
    if (chochT !== prevT) {
      // a new E CHoCH (each one turns E CH the other way): counting starts again from it
      resets++;
      assert.ok(count.up + count.down <= 1, `only the CHoCH candle's own breakout can count: ${JSON.stringify(count)}`);
    } else {
      assert.ok(count.up >= prevCount.up && count.down >= prevCount.down, 'between two CHoCHs it only grows');
      assert.ok(count.up + count.down - prevCount.up - prevCount.down <= 1, 'one breakout a candle at most');
    }
    prevT = chochT;
    prevCount = count;
  }
  assert.ok(resets >= 3, `${resets} E CHoCHs`);
  // the running candle (the huge one above) is never read: the session shows the context's range
  const open = 600 * M5;
  const ctx = buildContext({ openTime: open, candles: b.slice(0, 600) });
  const s = new CandleSession(open, b[599].c, ctx, 'M5');
  assert.deepEqual(s.range, ctx.range.latest);
  assert.deepEqual(s.breakouts, ctx.range.count);
  assert.deepEqual([new CandleSession(0, 100, null).range, new CandleSession(0, 100, null).breakouts], [null, null]);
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
