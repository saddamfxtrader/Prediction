import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closeOdds, oddsNow, ODDS } from '../src/analyzers/closeOdds.js';
import { MOVE, expectedMove } from '../src/analyzers/expectedMove.js';
import { MoveFeed } from '../src/data/moveFeed.js';
import { oddsOf, oddsPlace, ODDS_COLORS, ODDS_LOOK, ODDS_SIZE } from '../src/ui/oddsDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf, COLORS } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * The Close Odds: the numbers (src/analyzers/closeOdds.js) and their tile under the time left (src/ui/oddsDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call. Without the
 * key, or while the data is not live, the picture is what it always was, call for call.
 */
const M5 = 300_000, SIZE = 0.001, at = (o = {}) => closeOdds({ open: 60_000, price: 60_030, left: 120, size: SIZE, ...o });

const ROWS = [[270, 88193.94, 88193.95, 0.000890067, 53, 1], [260, 91543.5, 91554.0, 0.00190597, 56, 1], [220, 88377.05, 88371.34, 0.00070019, 60, -1], [60, 88471.78, 88444.47, 0.00432377, 68, -1], [90, 89634.69, 89612.56, 0.00162957, 76, -1], [40, 87799.44, 87785.0, 0.0013515, 82, -1], [200, 97655.27, 97517.26, 0.00255608, 89, -1], [30, 88472.52, 88544.22, 0.00401246, 94, 1], [190, 88195.67, 88512.07, 0.00299451, 97, 1], [20, 89646.66, 89945.75, 0.0054512, 99, 1]]; // seconds left, opening, price, size → %, side

test('the numbers are those measured on the history: real candles of December 2025 and January 2026 as mockups/close-odds/tools/measure.py has them', () => {
  for (const [left, open, price, size, pct, side] of ROWS) assert.deepEqual(closeOdds({ open, price, left, size }), { side, pct }, `${left} s`);
});

test('farther from the opening, less time or a calmer market: never less sure, but for the first dollars at the end; the same above as below; 50 to 99', () => {
  assert.equal(at().side, 1); assert.equal(at({ price: 59_970 }).side, -1);
  for (const left of [290, 240, 180, 120, 60, 30, 11]) { let last = 0; for (let k = 30; k <= 3000; k += k < 400 ? 1 : 20) { const up = at({ left, price: 60_000 * Math.exp(k * 1e-5) }), down = at({ left, price: 60_000 * Math.exp(-k * 1e-5) }); assert.equal(up.pct, down.pct); assert.ok(up.pct >= last && up.pct >= 50 && up.pct <= 99 && Number.isInteger(up.pct), `${left} s, ${k}: ${up.pct} after ${last}`); last = up.pct; } assert.ok(last >= 95, `${left} s: ${last}`); }
  for (const price of [60_012, 60_030, 60_060, 60_600]) { let last = 0; for (const left of [300, 240, 180, 120, 90, 60, 45, 30, 20]) { const { pct } = at({ price, left }); assert.ok(pct >= last, `${price}, ${left} s: ${pct} after ${last}`); last = pct; } assert.ok(at({ price, size: 0.0005 }).pct >= at({ price }).pct && at({ price }).pct >= at({ price, size: 0.003 }).pct); }
  // right at the opening, in the last half minute: a price that has hardly moved held a little more often than one a dollar or two off (2025, 10 s left: 83 % against 74 to 75 %), and the curve follows that
  for (const [left, most] of [[290, 0], [120, 0], [60, 0], [45, 0], [30, 1], [20, 3], [11, 5]]) { let up = 0, fall = 0, until = 0; for (let d = 0.01; d <= 600; d *= 1.02) { const { pct } = at({ left, price: 60_000 + d }); if (pct < up) { fall = Math.max(fall, up - pct); until = d; } up = Math.max(up, pct); } assert.ok(fall <= most && until < 2, `${left} s: ${fall} points, until ${until} $`); }
  assert.deepEqual(at({ left: 300 }), at({ left: 290 }), 'before the first ten seconds are over: as at their end');
});

