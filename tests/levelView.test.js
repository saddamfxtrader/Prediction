import test from 'node:test';
import assert from 'node:assert/strict';
import { STRENGTH, strengthOf } from '../src/session/levelStrength.js';
import {
  MIN_LEVEL_SCORE, SHOWN_STRENGTH, LEVELS_EACH_SIDE, LEVELS_STRONGEST, shownZones, nearestLevels, levelRows,
  LevelTracker, LEVEL_SMOOTH_SEC,
} from '../src/ui/levelView.js';
import { srPosition } from '../src/ui/pipModel.js';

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

/*
 * The meter's R / S and level triangle (LevelTracker): a level keeps its role through a test
 * (the price beyond it by less than the tolerance, or not for the hold time), and the triangle
 * glides, so it never jumps from one end of the arc to the other in a second.
 */
const ZS = byPrice([zone(100_300, 70, 'R2'), zone(100_100, 60, 'R1'), zone(100_000, 80, 'S1'), zone(99_800, 50, 'S2')]);
const HOLD = 30_000, TOL = 5;
/** A tracker without smoothing (its triangle at the place of the moment), and a helper to move it. */
const tracker = (smoothSec = 1e-9) => {
  const tr = new LevelTracker({ holdMs: HOLD, smoothSec });
  let t = 0;
  const at = (price, sec = 1) => { let r; for (let k = 0; k < sec; k++) r = tr.update(ZS, price, (t += 1000), TOL); return r; };
  return { tr, at, now: () => t };
};
const names = (r) => [r.sr.support?.label ?? null, r.sr.resistance?.label ?? null];

test('tracked levels: without a test of a level, the same as nearestLevels', () => {
  for (const p of [99_700, 99_850, 100_000, 100_050, 100_100, 100_200, 100_400]) {
    const { tr, at } = tracker();
    const r = tr.update(ZS, p, 0, TOL);
    assert.deepEqual(r.sr, nearestLevels(ZS, p), `${p}`);
    assert.deepEqual(r.level, srPosition(nearestLevels(ZS, p), p), `${p}`);
    // moving between the same two levels changes nothing either
    assert.deepEqual(at(p + 1, 5).sr, nearestLevels(ZS, p + 1), `${p + 1}`);
  }
  const { tr } = tracker();
  assert.deepEqual(tr.update([], 100_000, 1e9, TOL), { sr: { support: null, resistance: null }, level: null });
  assert.deepEqual(tr.update(ZS, NaN, 1e9 + 1, TOL).sr, { support: null, resistance: null });
});

test('a support the price dips under stays the support until the break holds: no jump to the other end', () => {
  const { at } = tracker();
  at(100_040, 5);
  assert.deepEqual(names(at(100_002)), ['S1', 'R1']);
  assert.ok(at(100_002).level.net > 95, 'at the S end');
  // the price wobbles around S1 for two minutes, never 30 s beyond it: S1 stays the support,
  // the triangle stays at the S end (read plainly it would jump to the R end and back every time)
  for (let k = 0; k < 12; k++) {
    for (const p of [99_996, 99_990, 99_985]) {
      const r = at(p, 3);
      assert.deepEqual(names(r), ['S1', 'R1'], `${p}`);
      assert.equal(r.level.net, 100, 'the price is at the support it is testing');
      assert.deepEqual(nearestLevels(ZS, p).resistance.label, 'S1', 'read plainly: S1 already a resistance');
    }
    at(100_004, 2); // back above
  }
  // within the tolerance it never counts, however long
  assert.deepEqual(names(at(99_997, 120)), ['S1', 'R1']);
  // beyond it: still testing 29 s later; 30 s after the first second beyond, the break holds
  // and S1 is now the resistance
  assert.deepEqual(names(at(99_980, 30)), ['S1', 'R1']);
  const r = at(99_980, 1);
  assert.deepEqual(names(r), ['S2', 'S1']);
  assert.ok(r.level.net <= -80, 'now near the resistance: toward the R end');
  // the same rule the other way: S1 is now a resistance the price must break up through
  assert.deepEqual(names(at(100_010, 30)), ['S2', 'S1']);
  assert.deepEqual(names(at(100_010, 1)), ['S1', 'R1']);
});

