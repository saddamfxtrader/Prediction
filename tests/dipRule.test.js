// The dip inside a trend (research/dip): on small made-up lists. No market data, no request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dips, moments, DIP } from '../research/dip/rule.mjs';
import { groupCandles } from '../src/analyzers/levels.js';

const T0 = Date.UTC(2026, 0, 1), M5 = 300_000, M15 = 900_000;
/** A market that climbs (sign +1) with a wave on it, so that it dips again and again; sign −1: its mirror. */
const market = (n, sign = 1) => {
  const out = [], price = (i) => 60_000 + sign * (3 * i + 180 * Math.sin(i / 7) + 60 * Math.sin(i * 1.3));
  for (let i = 0; i < n; i++) {
    const o = price(i), c = price(i + 1);
    out.push({ t: T0 + i * M5, o, c, h: Math.max(o, c) + 8, l: Math.min(o, c) - 8 });
  }
  return out;
};
const read = (m5) => dips(m5, groupCandles(m5, M5, M15));

test('in a rising market only dips to buy, at a new low of the closes; mirrored, the same dips to sell', () => {
  const m5 = market(3000), up = read(m5), down = read(market(3000, -1));
  assert.ok(up.size > 20);
  assert.ok([...up.values()].every((d) => d === 1));
  assert.deepEqual([...down], [...up].map(([T]) => [T, -1]));
  for (const T of up.keys()) {
    const i = (T - T0) / M5 - 1;
    assert.ok(m5.slice(i - DIP.back, i).every((b) => b.c > m5[i].c));
  }
});

test('it never looks ahead: a dip up to a moment is the same without the candles after it', () => {
  const m5 = market(3000), all = read(m5), some = [...all.keys()].filter((T, i) => i % 9 === 0);
  for (const T of [...some, ...some.map((x) => x + M5)]) {
    const cut = read(m5.filter((b) => b.t + M5 <= T));
    assert.deepEqual([...cut], [...all].filter(([t]) => t <= T));
  }
});

test('a dip is left out when the trend card says the other way; a chase is a new high of the closes, on the same side', () => {
  const m5 = market(3000), all = [...moments(m5, groupCandles(m5, M5, M15))], dip = all.filter(([, x]) => x.kind === 'dip'), chase = all.filter(([, x]) => x.kind === 'chase');
  assert.deepEqual([...read(m5)], dip.filter(([, x]) => x.card >= 0).map(([T, x]) => [T, x.side]));
  assert.ok(chase.length > 20);
  for (const [T, x] of chase) {
    const i = (T - T0) / M5 - 1;
    assert.equal(x.side, 1);
    assert.ok(m5.slice(i - DIP.back, i).every((b) => b.c < m5[i].c));
  }
  for (const [T, x] of all) assert.equal(x.quarter, T % M15 === 0);
});

test('too few candles give no dip', () => {
  assert.equal(dips([], []).size, 0);
  assert.equal(read(market(200)).size, 0);
});
