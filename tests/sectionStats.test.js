import test from 'node:test';
import assert from 'node:assert/strict';
import {
  leanOf, flipRate, persistenceCounts, noiseSums, noiseRatio, spearman, fitLogistic, incrementalSkill, suggestWeights,
} from '../tools/sectionStats.js';
import { measure } from '../tools/measure-sections.mjs';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';

test('flip rate counts bull ↔ bear switches only (even passes through)', () => {
  // 60 samples, 10 s apart = 10 minutes
  const s = [...Array(20).fill(80), ...Array(20).fill(50), ...Array(20).fill(20)];
  assert.equal(flipRate(s, 10), 1); // bull → even → bear = one switch
  assert.equal(flipRate([...Array(30).fill(80), ...Array(30).fill(50)], 10), 0);
  assert.equal(flipRate(Array.from({ length: 60 }, (_, i) => (i % 2 ? 80 : 20)), 10), 59);
  assert.equal(flipRate([null, null], 10), null);
  assert.equal(leanOf(55), 'bull');
  assert.equal(leanOf(46), 'even');
  assert.equal(leanOf(null), null);
});

test('persistence and noise: a still series vs a flipping one', () => {
  const still = Array(100).fill(80);
  const flip = Array.from({ length: 100 }, (_, i) => (i % 2 ? 80 : 20));
  assert.deepEqual(persistenceCounts(still, 10), { same: 90, total: 90 });
  assert.equal(persistenceCounts(flip, 1).same, 0);
  assert.equal(noiseRatio(noiseSums(still, 1)), null); // no variance at all
  const trend = Array.from({ length: 100 }, (_, i) => i);
  assert.ok(noiseRatio(noiseSums(trend, 1)) < 0.01);
  assert.ok(noiseRatio(noiseSums(flip, 1)) > 1.5);
});

test('spearman: monotonic = ±1, ties and missing values handled', () => {
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [9, 7, 5, 1]), -1);
  assert.equal(spearman([1, 2, null, 4, 5], [1, 2, 3, 4, 5]), 1);
  assert.equal(spearman([1, 2], [1, 2]), null);
});

test('logistic fit recovers a known slope; incremental skill finds real information', () => {
  // deterministic pseudo-random numbers
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rows = Array.from({ length: 2000 }, () => {
    const z = rnd() * 2 - 1, x = rnd() * 2 - 1;
    const p = 1 / (1 + Math.exp(-(1.5 * z + 2 * x)));
    return { z, x, y: rnd() < p ? 1 : 0 };
  });
  const w = fitLogistic(rows.map((r) => [r.z, r.x]), rows.map((r) => r.y));
  assert.ok(Math.abs(w[1] - 1.5) < 0.4 && Math.abs(w[2] - 2) < 0.4, String(w));
  assert.ok(incrementalSkill(rows).gain > 0.02);
  // a feature with no information adds (almost) nothing
  const noise = rows.map((r) => ({ ...r, x: rnd() * 2 - 1 }));
  assert.ok(incrementalSkill(noise).gain < 0.01);
  assert.equal(incrementalSkill(rows.slice(0, 30)), null); // too few candles
});

test('suggested weights: skill × persistence × uniqueness, whole numbers to 100, capped', () => {
  const stats = {
    a: { gain: 0.02, persistence: 0.9 }, b: { gain: 0.02, persistence: 0.9 }, c: { gain: 0.01, persistence: 0.5 },
    d: { gain: -0.01, persistence: 0.9 }, e: { gain: 0.012, persistence: 0.8 }, f: { gain: 0.008, persistence: 0.8 },
    g: { gain: 0.006, persistence: 0.7 },
  };
  const corr = { b: { a: 0.95 } };
  const w = suggestWeights(stats, corr, { fixed: { book: 4 } });
  assert.equal(Object.values(w).reduce((x, y) => x + y, 0), 100);
  assert.equal(w.book, 4);
  assert.equal(w.d, 0); // no skill, no weight
  assert.ok(w.b < w.a / 5, `b repeats a (ρ 0.95) so it gets little: ${w.b} vs ${w.a}`);
  for (const v of Object.values(w)) assert.ok(v <= 25);
  assert.equal(w.a, 25); // capped
  // with too few skilled sections the cap is raised so the total still reaches 100
  const few = suggestWeights({ a: { gain: 0.02, persistence: 1 }, b: { gain: 0.01, persistence: 1 } }, {});
  assert.equal(few.a + few.b, 100);
  // no skill anywhere: everything 0 except the fixed weights
  assert.deepEqual(suggestWeights({ a: { gain: -1, persistence: 1 } }, {}, { fixed: { book: 4 } }), { book: 4, a: 0 });
});

