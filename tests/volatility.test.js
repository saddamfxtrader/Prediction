import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOL_LEVELS, VOL_FAST, VOL_SLOW, VOL_HISTORY, VOL_MIN_HISTORY, VOL_CUTS, VOL_SMOOTH, VOL_BAND, VOL_NOW, VOL_MIN_FRAC,
  levelOfPct, bandTrend, volatilityHistory, elapsedShare, intensity, volatilityNow,
} from '../src/analyzers/volatility.js';
import { atrSeries, RANGE_ATR } from '../src/analyzers/range.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * Market volatility (src/analyzers/volatility.js): one of six words for how restless the market is,
 * whether it is expanding or contracting, and the running candle's burst on top. Measured in ATR and
 * ranked against the market's own past, so the same market reads the same at any price and a quiet
 * week and a wild one are each read against themselves. The calibration on real BTCUSDT data (90
 * days of M5, 45 days of 1-minute candles) is in the module's header; these tests hold the rules.
 */
const M5 = TIMEFRAMES.M5.ms;

/** A repeatable stream of numbers in [0, 1). */
function noise(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/**
 * n candles whose range is range(i) of the price (a share: 0.001 = 0.1 %), each opening where the
 * one before closed, built only from shares of the price: the same series at any price level, and
 * the price level of one part does not change another part's shape.
 */
function series(n, range, { seed = 7, price = 100_000, from = 0 } = {}) {
  const r = noise(seed);
  let p = price;
  return Array.from({ length: n }, (_, i) => {
    const R = range(i) * p, o = p;
    const c = o + (r() - 0.5) * 0.5 * R;
    const rest = R - Math.abs(c - o), up = r() * rest;
    const h = Math.max(o, c) + up, l = Math.min(o, c) - (rest - up);
    p = c;
    return { t: (from + i) * M5, o, h, l, c };
  });
}
/** A range that wobbles around `base` (±30 %), so no two candles are alike. */
const around = (base, seed = 3) => { const r = noise(seed); return () => base * (0.7 + 0.6 * r()); };
const last = (xs) => xs[xs.length - 1];
const scaled = (list, k) => list.map((b) => ({ t: b.t, o: b.o * k, h: b.h * k, l: b.l * k, c: b.c * k }));

test('constants: six words from QUIET to WILD, the cuts in order, the bands around the dead zone, three bursts', () => {
  assert.deepEqual([...VOL_LEVELS], ['QUIET', 'SLOW', 'NORMAL', 'ACTIVE', 'VOLATILE', 'WILD']);
  assert.ok(Object.isFrozen(VOL_LEVELS) && Object.isFrozen(VOL_CUTS) && Object.isFrozen(VOL_BAND) && Object.isFrozen(VOL_NOW));
  assert.equal(VOL_CUTS.length, VOL_LEVELS.length - 1);
  assert.ok(VOL_CUTS.every((c, i) => c > 0 && c < 1 && (i === 0 || c > VOL_CUTS[i - 1])), 'ascending percentiles');
  // the levels' shares: 10 · 20 · 40 · 20 · 9 · 1 %
  const shares = [VOL_CUTS[0], ...VOL_CUTS.slice(1).map((c, i) => c - VOL_CUTS[i]), 1 - VOL_CUTS.at(-1)];
  assert.deepEqual(shares.map((x) => Math.round(x * 100)), [10, 20, 40, 20, 9, 1]);
  assert.ok(VOL_BAND.downIn < VOL_BAND.downOut && VOL_BAND.downOut < VOL_BAND.upOut && VOL_BAND.upOut < VOL_BAND.upIn, 'a dead band: entered further out than left');
  assert.ok(VOL_FAST < VOL_SLOW && RANGE_ATR === 14);
  assert.equal(VOL_NOW.length, 3);
  assert.ok(VOL_NOW.every((x, i) => x > 1 && (i === 0 || x > VOL_NOW[i - 1])), 'ACTIVE < VOLATILE < WILD bursts, all above one ATR');
  assert.ok(VOL_MIN_HISTORY >= 50 && VOL_HISTORY > VOL_MIN_HISTORY && VOL_SMOOTH > 0.5 && VOL_SMOOTH < 1 && VOL_MIN_FRAC > 0 && VOL_MIN_FRAC < 0.5);
});

test('levelOfPct: the percentile bands, each cut belongs to the level above it', () => {
  const at = (p) => levelOfPct(p);
  assert.deepEqual([0, 0.05, 0.0999].map(at), [0, 0, 0]);
  assert.deepEqual([0.1, 0.2, 0.2999].map(at), [1, 1, 1]);
  assert.deepEqual([0.3, 0.5, 0.6999].map(at), [2, 2, 2]);
  assert.deepEqual([0.7, 0.8, 0.8999].map(at), [3, 3, 3]);
  assert.deepEqual([0.9, 0.95, 0.9899].map(at), [4, 4, 4]);
  assert.deepEqual([0.99, 0.995, 1].map(at), [5, 5, 5]);
  assert.ok([...Array(101).keys()].map((i) => at(i / 100)).every((v, i, a) => i === 0 || v >= a[i - 1]), 'never down as the percentile goes up');
});

test('history: too few finished candles, or none that can be measured: unknown (null), never a guess', () => {
  const need = RANGE_ATR + VOL_MIN_HISTORY;
  const ok = series(need + 20, around(0.001));
  assert.equal(volatilityHistory(ok.slice(0, need - 1)), null, `fewer than ${need}`);
  assert.ok(volatilityHistory(ok.slice(0, need)), `${need} are enough`);
  for (const x of [null, undefined, [], 'abc', 42, {}]) assert.equal(volatilityHistory(x), null, String(x));
  // candles that cannot be measured do not count (and do not poison the rest)
  const bad = [{ t: 1 }, null, { o: 1, h: NaN, l: 1, c: 1 }, { o: 5, h: 1, l: 9, c: 5 }, undefined];
  assert.equal(volatilityHistory([...bad, ...ok.slice(0, need - 1)]), null, 'bad candles are not counted');
  assert.deepEqual(volatilityHistory([...bad, ...ok]), volatilityHistory(ok), 'and change nothing');
  assert.deepEqual(volatilityHistory(ok.map((b) => ({ ...b, v: 12, bv: 4 }))), volatilityHistory(ok), 'volume is not read (tested and left out)');
});

test('history: what it returns: a whole level 0–5, a percentile 0–1, the ATR and its share of the price, the trend', () => {
  const list = series(400, around(0.002));
  const h = volatilityHistory(list);
  assert.deepEqual(Object.keys(h).sort(), ['atr', 'level', 'natr', 'pct', 'ratio', 'trend']);
  assert.ok(Number.isInteger(h.level) && h.level >= 0 && h.level <= 5);
  assert.ok(h.pct >= 0 && h.pct <= 1);
  assert.equal(h.level, levelOfPct(h.pct), 'the level is the percentile\'s band');
  assert.ok([-1, 0, 1].includes(h.trend));
  // the same yardstick as the ranges and the trend: Wilder's ATR14 of the same candles, not a copy of it
  assert.equal(h.atr, last(atrSeries(list, RANGE_ATR)));
  assert.ok(Math.abs(h.natr - h.atr / last(list).c) < 1e-12);
  assert.ok(Math.abs(h.ratio - last(atrSeries(list, VOL_FAST)) / last(atrSeries(list, VOL_SLOW))) < 1e-12);
  // a pure function of the finished candles: the same again, and the candles are left alone
  const frozen = list.map((b) => Object.freeze({ ...b }));
  assert.deepEqual(volatilityHistory(frozen), h);
  assert.deepEqual(volatilityHistory(list), h);
});

test('history: the same market at any price level reads the same (ATR over price, ranked against itself)', () => {
  const list = series(500, around(0.0015, 11));
  const a = volatilityHistory(list);
  for (const k of [0.001, 0.37, 100, 1e6]) {
    const b = volatilityHistory(scaled(list, k));
    assert.equal(b.level, a.level, `×${k}`);
    assert.equal(b.trend, a.trend, `×${k}`);
    assert.ok(Math.abs(b.pct - a.pct) < 1e-9, `×${k}`);
    assert.ok(Math.abs(b.natr - a.natr) < 1e-12, `×${k}`);
    assert.ok(Math.abs(b.atr / k - a.atr) < 1e-9 * Math.abs(a.atr), `×${k}: the ATR itself follows the price`);
  }
});

test('history: a market that wakes up reads as high, one that falls asleep as low, each against its own past', () => {
  const quiet = (n) => series(n, around(0.0008, 5));
  const wild = (n) => series(n, around(0.004, 9));
  const wakes = [...quiet(900), ...wild(100).map((b, i) => ({ ...b, t: (900 + i) * M5 }))];
  const sleeps = [...wild(900), ...quiet(100).map((b, i) => ({ ...b, t: (900 + i) * M5 }))];
  const up = volatilityHistory(wakes), down = volatilityHistory(sleeps);
  assert.ok(up.level >= 4, `woke up: ${VOL_LEVELS[up.level]} (${up.pct.toFixed(3)})`);
  assert.ok(down.level <= 1, `fell asleep: ${VOL_LEVELS[down.level]} (${down.pct.toFixed(3)})`);
  assert.ok(up.atr > 0 && down.natr > 0);
  // the same wild part, read in a long wild market: it is nothing special there
  const longWild = volatilityHistory(wild(1000));
  assert.ok(longWild.level >= 1 && longWild.level <= 4, `wild all along: ${VOL_LEVELS[longWild.level]}`);
  assert.ok(longWild.pct > 0.02 && longWild.pct < 0.98);
});

test('history: a steady market spreads over the levels as the bands say (most of the time in the middle, WILD rare)', () => {
  const list = series(1900, around(0.0012, 21), { seed: 4 });
  const counts = Array(6).fill(0);
  let n = 0;
  for (let e = 1200; e < list.length; e++) {
    counts[volatilityHistory(list.slice(0, e + 1)).level]++;
    n++;
  }
  const share = counts.map((x) => x / n);
  assert.ok(share[2] + share[1] + share[3] > 0.6, `most of the time in the middle: ${share.map((x) => x.toFixed(2))}`);
  assert.ok(share[0] > 0.01 && share[0] < 0.25, `QUIET: ${share[0].toFixed(3)}`);
  assert.ok(share[5] < 0.05, `WILD is rare: ${share[5].toFixed(3)}`);
  assert.ok(share[4] < 0.2, `VOLATILE: ${share[4].toFixed(3)}`);
});

test('history: a market that swings slowly between quiet and busy climbs through the levels in order, a level lasts, and it does not flicker on a cut', () => {
  const wave = (i) => 0.0012 * (1 + 0.85 * Math.sin((2 * Math.PI * i) / 500));
  const r = noise(77);
  const list = series(2000, (i) => wave(i) * (0.9 + 0.2 * r()), { seed: 15 });
  const levels = [];
  for (let e = 1100; e < list.length; e++) levels.push(volatilityHistory(list.slice(0, e + 1)).level);
  let changes = 0, steps = 0;
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] !== levels[i - 1]) { changes++; steps = Math.max(steps, Math.abs(levels[i] - levels[i - 1])); }
  }
  assert.ok(new Set(levels).size >= 4, `the swing is seen: ${[...new Set(levels)].sort()}`);
  assert.ok(Math.min(...levels) <= 1 && Math.max(...levels) >= 4);
  assert.ok(changes < levels.length * 0.06, `${changes} changes in ${levels.length} candles: levels last`);
  assert.ok(steps <= 1, `one level at a time, never a jump of ${steps}`);
});

