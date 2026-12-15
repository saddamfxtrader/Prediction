import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The phone's floating window (video Picture-in-Picture): the M5 chart and the E / I line of
 * M1 · M5 · M15, the layout and the drawing. The drawing runs on a fake 2D context that
 * records every call, so the tests can check that each text stays inside the area the rounded
 * corners cannot reach, that no two texts overlap, and that nothing prints undefined / NaN.
 */

// ---------- fake DOM (only what VideoPip touches) ----------
const BAD = /undefined|NaN|Infinity|null|\[object/;

/**
 * A 2D context that records calls. Text width = 0.6 × font size per character. Paths are kept too:
 * `shapes` holds every fill / stroke of a path ({ kind, color, alpha, lineWidth, pts }, the points
 * of its moveTo / lineTo / arcTo, a rect's two corners) and `bars` every fillRect with its colour.
 */
function recorder() {
  const calls = [];
  const texts = [];
  const shapes = [];
  const bars = [];
  let path = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts, shapes, bars,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, baseline: this.textBaseline, alpha: this.globalAlpha, color: this.fillStyle });
      calls.push(['fillText', x, y]);
    },
  };
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'clip', 'setTransform']) {
    ctx[name] = (...args) => { calls.push([name, ...args]); };
  }
  ctx.fillRect = (x, y, w, h) => { bars.push({ x, y, w, h, color: ctx.fillStyle, alpha: ctx.globalAlpha }); calls.push(['fillRect', x, y, w, h]); };
  ctx.beginPath = () => { path = []; calls.push(['beginPath']); };
  ctx.moveTo = (x, y) => { path.push([x, y]); calls.push(['moveTo', x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); calls.push(['lineTo', x, y]); };
  ctx.arcTo = (x1, y1, x2, y2, r) => { path.push([x1, y1], [x2, y2]); calls.push(['arcTo', x1, y1, x2, y2, r]); };
  ctx.fill = () => { shapes.push({ kind: 'fill', color: ctx.fillStyle, alpha: ctx.globalAlpha, pts: path.slice() }); calls.push(['fill']); };
  ctx.stroke = () => { shapes.push({ kind: 'stroke', color: ctx.strokeStyle, alpha: ctx.globalAlpha, lineWidth: ctx.lineWidth, pts: path.slice() }); calls.push(['stroke']); };
  // a rectangle added to the path, with the colour it will be filled in (the charts' candles)
  ctx.rect = (...args) => { path.push([args[0], args[1]], [args[0] + args[2], args[1] + args[3]]); calls.push(['rect', ...args, ctx.fillStyle, ctx.globalAlpha]); };
  return ctx;
}

class FakeCanvas {
  constructor() { this.width = 300; this.height = 150; this.ctx = recorder(); }
  getContext() { return this.ctx; }
  captureStream() { return {}; }
}
class FakeVideo {
  constructor() { this.style = {}; this.paused = true; this.readyState = 1; this.events = {}; }
  setAttribute() {}
  addEventListener(type, fn) { (this.events[type] ??= []).push(fn); }
  play() { this.paused = false; return Promise.resolve(); }
  requestPictureInPicture() { return Promise.resolve({ ...FakeVideo.window, addEventListener() {} }); }
}
FakeVideo.window = { width: 400, height: 225 }; // the floating window the phone opens (CSS px)
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeVideo()),
  body: { append() {} },
  pictureInPictureEnabled: true,
};

const { drawPip, pipLayout, cornerPad, CORNER_CSS, COLORS, smcOf, chartOf, leftText, structureLines } = await import('../src/ui/pipDraw.js');
const { VideoPip, pictureSize, windowCssWidth } = await import('../src/ui/videoPip.js');

const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const M5 = 300_000, T = Date.UTC(2026, 0, 5, 10);
/** n finished M5 candles before T, alternating up and down, then the running one. */
const candles = (n) => Array.from({ length: n }, (_, i) => {
  const o = 100_000 + 20 * Math.sin(i / 3);
  const c = o + (i % 2 ? -15 : 15);
  return { t: T - (n - i) * M5, o, h: Math.max(o, c) + 8, l: Math.min(o, c) - 8, c };
});
const running = { t: T, o: 100_010, h: 100_060, l: 99_990, c: 100_040 };
// A structure as the engine reports it (src/analyzers/structure.js shownStructure): the latest BOS and
// CHoCH, +1 up / −1 down / 0 none yet, the times of their candles, and the CHoCHs in a row with no BOS.
/** CHoCH▲ at 5, then a BOS▲ at 10: the way up is confirmed. */
const UP = { bos: 1, choch: 1, bosT: 10, chochT: 5, run: 0 };
/** CHoCH▼ at 5, then a BOS▼ at 10. */
const DOWN = { bos: -1, choch: -1, bosT: 10, chochT: 5, run: 0 };
/** BOS▼ at 5, then a CHoCH▲ at 9: it turned up, nothing has confirmed it yet. */
const TURN_UP = { bos: -1, choch: 1, bosT: 5, chochT: 9, run: 1 };
/** BOS▲ at 5, a CHoCH▼ at 9, a CHoCH▲ at 12: a turn that failed and came back (a whipsaw). */
const WHIP_UP = { bos: 1, choch: 1, bosT: 5, chochT: 12, run: 2 };
/** M1 · M5 · M15: E is up on all three; I is down on M1, turned up on M5, a whipsaw up on M15. */
const SMC = {
  M1: { external: UP, internal: DOWN },
  M5: { external: UP, internal: TURN_UP },
  M15: { external: UP, internal: WHIP_UP },
};
/** 3 min 42 s left until the running candle closes. */
const LEFT = 222;
const model = (extra = {}) => ({ live: true, chart: chartOf(candles(60), running, 'M5', [], LEFT), smc: smcOf(SMC), ...extra });
/** The prices written on the chart: "99,990" → 99990. */
const pricesOf = (c) => c.texts.filter((t) => /^\d{1,3}(,\d{3})+$/.test(t.str)).map((t) => Number(t.str.replace(/,/g, '')));

test('layout: the chart and one line under it fill the picture inside the corner margin, at every shape', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const radius of [0, 60, 140]) {
      const L = pipLayout(width, height, radius);
      assert.deepEqual(Object.keys(L).sort(), ['chart', 'line', 'pad', 'rows', 'smc']);
      assert.deepEqual(L.rows, [L.smc], 'one line: the E / I line');
      for (const r of [L.chart, L.smc]) {
        assert.equal(r.x, L.pad);
        assert.equal(r.w, width - 2 * L.pad);
        assert.ok(r.h > 0, `${aspect}`);
      }
      assert.equal(L.chart.y, L.pad);
      assert.ok(L.smc.y > L.chart.y + L.chart.h, 'a gap under the chart');
      assert.equal(L.smc.y + L.smc.h, height - L.pad);
      assert.ok(L.chart.h > height / 2, `the chart is most of the picture at ${aspect}`);
      // the content rectangle's corner lies inside the rounded corner, so nothing is cut
      assert.ok(Math.SQRT2 * Math.max(0, radius - L.pad) <= radius, `corner safe at ${aspect}, r ${radius}`);
    }
  }
  assert.equal(cornerPad(0), 2);
  assert.ok(cornerPad(100) >= 100 * (1 - Math.SQRT1_2));
});

test('layout: more lines go above the E / I line, which stays one line at the very bottom', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    const one = pipLayout(width, height, 80), three = pipLayout(width, height, 80, 3);
    assert.deepEqual(three.smc, one.smc, 'the E / I line does not move');
    assert.equal(three.rows[0], three.smc, 'the lowest line is the E / I line');
    assert.equal(three.rows.length, 3);
    for (let k = 1; k < 3; k++) {
      const [below, above] = [three.rows[k - 1], three.rows[k]];
      assert.deepEqual([above.x, above.w, above.h], [below.x, below.w, below.h]);
      assert.ok(above.y + above.h < below.y, 'above the one before, with a gap');
    }
    assert.ok(three.chart.y + three.chart.h < three.rows[2].y && three.chart.h > 0, 'the chart above all of them');
    assert.ok(three.chart.h < one.chart.h);
  }
  assert.deepEqual(pipLayout(1280, 720, 0, 0), pipLayout(1280, 720, 0), 'at least the E / I line');
  // drawn: a line of another strategy (model.lines) above the E / I line, nothing else moves
  const extra = [{ text: 'X', color: COLORS.info }, { text: 'TEST▲', color: COLORS.bull }];
  for (const aspect of SHAPES) {
    const c = checkDrawing(model({ lines: [extra, [], null] }), aspect, 80, `lines @ ${aspect.toFixed(2)}`);
    const { width, height } = pictureSize(aspect);
    const L = pipLayout(width, height, 80, 2);
    const yOf = (str) => { const t = c.texts.find((x) => x.str === str); return (t.y0 + t.y1) / 2; };
    assert.ok(Math.abs(yOf('X') - (L.rows[1].y + L.rows[1].h / 2)) < 1e-6 && Math.abs(yOf('TEST▲') - yOf('X')) < 1e-6, 'the new line');
    for (const str of ['E', '·', 'I']) assert.ok(Math.abs(yOf(str) - (L.smc.y + L.smc.h / 2)) < 1e-6, `${str}: still at the very bottom`);
    const { marks } = smcShapes(c, L);
    assert.equal(marks.length, 6, 'its six marks are in the same line');
  }
});