test('measure(): full pipeline on a deterministic stub exchange', { timeout: 120_000 }, async () => {
  const S = 1000, H = 3_600_000;
  const now = Date.UTC(2026, 0, 10, 0, 30);
  const Q = 900_000; // one M15 candle (measure() defaults to M15)
  // smooth deterministic price path with trends of varying sign
  const p = (sec) => 100_000 + 400 * Math.sin(sec / 2900) + 150 * Math.sin(sec / 410) + 25 * Math.sin(sec * 1.7) + 12 * Math.sin(sec * 0.37);
  const source = {
    serverTime: async () => now,
    klineRange: async (interval, step, from, to) => {
      const out = [];
      for (let t = from; t < to; t += step) {
        const a = t / S, b = (t + step) / S - 1;
        const o = p(a), c = p(b);
        let h = Math.max(o, c), l = Math.min(o, c);
        const inc = Math.max(1, Math.floor((b - a) / 30));
        for (let x = a; x <= b; x += inc) { h = Math.max(h, p(x)); l = Math.min(l, p(x)); }
        const v = 0.1 * (step / S);
        out.push({ t, o, h, l, c, v, bv: v * (0.5 + 0.15 * Math.sign(p(b) - p(b - 1))), n: 3 });
      }
      return out;
    },
  };
  const r = await measure({ source, days: 1, step: 30 });
  assert.equal(r.timeframe, 'M15');
  assert.equal(r.candles, 96);
  assert.deepEqual(Object.keys(r.sections), SECTION_ORDER);
  assert.equal(Object.values(r.suggestedWeights).reduce((a, b) => a + b, 0), 100);
  assert.equal(r.suggestedWeights.liquidity, r.currentWeights.liquidity); // not measurable from REST
  for (const id of SECTION_ORDER.filter((x) => x !== 'liquidity')) {
    const s = r.sections[id];
    assert.ok(s.persistence == null || (s.persistence >= 0 && s.persistence <= 1), id);
    for (const b of Object.values(s.buckets)) assert.ok(b.flipsPer10m == null || b.flipsPer10m >= 0, id);
  }
  assert.equal(r.sections.liquidity.persistence, null); // no book history
  // walk-forward skill per section and the scoreboard at the three checkpoints
  assert.deepEqual(Object.keys(r.sections.vwap.walkForward), ['4m', '8m', '11m']);
  assert.deepEqual(r.scoreboard.checkpoints.map((c) => c.minute), [4, 8, 11]);
  for (const c of r.scoreboard.checkpoints) {
    for (const key of ['meter', 'strength']) {
      const x = c[key];
      assert.ok(x.candles > 0 && x.candles <= r.candles, key);
      assert.ok(x.rule.rate >= 0 && x.rule.rate <= 1, key);
      assert.ok(x.calls.n <= x.candles, key);
    }
  }
  // the forward test (FORWARD.from) has not started at this stub's time: nothing in it yet
  assert.equal(r.scoreboard.forward.candles, 0);
  assert.equal(r.period.from, new Date(now - 96 * Q).toISOString());

  // once it has started, the window also keeps the --days before it (the fixed training candles)
  const from = Date.UTC(2026, 0, 9, 12);
  const f = await measure({ source, days: 0.25, step: 30, forwardFrom: from });
  assert.equal(f.candles, 74); // 24 before the date + 50 since (12:00 … the last finished, 00:15)
  assert.equal(f.period.from, new Date(from - 24 * Q).toISOString());
  assert.equal(f.forwardFrom, new Date(from).toISOString());
  assert.equal(f.scoreboard.ties, 0); // no candle of the smooth stub closes exactly at its open
  assert.equal(f.scoreboard.forward.candles, 50);
  assert.deepEqual(Object.keys(f.sections.vwap.forward), ['4m', '8m', '11m']);
  // switched off: only the last --days
  const off = await measure({ source, days: 0.25, step: 30, forwardFrom: null });
  assert.equal(off.candles, 24);
  assert.equal(off.scoreboard.forward, null);
});
