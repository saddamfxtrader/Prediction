import test from 'node:test';
import assert from 'node:assert/strict';
import { touchChance, TOUCH } from '../src/analyzers/touch.js';
import { expectedMove, MOVE } from '../src/analyzers/expectedMove.js';
import { TouchFeed } from '../src/data/touchFeed.js';
import { LATE_MS } from '../src/data/absorbFeed.js';
import { touchOf, touchInk, touchWidth, TOUCH_COLORS } from '../src/ui/touchDraw.js';
import { drawPip, chartOf, smcOf, LEVEL_COLORS } from '../src/ui/pipDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The Touch Probability: the engine (src/analyzers/touch.js), its feed (src/data/touchFeed.js) and its place in the key level's label (src/ui/touchDraw.js, called from src/ui/pipDraw.js), on a fake 2D
 * context that records every call. Without a chance the picture is what it always was, call for call.
 */
const M1 = 60_000, M5 = 300_000, BAR = { h: 60_010, l: 59_990, c: 60_000 };

test('the chance: smaller the farther the level, larger the wilder the market, the same above and below; whole % from 1 to 99', () => {
  const at = (z, size = 0.001) => touchChance({ bar: BAR, level: 60_000 * Math.exp(z * size), size });
  let prev = 100; for (let z = 0.2; z < 12; z += 0.05) { const p = at(z); assert.ok(Number.isInteger(p) && p >= 1 && p <= 99 && p <= prev, `${z}: ${p}`); assert.equal(at(-z), p); prev = p; } assert.equal(prev, 1);
  assert.ok(at(1, 0.002) === at(1, 0.001)); assert.ok(touchChance({ bar: BAR, level: 60_100, size: 0.002 }) > touchChance({ bar: BAR, level: 60_100, size: 0.001 }));
  assert.equal(at(1), Math.round(100 * Math.exp(-Math.exp(TOUCH.curve[0])))); assert.deepEqual([0.3, 0.5, 1, 2, 3].map((z) => at(z)), [77, 65, 40, 14, 4]); // (as mockups/touch/lib/touch.mjs)
});

test('the chance: nothing is guessed. The minute touches the level, or something is missing or broken: null', () => {
  for (const level of [59_990, 60_000, 60_010]) assert.equal(touchChance({ bar: BAR, level, size: 0.001 }), null); assert.ok(touchChance({ bar: BAR, level: 60_010.1, size: 0.001 }) > 80);
  for (const o of [undefined, {}, { bar: null, level: 6e4, size: 1 }, { bar: { h: 1, l: 2, c: 1 }, level: 5, size: 0.1 }, { bar: BAR, level: 0, size: 0.001 }, { bar: BAR, level: NaN, size: 0.001 }, { bar: BAR, level: 61_000, size: 0 }, { bar: BAR, level: 61_000, size: NaN }, { bar: BAR, level: 61_000 }]) assert.equal(touchChance(o), null);
});

const T0 = 1_760_000_100_000, minute = (t, c = 60_000) => ({ t, o: c, h: c + 10, l: c - 10, c, v: 1, bv: 0.5 }), MOVE_OUT = { p: 60_000, near: 60_000 * 0.001 * MOVE.near, far: 200, passed: false }, LEVEL = { price: 60_060, a: 50 };
const asker = (state, bars = new Map()) => { const at = { now: 0 }, feed = new TouchFeed({ structures: { state }, seconds: { bars }, now: () => at.now }); return { at, feed, read: (o = {}) => feed.value({ live: true, level: LEVEL, move: MOVE_OUT, ...o }) }; };
const m1 = (...L) => ({ M1: { candles: L, last: L.at(-1).t } });

test('the feed: the last finished minute, once a minute; the same after a reload; it asks for nothing', () => {
  const state = m1(minute(T0 - M1), minute(T0)), p = asker(state); p.at.now = T0 + M1 + 3000; const want = touchChance({ bar: BAR, level: LEVEL.price, size: 0.001 });
  assert.equal(p.read(), want); for (let i = 0; i < 50; i++) { p.at.now += 900; assert.equal(p.read({ move: { ...MOVE_OUT, passed: i % 2 === 0 } }), want); } const again = asker(state); again.at.now = p.at.now; assert.equal(again.read(), want);
  state.M1 = m1(minute(T0), minute(T0 + M1, 60_030)).M1; assert.ok(p.read() > want, 'the next minute is nearer');
  assert.ok(p.read({ level: { ...LEVEL, price: 60_300 } }) < want, 'another level: at once'); assert.ok(p.read({ move: { ...MOVE_OUT, near: 2 * MOVE_OUT.near } }) > want);
});