test('history: only the last VOL_HISTORY candles are the past it is ranked against', () => {
  const tail = series(1100, around(0.001, 8), { seed: 12 });
  const shifted = (xs, from) => xs.map((b, i) => ({ ...b, t: (from + i) * M5 }));
  const head = (range, seed) => series(200, range, { seed });
  // the tail's price level differs because the head ends elsewhere: build the tail in shares so it does not matter
  const a = [...head(around(0.006, 2), 2), ...shifted(scaled(tail, 1), 200)];
  const b = [...head(around(0.0005, 3), 3), ...shifted(scaled(tail, 1), 200)];
  assert.ok(a.length > VOL_HISTORY + 200 - 1);
  const ha = volatilityHistory(a), hb = volatilityHistory(b);
  assert.ok(Math.abs(ha.pct - hb.pct) < 1e-6, `what lies further back than ${VOL_HISTORY} candles is forgotten: ${ha.pct} vs ${hb.pct}`);
  assert.equal(ha.level, hb.level);
});

test('trend: fast ATR against slow: expanding when it jumps, contracting when it drops, neither when it is steady', () => {
  const base = series(300, around(0.0012, 31), { seed: 5 });
  const steady = volatilityHistory(base);
  assert.equal(steady.trend, 0, `steady: ratio ${steady.ratio.toFixed(2)}`);
  assert.ok(steady.ratio > VOL_BAND.downOut && steady.ratio < VOL_BAND.upIn);
  const burst = series(8, around(0.005, 32), { seed: 6, price: last(base).c, from: 300 });
  const woke = volatilityHistory([...base, ...burst]);
  assert.equal(woke.trend, 1, `expanding: ratio ${woke.ratio.toFixed(2)}`);
  assert.ok(woke.ratio >= VOL_BAND.upIn);
  const wildBase = series(300, around(0.005, 33), { seed: 8 });
  const calm = series(8, around(0.0005, 34), { seed: 9, price: last(wildBase).c, from: 300 });
  const slept = volatilityHistory([...wildBase, ...calm]);
  assert.equal(slept.trend, -1, `contracting: ratio ${slept.ratio.toFixed(2)}`);
  assert.ok(slept.ratio <= VOL_BAND.downIn);
  // it is read from the finished candles alone, so a reload shows the same
  assert.deepEqual(volatilityHistory([...base, ...burst]), woke);
});

