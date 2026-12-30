import test from 'node:test';
import assert from 'node:assert/strict';
import { TEN, TEN_KEYS } from '../src/analyzers/ten.js';
import { drawPip, COLORS, STATUS, chartOf, smcOf, statusOf } from '../src/ui/pipDraw.js';
import { tenCardsOf, tenPanel, TEN_COLORS, NOT_KNOWN, CLOCK } from '../src/ui/tenDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The ten snap-back engines on the chart's top line (src/ui/tenDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call, at every picture shape and on the dashboard.
 * Without the model's `ten` key the picture is what it always was; with it only the time left is drawn smaller, and the panel comes in one piece.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
function recorder(char = 0.62) {
  const calls = [], texts = [], fills = [], stack = []; let path = [], font = '10px sans-serif'; // (the font's name tells the letters' width too: pipDraw.js keeps the widths by font)
  const c = { get font() { return `${font} w${char}`; }, set font(f) { font = String(f).replace(/ w[\d.]+$/, ''); }, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts, fills, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(font)[1]); }, measureText(s) { return { width: [...String(s)].reduce((w, ch) => w + (/[:.I]/.test(ch) ? 0.3 : char), 0) * this.size() }; },
    fillText(s, x, y) { const w = this.measureText(s).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ at: calls.length, str: String(s), x0, x1: x0 + w, y, size: this.size(), color: this.fillStyle, alpha: this.globalAlpha }); calls.push(['fillText', String(s), x, y, font, this.fillStyle, this.textAlign, this.globalAlpha]); } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); }; c.beginPath = () => { path = []; calls.push(['beginPath']); };
  for (const n of ['moveTo', 'lineTo', 'arcTo', 'rect', 'arc', 'closePath']) c[n] = (...a) => { path.push([n, ...a]); calls.push([n, ...a]); };
  const box = () => { const p = path.flatMap(([n, x, y, a, b]) => (n === 'arc' ? [[x - a, y - a], [x + a, y + a]] : n === 'arcTo' ? [[x, y], [a, b]] : n === 'rect' ? [[x, y], [x + a, y + b]] : n === 'closePath' ? [] : [[x, y]])); return { x0: Math.min(...p.map((k) => k[0])), x1: Math.max(...p.map((k) => k[0])), y0: Math.min(...p.map((k) => k[1])), y1: Math.max(...p.map((k) => k[1])), kind: path[0]?.[0] }; };
  c.fill = () => { fills.push({ at: calls.length, ...box(), color: c.fillStyle, alpha: c.globalAlpha }); calls.push(['fill', c.fillStyle, c.globalAlpha]); }; c.stroke = () => { calls.push(['stroke', c.strokeStyle, c.lineWidth, c.globalAlpha]); };
  c.fillRect = (x, y, w, h) => { fills.push({ at: calls.length, x0: x, x1: x + w, y0: y, y1: y + h, kind: 'fillRect', color: c.fillStyle, alpha: c.globalAlpha }); calls.push(['fillRect', x, y, w, h, c.fillStyle, c.globalAlpha]); };
  c.createLinearGradient = (...a) => { calls.push(['gradient', ...a]); return { addColorStop() {} }; }; for (const n of ['clip', 'setLineDash', 'setTransform', 'strokeText', 'strokeRect', 'quadraticCurveTo', 'bezierCurveTo', 'clearRect']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const M5 = 300_000, C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; });