test('picture size: about the same pixel count at every shape, within Android limits', () => {
  assert.deepEqual(pictureSize(16 / 9), { width: 1280, height: 720 });
  for (const a of SHAPES) {
    const { width, height } = pictureSize(a);
    assert.ok(Math.abs(width * height - 1280 * 720) / (1280 * 720) < 0.01, `${a}`);
  }
  assert.deepEqual(pictureSize(10), pictureSize(2.39));
  assert.deepEqual(pictureSize(0), pictureSize(16 / 9));
});

/** Every text inside the corner-safe area, no two texts overlapping, no bad text or coordinates. */
function checkDrawing(m, aspect, radius, label) {
  const { width, height } = pictureSize(aspect);
  const c = recorder();
  const L = drawPip(c, m, { width, height, radius });
  const e = 0.5;
  for (const t of c.texts) {
    assert.doesNotMatch(t.str, BAD, `${label}: ${t.str}`);
    assert.equal(t.baseline, 'middle');
    assert.ok(t.x0 >= L.pad - e && t.x1 <= width - L.pad + e, `${label}: "${t.str}" off the sides`);
    assert.ok(t.y0 >= L.pad - e && t.y1 <= height - L.pad + e, `${label}: "${t.str}" off the top/bottom`);
    assert.ok(t.size >= 8, `${label}: "${t.str}" shrunk to ${t.size.toFixed(1)}px`);
  }
  for (let i = 0; i < c.texts.length; i++) {
    for (let j = i + 1; j < c.texts.length; j++) {
      const a = c.texts[i], b = c.texts[j];
      const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > e && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > e;
      assert.ok(!overlap, `${label}: "${a.str}" overlaps "${b.str}"`);
    }
  }
  for (const [name, ...args] of c.calls) {
    for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${label}: ${name} got ${x}`);
  }
  return c;
}

test('drawing: only the M5 chart and the E / I line, clear of the corners, at every shape', () => {
  for (const aspect of SHAPES) {
    for (const [name, m] of [['data', model()], ['empty', {}], ['no structure', model({ smc: smcOf(null) })]]) {
      const c = checkDrawing(m, aspect, 80, `${name} @ ${aspect.toFixed(2)}`);
      const strs = c.texts.map((t) => t.str);
      assert.ok(!strs.some((x) => /M15|%/.test(x)), `${name}: nothing of M15 is drawn`);
      if (name === 'empty') assert.ok(strs.includes('no data yet'));
      if (name === 'data') {
        // the chart: its label, the time left until the running candle closes, the lowest price shown
        assert.deepEqual(strs.slice(0, 2), ['M5', '3:42']);
        assert.deepEqual(pricesOf(c), [Number(strs[2].replace(',', ''))], 'one price: the lowest');
        assert.ok(pricesOf(c)[0] <= 99_990, strs[2]);
        // the line: I and its three timeframes (the whipsaw's ~ after its M15), then E and its three
        assert.deepEqual(strs.slice(3), ['I', '1', '5', '15', '~', '·', 'E', '1', '5', '15']);
      }
      if (name === 'no structure') assert.deepEqual(strs.slice(3), ['I', '1', '5', '15', '·', 'E', '1', '5', '15']);
    }
  }
});

/**
 * The E / I line's drawn shapes, inside the line's box: the marks (a triangle; solid = a fill, hollow = a
 * stroke), the level bars (no break / no data) and the pills (a rounded fill), each with its box.
 */
function smcShapes(c, L) {
  const inRow = (y) => y >= L.smc.y - 1e-6 && y <= L.smc.y + L.smc.h + 1e-6;
  const box = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const own = c.shapes.map((sh, i) => ({ ...sh, i })).filter((sh) => sh.pts.length && sh.pts.every(([, y]) => inRow(y)));
  const marks = own.filter((sh) => sh.pts.length === 3).map((sh) => ({ ...box(sh.pts), i: sh.i, up: sh.pts[0][1] < sh.pts[1][1], hollow: sh.kind === 'stroke', color: sh.color, lineWidth: sh.lineWidth }))
    .sort((p, q) => p.x0 - q.x0);
  const pills = own.filter((sh) => sh.pts.length > 3 && sh.kind === 'fill').map((sh) => ({ ...box(sh.pts), i: sh.i, color: sh.color }))
    .sort((p, q) => p.x0 - q.x0);
  const bars = c.bars.filter((b) => inRow(b.y) && inRow(b.y + b.h)).map((b) => ({ x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h, color: b.color }))
    .sort((p, q) => p.x0 - q.x0);
  return { marks, pills, bars };
}
/** The line's six cells left to right as ▲ ▼ (solid: a BOS), △ ▽ (hollow: a CHoCH), – (no break / no data). */
function glyphs(c, L) {
  const { marks, bars } = smcShapes(c, L);
  return [...marks.map((m) => ({ x: m.x0, g: m.up ? (m.hollow ? '△' : '▲') : (m.hollow ? '▽' : '▼') })), ...bars.map((b) => ({ x: b.x0, g: '–' }))]
    .sort((p, q) => p.x - q.x).map((m) => m.g);
}
/** The row of E or I in smcOf's rows (they come in the order the line shows them: I, then E). */
const rowOf = (rows, key) => rows.find((r) => r.key === key);
/** "#rrggbb" at opacity a, the way the pills are painted. */
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

test('E / I line: per timeframe a solid mark for a BOS, a hollow one for a CHoCH, a level bar for none; a ~ for a whipsaw', () => {
  const c = recorder();
  const L = drawPip(c, model(), { width: 1280, height: 720 });
  const { marks, bars } = smcShapes(c, L);
  // I on the left (M1 down, M5 and M15 turned up), E on the right (all up)
  assert.deepEqual(glyphs(c, L), ['▼', '△', '△', '▲', '▲', '▲']);
  assert.equal(bars.length, 0);
  // the colours: green up, red down, at every mark
  assert.deepEqual(marks.map((m) => m.color), [COLORS.bear, COLORS.bull, COLORS.bull, COLORS.bull, COLORS.bull, COLORS.bull]);
  // a hollow mark is an outline of the same size inside the solid one's box, drawn with round joins
  const solid = marks[3], hollow = marks[1];
  assert.equal(solid.lineWidth, undefined);
  assert.ok(hollow.lineWidth >= 1.5);
  const hw = (m) => m.x1 - m.x0, hh = (m) => m.y1 - m.y0;
  assert.ok(hw(hollow) <= hw(solid) + 1e-9 && hh(hollow) <= hh(solid) + 1e-9 && hw(hollow) > 0.8 * hw(solid), 'the same size, its outline kept inside');
  assert.ok(marks.every((m) => Math.abs(hh(m) - hh(solid)) <= 0.5 * hh(solid)), 'one size across the line');
  assert.equal(c.lineJoin, 'round');
  // a triangle: up has its tip on top, down at the bottom
  assert.ok(!marks[0].up && marks[3].up);
  // the whipsaw: an amber ~ right after the cell it belongs to (I's M15), nothing for the others
  const tilde = c.texts.filter((t) => t.str === '~');
  assert.equal(tilde.length, 1);
  assert.equal(tilde[0].color, COLORS.poc);
  assert.ok(Math.abs(tilde[0].x0 - marks[2].x1) < 0.4 * hw(marks[2]) + 1, 'next to the M15 mark of I');
  // the tags 1 / 5 / 15, small and muted, before each mark; E and I muted too
  for (const t of c.texts.filter((x) => ['1', '5', '15', 'E', 'I', '·'].includes(x.str))) assert.equal(t.color, COLORS.muted, t.str);
  const tags = c.texts.filter((t) => ['1', '5', '15'].includes(t.str));
  assert.equal(tags.length, 6);
  const big = c.texts.find((t) => t.str === 'E');
  assert.ok(tags.every((t) => t.size < big.size), 'the tags are smaller than E / I');
  tags.forEach((t, k) => assert.ok(t.x1 <= marks[k].x0 + 0.5, `tag ${t.str} comes before its mark`));
  // I (internal) is on the left, E (external) on the right: all of I's texts and marks before E's
  const iTag = c.texts.find((t) => t.str === 'I'), eTag = c.texts.find((t) => t.str === 'E');
  assert.ok(iTag.x1 < marks[0].x0 && marks[2].x1 < eTag.x0 && eTag.x1 < marks[3].x0, 'I, its three marks, then E and its three');
  // no font glyph is used for a mark: a phone without them would draw boxes
  assert.ok(!c.texts.some((t) => /[▲▼△▽–−-]/.test(t.str)));
});

test('E / I line: no break yet or no data is a level grey bar, never a font\'s dash', () => {
  const none = { bos: 0, choch: 0, bosT: null, chochT: null, run: 0 };
  for (const [name, smc] of [['no structure', smcOf(null)], ['no break yet', smcOf({ M1: { external: none, internal: none }, M5: { external: none, internal: none }, M15: { external: none, internal: none } })]]) {
    const c = recorder();
    const L = drawPip(c, model({ smc }), { width: 1280, height: 720 });
    const { marks, bars, pills } = smcShapes(c, L);
    assert.equal(marks.length, 0, name);
    assert.equal(pills.length, 0, name);
    assert.deepEqual(glyphs(c, L), ['–', '–', '–', '–', '–', '–'], name);
    assert.ok(bars.every((b) => b.color === COLORS.na), name);
    // level with the middle of a triangle's height, so the line reads as one
    for (const b of bars) assert.ok(Math.abs((b.y0 + b.y1) / 2 - (L.smc.y + L.smc.h / 2)) < 1e-6, `${name}: centred`);
    assert.ok(!c.texts.some((t) => /[–−-]/.test(t.str)));
  }
  // a mix: M1 of E has no data, M15 of I has no break yet
  const c = recorder();
  const L = drawPip(c, model({ smc: smcOf({ M1: null, M5: SMC.M5, M15: { external: UP, internal: none } }) }), { width: 1280, height: 720 });
  assert.deepEqual(glyphs(c, L), ['–', '△', '–', '–', '▲', '▲']);
});

test('E / I line: a pill behind the marks that lean one way: over all three, or over M5 and M15 only', () => {
  const c = recorder();
  const L = drawPip(c, model(), { width: 1280, height: 720 });
  const { marks, pills } = smcShapes(c, L);
  assert.equal(pills.length, 2);
  const [i, e] = pills; // I is on the left, E on the right
  // I: M1 is down (a pullback against M5 and M15, which are up and wait for a BOS): a lighter pill over M5 and M15
  assert.equal(i.color, rgba(COLORS.bull, 0.09));
  assert.ok(i.x0 > marks[0].x1, 'I: M1 is left out');
  assert.ok(i.x0 < marks[1].x0 && i.x1 > marks[2].x1, 'I: over M5 and M15');
  const tilde = c.texts.find((t) => t.str === '~');
  assert.ok(i.x1 >= tilde.x1 - 0.5, 'I: the ~ is inside it');
  assert.ok(i.x1 < marks[3].x0, 'I: not over E');
  // E: M1 · M5 · M15 all up and all confirmed: one pill over the three, the strong one
  assert.equal(e.color, rgba(COLORS.bull, 0.32));
  assert.ok(e.x0 < marks[3].x0 && e.x1 > marks[5].x1, 'E: over the three marks');
  assert.ok(e.x0 > marks[2].x1, 'E: not over I');
  // a pill is drawn first, so the marks stay on top
  assert.ok(i.i < marks[1].i && e.i < marks[3].i);
  // inside the line, rounded
  for (const p of pills) assert.ok(p.y0 >= L.smc.y - 1e-6 && p.y1 <= L.smc.y + L.smc.h + 1e-6 && p.y1 - p.y0 > 0.7 * L.smc.h, 'inside the line, nearly its height');
  // the colour follows the side: all down is red
  const down = smcOf({ M1: { external: DOWN, internal: DOWN }, M5: { external: DOWN, internal: DOWN }, M15: { external: DOWN, internal: DOWN } });
  const d = recorder();
  drawPip(d, model({ smc: down }), { width: 1280, height: 720 });
  assert.deepEqual(smcShapes(d, L).pills.map((p) => p.color), [rgba(COLORS.bear, 0.32), rgba(COLORS.bear, 0.32)]);
  // not all the cells confirmed (a CHoCH under it): the pill is lighter
  const wait = smcOf({ M1: { external: UP, internal: UP }, M5: { external: UP, internal: UP }, M15: { external: TURN_UP, internal: UP } });
  const w = recorder();
  drawPip(w, model({ smc: wait }), { width: 1280, height: 720 });
  assert.deepEqual(smcShapes(w, L).pills.map((p) => p.color), [rgba(COLORS.bull, 0.32), rgba(COLORS.bull, 0.15)], 'I confirmed on the left, E waiting on the right');
  // none when the timeframes do not lean one way
  const split = smcOf({ M1: { external: UP, internal: UP }, M5: { external: DOWN, internal: UP }, M15: { external: UP, internal: DOWN } });
  const sp = recorder();
  drawPip(sp, model({ smc: split }), { width: 1280, height: 720 });
  assert.equal(smcShapes(sp, L).pills.length, 0);
});

test('E / I line: the widest line (six hollow marks, six ~, two pills) is still one line inside its box, at every shape', () => {
  const W = { bos: 1, choch: 1, bosT: 5, chochT: 12, run: 2 };
  const widest = smcOf({ M1: { external: W, internal: W }, M5: { external: W, internal: W }, M15: { external: W, internal: W } });
  assert.deepEqual(widest.map((r) => r.cells.map((x) => x.whipsaw)), [[true, true, true], [true, true, true]]);
  const states = [['widest', widest], ['data', smcOf(SMC)], ['unknown', smcOf(null)]];
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const [name, smc] of states) {
      const label = `${name} @ ${aspect.toFixed(2)}`;
      const c = checkDrawing(model({ smc }), aspect, 80, label);
      const S = pipLayout(width, height, 80).smc;
      const mid = S.y + S.h / 2;
      const row = c.texts.slice(3);
      assert.ok(row.length >= 9, label);
      // every text of the line is on the line's level: the tags a little above it, the rest on it
      for (const t of row) {
        assert.ok((t.y0 + t.y1) / 2 <= mid + 1e-6 && (t.y0 + t.y1) / 2 >= mid - 0.2 * S.h, `${label}: "${t.str}" on the line`);
        assert.ok(t.x0 >= S.x - 0.5 && t.x1 <= S.x + S.w + 0.5, `${label}: "${t.str}" fits the width`);
      }
      const { marks, bars, pills } = smcShapes(c, { smc: S });
      assert.equal(marks.length + bars.length, 6, label);
      for (const sh of [...marks, ...bars, ...pills]) {
        assert.ok(sh.x0 >= S.x - 0.5 && sh.x1 <= S.x + S.w + 0.5, `${label}: a shape off the line's width`);
        assert.ok(sh.y0 >= S.y - 1e-6 && sh.y1 <= S.y + S.h + 1e-6, `${label}: a shape off the line's height`);
      }
      // the marks do not run into each other, nor into a text, and keep to their order
      const all = [...marks, ...bars].sort((p, q) => p.x0 - q.x0);
      for (let k = 1; k < all.length; k++) assert.ok(all[k].x0 >= all[k - 1].x1 - 1e-6, `${label}: marks overlap`);
      for (const t of row.filter((x) => x.str !== '~')) for (const m of all) {
        assert.ok(t.x1 <= m.x0 + 0.5 || t.x0 >= m.x1 - 0.5, `${label}: "${t.str}" runs into a mark`);
      }
    }
  }
});

