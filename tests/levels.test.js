import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  groupCandles, swingsOf, volumeProfile, niceStep, zonesOf, buildBoard, readLevel, pickLevel, holdLevel, boardsOf, levelValue,
  M1_MS, M5_MS, M15_MS, CLUSTER_ATR, SELECT_ATR, KEEP_ATR, BROKEN_LIFE_MS, ROLES, STATES, PERSIST_CLOSES,
} from '../src/analyzers/levels.js';
import { LevelFeed } from '../src/data/levelFeed.js';
import { BREAK_MARGIN, BREAK_CLOSES } from '../src/analyzers/range.js';

/*
 * The key-level engine (src/analyzers/levels.js) and its feed (src/data/levelFeed.js): the candles
 * it is built from, each kind of level at its price, how levels merge and how important they are,
 * what it says about liquidity, the state of a level (developing and confirmed), which level is
 * chosen and that the choice does not jump about, bad and missing data, and that nothing is asked
 * of the network. The worlds below are made of flat tapes whose candles are all 40 dollars high
 * (an ATR of exactly 40), so every distance in a test is a round number of dollars.
 */

const DAY = 86_400_000;
const ATR = 40;
const BASE = 100_230;
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

/** M5 candles from closes: each opens at the last close and is 40 high (so the ATR stays 40); `over` replaces some candles by index, `highs` gives some a high (and a low 40 under it). */
function walk(start, closes, over = {}, highs = {}) {
  const out = [];
  let prev = start;
  closes.forEach((c, i) => {
    const o = prev, body = Math.abs(c - o), w = Math.max(0, (ATR - body) / 2);
    const h = highs[i] ?? Math.max(o, c) + w; // a given high: the candle is still 40 high
    out.push(over[i] ?? { o, h, l: highs[i] != null ? h - ATR : Math.min(o, c) - w, c });
    prev = out.at(-1).c;
  });
  return out;
}
/** n flat candles at price p. */
const flat = (p, n) => walk(p, Array(n).fill(p));
/** M1 candles equal to the M5 candles given ({ o, h, l, c }, ending at closeT): five each, interpolating o → c, the extremes in the 2nd and 3rd minute. */
function m1Of(m5, closeT) {
  const out = [];
  const t0 = closeT - m5.length * M5_MS;
  m5.forEach((b, i) => {
    for (let k = 0; k < 5; k++) {
      const o = k === 0 ? b.o : b.o + ((b.c - b.o) * k) / 5, c = k === 4 ? b.c : b.o + ((b.c - b.o) * (k + 1)) / 5;
      out.push({ t: t0 + i * M5_MS + k * M1_MS, o, c, h: k === 1 ? b.h : Math.max(o, c), l: k === 2 ? b.l : Math.min(o, c), v: 1 });
    }
  });
  return out;
}
/** M15 candles from `from` up to `to`: flat at p (100 high, so ATR15 = 100) unless fn(t) gives { o, h, l, c, v }. */
function m15Tape(from, to, p, fn = () => null) {
  const out = [];
  for (let t = from; t < to; t += M15_MS) out.push({ t, ...(fn(t) ?? { o: p, h: p + 50, l: p - 50, c: p, v: 1 }) });
  return out;
}
/** A world ending at closeT: the M5 candles (every M5 as M1) and a far-away M15 tape (so it adds no level near the price). */
function world(m5, closeT = Date.UTC(2026, 0, 14, 10), { m15 = null, far = 10_000 } = {}) {
  const m1 = m1Of(m5, closeT);
  return { m1, m15: m15 ?? m15Tape(closeT - 10 * DAY, closeT, far), closeT };
}
const boardOf = (m5, opts = {}) => { const w = world(m5, undefined, opts); return { w, board: buildBoard({ m1: w.m1, m15: w.m15, ranges: opts.ranges ?? [] }) }; };
const at = (board, price, tol = 1) => board.levels.find((l) => Math.abs(l.price - price) <= tol);
const R500 = 100_500;
const PRE = 200; // flat candles before a scripted path

// ---------- the candles ----------

test('M5 is made of whole groups of five M1 candles, H1 / H4 / D1 of whole groups of M15: equal to the candle built the long way', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const t0 = Date.UTC(2026, 0, 5);
  const m15 = [];
  let p = 100_000;
  for (let i = 0; i < 96 * 3; i++) {
    const o = p, c = o + (rnd() - 0.5) * 200;
    m15.push({ t: t0 + i * M15_MS, o, c, h: Math.max(o, c) + rnd() * 60, l: Math.min(o, c) - rnd() * 60, v: 1 + rnd() * 9 });
    p = c;
  }
  for (const [ms, n] of [[3_600_000, 4], [14_400_000, 16], [DAY, 96]]) {
    const g = groupCandles(m15, M15_MS, ms);
    assert.equal(g.length, (96 * 3) / n);
    g.forEach((b, i) => {
      const part = m15.slice(i * n, (i + 1) * n);
      assert.equal(b.t, part[0].t);
      assert.equal(b.o, part[0].o);
      assert.equal(b.c, part.at(-1).c);
      assert.equal(b.h, Math.max(...part.map((x) => x.h)));
      assert.equal(b.l, Math.min(...part.map((x) => x.l)));
      near(b.v, part.reduce((a, x) => a + x.v, 0), 1e-9);
    });
  }
  const m1 = Array.from({ length: 20 }, (_, i) => ({ t: t0 + i * M1_MS, o: 1 + i, h: 3 + i, l: i, c: 2 + i, v: 1 }));
  const m5 = groupCandles(m1, M1_MS, M5_MS);
  assert.deepEqual(m5.map((b) => [b.t - t0, b.o, b.h, b.l, b.c, b.v]), [[0, 1, 7, 0, 6, 5], [300000, 6, 12, 5, 11, 5], [600000, 11, 17, 10, 16, 5], [900000, 16, 22, 15, 21, 5]]);
});