/** The feed's value: `on` and `lean` in TEN_KEYS' order; null: that one is not known. */
const V = (on, lean = on) => ({ T: 0, net: on.reduce((s, x) => s + (x ?? 0), 0), engines: Object.fromEntries(TEN_KEYS.map((k, i) => [k, on[i] === null ? null : { on: on[i], lean: lean[i] ?? 0 }])) });
const SEVEN = V([-1, -1, -1, -1, -1, -1, 0, 0, 0, -1], [-1, -1, -1, -1, -1, -1, -0.5, -0.6, 0.1, -1]), SPLIT = V([1, 0, 0, 0, 1, -1, 0, 0, 0, 0], [1, 0, 0.5, 0.7, 1, -1, 0.3, -0.2, 0, 0.6]), HALF = V([1, 0, null, 0, null, 1, 0, 1, 1, 0]), QUIET = V(Array(10).fill(0));
const model = ({ ten, state = 'live', left = 288, board = false, empty = false } = {}) => ({ live: state === 'live', status: state, ...(empty ? {} : { chart: chartOf(board ? C.slice(0, -1) : C.slice(-61, -1), C.at(-1), 'M5', [], left, null) }), smc: smcOf(null), rsi: null, flow: null, midline: { buy: 11, sell: 14 }, ...(ten === undefined ? {} : { ten }) });
const SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39], VIEWS = [...SHAPES.map((a) => [a]), [1, { offset: 0 }], [1, { offset: 30, slot: 14 }]], CLOCK_STR = /^\d:\d\d$/;
/** The picture, and what is the panel's own in it: all that the picture without the key has not (the time left has another size). */
function render(m, aspect = 16 / 9, { view, char } = {}) {
  const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), opts = { width, height, radius: 60, base: height, view }, c = recorder(char), L = drawPip(c, m, opts), plain = recorder(char), { ten, ...rest } = m; drawPip(plain, rest, opts);
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|null|\[object/); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`); assert.equal(c.stack.length, 0); assert.equal(c.globalAlpha, plain.globalAlpha);
  const bare = (L_) => L_.map((x) => (x[0] === 'fillText' && CLOCK_STR.test(x[1]) ? ['the time left', x[2], x[3], x[5], x[6]] : x)), A = bare(plain.calls), B = bare(c.calls); let from = 0; while (from < A.length && JSON.stringify(A[from]) === JSON.stringify(B[from])) from++; const n = B.length - A.length; assert.deepEqual(B.toSpliced(from, n), A, 'every other call is the same, in the same order');
  const own = (list) => list.filter((x) => x.at >= from && x.at < from + n), badge = c.texts.find((t) => Object.values(STATUS).some((s) => s.word === t.str)), pill = badge && plain.fills.find((f) => f.kind !== 'fillRect' && f.x0 < badge.x0 && f.x1 > badge.x1 && f.y0 < L.head.y + L.head.h && f.x1 - f.x0 < 7 * L.head.h);
  return { c, L, n, ls: L.head.h, texts: own(c.texts), fills: own(c.fills), pill, time: c.texts.find((t) => CLOCK_STR.test(t.str)), was: plain.texts.find((t) => CLOCK_STR.test(t.str)) };
}
/** The answer's plate and the ten cells, in their order, and what lies in each. */
function cells(r) { const big = r.fills.filter((f) => f.kind !== 'fillRect' && f.y1 - f.y0 > 0.4 * r.ls), inside = (f, b) => f.x0 >= b.x0 - 1e-6 && f.x1 <= b.x1 + 1e-6 && f.y0 >= b.y0 - 1e-6 && f.y1 <= b.y1 + 1e-6; const [plate, ...ten] = big; return { plate, ten: ten.map((b) => ({ b, name: r.texts.find((t) => t.x0 >= b.x0 && t.x1 <= b.x1 && t.y > b.y0 && t.y < b.y1), bars: r.fills.filter((f) => f.kind === 'fillRect' && inside(f, { ...b, y0: b.y0 - 1, y1: b.y1 + 2 })) })), says: r.texts.filter((t) => t.x0 >= plate.x0 && t.x1 <= plate.x1) }; }

test('without the key the picture is what it always was; with it the panel in one piece and a smaller time left, and every other call the same: every shape, state, with and without candles', () => {
  for (const [aspect, view] of VIEWS) for (const state of Object.keys(STATUS)) for (const o of [{}, { left: null }, { empty: true }]) { const m = { state, board: Boolean(view), ...o }; const r = render(model({ ...m, ten: state === 'live' ? SEVEN : null }), aspect, { view }); if (state === 'live') assert.ok(r.n > 80); assert.equal(render(model(m), aspect, { view }).n, 0); }
});

test('its place: after the badge, before the time left, inside the top line; it touches neither, at any shape, in any state and with any phone\'s letters', () => {
  for (const char of [0.52, 0.58, 0.64]) for (const [aspect, view] of VIEWS) for (const state of Object.keys(STATUS)) for (const left of [299, 71, 0]) {
    const r = render(model({ state, left, board: Boolean(view), ten: state === 'live' ? SPLIT : null }), aspect, { view, char }), all = [...r.fills, ...r.texts]; if (!all.length) { assert.ok(state !== 'live', 'there is always room beside LIVE'); continue; } const x0 = Math.min(...all.map((f) => f.x0)), x1 = Math.max(...all.map((f) => f.x1));
    if (r.pill) assert.ok(x0 >= r.pill.x1 + 0.27 * r.ls, 'the badge'); assert.ok(x1 <= r.time.x0 - 0.27 * r.ls, 'the time left'); for (const f of r.fills) assert.ok(f.y0 >= r.L.head.y && f.y1 <= r.L.head.y + r.ls); assert.ok(Math.abs(r.time.x1 - r.was.x1) < 1e-6 && r.time.y === r.was.y); assert.ok(Math.abs(r.time.size / r.was.size - CLOCK) < 0.01, 'the time left: as far right, on the same line, smaller');
    const { ten } = cells(r); assert.equal(ten.length, 10); assert.deepEqual(ten.map((x) => x.name?.str), [...TEN_KEYS], 'each name inside its own cell'); assert.equal(new Set(ten.map((x) => x.name.size)).size, 1);
  }
});

test('the answer: which side and how many more say it; filled from four on, before that a rim; as many up as down: a dash; not known: two', () => {
  assert.equal(TEN.lit, 4); const of = (n) => { const a = Math.abs(n), r = render(model({ ten: V(Array.from({ length: 10 }, (_, i) => (i < a ? Math.sign(n) : 0))) })), { plate, says } = cells(r), tri = r.fills.find((f) => f.kind === 'moveTo' && f.y1 - f.y0 < 0.4 * r.ls && f.x1 <= plate.x1); return { plate, says, tri }; };
  for (let n = -10; n <= 10; n++) { const { plate, says, tri } = of(n), tone = n > 0 ? COLORS.bull : COLORS.bear; if (!n) { assert.deepEqual([plate.color, says.length, tri], [TEN_COLORS.panel, 0, undefined]); continue; } assert.deepEqual(says.map((t) => t.str), [String(Math.abs(n))]); const lit = Math.abs(n) >= 4; assert.equal(plate.color, lit ? tone : TEN_COLORS.panel, `${n}`); assert.equal(says[0].color, lit ? TEN_COLORS.dark : tone); assert.ok(tri.x1 < says[0].x0 + 1e-6, 'the arrow and the number do not touch'); assert.ok(tri.x0 >= plate.x0 && says[0].x1 <= plate.x1); }
  const r = render(model({ ten: null, state: 'sync' })); assert.deepEqual(cells(r).says.map((t) => t.str), [NOT_KNOWN]); const at = cells(render(model({ ten: V([1, 1, 1, 1, 1, 0, 0, 0, 0, 0]) }))); assert.deepEqual(at.ten.map((x) => x.b.x0), cells(render(model({ ten: QUIET }))).ten.map((x) => x.b.x0), 'nothing moves when it changes');
});

test('each of the ten: filled when it speaks, its mark to its side; else a rail as far as it is on its way; not known: dim, with two dashes', () => {
  const { ten } = cells(render(model({ ten: V([1, -1, 0, 0, 0, null, 0, 0, 0, 0], [1, -1, 0.5, -0.25, 0, 0, 1, -1, 0.01, 0]) }))), mid = (x) => (x.b.x0 + x.b.x1) / 2;
  assert.deepEqual(ten.map((x) => x.b.color).slice(0, 3), [COLORS.bull, COLORS.bear, TEN_COLORS.panel]); assert.equal(ten[0].name.color, TEN_COLORS.dark); assert.equal(ten[2].name.color, TEN_COLORS.name); assert.equal(ten[0].bars.length, 1); assert.ok(Math.abs(ten[0].bars[0].x0 - mid(ten[0])) < 1e-6 && Math.abs(ten[1].bars[0].x1 - mid(ten[1])) < 1e-6);
  for (const [i, lean] of [[2, 0.5], [3, -0.25], [6, 1], [7, -1]]) { const rail = ten[i].bars.find((f) => f.color === TEN_COLORS.rail), far = ten[i].bars.find((f) => f.color.startsWith('rgba') && f !== rail); assert.ok(Math.abs((far.x1 - far.x0) / (rail.x1 - rail.x0) - Math.abs(lean) / 2) < 1e-6); assert.ok(Math.abs((lean > 0 ? far.x0 : far.x1) - mid(ten[i])) < 1e-6); } assert.equal(ten[4].bars.length, 2, 'nothing: the empty rail and its middle');
  assert.equal(ten[5].name.alpha, 0.5); assert.equal(ten[5].bars.length, 2); assert.ok(ten[5].bars.every((f) => f.color === TEN_COLORS.name && f.x1 - f.x0 < 0.2 * (ten[5].b.x1 - ten[5].b.x0))); const half = cells(render(model({ ten: HALF }))); assert.deepEqual(half.ten.map((x) => x.name.alpha), [1, 1, 0.5, 1, 0.5, 1, 1, 1, 1, 1]); assert.deepEqual(half.says.map((t) => t.str), ['4'], 'the others are counted');
});

test('the rail is thick enough to be read on a phone, inside its cell, and the name above it does not touch it; the dashes of what is not known stay slim', () => {
  for (const char of [0.52, 0.58, 0.64]) for (const [aspect, view] of VIEWS) for (const ten of [SEVEN, SPLIT, HALF, QUIET]) {
    const r = render(model({ ten, board: Boolean(view) }), aspect, { view, char });
    for (const { b, name, bars } of cells(r).ten) {
      assert.ok(bars.length); const slim = name.alpha < 1; for (const f of bars) { const thick = (f.y1 - f.y0) / r.ls; assert.ok(slim ? thick < 0.07 : thick > 0.14, 'its height'); assert.ok(f.y0 >= b.y0 && f.y1 <= b.y1 && f.x0 >= b.x0 && f.x1 <= b.x1, 'inside'); }
      const half = 0.365 * name.size; assert.ok(name.y - half > b.y0 && name.y + half < Math.min(...bars.map((f) => f.y0)) - 0.02 * r.ls, 'the capitals between the edge and the rail');
    }
  }
});

test('it keeps its brightness when the picture is dimmed, stands there also before the first candle, and leaves the context as it was', () => {
  const dim = render(model({ ten: null, state: 'offline' }), 16 / 9, { char: 0.52 }); assert.ok(dim.fills.length); assert.equal(cells(dim).plate.alpha, 1); const waiting = render({ live: false, status: statusOf({ connection: 'connecting' }), rsi: null, flow: null, ten: null }); assert.equal(cells(waiting).ten.length, 10);
  const c = recorder(); c.globalAlpha = 0.4; const kit = { text: (k, s, x, y, z, color, { align = 'left' } = {}) => { k.font = `${z}px x`; k.fillStyle = color; k.textAlign = align; k.fillText(s, x, y); }, measure: (k, s, z) => { k.font = `${z}px x`; return k.measureText(s).width; }, roundRect: (k, x, y, w, h) => { k.beginPath(); k.rect(x, y, w, h); }, alpha: (h, a) => `${h}/${a}`, colors: COLORS };
  assert.ok(tenPanel(c, tenCardsOf(SEVEN), { x0: 0, x1: 366, y: 30, ls: 55 }, kit)); assert.equal(c.globalAlpha, 0.4); const n = c.calls.length; assert.equal(tenPanel(c, tenCardsOf(SEVEN), { x0: 0, x1: 190, y: 30, ls: 55 }, kit), null, 'no room'); assert.equal(c.calls.length, n);
});

test('tenCardsOf: only what it can draw; anything else is not known', () => {
  const none = { net: null, cells: Array(10).fill(null) }; for (const x of [null, undefined, 5, {}, { net: 11 }, { net: 0.5 }, { net: '3', engines: { TRAP: { on: 2, lean: 0 }, M15: { on: 1, lean: NaN }, EXIT: 'x' } }]) assert.deepEqual(tenCardsOf(x), none); assert.deepEqual(tenCardsOf(SPLIT).cells[3], { on: 0, lean: 0.7 }); assert.equal(tenCardsOf({ net: 1, engines: { TRAP: { on: 1, lean: 7 } } }).cells[0].lean, 1);
});

test('nothing on it tells to trade or promises anything: a number of engines and their names', () => {
  for (const v of [SEVEN, SPLIT, HALF, QUIET, null]) for (const t of render(model({ ten: v })).texts) assert.ok(TEN_KEYS.includes(t.str) || /^(\d{1,2}|--)$/.test(t.str), t.str);
});
