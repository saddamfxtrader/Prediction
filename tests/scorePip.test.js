import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPip, COLORS, SMC_H, TREND_H, chartOf, smcOf, statusOf, volOf, pipLayout, lineOf, scoreExtra } from '../src/ui/pipDraw.js';
import { scoreOf, scoreRow, SCORE_BARS, SCORE_W, SCORE_GAP } from '../src/ui/scoreDraw.js';
import { pictureSize, pictureFrame, baseAspect, VideoPip } from '../src/ui/videoPip.js';
import { boardHeight, CHART_SHARE } from '../src/ui/chartBoard.js';
import { trendOf } from '../src/ui/adxCard.js';

/*
 * The structure score's two cards (src/ui/scoreDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call, at
 * every picture shape: Bearish % left, Bullish % right, the evidence between them; beside the six state cards, or in a row of their own in a
 * picture that is not wide. Without the model's `score` key the picture is what it always was, call for call.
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
  const f = pictureFrame(aspect, 2, m.score !== undefined), c = recorder(), L = drawPip(c, m, { ...f, radius: (10 * f.width) / 260 });
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|Infinity|null|\[object/);
  for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  assert.equal(c.stack.length, 0); return { c, L, f };
}
/** The score's own texts and boxes: in its row, or left of the six cards. */
function cards({ c, L, f }) {
  const own = scoreRow(f.width, f.height), r = own ? L.rows[1] : { ...L.smc, w: SCORE_W * L.line }, inside = (b) => (b.y0 + b.y1) / 2 > r.y && (b.y0 + b.y1) / 2 < r.y + r.h && (b.x0 + b.x1) / 2 < r.x + r.w && (b.x0 + b.x1) / 2 > r.x;
  return { own, r, texts: c.texts.filter(inside), fills: c.fills.filter(inside), strokes: c.strokes.filter(inside) };
}

test('without the key the picture is what it always was, call for call, at every shape', () => {
  for (const aspect of SHAPES) {
    const f = pictureFrame(aspect, 2), a = recorder(), b = recorder(), o = { ...f, radius: 40 };
    drawPip(a, model(), o); drawPip(b, { ...model(), score: undefined }, o);
    assert.deepEqual(a.calls, b.calls); assert.deepEqual(f, pictureFrame(aspect, 2, false));
  }
});

test('Bearish % left in red with ▼, Bullish % right in green with ▲, their sum 100, at every shape; in a row of their own with their names', () => {
  for (const aspect of SHAPES) for (const [bull, lit] of [[62, 1], [38, -1], [50, 0], [7, -1], [100, 1], [0, -1]]) {
    const { own, r, texts, fills, strokes } = cards(render(model(X(bull, lit)), aspect)), at = `${aspect.toFixed(2)} ${bull}`;
    assert.deepEqual(texts.map((t) => t.str), own ? [String(100 - bull), '%', 'BEARISH', String(bull), '%', 'BULLISH'] : [String(100 - bull), '%', String(bull), '%'], at);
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
    const a = render(model(s), aspect), x = cards(a); assert.deepEqual(x.texts.map((t) => t.str).filter((t) => !/ISH/.test(t)), ['—', '—']); assert.equal(x.strokes.length, 0);
    assert.equal(x.fills.filter((b) => b.color === SCORE_BARS || b.color === COLORS.bull || b.color === COLORS.bear).length, 0, 'no side\'s colour');
    assert.deepEqual(a.L.rows, render(model(X(62, 1)), aspect).L.rows, 'the same shape from the start');
  }
  assert.deepEqual(scoreOf(X(62, 1, 3)), { bull: 62, bear: 38, step: 3, lit: 1 }); assert.deepEqual(scoreOf({ ...X(62), step: 9, lit: 'up' }), { bull: 62, bear: 38, step: 0, lit: 0 });
});

test('a wide picture keeps its size, its chart and every line: only the E / I line has the cards at its left, the six ones whole at its right', () => {
  for (const aspect of [2.39, 2, 16 / 9, 1.6]) {
    const a = render(model(), aspect), b = render(model(X(62, 1)), aspect); if (scoreRow(b.f.width, b.f.height)) continue;
    assert.deepEqual([a.f.width, a.f.height], [b.f.width, b.f.height]); assert.deepEqual(a.L.chart, b.L.chart); assert.deepEqual(a.L.rows, b.L.rows);
    const up = (x) => x.c.texts.filter((t) => t.y1 < x.L.smc.y).map((t) => [t.str, t.x0, t.y0, t.size, t.color]); assert.deepEqual(up(a), up(b));
    const low = (x) => x.c.texts.filter((t) => t.y0 > x.L.smc.y).map((t) => t.str), six = low(a), all = low(b); for (const s of six) assert.ok(all.includes(s), s); assert.equal(all.length, six.length + 4);
    const edge = b.L.smc.x + (SCORE_W + SCORE_GAP) * b.L.line; for (const t of b.c.texts.filter((q) => q.y0 > b.L.smc.y && !cards(b).texts.includes(q))) assert.ok(t.x0 >= edge - 0.5 && t.x1 <= b.L.smc.x + b.L.smc.w + 0.5, `${t.str} right of the cards`);
  }
});