test('nothing is guessed: at the opening, in the last 10 seconds, or with anything missing: nothing', () => {
  for (const o of [{ price: 60_000 }, { left: 10 }, { left: 3 }, { left: 0 }, { left: -5 }, { left: 301 }, { left: NaN }, { left: null }, { open: 0 }, { open: undefined }, { price: NaN }, { price: null }, { size: 0 }, { size: NaN }, { size: undefined }, { size: -1 }]) assert.equal(at(o), null, JSON.stringify(o)); assert.equal(closeOdds(), null); assert.ok(at({ left: 11 })); assert.equal(ODDS.least, 10);
});

test('the app\'s reading: the running candle, the clock\'s own whole seconds and the Expected Move\'s size; the same candles give the same number after a reload', () => {
  const list = Array.from({ length: 300 }, (_, i) => { const o = 60_000 + 90 * Math.sin(i / 3), c = 60_000 + 90 * Math.sin((i + 1) / 3); return { t: i * M5, o, h: Math.max(o, c) + 25, l: Math.min(o, c) - 25, c }; }), T = 300 * M5, o = list.at(-1).c, running = { t: T, o, h: o + 60, l: o - 5, c: o + 40 };
  const read = (left = 149.2, live = true, c = running.c) => oddsNow({ live, move: new MoveFeed().value({ live: true, ctx: { closed: list, openTime: T }, running }), running: { ...running, c }, left }), m = expectedMove(list, T), size = m.near / MOVE.near / m.p;
  assert.deepEqual(read(), closeOdds({ open: o, price: o + 40, left: 150, size })); assert.deepEqual(read(149.9), read(149.2), 'one number a second at one price'); assert.deepEqual(read(), read()); assert.equal(read().side, 1); assert.equal(read(149.2, true, o - 40).side, -1);
  assert.equal(read(149.2, false), null, 'not live'); assert.equal(read(10), null); assert.ok(read(10.1)); assert.equal(oddsNow({ live: true, move: null, running, left: 100 }), null); assert.equal(oddsNow({ live: true, move: m, running: null, left: 100 }), null); assert.equal(oddsNow({ live: true, move: m, running }), null); assert.equal(oddsNow(), null);
});