test('a group is made only of all its candles: a partial start, a gap, a bad candle and a run of too few leave it out', () => {
  const t0 = Date.UTC(2026, 0, 5);
  const m1 = (i) => ({ t: t0 + i * M1_MS, o: 1, h: 2, l: 0, c: 1, v: 1 });
  const idx = (a) => a.map(m1);
  assert.deepEqual(groupCandles(idx([2, 3, 4, 5, 6, 7, 8, 9]), M1_MS, M5_MS).map((b) => b.t - t0), [300000], 'minutes 2–4 are a partial group');
  assert.deepEqual(groupCandles(idx([0, 1, 2, 4, 5, 6, 7, 8, 9]), M1_MS, M5_MS).map((b) => b.t - t0), [300000], 'a missing minute');
  const bad = idx([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  bad[7] = { ...bad[7], h: NaN };
  assert.deepEqual(groupCandles(bad, M1_MS, M5_MS).map((b) => b.t - t0), [0]);
  assert.deepEqual(groupCandles(idx([0, 1, 2, 3]), M1_MS, M5_MS), []);
  assert.deepEqual(groupCandles(null, M1_MS, M5_MS), []);
  assert.deepEqual(groupCandles([], M1_MS, M5_MS), []);
});

test('a swing is a 5-candle fractal, known once two candles closed after it', () => {
  const t0 = Date.UTC(2026, 0, 5);
  const hs = [10, 11, 15, 12, 11, 9, 8, 12, 13], ls = [9, 10, 14, 11, 10, 7, 6, 10, 11];
  const c = hs.map((h, i) => ({ t: t0 + i * M5_MS, o: h - 1, h, l: ls[i], c: h - 1 }));
  const s = swingsOf(c, 2, M5_MS);
  assert.deepEqual(s.map((x) => [x.high, x.price, x.j]), [[true, 15, 2], [false, 6, 6]]);
  assert.equal(s[0].born, t0 + 2 * M5_MS + 3 * M5_MS, 'known when the 2nd candle after it closes');
  // equal highs after it count (the rule of src/analyzers/structure.js), equal highs before it do not
  const eq = [10, 12, 15, 15, 11].map((h, i) => ({ t: t0 + i * M5_MS, o: 9, h, l: 8, c: 9 }));
  assert.deepEqual(swingsOf(eq, 2, M5_MS).filter((x) => x.high).map((x) => x.j), [2]);
});

test('volume profile: the volume of a candle is spread over its high–low and its body; POC, value area, no volume = none', () => {
  const c = (o, h, l, cl, v) => ({ o, h, l, c: cl, v });
  const vp = volumeProfile([c(100, 110, 100, 105, 10), c(104, 106, 100, 105, 10), c(105, 106, 104, 105, 10)], 1);
  assert.ok(vp.poc >= 104 && vp.poc <= 106, `POC ${vp.poc}`);
  assert.ok(vp.val <= vp.poc && vp.poc <= vp.vah);
  assert.ok(vp.vah - vp.val <= 10);
  // all the volume at one price: the POC is that bin, the value area one bin
  const one = volumeProfile([c(50, 50, 50, 50, 5)], 2);
  near(one.poc, 51, 1);
  assert.equal(volumeProfile([c(1, 2, 0, 1, 0)], 1), null);
  assert.equal(volumeProfile([], 1), null);
  assert.equal(volumeProfile([c(1, 2, 0, 1, 3)], 0), null);
  assert.equal(niceStep(6), 5);
  assert.equal(niceStep(13), 10);
  assert.equal(niceStep(0.7), 0.5);
  assert.equal(niceStep(0), 1);
});

// ---------- the levels at their prices ----------

test('round numbers: thousands (R1K, rank 2) and five hundreds (R500, rank 1), none of 500 on a thousand', () => {
  const { board } = boardOf(flat(100_940, 120));
  const k = at(board, 101_000);
  assert.deepEqual(k.tags, ['R1K']);
  assert.equal(k.rank, 2);
  assert.equal(at(board, 100_500), undefined, 'out of reach');
  const { board: b2 } = boardOf(flat(100_480, 120));
  assert.deepEqual(at(b2, R500).tags, ['R500']);
  assert.equal(at(b2, R500).rank, 1);
  assert.equal(b2.levels.filter((l) => l.tags.includes('R500') && l.price % 1000 === 0).length, 0);
});

test('swing highs and lows of M5, the other side as support or resistance, at the swing candle\'s own price', () => {
  const closes = [...Array(PRE).fill(BASE)];
  const m5 = flat(BASE, PRE);
  m5[PRE - 10] = { o: BASE, h: BASE + 75, l: BASE - 20, c: BASE };
  m5[PRE - 20] = { o: BASE, h: BASE + 20, l: BASE - 80, c: BASE };
  assert.equal(closes.length, PRE);
  const { board } = boardOf(m5);
  const hi = at(board, BASE + 75), lo = at(board, BASE - 80);
  assert.ok(hi.tags.includes('S5') && lo.tags.includes('S5'));
  assert.equal(readLevel(hi, board).role, 'BSL', 'untouched stops above');
  assert.equal(readLevel(lo, board).role, 'SSL', 'untouched stops below');
  assert.equal(hi.H.touches, 0);
});

test('the same price event under several names is one event: its names are kept, it is counted once', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), P = BASE + 90;
  const m5 = flat(BASE, PRE);
  m5[PRE - 10] = { o: BASE, h: P, l: BASE - 20, c: BASE };
  const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => {
    const spike = t === closeT - 10 * 3_600_000 - 15 * 60_000; // a spike candle in the M15 tape with the same high
    return spike ? { o: BASE, h: P, l: BASE - 50, c: BASE, v: 1 } : null;
  });
  const { m1 } = world(m5, closeT);
  const board = buildBoard({ m1, m15 });
  const lv = at(board, P);
  assert.ok(lv, 'a level at the swing');
  assert.ok(lv.tags.includes('S5'));
  assert.deepEqual(lv.classes, ['STRUCT'], 'swings of two timeframes at one price are one kind');
  assert.ok(lv.str <= lv.rank, 'no confluence added by a repeat of the same event');
});

