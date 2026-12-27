/* §16, test 7: fair value gaps, order blocks and sweeps by a second code (tests/smcAgain.js) on made-up markets: not one more, not one less. (On real candles: mockups/smc-confluence/tests/again.test.mjs.) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../src/analyzers/smcConfluence.js';
import { market, windowOf } from './smcMoves.js';
import { differences } from './smcAgain.js';

test('gaps, blocks and sweeps are the same by two codes', () => {
  const seen = {}; for (let seed = 1; seed <= 6; seed++) { const S = market(seed); for (const { what, n, x } of differences(world(windowOf(S, S.m1.at(-1).t + 60_000)))) { seen[what] = (seen[what] ?? 0) + n; assert.deepEqual(x.slice(0, 5), [], `${what}, market ${seed}: ${x.length} of ${n}`); } }
  for (const [what, n] of Object.entries(seen)) assert.ok(n >= 40, `${what}: only ${n}`);
});