test('E / I cells: BOS when the latest break confirms its way, CHoCH while it does not, a whipsaw after two CHoCHs in a row', () => {
  const none = { bos: 0, choch: 0, bosT: null, chochT: null, run: 0 };
  const cell = (x) => { const e = rowOf(smcOf({ M1: { external: x }, M5: null, M15: null }), 'E'); return { dir: e.cells[0].dir, state: e.cells[0].state, whipsaw: e.cells[0].whipsaw }; };
  const is = (x, dir, state, whipsaw = false) => assert.deepEqual(cell(x), { dir, state, whipsaw }, JSON.stringify(x));
  is(UP, 1, 'bos');
  is(DOWN, -1, 'bos');
  is(TURN_UP, 1, 'choch');
  is({ bos: 1, choch: -1, bosT: 5, chochT: 9, run: 1 }, -1, 'choch');
  is(WHIP_UP, 1, 'choch', true);
  is({ bos: -1, choch: -1, bosT: 5, chochT: 12, run: 2 }, -1, 'choch', true);
  // a trend whose first break was a BOS has no CHoCH yet: confirmed
  is({ bos: 1, choch: 0, bosT: 5, chochT: null, run: 0 }, 1, 'bos');
  is({ bos: -1, choch: 0, bosT: 5, chochT: null, run: 0 }, -1, 'bos');
  is(none, 0, 'none');
  // a BOS of the CHoCH's way but from before it (BOS▲, CHoCH▼, CHoCH▲) does not confirm it
  is({ bos: 1, choch: 1, bosT: 5, chochT: 12, run: 1 }, 1, 'choch');
  // the BOS after the CHoCH confirms it; the whipsaw is over
  is({ bos: 1, choch: 1, bosT: 15, chochT: 12, run: 0 }, 1, 'bos');
  is({ bos: 1, choch: 1, bosT: 15, chochT: 12, run: 3 }, 1, 'bos'); // confirmed: never a whipsaw
  // without times the way alone tells: the same way is confirmed, the other is a turn
  is({ bos: 1, choch: 1 }, 1, 'bos');
  is({ bos: 1, choch: 1, bosT: 5, chochT: null }, 1, 'bos');
  is({ bos: 1, choch: -1 }, -1, 'choch');
  // a whipsaw needs two CHoCHs in a row, counted by the engine
  is({ ...TURN_UP, run: 1 }, 1, 'choch');
  is({ ...TURN_UP, run: 2 }, 1, 'choch', true);
  is({ ...TURN_UP, run: 7 }, 1, 'choch', true);
  is({ ...TURN_UP, run: undefined }, 1, 'choch');
  is({ ...TURN_UP, run: NaN }, 1, 'choch');
  is({ ...TURN_UP, run: 2.5 }, 1, 'choch');
  is({ ...TURN_UP, run: '2' }, 1, 'choch');
  // junk is no direction
  is({ bos: 2, choch: 0 }, 0, 'none');
  is({ bos: NaN, choch: '1' }, 0, 'none');
  is(null, 0, 'na');
  is(undefined, 0, 'na');
});