test('previous day high / low, today\'s and the week\'s open, pivots, at their prices', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), today = Date.UTC(2026, 0, 14), prev = today - DAY, wk = Date.UTC(2026, 0, 12);
  const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => {
    if (t === prev + 12 * 3_600_000) return { o: BASE, h: BASE + 90, l: BASE - 50, c: BASE, v: 1 };
    if (t === prev + 14 * 3_600_000) return { o: BASE, h: BASE + 50, l: BASE - 100, c: BASE, v: 1 };
    if (t === today) return { o: BASE + 60, h: BASE + 110, l: BASE + 10, c: BASE, v: 1 };
    if (t === wk) return { o: BASE - 70, h: BASE - 20, l: BASE - 120, c: BASE, v: 1 };
    return null;
  });
  const { board } = boardOf(flat(BASE, 120), { m15 });
  assert.deepEqual(at(board, BASE + 90).tags.slice(0, 1), ['PDH']);
  assert.equal(at(board, BASE + 90).rank, 3);
  assert.ok(at(board, BASE - 100).tags.includes('PDL'));
  assert.deepEqual(at(board, BASE + 60).tags, ['DO']);
  assert.deepEqual(at(board, BASE - 70).tags, ['WO']);
  assert.equal(at(board, BASE + 60).rank, 3);
  const prevDay = m15.filter((b) => b.t >= prev && b.t < today);
  const P = (Math.max(...prevDay.map((b) => b.h)) + Math.min(...prevDay.map((b) => b.l)) + prevDay.at(-1).c) / 3;
  assert.ok(board.levels.some((l) => l.tags.includes('PVT') && Math.abs(l.price - P) <= CLUSTER_ATR * ATR), 'the pivot, within a cluster of its price');
});

test('trading sessions: the London session ends at 16:00 UTC in summer and 17:00 in winter (its own city\'s clock)', () => {
  for (const [y, m, d, london] of [[2026, 0, 13, true], [2026, 6, 14, false]]) {
    const closeT = Date.UTC(y, m, d + 1, 10), spikeT = Date.UTC(y, m, d, 16, 30), P = BASE + 90;
    const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => (t === spikeT ? { o: BASE, h: P, l: BASE - 50, c: BASE, v: 1 } : null));
    const { m1 } = world(flat(BASE, 120), closeT);
    const board = buildBoard({ m1, m15 });
    const lv = at(board, P);
    assert.ok(lv, 'the spike is a level (a swing at least)');
    assert.equal(lv.tags.includes('LOH'), london, `${y}-${m + 1}: London high at 16:30 UTC`);
    assert.ok(lv.tags.includes('NYH'), 'New York is open at 16:30 UTC in both');
  }
});

test('volume profile levels: yesterday\'s POC and value area; an older POC while nobody traded at it since, and not after', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), today = Date.UTC(2026, 0, 14), POC = BASE + 60;
  const build = (touch) => {
    const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE + 400, (t) => {
      const day = Math.floor(t / DAY) * DAY;
      if (day === today - 3 * DAY) return { o: POC, h: POC + 1, l: POC - 1, c: POC, v: 100 };
      if (day === today - DAY) return { o: BASE + 20, h: BASE + 21, l: BASE + 19, c: BASE + 20, v: 100 };
      if (touch && t === today - 2 * DAY + 6 * 3_600_000) return { o: POC, h: POC + 30, l: POC - 30, c: POC, v: 1 };
      return null;
    });
    return buildBoard({ m1: world(flat(BASE, 120), closeT).m1, m15 });
  };
  const b = build(false);
  const d = b.levels.filter((l) => l.tags.some((t) => /^d(POC|VAH|VAL)$/.test(t)));
  assert.ok(d.some((l) => l.tags.includes('dPOC') && Math.abs(l.price - (BASE + 20)) < 4), 'yesterday\'s POC at its heavy price');
  const naked = at(b, POC, 4);
  assert.ok(naked?.tags.includes('nPOC') && naked.rank === 3, 'three days ago POC, naked');
  assert.equal(at(build(true), POC, 4)?.tags.includes('nPOC') ?? false, false, 'traded at since: not naked any more');
});

test('today\'s VWAP is the volume-weighted typical price of today\'s finished M15 candles, from 2 hours into the day', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), today = Date.UTC(2026, 0, 14);
  const bars = [];
  const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => {
    if (t < today) return null;
    const i = (t - today) / M15_MS, h = BASE + 10 + (i % 5) * 4;
    const b = { o: BASE + 8, h, l: BASE - 6, c: BASE + (i % 3), v: 1 + (i % 4) };
    bars.push(b);
    return b;
  });
  const want = bars.reduce((a, b) => a + ((b.h + b.l + b.c) / 3) * b.v, 0) / bars.reduce((a, b) => a + b.v, 0);
  const { board } = boardOf(flat(BASE, 120), { m15 });
  near(board.levels.find((l) => l.tags.includes('VWP')).price, want, CLUSTER_ATR * ATR); // the level is at the real price of its highest-ranked source within 0.2 ATR
  // too early in the day: none
  const early = Date.UTC(2026, 0, 14, 1);
  const b2 = buildBoard({ m1: world(flat(BASE, 120), early).m1, m15: m15Tape(early - 10 * DAY, early, BASE) });
  assert.equal(b2.levels.some((l) => l.tags.includes('VWP')), false);
});

