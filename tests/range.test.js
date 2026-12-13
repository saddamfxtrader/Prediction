import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rangeStructure, rangeAt, atrSeries, RANGE_MIN, RANGE_MAX, RANGE_ATR, RANGE_SIZE, RANGE_FLOOR, RANGE_SIDEWAYS,
  RANGE_SUPPORT, POC_BINS, BREAK_MARGIN, BREAK_CLOSES, FAIL_WINDOW, FAIL_RUN,
} from '../src/analyzers/range.js';
import { buildContext } from '../src/session/context.js';
import { CandleSession } from '../src/session/candleSession.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * The M5 consolidation ranges: drawn around candle bodies (never wicks), found on finished
 * candles only, their limits measured in ATR (so the same chart reads the same at any price or
 * volatility), never a thin, one-sided or V-shaped box, fixed once confirmed (a range never
 * grows), one running at a time, broken by a close well beyond it or by closes that stay beyond
 * it (a close just beyond only touches it), a breakout that comes straight back a failed one (the
 * same range runs on, the breakout leaves the counts), the POC where its candles traded the most
 * volume, all of them (with the E count) started again at every external CHoCH and the I count at
 * every internal CHoCH.
 */
const M5 = TIMEFRAMES.M5.ms;
const bar = (i, o, h, l, c, v = 10) => ({ t: i * M5, o, h, l, c, v, bv: v / 2 });
const top = (b) => Math.max(b.o, b.c), bottom = (b) => Math.min(b.o, b.c);
const NONE = { external: null, internal: null };

/** 20 candles rising 10 a candle (true range 14, so ATR 14): no range in them. */
const trend = () => Array.from({ length: 20 }, (_, i) => { const o = 100 + 10 * i; return bar(i, o, o + 12, o - 2, o + 10); });
/**
 * The trend, then candles whose bodies stay inside the body of the last trend candle (290 .. 300,
 * its wicks 288 .. 302): a range from candle 19, confirmed when candle 20 closes inside it. Then
 * candle 25 pokes above with a wick and closes back inside (no breakout) and candle 26 closes
 * 10 above (0.79 ATR: the breakout; its wick 12 above, less than FAIL_RUN ATR, so it can still fail).
 */
const INSIDE = [[300, 301, 290, 292], [292, 300, 289, 299], [299, 301, 291, 293], [293, 299, 290, 297], [297, 300, 292, 294]];
function chart() {
  const b = trend();
  INSIDE.forEach(([o, h, l, c], k) => b.push(bar(20 + k, o, h, l, c)));
  b.push(bar(25, 294, 306, 293, 299)); // a wick above, closing inside: a sweep
  b.push(bar(26, 299, 312, 298, 310)); // closes above 300: bullish breakout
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
  assert.deepEqual(rangeStructure(trend()), { ranges: [], count: NONE, breakout: null });
  const b = chart();
  assert.equal(last(b.slice(0, 20)), undefined, 'not before a candle closed inside');
  const r = last(b.slice(0, 21));
  assert.deepEqual(box(r), [19 * M5, 20 * M5, 2, 300, 290, null], 'two candles: the trend candle and the one inside it');
  assert.equal(RANGE_MIN, 2);
  assert.equal(RANGE_MAX, 14);
});

test('bodies only: the box is where the candles opened and closed, their wicks are no edge', () => {
  const b = trend();
  // long wicks far above and below the body of candle 19: the range is the bodies' 290 .. 300
  const wicks = last([...b, bar(20, 300, 320, 270, 292)]);
  assert.deepEqual(box(wicks), [19 * M5, 20 * M5, 2, 300, 290, null], 'not 270 .. 320, not 288 .. 302');
  // a wick beyond the box does not stop a candle from confirming it, only its body counts
  assert.deepEqual(rangeAt([...b, bar(20, 300, 320, 270, 292)], atrSeries([...b, bar(20, 300, 320, 270, 292)]), 20), { s: 19, n: 2, hi: 300, lo: 290 });
  // a body that leaves the box (its close above 300) is no range, whatever its wicks
  assert.equal(last([...b, bar(20, 296, 302, 295, 301)]), undefined);
});

