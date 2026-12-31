import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { soonOf, stayOf, SOON_CANDLES } from '../src/analyzers/trendSoon.js';
import { trendHistory, trendAhead, TREND_DEPTHS } from '../src/analyzers/trend.js';
import { trendOf, trendRow } from '../src/ui/adxCard.js';
import { TREND_COLORS } from '../src/ui/pipDraw.js';

/*
 * What M5's trend says of the next minutes (src/analyzers/trendSoon.js): the chance that Main keeps its side, or gets one, within 30 minutes, and that what
 * the running candle shows is still so at its close; and M5's chip that says the first (src/ui/adxCard.js). On the chart: tests/trendTrust.test.js and
 * tests/m5CardsOnChart.test.js. The three curves against the study's 2025 and 2026: mockups/line-future/README.md.
 */
const S = (side, v) => ({ side, v }), M5 = 300_000;

test('Main keeps its side: from 21 % at a number of nothing to 97 % at 2 and more, never less for a larger one, the same for BEAR', () => {
  assert.equal(SOON_CANDLES, 6);
  assert.deepEqual([0, 0.075, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.25, 1.5, 2, 5].map((v) => soonOf(S(1, v)).p), [21, 35, 45, 65, 77, 84, 88, 90, 94, 95, 97, 97]);
  assert.deepEqual([soonOf(S(1, 0.2249)).p, soonOf(S(1, -0.1)).p], [55, 21], 'straight between two; a number on the wrong side counts as none');
  for (let v = 0, was = 0; v < 3; v += 0.01) {
    const q = soonOf(S(1, v));
    assert.ok(q.p >= was && q.birth === false && q.side === 1); was = q.p;
    assert.deepEqual(soonOf(S(-1, -v)), { side: -1, p: q.p, birth: false });
  }
});

test('a Main being born: the side its number leans to, 7 % at nothing, about even shortly before it starts; the same for BEAR', () => {
  assert.deepEqual([0, 0.2, 0.4, 0.504, 0.59].map((v) => soonOf(S(0, v))), [[7], [16], [36], [52], [66]].map(([p]) => ({ side: 1, p, birth: true })));
  for (let v = 0.01, was = 0; v < 0.6; v += 0.01) { const { p } = soonOf(S(0, v)); assert.ok(p >= was); was = p; assert.deepEqual(soonOf(S(0, -v)), { side: -1, p, birth: true }); }
});

test('the running candle: only what is another than the finished one\'s; likelier the further past its limit and the less time is left; the same for BEAR; nothing without a clock', () => {
  const p = (d, was, side, v, left) => stayOf(d, S(was, was), S(side, v), left)?.p;
  for (const d of TREND_DEPTHS) {
    for (const s of [-1, 0, 1]) assert.equal(stayOf(d, S(s, s), S(s, s), 100), null);
    assert.equal(p(d, 0, 1, 0.6, 180), 55, 'just over the limit: little more than even'); assert.equal(p(d, 1, 0, { micro: 0.2, middle: 0, main: 0 }[d], 180), 56);
    let was = 0;
    for (const left of [300, 240, 180, 120, 60, 20, 1, 0]) { const now = p(d, 0, 1, 0.75, left); assert.ok(now >= was, `${d}: ${left} s left`); was = now; }
    assert.equal(was, 99);
    for (let v = 0.6, w = 0; v < 3; v += 0.05) { const now = p(d, 0, 1, v, 150); assert.ok(now >= w); w = now; assert.equal(p(d, 0, -1, -v, 150), now); assert.equal(p(d, -1, 1, v, 150), now, 'straight from the other side: the new side\'s own number counts'); }
    assert.deepEqual([stayOf(d, S(1, 1), S(0, -0.5), 60).side, stayOf(d, S(0, 0), S(-1, -0.7), 60).side], [0, -1]);
    for (const bad of [null, undefined, NaN]) assert.equal(p(d, 0, 1, 0.9, bad), undefined);
  }
  assert.ok(p('micro', 0, 1, 0.9, 180) < p('main', 0, 1, 0.9, 180), 'the same step of the number is a longer way of the price for Main');
  assert.equal(p('main', 0, 1, 0.75, 180), 78); // 3 September 2026, 12:12 UTC: the mockup's example, which held
  for (const x of [stayOf('main', null, S(1, 1), 60), stayOf('main', S(0, 0), null, 60), stayOf('main', S(0, 0), S(1, NaN), 60), stayOf('x', S(0, 0), S(1, 1), 60), soonOf(null), soonOf(undefined), soonOf(S(1, NaN)), soonOf(S(2, 1)), soonOf({})]) assert.equal(x, null);
});

const DATA = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')), REAL = Object.fromEntries(['M1', 'M5'].map((k) => [k, DATA[k].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))]));

test('at real candles it was never learnt on, what is said and what happened are near each other: likelier said, more often so', () => {
  const { rows } = trendHistory(REAL.M5, 'M5'), groups = [[], []];
  for (let i = 0; i + SOON_CANDLES < rows.length; i++) {
    const q = rows[i].main, says = soonOf(q), next = rows.slice(i + 1, i + 1 + SOON_CANDLES).map((r) => r.main.side);
    groups[says.birth ? 1 : 0].push([says.p, says.birth ? next.includes(says.side) : next.every((s) => s === q.side)]);
  }
  const split = (list, at) => [list.filter(([p]) => p < at), list.filter(([p]) => p >= at)].map((g) => [g.length, g.reduce((a, [p]) => a + p, 0) / g.length, (100 * g.filter(([, yes]) => yes).length) / g.length]);
  for (const [list, at] of [[groups[0], 75], [groups[1], 30]]) {
    const [low, high] = split(list, at);
    assert.ok(low[0] > 150 && high[0] > 150, `${low[0]} and ${high[0]} candles`);
    assert.ok(high[2] > low[2] + 12, `${low[2].toFixed(0)} % and ${high[2].toFixed(0)} %`);
    for (const [n, said, was] of [low, high]) assert.ok(Math.abs(said - was) < 9, `${n}: said ${said.toFixed(0)}, was ${was.toFixed(0)}`);
  }
});