test('bandTrend: a dead band, left at a nearer edge than it was entered (no flip-flop on a candle), a direct jump allowed', () => {
  const after = (rs) => rs.map((_, i) => bandTrend(rs.slice(0, i + 1)));
  assert.deepEqual(after([1.0, 1.16, 1.10, 1.06, 1.04, 1.1]), [0, 1, 1, 1, 0, 0], 'up in at 1.15, out under 1.05; 1.1 alone is not enough');
  assert.deepEqual(after([1.0, 0.77, 0.85, 0.87, 0.89, 0.8]), [0, -1, -1, -1, 0, 0], 'down in at 0.78, out over 0.88');
  assert.deepEqual(after([1.2, 0.7]), [1, -1], 'expanding to contracting at once');
  assert.deepEqual(after([0.7, 1.2]), [-1, 1]);
  assert.equal(bandTrend([1.15]), 1, 'the edge itself is in');
  assert.equal(bandTrend([0.78]), -1);
  assert.equal(bandTrend([1.0, 1.0, 1.0]), 0);
  assert.equal(bandTrend([]), 0);
  assert.equal(bandTrend([NaN, 1.2, NaN, undefined, Infinity === 1 ? 0 : NaN]), 1, 'unknown ratios are skipped');
  assert.equal(bandTrend([1.2, NaN, 1.1]), 1, 'a gap does not end it');
});