test('a never illogical range: not thinner than noise, not one-sided, not held by one big candle', () => {
  const b = trend();
  // two near-dojis (a body 0.5 tall, ATR 14): thinner than RANGE_FLOOR ATR is noise
  assert.equal(RANGE_FLOOR, 0.2);
  assert.equal(last([...b, bar(20, 310, 314, 306, 310.5), bar(21, 310.4, 313, 307, 310.2)]), undefined);
  // the same two candles with real bodies (3 and 2 tall): a range
  const real = last([...b, bar(20, 310, 314, 306, 313), bar(21, 312.5, 314, 309, 310.5)]);
  assert.deepEqual(box(real), [20 * M5, 21 * M5, 2, 313, 310, null]);
  // one-sided (a V or a drift): a body that stays in the bottom half of 290 .. 300 does not cross
  // its middle (two bodies at least must), so candles 19-20 are no range; 20-21 are
  assert.equal(RANGE_SIDEWAYS, 0.9);
  const half = [...b, bar(20, 294, 295, 289, 290)];
  assert.equal(last(half), undefined, 'the second body is below the middle (295)');
  assert.deepEqual(box(last([...half, bar(21, 291, 294, 290, 293)])), [20 * M5, 21 * M5, 2, 294, 290, null]);
  // one big candle and a small one in its middle: without the big body the others span less than
  // RANGE_SUPPORT of the box, so the box is drawn by one candle alone: no range
  assert.equal(RANGE_SUPPORT, 0.5);
  assert.equal(last([...b, bar(20, 294.5, 297, 293, 295.5)]), undefined);
  assert.deepEqual(box(last([...b, bar(20, 297.5, 299, 291, 292.5)])), [19 * M5, 20 * M5, 2, 300, 290, null], 'a body of 5: half of the box');
});

test('sideways, smoothly: a body near the middle counts almost as one across it, one at an edge hardly', () => {
  const b = trend(); // candle 19: body 290 .. 300, its middle 295, half its height 5
  // candle 20 stays above the middle, 0.5 from it (a score of 0.9); candle 21 is across it:
  // the three average (1 + 0.9 + 1) / 3 = 0.97, so 19-21 are a range, though one body is not across
  const near = [...b, bar(20, 299, 300, 295, 295.5), bar(21, 293, 298, 292, 297)];
  assert.equal(last(near.slice(0, 21)), undefined, 'two candles: both must be across');
  assert.deepEqual(box(last(near)), [19 * M5, 21 * M5, 3, 300, 290, null]);
  // the same, candle 20 up at the edge (3 from the middle: 0.4): (1 + 0.4 + 1) / 3 = 0.8, no range
  assert.equal(last([...b, bar(20, 299, 300, 297, 298), bar(21, 293, 298, 292, 297)]), undefined);
});

test('a range\'s box never grows; it lasts while candles close inside it, their volume joins its profile', () => {
  const b = chart();
  const first = last(b.slice(0, 21));
  assert.equal(first.last, 20 * M5, 'just confirmed: its own candles only');
  for (let k = 22; k <= 26; k++) {
    const res = rangeStructure(b.slice(0, k)), r = res.ranges[0];
    assert.equal(res.ranges.length, 1, 'still the one range');
    assert.deepEqual(box(r), box(first), `after candle ${k - 1}: the same candles, high and low`);
    assert.equal(r.last, (k - 1) * M5, 'it lasts up to the newest candle that closed inside it');
  }
  assert.notDeepEqual(rangeStructure(b.slice(0, 26)).ranges[0].profile, first.profile, 'candles 21-25 added to its profile');
  // the breakout (candle 26) ends it: the breakout candle is not inside it, and nothing changes later
  const broken = rangeStructure(b).ranges[0];
  assert.deepEqual([broken.last, broken.profile], [25 * M5, rangeStructure(b.slice(0, 26)).ranges[0].profile]);
  // once the breakout is real (candle 27 went far above), a close back inside it later changes nothing
  const far = [...b, bar(27, 310, 330, 309, 328)];
  assert.deepEqual(rangeStructure([...far, bar(28, 328, 329, 291, 295, 1e6)]).ranges[0], broken);
});

test('a breakout is a close well beyond the range: a wick is nothing, a close just beyond only touches it', () => {
  const b = chart(), atr = atrSeries(b);
  assert.equal(last(b.slice(0, 26)).out, null, 'the wick above 300 closed at 299');
  // candle 26 closes 10 above 300: BREAK_MARGIN ATR (of the candle before) or more, a breakout at once
  assert.equal(BREAK_MARGIN, 0.5);
  assert.ok(10 / atr[25] >= BREAK_MARGIN, `${(10 / atr[25]).toFixed(2)} ATR`);
  const up = rangeStructure(b);
  assert.deepEqual(up.ranges[0].out, { t: 26 * M5, dir: 1 });
  assert.deepEqual(up.breakout, { t: 26 * M5, dir: 1 }, 'the latest breakout (for its sound)');
  // a close 5 above (0.39 ATR) only touches it: it runs on, that candle not added, no breakout
  const touch = [...b.slice(0, 26), bar(26, 299, 306, 298, 305)];
  const t = rangeStructure(touch);
  assert.ok(5 / atr[25] < BREAK_MARGIN);
  assert.deepEqual([box(t.ranges[0]), t.ranges[0].last, t.breakout], [box(up.ranges[0]).slice(0, 5).concat(null), 25 * M5, null]);
  assert.deepEqual(t.ranges[0].profile, rangeStructure(b.slice(0, 26)).ranges[0].profile);
  // below: the same, mirrored (6 below: 0.47 ATR a touch, 7 below: 0.55 ATR a breakout)
  assert.equal(last([...b.slice(0, 25), bar(25, 294, 295, 282, 284)]).out, null);
  assert.deepEqual(last([...b.slice(0, 25), bar(25, 294, 295, 280, 283)]).out, { t: 25 * M5, dir: -1 });
  // a broken range stays on the list as it was
  const after = rangeStructure([...b, bar(27, 310, 330, 309, 328)]);
  assert.deepEqual(after.ranges.map(box), [[19 * M5, 20 * M5, 2, 300, 290, { t: 26 * M5, dir: 1 }]]);
});

