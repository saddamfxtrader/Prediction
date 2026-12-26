import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPip, COLORS, CANDLE_BODY, chartOf, smcOf, statusOf, volOf, lineOf } from '../src/ui/pipDraw.js';
import { scoreOf, SCORE_BARS, SCORE_W, SCORE_GAP, CALM } from '../src/ui/scoreDraw.js';
import { pictureSize, pictureFrame, baseAspect, VideoPip, PIP_ZOOM } from '../src/ui/videoPip.js';
import { trendOf } from '../src/ui/adxCard.js';

/*
 * The structure score's two cards (src/ui/scoreDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call, at
 * every picture shape: Bearish % left, Bullish % right, the evidence between them, always on the six state cards' own line. Without the
 * model's `score` key the picture is what it always was, call for call. And the floating window's zoom: more, narrower candles.
 */
function recorder() {
  const calls = [], texts = [], fills = [], strokes = [], stack = []; let path = [];
  const S = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
  const ctx = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts, fills, strokes, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; },
    fillText(s, x, y) { const w = this.measureText(s).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x, z = this.size(); texts.push({ str: String(s), x0, x1: x0 + w, y0: y - z / 2, y1: y + z / 2, size: z, color: this.fillStyle }); calls.push(['fillText', String(s), x, y, this.font, this.fillStyle]); } };
  ctx.save = () => { stack.push(S.map((k) => ctx[k])); calls.push(['save']); }; ctx.restore = () => { stack.pop()?.forEach((v, i) => { ctx[S[i]] = v; }); calls.push(['restore']); };
  ctx.beginPath = () => { path = []; calls.push(['beginPath']); };
  for (const n of ['moveTo', 'lineTo']) ctx[n] = (x, y) => { path.push([x, y]); calls.push([n, x, y]); };
  ctx.arcTo = (a, b, c, d, r) => { path.push([a, b], [c, d]); calls.push(['arcTo', a, b, c, d, r]); }; ctx.rect = (x, y, w, h) => { path.push([x, y], [x + w, y + h]); calls.push(['rect', x, y, w, h, ctx.fillStyle]); };
  for (const n of ['closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'arc', 'quadraticCurveTo']) ctx[n] = (...a) => { calls.push([n, ...a]); };
  ctx.fillRect = (...a) => { calls.push(['fillRect', ...a, ctx.fillStyle]); };
  const box = () => { const x = path.map((p) => p[0]), y = path.map((p) => p[1]); return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y), n: path.length }; };
  ctx.fill = () => { fills.push({ ...box(), color: ctx.fillStyle }); calls.push(['fill', ctx.fillStyle, ctx.globalAlpha]); }; ctx.stroke = () => { strokes.push({ ...box(), color: ctx.strokeStyle }); calls.push(['stroke', ctx.strokeStyle, ctx.lineWidth]); };
  return ctx;
}
const DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8')).M5.slice(-61).map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const ST = (d) => ({ bos: d, choch: d, bosT: 2, chochT: 1, run: 0, bosBreak: null, chochBreak: null, chochAge: 12, bosAge: 128, flip: 2.4 }), TF = { internal: ST(1), external: ST(-1) };
const model = (score, extra = {}) => ({ live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(DATA.slice(0, -1), DATA.at(-1), 'M5', [], 180, null), smc: smcOf({ M1: TF, M5: TF, M15: TF }), trend: trendOf(null), vol: volOf(null), rsi: null, flow: null, ...(score === undefined ? {} : { score }), ...extra });
const X = (bullPct, lit = 0, step = 2) => ({ bullPct, bearPct: 100 - bullPct, lit, step }), NONE = { bullPct: null, bearPct: null, step: 0, lit: 0 };
const SHAPES = [16 / 9, 2.39, 2, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
function render(m, aspect) {
  const f = pictureFrame(aspect, 2), c = recorder(), L = drawPip(c, m, { ...f, radius: (10 * f.width) / 260 });
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|Infinity|null|\[object/);
  for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  assert.equal(c.stack.length, 0); return { c, L, f };
}
/** The six state cards' width in lines (SMC_CARD in pipDraw.js: six cards of two halves and a number, their gaps, the room at the ends; at 0.72 of a line). */
const SIX = 0.72 * (6 * (2 * 0.76 + 0.74) + 4 * 0.14 + 0.44 + 2 * 0.12);
/** The score's own texts and boxes, at the left end of the E / I line. k: how much smaller all of the line's cards are than their whole size. */
function cards({ c, L }) {
  const k = Math.min(1, L.smc.w / ((SCORE_W + SCORE_GAP + SIX) * L.line)), r = { ...L.smc, w: SCORE_W * k * L.line }, inside = (b) => (b.y0 + b.y1) / 2 > r.y && (b.y0 + b.y1) / 2 < r.y + r.h && (b.x0 + b.x1) / 2 < r.x + r.w && (b.x0 + b.x1) / 2 > r.x;
  return { k, r, texts: c.texts.filter(inside), fills: c.fills.filter(inside), strokes: c.strokes.filter(inside) };
}

test('without the key the picture is what it always was, call for call, at every shape', () => {
  for (const aspect of SHAPES) {
    const f = pictureFrame(aspect, 2), a = recorder(), b = recorder(), o = { ...f, radius: 40 };
    drawPip(a, model(), o); drawPip(b, { ...model(), score: undefined }, o);
    assert.deepEqual(a.calls, b.calls);
  }
});

test('Bearish % left in red with ▼, Bullish % right in green with ▲, their sum 100, at every shape: an arrow and a percent, no words', () => {
  for (const aspect of SHAPES) for (const [bull, lit] of [[62, 1], [38, -1], [50, 0], [7, -1], [100, 1], [0, -1]]) {
    const { r, texts, fills, strokes } = cards(render(model(X(bull, lit)), aspect)), at = `${aspect.toFixed(2)} ${bull}`;
    assert.deepEqual(texts.map((t) => t.str), [String(100 - bull), '%', String(bull), '%'], at);
    const [red, green] = [COLORS.bear, COLORS.bull].map((color) => fills.find((b) => b.color === color)); assert.ok(red && green && red.x1 < green.x0, `${at}: the two signs`);
    for (const t of texts) assert.ok(t.x0 >= r.x - 0.5 && t.x1 <= r.x + r.w + 0.5 && t.y0 >= r.y - 0.5 && t.y1 <= r.y + r.h + 0.5, `${at}: "${t.str}" inside`);
    for (const a of texts) for (const b of texts) if (a !== b && a.str !== '%' && b.str !== '%') assert.ok(a.x1 <= b.x0 + 0.5 || b.x1 <= a.x0 + 0.5, `${at}: ${a.str} over ${b.str}`);
    // the side ahead: one rim, on its own card
    const mid = r.x + r.w / 2; assert.equal(strokes.length, lit ? 1 : 0, at); if (lit) assert.ok(strokes[0].color === (lit > 0 ? COLORS.bull : COLORS.bear) && (strokes[0].x0 + strokes[0].x1) / 2 > mid === lit > 0, at);
  }
});

test('the evidence: one, two or three of three bars filled, in no side\'s colour', () => {
  for (const aspect of [16 / 9, 0.75]) for (const step of [0, 1, 2, 3]) {
    const { fills } = cards(render(model(X(51, 0, step)), aspect)); assert.equal(fills.filter((b) => b.color === SCORE_BARS).length, step);
  }
  assert.ok(SCORE_BARS !== COLORS.bull && SCORE_BARS !== COLORS.bear);
});

test('quiet: a weight, not a call. Both percents have one ink; of the side ahead there is a little colour in its card and a thin, faint rim; the signs and the bars are faint; nothing after it on the picture is', () => {
  for (const aspect of SHAPES) for (const [bull, lit] of [[96, 1], [4, -1], [52, 0]]) {
    const f = pictureFrame(aspect, 2), c = recorder(), seen = [], { fill, stroke } = c;
    c.fill = () => { fill(); seen.push({ ...c.fills.at(-1), share: c.globalAlpha }); }; c.stroke = () => { stroke(); seen.push({ ...c.strokes.at(-1), rim: c.lineWidth, share: c.globalAlpha }); };
    const L = drawPip(c, model(X(bull, lit, 3)), { ...f, radius: 40 }), { r, texts } = cards({ c, L }), mine = seen.filter((b) => (b.y0 + b.y1) / 2 > r.y && (b.y0 + b.y1) / 2 < r.y + r.h && (b.x0 + b.x1) / 2 > r.x && (b.x0 + b.x1) / 2 < r.x + r.w), at = `${aspect.toFixed(2)} ${bull}`;
    assert.deepEqual([...new Set(texts.map((t) => t.color))], [COLORS.muted], at);
    const rim = mine.filter((b) => b.rim), sides = mine.filter((b) => !b.rim && [COLORS.bull, COLORS.bear].includes(b.color)), tint = mine.filter((b) => /^rgba?\(/.test(b.color) && !b.rim).map((b) => +(/([\d.]+)\)$/.exec(b.color)[1]));
    assert.equal(rim.length, lit ? 1 : 0, at); for (const b of rim) assert.ok(b.share <= 0.4 && b.rim <= Math.max(1, 0.02 * r.h), at);
    assert.equal(sides.length, 2, at); for (const b of sides) assert.equal(b.share, CALM.sign, at);
    const bars = mine.filter((b) => b.color === SCORE_BARS); assert.equal(bars.length, 3); for (const b of bars) assert.equal(b.share, CALM.bars);
    assert.ok(tint.every((a) => a <= 0.15), `${at}: ${tint}`); assert.equal(c.globalAlpha, 1, at);
  }
  assert.ok(CALM.fill <= 0.15 && CALM.rim <= 0.4 && CALM.sign < 1 && CALM.bars < 1);
});

test('nothing jumps: every percent has its size and its end at one place, whatever it says and whichever is ahead', () => {
  for (const aspect of SHAPES) {
    let was = null;
    for (const [bull, lit, step] of [[50, 0, 1], [62, 1, 3], [9, -1, 2], [91, 1, 1]]) {
      const x = cards(render(model(X(bull, lit, step)), aspect)), signs = x.texts.filter((t) => t.str === '%').map((t) => [t.x1, t.y0, t.size].map((v) => +v.toFixed(6))), nums = x.texts.filter((t) => /^\d/.test(t.str)).map((t) => t.size);
      if (was) assert.deepEqual([signs, nums], was); was = [signs, nums];
    }
  }
});

test('not known: a dash on both cards, no bar, no rim, the same picture otherwise; whatever is not whole is not known', () => {
  for (const aspect of [16 / 9, 0.75]) for (const s of [NONE, null, {}, 'x', { bullPct: 60, bearPct: 41 }, { bullPct: 59.9, bearPct: 40.1 }, { bullPct: NaN, bearPct: NaN }, { bullPct: 120, bearPct: -20 }]) {
    const a = render(model(s), aspect), x = cards(a); assert.deepEqual(x.texts.map((t) => t.str), ['—', '—']); assert.equal(x.strokes.length, 0);
    assert.equal(x.fills.filter((b) => b.color === SCORE_BARS || b.color === COLORS.bull || b.color === COLORS.bear).length, 0, 'no side\'s colour');
    assert.deepEqual(a.L.rows, render(model(X(62, 1)), aspect).L.rows, 'the same shape from the start');
  }
  assert.deepEqual(scoreOf(X(62, 1, 3)), { bull: 62, bear: 38, step: 3, lit: 1 }); assert.deepEqual(scoreOf({ ...X(62), step: 9, lit: 'up' }), { bull: 62, bear: 38, step: 0, lit: 0 });
});

test('the cards need no room of their own: at every shape the picture, its chart and every line are as without them; only the E / I line has them at its left, the six ones whole at its right', () => {
  let sign = null;
  for (const aspect of SHAPES) {
    const a = render(model(), aspect), b = render(model(X(62, 1)), aspect), at = aspect.toFixed(2);
    assert.deepEqual([a.L.chart, a.L.rows, a.L.line], [b.L.chart, b.L.rows, b.L.line], at);
    const up = (x) => x.c.texts.filter((t) => t.y1 < x.L.smc.y).map((t) => [t.str, t.x0, t.y0, t.size, t.color]); assert.deepEqual(up(a), up(b), at);
    const mine = cards(b), low = (x) => x.c.texts.filter((t) => t.y0 > x.L.smc.y), six = low(a), rest = low(b).filter((t) => !mine.texts.includes(t));
    assert.equal(mine.texts.length, 4); assert.deepEqual(rest.map((t) => t.str), six.map((t) => t.str), `${at}: the six cards say the same`);
    const edge = mine.r.x + mine.r.w + SCORE_GAP * mine.k * b.L.line; for (const t of rest) assert.ok(t.x0 >= edge - 0.5 && t.x1 <= b.L.smc.x + b.L.smc.w + 0.5, `${at}: ${t.str} right of the cards`);
    // smaller only where the line is too narrow, both alike (a text shrunk to its room is rounded to 0.1 px), and never by more than a quarter
    const was = Math.min(1, a.L.smc.w / (SIX * a.L.line)); rest.forEach((t, i) => assert.ok(Math.abs(t.size - six[i].size * (mine.k / was)) <= 0.2, `${at}: ${t.str} ${six[i].size} → ${t.size}`)); assert.ok(mine.k >= 0.75, `${at}: ${mine.k}`);
    if (aspect >= 1.8) assert.equal(mine.k, 1, at);
    const red = mine.fills.find((q) => q.color === COLORS.bear), of = (red.x1 - red.x0) / (mine.k * b.L.line); sign ??= of; assert.ok(Math.abs(of - sign) < 1e-6, `${at}: the sign as much smaller as the cards`);
  }
});

test('the window\'s shape gives back the picture\'s shape (no resize loop), and the cards do not change it', () => {
  for (let a = 1 / 2.39; a <= 2.39; a *= 1.03) {
    const f = pictureFrame(a, 2), shape = f.width / f.height, g = pictureFrame(baseAspect(shape, 2), 2);
    assert.ok(Math.abs(g.width / g.height - shape) / shape < 0.05, `${a.toFixed(3)}: ${shape.toFixed(3)} → ${(g.width / g.height).toFixed(3)}`);
    const again = pictureFrame(baseAspect(g.width / g.height, 2), 2); assert.ok(Math.abs(again.width / again.height - g.width / g.height) / shape < 0.05, `${a.toFixed(3)} settles`);
  }
  for (const aspect of SHAPES) assert.deepEqual(pictureFrame(aspect), { ...pictureSize(aspect), base: pictureSize(aspect).height });
});

/** The candles' bodies on a chart whose candles are `slot` px apart, left to right. */
const bodies = (calls, slot) => calls.filter(([n, , , w, , color]) => n === 'rect' && [COLORS.bull, COLORS.bear, COLORS.na].includes(color) && Math.abs(w - slot * CANDLE_BODY) < 1e-6).map(([, x, , w]) => [x, x + w]).sort((p, q) => p[0] - q[0]);
const drawn = (m, aspect, opts) => { const f = pictureFrame(aspect, 2), c = recorder(), L = drawPip(c, m, { ...f, radius: (10 * f.width) / 260, ...opts }); return { c, L, slot0: Math.max(5, 0.4 * L.line) }; };

test('zoomed out: narrower candles, a third more of them, the newest at the same edge; the chart\'s box and all that is not on it stay as they are', () => {
  for (const aspect of SHAPES) for (const level of [undefined, null]) {
    const m = model(X(62, 1), level === undefined ? {} : { level }), a = drawn(m, aspect), b = drawn(m, aspect, { zoom: PIP_ZOOM }), at = `${aspect.toFixed(2)} ${level}`;
    const room = a.L.chart.w, slot = Math.max(PIP_ZOOM * a.slot0, room / m.chart.candles.length), was = bodies(a.c.calls, a.slot0), now = bodies(b.c.calls, slot), right = a.L.chart.x + room;
    assert.deepEqual([was.length, now.length], [Math.floor(room / a.slot0), Math.min(m.chart.candles.length, Math.floor(room / slot + 1e-9))], at); assert.ok(now.length >= 1.3 * was.length || now.length === m.chart.candles.length, `${at}: ${was.length} → ${now.length}`);
    for (const [x, s] of [[was, a.slot0], [now, slot]]) { assert.ok(Math.abs(right - x.at(-1)[1] - (s - s * CANDLE_BODY) / 2) < 1e-6, `${at}: the newest at the right edge`); assert.ok(x[0][0] >= a.L.chart.x && x[0][0] < a.L.chart.x + 1.05 * s, `${at}: the chart is full`); }
    assert.deepEqual([a.L.chart, a.L.rows, a.L.head], [b.L.chart, b.L.rows, b.L.head]);
    const off = (x) => x.c.texts.filter((t) => t.y1 < x.L.chart.y || t.y0 > x.L.chart.y + x.L.chart.h).map((t) => [t.str, t.x0, t.y0, t.size, t.color]); assert.ok(off(a).length > 5); assert.deepEqual(off(a), off(b), at);
  }
});

test('the zoom never leaves a part of the chart empty that the candles could fill, never makes them wider, and is not there without its option or on the dashboard\'s chart', () => {
  const some = (n) => { const m = model(X(62, 1)); return { ...m, chart: { ...m.chart, candles: m.chart.candles.slice(-n) } }; };
  for (const aspect of [2.39, 0.75]) {
    const a = drawn(some(61), aspect, { zoom: 0.2 }), s = a.L.chart.w / 61, all = bodies(a.c.calls, s); assert.equal(all.length, 61, 'all of them'); assert.ok(all[0][0] - a.L.chart.x < s);
    for (const [m, zoom] of [[some(12), PIP_ZOOM], [some(61), undefined], [some(61), 1], [some(61), 0], [some(61), 3], [some(61), NaN]]) assert.deepEqual(drawn(m, aspect, { zoom }).c.calls, drawn(m, aspect).c.calls, `${m.chart.candles.length} ${zoom}`);
    assert.deepEqual(drawn(some(61), aspect, { view: { offset: 0 }, zoom: PIP_ZOOM }).c.calls, drawn(some(61), aspect, { view: { offset: 0 } }).c.calls);
  }
});

test('the floating window draws its candles zoomed out, and paints again when a shown number changes and only then', async () => {
  class FakeVideo { constructor() { this.style = {}; this.paused = true; this.readyState = 1; } setAttribute() {} addEventListener() {} play() { this.paused = false; return Promise.resolve(); } requestPictureInPicture() { return Promise.resolve({ width: 300, height: 400, addEventListener() {} }); } }
  const real = globalThis.document; globalThis.document = { createElement: (tag) => (tag === 'canvas' ? { width: 300, height: 150, ctx: recorder(), getContext() { return this.ctx; }, captureStream: () => ({}) } : new FakeVideo()), body: { append() {} }, pictureInPictureEnabled: true };
  let score = X(62, 1), now = 1_000_000; const pip = new VideoPip(() => {}, { source: () => model(score), now: () => now });
  try {
    await pip.open(); const shape = pip.canvas.width / pip.canvas.height; assert.ok(Math.abs(shape - 0.75) / 0.75 < 0.05, `fills the window: ${shape}`);
    const f = pictureFrame(pip.aspect, 2), slot = 0.4 * lineOf(f.width, f.base).line; pip.canvas.ctx.calls.length = 0; pip.refresh(true);
    assert.equal(PIP_ZOOM, 0.75); assert.ok(bodies(pip.canvas.ctx.calls, 0.75 * slot).length >= 30); assert.equal(bodies(pip.canvas.ctx.calls, slot).length, 0);
    const count = () => pip.canvas.ctx.calls.length, step = () => { now += 600; const n = count(); pip.refresh(); return count() > n; };
    assert.equal(step(), false); score = X(62, 1); assert.equal(step(), false, 'the same numbers, a new object');
    score = X(63, 1); assert.equal(step(), true); assert.equal(step(), false); score = { ...score, step: 3 }; assert.equal(step(), true); score = { ...score, lit: 0 }; assert.equal(step(), true); assert.equal(step(), false);
  } finally { await pip.close(); if (real === undefined) delete globalThis.document; else globalThis.document = real; }
});

test('boundaries: only canvas calls, no DOM, no advice', () => {
  const code = readFileSync(new URL('../src/ui/scoreDraw.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const bad of ['import', 'document', 'window', 'fetch', 'Date', 'Math.random']) assert.ok(!code.includes(bad), bad);
  for (const word of ['buy', 'sell', 'entry', 'stop', 'target', 'profit', 'signal', 'win', 'chance']) assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(code), word);
});