test('share of the candle gone: from the time left; unknown counts as the whole candle', () => {
  assert.equal(elapsedShare(M5 / 2, M5), 0.5);
  assert.equal(elapsedShare(M5, M5), 0);
  assert.equal(elapsedShare(0, M5), 1);
  assert.ok(Math.abs(elapsedShare(0.75 * M5, M5) - 0.25) < 1e-12);
  assert.equal(elapsedShare(-5000, M5), 1, 'past the close: the whole of it');
  assert.equal(elapsedShare(2 * M5, M5), 0, 'a clock a little behind: none of it');
  for (const bad of [NaN, undefined, null, Infinity]) assert.equal(elapsedShare(bad, M5), 1, String(bad));
  assert.equal(elapsedShare(1000, 0), 1);
  assert.equal(elapsedShare(1000, NaN), 1);
});

test('intensity: the range so far over the ATR, corrected for the share of the candle gone (a range grows like √time)', () => {
  const hist = { atr: 100 };
  assert.equal(intensity(hist, { h: 200, l: 100 }, 1), 1);
  assert.equal(intensity(hist, { h: 200, l: 100 }, 0.25), 2, '√0.25 = ½: the same range a quarter in is twice as hot');
  assert.ok(Math.abs(intensity(hist, { h: 200, l: 100 }, 0.5) - Math.SQRT2) < 1e-12);
  assert.equal(intensity(hist, { h: 100, l: 100 }, 0.5), 0);
  assert.equal(intensity({ atr: 50 }, { h: 200, l: 100 }, 1), 2, 'the ATR is the yardstick');
  // the first seconds count as VOL_MIN_FRAC of the candle at least; a share over one counts as one
  const floor = intensity(hist, { h: 200, l: 100 }, VOL_MIN_FRAC);
  assert.equal(intensity(hist, { h: 200, l: 100 }, 0), floor);
  assert.equal(intensity(hist, { h: 200, l: 100 }, 0.001), floor);
  assert.equal(intensity(hist, { h: 200, l: 100 }, 5), 1);
  assert.equal(intensity(hist, { h: 200, l: 100 }, NaN), 1, 'unknown: the whole candle');
});