test('closes that stay beyond the range break it: the BREAK_CLOSES-th in a row on the same side', () => {
  const b = chart().slice(0, 26); // the range 290 .. 300 runs, up to candle 25
  const near = (i, c) => bar(i, c - 1, c + 1, c - 2, c); // a close c, just beyond (less than BREAK_MARGIN ATR)
  assert.equal(BREAK_CLOSES, 3);
  const two = rangeStructure([...b, near(26, 302), near(27, 303)]);
  assert.deepEqual([two.ranges[0].out, two.ranges[0].last, two.breakout], [null, 25 * M5, null], 'two touches: it runs on');
  const three = rangeStructure([...b, near(26, 302), near(27, 303), near(28, 302)]);
  assert.deepEqual([three.ranges[0].out, three.breakout], [{ t: 28 * M5, dir: 1 }, { t: 28 * M5, dir: 1 }], 'the third close above: a breakout');
  // a close inside between them starts the row again, and so does one beyond the other side
  assert.equal(last([...b, near(26, 302), near(27, 299), near(28, 302), near(29, 303)]).out, null);
  assert.deepEqual(last([...b, near(26, 302), near(27, 299), near(28, 302), near(29, 303), near(30, 302)]).out, { t: 30 * M5, dir: 1 });
  assert.equal(last([...b, near(26, 302), near(27, 288), near(28, 302), near(29, 303)]).out, null, 'one below between them');
  const below = rangeStructure([...b, near(26, 288), near(27, 287), near(28, 288)]);
  assert.deepEqual(below.ranges[0].out, { t: 28 * M5, dir: -1 });
  // the candles that only touched it are not added to it; one that closed inside between them is
  const mixed = last([...b, near(26, 302), near(27, 299), near(28, 302)]);
  assert.equal(mixed.last, 27 * M5);
});

/**
 * The chart's breakout (candle 26, 10 above, its wick 12 above: under FAIL_RUN ATR), then candles
 * after it: ([o, h, l, c] each, from candle 27 on).
 */
const after = (...rest) => [...chart(), ...rest.map(([o, h, l, c], k) => bar(27 + k, o, h, l, c))];

test('a failed breakout: back within FAIL_WINDOW candles before price went FAIL_RUN ATR away; the same range runs on', () => {
  assert.equal(FAIL_WINDOW, 3);
  assert.equal(FAIL_RUN, 1);
  const before = rangeStructure(chart().slice(0, 26)).ranges[0];
  // candle 27 closes back inside (296): the breakout of candle 26 failed
  const back = rangeStructure(after([310, 311, 295, 296]));
  assert.equal(back.ranges.length, 1, 'one place, one range: no new box');
  const r = back.ranges[0];
  assert.deepEqual(box(r), [...box(before).slice(0, 5), null], 'the same box, running again');
  assert.deepEqual(r.failed, [{ t: 26 * M5, dir: 1, back: 27 * M5 }]);
  assert.equal(r.last, 27 * M5, 'the candle that came back is its own again');
  assert.notDeepEqual(r.profile, before.profile, 'its volume joined the profile');
  assert.deepEqual(back.breakout, { t: 26 * M5, dir: 1 }, 'its sound played when it closed: still the latest breakout');
  // it runs on and can break later, for real: then its earlier failed one stays on the list
  const real = rangeStructure(after([310, 311, 295, 296], [296, 299, 294, 298], [298, 325, 297, 324])).ranges[0];
  assert.deepEqual([real.out, real.failed, real.last], [{ t: 29 * M5, dir: 1 }, r.failed, 28 * M5]);
  // back on the third candle after it: still failed; on the fourth: too late, it was real
  const third = after([310, 311, 302, 304], [304, 306, 301, 303], [303, 304, 295, 297]);
  assert.deepEqual(rangeStructure(third).ranges[0].failed, [{ t: 26 * M5, dir: 1, back: 29 * M5 }]);
  const fourth = after([310, 311, 302, 304], [304, 306, 301, 303], [303, 304, 301, 302], [302, 303, 295, 297]);
  const late = rangeStructure(fourth).ranges[0];
  assert.deepEqual([late.out, late.failed], [{ t: 26 * M5, dir: 1 }, []]);
  // price went FAIL_RUN ATR (12.7) above before it came back: a real breakout, the range stays broken
  const went = rangeStructure(after([310, 314, 305, 306], [306, 307, 295, 296])).ranges[0];
  assert.deepEqual([went.out, went.failed], [{ t: 26 * M5, dir: 1 }, []]);
  // the breakout candle's own wick counts: 13 above at once is real
  const wick = rangeStructure([...chart().slice(0, 26), bar(26, 299, 313, 298, 310), bar(27, 310, 311, 295, 296)]).ranges[0];
  assert.deepEqual([wick.out, wick.failed], [{ t: 26 * M5, dir: 1 }, []]);
});