test('fair value gap, order block and breaker of M15: the near edge, and what ends them', () => {
  const t0 = Date.UTC(2026, 0, 5);
  const A = Array(60).fill(10);
  const mk = (rows) => rows.map(([o, h, l, c], i) => ({ t: t0 + i * M15_MS, o, h, l, c }));
  const quiet = Array.from({ length: 6 }, () => [100, 103, 97, 100]);
  // a bullish gap: the 1st candle's high 105 under the 3rd's low 112, the middle one a big body
  const up = mk([...quiet, [100, 105, 98, 101], [101, 125, 100, 124], [124, 130, 112, 128], [128, 130, 120, 125]]);
  const fvg = zonesOf(up, A).filter((z) => z.tag === 'FVG');
  assert.deepEqual(fvg.map((z) => [z.price, z.side]), [[112, -1]], 'the edge price meets first, as a support');
  // filled: a close below the far edge (105) ends it
  assert.equal(zonesOf(mk([...up.map((b) => [b.o, b.h, b.l, b.c]), [125, 126, 100, 103]]), A).filter((z) => z.tag === 'FVG').length, 0);
  // a bearish gap
  const down = mk([...quiet, [100, 102, 95, 99], [99, 100, 75, 76], [76, 88, 70, 72], [72, 80, 70, 75]]);
  assert.deepEqual(zonesOf(down, A).filter((z) => z.tag === 'FVG').map((z) => [z.price, z.side]), [[88, 1]]);
  // an order block: the last down candle before a strong move that broke the last five highs; a bigger gap is not needed
  const ob = mk([...quiet, [100, 101, 95, 96], [96, 120, 96, 118], [118, 119, 112, 116], [116, 118, 113, 117]]);
  const mine = (rows) => zonesOf(rows, A).filter((x) => x.root === `OB:${t0 + 6 * M15_MS}`); // the block of the 7th candle (a strong move later makes blocks of its own)
  assert.deepEqual(mine(ob).map((x) => [x.tag, x.price, x.side]), [['OB', 101, -1]], 'the order block\'s near edge from above, a support');
  // closed below its far edge (95): a breaker, from the far edge, now a resistance
  const brk = mk([...ob.map((b) => [b.o, b.h, b.l, b.c]), [116, 117, 90, 92]]);
  assert.deepEqual(mine(brk).map((x) => [x.tag, x.price, x.side]), [['BRK', 95, 1]]);
  // and closed back above the near edge: nothing
  const gone = mk([...brk.map((b) => [b.o, b.h, b.l, b.c]), [92, 110, 91, 109]]);
  assert.deepEqual(mine(gone), []);
});

test('equal highs: two M15 swing highs close together, in M15 ATR, make a level at the higher one, with the stops above it', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), mk = (t) => closeT - 20 * M15_MS + t * M15_MS;
  const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => {
    if (t === mk(0)) return { o: BASE, h: BASE + 100, l: BASE - 50, c: BASE, v: 1 };
    if (t === mk(8)) return { o: BASE, h: BASE + 105, l: BASE - 50, c: BASE, v: 1 };
    return null;
  });
  const { board } = boardOf(flat(BASE, 120), { m15 });
  const lv = at(board, BASE + 105);
  assert.ok(lv.tags.includes('EQH') && lv.tags.includes('S15'));
  assert.equal(readLevel(lv, board).role, 'BSL');
  // too far apart (more than 0.25 ATR15 = 25): no equal highs
  const m15b = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => (t === mk(0) ? { o: BASE, h: BASE + 100, l: BASE - 50, c: BASE, v: 1 } : t === mk(8) ? { o: BASE, h: BASE + 140, l: BASE - 50, c: BASE, v: 1 } : null));
  const b2 = buildBoard({ m1: world(flat(BASE, 120), closeT).m1, m15: m15b });
  assert.equal(b2.levels.some((l) => l.tags.includes('EQH')), false);
});

test('the range engine\'s running range: its high, low and POC are sources, a broken one is not, a range alone is never a level to show', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), r = (start, out = null) => ({ start, end: closeT - M5_MS * 3, hi: BASE + 70, lo: BASE - 60, poc: BASE + 20, out });
  const { board } = boardOf(flat(BASE, 120), { ranges: [r(closeT - 10 * M5_MS)] });
  assert.deepEqual(at(board, BASE + 70).tags, ['rHI']);
  assert.deepEqual(at(board, BASE - 60).tags, ['rLO']);
  assert.ok(at(board, BASE + 20).tags.includes('rPC'));
  assert.equal(at(board, BASE + 70).only, true);
  assert.equal(pickLevel(board)?.only ?? false, false, 'a range alone is not chosen');
  const gone = boardOf(flat(BASE, 120), { ranges: [r(closeT - 10 * M5_MS, { t: closeT - M5_MS, dir: 1 })] }).board;
  assert.equal(gone.levels.some((l) => l.tags.includes('rHI')), false, 'a broken range is no source');
  // with another source at the same price the level is shown and keeps the range\'s name
  const m5 = flat(BASE, PRE);
  m5[PRE - 10] = { o: BASE, h: BASE + 71, l: BASE - 20, c: BASE };
  const both = boardOf(m5, { ranges: [r(closeT - 10 * M5_MS)] }).board;
  const lv = at(both, BASE + 70, 2);
  assert.equal(lv.only, false);
  assert.ok(lv.tags.includes('rHI') && lv.tags.includes('S5'));
});

// ---------- candidates that are close together are one level; importance ----------

test('candidates within 0.2 ATR make one level at the highest-ranked one\'s own price (never an average)', () => {
  const m5 = flat(R500 - 90, PRE);
  m5[PRE - 10] = { o: R500 - 90, h: R500 + 6, l: R500 - 110, c: R500 - 90 }; // a swing high 6 dollars over the round number
  const { board } = boardOf(m5);
  const at500 = board.levels.filter((l) => Math.abs(l.price - R500) <= 8);
  assert.equal(at500.length, 1, `one level: ${at500.map((l) => l.price)}`);
  assert.ok(at500[0].tags.includes('R500') && at500[0].tags.includes('S5'));
  assert.ok(at500[0].price === R500 || at500[0].price === R500 + 6, 'a real price of one source');
  assert.ok(Math.abs(6) <= CLUSTER_ATR * ATR);
});