const HIST = (level = 2, trend = 0, extra = {}) => ({ atr: 100, natr: 0.001, pct: 0.5, level, trend, ratio: 1, ...extra });

test('now: a candle that is not hotter than the ATR changes nothing; the history\'s level and trend stand', () => {
  for (const level of [0, 2, 5]) for (const trend of [-1, 0, 1]) {
    const v = volatilityNow(HIST(level, trend), { h: 1200, l: 1100 }, 1);
    assert.deepEqual(v, { level, trend, spike: false, pct: 0.5 }, `${VOL_LEVELS[level]} ${trend}`);
  }
  assert.deepEqual(volatilityNow(HIST(1, -1), { h: 1150, l: 1100 }, 0.5), { level: 1, trend: -1, spike: false, pct: 0.5 }, 'half a candle, half an ATR: nothing');
});

test('now: a burst lifts the level at once: ACTIVE at 2.8 ATR, VOLATILE at 4.2, WILD at 6, and shows the market as expanding', () => {
  const at = (range, share = 1, hist = HIST(1, 0)) => volatilityNow(hist, { h: 1000 + range, l: 1000 }, share);
  assert.deepEqual(at(279), { level: 1, trend: 0, spike: false, pct: 0.5 }, 'just under');
  assert.deepEqual(at(280), { level: 3, trend: 1, spike: false, pct: 0.5 }, 'ACTIVE');
  assert.deepEqual(at(419), { level: 3, trend: 1, spike: false, pct: 0.5 });
  assert.deepEqual(at(420), { level: 4, trend: 1, spike: true, pct: 0.5 }, 'VOLATILE, with a bolt');
  assert.deepEqual(at(599), { level: 4, trend: 1, spike: true, pct: 0.5 });
  assert.deepEqual(at(600), { level: 5, trend: 1, spike: true, pct: 0.5 }, 'WILD');
  assert.equal(at(5000).level, 5, 'there is nothing above WILD');
  // the same ranges a quarter of the way into the candle are twice as hot
  assert.equal(at(140, 0.25).level, 3);
  assert.equal(at(210, 0.25).level, 4);
  assert.equal(at(300, 0.25).level, 5);
  assert.equal(at(139, 0.25).level, 1);
  // the first seconds: a floor of VOL_MIN_FRAC of the candle, so a few ticks cannot invent a spike
  assert.equal(at(90, 0).level, 1, 'a range of 0.9 ATR at the very start is not a burst');
  assert.equal(at(98, 0).level, 3, 'but one of a whole ATR in no time is');
  assert.equal(at(98, 0).spike, false);
});