test('E / I rows: I (internal) on the left, E (external) on the right; M1, M5, M15 left to right; an unknown timeframe is "na"', () => {
  const rows = smcOf(SMC);
  assert.deepEqual(rows.map((r) => r.key), ['I', 'E'], 'the order the line shows them');
  assert.deepEqual(rows.map((r) => r.cells.map((x) => x.tf)), [['M1', 'M5', 'M15'], ['M1', 'M5', 'M15']]);
  assert.deepEqual(rowOf(rows, 'E').cells.map((x) => [x.dir, x.state, x.whipsaw]), [[1, 'bos', false], [1, 'bos', false], [1, 'bos', false]]);
  assert.deepEqual(rowOf(rows, 'I').cells.map((x) => [x.dir, x.state, x.whipsaw]), [[-1, 'bos', false], [1, 'choch', false], [1, 'choch', true]]);
  assert.deepEqual(rows.map((r) => r.pill), [{ from: 1, to: 2, dir: 1, sure: false }, { from: 0, to: 2, dir: 1, sure: true }]);
  for (const x of [smcOf(null), smcOf(), smcOf({}), smcOf({ M1: null, M5: null, M15: null })]) {
    assert.deepEqual(x.map((r) => [r.key, r.pill, r.cells.map((q) => q.state)]), [['I', null, ['na', 'na', 'na']], ['E', null, ['na', 'na', 'na']]]);
  }
  // one level missing in a timeframe does not hide the other
  const half = smcOf({ M1: { external: UP }, M5: { internal: DOWN }, M15: null });
  assert.deepEqual(rowOf(half, 'E').cells.map((x) => x.state), ['bos', 'na', 'na']);
  assert.deepEqual(rowOf(half, 'I').cells.map((x) => x.state), ['na', 'bos', 'na']);
});

test('E / I pill: all three timeframes, else M5 and M15 alone; M1 against them is a pullback; a timeframe unknown leans no way', () => {
  const same = (m1, m5, m15) => rowOf(smcOf({ M1: m1 && { external: m1 }, M5: m5 && { external: m5 }, M15: m15 && { external: m15 } }), 'E').pill;
  const none = { bos: 0, choch: 0, bosT: null, chochT: null, run: 0 };
  assert.deepEqual(same(UP, UP, UP), { from: 0, to: 2, dir: 1, sure: true });
  assert.deepEqual(same(DOWN, DOWN, DOWN), { from: 0, to: 2, dir: -1, sure: true });
  assert.deepEqual(same(TURN_UP, UP, UP), { from: 0, to: 2, dir: 1, sure: false }, 'one waiting for a BOS: not sure');
  assert.deepEqual(same(WHIP_UP, TURN_UP, TURN_UP), { from: 0, to: 2, dir: 1, sure: false });
  // M1 against: M5 and M15 alone, by their own state
  assert.deepEqual(same(DOWN, UP, UP), { from: 1, to: 2, dir: 1, sure: true }, 'a pullback within an up trend');
  assert.deepEqual(same(UP, DOWN, DOWN), { from: 1, to: 2, dir: -1, sure: true });
  assert.deepEqual(same(DOWN, TURN_UP, UP), { from: 1, to: 2, dir: 1, sure: false });
  assert.deepEqual(same(none, UP, UP), { from: 1, to: 2, dir: 1, sure: true }, 'M1 without a break leans no way');
  assert.deepEqual(same(null, UP, UP), { from: 1, to: 2, dir: 1, sure: true }, 'M1 unknown');
  // M5 and M15 against each other: no pill, whatever M1 says
  assert.equal(same(UP, UP, DOWN), null);
  assert.equal(same(DOWN, UP, DOWN), null);
  assert.equal(same(UP, DOWN, UP), null);
  assert.equal(same(UP, UP, null), null, 'M15 unknown');
  assert.equal(same(UP, null, UP), null, 'M5 unknown');
  assert.equal(same(UP, none, UP), null);
  assert.equal(same(null, null, null), null);
});

test('chart data: finished candles from the context, then the running one; empty without data', () => {
  const recent = candles(3);
  const ch = chartOf([...recent, { ...running, c: 1 }], running);
  assert.deepEqual(ch.candles, [...recent, running], 'a context candle at the running one\'s time is not drawn twice');
  assert.equal(ch.price, running.c);
  assert.equal(ch.running, true);
  assert.equal(ch.label, 'M5');
  assert.deepEqual(chartOf(recent, null), { label: 'M5', candles: recent, price: null, running: false, ranges: [], left: null, lines: [] });
  assert.deepEqual(chartOf(undefined, { ...running, c: NaN }).candles, []);
  // the time left until the running candle closes, in whole seconds (rounded up, never below 0)
  assert.equal(chartOf(recent, running, 'M5', [], 221.3).left, 222);
  assert.equal(chartOf(recent, running, 'M5', [], 300).left, 300);
  assert.equal(chartOf(recent, running, 'M5', [], -1.5).left, 0, 'past the close, before the next candle comes');
  assert.equal(chartOf(recent, running).left, null);
  assert.equal(chartOf(recent, running, 'M5', [], NaN).left, null);
  assert.equal(chartOf(recent, null, 'M5', [], 120).left, null, 'no running candle, no time');
});

test('chart, top right: the time left until the M5 candle closes, in place of the highest price', () => {
  assert.deepEqual([300, 222, 61, 60, 59, 9, 0].map(leftText), ['5:00', '3:42', '1:01', '1:00', '0:59', '0:09', '0:00']);
  const c = recorder();
  const L = drawPip(c, model(), { width: 1280, height: 720 });
  const label = c.texts.find((t) => t.str === 'M5'), left = c.texts.find((t) => t.str === '3:42');
  assert.ok(left, 'the time left');
  assert.ok(Math.abs(left.x1 - (L.chart.x + L.chart.w)) < 1e-6, 'at the right edge');
  assert.ok(Math.abs((left.y0 + left.y1) / 2 - (label.y0 + label.y1) / 2) < 1e-6, 'on the label\'s line, at the top');
  assert.equal(left.size, label.size, 'as big as the label');
  assert.equal(left.color, COLORS.text);
  assert.ok(left.x0 > label.x1, 'clear of the label');
  const prices = c.texts.filter((t) => /^\d{1,3}(,\d{3})+$/.test(t.str));
  assert.equal(prices.length, 1, 'no highest price any more');
  assert.ok(prices[0].y0 > left.y1 + 0.5 * L.chart.h, 'only the lowest, at the bottom');
  // it counts down with the clock: each second a new picture
  const later = recorder();
  drawPip(later, model({ chart: chartOf(candles(60), running, 'M5', [], 9) }), { width: 1280, height: 720 });
  assert.ok(later.texts.some((t) => t.str === '0:09'));
  // no time: nothing at the top right
  const none = recorder();
  drawPip(none, model({ chart: chartOf(candles(60), running) }), { width: 1280, height: 720 });
  assert.deepEqual(none.texts.map((t) => t.str).slice(0, 2), ['M5', c.texts[2].str]);
  for (const aspect of SHAPES) checkDrawing(model({ chart: chartOf(candles(60), running, 'M5', [], 300) }), aspect, 80, `time @ ${aspect.toFixed(2)}`);
});

