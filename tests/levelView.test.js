import test from 'node:test';
import assert from 'node:assert/strict';
import { STRENGTH, strengthOf } from '../src/session/levelStrength.js';
import {
  MIN_LEVEL_SCORE, SHOWN_STRENGTH, LEVELS_EACH_SIDE, LEVELS_STRONGEST, shownZones, nearestLevels, levelRows,
} from '../src/ui/levelView.js';

/** A scored zone as scoreZones() returns it (only the fields the views read). */
const zone = (price, score, label = `L ${price}`) => ({ price, score, label, strength: strengthOf(score) });
/** scoreZones() order: highest price first. */
const byPrice = (zs) => [...zs].sort((a, b) => b.price - a.price);

test('Very Weak (<30) is not shown: the threshold is the Weak category, the legend has four entries', () => {
  assert.equal(MIN_LEVEL_SCORE, 30);
  assert.deepEqual(SHOWN_STRENGTH.map((c) => c.key), ['vstrong', 'strong', 'medium', 'weak']);
  assert.ok(!SHOWN_STRENGTH.some((c) => c.key === 'vweak'));
  assert.equal(SHOWN_STRENGTH.length, STRENGTH.length - 1);
  // 30 is shown, 29.9 is not; bad scores are never shown
  const zs = [zone(1, 30), zone(2, 29.9), zone(3, 0), zone(4, 100), zone(5, NaN), { price: 6 }, null];
  assert.deepEqual(shownZones(zs).map((z) => z.price), [1, 4]);
  assert.deepEqual(shownZones(null), []);
  assert.deepEqual(shownZones(undefined), []);
});

test('nearest support below, nearest resistance above, among the shown levels only', () => {
  const zs = byPrice([
    zone(100_400, 90, 'Prev H4 High'), zone(100_150, 20, 'Round number'), // weak one nearer: skipped
    zone(100_200, 64), zone(99_950, 72, 'H1 VWAP'), zone(99_900, 25), zone(99_500, 88),
  ]);
  const n = nearestLevels(zs, 100_000);
  assert.deepEqual(n.resistance, { score: 64, key: 'medium', price: 100_200, label: 'L 100200' });
  assert.deepEqual(n.support, { score: 72, key: 'strong', price: 99_950, label: 'H1 VWAP' });
  // a level exactly at the price is support, as the Levels list puts it below the price line
  assert.equal(nearestLevels([zone(100_000, 50)], 100_000).support.price, 100_000);
  assert.equal(nearestLevels([zone(100_000, 50)], 100_000).resistance, null);
});

test('price crossing a level turns its role: resistance becomes support', () => {
  const zs = byPrice([zone(100_200, 64), zone(99_800, 72), zone(100_600, 41)]);
  const before = nearestLevels(zs, 100_150);
  assert.equal(before.resistance.price, 100_200);
  assert.equal(before.support.price, 99_800);
  const after = nearestLevels(zs, 100_250);
  assert.equal(after.support.price, 100_200);
  assert.equal(after.support.score, 64);
  assert.equal(after.resistance.price, 100_600);
});

test('no level on a side (or no price): that side is null, shown as "—"', () => {
  assert.deepEqual(nearestLevels([], 100), { support: null, resistance: null });
  assert.deepEqual(nearestLevels(null, 100), { support: null, resistance: null });
  assert.deepEqual(nearestLevels([zone(120, 80)], NaN), { support: null, resistance: null });
  assert.deepEqual(nearestLevels([zone(120, 80), zone(90, 12)], 100).support, null);
  assert.deepEqual(nearestLevels([zone(80, 80), zone(120, 12)], 100).resistance, null);
  // a score without a category object still gets its colour key
  assert.equal(nearestLevels([{ price: 120, score: 86 }], 100).resistance.key, 'vstrong');
});

test('levels list by price: the nearest 8 each side of the price, only 30+, highest price first', () => {
  const zs = byPrice(Array.from({ length: 30 }, (_, i) => zone(100_000 + (i - 15) * 100, i % 3 === 0 ? 20 : 30 + i * 2)));
  const price = 100_050;
  const { all, above, below, strongest, nearest } = levelRows(zs, price, 'price');
  assert.ok(all.every((z) => z.score >= 30));
  assert.equal(all.length, zs.filter((z) => z.score >= 30).length);
  assert.equal(above.length, LEVELS_EACH_SIDE);
  assert.equal(below.length, LEVELS_EACH_SIDE);
  assert.deepEqual(strongest, []);
  assert.ok(above.every((z) => z.price > price) && below.every((z) => z.price <= price));
  // highest price first in both halves, and the halves are the nearest ones
  for (const half of [above, below]) for (let i = 1; i < half.length; i++) assert.ok(half[i - 1].price > half[i].price);
  const shownAbove = all.filter((z) => z.price > price);
  assert.equal(above.at(-1), shownAbove.at(-1)); // nearest above is kept
  assert.equal(below[0], all.find((z) => z.price <= price)); // nearest below is kept
  // the marked row: the shown zone nearest the price, never a hidden one
  assert.equal(nearest.score >= 30, true);
  assert.equal(Math.min(...all.map((z) => Math.abs(z.price - price))), Math.abs(nearest.price - price));
  // the meters read the same zones: their nearest is one of the rows
  const n = nearestLevels(zs, price);
  assert.ok(above.includes(zs.find((z) => z.price === n.resistance.price)));
  assert.ok(below.includes(zs.find((z) => z.price === n.support.price)));
});

test('levels list by strength: the 16 strongest of 30+, the nearer first on a tie', () => {
  const zs = byPrice(Array.from({ length: 40 }, (_, i) => zone(99_000 + i * 50, i < 10 ? 15 : 40 + (i % 5) * 10)));
  const price = 100_000;
  const { strongest, above, below, nearest } = levelRows(zs, price, 'strength');
  assert.equal(strongest.length, LEVELS_STRONGEST);
  assert.deepEqual(above, []);
  assert.deepEqual(below, []);
  assert.ok(strongest.every((z) => z.score >= 30));
  for (let i = 1; i < strongest.length; i++) {
    const a = strongest[i - 1], b = strongest[i];
    assert.ok(a.score > b.score || (a.score === b.score && Math.abs(a.price - price) <= Math.abs(b.price - price)));
  }
  assert.ok(nearest && nearest.score >= 30);
  // only weak levels: nothing to list, nothing marked
  const weak = levelRows([zone(1, 10), zone(2, 29)], 1.5, 'strength');
  assert.deepEqual([weak.all, weak.strongest, weak.nearest], [[], [], null]);
  const weakByPrice = levelRows([zone(1, 10), zone(2, 29)], 1.5);
  assert.deepEqual([weakByPrice.above, weakByPrice.below], [[], []]);
});
