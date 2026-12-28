import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPip, COLORS, TREND_COLORS, LEVEL_COLORS, chartOf, smcOf, statusOf, volOf } from '../src/ui/pipDraw.js';
import { divergenceRows, divergenceRowsOf, DIV_WORDS, DIV_COLORS } from '../src/ui/divergenceRow.js';
import { rangeRows, rangeRowsOf, RANGE_ROW_COLORS } from '../src/ui/rangeRow.js';
import { LEAN_SIZE } from '../src/ui/rowLeanDraw.js';
import { TL_ROW, NO_DATA } from '../src/ui/trendlineRow.js';
import { TL_COLORS } from '../src/ui/trendDraw.js';
import { DIV } from '../src/analyzers/divergence.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The rows of M1's, M5's and M15's regular divergences under those of the ranges (src/ui/divergenceRow.js, called from src/ui/pipDraw.js), on a fake
 * 2D context that records every call, at every picture shape and on the dashboard. Without the model's `divRows` key the picture is what it
 * always was, call for call.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha', 'dash'];
function recorder(char = 0.62) {
  const calls = [], texts = [], fills = [], strokes = [], rects = [], stack = [], clips = []; let path = [], rect = null;
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, fills, strokes, rects, stack, clips,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(str) { return { width: String(str).length * char * this.size() }; },
    fillText(str, x, y) { const w = this.measureText(str).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ str: String(str), x: x0, x1: x0 + w, y, size: this.size(), color: this.fillStyle }); calls.push(['fillText', str, x, y, this.fillStyle, this.font]); } };
  c.save = () => { stack.push(STATE.map((k) => (k === 'dash' ? c.dash.slice() : c[k]))); calls.push(['save']); }; c.restore = () => { stack.pop()?.forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  c.beginPath = () => { path = []; calls.push(['beginPath']); }; c.rect = (x, y, w, h) => { rect = { x0: x, x1: x + w, y0: y, y1: y + h }; calls.push(['rect', x, y, w, h]); }; c.clip = () => { clips.push(rect); calls.push(['clip']); };
  c.setLineDash = (a) => { c.dash = a.slice(); calls.push(['setLineDash', ...a]); };
  for (const n of ['moveTo', 'lineTo', 'arcTo']) c[n] = (...a) => { path.push(a); calls.push([n, ...a]); }; c.closePath = () => calls.push(['closePath']);
  for (const n of ['setTransform', 'arc', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a]); }; c.fillRect = (x, y, w, h) => { rects.push({ x0: x, x1: x + w, y0: y, y1: y + h, color: c.fillStyle }); calls.push(['fillRect', x, y, w, h, c.fillStyle]); };
  const shape = (color) => { const xs = path.map((q) => q[0]), ys = path.map((q) => q[1]); return { path: path.slice(), n: path.length, color, dash: c.dash.slice(), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  c.fill = () => { fills.push(shape(c.fillStyle)); calls.push(['fill', c.fillStyle]); }; c.stroke = () => { strokes.push(shape(c.strokeStyle)); calls.push(['stroke', c.strokeStyle, c.lineWidth, ...c.dash]); };
  return c;
}
const div = (d, o = {}) => ({ d, pct: 72, n: 3, of: 3, k: 11, sure: true, ...o }), ALL = [null, {}, ...[1, -1].flatMap((d) => [div(d), div(d, { k: 2, n: 2, pct: 44 }), div(d, { k: DIV.keep, pct: 99 }), div(d, { k: 0, sure: false }), div(d, { k: 1, sure: false, n: 2, pct: 33 })])];
const G = (o = {}) => { const t = (cc, s, x, y, size, color, { align = 'left' } = {}) => { cc.font = `800 ${size}px x`; cc.textAlign = align; cc.fillStyle = color; cc.fillText(s, x, y); return cc.measureText(s).width; };
  return { area: { x: 40, y: 100, w: 900, h: 500 }, beside: { x: 130, y: 100, w: 810, h: 500 }, right: 860, line: 79, colors: { ...TREND_COLORS, bg: COLORS.bg }, measure: (cc, s, size) => { cc.font = `800 ${size}px x`; return cc.measureText(s).width; }, text: t, plain: t, ...o }; };
const drawn = (M1, M5 = {}, o, char, M15 = {}) => { const c = recorder(char); c.end = divergenceRows(c, divergenceRowsOf({ M1, M5, M15 }), G(o)); return c; }, S = TL_ROW.size * 79;

const DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8')), C = DATA.M5.slice(-700).map(([t, o, h, l, c]) => ({ t, o, h, l, c })), done = C.slice(0, -1), run = C.at(-1);
const LEVEL = { price: run.c * 1.001, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 48 }, LINE = { lines: [{ d: 1, st: 'active', n: 3, x: 0.8, live: null, sure: false, fails: 0 }] }, RANGE = { run: { n: 16 }, out: { d: 1, k: 22, failed: false }, live: 0 };
const model = ({ dr, live = true, board = false, level } = {}) => ({ live, status: statusOf({ connection: 'live', session: true, synced: true, stale: !live }), chart: chartOf(board ? done : done.slice(-60), run, 'M5', [], 180, null), smc: smcOf(null), vol: volOf(null), level, trendlineRows: { M1: LINE, M15: LINE }, rangeRows: { M1: RANGE, M15: RANGE }, rowLean: { trendline: { M1: 75, M15: 25 }, range: { M1: 60, M15: 40 } }, ...(dr === undefined ? {} : { divRows: dr }) });
const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39], VIEWS = [...SHAPES.map((a) => [a]), [1, { offset: 0 }], [1, { offset: 40, slot: 12 }]];
function render(m, aspect = 16 / 9, view) {
  const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: 60, base: height, view });
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|Infinity|null|\[object/); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  assert.equal(c.stack.length, 0); return { c, L };
}
const ROWS = { M1: div(1), M5: div(-1, { pct: 58, n: 2, k: 4 }), M15: div(-1, { pct: 88, k: 19 }) }, OWN = ['M1', '72%', 'DIV', '3/3', '11', 'AGO', 'M5', '58%', 'DIV', '2/3', '4', 'AGO', 'M15', '88%', 'DIV', '3/3', '19', 'AGO'], N = OWN.length;

