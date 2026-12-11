import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TIMEFRAMES } from '../src/config.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import {
  plan, rewriteConfig, wholeWeights, summary, MAX_STEP, MIN_CANDLES, MIN_TEST,
} from '../tools/apply-weights.mjs';

/* The weekly weight update (.github/workflows/measure-weights.yml) and its guardrails. */
/*
 * A report as measure-sections.mjs writes it. By default each section's skill has the sign
 * of its suggested change (helps = suggested up), the same at all three checkpoints, scored
 * on `n` unseen candles. skillOf(id) overrides the three gains of one section.
 */
const report = (tf, suggested, { candles = 5000, n = 200, missing = [], skillOf = {} } = {}) => ({
  timeframe: tf, days: 30, stepSec: 10, candles,
  sections: Object.fromEntries(SECTION_ORDER.map((id) => {
    if (id === 'liquidity' || missing.includes(id)) return [id, { gain: null, persistence: null, skill: { a: null, b: null, c: null } }];
    const d = Math.sign((suggested[id] ?? 0) - TIMEFRAMES[tf].meter.weights[id]) || 1;
    const g = skillOf[id] ?? [0.01 * d, 0.01 * d, 0.01 * d];
    return [id, { gain: g.reduce((a, b) => a + b, 0) / 3, persistence: 0.8, skill: { a: { gain: g[0], n }, b: { gain: g[1], n }, c: { gain: g[2], n } } }];
  })),
  suggestedWeights: suggested,
});
const extreme = { vwap: 0, flow: 60, structure: 0, volume: 0, price: 30, levels: 0, wick: 0, pressure: 2, momentum: 4, liquidity: 4 };

test('whole weights: add up exactly, at least 1 each', () => {
  for (const shares of [{ a: 1, b: 1, c: 1 }, { a: 99, b: 0.1, c: 0.1 }, { a: 5.5, b: 4.5 }]) {
    const w = wholeWeights(shares, 100);
    assert.equal(Object.values(w).reduce((x, y) => x + y, 0), 100);
    assert.ok(Object.values(w).every((x) => Number.isInteger(x) && x >= 1));
  }
});

test('one run moves each section at most 30% (±1 rounding); Liquidity kept; total 100', () => {
  for (const tf of Object.keys(TIMEFRAMES)) {
    const p = plan(report(tf, extreme));
    assert.equal(p.status, 'applied', tf);
    const now = TIMEFRAMES[tf].meter.weights;
    assert.equal(p.next.liquidity, now.liquidity, tf);
    assert.equal(SECTION_ORDER.reduce((a, id) => a + p.next[id], 0), 100, tf);
    for (const id of SECTION_ORDER) {
      assert.ok(Math.abs(p.next[id] - now[id]) <= now[id] * MAX_STEP + 1, `${tf} ${id}: ${now[id]} → ${p.next[id]}`);
      assert.ok(p.next[id] >= 1);
    }
  }
});

test('the suggestion is followed in direction', () => {
  const p = plan(report('M5', extreme));
  const now = TIMEFRAMES.M5.meter.weights;
  assert.ok(p.next.flow > now.flow && p.next.price > now.price);
  assert.ok(p.next.vwap < now.vwap && p.next.volume < now.volume);
});

test('too few candles or no measured skill: nothing changes', () => {
  const few = plan(report('M5', extreme, { candles: MIN_CANDLES.M5 - 1 }));
  assert.equal(few.status, 'skipped');
  assert.match(few.reason, /candles/);
  const none = plan(report('M15', extreme, { missing: SECTION_ORDER }));
  assert.equal(none.status, 'skipped');
  assert.equal(plan({ timeframe: 'D1' }).status, 'skipped');
  // the same weights again: no change, no pull request
  assert.equal(plan(report('M1', { ...TIMEFRAMES.M1.meter.weights })).status, 'skipped');
});

test('noise guard: mixed signs or too few unseen candles keep the weight', () => {
  const now = TIMEFRAMES.M5.meter.weights;
  // flow helps at one checkpoint and hurts at another: kept, though the suggestion is far
  const mixed = plan(report('M5', extreme, { skillOf: { flow: [0.02, -0.01, 0.01] } }));
  assert.equal(mixed.next.flow, now.flow);
  assert.match(mixed.rows.find((r) => r.id === 'flow').note, /sign differs/);
  // too few unseen candles: the whole timeframe stays
  const small = plan(report('M1', extreme, { n: MIN_TEST - 1 }));
  assert.equal(small.status, 'skipped');
  for (const r of small.rows) assert.equal(r.next, r.current);
  assert.match(small.rows.find((r) => r.id === 'vwap').note, /unseen candles/);
});

test('a section that helps never loses weight, one that hurts never gains', () => {
  // everything helps but the suggestion wants vwap down: vwap may not go down
  const all = { ...extreme };
  const p = plan(report('M5', all, { skillOf: Object.fromEntries(SECTION_ORDER.map((id) => [id, [0.01, 0.01, 0.01]])) }));
  const now = TIMEFRAMES.M5.meter.weights;
  for (const r of p.rows) if (r.id !== 'liquidity') assert.ok(r.next >= r.current - 1, `${r.id} ${r.current} → ${r.next}`);
  // momentum hurts at every checkpoint but is suggested up: it may not go up
  const q = plan(report('M5', { ...extreme, momentum: 20 }, { skillOf: { momentum: [-0.01, -0.02, -0.01] } }));
  assert.ok(q.next.momentum <= now.momentum + 1);
});

test('a section without a skill measure keeps its weight', () => {
  const p = plan(report('M5', extreme, { missing: ['wick'] }));
  assert.equal(p.next.wick, TIMEFRAMES.M5.meter.weights.wick);
  assert.match(p.rows.find((r) => r.id === 'wick').note, /kept/);
});

test('config.js is rewritten for that timeframe only, in the dashboard order', async () => {
  const text = await readFile(new URL('../src/config.js', import.meta.url), 'utf8');
  for (const tf of Object.keys(TIMEFRAMES)) {
    const p = plan(report(tf, extreme));
    const out = rewriteConfig(text, tf, p.next);
    // only that timeframe's weight lines differ
    const diff = out.split('\n').filter((line) => !text.includes(line));
    assert.ok(diff.length <= 2 && diff.length >= 1, diff.join('\n'));
    // the new file still loads, with these weights, written in SECTION_ORDER
    const mod = await import(`data:text/javascript,${encodeURIComponent(out.replaceAll("from './", "from '" + new URL('../src/', import.meta.url).href))}`);
    assert.deepEqual({ ...mod.TIMEFRAMES[tf].meter.weights }, p.next);
    assert.deepEqual(Object.keys(mod.TIMEFRAMES[tf].meter.weights), SECTION_ORDER);
    for (const other of Object.keys(TIMEFRAMES)) {
      if (other !== tf) assert.deepEqual({ ...mod.TIMEFRAMES[other].meter.weights }, { ...TIMEFRAMES[other].meter.weights });
    }
  }
});

test('summary lists every timeframe with its reason', () => {
  const s = summary([plan(report('M5', extreme)), plan(report('M1', extreme, { candles: 10 }))]);
  assert.match(s, /### M5: updated/);
  assert.match(s, /### M1: unchanged \(only 10 candles/);
  assert.ok(s.includes(`| flow | ${TIMEFRAMES.M5.meter.weights.flow} |`));
});