test('now: a burst never lowers the level, and a spike shows expanding whatever the history says', () => {
  // a market already at VOLATILE: a burst of ACTIVE size is nothing new, the history's trend stays
  assert.deepEqual(volatilityNow(HIST(4, -1), { h: 1280, l: 1000 }, 1), { level: 4, trend: -1, spike: false, pct: 0.5 });
  assert.deepEqual(volatilityNow(HIST(5, 0), { h: 1280, l: 1000 }, 1), { level: 5, trend: 0, spike: false, pct: 0.5 });
  // a spike (VOLATILE or WILD) is expanding, even in a contracting history and at the same level
  assert.deepEqual(volatilityNow(HIST(4, -1), { h: 1420, l: 1000 }, 1), { level: 4, trend: 1, spike: true, pct: 0.5 });
  assert.deepEqual(volatilityNow(HIST(5, -1), { h: 1600, l: 1000 }, 1), { level: 5, trend: 1, spike: true, pct: 0.5 });
  // a lift of ACTIVE over a lower level is expanding; over a higher or equal one it is not
  assert.equal(volatilityNow(HIST(2, -1), { h: 1280, l: 1000 }, 1).trend, 1);
  assert.equal(volatilityNow(HIST(3, -1), { h: 1280, l: 1000 }, 1).trend, -1);
  for (let level = 0; level < 6; level++) for (const range of [0, 50, 280, 420, 600, 900]) {
    assert.ok(volatilityNow(HIST(level), { h: 1000 + range, l: 1000 }, 1).level >= level, `${VOL_LEVELS[level]} + ${range}`);
  }
});

test('now: unknown history, no candle or a candle that cannot be read: null (the picture shows "--")', () => {
  const run = { h: 1200, l: 1000 };
  assert.equal(volatilityNow(null, run, 1), null);
  assert.equal(volatilityNow(undefined, run, 1), null);
  assert.equal(volatilityNow(HIST(2, 0, { atr: 0 }), run, 1), null);
  assert.equal(volatilityNow(HIST(2, 0, { atr: NaN }), run, 1), null);
  assert.equal(volatilityNow(HIST(2, 0, { atr: -3 }), run, 1), null);
  assert.equal(volatilityNow(HIST(), null, 1), null);
  assert.equal(volatilityNow(HIST(), {}, 1), null);
  assert.equal(volatilityNow(HIST(), { h: NaN, l: 1000 }, 1), null);
  assert.equal(volatilityNow(HIST(), { h: 1000, l: Infinity }, 1), null);
  assert.equal(volatilityNow(HIST(), { h: 900, l: 1000 }, 1), null, 'a low above the high');
  assert.ok(volatilityNow(HIST(), { h: 1000, l: 1000 }, 1), 'a candle with no range yet is a quiet one, not unknown');
  assert.deepEqual(volatilityNow(HIST(3, 1), run), volatilityNow(HIST(3, 1), run, 1), 'the share defaults to the whole candle');
});

test('engine end to end: a real-looking quiet market, then a sudden candle: the level jumps the moment the range does, before the candle closes', () => {
  const base = series(400, around(0.001, 41), { seed: 10 });
  const hist = volatilityHistory(base);
  const price = last(base).c;
  const quietNow = volatilityNow(hist, { h: price + 0.0008 * price, l: price }, 0.6);
  assert.equal(quietNow.level, hist.level, 'a normal candle in progress: the history\'s level');
  assert.equal(quietNow.spike, false);
  // 2 minutes in (40 % of the candle), 0.8 % wide: five times what a candle that old usually is
  const sudden = volatilityNow(hist, { h: price + 0.008 * price, l: price }, 0.4);
  assert.ok(sudden.level >= 4, `${VOL_LEVELS[sudden.level]}`);
  assert.equal(sudden.trend, 1);
  assert.equal(sudden.spike, true);
  assert.ok(sudden.level >= hist.level);
});