test('without the key the picture is what it always was, call for call; with it only the three rows are new, and no other word and no label lies on them', () => {
  for (const [aspect, view] of VIEWS) for (const live of [true, false]) for (const level of [undefined, LEVEL, { ...LEVEL, price: Math.max(...done.slice(-60).map((b) => b.h)) }]) {
    const o = { live, level, board: Boolean(view) }, base = render(model(o), aspect, view).c; for (const dr of [null, 'x', 5]) assert.deepEqual(render(model({ ...o, dr }), aspect, view).c.calls, base.calls);
    const { c, L } = render(model({ ...o, dr: ROWS }), aspect, view), at = c.texts.findIndex((t, i) => t.str === 'DIV' && c.texts[i - 2].str === 'M1') - 2, own = c.texts.slice(at, at + N); assert.deepEqual(own.map((t) => t.str), OWN);
    const rest = c.texts.toSpliced(at, N); assert.deepEqual(rest.map((t) => [t.str, t.color]).sort(), base.texts.map((t) => [t.str, t.color]).sort(), 'the same words');
    for (const t of rest) for (const q of own) assert.ok(t.x >= q.x1 || t.x1 <= q.x || Math.abs(t.y - q.y) >= 0.36 * (t.size + q.size), `${t.str} on ${q.str}`);
    const y0 = L.chart.y + (TL_ROW.y + 4.5 * TL_ROW.pitch) * L.line, y1 = y0 + 3 * TL_ROW.pitch * L.line, tab = c.fills.find((f) => f.color === LEVEL_COLORS.tab), x1 = Math.max(...own.map((t) => t.x1)); if (tab) assert.ok(tab.x0 >= x1 || tab.y0 >= y1 - 0.5 || tab.y1 <= y0 + 0.5, 'the key level\'s label');
  }
});

