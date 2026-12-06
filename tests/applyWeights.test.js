import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TIMEFRAMES } from '../src/config.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import {
  plan, rewriteConfig, wholeWeights, summary, MAX_STEP, MIN_CANDLES,
} from '../tools/apply-weights.mjs';

/* The weekly weight update (.github/workflows/measure-weights.yml) and its guardrails. */
const report = (tf, suggested, { candles = 1000, gain = 0.01, missing = [] } = {}) => ({
  timeframe: tf, days: 30, stepSec: 10, candles,
  sections: Object.fromEntries(SECTION_ORDER.map((id) => [id, {
    gain: id === 'liquidity' || missing.includes(id) ? null : gain, persistence: 0.8,
  }])),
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
  const p = plan(report('H1', extreme));
  const now = TIMEFRAMES.H1.meter.weights;
  assert.ok(p.next.flow > now.flow && p.next.price > now.price);
  assert.ok(p.next.vwap < now.vwap && p.next.volume < now.volume);
});

test('too few candles or no measured skill: nothing changes', () => {
  const few = plan(report('H1', extreme, { candles: MIN_CANDLES.H1 - 1 }));
  assert.equal(few.status, 'skipped');
  assert.match(few.reason, /candles/);
  const none = plan(report('M15', extreme, { missing: SECTION_ORDER }));
  assert.equal(none.status, 'skipped');
  assert.equal(plan({ timeframe: 'D1' }).status, 'skipped');
  // the same weights again: no change, no pull request
  assert.equal(plan(report('H4', { ...TIMEFRAMES.H4.meter.weights })).status, 'skipped');
});

test('a section without a skill measure keeps its weight', () => {
  const p = plan(report('H1', extreme, { missing: ['wick'] }));
  assert.equal(p.next.wick, TIMEFRAMES.H1.meter.weights.wick);
  assert.match(p.rows.find((r) => r.id === 'wick').note, /kept/);
});

test('config.js is rewritten for that timeframe only; H1 heaviest first', async () => {
  const text = await readFile(new URL('../src/config.js', import.meta.url), 'utf8');
  const p = plan(report('H1', extreme));
  const out = rewriteConfig(text, 'H1', p.next);
  // only the H1 weight lines differ
  const diff = out.split('\n').filter((line, i, a) => !text.includes(line));
  assert.equal(diff.length, 2, diff.join('\n'));
  // the new file still loads, with these weights in descending order
  const mod = await import(`data:text/javascript,${encodeURIComponent(out.replaceAll("from './", "from '" + new URL('../src/', import.meta.url).href))}`);
  const w = mod.TIMEFRAMES.H1.meter.weights;
  assert.deepEqual({ ...w }, p.next);
  const v = Object.values(w);
  for (let i = 1; i < v.length; i++) assert.ok(v[i] <= v[i - 1]);
  assert.deepEqual({ ...mod.TIMEFRAMES.M15.meter.weights }, { ...TIMEFRAMES.M15.meter.weights });
  // another timeframe keeps the dashboard order
  const m = plan(report('M15', extreme));
  const out2 = rewriteConfig(text, 'M15', m.next);
  const [a, b] = SECTION_ORDER;
  assert.ok(out2.includes(`${a}: ${m.next[a]}, ${b}: ${m.next[b]}`));
});

test('summary lists every timeframe with its reason', () => {
  const s = summary([plan(report('H1', extreme)), plan(report('H8', extreme, { candles: 10 }))]);
  assert.match(s, /### H1: updated/);
  assert.match(s, /### H8: unchanged \(only 10 candles/);
  assert.ok(s.includes(`| flow | ${TIMEFRAMES.H1.meter.weights.flow} |`));
});