test('the feed: at an M5 close the size is the new candle\'s at once, its minute comes later: the reading before stays until both are there, so it changes once', () => {
  const open = Math.ceil(T0 / M5) * M5, state = m1(minute(open - 2 * M1)), p = asker(state), next = { ...MOVE_OUT, near: 1.5 * MOVE_OUT.near }; p.at.now = open - 1000; const was = p.read(); p.at.now = open + 500; assert.equal(p.read({ move: next }), was); assert.notEqual(p.read({ move: next, level: { ...LEVEL, price: 60_100 } }), was);
  const q = asker(m1(minute(open - 2 * M1))); q.at.now = open - 1000; q.read(); q.feed.structures.state.M1 = m1(minute(open - M1)).M1; q.at.now = open + 3000; assert.equal(q.read({ move: next }), touchChance({ bar: BAR, level: LEVEL.price, size: 0.0015 })); assert.ok(q.read({ move: next }) > was);
});

test('the feed: not live, no level, no Expected Move, no candles, or the next minute does not come: not known', () => {
  const p = asker(m1(minute(T0))); p.at.now = T0 + M1 + 1000; assert.ok(p.read() > 0); for (const o of [{ live: false }, { level: null }, { move: null }]) assert.equal(p.read(o), null); assert.equal(p.feed.value(), null); assert.equal(new TouchFeed().value({ live: true, level: LEVEL, move: MOVE_OUT }), null);
  assert.equal(asker({ M1: { candles: [], last: null } }).read(), null); assert.equal(asker({}).read(), null); p.at.now = T0 + 2 * M1 + LATE_MS - 1; assert.ok(p.read() > 0); p.at.now += 1; assert.equal(p.read(), null);
});

test('the feed: price reaches the level inside the running minute: no chance any more, from that second on until the next minute\'s candle, on both sides, also over a missing second', () => {
  for (const [price, near, there] of [[60_060, 60_059, 60_060], [59_940, 59_941, 59_930]]) {
    const bars = new Map(), p = asker(m1(minute(T0)), bars), level = { ...LEVEL, price }; p.at.now = T0 + M1 + 20_000; bars.set(T0 + M1 - 1000, { t: 0, h: 70_000, l: 50_000 }); bars.set(T0 + M1 + 2000, { h: near, l: near }); assert.ok(p.read({ level }) > 0, 'the closed minute\'s own seconds do not count');
    bars.set(T0 + M1 + 9000, { h: there, l: there }); assert.equal(p.read({ level }), null); bars.clear(); assert.equal(p.read({ level }), null); const again = asker(m1(minute(T0)), new Map([[T0 + M1 + 9000, { h: there, l: there }]])); again.at.now = p.at.now; assert.equal(again.read({ level }), null);
    p.feed.structures.state.M1 = m1(minute(T0 + M1)).M1; p.at.now = T0 + 2 * M1 + 2000; assert.ok(p.read({ level }) > 0);
  }
});

test('the size is the Expected Move engine\'s: out of its reading, at any price', () => {
  const C = Array.from({ length: 400 }, (_, i) => { const o = 90_000 + 300 * Math.sin(i / 9), c = 90_000 + 300 * Math.sin((i + 1) / 9); return { t: T0 + i * M5, o, h: Math.max(o, c) + 30, l: Math.min(o, c) - 30, c }; }), T = T0 + 400 * M5, move = expectedMove(C, T), p = asker(m1({ ...minute(T - M1, move.p) })); p.at.now = T + 500;
  assert.equal(p.read({ level: { price: move.p + move.near }, move }), touchChance({ bar: minute(0, move.p), level: move.p + move.near, size: move.near / MOVE.near / move.p }));
});