test('a failed breakout: through the whole box, a touch or breakout of the other side; below, mirrored', () => {
  // candle 27 closes 284, through the box and 6 below it (0.47 ATR): the up breakout failed, a touch below
  const touch = rangeStructure(after([310, 311, 283, 284])).ranges[0];
  assert.deepEqual([touch.out, touch.failed, touch.last], [null, [{ t: 26 * M5, dir: 1, back: 27 * M5 }], 25 * M5]);
  // 10 below (0.79 ATR): failed above, and at once a breakout below, its own sound
  const down = rangeStructure(after([310, 311, 279, 280]));
  assert.deepEqual([down.ranges[0].out, down.ranges[0].failed, down.breakout], [{ t: 27 * M5, dir: -1 }, [{ t: 26 * M5, dir: 1, back: 27 * M5 }], { t: 27 * M5, dir: -1 }]);
  // below: a close 10 under 290, back inside on the next candle
  const b = [...chart().slice(0, 26), bar(26, 294, 295, 278, 280), bar(27, 280, 293, 279, 292)];
  const r = rangeStructure(b).ranges[0];
  assert.deepEqual([r.out, r.failed], [null, [{ t: 26 * M5, dir: -1, back: 27 * M5 }]]);
});

test('a failed breakout leaves the E and I counts (its sound has played); a new range only once a breakout is real', () => {
  const opts = { external: [0], internal: [M5] };
  // counted while it can fail; taken off when it fails
  assert.deepEqual(rangeStructure(chart(), opts).count, { external: { up: 1, down: 0 }, internal: { up: 1, down: 0 } });
  assert.deepEqual(rangeStructure(after([310, 311, 295, 296]), opts).count, { external: { up: 0, down: 0 }, internal: { up: 0, down: 0 } });
  // failed, then a real breakout below: only that one
  const both = after([310, 311, 295, 296], [296, 297, 270, 272], [272, 273, 255, 256]);
  assert.deepEqual(rangeStructure(both, opts).count, { external: { up: 0, down: 1 }, internal: { up: 0, down: 1 } });
  // an E CHoCH between the breakout and its failure: the E count started again without it, nothing taken off
  const e27 = rangeStructure(after([310, 311, 302, 304], [304, 305, 295, 296]), { external: [27 * M5], internal: [10 * M5] });
  assert.deepEqual(e27.count, { external: { up: 0, down: 0 }, internal: { up: 0, down: 0 } });
  assert.deepEqual(e27.ranges[0].failed, [{ t: 26 * M5, dir: 1, back: 28 * M5 }], 'its range was of the new move (after the I CHoCH): kept, running again');
  // a breakout on the I CHoCH candle itself is not in the I count: its failure takes nothing off
  assert.deepEqual(rangeStructure(after([310, 311, 295, 296]), { internal: [26 * M5] }).count.internal, { up: 0, down: 0 });
  // no new range while the breakout can still fail: candles 27-28 pause above, but they are
  // looked at only once it is real (after FAIL_WINDOW candles), then as one range 27-29
  const pause = after([310, 311, 306, 307], [307, 309.5, 305, 309], [309, 309.5, 306, 308]);
  assert.deepEqual(rangeStructure(pause.slice(0, 29)).ranges.length, 1);
  assert.deepEqual(rangeStructure(pause).ranges.map(box), [
    [19 * M5, 20 * M5, 2, 300, 290, { t: 26 * M5, dir: 1 }],
    [27 * M5, 29 * M5, 3, 310, 307, null],
  ]);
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
  // no smallest price: the same two candles a thousand times smaller are still a range
  const tiny = chart().slice(0, 21).map((x) => ({ ...x, o: 1 + x.o / 1e6, h: 1 + x.h / 1e6, l: 1 + x.l / 1e6, c: 1 + x.c / 1e6 }));
  assert.equal(last(tiny).n, 2);
});

/**
 * What should happen to range r (its first candle s) after its own candles, by the rules read
 * plainly: { out, failed, last }.
 */
function replay(b, atr, r, s) {
  const failed = [];
  let k = s + r.n, row = 0, side = 0, last = r.end;
  while (k < b.length) {
    const x = b[k], dir = x.c > r.hi ? 1 : x.c < r.lo ? -1 : 0;
    if (!dir) { last = x.t; row = 0; side = 0; k++; continue; }
    row = dir === side ? row + 1 : 1;
    side = dir;
    const beyond = dir > 0 ? x.c - r.hi : r.lo - x.c, a = atr[k - 1];
    if (beyond < BREAK_MARGIN * a && row < BREAK_CLOSES) { k++; continue; } // a touch
    // a breakout: did price come back within FAIL_WINDOW candles before going FAIL_RUN ATR away?
    let went = dir > 0 ? x.h - r.hi : r.lo - x.l, back = -1;
    for (let m = k + 1; m <= k + FAIL_WINDOW && m < b.length && went < FAIL_RUN * a; m++) {
      went = Math.max(went, dir > 0 ? b[m].h - r.hi : r.lo - b[m].l);
      if (went < FAIL_RUN * a && (dir > 0 ? b[m].c <= r.hi : b[m].c >= r.lo)) { back = m; break; }
    }
    if (back < 0) return { out: { t: x.t, dir }, failed, last };
    failed.push({ t: x.t, dir, back: b[back].t });
    k = back; // that candle is the range's again
    row = 0;
    side = 0;
  }
  return { out: null, failed, last };
}