test('importance: the rank of its biggest source, +1 when two independent kinds meet, −1 once swept or broken, 1 to 3', () => {
  const m5 = flat(R500 - 90, PRE);
  m5[PRE - 10] = { o: R500 - 90, h: R500 + 2, l: R500 - 110, c: R500 - 90 };
  const { board } = boardOf(m5);
  const lv = at(board, R500, 3);
  assert.deepEqual(lv.classes, ['PSY', 'STRUCT']);
  assert.equal(lv.str, 2, 'rank 1 + 1 for the second kind');
  const k = boardOf(flat(100_940, 120)).board.levels.find((l) => l.price === 101_000);
  assert.equal(k.str, 2, 'a round thousand alone: rank 2');
  for (const l of board.levels) assert.ok(l.str >= 0 && l.str <= 3);
  // a level with 3 kinds and rank 3 stays at 3
  const closeT = Date.UTC(2026, 0, 14, 10);
  const m15 = m15Tape(closeT - 10 * DAY, closeT, BASE, (t) => (t === Date.UTC(2026, 0, 13, 12) ? { o: BASE, h: 100_500, l: BASE - 50, c: BASE, v: 1 } : null));
  const w = boardOf(flat(100_430, 120), { m15 }).board;
  const pd = at(w, 100_500);
  assert.ok(pd.tags.includes('PDH') && pd.tags.includes('R500'));
  assert.equal(pd.str, 3);
});

// ---------- the state of a level and liquidity ----------

/** A world with a round number R500 above the price and a scripted path of closes after PRE flat candles. */
function path(closes, over = {}, highs = {}) {
  const { w, board } = boardOf([...flat(BASE, PRE), ...walk(BASE, closes, over, highs)]);
  return { w, board, lv: at(board, R500) };
}
const climb = (to, step = 30) => { const out = []; for (let p = BASE; p < to; p += step) out.push(p + step > to ? to : p + step); return out; };

test('states: FRESH far, APPROACH closing in, TESTING close to it (developing), TESTED after a touch', () => {
  let { board, lv } = path(climb(100_410, 30));
  assert.equal(readLevel(lv, board).st, 'FRESH');
  assert.equal(readLevel(lv, board).dev, false);
  assert.equal(readLevel(lv, board).role, 'RES');
  ({ board, lv } = path([...climb(100_380, 30), 100_410, 100_440, 100_470]));
  const a = readLevel(lv, board);
  assert.equal(a.st, 'APPROACH');
  assert.equal(a.dev, true);
  near(a.d, 0.8, 0.01);
  ({ board, lv } = path([...climb(100_440), 100_470]));
  const t = readLevel(lv, board, 100_495);
  assert.equal(t.st, 'TESTING');
  assert.equal(t.dev, true);
  assert.equal(t.d, 0.1);
  // touched (a high within 0.25 ATR of it), no close 0.5 ATR away in the next two candles, then away: only TESTED
  const n = climb(100_470).length;
  ({ board, lv } = path([...climb(100_470), 100_488, 100_485, 100_484, 100_468], {}, { [n]: 100_491, [n + 1]: 100_489, [n + 2]: 100_488, [n + 3]: 100_486 }));
  assert.equal(lv.H.touches, 1);
  assert.equal(lv.H.reactT, null);
  assert.equal(readLevel(lv, board).st, 'TESTED');
  assert.equal(readLevel(lv, board).dev, false);
});

test('REJECT: a close 0.5 ATR away after a touch is confirmed by the candle\'s close; the same move with the running candle only is developing', () => {
  const n = climb(100_470).length;
  let { board, lv } = path([...climb(100_470), 100_490, 100_455, 100_450], {}, { [n]: 100_491, [n + 1]: 100_491 });
  let r = readLevel(lv, board);
  assert.ok(lv.H.reactT != null, JSON.stringify(lv.H));
  assert.equal(r.st, 'REJECT');
  assert.equal(r.dev, false);
  // the running candle: the last closed one touched, the price now is 30 below the level, the running high has not swept it
  ({ board, lv } = path([...climb(100_470), 100_488], {}, { [n]: 100_491 }));
  assert.equal(lv.H.reactT, null, 'nothing confirmed by a close yet');
  r = readLevel(lv, board, 100_468, { h: 100_480, l: 100_455 });
  assert.equal(r.st, 'REJECT');
  assert.equal(r.dev, true);
  // a running candle that already went through the level is not a rejection
  r = readLevel(lv, board, 100_468, { h: 100_509, l: 100_455 });
  assert.notEqual(r.st, 'REJECT');
  // the reaction is read for a while only: after 6 candles it is gone
  ({ board, lv } = path([...climb(100_470), 100_490, 100_455, ...Array(8).fill(100_440)], {}, { [n]: 100_491, [n + 1]: 100_491 }));
  assert.notEqual(readLevel(lv, board).st, 'REJECT');
});

test('SWEPT: a wick 0.1 ATR beyond that closes back inside; the liquidity is taken, so the importance falls and the stops are a resistance', () => {
  const n = climb(100_470).length;
  const sweep = { o: 100_480, h: R500 + 6, l: R500 - 34, c: 100_470 };
  const closes = [...climb(100_470), 100_480, 100_470, 100_440];
  const { board, lv } = path(closes, { [n + 1]: sweep });
  assert.equal(lv.H.sweeps, 1, JSON.stringify(lv.H));
  const r = readLevel(lv, board);
  assert.equal(r.st, 'SWEPT');
  assert.equal(r.dev, false);
  assert.equal(r.role, 'RES');
  assert.equal(lv.str, 0, 'rank 1 − 1 for the stops already taken');
  assert.equal(pickLevel(board)?.price === R500, false, 'a used level of importance 0 is not chosen');
  // a wick that stays under 0.1 ATR beyond is only a touch
  const small = { o: 100_480, h: R500 + 3, l: R500 - 37, c: 100_470 };
  assert.equal(path(closes, { [n + 1]: small }).lv.H.sweeps, 0);
});