test('chart: green and red candles that fit, the newest at the right edge, a faint line at the price', () => {
  const c = recorder();
  const L = drawPip(c, model(), { width: 1280, height: 720 });
  const rects = c.calls.filter(([n]) => n === 'rect');
  const slot = 0.4 * L.line;
  assert.equal(rects.length, 2 * Math.min(61, Math.floor(L.chart.w / slot)), 'a wick and a body per candle');
  for (const [, x, y, w, h, fill] of rects) {
    assert.ok(x >= L.chart.x - 1e-6 && x + w <= L.chart.x + L.chart.w + 1e-6);
    assert.ok(y >= L.chart.y && y + h <= L.chart.y + L.chart.h);
    assert.ok([COLORS.bull, COLORS.bear, COLORS.na].includes(fill));
  }
  const body = rects.reduce((a, r) => (r[1] + r[3] > a[1] + a[3] ? r : a));
  assert.equal(body[5], COLORS.bull, 'the running candle is up');
  assert.ok(L.chart.x + L.chart.w - (body[1] + body[3]) < slot, 'at the right edge');
  // the price line: thin (2 px at 1280 × 720), at the running candle's close
  const priceW = Math.max(1, 0.025 * L.line);
  const line = c.calls.find(([n, x, , w, h]) => n === 'fillRect' && x === L.chart.x && w === L.chart.w && h === priceW);
  assert.ok(line, 'the price line');
  assert.ok(priceW > 1.5 && priceW < 2.5, `${priceW} px`);
  const body1 = rects.reduce((a, r) => (r[1] + r[3] > a[1] + a[3] ? r : a));
  assert.ok(Math.abs(line[2] + priceW / 2 - body1[2]) < 1e-6, 'at the price now (the running candle closes up, at its body top)');
  const still = recorder();
  drawPip(still, model({ chart: chartOf(candles(5), null) }), { width: 1280, height: 720 });
  assert.ok(!still.calls.some(([n, x, , w, h]) => n === 'fillRect' && x === L.chart.x && w === L.chart.w && h === priceW), 'no line without a running candle');
});

test('data that is not live: the whole picture is dimmed', () => {
  const live = recorder(), frozen = recorder();
  drawPip(live, model(), { width: 1280, height: 720 });
  drawPip(frozen, model({ live: false }), { width: 1280, height: 720 });
  assert.ok(live.texts.every((t) => t.alpha === 1));
  assert.ok(frozen.texts.every((t) => t.alpha === 0.55));
});

test('floating window: refreshes are throttled; an unchanged picture is not painted again', async () => {
  let t = 0, m = model();
  const pip = new VideoPip(() => {}, { source: () => m, now: () => t });
  try {
    await pip.open();
    assert.equal(pip.active, true);
    const before = pip.canvas.ctx.calls.length;
    pip.refresh(); // same instant: skipped
    assert.equal(pip.canvas.ctx.calls.length, before);
    t += 250;
    pip.refresh(); // nothing on the picture changed: not painted again
    assert.equal(pip.canvas.ctx.calls.length, before);
    m = model({ smc: smcOf({ ...SMC, M5: { ...SMC.M5, external: DOWN } }) });
    t += 250;
    pip.refresh(); // the structure changed: painted
    assert.ok(pip.canvas.ctx.calls.length > before);
    assert.equal(pip.aspect, 16 / 9);
  } finally {
    await pip.close();
  }
  assert.equal(pip.active, false);
});

test('floating window: a source that fails draws "no data yet" rather than stop', async () => {
  const pip = new VideoPip(() => {}, { source: () => { throw new Error('boom'); } });
  try {
    await pip.open();
    assert.ok(pip.canvas.ctx.texts.some((t) => t.str === 'no data yet'));
  } finally {
    await pip.close();
  }
});

test('floating window: a phone that opens another shape gets a full picture of that shape', async () => {
  FakeVideo.window = { width: 300, height: 300 };
  const pip = new VideoPip(() => {}, { source: () => model() });
  try {
    await pip.open();
    assert.equal(pip.aspect, 1);
    assert.equal(pip.canvas.width, pip.canvas.height);
    assert.equal(pip.winW, 300);
  } finally {
    await pip.close();
    FakeVideo.window = { width: 400, height: 225 };
  }
});

test('window width: Android reports device pixels, turned back into CSS px', () => {
  assert.equal(windowCssWidth(512, { dpr: 2, screenW: 360, android: true }), 256); // OPPO A6, Chrome
  assert.equal(windowCssWidth(512, { dpr: 2, screenW: 360 }), 256); // wider than the screen: device px
  assert.equal(windowCssWidth(300, { dpr: 3, screenW: 390 }), 300); // iPhone: CSS px already
  assert.equal(windowCssWidth(300), 300);
  assert.equal(windowCssWidth(600, { dpr: 0, android: true }), 600); // no pixel ratio: as reported
  assert.equal(windowCssWidth(0), null);
  assert.equal(windowCssWidth(undefined), null);
});

/** True when the point lies inside a W × H rectangle whose corners are rounded with radius R. */
function insideRounded(px, py, W, H, R) {
  const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
  return px >= 0 && py >= 0 && px <= W && py <= H && Math.hypot(px - cx, py - cy) <= R + 1e-6;
}

test('OPPO A6 (ColorOS): square window, 44 px corners at 2×: nothing is cut', async () => {
  // The window the user's phone opened: 513 × 513 device px, corners about 44 device px,
  // reported by Chrome in device px.
  FakeVideo.window = { width: 513, height: 513 };
  Object.assign(globalThis, { devicePixelRatio: 2, screen: { width: 360 } });
  const pip = new VideoPip(() => {}, { source: () => model() });
  try {
    await pip.open();
    assert.equal(pip.aspect, 1);
    assert.ok(Math.abs(pip.winW - 256.5) < 1e-9);
    const { width, height, ctx } = pip.canvas;
    const R = (44 / 513) * width; // the real corner, in picture px
    const L = pipLayout(width, height, (CORNER_CSS * width) / pip.winW);
    assert.ok(L.pad >= cornerPad(R), `pad ${L.pad} < ${cornerPad(R)}`);
    ctx.texts.length = 0; // only the last picture
    pip.refresh(true);
    assert.ok(ctx.texts.length >= 10);
    for (const t of ctx.texts) {
      for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) {
        assert.ok(insideRounded(px, py, width, height, R), `"${t.str}" is cut by the rounded corner`);
      }
    }
  } finally {
    await pip.close();
    FakeVideo.window = { width: 400, height: 225 };
    delete globalThis.devicePixelRatio;
    delete globalThis.screen;
  }
});

// ---------- the ranges (src/analyzers/range.js) ----------