test('the rows stand right under the ranges\' two, M1, M5, then M15, with their letters, their pitch and their columns; every shape', () => {
  for (const [aspect, view] of VIEWS) {
    const { c, L } = render(model({ dr: ROWS, board: Boolean(view) }), aspect, view), label = c.texts.filter((t) => ['M1', 'M15', 'M5'].includes(t.str) && t.y > L.chart.y && t.y < L.chart.y + (TL_ROW.y + 7.5 * TL_ROW.pitch) * L.line && t.x > L.chart.x && t.x < L.chart.x + 2 * L.line).sort((a, b) => a.y - b.y);
    assert.deepEqual(label.map((t) => t.str), ['M1', 'M15', 'M1', 'M15', 'M1', 'M5', 'M15']); assert.equal(new Set(label.map((t) => `${t.x} ${t.size} ${t.color}`)).size, 1); label.slice(1).forEach((t, i) => assert.ok(Math.abs(t.y - label[i].y - TL_ROW.pitch * L.line) < 1e-6));
    const pct = c.texts.filter((t) => /^\d+%$/.test(t.str) && label.some((q) => Math.abs(q.y - t.y) < 1e-6)).filter((t) => t.x < label[0].x && t.x >= L.chart.x); assert.equal(pct.length, 7); assert.equal(new Set(pct.map((t) => `${t.x.toFixed(6)} ${t.size}`)).size, 1);
    const word = (s) => c.texts.find((t) => t.str === s); assert.ok(Math.abs(word('DIV').x - word('RANGE').x) < 1e-6 && word('DIV').size === word('RANGE').size);
  }
});

test('a row says which way, how clear, how many agree and how long ago; sure: filled, with a line that burns down; not sure: hollow, dashed, with a "?"', () => {
  for (const d of [1, -1]) {
    const ink = d > 0 ? TL_COLORS.bull : TL_COLORS.bear, fill = d > 0 ? DIV_COLORS.bull : DIV_COLORS.bear, c = drawn(div(d)), room = c.fills.find((f) => f.color === fill), arrow = c.fills.find((f) => f.color === ink);
    assert.deepEqual(c.texts.map((t) => t.str), ['M1', '72%', 'DIV', '3/3', '11', 'AGO', 'M5', DIV_WORDS.none, 'M15', DIV_WORDS.none]); assert.equal(c.texts[1].color, ink);
    assert.equal(arrow.n, 3); assert.ok(d * (arrow.path[1][1] - arrow.path[0][1]) > 0, 'the tip: up when bullish'); assert.ok(arrow.x0 >= 40 - 1e-9 && arrow.x1 <= c.texts[1].x);
    const fuse = (k) => { const q = drawn(div(d, { k })), [r] = q.rects.filter((x) => x.color === ink); return r.x1 - r.x0; }; assert.ok(Math.abs(fuse(0) - (room.x1 - room.x0)) < 1e-9); assert.ok(Math.abs(fuse(5) / fuse(0) - (1 - 5 / DIV.keep)) < 1e-9); assert.equal(fuse(DIV.keep), 0); assert.ok(c.strokes.every((s) => !s.dash.length));
    const q = drawn(div(d, { sure: false, k: 1 })); assert.deepEqual(q.texts.slice(0, 5).map((t) => t.str), ['M1', '72%', DIV_WORDS.live, '3/3', DIV_WORDS.now]); assert.ok(!q.fills.some((f) => f.color === fill || f.color === ink), 'nothing filled'); assert.ok(!q.rects.some((r) => r.color === ink));
    assert.equal(q.strokes.filter((s) => s.n === 3 && s.color === ink).length, 1, 'the arrow, hollow'); assert.equal(q.strokes.filter((s) => s.color === ink && s.dash.length === 2).length, 1, 'the room, dashed'); assert.ok(q.texts.slice(1, 5).every((t) => t.color === ink));
  }
  const c = drawn({}, null); assert.deepEqual(c.texts.map((t) => t.str), ['M1', DIV_WORDS.none, 'M5', NO_DATA, 'M15', DIV_WORDS.none]); assert.ok(!c.strokes.length); for (const t of [...c.texts, ...c.fills, ...c.rects]) assert.ok(![TL_COLORS.bull, TL_COLORS.bear].includes(t.color), 'calm');
});

