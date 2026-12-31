import test from 'node:test';
import assert from 'node:assert/strict';
import { trustOf, adxTrust, TRUST_LOW, TRUST_LEAN, TRUST_SIZE } from '../src/ui/trendTrust.js';
import { soonOf, stayOf } from '../src/analyzers/trendSoon.js';
import { adxOf, adxPlan, adxPlace, adxNews } from '../src/ui/adxDraw.js';
import { TREND_DEPTHS } from '../src/analyzers/trend.js';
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

/** Thirty candles going up slowly and the lines of `last` on all of them, on a price scale of 1 px a dollar; run: the running candle's states and `left`, its seconds. */
function chart(last, { taken = [], n = 30, shift = 0, run = null, left = 120, gap = 1 } = {}) {
  const M5 = 300_000, slot = 24, line = 80, area = { x: 0, y: 0, w: 720, h: 900 }, all = Array.from({ length: n }, (_, i) => ({ t: i * M5, o: 500 + i, h: 512 + i, l: 490 + i, c: 501 + i }));
  const rows = all.map((b) => ({ t: b.t, ...last })), row = rows.at(-1), py = (p) => 900 - p, ahead = run ? [{ t: row.t + gap * M5, ...run }] : [];
  if (run) { all.push({ ...all.at(-1), t: row.t + gap * M5 }); shift -= slot; }
  const plan = adxPlan(null, adxOf(row, { t: row.t, rows, ahead }), { all, i0: 0, midOf: (i) => (i + 0.5) * slot + shift, slot, slot0: slot, area, right: 720, line, lines: [] });
  const out = { texts: [], bars: [], calls: 0 }, c = new Proxy({}, { get: (t, k) => (k === 'fillRect' ? (...a) => out.bars.push([...a, t.fillStyle]) : k in t ? t[k] : () => { out.calls++; }), set: (t, k, v) => { t[k] = v; return true; } });
  if (!plan) return { ...out, boxes: [] };
  const at = adxPlace(plan, py, { ...TREND_COLORS, bg: COLORS.bg }), kit = { text: (_, str, x, y, size, color) => out.texts.push({ str, x, y, size, color }), measure: (_, str, size) => 0.6 * size * str.length, font: (s) => `${s}px x` }, news = adxNews(at, plan, left);
  return { ...out, line, slot, at, news, boxes: adxTrust(c, at, plan, taken, kit, news), yOf: (d, lane) => at.find((l) => l.d === d && l.lane === lane).pts.at(-1).y };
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

test('under Main\'s number, and only under Main\'s, a bar as wide as it: filled as far as Main is likely to keep its side for 30 minutes, for BULL and BEAR', () => {
  for (const main of [S(1, 0.9, 0.01, { v: 1.6 }), S(1, 0.36, 0.3, { v: 0.24, phase: 'ending' }), S(-1, 0.05, 0.7, { v: -0.7 })]) {
    const r = chart({ ...UP, main }), box = r.boxes[2], [rim, track, full] = r.bars, { p } = soonOf(main);
    assert.equal(r.bars.length, 3, 'one bar: a dark rim, the whole and its part');
    assert.ok(Math.abs(track[0] - box.x0) < 1e-6 && Math.abs(track[2] - (box.x1 - box.x0)) < 1e-6 && Math.abs(full[2] - (track[2] * p) / 100) < 1e-6, `${p} %`);
    assert.ok(track[1] > r.texts[4].y && track[1] + track[3] <= box.y1 + 1e-6 && track[3] < 0.06 * r.line, 'under the number and thin, in its box');
    assert.ok(rim[0] < track[0] && rim[1] < track[1]); assert.notEqual(full[4], track[4]);
  }
  assert.equal(chart({ ...UP, main: S(1, 0.9, 0.01, { v: null }) }).bars.length, 0);
});

test('a Main without a side: its number and bar stand beside the dots of the side it leans to, on none of them where there is room, clear of a plate under them; leaning nowhere: at the old line; both ways round: no bar that says another side than the number', () => {
  const lean = { ...UP, main: S(0, 0.49, 0.15, { v: 0.504, phase: 'forming', to: 1, last: -1 }) }, r = chart(lean), box = r.boxes[2], dots = r.at.find((l) => l.d === 'main' && l.lane === 1).pts;
  assert.equal(box.p, 49); assert.equal(r.bars.length, 3); assert.ok(Math.abs(r.bars[2][2] / r.bars[1][2] - 0.52) < 1e-6);
  assert.ok(Math.abs((box.y0 + box.y1) / 2 - r.yOf('main', 1)) < 0.4 * r.line && r.yOf('main', -1) < box.y0 - r.line, 'at the dots, not over the candles');
  assert.ok(!dots.some((p) => p.x > box.x0 && p.x < box.x1 && p.y > box.y0 && p.y < box.y1), 'on no dot');
  const plate = { x0: 0, x1: 720, y0: box.y0 + 2, y1: 900 }, up = chart(lean, { taken: [plate] }).boxes[2];
  assert.ok(up && up.y1 <= plate.y0 && up.y1 > plate.y0 - 0.6 * r.line, 'over them then');
  const flat = chart({ ...UP, main: S(0, 0.45, 0.2, { v: 0.29, last: -1 }) }); assert.ok(flat.boxes[2].y1 < 900 - 512, 'at the line of the side it had');
  assert.equal(chart({ ...UP, main: S(0, 0.45, 0.2, { v: -0.1, last: 1 }) }).bars.length, 0);
});

test('Main\'s circle in the running candle has its own small number over or under it, on nothing; none for Micro and Middle, without a clock, or for a candle further on', () => {
  const was = { micro: S(0, 0.2, 0.2), middle: S(0, 0.2, 0.2), main: S(0, 0.45, 0.2, { v: 0.5, phase: 'forming', to: 1 }) }, on = (v) => S(1, null, null, { v, phase: 'start', age: 0, was: 0 }), run = { micro: on(0.9), middle: on(0.9), main: on(0.75) };
  const r = chart(was, { run, left: 180 }), p = stayOf('main', was.main, run.main, 180).p, num = r.texts.find((t) => t.str === `${p}%`), own = r.news.find((n) => n.d === 'main');
  assert.equal(p, 78); assert.deepEqual(r.news.map((n) => [n.d, n.side, n.lane]), TREND_DEPTHS.map((d) => [d, 1, 1]));
  assert.ok(num && num.size === TRUST_SIZE.micro * r.line && num.color !== TREND_COLORS.sure, 'in the smallest letters');
  assert.ok(Math.abs(num.y - own.y) >= own.r + num.size / 2 && Math.abs(num.y - own.y) < own.r + num.size, 'right beside its circle');
  assert.equal(r.texts.filter((t) => /^\d+%$/.test(t.str)).length, 1);
  const free = chart(was, { run, left: 180, taken: [{ x0: num.x, x1: 720, y0: num.y - 4, y1: num.y + 4 }] }).texts.find((t) => t.str === '78%');
  assert.ok(Math.sign(free.y - own.y) === -Math.sign(num.y - own.y), 'on the other side of it when a word is there');
  assert.ok(!chart(was, { run, left: 180, taken: [{ x0: own.x - 5, x1: 720, y0: own.y - 5, y1: own.y + 5 }] }).texts.some((t) => t.str === '78%'), 'a plate over the circle: no number');
  for (const o of [{ left: null }, { left: undefined, gap: 2 }, { gap: 2 }]) assert.equal(chart(was, { run, ...o, left: 'left' in o ? o.left ?? NaN : 180 }).news.length, 0);
  assert.equal(chart(was, { run: was }).news.length, 0, 'nothing comes or goes');
  const gone = chart(UP, { run: { ...UP, main: S(0, null, null, { v: -0.2, phase: 'end', was: 1, last: 1 }) } }).news; assert.deepEqual(gone.map((n) => [n.d, n.side, n.lane]), [['main', 0, 1]]);
});
