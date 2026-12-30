import test from 'node:test';
import assert from 'node:assert/strict';
import { trustOf, adxTrust, TRUST_LOW, TRUST_LEAN, TRUST_SIZE } from '../src/ui/trendTrust.js';
import { adxOf, adxPlan, adxPlace } from '../src/ui/adxDraw.js';
import { TREND_COLORS, COLORS } from '../src/ui/pipDraw.js';

/*
 * How sure each trend line is (src/ui/trendTrust.js): what a depth's state says, and where its number stands in its line, on a chart made
 * by hand. In the whole picture, at real moments: tests/m5CardsOnChart.test.js; on the card: tests/trend.test.js.
 */
const S = (side, up, down, o = {}) => ({ v: side, side, was: side, to: 0, level: 3 * side, phase: side ? 'steady' : 'flat', way: null, fast: 0, last: side || 1, age: 9, more: false, strength: 70, risk: false, up, down, confirmed: false, ...o });

test('what a state says: the chance of its side, 1 … 99; without a side the likelier one, from 40 on; grey under 50 and without a side; white only for a side that is CONFIRMED', () => {
  assert.deepEqual([TRUST_LOW, TRUST_LEAN], [50, 40]);
  const says = (...a) => { const q = trustOf(S(...a)); return q && [q.side, q.p, q.on, q.sure, q.low]; };
  assert.deepEqual(says(1, 0.876, 0.05), [1, 88, true, false, false]);
  assert.deepEqual(says(-1, 0.876, 0.05), [-1, 5, true, false, true], 'its own side\'s, whatever the other one is');
  assert.deepEqual([says(1, 0.494, 0.1), says(1, 0.495, 0.1)], [[1, 49, true, false, true], [1, 50, true, false, false]]);
  assert.deepEqual([says(1, 1, 0), says(1, 0, 1)].map((q) => q[1]), [99, 1]);
  assert.deepEqual(says(1, 0.9, 0.01, { confirmed: true }), [1, 90, true, true, false]);
  assert.deepEqual([says(0, 0.5, 0.3), says(0, 0.2, 0.61), says(0, 0.394, 0.39), says(0, 0.4, 0.4)], [[1, 50, false, false, true], [-1, 61, false, false, true], null, [1, 40, false, false, true]]);
  assert.equal(says(0, 0.8, 0.1, { confirmed: true })[3], false);
  for (const q of [null, undefined, S(1, null, null), S(1, 0.7, undefined), S(1, NaN, 0.1), {}]) assert.equal(trustOf(q), null);
});

/** Thirty candles going up slowly and the lines of `last` on all of them, on a price scale of 1 px a dollar. */
function chart(last, { taken = [], n = 30, shift = 0 } = {}) {
  const M5 = 300_000, slot = 24, line = 80, area = { x: 0, y: 0, w: 720, h: 900 }, all = Array.from({ length: n }, (_, i) => ({ t: i * M5, o: 500 + i, h: 512 + i, l: 490 + i, c: 501 + i }));
  const rows = all.map((b) => ({ t: b.t, ...last })), row = rows.at(-1), py = (p) => 900 - p;
  const plan = adxPlan(null, adxOf(row, { t: row.t, rows, ahead: [] }), { all, i0: 0, midOf: (i) => (i + 0.5) * slot + shift, slot, slot0: slot, area, right: 720, line, lines: [] });
  const out = { texts: [], calls: 0 }, c = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { out.calls++; }), set: (t, k, v) => { t[k] = v; return true; } });
  if (!plan) return { ...out, boxes: [] };
  const at = adxPlace(plan, py, { ...TREND_COLORS, bg: COLORS.bg }), kit = { text: (_, str, x, y, size, color) => out.texts.push({ str, x, y, size, color }), measure: (_, str, size) => 0.6 * size * str.length, font: (s) => `${s}px x` };
  return { ...out, line, slot, at, boxes: adxTrust(c, at, plan, taken, kit), yOf: (d, lane) => at.find((l) => l.d === d && l.lane === lane).pts.at(-1).y };
}
const UP = { micro: S(1, 0.55, 0.1), middle: S(1, 0.3, 0.3), main: S(1, 0.9, 0.01, { confirmed: true }) };

test('where: on its line, just before the head; the number and a small % of one colour: the side\'s, white: CONFIRMED, grey: under 50; the sizes grow from Micro to Main', () => {
  const r = chart(UP);
  assert.deepEqual(r.boxes.map((b) => [b.d, b.p]), [['micro', 55], ['middle', 30], ['main', 90]]);
  assert.deepEqual(r.texts.map((t) => t.str), ['55', '%', '30', '%', '90', '%']);
  for (const b of r.boxes) {
    assert.ok(Math.abs((b.y0 + b.y1) / 2 - r.yOf(b.d, 1)) < 0.12 * r.line, `${b.d}: in its line`);
    assert.ok(b.x1 < 720 - r.slot / 2 && b.x1 > 720 - r.slot / 2 - 0.2 * r.line, `${b.d}: at the head`);
  }
  const [micro, , middle, , main] = r.texts;
  assert.deepEqual([micro, middle, main].map((t) => t.size), [0.16, 0.2, 0.25].map((s) => s * 80)); assert.deepEqual(Object.values(TRUST_SIZE), [0.16, 0.2, 0.25]);
  assert.equal(main.color, TREND_COLORS.sure); assert.notEqual(micro.color, middle.color); assert.ok([micro, middle].every((t) => t.color !== TREND_COLORS.sure));
  for (let i = 0; i < 6; i += 2) assert.ok(r.texts[i + 1].color === r.texts[i].color && r.texts[i + 1].size < r.texts[i].size);
  assert.equal(chart({ ...UP, middle: S(0, 0.3, 0.3) }).boxes.length, 2, 'nothing to say: no number');
  assert.ok(chart({ micro: S(-1, 0.1, 0.7), middle: S(-1, 0.1, 0.7), main: S(-1, 0.1, 0.7) }).boxes.every((b) => b.y1 < 900 - 512), 'a bearish one over the candles, with its line');
});

test('where it is not free it goes back along its line or right beside it, on the outer side; and none while the newest finished candle is not in the window', () => {
  const free = chart(UP).boxes[2], put = chart(UP, { taken: [{ x0: free.x0, x1: 720, y0: free.y0 - 5, y1: free.y1 + 5 }] }).boxes[2];
  assert.ok(put.x1 <= free.x0 + 1e-6 || put.y0 >= free.y1 + 5 - 1e-6, 'off the plate');
  assert.ok(put.y0 >= free.y0 - 12, 'never on the inner side, where it would read as the next line\'s');
  assert.equal(chart(UP, { shift: 20 * 24 }).boxes.length, 0, 'scrolled back');
  assert.equal(chart(UP, { shift: -24 }).boxes.length, 3);
});