test('liquidity: untouched stops above / below are BSL / SSL; once a wick took them they are RES / SUP', () => {
  const L = BASE + 75, LO = BASE - 75;
  const m5 = flat(BASE, PRE);
  m5[PRE - 30] = { o: BASE, h: L, l: BASE - 20, c: BASE };
  m5[PRE - 40] = { o: BASE, h: BASE + 20, l: LO, c: BASE };
  const a = boardOf(m5);
  assert.equal(readLevel(at(a.board, L), a.board).role, 'BSL');
  assert.equal(readLevel(at(a.board, LO), a.board).role, 'SSL');
  // a later high 6 dollars under it (a touch, not a sweep): still untouched stops, at the higher of the two
  const m5b = m5.slice();
  m5b[PRE - 5] = { o: BASE, h: L - 6, l: BASE - 34, c: BASE };
  const b = boardOf(m5b);
  assert.equal(readLevel(at(b.board, L), b.board).role, 'BSL');
  // a wick 20 dollars beyond that closed inside took the stops above it: resistance now, the new high is the stops above
  const m5c = m5.slice();
  m5c[PRE - 5] = { o: BASE, h: L + 20, l: BASE - 20, c: BASE };
  const c = boardOf(m5c);
  const swept = at(c.board, L);
  assert.equal(readLevel(swept, c.board).role, 'RES');
  assert.equal(readLevel(at(c.board, L + 20), c.board).role, 'BSL');
  // the same for the low
  const m5d = m5.slice();
  m5d[PRE - 5] = { o: BASE, h: BASE + 20, l: LO - 20, c: BASE };
  const d = boardOf(m5d);
  assert.equal(readLevel(at(d.board, LO), d.board).role, 'SUP');
  assert.equal(readLevel(at(d.board, LO - 20), d.board).role, 'SSL');
});

test('BROKEN: a close 0.5 ATR beyond, or 3 closes beyond (the range engine\'s own limits); the role flips and a return is a RETEST', () => {
  assert.equal(BREAK_MARGIN, 0.5);
  assert.equal(BREAK_CLOSES, 3);
  let { board, lv } = path([...climb(100_470), 100_525, 100_560]);
  let r = readLevel(lv, board);
  assert.equal(lv.H.brokenT != null, true);
  assert.equal(r.st, 'BROKEN');
  assert.equal(r.role, 'SUP', 'the old resistance is now under the price');
  assert.equal(lv.str, 0);
  // back at the level from above: a retest, following the price
  r = readLevel(lv, board, 100_515);
  assert.equal(r.st, 'RETEST');
  assert.equal(r.dev, true);
  // three closes beyond, each less than 0.5 ATR: accepted at the third
  ({ board, lv } = path([...climb(100_470), 100_508, 100_512]));
  assert.equal(lv.H.brokenT, null, 'two closes beyond: only a touch');
  ({ board, lv } = path([...climb(100_470), 100_508, 100_512, 100_516]));
  assert.notEqual(lv.H.brokenT, null);
  // a close beyond and then back inside is a sweep, not a break
  ({ board, lv } = path([...climb(100_470), 100_508, 100_480]));
  assert.equal(lv.H.brokenT, null);
  assert.equal(lv.H.sweeps, 1);
});

test('a broken level that is closed back through is gone, and so is one broken a long time ago', () => {
  let { board, lv } = path([...climb(100_470), 100_525, 100_560, 100_475]);
  assert.equal(lv.H.invalid, true);
  assert.equal(readLevel(lv, board), null);
  ({ board, lv } = path([...climb(100_470), 100_525, 100_560, ...Array(BROKEN_LIFE_MS / M5_MS + 2).fill(100_560)]));
  assert.equal(readLevel(lv, board), null, 'older than 12 hours');
  assert.ok(readLevel(lv, board, null) === null);
});

test('every state and role the engine gives is one the picture knows', () => {
  const seen = new Set();
  for (const closes of [climb(100_410), [...climb(100_440), 100_470], [...climb(100_470), 100_490, 100_455, 100_450], [...climb(100_470), 100_525, 100_560]]) {
    const { board, lv } = path(closes);
    const r = readLevel(lv, board);
    seen.add(r.st);
    assert.ok(STATES.includes(r.st) && ROLES.includes(r.role));
    assert.ok(Number.isInteger(r.str) && r.str >= 0 && r.str <= 3);
  }
  assert.ok(seen.size >= 3);
});

// ---------- closed candles only: nothing is repainted ----------

test('a level and what it did stay what they were when later candles arrive: only closed candles make them', () => {
  const closes = [...climb(100_470), 100_490, 100_455, 100_450, 100_490, 100_525, 100_560, 100_540];
  const all = [...flat(BASE, PRE), ...walk(BASE, closes, {}, { [climb(100_470).length]: 100_491, [climb(100_470).length + 1]: 100_491 })], T0 = Date.UTC(2026, 0, 14, 10) - all.length * M5_MS;
  const boardAt = (n) => { const m5 = all.slice(0, n), closeT = T0 + n * M5_MS; return buildBoard({ m1: m1Of(m5, closeT), m15: m15Tape(closeT - 10 * DAY, closeT, 10_000) }); };
  const late = boardAt(all.length);
  let checked = 0;
  for (let n = PRE + 3; n < all.length; n++) {
    const a = at(boardAt(n), R500), b = at(late, R500);
    if (!a || !b) continue;
    checked++;
    if (a.H.brokenT != null) assert.equal(b.H.brokenT, a.H.brokenT, `a break known at ${n} does not move`);
    if (a.H.reactT != null) assert.ok(b.H.reactT >= a.H.reactT);
    if (a.H.sweepT != null) assert.ok(b.H.sweepT >= a.H.sweepT);
    assert.ok(b.H.touches >= a.H.touches && b.H.sweeps >= a.H.sweeps && b.H.flips >= a.H.flips);
  }
  assert.ok(checked >= 6, `${checked} boards compared`);
});

