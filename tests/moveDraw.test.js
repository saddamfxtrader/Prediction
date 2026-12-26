import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, COLORS, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { moveOf, moveColumn, MOVE_COLORS, MOVE_DIM } from '../src/ui/moveDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';
import { ChartBoard } from '../src/ui/chartBoard.js';

/*
 * The Expected Move's bar right of the candles (src/ui/moveDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call, at every picture shape and on the dashboard.
 * Without the model's `move` key the picture is what it always was, call for call; in the floating window it takes nothing of the candles.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline'];
function recorder() {
  const calls = [], texts = [], fills = [], stack = []; let path = [];
  const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', calls, texts, fills, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; }, fillText(s, x, y) { texts.push({ str: String(s), color: this.fillStyle }); calls.push(['fillText', String(s), x, y, this.fillStyle]); } };
  const fill = (pts, kind) => fills.push({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])), n: pts.length, kind, color: c.fillStyle, alpha: c.globalAlpha });
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  c.beginPath = () => { path = []; calls.push(['beginPath']); }; c.moveTo = (x, y) => { path.push([x, y]); calls.push(['moveTo', x, y]); }; c.lineTo = (x, y) => { path.push([x, y]); calls.push(['lineTo', x, y]); };
  c.arcTo = (x, y, a, b, r) => { path.push([x, y], [a, b]); calls.push(['arcTo', x, y, a, b, r]); }; c.rect = (x, y, w, h) => { path.push([x, y], [x + w, y + h]); calls.push(['rect', x, y, w, h]); }; c.arc = (x, y, r) => { path.push([x - r, y - r], [x + r, y + r]); calls.push(['arc', x, y, r]); };
  c.fill = () => { if (path.length) fill(path, 'fill'); calls.push(['fill', c.fillStyle, c.globalAlpha]); }; c.fillRect = (x, y, w, h) => { fill([[x, y], [x + w, y + h]], 'fillRect'); calls.push(['fillRect', x, y, w, h, c.fillStyle, c.globalAlpha]); };
  for (const n of ['closePath', 'clip', 'stroke', 'setTransform', 'strokeText', 'strokeRect', 'setLineDash', 'clearRect']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const M5 = 300_000, C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; });
const P = C.at(-2).c, MOVE = { p: P, near: 60, far: 100, passed: false }, SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39], INKS = [MOVE_COLORS.ink, MOVE_COLORS.passed, MOVE_COLORS.notch];
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: null, rsi: null, flow: null, midline: { buy: 11, sell: 9 }, ...o });
const draw = (m, aspect = 16 / 9, view) => { const { width, height } = view ? { width: 1040, height: 1383 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: view ? 26 : 60, base: height, view }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`); return { c, L, width, height }; };
/** What the bar alone added: its calls (one piece) and its fills. */
function own(move, aspect, view) {
  const a = draw(model({ move }), aspect, view), b = draw(model({ move: view ? null : undefined }), aspect, view), more = a.c.calls.length - b.c.calls.length; let at = 0; while (at < b.c.calls.length && JSON.stringify(a.c.calls[at]) === JSON.stringify(b.c.calls[at])) at++;
  assert.deepEqual(a.c.calls.toSpliced(at, more), b.c.calls, 'the rest of the picture is the same, call for call'); const seen = b.c.fills.map((f) => JSON.stringify(f)), fills = a.c.fills.filter((f) => { const i = seen.indexOf(JSON.stringify(f)); if (i >= 0) seen.splice(i, 1); return i < 0; });
  const bars = fills.filter((f) => f.kind === 'fill' && f.n > 3), arrows = fills.filter((f) => f.kind === 'fill' && f.n === 3), ticks = fills.filter((f) => f.kind === 'fillRect' && f.color !== MOVE_COLORS.notch), notch = fills.filter((f) => f.color === MOVE_COLORS.notch);
  return { ...a, more, fills, far: bars.find((f) => f.alpha === MOVE_DIM), near: bars.find((f) => f.alpha === 1), arrows, ticks, notch };
}
/** The picture's own prices: two of the running candle's body ends tell y of any price. */
function prices(L, c) { const q = C.at(-1), body = c.calls.filter((x) => x[0] === 'rect').filter((x) => Math.abs(x[1] + x[3] / 2 - (L.view?.x1 ?? L.chart.x + L.chart.w)) < 12 + x[3]).at(-1), wick = c.calls.filter((x) => x[0] === 'rect' && x[4] > body[4] && Math.abs(x[1] + x[3] / 2 - body[1] - body[3] / 2) < 0.01).at(-1), k = wick[4] / (q.h - q.l); return (p) => wick[2] + (q.h - p) * k; }