/** A recorder that also keeps the colour of every fillRect and fill. */
function painter() {
  const c = recorder();
  c.paints = [];
  const fillRect = c.fillRect, fill = c.fill;
  c.fillRect = (x, y, w, h) => { c.paints.push({ op: 'fillRect', color: c.fillStyle, x, y, w, h, at: c.calls.length }); fillRect(x, y, w, h); };
  c.fill = () => { c.paints.push({ op: 'fill', color: c.fillStyle, at: c.calls.length }); fill(); };
  return c;
}
const CHART = candles(60);
/** A range over finished candles i0 .. i0 + n − 1 (of 60), its POC in the 9th of 24 bins. */
function rangeOf(i0 = 48, n = 6, extra = {}) {
  const own = CHART.slice(i0, i0 + n);
  const hi = Math.max(...own.map((b) => b.h)), lo = Math.min(...own.map((b) => b.l));
  const profile = Array.from({ length: 24 }, (_, k) => (k === 8 ? 1 : 0.2 + 0.03 * (k % 5)));
  return { start: own[0].t, end: own.at(-1).t, n, hi, lo, poc: lo + (8.5 / 24) * (hi - lo), pocBin: 8, profile, out: null, ...extra };
}
const outAt = (i, dir) => ({ out: { t: CHART[i].t, dir } });
// the E / I line is left unknown here (six level bars, no path): these tests count the chart's own paths
const withRanges = (ranges, extra = {}) => model({ chart: chartOf(CHART, running, 'M5', ranges, LEFT), smc: smcOf(null), ...extra });
/** The chart's candle area, as candleChart lays it out. */
const areaOf = (L) => { const ls = 0.7 * L.line, ps = 0.6 * L.line; return { x: L.chart.x, y: L.chart.y + ls * 1.2, w: L.chart.w, h: L.chart.h - ls * 1.2 - ps * 1.2 }; };
/** Left and right edge of CHART candle j's slot (60 finished + the running one at the right edge). */
const slotOf = (A, slot, j) => [A.x + A.w - (61 - j) * slot, A.x + A.w - (60 - j) * slot];
/** The width of a range's edge at a picture's line size: 2 px at 1280 × 720. */
const edgeW = (L) => Math.max(1, 0.025 * L.line);
/** The colours of the dotted line to the breakout that ranges once had: none is drawn any more. */
const DASH = { 1: 'rgba(34,197,139,0.7)', '-1': 'rgba(255,83,103,0.7)' };
const dotted = (c) => c.paints.some((p) => Object.values(DASH).includes(p.color));
/** The first paint of the candles: a range's profile and edges come before it, its POC line after. */
const candlesAt = (c) => c.paints.find((p) => p.op === 'fill').at;
/** The profiles' bars, behind the candles: white, the POC's amber. */
const barsOf = (c) => c.paints.filter((p) => p.op === 'fillRect' && p.at < candlesAt(c) && [COLORS.vol, COLORS.poc].includes(p.color));
/** The POC lines, over the candles. */
const pocLines = (c) => c.paints.filter((p) => p.op === 'fillRect' && p.at > candlesAt(c) && p.color === COLORS.poc);
/** The middle of CHART candle j. */
const midOf = (A, slot, j) => slotOf(A, slot, j)[0] + slot / 2;

test('ranges: thin edges and a stronger POC line from the first candle on to the right edge while it runs, a small profile, at every shape', () => {
  const many = [rangeOf(30, 4, outAt(35, 1)), rangeOf(38, 2, outAt(42, -1)), rangeOf(44, 3, outAt(52, 1)), rangeOf(54, 5)];
  for (const aspect of SHAPES) {
    for (const rs of [[rangeOf()], [rangeOf(48, 6, outAt(58, 1))], [rangeOf(48, 6, outAt(59, -1))], many]) {
      checkDrawing(withRanges(rs), aspect, 80, `ranges ${rs.length} @ ${aspect.toFixed(2)}`);
    }
  }
  const c = painter();
  const L = drawPip(c, withRanges([rangeOf()]), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line, right = A.x + A.w;
  // the candles are drawn as before: a wick and a body each, nothing of the range among them
  assert.equal(c.calls.filter(([n]) => n === 'rect').length, 2 * Math.min(61, Math.floor(L.chart.w / slot)));
  const candlesAt = c.paints.find((p) => p.op === 'fill').at;
  const edges = c.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.info);
  assert.equal(edges.length, 2, 'a line at the high and one at the low');
  const [x0] = slotOf(A, slot, 48); // its own candles 48 .. 53, the running one at the right edge
  assert.ok(Math.abs(slotOf(A, slot, 60)[1] - right) < 1e-6);
  for (const e of edges) {
    assert.ok(e.at < candlesAt, 'behind the candles');
    assert.ok(Math.abs(e.x - x0) < 1e-6 && Math.abs(e.x + e.w - right) < 1e-6, 'from its first candle on to the right edge: it runs');
    assert.ok(Math.abs(e.h - edgeW(L)) < 1e-9 && e.h > 1.5 && e.h < 2.5, `thin: ${e.h} px`);
  }
  const profile = c.paints.filter((p) => p.op === 'fillRect' && p.at < candlesAt && ![COLORS.info, COLORS.bg].includes(p.color));
  assert.equal(profile.length, 24, 'one bar a price bin');
  assert.deepEqual(profile, barsOf(c));
  assert.equal(COLORS.vol, '#ffffff');
  assert.equal(profile.filter((p) => p.color === COLORS.vol).length, 23, 'white bars, plain to see');
  const poc = profile.filter((p) => p.color === COLORS.poc);
  assert.equal(poc.length, 1, 'the POC bin is amber');
  assert.ok(edges.every((e) => profile.every((p) => p.at < e.at)), 'the edges over the bars');
  assert.ok(profile.every((p) => p.x > x0 && p.x + p.w <= x0 + edgeW(L) + 5 * slot + 1e-6 && p.w > 0), 'from the range\'s left edge, small');
  assert.equal(Math.max(...profile.map((p) => p.w)), poc[0].w, 'the POC bar is the longest');
  const [line] = pocLines(c);
  assert.equal(pocLines(c).length, 1);
  assert.ok(line && line.at > candlesAt, 'the POC line, over the candles');
  assert.ok(Math.abs(line.x - x0) < 1e-6 && Math.abs(line.x + line.w - right) < 1e-6, 'on to the right edge too');
  assert.ok(line.h >= 1.4 * edges[0].h && line.h > 2.5 && line.h < 3.5, `the strongest line, clearly more than the edges: ${line.h} px`);
  const [top, bottom] = edges.map((e) => e.y + e.h / 2).sort((a, b) => a - b);
  const yP = line.y + line.h / 2;
  assert.ok(yP > top && yP < bottom, 'the POC is inside the range');
  for (const p of c.paints.filter((x) => x.op === 'fillRect' && x.y < L.smc.y && ![COLORS.bg, COLORS.text].includes(x.color))) { // not the E / I line's
    assert.ok(p.x >= L.chart.x - 1e-6 && p.x + p.w <= L.chart.x + L.chart.w + 1e-6 && p.y >= A.y - 3 && p.y + p.h <= A.y + A.h + 3, 'inside the chart');
  }
  assert.ok(!c.calls.some(([n]) => n === 'moveTo'), 'no breakout mark while it runs');
  assert.ok(!dotted(c), 'no dotted line');
  // the POC drawn is the range's own, wherever it has moved to (the volume of candles that closed inside)
  const moved = painter();
  const r = rangeOf();
  drawPip(moved, withRanges([{ ...r, poc: r.lo + 0.9 * (r.hi - r.lo), pocBin: 21 }]), { width: 1280, height: 720 });
  const [line2] = pocLines(moved);
  assert.ok(line2.y < line.y - 0.4 * (bottom - top), 'higher up, where it is now');
  // the bigger picture of a desktop window: the same lines, as thick for its size
  const big = painter();
  const LB = drawPip(big, withRanges([rangeOf()]), { width: 2560, height: 1440 });
  assert.ok(big.paints.filter((p) => p.color === COLORS.info).every((e) => Math.abs(e.h - edgeW(LB)) < 1e-9));
});