test('every range: 2..14 of its own candles, tight, real, sideways, two-sided, respected; one at a time', () => {
  // seeded random walks at three price levels and volatilities: many ranges of many lengths
  const lengths = new Set();
  let touched = 0, failures = 0;
  for (const [p0, vol, seed] of [[100_000, 60, 7], [2_000, 0.8, 2], [30, 0.02, 3]]) {
    const b = walk(1500, p0, vol, seed);
    const atr = atrSeries(b);
    const { ranges } = rangeStructure(b);
    assert.ok(ranges.length > 80, `${ranges.length} ranges`);
    ranges.forEach((r, k) => {
      lengths.add(r.n);
      assert.ok(r.n >= RANGE_MIN && r.n <= RANGE_MAX, `${r.n} candles`);
      const s = b.findIndex((x) => x.t === r.start), own = b.slice(s, s + r.n), a = atr[s - 1];
      assert.equal(r.end, own.at(-1).t, 'it spans exactly its own candles');
      assert.equal(Math.max(...own.map(top)), r.hi, 'the highest body top, not a wick');
      assert.equal(Math.min(...own.map(bottom)), r.lo, 'the lowest body bottom, not a wick');
      const height = r.hi - r.lo, mid = (r.hi + r.lo) / 2;
      assert.ok(height <= RANGE_SIZE * Math.sqrt(r.n) * a + 1e-9, 'tight for its volatility');
      assert.ok(height >= RANGE_FLOOR * a - 1e-9, 'not thinner than noise');
      const across = own.filter((x) => bottom(x) < mid && top(x) > mid).length;
      const score = own.reduce((sum, x) => sum + (bottom(x) < mid && top(x) > mid ? 1 : 1 - Math.min(Math.abs(bottom(x) - mid), Math.abs(top(x) - mid)) / (height / 2)), 0);
      assert.ok(across >= 2 && score >= RANGE_SIDEWAYS * r.n - 1e-9, 'sideways: bodies at its middle');
      const big = own.reduce((m, x) => (top(x) - bottom(x) > top(m) - bottom(m) ? x : m)), rest = own.filter((x) => x !== big);
      assert.ok(Math.max(...rest.map(top)) - Math.min(...rest.map(bottom)) >= RANGE_SUPPORT * height - 1e-9, 'two-sided');
      const lastC = own.at(-1), before = own.slice(0, -1);
      assert.ok(top(lastC) <= Math.max(...before.map(top)) && bottom(lastC) >= Math.min(...before.map(bottom)), 'the newest body inside');
      assert.ok(r.poc > r.lo && r.poc < r.hi);
      assert.equal(r.profile.length, POC_BINS);
      assert.equal(r.profile[r.pocBin], 1);
      assert.ok(r.profile.every((x) => x >= 0 && x <= 1));
      // after its own candles: touches, failed breakouts and its breakout exactly as the rules say,
      // and it lasted up to the newest candle that closed inside it
      const want = replay(b, atr, r, s);
      assert.deepEqual({ out: r.out, failed: r.failed, last: r.last }, want);
      const iOut = r.out ? b.findIndex((x) => x.t === r.out.t) : b.length;
      touched += b.slice(s + r.n, iOut).filter((x) => x.c > r.hi || x.c < r.lo).length - r.failed.length;
      failures += r.failed.length;
      // the next one begins after this one's breakout: no overlap, no bigger range around it
      const next = ranges[k + 1];
      if (next) assert.ok(r.out && next.start > r.out.t, 'one at a time, the next after the breakout candle');
      else if (!r.out) assert.equal(k, ranges.length - 1, 'only the newest can still run');
    });
  }
  assert.ok(lengths.size >= 6 && [...lengths].some((n) => n >= 7), `lengths found: ${[...lengths].sort((a, b) => a - b)}`);
  assert.ok(touched >= 50 && failures >= 50, `${touched} touches, ${failures} failed breakouts`);
  // rangeAt itself: the longest qualifying window
  const b = chart(), atr = atrSeries(b);
  assert.deepEqual(rangeAt(b, atr, 20), { s: 19, n: 2, hi: 300, lo: 290 });
  assert.equal(rangeAt(b, atr, 20, 20), null, 'not before `from`');
});

/**
 * The chart with a strong breakout (candle 26 closes at 333, far above 300), then a pause up
 * there (bodies of candles 27-29 inside 328 .. 333): a new range from candle 27, confirmed by 28.
 */