test('a picture that is not wide is one row taller: the chart and the lines keep their height, never past the tallest window', () => {
  let rows = 0;
  for (const aspect of SHAPES) {
    const a = pictureFrame(aspect, 2), b = pictureFrame(aspect, 2, true); assert.deepEqual([a.width, a.base], [b.width, b.base]); assert.ok(b.width / b.height >= 1 / 2.39 - 1e-3);
    if (!scoreRow(a.width, a.height)) { assert.equal(a.height, b.height); continue; }
    rows++; const row = scoreExtra(a.width, a.height, a.base); assert.equal(row, Math.round(SMC_H * lineOf(a.width, a.base).line));
    const x = render(model(), aspect), y = render(model(X(62, 1)), aspect); assert.equal(y.L.rows.length, x.L.rows.length + 1);
    if (b.height === a.height + row) assert.ok(Math.abs(x.L.chart.h - y.L.chart.h) <= 2, `${aspect}: ${x.L.chart.h} → ${y.L.chart.h}`); else assert.ok(aspect < 0.45, 'only the tallest shape has no room to grow');
    assert.deepEqual(y.L.rows.slice(2).map((r) => r.h), x.L.rows.slice(1).map((r) => r.h));
  }
  assert.ok(rows >= 4);
  // the size of a picture without the cards or the engines is what it was
  for (const aspect of SHAPES) assert.deepEqual(pictureFrame(aspect), { ...pictureSize(aspect), base: pictureSize(aspect).height });
});

test('the window\'s shape gives back the picture\'s shape with the cards (no resize loop)', () => {
  for (let a = 1 / 2.39; a <= 2.39; a *= 1.03) {
    const f = pictureFrame(a, 2, true), shape = f.width / f.height, g = pictureFrame(baseAspect(shape, 2, true), 2, true);
    assert.ok(Math.abs(g.width / g.height - shape) / shape < 0.05, `${a.toFixed(3)}: ${shape.toFixed(3)} → ${(g.width / g.height).toFixed(3)}`);
    const again = pictureFrame(baseAspect(g.width / g.height, 2, true), 2, true); assert.ok(Math.abs(again.width / again.height - g.width / g.height) / shape < 0.05, `${a.toFixed(3)} settles`);
  }
});

test('the floating window paints again when a shown number changes and only then; the dashboard\'s chart stays as high', async () => {
  class FakeVideo { constructor() { this.style = {}; this.paused = true; this.readyState = 1; } setAttribute() {} addEventListener() {} play() { this.paused = false; return Promise.resolve(); } requestPictureInPicture() { return Promise.resolve({ width: 300, height: 400, addEventListener() {} }); } }
  const real = globalThis.document; globalThis.document = { createElement: (tag) => (tag === 'canvas' ? { width: 300, height: 150, ctx: recorder(), getContext() { return this.ctx; }, captureStream: () => ({}) } : new FakeVideo()), body: { append() {} }, pictureInPictureEnabled: true };
  let score = X(62, 1), now = 1_000_000; const pip = new VideoPip(() => {}, { source: () => model(score), now: () => now });
  try {
    await pip.open(); const shape = pip.canvas.width / pip.canvas.height; assert.ok(Math.abs(shape - 0.75) / 0.75 < 0.05, `fills the window: ${shape}`);
    const count = () => pip.canvas.ctx.calls.length, step = () => { now += 600; const n = count(); pip.refresh(); return count() > n; };
    assert.equal(step(), false); score = X(62, 1); assert.equal(step(), false, 'the same numbers, a new object');
    score = X(63, 1); assert.equal(step(), true); assert.equal(step(), false); score = { ...score, step: 3 }; assert.equal(step(), true); score = { ...score, lit: 0 }; assert.equal(step(), true); assert.equal(step(), false);
  } finally { await pip.close(); if (real === undefined) delete globalThis.document; else globalThis.document = real; }
  for (const [w, fill, dpr] of [[412, 673, 2.625], [396, 673, 2.625], [360, 560, 3], [768, 900, 2], [1280, 560, 1], [1920, 700, 1]]) {
    const was = boardHeight(w, fill, dpr), h = boardHeight(w, fill, dpr, true), chart = (hh, rows) => pipLayout(Math.round(w * dpr), Math.round(hh * dpr), 10 * dpr, rows.length, Math.round(hh * dpr), rows).chart.h, base = [SMC_H, TREND_H, 1, 1], own = scoreRow(Math.round(w * dpr), Math.round(h * dpr));
    assert.ok(Math.abs(chart(h, own ? [SMC_H, ...base] : base) - CHART_SHARE * chart(fill, base)) <= 2 * dpr + 1, `${w}×${fill}`); assert.ok(own ? h > was : h === was, `${w}×${fill}: ${was} → ${h}`);
  }
});

test('boundaries: only canvas calls, no DOM, no advice', () => {
  const code = readFileSync(new URL('../src/ui/scoreDraw.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const bad of ['import', 'document', 'window', 'fetch', 'Date', 'Math.random']) assert.ok(!code.includes(bad), bad);
  for (const word of ['buy', 'sell', 'entry', 'stop', 'target', 'profit', 'signal', 'win', 'chance']) assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(code), word);
});