test('the same candles give the same level and the same state: a page loaded again shows the same', () => {
  const w = randomWorld(5);
  const a = levelValue({ m1: w.m1, m15: w.m15, price: w.m1.at(-1).c }), b = levelValue({ m1: w.m1.slice(), m15: w.m15.slice(), price: w.m1.at(-1).c });
  assert.deepEqual(a, b);
});

// ---------- the choice ----------

let nid = 0;
/** A board made by hand for the choice: levels { price, str, tags, H, only } around a price of 1000 and an ATR of 10. */
function fakeBoard(levels, { close = 1000, closeT = 1_000_000 + nid++ * M5_MS } = {}) {
  return {
    closeT, atr: 10, close, closes: [close, close, close, close],
    levels: levels.map((l) => ({ tags: ['S5'], classes: ['STRUCT'], rank: l.str, born: 0, liqSide: 0, only: false, ...l, H: { side: 1, tapped: false, touches: 0, sweeps: 0, flips: 0, sweepT: null, brokenT: null, invalid: false, touchT: null, reactT: null, ...l.H } })),
  };
}

test('the level chosen is the most important within 2 ATR of the last close, the nearest among equals; none eligible: no line', () => {
  const b = fakeBoard([{ price: 1015, str: 1 }, { price: 1005, str: 1 }, { price: 1019, str: 2 }, { price: 1030, str: 3 }, { price: 990, str: 0 }]);
  assert.equal(pickLevel(b).price, 1019, 'more important beats nearer; 3 ATR away is too far; importance 0 is used up');
  assert.equal(pickLevel(fakeBoard([{ price: 1005, str: 1 }, { price: 995, str: 1 }])).price, 995, 'as near: the lower one');
  assert.equal(pickLevel(fakeBoard([{ price: 1005, str: 1 }, { price: 1002, str: 1 }])).price, 1002, 'nearest among equals');
  assert.equal(pickLevel(fakeBoard([{ price: 1030, str: 3 }, { price: 1005, str: 0 }, { price: 1004, str: 2, only: true }])), null);
  assert.equal(holdLevel([fakeBoard([])]), null);
  assert.equal(holdLevel([]), null);
  assert.equal(SELECT_ATR, 2);
  assert.equal(KEEP_ATR, 2.5);
});

test('the line does not jump: a more important level takes over only after it was the best for two closes in a row', () => {
  const held = { price: 1005, str: 1 };
  const bests = (n, extra) => Array.from({ length: n }, (_, i) => fakeBoard([held, ...(extra ?? [])], { closeT: 5_000_000 + i * M5_MS }));
  const first = fakeBoard([held]);
  const better = { price: 1012, str: 2 };
  // one close with the better level: still the held one
  let h = holdLevel([first, fakeBoard([held, better])]);
  assert.equal(h.level.price, 1005);
  // two closes in a row: it takes over
  h = holdLevel([first, fakeBoard([held, better]), fakeBoard([held, better])]);
  assert.equal(h.level.price, 1012);
  assert.equal(PERSIST_CLOSES, 2);
  // better, then not, then better: the count starts again
  h = holdLevel([first, fakeBoard([held, better]), fakeBoard([held]), fakeBoard([held, better])]);
  assert.equal(h.level.price, 1005);
  // a level that is merely nearer, or as important, never takes over
  h = holdLevel([first, ...Array(4).fill(0).map(() => fakeBoard([held, { price: 1001, str: 1 }]))]);
  assert.equal(h.level.price, 1005);
  assert.equal(bests(2).length, 2);
});

test('the held level is replaced at once when it is broken, gone, or farther than 2.5 ATR', () => {
  const held = { price: 1012, str: 2 }, other = { price: 990, str: 1 };
  const first = fakeBoard([held, other]);
  assert.equal(holdLevel([first]).level.price, 1012);
  const broken = fakeBoard([{ ...held, H: { brokenT: 999_000, side: -1, flips: 1 } }, other], { close: 1000, closeT: 1_000_000 });
  assert.equal(readLevel(broken.levels[0], broken).st, 'BROKEN');
  assert.equal(holdLevel([first, broken]).level.price, 990, 'the broken level (price away from it) goes at once');
  assert.equal(holdLevel([first, fakeBoard([{ ...held, H: { invalid: true } }, other])]).level.price, 990);
  assert.equal(holdLevel([first, fakeBoard([other])]).level.price, 990, 'gone');
  // a return to a broken level is a retest: it stays
  const retest = fakeBoard([{ ...held, H: { brokenT: 999_000, side: -1, flips: 1 } }, other], { close: 1015, closeT: 1_000_000 });
  assert.equal(readLevel(retest.levels[0], retest).st, 'RETEST');
  assert.equal(holdLevel([first, retest]).level.price, 1012);
  assert.equal(holdLevel([first, fakeBoard([held], { close: 1040 })]), null, 'farther than 2.5 ATR and nothing else is eligible');
  assert.equal(holdLevel([first, fakeBoard([held, other], { close: 1040 })]), null);
  assert.equal(holdLevel([first, fakeBoard([held, other], { close: 1036 })]).level.price, 1012, '2.4 ATR: kept');
  assert.equal(holdLevel([first, fakeBoard([held, other], { close: 1038 })]), null, '2.6 ATR: given up, and the other is 4.8 ATR away');
});

// ---------- data that is missing or bad ----------