const TOP = [[333, 335, 326, 328], [328, 334, 327, 331], [331, 334, 327, 329]];
const strong = () => [...chart().slice(0, 26), bar(26, 299, 335, 298, 333), ...TOP.map(([o, h, l, c], k) => bar(27 + k, o, h, l, c))];

test('all ranges are kept; a broken one is never taken into a bigger one', () => {
  const res = rangeStructure(strong());
  assert.deepEqual(res.ranges.map(box), [
    [19 * M5, 20 * M5, 2, 300, 290, { t: 26 * M5, dir: 1 }],
    [27 * M5, 28 * M5, 2, 333, 328, null],
  ]);
  // a weak breakout (10 above the range) and a pause: the old range stays as it was, nothing grows around it
  const weak = rangeStructure([...chart(), bar(27, 310, 312, 305, 307)]);
  assert.deepEqual(weak.ranges.map(box), [[19 * M5, 20 * M5, 2, 300, 290, { t: 26 * M5, dir: 1 }]]);
  // a failed breakout, back inside: no new range around it, the same one runs on
  const failed = rangeStructure(after([310, 311, 295, 296], [296, 301, 291, 300])).ranges;
  assert.deepEqual(failed.map(box), [[19 * M5, 20 * M5, 2, 300, 290, null]]);
  assert.equal(failed[0].last, 28 * M5);
});

test('an E CHoCH with I CH turned on the same candle: all ranges go and the E count starts again', () => {
  // range 1 (19-20) breaks up at candle 26, then range 2 (27-28) breaks down at candle 29
  const b = [...strong().slice(0, 29), bar(29, 329, 330, 318, 320)];
  const all = rangeStructure(b);
  assert.deepEqual(all.ranges.map((r) => [r.start / M5, r.out.dir]), [[19, 1], [27, -1]]);
  assert.deepEqual(all.count, NONE, 'no CHoCH yet: no count');
  assert.deepEqual(all.breakout, { t: 29 * M5, dir: -1 });
  assert.deepEqual(rangeStructure(b, { external: [0] }).count, { external: { up: 1, down: 1 }, internal: null });
  // E and I CHoCH on candle 26: range 1 (broken on that very candle) is dropped and not counted
  const at26 = rangeStructure(b, { external: [26 * M5], internal: [26 * M5] });
  assert.deepEqual([at26.ranges.map((r) => r.start / M5), at26.count.external], [[27], { up: 0, down: 1 }]);
  assert.deepEqual(rangeStructure(b, { external: [26 * M5] }).ranges, at26.ranges, 'no I CHoCH before it: the same');
  assert.deepEqual(rangeStructure(b, { external: [10 * M5, 26 * M5], internal: [10 * M5, 26 * M5] }), at26, 'an older CHoCH changes nothing after the latest');
  // on the CHoCH candle itself: nothing on the chart, 0/0, but its breakout is still there for the sound
  const on = rangeStructure(b.slice(0, 27), { external: [26 * M5] });
  assert.deepEqual(on, { ranges: [], count: { external: { up: 0, down: 0 }, internal: null }, breakout: { t: 26 * M5, dir: 1 } });
  // a CHoCH on candle 21, while range 1 runs: it is dropped too; ranges start again after 21
  const run = rangeStructure(b, { external: [21 * M5], internal: [21 * M5] });
  assert.ok(run.ranges.every((r) => r.start > 21 * M5));
  assert.deepEqual(run.count.external, { up: run.ranges.filter((r) => r.out?.dir === 1).length, down: run.ranges.filter((r) => r.out?.dir === -1).length });
});

test('an E CHoCH after I CH turned: the ranges of the move since that I CHoCH stay, the older ones go', () => {
  const b = [...strong().slice(0, 29), bar(29, 329, 330, 318, 320)]; // ranges 19-20 (up at 26) and 27-28 (down at 29)
  const at = (e, i) => rangeStructure(b, { external: e, internal: i });
  const starts = (res) => res.ranges.map((r) => r.start / M5);
  // E CHoCH on candle 29, I CHoCH on 26 before it: range 2 (from 27) is of that move and stays, range 1 goes
  const kept = at([29 * M5], [26 * M5]);
  assert.deepEqual(starts(kept), [27]);
  assert.deepEqual(kept.ranges[0], rangeStructure(b).ranges[1], 'kept as it was, its breakout too');
  assert.deepEqual(kept.count, { external: { up: 0, down: 0 }, internal: { up: 0, down: 1 } }, 'the breakout on the E CHoCH candle: in I only');
  // I CHoCH on 18: both ranges are of that move; on 19 (range 1's first candle) or 29 (the E candle): only later ones
  assert.deepEqual(starts(at([29 * M5], [18 * M5])), [19, 27]);
  assert.deepEqual(starts(at([29 * M5], [19 * M5])), [27]);
  assert.deepEqual(starts(at([29 * M5], [26 * M5, 29 * M5])), []);
  // an I CHoCH only after the E CHoCH began no move of it: all go
  assert.deepEqual(starts(at([29 * M5], [30 * M5])), []);
  // the latest I CHoCH at or before each E CHoCH counts, in any order given
  assert.deepEqual(starts(at([29 * M5], [26 * M5, 5 * M5, 30 * M5])), [27]);
  // the running range stays and runs on: E CHoCH on 22 while range 1 runs, I CHoCH on 18
  const runs = at([22 * M5], [18 * M5]);
  assert.deepEqual(runs.ranges, rangeStructure(b).ranges, 'nothing dropped, range 1 still breaks at 26');
  assert.deepEqual(runs.count.external, { up: 1, down: 1 }, 'both breakouts after the E CHoCH');
  // the running range began at or before the I CHoCH: it goes, and a new one is looked for only after the I CHoCH
  const fresh = at([22 * M5], [19 * M5]);
  assert.ok(fresh.ranges.length >= 1 && fresh.ranges.every((r) => r.start > 19 * M5), JSON.stringify(fresh.ranges.map(box)));
  assert.notDeepEqual(fresh.ranges[0], rangeStructure(b).ranges[0]);
  // an I CHoCH alone drops nothing
  assert.deepEqual(at([], [26 * M5]).ranges, rangeStructure(b).ranges);
});