const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; c.fillText = (s, x, y) => { calls.push(['fillText', String(s), x, y, c.fillStyle, c.size()]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; }), SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const KEY = { price: 60_050, role: 'SUP', tags: ['PDL', 'ASL', 'R1K'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: null, rsi: null, flow: null, level: KEY, midline: { buy: 11, sell: 9 }, move: null, foot: null, absorb: null, ...o });
const draw = (m, aspect = 16 / 9, view) => { const { width, height } = view ? { width: 1040, height: 1383 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: view ? 26 : 60, base: height, view }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`); return { calls: c.calls, L, width, height }; };
const ALL = [...SHAPES.map((a) => [a, undefined]), [1, {}]];

test('without a chance (none, not known, not whole, not live, no level) the picture is what it was, call for call', () => {
  for (const [aspect, view] of ALL) { const was = draw(model(), aspect, view).calls; for (const touch of [undefined, null, 0, 100, 41.5, NaN, '41', true, {}]) assert.deepEqual(draw(model({ touch }), aspect, view).calls, was); assert.deepEqual(draw(model({ touch: 41 }, false), aspect, view).calls, draw(model({}, false), aspect, view).calls); }
  assert.deepEqual(draw(model({ touch: 41, level: null })).calls, draw(model({ level: null })).calls); assert.deepEqual([1, 41, 99].map(touchOf), [1, 41, 99]);
});

test('the label: the chance stands where the distance was, one number with a small %; the strip is as long as the chance; the label is no wider and nothing else moves', () => {
  for (const [aspect, view] of ALL) for (const p of [1, 7, 30, 59, 60, 99]) {
    const a = draw(model({ touch: p }), aspect, view), b = draw(model(), aspect, view), u = a.L.line, words = (x) => x.calls.filter((k) => k[0] === 'fillText').map((k) => k[1]), num = a.calls.findIndex((k) => k[0] === 'fillText' && k[1] === String(p) && k[4] === touchInk(p) && a.calls.slice(0, a.calls.indexOf(k)).at(-1)[0] === 'fill');
    assert.ok(num > 0, `${aspect} ${p}`); const unit = a.calls[num + 1]; assert.deepEqual([unit[0], unit[1], unit[4]], ['fillText', '%', touchInk(p)]); assert.ok(unit[5] < a.calls[num][5]);
    assert.ok(words(b).includes('0.8 ATR')); assert.ok(!words(a).includes('0.8 ATR')); const bed = a.calls.find((k) => k[0] === 'fillRect' && k[5] === TOUCH_COLORS.bed), bar = a.calls[a.calls.indexOf(bed) + 1]; assert.deepEqual([bar[0], bar[5]], ['fillRect', TOUCH_COLORS.line]); assert.ok(Math.abs(bar[3] - (bed[3] * p) / 100) < 1e-6 && bar[1] === bed[1] && bar[4] === bed[4] && bed[4] < 0.07 * u + 1);
    // everything before the label is the same call for call, and so is everything after it
    let i = 0; while (JSON.stringify(a.calls[i]) === JSON.stringify(b.calls[i])) i++; let j = 0; while (JSON.stringify(a.calls.at(-1 - j)) === JSON.stringify(b.calls.at(-1 - j))) j++; const own = a.calls.slice(i, a.calls.length - j), old = b.calls.slice(i, b.calls.length - j), said = (L) => L.filter((k) => k[0] === 'fillText').map((k) => k[1]);
    assert.ok(own.length < 90, `${own.length}`); assert.ok(said(old).every((s) => /ATR$|^PDL|^APPROACH$|^60,050$/.test(s)), said(old).join()); assert.ok(said(own).every((s) => /^\d+$|^%$|^PDL|^APPROACH$|^60,050$/.test(s)), said(own).join());
    const xs = own.filter((k) => k[0] === 'arcTo').flatMap((k) => [k[1], k[3]]), was = old.filter((k) => k[0] === 'arcTo').flatMap((k) => [k[1], k[3]]); if (words(a).includes('PDL·ASL·R1K') === words(b).includes('PDL·ASL·R1K') && was.length) assert.ok(Math.max(...xs) <= Math.max(...was) + 1e-6, 'no wider'); assert.ok(unit[2] + 0.6 * unit[5] < a.width && a.calls[num][2] > a.L.chart.x);
  }
});

test('the label with a chance: a broken level, one off the chart (its arrow stays) and every state; the number\'s room is the same for every two digits', () => {
  for (const st of ['FRESH', 'TESTED', 'APPROACH', 'TESTING', 'REJECT', 'SWEPT', 'BROKEN', 'RETEST']) for (const price of [60_050, 61_500, 58_500]) for (const [aspect, view] of ALL) { const { calls } = draw(model({ touch: 41, level: { ...KEY, st, price } }), aspect, view); assert.ok(calls.some((k) => k[0] === 'fillText' && k[1] === '41')); assert.ok(calls.some((k) => k[0] === 'fillText' && k[1] === st)); }
  const c = recorder(), measure = (_, s, size) => String(s).length * (/1/.test(s) ? 0.4 : 0.6) * size; assert.equal(touchWidth(c, 11, 20, measure), touchWidth(c, 88, 20, measure)); assert.ok(touchWidth(c, 8, 20, measure) < touchWidth(c, 88, 20, measure));
  for (const color of Object.values(TOUCH_COLORS)) assert.ok(!['#22c58b', '#ff5b6e'].includes(color)); assert.equal(TOUCH_COLORS.line, LEVEL_COLORS.line);
});