test('range breakout: the broken edge green / red, the other grey, the lines end at the breakout candle\'s middle, a ▲ / ▼ on it', () => {
  for (const [dir, tone] of [[1, COLORS.bull], [-1, COLORS.bear]]) {
    const c = painter();
    const L = drawPip(c, withRanges([rangeOf(48, 6, outAt(58, dir))]), { width: 1280, height: 720 });
    const A = areaOf(L), slot = 0.4 * L.line;
    const candlesAt = c.paints.find((p) => p.op === 'fill').at;
    const [x0] = slotOf(A, slot, 48), mid = midOf(A, slot, 58);
    const edges = c.paints.filter((p) => p.op === 'fillRect' && p.at < candlesAt && p.w > 3 * slot && p.h <= edgeW(L) + 1e-9);
    assert.equal(edges.length, 2);
    const [top, bottom] = edges.sort((a, b) => a.y - b.y);
    assert.equal((dir > 0 ? top : bottom).color, tone, 'the broken edge');
    assert.match((dir > 0 ? bottom : top).color, /^rgba\(138,147,166/, 'the other edge grey');
    for (const e of edges) assert.ok(Math.abs(e.x - x0) < 1e-6 && Math.abs(e.x + e.w - mid) < 1e-6, 'solid, up to the breakout candle\'s middle');
    assert.ok(!dotted(c), 'no dotted line');
    const [line] = pocLines(c);
    assert.ok(Math.abs(line.x - x0) < 1e-6 && Math.abs(line.x + line.w - mid) < 1e-6, 'the POC too');
    assert.equal(barsOf(c).length, 24, 'its profile stays');
    const mark = c.paints.filter((p) => p.op === 'fill' && p.at > line.at);
    assert.equal(mark.length, 1);
    assert.equal(mark[0].color, tone);
    const xs = c.calls.filter(([n]) => n === 'moveTo' || n === 'lineTo').map(([, x]) => x);
    assert.ok(xs.every((x) => Math.abs(x - mid) <= 0.2 * L.line), 'on the breakout candle');
    const ys = c.calls.filter(([n]) => n === 'moveTo' || n === 'lineTo').map(([, , y]) => y);
    assert.ok(ys.every((y) => y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6), 'inside the chart');
  }
  // broken on the candle right after it: the lines end in its middle, and its mark
  const next = painter();
  const L = drawPip(next, withRanges([rangeOf(48, 6, outAt(54, 1))]), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  const [line] = pocLines(next);
  assert.ok(Math.abs(line.x + line.w - midOf(A, slot, 54)) < 1e-6);
  assert.ok(!dotted(next));
  assert.equal(next.calls.filter(([n]) => n === 'moveTo').length, 1);
});

test('a failed breakout: a hollow grey △ / ▽ on its candle (not filled), the same range running on', () => {
  const fail = (i, dir) => ({ t: CHART[i].t, dir, back: CHART[i + 1].t });
  const running2 = rangeOf(48, 4, { failed: [fail(53, -1), fail(56, 1)] });
  for (const aspect of SHAPES) checkDrawing(withRanges([running2]), aspect, 80, `failed @ ${aspect.toFixed(2)}`);
  const c = painter();
  c.strokes = [];
  const stroke = c.stroke;
  c.stroke = () => { c.strokes.push({ color: c.strokeStyle, width: c.lineWidth, at: c.calls.length }); stroke(); };
  const L = drawPip(c, withRanges([running2]), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  // it runs on: blue edges to the right edge, no filled mark, two hollow grey ones
  const edges = c.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.info);
  assert.equal(edges.length, 2);
  for (const e of edges) assert.ok(Math.abs(e.x + e.w - (A.x + A.w)) < 1e-6, 'it runs: to the right edge');
  assert.ok(!c.paints.some((p) => p.op === 'fill' && [COLORS.bull, COLORS.bear].includes(p.color) && p.at > pocLines(c)[0].at), 'no ▲ / ▼');
  assert.equal(c.strokes.length, 2, 'two outlines');
  for (const k of c.strokes) {
    assert.match(k.color, /^rgba\(138,147,166/, 'grey');
    assert.ok(k.width > 2.5 && k.width < 3, `${k.width} px`);
    assert.ok(k.at > pocLines(c)[0].at, 'over the candles and the POC');
  }
  // each a triangle on its candle: ▽ (down) at candle 53, △ (up) at candle 56, inside the chart
  const paths = [];
  let cur = null;
  for (const [n, x, y] of c.calls) {
    if (n === 'beginPath') paths.push(cur = []);
    else if ((n === 'moveTo' || n === 'lineTo') && cur) cur.push([x, y]);
  }
  const marks = paths.filter((p) => p.length === 3);
  assert.equal(marks.length, 2);
  marks.forEach(([apex, b1, b2], k) => {
    const [j, dir] = [[53, -1], [56, 1]][k];
    assert.ok([apex, b1, b2].every(([x]) => Math.abs(x - midOf(A, slot, j)) <= 0.2 * L.line), `on candle ${j}`);
    assert.ok(dir > 0 ? apex[1] < b1[1] : apex[1] > b1[1], dir > 0 ? '△ points up' : '▽ points down');
    assert.ok([apex, b1, b2].every(([, y]) => y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6), 'inside the chart');
  });
  // broken for real after them: the filled ▲ on its breakout candle, the hollow ones stay
  const broken = painter();
  broken.strokes = 0;
  broken.stroke = () => { broken.strokes++; };
  drawPip(broken, withRanges([{ ...running2, ...outAt(58, 1) }]), { width: 1280, height: 720 });
  assert.equal(broken.strokes, 2);
  assert.deepEqual(broken.paints.filter((p) => p.op === 'fill' && p.at > pocLines(broken)[0].at).map((p) => p.color), [COLORS.bull]);
  // off the chart, or not a failed breakout the chart can draw: nothing
  const none = painter();
  none.strokes = 0;
  none.stroke = () => { none.strokes++; };
  const bad = [{ t: CHART[2].t - 1e9, dir: 1 }, { t: CHART[54].t, dir: 0 }, { t: NaN, dir: 1 }, null, { dir: -1 }];
  drawPip(none, withRanges([rangeOf(48, 4, { failed: bad }), rangeOf(30, 4, { ...outAt(35, 1), failed: 'x' })]), { width: 1280, height: 720 });
  assert.equal(none.strokes, 0);
});

test('every range since the latest E CHoCH at once, each as it was found; bad ones are left out', () => {
  const rs = [rangeOf(30, 4, outAt(35, 1)), rangeOf(38, 2, outAt(42, -1)), rangeOf(44, 3, outAt(52, 1)), rangeOf(54, 5)];
  const c = painter();
  const L = drawPip(c, withRanges(rs), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  const lines = pocLines(c);
  assert.equal(lines.length, 4, 'a POC line each');
  rs.forEach((r, k) => {
    const i0 = CHART.findIndex((b) => b.t === r.start);
    const [x0] = slotOf(A, slot, i0);
    const xEnd = r.out ? midOf(A, slot, CHART.findIndex((b) => b.t === r.out.t)) : A.x + A.w;
    assert.ok(Math.abs(lines[k].x - x0) < 1e-6 && Math.abs(lines[k].x + lines[k].w - xEnd) < 1e-6, `range ${k}: from its first candle to ${r.out ? 'its breakout' : 'the right edge'}`);
  });
  const pocAt = lines[0].at;
  assert.deepEqual(c.paints.filter((p) => p.op === 'fill' && p.at > pocAt).map((p) => p.color), [COLORS.bull, COLORS.bear, COLORS.bull], 'a mark on each breakout');
  assert.ok(!dotted(c));
  assert.equal(c.paints.filter((p) => p.color === COLORS.info).length, 2, 'only the newest runs (blue)');
  // the model keeps the good ones, in order
  const bad = [{ ...rs[0], hi: NaN }, { ...rs[1], hi: 1, lo: 2 }, { ...rs[2], end: undefined }, null, rs[3]];
  assert.deepEqual(chartOf(CHART, running, 'M5', bad).ranges, [rs[3]]);
  assert.deepEqual(chartOf(CHART, running, 'M5', null).ranges, []);
});

test('ranges off the chart: begun earlier = from the left edge and whole on the scale; running = drawn however long ago; broken earlier = not drawn', () => {
  // the chart shows candles 22 .. 59 and the running one at 1280 × 720
  // the scale: its lowest price is written at the bottom right, its highest is the top of the area
  const topIs = (lines, A) => Math.abs(Math.min(...lines.map((e) => e.y + e.h / 2)) - A.y) < 1e-6;
  const old = { ...rangeOf(15, 12), hi: 100_400, lo: 99_500, poc: 99_900 };
  const c = painter();
  const L = drawPip(c, withRanges([old]), { width: 1280, height: 720 });
  const right = L.chart.x + L.chart.w;
  const edges = c.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.info);
  assert.equal(edges.length, 2);
  assert.ok(topIs(edges, areaOf(L)) && pricesOf(c)[0] === 99_500, 'the scale holds the whole range');
  for (const e of edges) assert.ok(Math.abs(e.x - L.chart.x) < 1e-6 && Math.abs(e.x + e.w - right) < 1e-6, 'from the left edge to the right one');
  assert.equal(barsOf(c).length, 24, 'some of its own candles are shown: its profile, from the left edge');
  // still running, its own candles all off the chart: its lines across the whole chart, no profile
  const long = painter();
  const LO = drawPip(long, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, poc: 99_900 }]), { width: 1280, height: 720 });
  const lines = [...long.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.info), ...pocLines(long)];
  assert.equal(lines.length, 3, 'its high, its low and its POC');
  for (const e of lines) assert.ok(Math.abs(e.x - LO.chart.x) < 1e-6 && Math.abs(e.x + e.w - right) < 1e-6, 'across the whole chart');
  assert.equal(barsOf(long).length, 0, 'no profile');
  assert.ok(topIs(lines, areaOf(LO)) && pricesOf(long)[0] === 99_500);
  assert.ok(!long.calls.some(([n]) => n === 'moveTo'), 'no mark');
  // broken before the first candle shown: nothing of it, the scale is the candles' own
  const gone = painter();
  drawPip(gone, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, out: { t: CHART[12].t, dir: 1 } }]), { width: 1280, height: 720 });
  assert.ok(!gone.paints.some((p) => p.op === 'fillRect' && [COLORS.poc, COLORS.vol, COLORS.info, COLORS.bull].includes(p.color)), 'nothing of it is drawn');
  assert.ok(pricesOf(gone)[0] > 99_500, 'the scale is the candles\' own');
  // its candles off the chart, its breakout on it: its lines from the left edge to the breakout
  // candle's middle, the mark, the whole box on the scale; no profile
  const late = painter();
  const LL = drawPip(late, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, poc: 99_900, out: { t: CHART[30].t, dir: 1 } }]), { width: 1280, height: 720 });
  const A = areaOf(LL), mid = midOf(A, 0.4 * LL.line, 30);
  const drawn = late.paints.filter((p) => p.op === 'fillRect' && (p.color === COLORS.poc || p.color === COLORS.bull || /^rgba\(138,147,166/.test(p.color)));
  assert.equal(drawn.length, 3, 'the broken edge (green), the other one (grey) and the POC');
  for (const e of drawn) assert.ok(Math.abs(e.x - LL.chart.x) < 1e-6 && Math.abs(e.x + e.w - mid) < 1e-6, 'from the left edge to the breakout');
  assert.equal(barsOf(late).length, 0, 'no profile');
  assert.ok(!dotted(late));
  assert.ok(topIs(drawn, A) && pricesOf(late)[0] === 99_500);
  assert.equal(late.calls.filter(([n]) => n === 'moveTo').length, 1, 'its mark');
});