test('the place they keep and where the words stand are the same whatever they say; nothing of theirs reaches out of it, into the labels or into the price column', () => {
  const places = new Set();
  for (const a of ALL) for (const b of ALL) for (const char of [0.55, 0.62]) { const c = drawn(a, b, {}, char, a); places.add(char + JSON.stringify(c.end)); const { x1, y1 } = c.end, top = 100 + (TL_ROW.y + 4.5 * TL_ROW.pitch) * 79;
    for (const t of c.texts) assert.ok(t.x1 <= x1 && t.y - t.size / 2 >= top - 1e-9 && t.y + t.size / 2 <= y1 + 1e-9, t.str); for (const f of [...c.fills, ...c.rects, ...c.strokes]) assert.ok(f.x1 <= x1 && f.y0 >= top - 0.05 * S && f.y1 <= y1 + 0.05 * S);
    for (const y of new Set(c.texts.map((t) => t.y))) { const L = c.texts.filter((t) => t.y === y).sort((p, q) => p.x - q.x); L.slice(1).forEach((t, i) => assert.ok(t.x > L[i].x1, `${L[i].str} ${t.str}`)); } }
  assert.equal(places.size, 2);
  for (const right of [300, 350.7]) { const c = drawn(div(1), div(-1), { right }); assert.deepEqual([c.clips[0].x1, c.end.x1], [Math.floor(right), right]); }
  // as wide as the ranges' own room, or less
  const c = recorder(), R = rangeRows(c, rangeRowsOf({ M1: RANGE, M15: RANGE }), { ...G(), area: G().beside }), room = (q, colors) => q.fills.find((f) => colors.includes(f.color)), own = drawn(div(1)); assert.ok(own.end.x1 <= R.x1); assert.ok(Math.abs(own.end.y1 - R.y1 - 3 * TL_ROW.pitch * 79) < 1e-9);
  const A = room(c, [RANGE_ROW_COLORS.run.fill]), B = room(own, [DIV_COLORS.bull]); assert.ok(Math.abs(A.x0 - B.x0) < 1e-9 && Math.abs(A.x1 - B.x1) < 1e-9 && Math.abs((A.y1 - A.y0) - (B.y1 - B.y0)) < 1e-9); assert.equal(LEAN_SIZE.num, 1);
});

test('what is not whole is not known, and never drawn as a divergence', () => {
  for (const m of [null, undefined, 5, 'x']) assert.equal(divergenceRowsOf(m), null); assert.deepEqual(divergenceRowsOf({}), { M1: null, M5: null, M15: null }); assert.deepEqual(divergenceRowsOf({ M1: {}, M15: div(1), H1: div(1) }), { M1: {}, M5: null, M15: div(1) });
  for (const o of [{ d: 0 }, { d: null }, { pct: 101 }, { pct: -1 }, { pct: 50.5 }, { pct: NaN }, { n: 4 }, { n: 0 }, { of: 0 }, { k: -1 }, { k: DIV.keep + 1 }, { k: undefined }]) assert.equal(divergenceRowsOf({ M1: div(1, o) }).M1, null, JSON.stringify(o)); assert.equal(divergenceRowsOf({ M1: div(1, { sure: 1 }) }).M1.sure, false);
});