test('without the key the picture is what it always was; not known or not live: nothing is drawn', () => {
  for (const a of SHAPES) { const was = draw(model(), a).c.calls; assert.deepEqual(draw(model({ move: null }), a).c.calls, was); for (const bad of [{}, { p: P }, { p: P, near: 5, far: NaN }, { p: P, near: 0, far: 0 }, { p: P, near: 100, far: 60 }, 'x']) assert.deepEqual(draw(model({ move: bad }), a).c.calls, was); }
  assert.deepEqual(draw(model({ move: MOVE }, false)).c.calls, draw(model({}, false)).c.calls, 'not live');
  assert.equal(moveOf(null), null); assert.deepEqual(moveOf({ ...MOVE, more: 1 }), MOVE); const c = recorder(); drawPip(c, { live: true, status: 'live', move: MOVE }, { width: 1280, height: 720 }); assert.ok(!c.fills.some((f) => INKS.slice(0, 2).includes(f.color)), 'no candles: no bar');
});

test('the floating window, every shape: the bar stands in the margin right of the candles, inside the picture and clear of its round corners; the rest is drawn call for call as before', () => {
  for (const a of SHAPES) for (const move of [MOVE, { ...MOVE, passed: true }, { ...MOVE, far: 5000 }, { ...MOVE, near: 5000, far: 5000 }, { ...MOVE, p: P + 9000 }, { ...MOVE, p: P - 9000 }]) {
    const { L, width, height, fills, more } = own(move, a), edge = L.chart.x + L.chart.w; assert.ok(more > 0);
    for (const f of fills) { assert.ok(f.x0 > edge && f.x1 < width - 1, `${a}: ${f.x0} … ${f.x1} between ${edge} and ${width}`); assert.ok(f.y0 >= L.chart.y && f.y1 <= L.chart.y + L.chart.h + 2, `${a}: ${f.y0} … ${f.y1}`);
      for (const y of [f.y0, f.y1]) { const cx = Math.min(f.x1, width - 60), cy = Math.min(Math.max(y, 60), height - 60); assert.ok(Math.hypot(f.x1 - cx, y - cy) <= 60, `${a}: cut by the round corner`); } }
  }
});

test('its ends are on the chart\'s own prices: the dim part 8 times of 10, the bright one half of the times, the notch the last close, the same far up as down', () => {
  for (const [a, view] of [[16 / 9], [9 / 16], [1, { offset: 0 }]]) { const o = own(MOVE, a, view), y = prices(o.L, o.c), near = (p, q) => assert.ok(Math.abs(p - q) < 0.6, `${p} against ${q}`);
    near(o.far.y0, y(P + 100)); near(o.far.y1, y(P - 100)); near(o.near.y0, y(P + 60)); near(o.near.y1, y(P - 60)); assert.equal(o.notch.length, 1); near((o.notch[0].y0 + o.notch[0].y1) / 2, y(P)); near(o.far.y0 + o.far.y1, 2 * y(P));
    assert.equal(o.ticks.length, 2); assert.equal(o.arrows.length, 0); assert.ok(o.fills.every((f) => [MOVE_COLORS.ink, MOVE_COLORS.notch].includes(f.color))); }
  assert.ok(own({ ...MOVE, passed: true }).fills.every((f) => [MOVE_COLORS.passed, MOVE_COLORS.notch].includes(f.color)), 'passed: orange');
});