test('a resistance the price pokes above stays the resistance until the break holds', () => {
  const { at } = tracker();
  at(100_060, 5);
  assert.deepEqual(names(at(100_098)), ['S1', 'R1']);
  assert.equal(at(100_103, 10).level.net, -100); // beyond by less than the tolerance: never counts
  assert.deepEqual(names(at(100_120, 20)), ['S1', 'R1']);
  assert.deepEqual(names(at(100_090, 1)), ['S1', 'R1']); // back below first: no break, the clock starts again
  assert.deepEqual(names(at(100_120, 30)), ['S1', 'R1']);
  assert.deepEqual(names(at(100_120, 1)), ['R1', 'R2']);
});

test('a move through the next level too is a break at once', () => {
  const { at } = tracker();
  at(100_020, 5);
  // a fast drop through S1 and S2: no level is skipped, the roles are read from the price
  const r = at(99_700);
  assert.deepEqual(r.sr, nearestLevels(ZS, 99_700));
  assert.deepEqual(names(r), [null, 'S2']);
  assert.equal(r.level, null, 'no support below: no triangle');
});

test('the triangle glides: never from one end to the other in a second, and settles where the price is', () => {
  assert.equal(LEVEL_SMOOTH_SEC, 3);
  const { tr, at } = tracker(LEVEL_SMOOTH_SEC);
  at(100_098, 20);
  assert.ok(at(100_098).level.net < -95, 'next to R1: the R end');
  // the price jumps to just above S1: the place of the moment is the S end, the triangle glides there
  const path = [];
  for (let k = 0; k < 20; k++) path.push(at(100_005).level.net);
  assert.ok(path[0] + 96 < 0.3 * 200, `after 1 s: ${path[0].toFixed(1)}`);
  for (let k = 1; k < path.length; k++) assert.ok(path[k] > path[k - 1] && path[k] - path[k - 1] < 0.3 * 200, 'a third of the way a second at most');
  // the place of the moment: 5 above S1, 95 below R1 = +90; halfway after about 2 s, there after 20 s
  assert.equal(srPosition(nearestLevels(ZS, 100_005), 100_005).net, 90);
  assert.ok(path[1] < 0 && path[2] > 0 && Math.abs(path[19] - 90) < 0.5, `${path[1].toFixed(1)} ${path[2].toFixed(1)} ${path[19].toFixed(1)}`);
  // the distances in the tooltip are those of the moment
  assert.deepEqual([path.length, at(100_005).level.toSupport, at(100_005).level.toResistance], [20, 5, 95]);
  // a price wobbling between two close levels: the triangle stays near the middle, where it is on average
  const close = byPrice([zone(100_020, 70, 'R'), zone(100_000, 70, 'S')]);
  const w = new LevelTracker({ holdMs: HOLD, smoothSec: LEVEL_SMOOTH_SEC });
  let t = 0, lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 120; k++) {
    const r = w.update(close, k % 2 ? 100_017 : 100_003, (t += 1000), TOL);
    if (k > 20) { lo = Math.min(lo, r.level.net); hi = Math.max(hi, r.level.net); }
  }
  assert.ok(hi - lo < 50 && Math.abs((hi + lo) / 2) < 10, `between ${lo.toFixed(1)} and ${hi.toFixed(1)} (plainly −70 … +70)`);
  // with no level on a side the triangle goes; when it comes back it starts where the price is
  assert.equal(tr.update(ZS.filter((z) => z.price < 100_000), 100_005, 1e9, TOL).level, null);
  assert.equal(tr.update(ZS, 100_005, 1e9 + 500, TOL).level.net, srPosition(nearestLevels(ZS, 100_005), 100_005).net);
});