test('I count: every breakout after the latest internal CHoCH; it drops no range and outlives an E CHoCH', () => {
  const b = [...strong().slice(0, 29), bar(29, 329, 330, 318, 320)]; // breakouts: up at 26, down at 29
  const plain = rangeStructure(b);
  const inner = (since, external = []) => rangeStructure(b, { internal: [since], external }).count.internal;
  assert.deepEqual(inner(20 * M5), { up: 1, down: 1 });
  assert.deepEqual(inner(26 * M5), { up: 0, down: 1 }, 'a breakout on the I CHoCH candle itself is not counted');
  assert.deepEqual(inner(28 * M5), { up: 0, down: 1 });
  assert.deepEqual(inner(29 * M5), { up: 0, down: 0 }, 'just after an I CHoCH: 0/0');
  assert.deepEqual(rangeStructure(b, { internal: [5 * M5, 26 * M5, 20 * M5] }).count.internal, { up: 0, down: 1 }, 'the latest one');
  assert.deepEqual(rangeStructure(b, { internal: [20 * M5] }).ranges, plain.ranges, 'an I CHoCH drops no range');
  // an E CHoCH at 26 after an I CHoCH at 20: E starts again (0/1), I keeps counting (1/1)
  assert.deepEqual(rangeStructure(b, { internal: [20 * M5], external: [26 * M5] }).count, { external: { up: 0, down: 1 }, internal: { up: 1, down: 1 } });
  assert.deepEqual(rangeStructure(b, { internal: [] }).count.internal, null, 'no I CHoCH yet: no count');
});

test('POC: where the range traded the most volume, its own candles and every one that closed inside it since; final at the breakout', () => {
  // a range of four (candles 19-22, bodies 290 .. 300); its last candle trades heavily up high
  // (its body 296 .. 300) or down low (290 .. 294): the POC is in that body
  const b = trend().map((x) => ({ ...x, v: 1 }));
  const mid = [bar(20, 297, 298, 292, 293, 1), bar(21, 292.5, 297, 291, 296, 1)];
  const at = (r) => (r.poc - r.lo) / (r.hi - r.lo);
  const top22 = bar(22, 296, 300, 296, 300, 1000);
  const high = last([...b, ...mid, top22]);
  const low = last([...b, ...mid, bar(22, 294, 294.5, 290, 290, 1000)]);
  assert.deepEqual([box(high), box(low)], [[19 * M5, 22 * M5, 4, 300, 290, null], [19 * M5, 22 * M5, 4, 300, 290, null]], 'the same range');
  assert.ok(high.poc >= 296 && high.poc <= 300, `up high: ${high.poc}`);
  assert.ok(low.poc >= 290 && low.poc <= 294, `down low: ${low.poc}`);
  // heavy candles that close inside it later, near its bottom: the POC follows them, the box stays
  const heavy = [0, 1, 2].map((k) => bar(23 + k, 290, 291, 289, 290.5, 50_000));
  const later = last([...b, ...mid, top22, ...heavy]);
  assert.deepEqual([box(later), later.last], [box(high), 25 * M5]);
  assert.ok(at(later) < 0.3 && later.poc >= 290 && later.poc <= 291, `moved down to where it traded most: ${later.poc}`);
  // the breakout fixes it: the breakout candle is not added, nor is anything after it
  const out = [...b, ...mid, top22, ...heavy, bar(26, 290.5, 312, 290, 310, 1e6)];
  const broken = last(out);
  assert.deepEqual(broken.out, { t: 26 * M5, dir: 1 });
  assert.deepEqual([broken.poc, broken.profile, broken.last], [later.poc, later.profile, later.last]);
  const after = rangeStructure([...out, ...[0, 1].map((k) => bar(27 + k, 300, 301, 299, 300.5, 1e6))]).ranges[0];
  assert.deepEqual(after, broken);
  // without volume every candle counts once
  const none = chart().slice(0, 25).map(({ v, ...x }) => x);
  const r = last(none);
  assert.ok(r.poc > r.lo && r.poc < r.hi);
});