// ---- the picture
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; c.fillText = (s, x, y) => { calls.push(['fillText', String(s), x, y, c.fillStyle, c.size()]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; c.createLinearGradient = () => ({ addColorStop() {} }); return c;
}
/** wave: the newest candles are the lowest; high: they reach the chart's top. */
const wave = (from) => Array.from({ length: 130 }, (_, i) => { const y = (k) => 60_000 + 200 * Math.cos((k - from) / 9), o = y(i), c = y(i + 1); return { t: i * M5, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c }; }), LOWER = wave(129 - 9 * Math.PI), HIGH = wave(127), SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const UP = { side: 1, pct: 78 }, DOWN = { side: -1, pct: 87 }, SURE = { side: -1, pct: 92 }, EVEN = { side: 1, pct: 55 };
const model = (o = {}, live = true, list = LOWER, left = 150) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(list.slice(0, -1), list.at(-1), 'M5', [], left, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL', 'R500', 'S5'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, market: null, move: { p: 60_000, near: 60, far: 95, passed: false }, foot: null, absorb: null, ...o });
const draw = (m, aspect = 16 / 9, page = null) => { const f = page ? { width: page[0], height: page[1], base: page[1], view: { offset: 0 } } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, width: f.width }; };
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]], [1, [862, 470]], [1, [1200, 644]], [1, [1810, 980]]];
/** What a picture draws more than another, whose calls are all there in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };
const words = (L) => L.filter((k) => k[0] === 'fillText'), said = (L) => words(L).map((k) => k[1]).join(' ');

test('without the key, not whole, or not live: the picture is what it was, call for call; nothing to say: nothing is drawn', () => {
  for (const [a, page] of ALL) { const was = draw(model(), a, page).calls; for (const odds of [undefined, null, 5, '78', {}, [], { side: 1 }, { ...UP, side: 0 }, { ...UP, side: 2 }, { ...UP, pct: 49 }, { ...UP, pct: 100 }, { ...UP, pct: 77.5 }, { ...UP, pct: NaN }]) assert.deepEqual(draw(model({ odds }), a, page).calls, was, JSON.stringify(odds)); assert.deepEqual(draw(model({ odds: UP }, false), a, page).calls, draw(model({}, false), a, page).calls); assert.deepEqual(draw({ ...model({ odds: UP }), chart: { ...model().chart, left: null } }, a, page).calls, draw({ ...model(), chart: { ...model().chart, left: null } }, a, page).calls, 'no clock, no tile'); }
  assert.deepEqual(oddsOf({ ...UP, more: 1 }), UP);
});

test('the tile: right under the clock, at the chart\'s top right, inside the candles\' box and clear of the key level\'s label; the rest is as it was', () => {
  for (const [a, page] of ALL) for (const v of [UP, DOWN, SURE, EVEN, { side: 1, pct: 99 }, { side: -1, pct: 50 }]) {
    const was = draw(model(), a, page), r = draw(model({ odds: v }), a, page), own = more(r.calls, was.calls), line = r.L.line, box = r.L.chart, w = words(own), clock = words(was.calls).find((k) => k[1] === '2:30'), where = `${a} ${page} ${v.pct}`; assert.deepEqual(w.map((k) => k[1]).sort(), ['%', String(v.pct)], where);
    const xs = own.filter((k) => ['moveTo', 'lineTo', 'arcTo'].includes(k[0])), x0 = Math.min(...xs.map((k) => k[1])), x1 = Math.max(...xs.map((k) => k[1])), y0 = Math.min(...xs.map((k) => k[2])), y1 = Math.max(...xs.map((k) => k[2])); assert.ok(y0 >= box.y && y1 <= box.y + 0.45 * line, `${where}: ${(y0 - box.y) / line} … ${(y1 - box.y) / line}`); assert.ok(y0 > clock[3], where); assert.ok(x1 <= clock[2] + 0.5 && x1 < r.width, where); assert.ok(x0 > 0.75 * r.width, `${where}: the label ends at three quarters of the chart: ${x0 / r.width}`);
    for (const k of w) assert.ok(k[2] >= x0 && k[2] + k[1].length * 0.6 * k[5] <= x1 && k[3] - k[5] / 2 >= y0 - 1 && k[3] + k[5] / 2 <= y1 + 1, `${where}: inside`);
  }
});

test('its look: grey as a coin, the surer the more of it filled, from 90 on all of it; ▲ and ▼', () => {
  const C = ODDS_COLORS; assert.deepEqual([ODDS_LOOK.even, ODDS_LOOK.sure], [60, 90]);
  for (const [v, ink, tone, ground] of [[EVEN, C.even, C.even, C.plate], [{ side: -1, pct: 59 }, C.even, C.even, C.plate], [{ side: 1, pct: 60 }, C.white, C.up, C.plate], [UP, C.white, C.up, C.plate], [DOWN, C.white, C.down, C.plate], [{ side: 1, pct: 89 }, C.white, C.up, C.plate], [{ side: 1, pct: 90 }, C.white, C.white, C.upDeep], [SURE, C.white, C.white, C.downDeep]]) {
    const was = draw(model()), own = more(draw(model({ odds: v })).calls, was.calls), fills = own.filter((k) => k[0] === 'fill').map((k) => k[1]), bar = own.filter((k) => k[0] === 'fillRect'); assert.ok(words(own).every((k) => k[4] === ink), `${v.pct}`); assert.deepEqual(fills, [ground, tone], `${v.pct}`);
    const line = 1, wide = (() => { const xs = own.filter((k) => k[0] === 'arcTo').map((k) => k[1]); return Math.max(...xs) - Math.min(...xs); })(); if (v.pct >= 90) assert.equal(bar.length, 0); else { assert.equal(bar.length, 1); assert.equal(bar[0][5], tone); assert.ok(Math.abs(bar[0][3] / wide - (v.pct - 50) / 50) < 0.02 * line, `${v.pct}: ${bar[0][3] / wide}`); }
    const tri = own.filter((k) => k[0] === 'moveTo' || k[0] === 'lineTo').slice(-3); assert.equal(Math.sign(tri[0][2] - tri[2][2]), v.side, 'its tip');
  }
  assert.equal(more(draw(model({ odds: { side: 1, pct: 50 } })).calls, draw(model()).calls).filter((k) => k[0] === 'fillRect').length, 0);
});

test('its place does not move with the clock\'s digits or its own', () => {
  const box = (left, odds) => { const own = more(draw(model({ odds }, true, LOWER, left)).calls, draw(model({}, true, LOWER, left)).calls).filter((k) => k[0] === 'arcTo'); return [Math.min(...own.map((k) => k[1])), Math.max(...own.map((k) => k[1])), Math.min(...own.map((k) => k[2]))]; };
  const first = box(150, UP); for (const [left, v] of [[111, UP], [288, EVEN], [45, SURE], [11, { side: 1, pct: 99 }]]) assert.deepEqual(box(left, v), first);
  const m = (_, s, size) => (s === '99' ? 1.2 : 0.6) * size, p = oddsPlace(null, { right: 1000, clock: 10, top: 50, line: 40 }, m), q = oddsPlace(null, { right: 1000, clock: 200, top: 50, line: 40 }, m); assert.ok(p.x1 - p.x0 > 10, 'never narrower than its number'); assert.deepEqual([q.x0, q.x1], [800, 1000]); assert.ok(Math.abs(q.y0 - 50 - ODDS_SIZE.top * 40) < 1e-9 && Math.abs(q.y1 - q.y0 - ODDS_SIZE.height * 40) < 1e-9);
});

test('a candle that reaches up to it: no ground, the number alone with a rim', () => {
  for (const v of [UP, SURE, EVEN]) { const own = more(draw(model({ odds: v }, true, HIGH)).calls, draw(model({}, true, HIGH)).calls); assert.equal(words(own).length, 2); assert.equal(own.filter((k) => k[0] === 'arcTo' || k[0] === 'fillRect' || k[0] === 'clip').length, 0, 'no ground'); assert.equal(own.filter((k) => k[0] === 'strokeText').length, 2); assert.equal(words(own)[0][4], v.pct < 60 ? ODDS_COLORS.white : v.side > 0 ? ODDS_COLORS.up : ODDS_COLORS.down); }
});

test('the plates at the top right (DIP, the five-minute call) stand under it, at the same place while it has nothing to say; those at the foot stay where they were', () => {
  const FIVE = { side: 1, grade: 2, late: false, dip: false }, DIP = { side: 1, kind: 'dip', strong: true, late: false }, foot = [{ five: { ...FIVE, side: -1 } }, { dip: { ...DIP, side: -1 } }], find = (r, s) => words(r.calls).find((k) => k[1] === s);
  for (const [a, page] of ALL) { for (const [o, word] of [[{ five: FIVE }, 'STRONG UP'], [{ dip: DIP }, 'STRONG DIP'], [{ dip: { side: -1, kind: 'chase' } }, "DON'T CHASE"]]) { const was = find(draw(model(o), a, page), word), r = draw(model({ ...o, odds: UP }), a, page), now = find(r, word), quiet = find(draw(model({ ...o, odds: null }), a, page), word), low = r.L.chart.y + (ODDS_SIZE.top + ODDS_SIZE.height) * r.L.line, where = `${a} ${page} ${word}`; assert.ok(was && now, where); assert.ok(now[3] - now[5] / 2 > low, where); assert.ok(now[3] - was[3] >= -1e-9 && now[3] - was[3] < 0.45 * r.L.line, `${where}: ${(now[3] - was[3]) / r.L.line}`); assert.deepEqual(quiet, now); }
    for (const o of foot) more(draw(model({ ...o, odds: UP }), a, page).calls, draw(model(o), a, page).calls); }
});

test('its colours; the app reads it out of what it has: no feed, request, timer or sound of its own; its files are in the offline shell', () => {
  assert.equal(ODDS_COLORS.up, COLORS.bull); assert.equal(ODDS_COLORS.down, COLORS.bear); const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'); assert.match(main, /odds: oddsNow\(\{ live, move, running, left \}\)/); assert.match(main, /event: null, odds: null \}/);
  for (const f of ['src/analyzers/closeOdds.js', 'src/ui/oddsDraw.js']) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /fetch|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random|Date/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
});