// ---------- the latest E CHoCH and BOS on the chart ----------

/** An E structure whose latest BOS and CHoCH broke the swings of CHART candles: [dir, from, t, price]. */
const external = (bos, choch) => {
  const br = (x) => (x ? { dir: x[0], from: CHART[x[1]].t, t: CHART[x[2]].t, price: x[3] } : null);
  return { bos: bos?.[0] ?? 0, choch: choch?.[0] ?? 0, bosT: bos ? CHART[bos[2]].t : null, chochT: choch ? CHART[choch[2]].t : null,
    bosBreak: br(bos), chochBreak: br(choch) };
};
const withLines = (x, extra = {}) => model({ chart: chartOf(CHART, running, 'M5', [], LEFT, x), ...extra });
/** The structure lines drawn: fillRects as thick as a structure line (3 px at 1280 × 720), in their colours. */
const linesOf = (c, L) => c.paints.filter((p) => p.op === 'fillRect' && Math.abs(p.h - Math.max(1.5, 0.04 * L.line)) < 1e-9
  && [COLORS.bull, COLORS.bear, COLORS.na].includes(p.color));

test('chart: the latest E CHoCH and BOS as two thin lines from the swing to the candle that broke it, the old BOS grey', () => {
  // BOS▲ at candle 40 (the swing of candle 33), then a CHoCH▲ at candle 50 (the swing of candle 44):
  // the BOS came before the CHoCH, so it is old
  const x = external([1, 33, 40, CHART[33].h], [1, 44, 50, CHART[44].h]);
  assert.deepEqual(structureLines(x).map((b) => [b.kind, b.dir, b.old]), [['BOS', 1, true], ['CHoCH', 1, false]]);
  const c = painter();
  const L = drawPip(c, withLines(x), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  const [bos, ch] = linesOf(c, L);
  assert.equal(linesOf(c, L).length, 2);
  assert.ok(bos.h > 2.5 && bos.h < 3.5, `thin: ${bos.h} px`);
  assert.equal(bos.color, COLORS.na, 'the old BOS is grey, as in the E row');
  assert.equal(ch.color, COLORS.bull, 'the CHoCH up is green');
  assert.ok(Math.abs(ch.x - midOf(A, slot, 44)) < 1e-6 && Math.abs(ch.x + ch.w - midOf(A, slot, 50)) < 1e-6, 'from its swing to the candle that broke it');
  assert.ok(Math.abs(bos.x - midOf(A, slot, 33)) < 1e-6 && Math.abs(bos.x + bos.w - midOf(A, slot, 40)) < 1e-6);
  assert.ok(ch.at > candlesAt(c) && ch.at > bos.at, 'over the candles, the CHoCH on top');
  // their words, centred over the lines of an up break, in their colours, smaller than the E / I line
  const word = (s) => c.texts.find((t) => t.str === s);
  const chW = word('CHoCH▲'), bosW = word('BOS▲', 0);
  assert.ok(chW && Math.abs((chW.x0 + chW.x1) / 2 - (ch.x + ch.w / 2)) < 1e-6 && chW.y1 <= ch.y + 1e-6, 'over its line');
  assert.equal(chW.color, COLORS.bull);
  assert.ok(chW.size < 0.72 * L.line && Math.abs(chW.size - 0.36 * L.line) < 0.06, `${chW.size}px`);
  assert.ok(bosW.y1 <= bos.y + 1e-6 && bosW.color === COLORS.na);
  // a CHoCH down: red, its word under the line; a BOS after it, its way: red too (it confirms)
  const d = painter();
  const LD = drawPip(d, withLines(external([-1, 50, 55, CHART[50].l], [-1, 38, 45, CHART[38].l])), { width: 1280, height: 720 });
  const [bosD, chD] = linesOf(d, LD);
  assert.deepEqual([bosD.color, chD.color], [COLORS.bear, COLORS.bear]);
  const chDW = d.texts.find((t) => t.str === 'CHoCH▼');
  assert.ok(chDW.y0 >= chD.y + chD.h - 1e-6 && chDW.color === COLORS.bear, 'under its line');
  assert.equal(d.texts.find((t) => t.str === 'BOS▼' && t.y1 < LD.smc.y).color, COLORS.bear);
  // at every shape: every word inside the picture, none over another text
  for (const aspect of SHAPES) checkDrawing(withLines(x), aspect, 80, `lines @ ${aspect.toFixed(2)}`);
});

test('chart lines off the chart: a swing off the left edge = from the left edge; a break off it = not drawn; the scale holds them', () => {
  // the chart shows candles 22 .. 59 and the running one at 1280 × 720
  const c = painter();
  const L = drawPip(c, withLines(external(null, [1, 5, 30, 100_100])), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  const [ch] = linesOf(c, L);
  assert.ok(Math.abs(ch.x - A.x) < 1e-6 && Math.abs(ch.x + ch.w - midOf(A, slot, 30)) < 1e-6, 'from the left edge');
  assert.ok(Math.abs(ch.y + ch.h / 2 - A.y) < 1e-6, 'its price above every candle is the top of the scale');
  assert.ok(c.texts.some((t) => t.str === 'CHoCH▲' && t.y0 >= A.y - 1e-6), 'its word kept inside the area');
  // broken before the first candle shown: nothing of it, the scale is the candles' own
  const gone = painter();
  const LG = drawPip(gone, withLines(external([1, 2, 10, 100_100], null)), { width: 1280, height: 720 });
  assert.equal(linesOf(gone, LG).length, 0);
  assert.ok(!gone.texts.some((t) => /^(BOS|CHoCH)/.test(t.str) && t.y1 < LG.smc.y), 'no word on the chart (the E / I line has its own)');
  // no structure, or nothing it broke: no lines
  for (const x of [null, {}, { bos: 1, choch: 1 }, external(null, null)]) assert.deepEqual(chartOf(CHART, running, 'M5', [], LEFT, x).lines, []);
  // what cannot be drawn is left out
  assert.deepEqual(structureLines({ chochBreak: { dir: 2, from: 1, t: 2, price: 3 }, bosBreak: { dir: 1, from: 5, t: 2, price: 3 } }), []);
  assert.deepEqual(structureLines({ bosBreak: { dir: -1, from: 1, t: 2, price: NaN } }), []);
});

test('chart lines: two words that would cover each other, the BOS word moves to the other side of its line', () => {
  // a BOS▲ and a CHoCH▲ at almost the same price and over the same candles: words on both sides
  const x = external([1, 40, 50, CHART[40].h], [1, 41, 50, CHART[40].h + 1]);
  const c = painter();
  const L = drawPip(c, withLines(x), { width: 1280, height: 720 });
  const [bos] = linesOf(c, L);
  const chW = c.texts.find((t) => t.str === 'CHoCH▲'), bosW = c.texts.find((t) => t.str === 'BOS▲' && t.y1 < L.smc.y);
  assert.ok(chW.y1 <= bos.y + 1e-6, 'the CHoCH word over the lines');
  assert.ok(bosW.y0 >= bos.y + bos.h - 1e-6, 'the BOS word under its line');
  checkDrawing(withLines(x), 16 / 9, 80, 'two words');
});