test('an end beyond the chart has an arrow instead of its line; the whole bar beyond it: that arrow alone', () => {
  const both = own({ ...MOVE, near: 4000, far: 5000 }); assert.deepEqual([both.arrows.length, both.ticks.length, both.notch.length], [2, 0, 1]);
  const { L } = both, mid = L.chart.y + L.chart.h / 2; assert.ok(both.arrows.some((f) => f.y1 < mid) && both.arrows.some((f) => f.y0 > mid));
  for (const [p, up] of [[P + 9000, true], [P - 9000, false]]) { const o = own({ ...MOVE, p }); assert.equal(o.fills.length, 1); assert.equal(o.arrows.length, 1); assert.equal(o.arrows[0].y1 < mid, up); }
});

test('the dashboard: no round numbers beside the candles, a column under a quarter as wide in their place, the rest the candles\'; the same while it is not known', () => {
  const scale = (c) => c.texts.filter((t) => t.color === COLORS.muted && /^\d{2,3}(,\d{3})+$/.test(t.str)), was = draw(model(), 1, { offset: 0 }), now = draw(model({ move: MOVE }), 1, { offset: 0 }), dark = draw(model({ move: null }), 1, { offset: 0 });
  assert.ok(scale(was.c).length > 2); assert.equal(scale(now.c).length, 0); assert.equal(scale(dark.c).length, 0);
  const right = (L) => L.chart.x + L.chart.w, column = right(now.L) - now.L.view.x1, before = right(was.L) - was.L.view.x1; assert.equal(column, moveColumn(now.L.line)); assert.ok(column < before / 4, `${before} → ${column}`); assert.equal(dark.L.view.x1, now.L.view.x1, 'the candles do not shift when it goes');
  assert.equal(now.L.view.grip, was.L.view.x1); assert.equal(was.L.view.grip, was.L.view.x1); assert.deepEqual(now.L.chart, was.L.chart);
  for (const view of [{ offset: 40 }, { offset: 0, slot: 60 }, { offset: 3, price: { hi: 61_000, lo: 60_500 } }, { offset: 0, price: { hi: 90_000, lo: 30_000 } }]) { const o = own(MOVE, 1, view); assert.ok(o.fills.length >= 1); for (const f of o.fills) assert.ok(f.x0 > o.L.view.x1 && f.x1 < o.width && f.y0 >= o.L.chart.y && f.y1 <= o.L.chart.y + o.L.chart.h + 2); }
});

test('the page: the price scale is stretched by a finger where it always was, as wide as the round numbers were; the button back stands left of it as before', () => {
  const was = ['document', 'devicePixelRatio', 'getComputedStyle', 'addEventListener', 'requestAnimationFrame', 'cancelAnimationFrame'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const place = (move) => { const made = [], el = { clientWidth: 396, offsetTop: 120, style: {}, append() {} }; Object.assign(globalThis, { devicePixelRatio: 2, getComputedStyle: () => ({ paddingBottom: '8px' }), addEventListener() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    document: { hidden: false, createElement: (tag) => { const o = { tag, style: {}, dataset: {}, setAttribute() {}, addEventListener() {}, getContext: () => (o.ctx ??= recorder()) }; made.push(o); return o; } } });
    const b = new ChartBoard(el, { body: { offsetTop: 0, clientHeight: 900 } }); b.refresh(() => model(move === undefined ? {} : { move })); return { touch: made[1].style, scale: made[2].style, live: made[3].style, info: b.info }; };
  try { const a = place(undefined), b = place(MOVE); for (const k of ['touch', 'scale', 'live']) assert.deepEqual(b[k], a[k], k); assert.ok(parseFloat(b.scale.width) > 25, `${b.scale.width}: wide enough for a finger`); assert.ok(b.info.x1 > a.info.x1); }
  finally { for (const [k, d] of was) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});