/**
 * A range seen again in a later context: it keeps its box and its failed breakouts. A broken one
 * is exactly as it was, unless its breakout failed since (then it runs again); the one that ran
 * may have broken since, and its profile grown.
 */
function seenAgain(now, was, msg) {
  const fixed = (r) => [r.start, r.end, r.n, r.hi, r.lo];
  assert.deepEqual(fixed(now), fixed(was), msg);
  assert.deepEqual(now.failed.slice(0, was.failed.length), was.failed, msg);
  if (was.out && now.out?.t === was.out.t) return assert.deepEqual(now, was, msg);
  if (was.out) assert.ok(now.failed.some((f) => f.t === was.out.t && f.dir === was.out.dir), `${msg}: its breakout failed`);
  assert.ok(now.last >= was.last, msg);
}

test('context: the ranges of finished candles only, those of the old trend dropped at every E CHoCH; the I count at every I CHoCH', () => {
  const b = walk(1200, 100_000, 60, 3);
  let prev = null, resets = 0, innerResets = 0, innerSteps = 0, innerFails = 0, keptAtReset = 0;
  for (let k = 300; k <= b.length; k++) {
    const openTime = k * M5;
    const ctx = buildContext({ openTime, candles: [...b.slice(0, k), { ...b[k - 1], t: openTime, h: 1e9, l: 1, c: 5e8 }] });
    const { chochT } = ctx.external, since = ctx.internal.chochT;
    const { ranges, count, breakout } = ctx.range;
    // the I count: 0/0 just after an I CHoCH, then one more for each breakout, one less for each
    // counted one that failed (came back) on the candle just closed
    const t = (k - 1) * M5;
    if (since == null) assert.equal(count.internal, null);
    else if (since === t) { innerResets++; assert.deepEqual(count.internal, { up: 0, down: 0 }); }
    else if (prev?.since === since && ctx.external.chochT !== t) { // (a range dropped on an E CHoCH candle takes its failures with it)
      const step = breakout?.t === t ? breakout.dir : 0;
      const back = ranges.flatMap((r) => r.failed).filter((f) => f.back === t && f.t > since);
      innerSteps += step !== 0;
      innerFails += back.length;
      assert.deepEqual(count.internal, {
        up: prev.inner.up + (step === 1) - back.filter((f) => f.dir === 1).length,
        down: prev.inner.down + (step === -1) - back.filter((f) => f.dir === -1).length,
      });
    }
    if (chochT == null) { assert.equal(count.external, null); prev = { since, inner: count.internal }; continue; }
    // the move of the latest E CHoCH began at the latest I CHoCH at or before it
    const cut = ctx.internal.chochs.filter((t) => t <= chochT).at(-1) ?? chochT;
    assert.ok(ranges.every((r) => r.start > cut), 'only ranges since the move of the latest E CHoCH');
    for (const r of ranges.filter((x) => !x.out)) { // the running one lasts up to the newest candle that closed inside it; later ones only touched it
      assert.ok(r.last <= t && b.slice(r.last / M5 + 1, k).every((x) => x.c > r.hi || x.c < r.lo), 'the running one lasts');
    }
    const after = ranges.filter((r) => r.out && r.out.t > chochT);
    assert.deepEqual(count.external, { up: after.filter((r) => r.out.dir === 1).length, down: after.filter((r) => r.out.dir === -1).length });
    if (chochT === (k - 1) * M5) {
      // the CHoCH candle just closed: the ranges of its move stay as they were, the older ones are gone, 0/0
      resets++;
      const kept = (prev?.ranges ?? []).filter((r) => r.start > cut);
      keptAtReset += kept.length;
      kept.forEach((r, i) => seenAgain(ranges[i], r, 'kept as it was'));
      assert.ok(ranges.length >= kept.length && ranges.length <= kept.length + 1);
      assert.deepEqual(count.external, { up: 0, down: 0 });
    } else if (prev?.chochT === chochT) {
      // between two CHoCHs the ranges seen keep their box (a breakout may be added, the running one's profile grow), new ones only after them
      prev.ranges.forEach((r, i) => seenAgain(ranges[i], r, 'its box never grows'));
      assert.ok(ranges.length >= prev.ranges.length && ranges.length <= prev.ranges.length + 1);
    }
    prev = { chochT, ranges, since, inner: count.internal };
  }
  assert.ok(resets >= 3, `${resets} E CHoCHs`);
  assert.ok(keptAtReset >= 1, `${keptAtReset} ranges of an E CHoCH's move kept`);
  assert.ok(innerResets > resets && innerSteps >= 20 && innerFails >= 3, `${innerResets} I CHoCHs, ${innerSteps} breakouts counted, ${innerFails} failed`);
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
