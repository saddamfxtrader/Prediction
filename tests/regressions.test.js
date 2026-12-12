import test from 'node:test';
import assert from 'node:assert/strict';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { CandleSession } from '../src/session/candleSession.js';

const T = Date.UTC(2026, 0, 5, 10);
const ctx = { atr: 400, sigma1s: 0.00006, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };

test('flush never closes a second the delayed stream can still deliver', () => {
  const out = [];
  const b = new SecondBarBuilder((x) => out.push(x));
  b.reset(T, 100);
  b.addTrade({ price: 100, qty: 1, time: T + 100, buyerIsMaker: false });
  b.flush(T + 3600); // stream is 2.1 s behind: only seconds before the newest trade are closed
  assert.equal(out.length, 0);
  assert.equal(b.addTrade({ price: 105, qty: 7, time: T + 1200, buyerIsMaker: false }), true);
  assert.equal(b.late, 0);
});

test('a trade for a second already closed by flush is counted as late; REST-covered is not', () => {
  const b = new SecondBarBuilder(() => {});
  b.reset(T + 5000, 100);
  assert.equal(b.addTrade({ price: 1, qty: 1, time: T + 4200, buyerIsMaker: false }), false);
  assert.equal(b.late, 0); // covered by REST
  b.flush(T + 20_000); // no trades for 15 s: quiet seconds are filled
  assert.equal(b.addTrade({ price: 1, qty: 1, time: T + 9000, buyerIsMaker: false }), false);
  assert.equal(b.late, 1);
});

test('wick dominance is N/A before the first bar', () => {
  assert.equal(new CandleSession(T, 100_000, ctx).snapshot().wick.dominance, null);
});

test('the page holds only the M15 section line, the trading sessions and Pop out', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const refs = [...html.matchAll(/data-ref="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(refs, ['section', 'sessions']);
  assert.deepEqual([...html.matchAll(/<button[^>]*>([^<]*)</g)].map((m) => m[1]), ['Pop out']);
  assert.doesNotMatch(html, /<template|Records|Levels|Meter|M1\b/);
});

test('service worker shell lists every file under src/ and nothing that is gone (offline start)', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const files = (await readdir(new URL('../src/', import.meta.url), { recursive: true }))
    .filter((f) => f.endsWith('.js')).map((f) => `./src/${f.split('\\').join('/')}`);
  for (const f of files) assert.ok(sw.includes(`'${f}'`), `${f} missing from sw.js SHELL`);
  // a listed file that no longer exists would make the service worker fail to install
  const listed = [...sw.matchAll(/'(\.\/src\/[^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), files.sort());
});
