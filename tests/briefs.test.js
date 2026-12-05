import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIEF_IDS, sectionBrief } from '../src/ui/briefs.js';
import { SECTIONS } from '../src/ui/cards.js';
import { CandleSession } from '../src/session/candleSession.js';

const ctx = { atr1h: null, sigma1s: null, sigma5m: null, avgRange5m: null, medianMinuteVol: null, prevHigh: null, prevLow: null, priorDayDelta: null };
const text = (rows) => rows.flat().map(([label, value]) => `${label} ${value}`).join(' ');

test('every section has a two-row brief', () => {
  assert.deepEqual([...BRIEF_IDS].sort(), SECTIONS.map((s) => s.id).sort());
  assert.equal(BRIEF_IDS.length, 10);
});

test('no data shows N/A, never invented values or colours', () => {
  const s = new CandleSession(0, 100_000, ctx).snapshot();
  for (const id of BRIEF_IDS) {
    const rows = sectionBrief(id, s);
    assert.equal(rows.length, 2, id);
    assert.match(text(rows), /N\/A/, id);
    assert.doesNotMatch(text(rows), /undefined|NaN|null|Infinity/, id);
    for (const [, , tone] of rows.flat()) assert.equal(tone, 'flat', id);
  }
});

test('colour follows meaning: faster selling is red, faster buying is green', () => {
  const rows = sectionBrief('price', { price: { upAccel: 5, downAccel: 7, crossCount: 1, secAt: 0 }, high: 2, low: 1, elapsedSec: 200 });
  assert.deepEqual(rows[0].slice(0, 2).map(([, , tone]) => tone), ['bull', 'bear']);
});
