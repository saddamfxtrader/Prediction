/* §16, test 7, on real candles (from before 14 July 2026): fair value gaps, order blocks and sweeps by the second code of tests/smcAgain.js, in five windows spread over the year: not one more, not one less. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { candles, lightWorld, YEAR } from '../lib/data.mjs';
import { MS } from '../lib/smcContext.mjs';
import { differences } from '../../../tests/smcAgain.js';
test('gaps, blocks and sweeps of real candles are the same by two codes', (t) => {
  const seen = {}, len = 24 * MS.D1, span = YEAR.to - YEAR.from - 60 * MS.D1;
  for (let k = 0; k < 5; k++) { const from = Math.floor((YEAR.from + 10 * MS.D1 + (span * k) / 4) / MS.D1) * MS.D1; for (const { what, n, x } of differences(lightWorld(candles(from, from + len)))) { seen[what] = (seen[what] ?? 0) + n; assert.deepEqual(x.slice(0, 5), [], `${what}, window ${k}: ${x.length} of ${n}`); } }
  t.diagnostic(JSON.stringify(seen)); for (const [what, n] of Object.entries(seen)) assert.ok(n > 100, `${what}: only ${n}`);
});