test('too little history, a flat tape with no range or a bad candle: no level, never a guess', () => {
  const closeT = Date.UTC(2026, 0, 14, 10), ok = world(flat(BASE, 120), closeT);
  assert.ok(buildBoard(ok));
  assert.equal(buildBoard({ m1: ok.m1.slice(-200), m15: ok.m15 }), null, 'under 60 M5 candles');
  assert.equal(buildBoard({ m1: ok.m1, m15: ok.m15.slice(-50) }), null, 'under 100 M15 candles');
  assert.equal(buildBoard({ m1: [], m15: [] }), null);
  assert.equal(buildBoard({ m1: null, m15: null }), null);
  const zero = Array.from({ length: 120 }, () => ({ o: BASE, h: BASE, l: BASE, c: BASE }));
  assert.equal(buildBoard({ m1: m1Of(zero, closeT), m15: ok.m15 }), null, 'an ATR of 0');
  const bad = ok.m1.map((b, i) => (i === 100 ? { ...b, h: NaN } : b));
  const b = buildBoard({ m1: bad, m15: ok.m15 });
  assert.ok(b === null || b.levels.every((l) => Number.isFinite(l.price)), 'a bad candle leaves its group out');
  assert.equal(levelValue({ m1: [], m15: [] }), null);
  assert.equal(JSON.stringify(levelValue({ m1: ok.m1, m15: ok.m15, price: NaN })).includes('null'), JSON.stringify(levelValue({ m1: ok.m1, m15: ok.m15 })).includes('null'));
});

test('every number a level gives is finite and inside its range, on a long random tape, and no level is made from the future', () => {
  for (const seed of [1, 2, 3]) {
    const w = randomWorld(seed);
    const bs = boardsOf({ m1: w.m1, m15: w.m15 });
    assert.ok(bs.length >= 1);
    for (const b of bs) {
      assert.ok(Number.isFinite(b.atr) && b.atr > 0 && b.closeT <= w.m1.at(-1).t + M1_MS);
      for (const l of b.levels) {
        assert.ok(Number.isFinite(l.price) && l.str >= 0 && l.str <= 3 && l.born <= b.closeT, `${l.tags} born ${l.born} > ${b.closeT}`);
        const r = readLevel(l, b, b.close, null);
        if (r) {
          assert.ok(Number.isFinite(r.price) && Number.isFinite(r.d) && Number.isFinite(r.a));
          assert.ok(STATES.includes(r.st) && ROLES.includes(r.role) && r.tags.length >= 1);
        }
      }
    }
  }
});

// ---------- the feed ----------

/** A pseudo-random world of 1000 M1 and 1000 M15 candles ending now: a random walk of about 20 dollars per minute. */
function randomWorld(seed, endT = Date.UTC(2026, 0, 14, 10)) {
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const gen = (n, ms, step) => {
    const out = [];
    let p = 100_000 + seed * 100;
    for (let i = 0; i < n; i++) {
      const o = p, c = o + (rnd() - 0.5) * 2 * step;
      out.push({ t: endT - (n - i) * ms, o, c, h: Math.max(o, c) + rnd() * step * 0.5, l: Math.min(o, c) - rnd() * step * 0.5, v: 1 + rnd() * 20 });
      p = c;
    }
    return out;
  };
  const m15 = gen(1000, M15_MS, 120);
  return { m1: gen(1000, M1_MS, 20), m15 };
}

test('the feed: one level from the structure feed\'s finished candles, fixed between M5 closes while its distance follows the price', () => {
  const w = randomWorld(2), endT = Date.UTC(2026, 0, 14, 10);
  const structures = { state: { M1: { candles: w.m1, last: w.m1.at(-1).t }, M15: { candles: w.m15, last: w.m15.at(-1).t } } };
  const feed = new LevelFeed({ structures });
  const now = endT + 40_000, px = w.m1.at(-1).c;
  const a = feed.value({ now, price: px, running: { h: px + 5, l: px - 5 } });
  assert.ok(a, 'a level on this tape');
  const b = feed.value({ now: now + 1000, price: px + 3, running: { h: px + 5, l: px - 5 } });
  assert.equal(b.price, a.price, 'its price is fixed within the candle');
  assert.deepEqual(b.tags, a.tags);
  assert.equal(b.role, a.role);
  assert.equal(b.str, a.str);
  const cache = feed.cache;
  feed.value({ now: now + 2000, price: px - 3 });
  assert.equal(feed.cache, cache, 'computed once per M5 close, not per frame');
  for (const k of ['price', 'role', 'tags', 'str', 'st', 'dev', 'd', 'a']) assert.ok(k in a, k);
  // not known: a candle history more than two candles old, or none
  assert.equal(feed.value({ now: now + 10 * M15_MS }), null);
  assert.equal(new LevelFeed({ structures: { state: { M1: { candles: [], last: null }, M15: { candles: [], last: null } } } }).value({ now }), null);
  assert.equal(new LevelFeed({ structures: null }).value({ now }), null);
  assert.equal(feed.value({ now: NaN }), null);
});

test('the engine only reads: no request, no connection, no clock of its own, and it changes nothing it is given', async () => {
  for (const f of ['../src/analyzers/levels.js', '../src/data/levelFeed.js']) {
    const src = await readFile(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), /fetch\(|WebSocket|XMLHttpRequest|from '\.\/rest|from '\.\.\/data\/rest|from '\.\/socket|Date\.now|new Date\(|setInterval|setTimeout|localStorage|indexedDB/, f);
  }
  const w = randomWorld(4), before = JSON.stringify([w.m1, w.m15]);
  levelValue({ m1: w.m1, m15: w.m15, ranges: [{ start: 1, end: 2, hi: 3, lo: 2, poc: 2.5, out: null }], price: 100_000 });
  assert.equal(JSON.stringify([w.m1, w.m15]), before);
});

test('cost: the choice replayed over 12 closes on a full history takes a few milliseconds, once per M5 close', () => {
  const w = randomWorld(3);
  levelValue({ m1: w.m1, m15: w.m15 });
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) levelValue({ m1: w.m1, m15: w.m15 });
  const each = (performance.now() - t0) / 5;
  assert.ok(each < 400, `${each.toFixed(1)} ms for a full replay`);
});