// ---------- M5's chip ----------
const Q = (side, v, o = {}) => ({ v, side, was: side, to: 0, level: 3 * side, phase: side ? 'steady' : 'flat', way: null, fast: 0, last: side || 1, age: 9, more: false, strength: 60, risk: false, up: 0.7, down: 0.2, confirmed: false, ...o });
/** The line under the chart alone, `w` wide: its texts and its bars. */
function line(rows, w = 1180) {
  const texts = [], bars = [], c = new Proxy({}, { get: (t, k) => (k === 'fillRect' ? (...a) => bars.push([...a, t.fillStyle]) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const measure = (_, str, size) => 0.6 * size * str.length;
  trendRow(c, trendOf(rows), { x: 40, y: 500, w, h: 80 }, 80, { measure, alpha: (hex, a) => `${hex} ${a}`, roundRect: () => {}, colors: TREND_COLORS,
    text: (_, str, x, y, size, color, o = {}) => { const wide = Math.min(measure(_, str, size), o.maxW ?? Infinity), x0 = o.align === 'right' ? x - wide : o.align === 'center' ? x - wide / 2 : x; texts.push({ str, x0, x1: x0 + wide, y0: y - size / 2, y1: y + size / 2, color }); } });
  return { texts, bars };
}

test('M5\'s chip: the 30 minutes in percent under its label and as a bar along its bottom edge; grey under 50; M1 and M15 have none; no word on another and nothing else moved', () => {
  const T = TREND_COLORS;
  for (const w of [1180, 640, 330]) for (const [main, p, color, side] of [[Q(1, 1.6), 95, T.bull, 'bull'], [Q(-1, -0.3, { phase: 'ending' }), 65, T.bear, 'bear'], [Q(1, 0.1, { phase: 'ending' }), 38, T.na, 'bull'], [Q(0, 0.504, { to: 1, phase: 'forming' }), 52, T.bull, 'bull'], [Q(0, -0.1), 11, T.na, 'bear']]) {
    const M5row = { t: 1, micro: Q(1, 1), middle: Q(1, 1), main }, M1 = { t: 1, micro: Q(1, 1), middle: Q(1, 1), main: Q(1, 0.3) }, { texts, bars } = line({ M1, M5: M5row, M15: M1 }, w), at = `${w} ${p}`;
    const label = texts.find((t) => t.str === 'M5'), num = texts.find((t) => t.str === `${p}%` && t.x0 > texts.find((q) => q.str === 'M1').x1);
    assert.equal(num?.color, color, at);
    assert.ok(num.y0 >= label.y1 - 1e-6 && num.x1 < texts.find((t) => t.str === 'M15').x0 && label.y0 > 500, `${at}: under its label`);
    const own = bars.filter((b) => b[0] >= num.x1), [track, full] = own;
    assert.equal(own.length, 2, `${at}: one chip only`);
    assert.ok(track[0] === full[0] && Math.abs(full[2] / track[2] - p / 100) < 1e-9 && full[4] === T[side] && track[4] !== full[4], at);
    assert.ok(full[1] + full[3] <= 580 && full[1] > 560 && full[3] < 8, `${at}: along the bottom edge`);
    texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => assert.ok(!(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5), `"${a.str}" over "${b.str}" ${at}`)));
    // without its number (unknown): the label in the middle as ever, and everything else in the very same place
    const bare = line({ M1, M5: { ...M5row, main: { ...main, v: null } }, M15: M1 }, w), rest = (q) => q.texts.filter((t) => t.str !== 'M5' && t !== num);
    assert.deepEqual(rest(bare), rest({ texts })); assert.equal(bare.bars.filter((b) => b[0] >= num.x1).length, 0);
  }
  assert.ok(!line({ M1: null, M5: null, M15: null }).texts.some((t) => /%/.test(t.str)));
});

test('with the running candle read as it stands (trendAhead): the further the price has gone, the surer; nothing for a side that is the same', () => {
  const H = trendHistory(REAL.M5.slice(0, 900), 'M5'), last = H.rows.at(-1), c0 = REAL.M5[899].c; let n = 0;
  for (const way of [-1, 1]) for (const d of TREND_DEPTHS) for (let k = 0, was = null; k <= 0.03; k += 0.0005) {
    const now = trendAhead(H, { t: H.t + M5, c: c0 * (1 + way * k) }), s = stayOf(d, last[d], now[d], 120);
    assert.equal(s === null, now[d].side === last[d].side);
    if (s && was?.side === s.side) { assert.ok(s.p >= was.p, `${d} ${way * k}: ${was.p}, ${s.p}`); n++; }
    was = s;
    if (k > 0.0299) assert.ok(now[d].side === way && (!s || s.p === 99), `${d}: 3 % in one candle`);
  }
  assert.ok(n > 100, `${n}`);
});
