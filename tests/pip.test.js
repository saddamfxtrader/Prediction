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
 * `shapes` holds every fill / stroke of a path ({ kind, color, alpha, lineWidth, pts, arcs }, the points
 * of its moveTo / lineTo / arcTo, a rect's two corners, and its arcs { x, y, r, a0, a1 }) and `bars`
 * every fillRect with its colour.
 */
function recorder() {
  const calls = [];
  const texts = [];
  const shapes = [];
  const bars = [];
  let path = [];
  let arcs = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts, shapes, bars,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, align: this.textAlign, baseline: this.textBaseline, alpha: this.globalAlpha, color: this.fillStyle });
      calls.push(['fillText', x, y]);
    },
  };
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'clip', 'setTransform']) {
    ctx[name] = (...args) => { calls.push([name, ...args]); };
  }
  ctx.fillRect = (x, y, w, h) => { bars.push({ x, y, w, h, color: ctx.fillStyle, alpha: ctx.globalAlpha }); calls.push(['fillRect', x, y, w, h]); };
  ctx.beginPath = () => { path = []; arcs = []; calls.push(['beginPath']); };
  ctx.arc = (x, y, r, a0, a1) => { arcs.push({ x, y, r, a0, a1 }); calls.push(['arc', x, y, r, a0, a1]); };
  ctx.moveTo = (x, y) => { path.push([x, y]); calls.push(['moveTo', x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); calls.push(['lineTo', x, y]); };
  ctx.arcTo = (x1, y1, x2, y2, r) => { path.push([x1, y1], [x2, y2]); calls.push(['arcTo', x1, y1, x2, y2, r]); };
  ctx.quadraticCurveTo = (x1, y1, x, y) => { path.push([x1, y1], [x, y]); calls.push(['quadraticCurveTo', x1, y1, x, y]); };
  ctx.fill = () => { shapes.push({ kind: 'fill', color: ctx.fillStyle, alpha: ctx.globalAlpha, pts: path.slice(), arcs: arcs.slice() }); calls.push(['fill']); };
  ctx.stroke = () => { shapes.push({ kind: 'stroke', color: ctx.strokeStyle, alpha: ctx.globalAlpha, lineWidth: ctx.lineWidth, dashed: ctx.dash.length > 0, pts: path.slice(), arcs: arcs.slice() }); calls.push(['stroke']); };
  ctx.dash = [];
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); calls.push(['setLineDash', ...a]); };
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

const { drawPip, pipLayout, CANDLE_EDGE, cornerPad, cornerInset, TREND_H, SMC_H, CORNER_CSS, COLORS, smcOf, chartOf, leftText, structureLines, statusOf, volOf, STATUS, VOL_COLORS, lineOf, rsiExtra, rsiOf, RSI_STATES, RSI_REASONS, RSI_COLORS, engineExtra, METER_LINES, flowOf, FLOW_WORDS, FLOW_SOURCES, FLOW_OTHER } = await import('../src/ui/pipDraw.js');
const { PRICE_LINE } = await import('../src/ui/priceLine.js');
const { RANGE_COLORS, rangeEdge, rangePoc, lastBroken } = await import('../src/ui/rangeDraw.js');
const { VOL_LEVELS } = await import('../src/analyzers/volatility.js');
const { VideoPip, pictureSize, pictureFrame, pipFrame, baseAspect, windowCssWidth, PIP_SHAPE, PIP_BOX } = await import('../src/ui/videoPip.js');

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
// CHoCH, +1 up / −1 down / 0 none yet, the times of their candles, and the CHoCHs in a row with no BOS,
// then the measured numbers: candles since each break (bosAge, chochAge) and the ATRs from the close to
// the swing whose break would be the next CHoCH (flip).
/** CHoCH▲ at 5, then a BOS▲ at 10: the way up is confirmed; the BOS is 3 candles old, 3.2 ATRs from the CHoCH swing. */
const UP = { bos: 1, choch: 1, bosT: 10, chochT: 5, run: 0, bosAge: 3, chochAge: 8, flip: 3.2 };
/** CHoCH▼ at 5, then a BOS▼ at 10: 12 candles old, only 0.4 ATR from the next CHoCH swing. */
const DOWN = { bos: -1, choch: -1, bosT: 10, chochT: 5, run: 0, bosAge: 12, chochAge: 17, flip: 0.4 };
/** BOS▼ at 5, then a CHoCH▲ at 9: it turned up, nothing has confirmed it yet; the CHoCH is the newest candle itself (0). */
const TURN_UP = { bos: -1, choch: 1, bosT: 5, chochT: 9, run: 1, bosAge: 7, chochAge: 0, flip: 1.5 };
/** BOS▲ at 5, a CHoCH▼ at 9, a CHoCH▲ at 12: a turn that failed and came back (a whipsaw); far from the next swing (5 ATRs). */
const WHIP_UP = { bos: 1, choch: 1, bosT: 5, chochT: 12, run: 2, bosAge: 120, chochAge: 2, flip: 5 };
/** M1 · M5 · M15: E is up on all three; I is down on M1, turned up on M5, a whipsaw up on M15. */
const SMC = {
  M1: { external: UP, internal: DOWN },
  M5: { external: UP, internal: TURN_UP },
  M15: { external: UP, internal: WHIP_UP },
};
/** 3 min 42 s left until the running candle closes. */
const LEFT = 222;
const model = (extra = {}) => ({ live: true, chart: chartOf(candles(60), running, 'M5', [], LEFT), smc: smcOf(SMC), ...extra });
/** The prices written on the chart ("99,990"): none, since the lowest price gave its place to the volatility. */
const pricesOf = (c) => c.texts.filter((t) => /^\d{1,3}(,\d{3})+$/.test(t.str)).map((t) => Number(t.str.replace(/,/g, '')));

test('layout: the chart and one line under it fill the picture, the top line and the E / I line out at the edges, moved in from the rounded corners, at every shape', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const radius of [0, 60, 140]) {
      const L = pipLayout(width, height, radius), at = `${aspect.toFixed(2)}, r ${radius}`;
      assert.deepEqual(Object.keys(L).sort(), ['chart', 'edge', 'head', 'line', 'pad', 'rows', 'smc']);
      assert.deepEqual(L.rows, [L.smc], 'one line: the E / I line');
      // the margins: a small one at the straight edges, the side margin clear of the rounded corners
      assert.equal(L.edge, Math.round(Math.min(width, height) * 0.015), at);
      assert.equal(L.pad, Math.max(cornerPad(radius), L.edge), at);
      // the top line (label, badge, time) up at the top edge; the E / I line down at the bottom edge
      assert.deepEqual([L.head.y, L.head.h], [L.edge, 0.7 * L.line], at);
      assert.equal(L.smc.y + L.smc.h, height - L.edge, at);
      assert.equal(L.smc.h, Math.round(SMC_H * L.line), 'lower than a line: the age is beside the mark, not over it');
      assert.ok(L.smc.h < L.line && L.smc.h >= 0.7 * L.line, at);
      // each moved in from the sides (the same on both) as far as the rounded corners need at the edge, and no farther
      for (const r of [L.head, L.smc]) {
        assert.equal(r.x, Math.max(L.pad, cornerInset(radius, L.edge)), at);
        assert.equal(r.w, width - 2 * r.x, at);
      }
      // the chart: as wide as the side margin lets it, from under the top line (never above the
      // side margin, so its own corners are clear) down to a gap over the E / I line
      assert.deepEqual([L.chart.x, L.chart.w], [L.pad, width - 2 * L.pad], at);
      assert.equal(L.chart.y, Math.max(L.pad, L.head.y + 1.1 * L.head.h), at);
      assert.ok(L.smc.y > L.chart.y + L.chart.h, 'a gap under the chart');
      assert.ok(L.chart.h > height / 2, `the chart is most of the picture at ${at}`);
      // nothing of the boxes is cut by a rounded corner
      const corners = [
        [L.head.x, L.head.y], [L.head.x + L.head.w, L.head.y],
        [L.chart.x, L.chart.y], [L.chart.x + L.chart.w, L.chart.y], [L.chart.x, L.chart.y + L.chart.h],
        [L.smc.x, L.smc.y + L.smc.h], [L.smc.x + L.smc.w, L.smc.y + L.smc.h],
      ];
      for (const [px, py] of corners) assert.ok(clearOfCorners(px, py, width, height, radius), `${at}: (${px}, ${py})`);
    }
  }
  assert.equal(cornerPad(0), 2);
  assert.ok(cornerPad(100) >= 100 * (1 - Math.SQRT1_2));
  // moved in as far as needed and no farther: one px less and the rounding would cut it
  assert.equal(cornerInset(0, 5), 0);
  for (const R of [30, 60, 100, 153]) {
    assert.equal(cornerInset(R, R), 0, 'where the edge is straight: not at all');
    for (const d of [0, 1, 2, 5, 10, 0.3 * R, 0.7 * R, R - 1]) {
      const x = cornerInset(R, d);
      assert.ok(clearOfCorners(x, d, 1e4, 1e4, R), `${R} ${d}`);
      assert.ok(x === 0 || !clearOfCorners(x - 1, d, 1e4, 1e4, R), `${R} ${d}: no farther than needed`);
    }
    assert.ok(cornerInset(R, cornerPad(R)) <= cornerPad(R), 'at the side margin\'s height, the side margin is enough');
  }
  // the phone's 16:9 window (28 px corners in a 260 px window, 1280 × 720): the top line and the E / I
  // line 11 px from the edges (were 43, the side margin), moved in 47 px more from the sides (90)
  const P = pipLayout(1280, 720, (CORNER_CSS * 1280) / 260);
  assert.deepEqual([P.edge, P.pad, P.head.x, P.smc.x], [11, 43, 90, 90]);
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
      assert.equal(above.h, three.line, 'a whole line, the E / I line under it being lower');
      assert.equal(above.y + above.h, below.y, 'right above the one before: the lines touch');
      // moved in from the sides only as far as the rounded corners need at its own bottom
      assert.equal(above.x, Math.max(three.pad, cornerInset(80, height - below.y)));
      assert.ok(above.x <= below.x && above.w === width - 2 * above.x);
    }
    assert.equal(three.rows[0].h, Math.round(SMC_H * three.line), 'the E / I line keeps its own height');
    assert.ok(three.chart.y + three.chart.h < three.rows[2].y && three.chart.h > 0, 'the chart above all of them');
    assert.ok(three.chart.h < one.chart.h);
    // a line may be lower than a line (the trend line, TREND_H): the ones above it come down by as much
    const short = pipLayout(width, height, 80, 3, height, [SMC_H, TREND_H, 1]);
    assert.equal(short.rows[1].h, Math.round(TREND_H * short.line));
    assert.equal(short.rows[2].y + short.rows[2].h, short.rows[1].y, 'still touching');
    assert.equal(short.chart.h - three.chart.h, short.line - short.rows[1].h, 'the chart gets the room');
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
    // the E / I line's own texts (the ages) are inside its box at the very bottom
    const own = c.texts.filter((t) => /^\d+$/.test(t.str));
    assert.ok(own.length >= 6);
    for (const t of own) assert.ok(t.y0 >= L.smc.y - 1e-6 && t.y1 <= L.smc.y + L.smc.h + 1e-6, `${t.str}: still at the very bottom`);
    const { marks, cards } = smcShapes(c, L);
    assert.equal(cards.length, 6, 'its six cards');
    assert.equal(marks.length, 12, 'and their twelve marks are in the same line');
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

/**
 * True when the point is inside a W × H picture whose corners the window rounds with radius R, 2 px
 * clear of the rounding (as cornerPad and cornerInset keep it); the straight edges are not checked here.
 */
function clearOfCorners(px, py, W, H, R) {
  const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
  if (cx === px || cy === py) return true;
  return Math.hypot(px - cx, py - cy) <= R - 2 + 1e-6;
}

/**
 * Every text inside the area the window cannot cut: within the side margin (pad), within the small
 * margin at the top and the bottom edge (edge), and clear of the rounded corners; no two texts
 * overlapping, no bad text or coordinates.
 */
function checkDrawing(m, aspect, radius, label, frame = pictureSize(aspect)) {
  const { width, height, base = height } = frame;
  const c = recorder();
  const L = drawPip(c, m, { width, height, radius, base });
  const e = 0.5;
  for (const t of c.texts) {
    assert.doesNotMatch(t.str, BAD, `${label}: ${t.str}`);
    assert.equal(t.baseline, 'middle');
    assert.ok(t.x0 >= L.pad - e && t.x1 <= width - L.pad + e, `${label}: "${t.str}" off the sides`);
    assert.ok(t.y0 >= L.edge - e && t.y1 <= height - L.edge + e, `${label}: "${t.str}" off the top/bottom`);
    for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) {
      assert.ok(clearOfCorners(px, py, width, height, radius), `${label}: "${t.str}" cut by a rounded corner`);
    }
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
        // the chart: its label and the time left until the running candle closes; no price is written
        assert.deepEqual(strs.slice(0, 2), ['M5', '3:42']);
        assert.deepEqual(pricesOf(c), [], 'no price any more');
        // the line: no letter and no timeframe number, only the ages over the lit halves (the whipsaw's ~ after its M15's)
        assert.deepEqual(strs.slice(2), ['12', '0', '2', '~', '3', '3', '3']);
      }
      if (name === 'no structure') assert.deepEqual(strs.slice(2), [], 'nothing is written when nothing is known');
    }
  }
});

const CARD_BG = 'rgba(255,255,255,0.055)', TRACK = 'rgba(255,255,255,0.13)', DIVIDER = 'rgba(255,255,255,0.22)';
/**
 * The E / I line's drawn shapes, inside the line's box: the marks (a triangle; solid = a fill, hollow = a
 * stroke), the grey dashes (no break / no data), the cards' backgrounds, the pills (a rounded fill in a
 * side's colour at some opacity), the health bars (a track and its fill) and the divider, each with its box.
 */
function smcShapes(c, L) {
  const inRow = (y) => y >= L.smc.y - 1e-6 && y <= L.smc.y + L.smc.h + 1e-6;
  const box = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const own = c.shapes.map((sh, i) => ({ ...sh, i })).filter((sh) => sh.pts.length && sh.pts.every(([, y]) => inRow(y)));
  const rounded = own.filter((sh) => sh.pts.length > 3 && sh.kind === 'fill').map((sh) => ({ ...box(sh.pts), i: sh.i, color: sh.color }));
  const marks = own.filter((sh) => sh.pts.length === 3).map((sh) => ({ ...box(sh.pts), i: sh.i, up: sh.pts[0][1] < sh.pts[1][1], hollow: sh.kind === 'stroke', color: sh.color, lineWidth: sh.lineWidth }))
    .sort((p, q) => p.x0 - q.x0);
  const byX = (a) => a.sort((p, q) => p.x0 - q.x0);
  const dashes = c.bars.filter((b) => inRow(b.y) && inRow(b.y + b.h) && b.color === COLORS.na).map((b) => ({ x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h, color: b.color }));
  const divider = c.bars.filter((b) => inRow(b.y) && inRow(b.y + b.h) && b.color === DIVIDER).map((b) => ({ x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h }));
  return {
    marks, divider, dashes: byX(dashes),
    cards: byX(rounded.filter((r) => r.color === CARD_BG)),
    tracks: byX(rounded.filter((r) => r.color === TRACK)),
    fills: byX(rounded.filter((r) => [COLORS.bull, COLORS.bear, COLORS.poc].includes(r.color))),
    pills: byX(rounded.filter((r) => ![CARD_BG, TRACK, COLORS.bull, COLORS.bear, COLORS.poc].includes(r.color))),
  };
}
const GLYPH = (m) => (m.up ? (m.hollow ? '△' : '▲') : (m.hollow ? '▽' : '▼'));
/**
 * The line's six cards left to right (I's M1 · M5 · M15, then E's), each { x0, x1, halves: [CHoCH, BOS] } with
 * a half { g: its mark's glyph or '–' (no break / no data), mark, dash, lit (the big one), age (the number
 * beside it: the card's number, written next to the lit mark, between the two halves), tilde }, and the card's
 * health bar { track, fill } and its pill, if any.
 */
function cardsOf(c, L) {
  const sh = smcShapes(c, L), row = c.texts.filter((t) => t.y0 >= L.smc.y - 1e-6 && t.y1 <= L.smc.y + L.smc.h + 1e-6);
  const biggest = Math.max(0, ...sh.marks.map((m) => m.y1 - m.y0));
  return sh.cards.map((k) => {
    const inside = (o) => o.x0 >= k.x0 - 1e-6 && o.x1 <= k.x1 + 1e-6;
    const mid = (k.x0 + k.x1) / 2;
    const half = (o) => ((o.x0 + o.x1) / 2 < mid ? 0 : 1);
    const number = row.find((t) => inside(t) && /^(\d+|99\+)$/.test(t.str));
    const halves = [0, 1].map((h) => {
      const mark = sh.marks.filter(inside).find((m) => half(m) === h) ?? null, dash = sh.dashes.filter(inside).find((d) => half(d) === h) ?? null;
      const texts = row.filter((t) => inside(t) && half(t) === h), lit = Boolean(mark) && mark.y1 - mark.y0 > 0.8 * biggest;
      return { mark, dash, g: mark ? GLYPH(mark) : '–', lit, age: lit ? number ?? null : null, tilde: texts.find((t) => t.str === '~') ?? null };
    });
    return { x0: k.x0, x1: k.x1, halves, track: sh.tracks.find(inside) ?? null, fill: sh.fills.find(inside) ?? null, pill: sh.pills.find((p) => p.x0 < k.x1 && p.x1 > k.x0) ?? null };
  });
}
/** The row of E or I in smcOf's rows (they come in the order the line shows them: I, then E). */
const rowOf = (rows, key) => rows.find((r) => r.key === key);
/** "#rrggbb" at opacity a, the way the pills are painted. */
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
/** s: the text size of the E / I line, from the whole line (its box is SMC_H of it): the marks and numbers are as big as before. */
const draw1280 = (smc) => { const c = recorder(), L = drawPip(c, model({ smc }), { width: 1280, height: 720 }); return { c, L, s: 0.72 * L.line }; };
/** The cards of smc drawn at 1280 × 720. */
const cardsFor = (smc) => { const { c, L } = draw1280(smc); return cardsOf(c, L); };

test('E / I line: six state cards, I on the left and E on the right, M1 · M5 · M15 in each; no letters, no numbers of timeframes', () => {
  const { c, L, s } = draw1280(smcOf(SMC));
  const cards = cardsOf(c, L);
  assert.equal(cards.length, 6);
  // the order alone says which is which: I's three, a wider gap with a divider in it, E's three
  const gaps = cards.slice(1).map((k, i) => k.x0 - cards[i].x1);
  assert.ok(gaps.every((g, i) => (i === 2 ? g > 0.35 * s : g > 0 && g < 0.2 * s)), `the gap between I and E is the wide one: ${gaps.map((g) => (g / s).toFixed(2))}`);
  const { divider } = smcShapes(c, L);
  assert.equal(divider.length, 1);
  assert.ok(divider[0].x0 > cards[2].x1 && divider[0].x1 < cards[3].x0, 'the divider between I and E');
  // no I, E, 1, 5, 15, no dot between, and no font glyph for a mark (a phone without them would draw boxes)
  assert.ok(!c.texts.some((t) => ['I', 'E', '1', '5', '15', '·'].includes(t.str)));
  assert.ok(!c.texts.some((t) => /[▲▼△▽–−-]/.test(t.str)));
  // each card: CHoCH on the left (hollow), BOS on the right (solid): I's M1 is confirmed down (its CHoCH▽ older), M5 turned up
  // (the BOS▼ before it is older), M15 turned up again after a failed turn; E is confirmed up on all three (its CHoCH▲ older)
  assert.deepEqual(cards.map((k) => k.halves.map((h) => h.g)), [['▽', '▼'], ['△', '▼'], ['△', '▲'], ['△', '▲'], ['△', '▲'], ['△', '▲']]);
  // the half that is the current state is the big one: the BOS when it confirms, the CHoCH while it waits
  assert.deepEqual(cards.map((k) => k.halves.map((h) => h.lit)), [[false, true], [true, false], [true, false], [false, true], [false, true], [false, true]]);
  const marks = cards.flatMap((k) => k.halves.map((h) => h.mark));
  // colours: the big one green up / red down, the small reminder grey; solid is a fill, hollow a stroke with round joins
  assert.deepEqual(cards.flatMap((k) => k.halves.map((h) => h.mark.color)), [
    COLORS.na, COLORS.bear, COLORS.bull, COLORS.na, COLORS.bull, COLORS.na, COLORS.na, COLORS.bull, COLORS.na, COLORS.bull, COLORS.na, COLORS.bull]);
  assert.equal(c.lineJoin, 'round');
  const big = marks[1], small = marks[0];
  assert.equal(big.lineWidth, undefined);
  assert.ok(small.lineWidth >= 1.5);
  const hh = (m) => m.y1 - m.y0;
  assert.ok(Math.abs(hh(big) / hh(marks[2]) - 0.9 / 0.62) < 0.1 || hh(big) > 1.2 * hh(marks[0]), 'the lit mark is bigger than the grey one: size says it, not only colour');
  // a triangle: up has its tip on top, down at the bottom
  assert.ok(!marks[1].up && marks[2].up);
  // the CHoCH half is always to the left of its BOS half, in every card
  for (const k of cards) assert.ok(k.halves[0].mark.x1 <= k.halves[1].mark.x0 + 1e-6);
  // the same size across the line: all the big ones alike, all the small ones alike
  const bigs = marks.filter((_, i) => cards[i >> 1].halves[i & 1].lit), smalls = marks.filter((_, i) => !cards[i >> 1].halves[i & 1].lit);
  for (const g of [bigs, smalls]) assert.ok(g.every((m) => Math.abs(hh(m) - hh(g[0])) < 0.2 * hh(g[0])), 'one size for all the big ones, one for all the small ones (a hollow outline is kept inside the solid one\'s size)');
});

test('E / I line: beside the big half how many candles ago that break was (0 = the newest candle, "99+" beyond), beside no other half; not over it, so the line stays low', () => {
  const { c, L, s } = draw1280(smcOf(SMC));
  const cards = cardsOf(c, L);
  // I: M1 BOS 12, M5 CHoCH 0, M15 CHoCH 2; E: BOS 3 three times
  assert.deepEqual(cards.map((k) => k.halves.map((h) => h.age?.str ?? null)), [[null, '12'], ['0', null], ['2', null], [null, '3'], [null, '3'], [null, '3']]);
  for (const k of cards) for (const h of k.halves) if (h.age) {
    assert.equal(h.age.color, COLORS.text);
    // beside the lit mark, in the room between the card's two halves: after a CHoCH (left half), before a BOS (right half), close to it
    const left = h === k.halves[0], gap = left ? h.age.x0 - h.mark.x1 : h.mark.x0 - h.age.x1;
    assert.ok(gap > 0.02 * s && gap < 0.25 * s, `${h.age.str}: next to its mark, ${(gap / s).toFixed(2)} s away`);
    assert.ok(left ? h.age.x1 <= k.halves[1].mark.x0 - 0.05 * s : h.age.x0 >= k.halves[0].mark.x1 + 0.05 * s, 'it does not reach the other half\'s mark');
    // level with the mark, not over it
    const my = (h.mark.y0 + h.mark.y1) / 2, ay = (h.age.y0 + h.age.y1) / 2;
    assert.ok(Math.abs(ay - my) < 0.12 * s, `${h.age.str}: level with its mark`);
    assert.ok(h.age.y1 > h.mark.y0 && h.age.y0 < h.mark.y1, 'in the mark\'s own height: nothing above it');
    assert.equal(h.age.align, left ? 'left' : 'right', 'written from the mark outwards: its digits stay next to it');
    assert.ok(Math.abs(h.age.size - 0.46 * s) < 0.2, `the number's size ${h.age.size}: unchanged, as big as before`);
  }
  // nothing is above the marks any more: no text higher than the marks' top (the line has no head room)
  const markTop = Math.min(...cards.flatMap((k) => k.halves.map((h) => h.mark?.y0 ?? Infinity)));
  for (const t of c.texts.filter((x) => x.y0 >= L.smc.y - 1e-6)) assert.ok(t.y0 >= markTop - 0.15 * s, `"${t.str}" is not over the marks`);
  // 99 is written, 100 and more are "99+" (a little smaller, so it keeps its room); no age known: no number
  const ages = (bosAge) => cardsFor(smcOf({ M1: { external: { ...UP, bosAge }, internal: UP } }))[3].halves[1].age;
  assert.equal(ages(99).str, '99');
  const long = ages(100);
  assert.equal(long.str, '99+');
  assert.ok(Math.abs(long.size - 0.38 * s) < 0.2 && long.x1 - long.x0 <= 0.77 * s, 'it fits in its room beside the mark');
  assert.equal(ages(1e9).str, '99+');
  assert.equal(ages(null), null);
  assert.equal(ages(undefined), null);
  assert.equal(ages(NaN), null);
  assert.equal(ages(-3), null);
  assert.equal(ages(2.6).str, '3', 'whole candles');
  // a CHoCH waiting for its BOS shows the CHoCH's age, not the older BOS's
  const turn = cardsFor(smcOf({ M1: { external: { ...TURN_UP, chochAge: 5, bosAge: 30 }, internal: UP } }))[3];
  assert.deepEqual(turn.halves.map((h) => h.age?.str ?? null), ['5', null]);
});

test('E / I line: under each card one bar, how far the close is from the swing whose break would be the next CHoCH: longer = farther, amber when near; E\'s is twice as long a scale as I\'s', () => {
  const { c, L, s } = draw1280(smcOf(SMC));
  const cards = cardsOf(c, L);
  const W = 1.76 * s;
  for (const k of cards) {
    assert.ok(k.track && k.fill, 'a track and a fill');
    assert.ok(Math.abs(k.track.x1 - k.track.x0 - W) < 1e-6, 'a full bar is 1.76 s long');
    assert.ok(Math.abs((k.track.x0 + k.track.x1) / 2 - (k.x0 + k.x1) / 2) < 0.5, 'centred under its card');
    assert.ok(k.fill.x0 >= k.track.x0 - 1e-6 && k.fill.x1 <= k.track.x1 + 1e-6, 'the fill in its track');
    assert.ok(k.track.y0 > Math.max(...k.halves.map((h) => h.mark.y1)) - 0.1 * s, 'under the marks');
    assert.ok(k.track.y1 <= L.smc.y + L.smc.h && k.track.y0 >= L.smc.y, 'inside the line');
  }
  // the share: flip / (4 ATRs for I, 8 for E), at least a tenth; the colour of the card's side, amber within a eighth of the full bar
  const share = (k) => (k.fill.x1 - k.fill.x0) / W;
  assert.deepEqual(cards.map((k) => k.fill.color), [COLORS.poc, COLORS.bull, COLORS.bull, COLORS.bull, COLORS.bull, COLORS.bull], 'I M1 is 0.4 ATR from the swing: amber');
  assert.deepEqual(cards.map((k) => Math.round(share(k) * 1000) / 1000), [0.1, 0.375, 1, 0.4, 0.4, 0.4]);
  // the same distance is half as long on E's scale
  const same = cardsFor(smcOf({ M1: { external: UP, internal: UP } }));
  assert.ok(Math.abs(share(same[0]) - 3.2 / 4) < 1e-9 && Math.abs(share(same[3]) - 3.2 / 8) < 1e-9);
  // amber from 0.5 ATR on I's scale, 1 ATR on E's; a bear's bar is red
  const flips = (i, e) => cardsFor(smcOf({ M1: { internal: { ...UP, flip: i }, external: { ...DOWN, flip: e } } }));
  assert.deepEqual([flips(0.5, 1)[0].fill.color, flips(0.51, 1.01)[0].fill.color, flips(0.5, 1)[3].fill.color, flips(0.5, 1.01)[3].fill.color], [COLORS.poc, COLORS.bull, COLORS.poc, COLORS.bear]);
  // none when it is not known (no ATR, no swing yet, no break), and no bar for an unknown timeframe
  for (const f of [null, undefined, NaN, -1, 'x']) assert.equal(flips(f, f)[0].fill, null, String(f));
  assert.equal(flips(null, null)[0].track, null, 'no track either');
  // a far-off swing is a full bar, no more
  assert.ok(Math.abs(share(flips(40, 99)[0]) - 1) < 1e-9 && Math.abs(share(flips(40, 99)[3]) - 1) < 1e-9, 'beyond the scale: a full bar');
});

test('E / I line: no break yet or no data is a grey dash in each half, nothing else: no number, no bar, no pill', () => {
  const none = { bos: 0, choch: 0, bosT: null, chochT: null, run: 0, bosAge: null, chochAge: null, flip: null };
  for (const [name, smc] of [['no structure', smcOf(null)], ['no break yet', smcOf({ M1: { external: none, internal: none }, M5: { external: none, internal: none }, M15: { external: none, internal: none } })]]) {
    const { c, L, s } = draw1280(smc);
    const sh = smcShapes(c, L), cards = cardsOf(c, L);
    assert.equal(sh.marks.length, 0, name);
    assert.equal(sh.pills.length, 0, name);
    assert.equal(sh.fills.length + sh.tracks.length, 0, `${name}: no bar`);
    assert.equal(cards.length, 6, `${name}: the cards are there`);
    assert.deepEqual(cards.map((k) => k.halves.map((h) => h.g)), Array(6).fill(['–', '–']), name);
    assert.ok(sh.dashes.every((b) => b.color === COLORS.na), name);
    assert.equal(sh.dashes.length, 12);
    // level with the middle of a triangle's height, so the line reads as one
    for (const b of sh.dashes) assert.ok(Math.abs((b.y0 + b.y1) / 2 - (L.smc.y + L.smc.h / 2 - 0.15 * s)) < 1e-6, `${name}: centred`);
    assert.deepEqual(c.texts.filter((t) => t.y0 >= L.smc.y - 1e-6), [], `${name}: no text, a font's dash least of all`);
  }
  // a mix: M1 of E has no data, M15 of I has no break yet; the cards of the others are whole
  const { c, L } = draw1280(smcOf({ M1: null, M5: SMC.M5, M15: { external: UP, internal: none } }));
  const cards = cardsOf(c, L);
  assert.deepEqual(cards.map((k) => k.halves.map((h) => h.g)), [['–', '–'], ['△', '▼'], ['–', '–'], ['–', '–'], ['△', '▲'], ['△', '▲']]);
  assert.deepEqual(cards.map((k) => [Boolean(k.fill), Boolean(k.track)]), [[false, false], [true, true], [false, false], [false, false], [true, true], [true, true]]);
});

test('E / I line: a small amber ~ inside the big hollow mark of a whipsaw, nowhere else', () => {
  const { c, L, s } = draw1280(smcOf(SMC));
  const cards = cardsOf(c, L);
  const tildes = c.texts.filter((t) => t.str === '~');
  assert.equal(tildes.length, 1);
  assert.equal(tildes[0].color, COLORS.poc);
  const k = cards[2], m = k.halves[0].mark; // I's M15: a CHoCH after a CHoCH
  assert.equal(k.halves[0].tilde, tildes[0]);
  assert.equal(k.halves[0].lit && m.hollow, true);
  const cx = (tildes[0].x0 + tildes[0].x1) / 2, cy = (tildes[0].y0 + tildes[0].y1) / 2;
  assert.ok(cx > m.x0 && cx < m.x1 && cy > m.y0 - 0.1 * s && cy < m.y1 + 0.1 * s, 'inside its mark: it takes no room of its own');
  assert.ok(tildes[0].size < 0.6 * s);
  // the line is as wide with it as without it
  const plain = draw1280(smcOf({ ...SMC, M15: { ...SMC.M15, internal: { ...TURN_UP, flip: 5 } } }));
  assert.deepEqual(smcShapes(plain.c, plain.L).cards.map((x) => [x.x0, x.x1]), cards.map((x) => [x.x0, x.x1]));
  // a CHoCH that is not a whipsaw, a confirmed BOS and a small grey half carry none
  assert.equal(c.texts.filter((t) => t.str === '~').length, 1);
});

test('E / I line: a pill behind the cards that lean one way: over all three, or over M5 and M15 only', () => {
  const { c, L } = draw1280(smcOf(SMC));
  const sh = smcShapes(c, L), cards = cardsOf(c, L);
  const { marks, pills } = sh;
  assert.equal(pills.length, 2);
  const [i, e] = pills; // I is on the left, E on the right
  // I: M1 is down (a pullback against M5 and M15, which are up and wait for a BOS): a lighter pill over M5 and M15
  assert.equal(i.color, rgba(COLORS.bull, 0.09));
  assert.ok(i.x0 > cards[0].x1, 'I: M1 is left out');
  assert.ok(i.x0 < cards[1].x0 && i.x1 > cards[2].x1, 'I: over M5 and M15');
  assert.ok(i.x1 < cards[3].x0, 'I: not over E');
  // E: M1 · M5 · M15 all up and all confirmed: one pill over the three, the strong one
  assert.equal(e.color, rgba(COLORS.bull, 0.32));
  assert.ok(e.x0 < cards[3].x0 && e.x1 > cards[5].x1, 'E: over the three cards');
  assert.ok(e.x0 > cards[2].x1, 'E: not over I');
  // the card backgrounds, then the pills, then the marks: a pill never covers a mark
  const bgLast = Math.max(...sh.cards.map((k) => k.i));
  assert.ok(pills.every((p) => p.i > bgLast) && marks.every((m) => m.i > Math.max(...pills.map((p) => p.i))), 'the pills lie under the marks');
  // inside the line, rounded
  for (const p of pills) assert.ok(p.y0 >= L.smc.y - 1e-6 && p.y1 <= L.smc.y + L.smc.h + 1e-6 && p.y1 - p.y0 > 0.7 * L.smc.h, 'inside the line, nearly its height');
  // the colour follows the side: all down is red
  const down = smcOf({ M1: { external: DOWN, internal: DOWN }, M5: { external: DOWN, internal: DOWN }, M15: { external: DOWN, internal: DOWN } });
  const d = draw1280(down);
  assert.deepEqual(smcShapes(d.c, d.L).pills.map((p) => p.color), [rgba(COLORS.bear, 0.32), rgba(COLORS.bear, 0.32)]);
  // not all the cells confirmed (a CHoCH under it): the pill is lighter
  const wait = smcOf({ M1: { external: UP, internal: UP }, M5: { external: UP, internal: UP }, M15: { external: TURN_UP, internal: UP } });
  const w = draw1280(wait);
  assert.deepEqual(smcShapes(w.c, w.L).pills.map((p) => p.color), [rgba(COLORS.bull, 0.32), rgba(COLORS.bull, 0.15)], 'I confirmed on the left, E waiting on the right');
  // none when the timeframes do not lean one way
  const split = draw1280(smcOf({ M1: { external: UP, internal: UP }, M5: { external: DOWN, internal: UP }, M15: { external: UP, internal: DOWN } }));
  assert.equal(smcShapes(split.c, split.L).pills.length, 0);
});

test('E / I line: the same width in every state, never wider than the very old line at its widest (14.8 text sizes), one line inside its box at every shape', () => {
  const W = { bos: 1, choch: 1, bosT: 5, chochT: 12, run: 2, bosAge: 120, chochAge: 99, flip: 0 };
  const widest = smcOf({ M1: { external: W, internal: W }, M5: { external: W, internal: W }, M15: { external: W, internal: W } });
  assert.deepEqual(widest.map((r) => r.cells.map((x) => x.whipsaw)), [[true, true, true], [true, true, true]]);
  const states = [['widest', widest], ['data', smcOf(SMC)], ['unknown', smcOf(null)], ['no break', smcOf({ M1: { external: { bos: 0, choch: 0 }, internal: { bos: 0, choch: 0 } } })]];
  const extentOf = (c, L) => { const k = smcShapes(c, L).cards; return [k[0].x0, k.at(-1).x1]; };
  // the very old line was 11.85 sizes wide with no whipsaw and up to 14.8 with five (the age over the mark made the
  // cards narrower, 11.7); with the age beside the mark the line is as wide as that widest old one, and the same in every state
  const base = draw1280(widest), [bx0, bx1] = extentOf(base.c, base.L);
  assert.ok((bx1 - bx0) / base.s < 14.8 && (bx1 - bx0) / base.s > 14, `${((bx1 - bx0) / base.s).toFixed(2)} sizes wide`);
  for (const [name, smc] of states) {
    const one = draw1280(smc), [x0, x1] = extentOf(one.c, one.L);
    assert.ok(Math.abs(x0 - bx0) < 1e-6 && Math.abs(x1 - bx1) < 1e-6, `${name}: the same width`);
  }
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const [name, smc] of states) {
      const label = `${name} @ ${aspect.toFixed(2)}`;
      const c = checkDrawing(model({ smc }), aspect, 80, label);
      const S = pipLayout(width, height, 80).smc;
      const mid = S.y + S.h / 2;
      const row = c.texts.slice(2);
      // every text of the line is inside its box, on the line's level or above it (the numbers), never below
      for (const t of row) {
        assert.ok(t.y1 <= S.y + S.h + 1e-6 && t.y0 >= S.y - 1e-6, `${label}: "${t.str}" in the line's height`);
        assert.ok(t.x0 >= S.x - 0.5 && t.x1 <= S.x + S.w + 0.5, `${label}: "${t.str}" fits the width`);
      }
      const sh = smcShapes(c, { smc: S });
      assert.equal(sh.cards.length, 6, label);
      assert.equal(sh.marks.length + sh.dashes.length, 12, label);
      for (const shape of [...sh.marks, ...sh.dashes, ...sh.pills, ...sh.cards, ...sh.tracks, ...sh.fills]) {
        assert.ok(shape.x0 >= S.x - 0.5 && shape.x1 <= S.x + S.w + 0.5, `${label}: a shape off the line's width`);
        assert.ok(shape.y0 >= S.y - 1e-6 && shape.y1 <= S.y + S.h + 1e-6, `${label}: a shape off the line's height`);
      }
      assert.ok(Math.abs(mid - (S.y + S.h / 2)) < 1e-9);
      // the cards keep their order and do not run into each other
      for (let k = 1; k < sh.cards.length; k++) assert.ok(sh.cards[k].x0 >= sh.cards[k - 1].x1 - 1e-6, `${label}: cards overlap`);
      // a card's marks stay in their half and do not touch each other or a number of another half
      const cards = cardsOf(c, { smc: S });
      for (const k of cards) {
        assert.ok(k.halves[0].mark ? k.halves[0].mark.x1 <= k.halves[1].mark?.x0 + 1e-6 || !k.halves[1].mark : true, `${label}: marks overlap`);
        for (const h of k.halves) if (h.mark) assert.ok(h.mark.x0 >= k.x0 && h.mark.x1 <= k.x1, `${label}: a mark leaves its card`);
      }
    }
  }
});

test('E / I line: lower than a line, so the chart (and every engine line over it) gets the room; the marks and numbers keep their size', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect), radius = (CORNER_CSS * width) / 260, at = aspect.toFixed(2);
    // the same picture with the E / I line a whole line high (what it was): the chart was smaller, the other lines were higher
    for (const rows of [[SMC_H], [SMC_H, TREND_H], [SMC_H, TREND_H, 1, 1]]) {
      const now = pipLayout(width, height, radius, rows.length, height, rows), was = pipLayout(width, height, radius, rows.length, height, [1, ...rows.slice(1)]);
      assert.equal(now.chart.h - was.chart.h, was.smc.h - now.smc.h, `${at}: the chart gets all the room the line gave up`);
      assert.ok(now.chart.h > was.chart.h && now.chart.y === was.chart.y, `${at}: the chart is bigger, from the same top`);
      for (let k = 1; k < rows.length; k++) assert.equal(now.rows[k].y - was.rows[k].y, was.smc.h - now.smc.h, `${at}: the lines above come down by as much`);
      assert.equal(now.rows[0].y + now.rows[0].h, was.rows[0].y + was.rows[0].h, `${at}: still at the bottom edge`);
    }
    // the marks and the numbers: the size the whole line gave them (0.72 of it), not 0.72 of the lower box
    const c = recorder(), L = drawPip(c, model({ smc: smcOf(SMC) }), { width, height, radius });
    const s = 0.72 * L.line, sh = smcShapes(c, L), cards = cardsOf(c, L);
    const lit = cards.flatMap((k) => k.halves.filter((h) => h.lit));
    assert.equal(lit.length, 6, at);
    for (const h of lit.filter((x) => !x.mark.hollow)) assert.ok(Math.abs(h.mark.y1 - h.mark.y0 - 0.9 * 0.62 * s) < 0.02 * s, `${at}: a lit solid mark is 0.9 s × 0.62`);
    for (const h of lit.filter((x) => x.age)) assert.ok(Math.abs(h.age.size - 0.46 * s) < 0.11, `${at}: a number is 0.46 s (${h.age.size} vs ${(0.46 * s).toFixed(1)})`);
    assert.equal(sh.marks.length, 12, at);
    // and all of it inside the lower line, with some room over and under
    for (const m of sh.marks) assert.ok(m.y0 > L.smc.y + 0.03 * L.smc.h && m.y1 < L.smc.y + L.smc.h - 0.03 * L.smc.h, `${at}: a mark inside the line`);
    for (const k of cards) assert.ok(k.track.y0 > Math.max(...k.halves.map((h) => h.mark.y1)) && k.track.y1 < L.smc.y + L.smc.h, `${at}: the bar under the marks, inside the line`);
  }
  // 16:9, a phone's window: the line 60 px high (was 79) and the chart 19 px higher
  const R = (CORNER_CSS * 1280) / 260, P = pipLayout(1280, 720, R, 2, 720, [SMC_H, TREND_H]), Q = pipLayout(1280, 720, R, 2, 720, [1, TREND_H]);
  assert.deepEqual([P.smc.h, Q.smc.h, Math.round(P.chart.h - Q.chart.h)], [60, 79, 19]);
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

test('E / I cells: both halves\' ways, the age of the state\'s break and the distance to the next CHoCH swing; unknown is null', () => {
  const none = { bos: 0, choch: 0, bosT: null, chochT: null, run: 0 };
  const cell = (x) => rowOf(smcOf({ M1: { external: x }, M5: null, M15: null }), 'E').cells[0];
  const fields = (x) => { const k = cell(x); return [k.choch, k.bos, k.age, k.flip]; };
  // confirmed (BOS): the BOS's age; the CHoCH half keeps its way
  assert.deepEqual(fields(UP), [1, 1, 3, 3.2]);
  assert.deepEqual(fields(DOWN), [-1, -1, 12, 0.4]);
  // waiting (CHoCH): the CHoCH's age (0 = the newest candle); the BOS half keeps the older BOS's way, which is against it
  assert.deepEqual(fields(TURN_UP), [1, -1, 0, 1.5]);
  assert.deepEqual(fields(WHIP_UP), [1, 1, 2, 5]);
  // a trend whose first break was a BOS: no CHoCH half
  assert.deepEqual(fields({ bos: 1, choch: 0, bosT: 5, chochT: null, run: 0, bosAge: 7, chochAge: null, flip: 1 }), [0, 1, 7, 1]);
  // no break yet, no data: nothing to measure
  assert.deepEqual(fields(none), [0, 0, null, null]);
  assert.deepEqual(fields(null), [0, 0, null, null]);
  assert.deepEqual(fields({ ...none, flip: 2, bosAge: 3 }), [0, 0, null, null], 'a number without a break is not shown');
  // numbers that are not known stay null: never zero, never a guess
  for (const bad of [null, undefined, NaN, -1, '3', Infinity]) {
    assert.equal(cell({ ...UP, bosAge: bad }).age, null, `age ${String(bad)}`);
    assert.equal(cell({ ...UP, flip: bad }).flip, null, `flip ${String(bad)}`);
  }
  assert.equal(cell({ ...UP, bosAge: 2.6 }).age, 3, 'whole candles');
  assert.equal(cell({ ...UP, flip: 0 }).flip, 0, 'right at the swing is a distance of 0, not unknown');
  // the cell says the same as before about its state
  for (const x of [UP, DOWN, TURN_UP, WHIP_UP]) {
    const bare = cell({ ...x, bosAge: null, chochAge: null, flip: null });
    assert.deepEqual([cell(x).dir, cell(x).state, cell(x).whipsaw], [bare.dir, bare.state, bare.whipsaw]);
  }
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
  assert.ok(Math.abs(left.x1 - (L.head.x + L.head.w)) < 1e-6, 'at the right end of the top line');
  assert.ok(Math.abs(label.x0 - L.head.x) < 1e-6, 'the label at its left end');
  assert.ok(Math.abs((left.y0 + left.y1) / 2 - (label.y0 + label.y1) / 2) < 1e-6, 'on the label\'s line, at the top');
  assert.equal(left.size, label.size, 'as big as the label');
  assert.equal(left.color, COLORS.text);
  assert.ok(left.x0 > label.x1, 'clear of the label');
  assert.deepEqual(pricesOf(c), [], 'no highest price, no lowest price: none is written');
  // it counts down with the clock: each second a new picture
  const later = recorder();
  drawPip(later, model({ chart: chartOf(candles(60), running, 'M5', [], 9) }), { width: 1280, height: 720 });
  assert.ok(later.texts.some((t) => t.str === '0:09'));
  // no time: nothing at the top right
  const none = recorder();
  drawPip(none, model({ chart: chartOf(candles(60), running) }), { width: 1280, height: 720 });
  assert.equal(none.texts[0].str, 'M5');
  assert.ok(!none.texts.some((t) => /^\d+:\d\d$/.test(t.str)), 'no time, no text at the top right');
  for (const aspect of SHAPES) checkDrawing(model({ chart: chartOf(candles(60), running, 'M5', [], 300) }), aspect, 80, `time @ ${aspect.toFixed(2)}`);
});

/** The candles' rects in a picture: their dark ground's (drawn first, all of them) and their own, a wick and a body each. */
function candleRectsOf(c) {
  const all = c.calls.filter(([n]) => n === 'rect'), of = (colors) => all.filter((r) => colors.includes(r[5])), ground = of([COLORS.bg]), rects = of([COLORS.bull, COLORS.bear, COLORS.na]);
  assert.equal(ground.length + rects.length, all.length, 'no other rects');
  assert.deepEqual(all.slice(0, ground.length), ground, 'the ground under all of them');
  return { ground, rects };
}
test('chart: green and red candles that fit, the newest at the right edge, a white line at the price', () => {
  const c = recorder();
  const L = drawPip(c, model(), { width: 1280, height: 720 });
  const { ground, rects } = candleRectsOf(c);
  const slot = 0.4 * L.line;
  assert.equal(rects.length, 2 * Math.min(61, Math.floor(L.chart.w / slot)), 'a wick and a body per candle');
  for (const [, x, y, w, h, fill] of rects) {
    assert.ok(x >= L.chart.x - 1e-6 && x + w <= L.chart.x + L.chart.w + 1e-6);
    assert.ok(y >= L.chart.y && y + h <= L.chart.y + L.chart.h);
    assert.ok([COLORS.bull, COLORS.bear, COLORS.na].includes(fill));
    // on a dark ground a thin edge wider, inside the chart too
    const g = ground.find(([, gx, gy, gw, gh]) => gx <= x + 1e-6 && gx + gw >= x + w - 1e-6 && gy <= y + 1e-6 && gy + gh >= y + h - 1e-6 && gw - w <= 2 * CANDLE_EDGE * L.line + 1e-6);
    assert.ok(g && g[1] >= L.chart.x - 1e-6 && g[1] + g[3] <= L.chart.x + L.chart.w + 1e-6 && g[2] >= L.chart.y - 1e-6 && g[2] + g[4] <= L.chart.y + L.chart.h + 1e-6, 'its ground');
  }
  assert.equal(ground.length, rects.length, 'a ground each');
  const body = rects.reduce((a, r) => (r[1] + r[3] > a[1] + a[3] ? r : a));
  assert.equal(body[5], COLORS.bull, 'the running candle is up');
  assert.ok(L.chart.x + L.chart.w - (body[1] + body[3]) < slot, 'at the right edge');
  // the price line (pure white: tests/candlesOnTop.test.js): twice as thick as the faint one it was (4 px at 1280 × 720), at the running candle's close
  const priceW = PRICE_LINE.width * L.line;
  const isLine = ([n, x, , w, h]) => n === 'fillRect' && x === L.chart.x && w === L.chart.w && Math.abs(h - priceW) < 1e-6, line = c.calls.find(isLine);
  assert.ok(line, 'the price line');
  assert.ok(priceW > 3 && priceW < 5, `${priceW} px`);
  const body1 = rects.reduce((a, r) => (r[1] + r[3] > a[1] + a[3] ? r : a));
  assert.ok(Math.abs(line[2] + priceW / 2 - body1[2]) < 1e-6, 'at the price now (the running candle closes up, at its body top)');
  const still = recorder();
  drawPip(still, model({ chart: chartOf(candles(5), null) }), { width: 1280, height: 720 });
  assert.ok(!still.calls.some(isLine), 'no line without a running candle');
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
    assert.deepEqual([pip.canvas.width, pip.canvas.height], [912, 1368]);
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

test('floating window: always tall, 2:3: from the first frame on, whatever shape the phone reports and however often, closed and opened again, with or without data', async () => {
  assert.equal(PIP_SHAPE, 2 / 3);
  let m = { live: false }, resize, t = 0;
  const real = FakeVideo.prototype.requestPictureInPicture, seen = new Set(), pw = { addEventListener: (_, fn) => { resize = fn; } };
  FakeVideo.prototype.requestPictureInPicture = () => Promise.resolve(Object.assign(pw, FakeVideo.window));
  const pip = new VideoPip(() => {}, { source: () => m, now: () => t }), look = () => seen.add(`${pip.canvas.width} × ${pip.canvas.height}`);
  look(); // (before anything was opened: the video's first frames have this shape already)
  try {
    for (const first of [{ width: 513, height: 513 }, { width: 360, height: 800 }, { width: 400, height: 225 }, { width: 0, height: 0 }]) {
      FakeVideo.window = first; await pip.open(); look();
      for (const [width, height] of [[513, 513], [410, 615], [720, 1570], [640, 360], [300, 301], [1, 900]]) { Object.assign(pw, { width, height }); resize(); look(); }
      for (const next of [model(), withRsi(RSI_CASES.entry), withFlow(FLOW_CASES.entry), { ...model(), patternScore: null }, null]) { m = next; t += 1000; pip.refresh(); look(); }
      await pip.close(); look();
    }
    assert.deepEqual([...seen], ['912 × 1368']);
  } finally {
    await pip.close();
    FakeVideo.prototype.requestPictureInPicture = real;
    FakeVideo.window = { width: 400, height: 225 };
  }
});

test('floating window: the hidden video has the window\'s shape on the page too (Android opens the window in the shape of its box, in whole device pixels), on the screen, unseen and out of the way of taps', () => {
  const pip = new VideoPip(() => {}, { source: () => model() }), css = Object.fromEntries(pip.video.style.cssText.split(';').filter(Boolean).map((x) => x.split(':')));
  assert.deepEqual(css, { position: 'fixed', left: '0', top: '0', width: `${PIP_BOX.width}px`, height: `${PIP_BOX.height}px`, 'object-fit': 'fill', opacity: '0', 'pointer-events': 'none' });
  assert.equal(PIP_BOX.width / PIP_BOX.height, PIP_SHAPE);
  for (const dpr of [1, 1.5, 1.75, 2, 2.25, 2.5, 2.625, 2.75, 2.8125, 3, 3.5, 4]) { const w = PIP_BOX.width * dpr, h = PIP_BOX.height * dpr; assert.ok(Number.isInteger(w) && Number.isInteger(h), `${dpr}`); assert.ok(Math.abs((w + 1) / h - PIP_SHAPE) < 0.005 && Math.abs(w / (h + 1) - PIP_SHAPE) < 0.005, 'a pixel more by rounding does not matter'); }
});

test('floating window: its picture is the one a 2:3 window had before; only what the lines are sized for goes by their number', () => {
  for (const n of [0, 1, 2, 3, METER_LINES]) { const f = pipFrame(n), g = pictureFrame(baseAspect(2 / 3, n), n); assert.deepEqual([f.width, f.height], [912, 1368]); assert.ok(Math.abs(f.base / f.height - g.base / g.height) < 0.001, `${n}`); }
  assert.deepEqual(pipFrame(), pictureFrame(baseAspect(2 / 3, METER_LINES), METER_LINES)); assert.equal(pipFrame(0).base, 1368);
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

test('OPPO A6 (ColorOS): its tall window, 44 px corners at 2×: nothing is cut', async () => {
  // The window the user's phone opens: 410 × 615 device px, corners about 44 device px,
  // reported by Chrome in device px.
  FakeVideo.window = { width: 410, height: 615 };
  Object.assign(globalThis, { devicePixelRatio: 2, screen: { width: 360 } });
  const pip = new VideoPip(() => {}, { source: () => model() });
  try {
    await pip.open();
    assert.ok(Math.abs(pip.winW - 205) < 1e-9);
    const { width, height, ctx } = pip.canvas;
    const R = (44 / 410) * width; // the real corner, in picture px
    const L = pipLayout(width, height, (CORNER_CSS * width) / pip.winW);
    assert.ok(L.pad >= cornerPad(R), `pad ${L.pad} < ${cornerPad(R)}`);
    ctx.texts.length = 0; // only the last picture
    pip.refresh(true);
    assert.ok(ctx.texts.length >= 9, 'the label, the time and the E / I line\'s seven numbers');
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
  c.fill = () => { c.paints.push({ op: 'fill', color: c.fillStyle, at: c.calls.length }); fill(); c.shapes.at(-1).at = c.calls.length; };
  const stroke = c.stroke;
  c.stroke = () => { stroke(); c.shapes.at(-1).at = c.calls.length; };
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
// the E / I line is left out here (no rows, nothing drawn): these tests count the chart's own paths and fills
const withRanges = (ranges, extra = {}, left = LEFT) => model({ chart: chartOf(CHART, running, 'M5', ranges, left), smc: [], ...extra });
/** The chart's candle area, as candleChart lays it out. */
/** The candles' area (as pipDraw): the whole chart. */
const areaOf = (L) => ({ x: L.chart.x, y: L.chart.y, w: L.chart.w, h: L.chart.h });
/** Left and right edge of CHART candle j's slot (60 finished + the running one at the right edge). */
const slotOf = (A, slot, j) => [A.x + A.w - (61 - j) * slot, A.x + A.w - (60 - j) * slot];
/** The first paint of the candles (their dark ground: the first path of rects): all of a range comes before it. */
const candlesAt = (c) => c.shapes.find((s) => s.kind === 'fill' && s.color === COLORS.bg && s.at > c.calls.findIndex(([n]) => n === 'rect')).at;
/** The profiles' bars, behind the candles, of ranges that run and of broken ones; the POC's is the lighter one. */
const barsOf = (c, runs = true) => c.bars.filter((b) => [KIND(runs).bar, KIND(runs).top].includes(b.color));
const KIND = (runs) => (runs ? RANGE_COLORS.run : RANGE_COLORS.out);
/** The rooms, the outlines ({ x0, x1, top, bottom: the middles of its two edges, w: their thickness, closed: at the left }) and the POC lines, as drawn. */
const roomsOf = (c, runs = true) => c.shapes.filter((s) => s.kind === 'fill' && (runs ? [RANGE_COLORS.run.fill] : [RANGE_COLORS.out.up, RANGE_COLORS.out.down]).includes(s.color));
const EDGES = (runs) => (runs ? [RANGE_COLORS.run.edge] : [RANGE_COLORS.out.edge, ...Object.values(RANGE_COLORS.last)]); // (the last broken one's has colours of its own)
const outlinesOf = (c, runs = true) => c.shapes.filter((s) => s.kind === 'stroke' && s.pts.length > 3 && EDGES(runs).includes(s.color)).map((s) => {
  const xs = s.pts.map(([x]) => x), ys = s.pts.map(([, y]) => y);
  return { color: s.color, x0: Math.min(...xs), x1: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), w: s.lineWidth, dashed: s.dashed, at: s.at, closed: s.pts.length > 4, pts: s.pts };
});
const pocsOf = (c, runs = true) => c.shapes.filter((s) => s.kind === 'stroke' && s.color === KIND(runs).poc).map((s) => ({ x0: s.pts[0][0], x1: s.pts[1][0], y: s.pts[0][1], flat: s.pts[0][1] === s.pts[1][1], w: s.lineWidth, dashed: s.dashed, at: s.at }));
/** Every colour a range is drawn in. */
const RANGE_INKS = [...Object.values(RANGE_COLORS.run), ...Object.values(RANGE_COLORS.out), RANGE_COLORS.last.white];
const near = (a, b, d = 1e-6) => Math.abs(a - b) < d;
/** The middle of CHART candle j. */
const midOf = (A, slot, j) => slotOf(A, slot, j)[0] + slot / 2;

test('ranges: a room with a thick outline from the first candle on to the right edge while it runs, its profile and its POC, at every shape', () => {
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
  assert.equal(candleRectsOf(c).rects.length, 2 * Math.min(61, Math.floor(L.chart.w / slot)));
  const [x0] = slotOf(A, slot, 48); // its own candles 48 .. 53, the running one at the right edge
  assert.ok(near(slotOf(A, slot, 60)[1], right));
  // the room: filled, behind the candles, as high as the box
  const [room] = roomsOf(c), xs = room.pts.map(([x]) => x), ys = room.pts.map(([, y]) => y);
  assert.equal(roomsOf(c).length, 1);
  assert.ok(room.at < candlesAt(c), 'behind the candles');
  assert.ok(near(Math.min(...xs), x0) && near(Math.max(...xs), right), 'from its first candle on to the right edge: it runs');
  const yT = Math.min(...ys), yB = Math.max(...ys);
  // the outline: thick, solid, under the candles, closed at the left; its edges lie outside the box, against it: they cover no body
  const [o] = outlinesOf(c);
  assert.equal(outlinesOf(c).length, 1);
  assert.ok(o.at > room.at && o.at < candlesAt(c) && !o.dashed && o.closed);
  assert.ok(near(o.w, rangeEdge(L.line, true)) && o.w > 5 && o.w < 7, `plain to see: ${o.w} px`);
  assert.ok(near(o.x0 - o.w / 2, x0) && near(o.x1, right));
  assert.ok(near(o.top + o.w / 2, yT) && near(o.bottom - o.w / 2, yB), 'against the box, outside it');
  assert.equal(o.pts.filter(([x]) => near(x, right)).length, 2, 'open at the right: only the two edges end there');
  const rim = c.shapes.find((s) => s.kind === 'stroke' && s.color === RANGE_COLORS.rim);
  assert.ok(rim.at < o.at && rim.lineWidth > o.w && rim.lineWidth < 2 * o.w, 'on a dark rim');
  // the profile: a bar a price bin, in the room's blue, the POC's the lightest and the longest
  const profile = barsOf(c);
  assert.equal(profile.length, 24, 'one bar a price bin');
  const poc = profile.filter((b) => b.color === RANGE_COLORS.run.top);
  assert.equal(poc.length, 1, 'the POC bin is the light one');
  assert.equal(Math.max(...profile.map((b) => b.w)), poc[0].w, 'the POC bar is the longest');
  assert.ok(profile.every((b) => b.x >= x0 - 1e-6 && b.x + b.w <= x0 + 5 * slot + 1e-6 && b.w > 0 && b.y >= yT - 1 && b.y + b.h <= yB + 1), 'from the range\'s left edge, small, inside the box');
  const bars = c.paints.filter((q) => q.op === 'fillRect' && [RANGE_COLORS.run.bar, RANGE_COLORS.run.top].includes(q.color));
  assert.ok(bars.every((q) => q.at >= room.at && q.at < candlesAt(c)), 'on the room, behind the candles');
  // the POC: dashed, under the candles, thinner than the outline
  const [line] = pocsOf(c);
  assert.equal(pocsOf(c).length, 1);
  assert.ok(line.at > room.at && line.at < candlesAt(c) && line.dashed && line.flat);
  assert.ok(line.x0 >= x0 - 1e-6 && line.x0 <= x0 + 3 * o.w && near(line.x1, right), 'on to the right edge too');
  assert.ok(near(line.w, rangePoc(L.line)) && line.w > 2.5 && line.w < 3.5 && line.w < o.w, `${line.w} px`);
  assert.ok(line.y > yT && line.y < yB, 'the POC is inside the range');
  assert.equal(c.dash.length, 0, 'no dash is left set');
  for (const b of c.bars.filter((x) => RANGE_INKS.includes(x.color))) assert.ok(b.x >= A.x - 1e-6 && b.x + b.w <= right + 1e-6 && b.y >= A.y - 1e-6 && b.y + b.h <= A.y + A.h + 1e-6, 'inside the chart');
  assert.ok(o.top - o.w / 2 >= A.y - 1e-6 && o.bottom + o.w / 2 <= A.y + A.h + 1e-6, 'the outline too');
  assert.equal(c.shapes.filter((s) => s.pts.length === 3 && s.at > line.at).length, 0, 'no breakout mark while it runs');
  // (on a canvas with gradients) a light along its two edges, inside the room, fading inwards; a broken one is not lit
  const lights = (rs) => {
    const g = painter(), made = [];
    g.createLinearGradient = (gx0, from, gx1, to) => { const q = { from, to, stops: [], addColorStop: (k, color) => q.stops.push([k, color]) }; made.push(q); return q; };
    drawPip(g, withRanges(rs), { width: 1280, height: 720 });
    return made.map((q) => ({ ...q, bar: g.bars.find((b) => b.color === q) }));
  };
  const [up, down, ...more] = lights([rangeOf()]);
  assert.equal(more.length, 0);
  for (const [q, from, k] of [[up, yT, 1], [down, yB, -1]]) {
    assert.ok(near(q.from, from) && k * (q.to - q.from) > 0 && Math.abs(q.to - q.from) <= (yB - yT) / 2 + 1e-6, 'from the edge inwards');
    assert.deepEqual(q.stops, [[0, RANGE_COLORS.run.light], [1, RANGE_COLORS.run.dark]]);
    assert.ok(near(q.bar.x, x0) && near(q.bar.x + q.bar.w, right) && q.bar.y >= yT - 1e-6 && q.bar.y + q.bar.h <= yB + 1e-6);
  }
  assert.equal(lights([rangeOf(48, 6, outAt(58, 1))]).length, 0);
  // the POC drawn is the range's own, wherever it has moved to (the volume of candles that closed inside)
  const moved = painter();
  const r = rangeOf();
  drawPip(moved, withRanges([{ ...r, poc: r.lo + 0.9 * (r.hi - r.lo), pocBin: 21 }]), { width: 1280, height: 720 });
  assert.ok(pocsOf(moved)[0].y < line.y - 0.4 * (yB - yT), 'higher up, where it is now');
  // the bigger picture of a desktop window: the same lines, as thick for its size
  const big = painter();
  const LB = drawPip(big, withRanges([rangeOf()]), { width: 2560, height: 1440 });
  assert.ok(near(outlinesOf(big)[0].w, rangeEdge(LB.line, true)) && near(outlinesOf(big)[0].w, 2 * o.w));
});

test('a range\'s colours: blue, but for the fill of a broken one: a light green upwards, a light red downwards, the candles plain on it; the one that runs is the brighter', () => {
  const rgb = (s) => (s[0] === '#' ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.match(/[\d.]+/g).slice(0, 3).map(Number));
  for (const kind of ['run', 'out']) for (const [name, color] of Object.entries(RANGE_COLORS[kind])) {
    if (kind === 'out' && (name === 'up' || name === 'down')) continue;
    const [r, g, b] = rgb(color);
    assert.ok(b > g && g >= r, `${kind} ${name}: a blue, ${color}`);
    assert.ok(![COLORS.bull, COLORS.bear, COLORS.poc, '#ffffff'].includes(color));
  }
  const light = (s) => { const [r, g, b] = rgb(s); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const opacity = (s) => Number(s.match(/[\d.]+/g)[3]);
  assert.ok(light(RANGE_COLORS.run.edge) > 1.25 * light(RANGE_COLORS.out.edge), 'its outline');
  for (const part of ['bar', 'top', 'poc']) assert.ok(opacity(RANGE_COLORS.run[part]) > opacity(RANGE_COLORS.out[part]), part);
  // the fill of a broken one: the candles' own green and red, thin, so that a body of either colour stands out on either
  const shown = (s) => rgb(s).map((v, i) => v * opacity(s) + rgb(COLORS.bg)[i] * (1 - opacity(s)));
  const lum = (v) => v.map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((m, x, i) => m + x * [0.2126, 0.7152, 0.0722][i], 0);
  const { up, down, fill = null } = RANGE_COLORS.out;
  assert.equal(fill, null, 'no fill without a side');
  assert.deepEqual([rgb(up), rgb(down)], [rgb(COLORS.bull), rgb(COLORS.bear)]);
  for (const f of [up, down]) {
    assert.ok(opacity(f) >= 0.15 && opacity(f) < opacity(RANGE_COLORS.run.fill), `light, but seen: ${f}`);
    for (const body of [COLORS.bull, COLORS.bear]) assert.ok((lum(rgb(body)) + 0.05) / (lum(shown(f)) + 0.05) > 4.5, `${body} on ${f}`);
  }
  // the outline of the one that broke last: the candles' green and red, and a white the running one's ice blue is not taken for
  assert.deepEqual([RANGE_COLORS.last.up, RANGE_COLORS.last.down], [COLORS.bull, COLORS.bear]);
  assert.ok(Math.min(...rgb(RANGE_COLORS.last.white)) > 225 && Math.min(...rgb(RANGE_COLORS.run.edge)) < 150);
  assert.ok(rangeEdge(79, true) > rangeEdge(79, false) && rangeEdge(79, false) > rangePoc(79), 'and the thicker');
  assert.ok(rangeEdge(1, true) >= 2 && rangePoc(1) >= 1.5, 'never a hair');
});

test('range breakout: the room turns quiet, its fill green upwards and red downwards, it ends at the breakout candle\'s middle, a ▲ / ▼ on it', () => {
  for (const [dir, tone] of [[1, COLORS.bull], [-1, COLORS.bear]]) {
    const c = painter();
    const L = drawPip(c, withRanges([rangeOf(48, 6, outAt(58, dir))]), { width: 1280, height: 720 });
    const A = areaOf(L), slot = 0.4 * L.line;
    const [x0] = slotOf(A, slot, 48), mid = midOf(A, slot, 58);
    assert.deepEqual([roomsOf(c).length, outlinesOf(c).length, pocsOf(c).length, barsOf(c).length], [0, 0, 0, 0], 'nothing of a range that runs');
    const [o] = outlinesOf(c, false), [room] = roomsOf(c, false), [line] = pocsOf(c, false);
    assert.equal(outlinesOf(c, false).length, 1);
    assert.ok(near(o.w, rangeEdge(L.line, false)) && !o.dashed && near(o.x0 - o.w / 2, x0) && near(o.x1, mid), 'solid, up to the breakout candle\'s middle');
    assert.deepEqual(roomsOf(c, false).map((s) => s.color), [dir > 0 ? RANGE_COLORS.out.up : RANGE_COLORS.out.down], 'filled once, in the colour of the way it broke');
    assert.ok(room.at < candlesAt(c), 'behind the candles');
    const rx = room.pts.map(([x]) => x);
    assert.ok(near(Math.min(...rx), x0) && near(Math.max(...rx), mid), 'the room too');
    assert.ok(line.x0 < x0 + 3 * o.w && near(line.x1, mid), 'and the POC');
    assert.equal(barsOf(c, false).length, 24, 'its profile stays');
    // green and red: the candles and the one mark
    const mark = c.shapes.filter((s) => s.kind === 'fill' && s.at > line.at && s.at < candlesAt(c) && [COLORS.bull, COLORS.bear].includes(s.color));
    assert.equal(mark.length, 1);
    assert.equal(mark[0].color, tone);
    assert.ok(!c.bars.some((b) => [COLORS.bull, COLORS.bear].includes(b.color)), 'no green or red line');
    assert.ok(mark[0].pts.every(([x, y]) => Math.abs(x - mid) <= 0.2 * L.line && y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6), 'on the breakout candle, inside the chart');
  }
  // broken on the candle right after it: it ends in its middle, and its mark
  const next = painter();
  const L = drawPip(next, withRanges([rangeOf(48, 6, outAt(54, 1))]), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line, [line] = pocsOf(next, false);
  assert.ok(near(line.x1, midOf(A, slot, 54)) && near(outlinesOf(next, false)[0].x1, midOf(A, slot, 54)));
  assert.equal(next.shapes.filter((s) => s.kind === 'fill' && s.at > line.at && s.at < candlesAt(next) && s.color === COLORS.bull).length, 1);
});

test('the last broken range: the one whose breakout is the newest, whatever its place in the list; none without a breakout', () => {
  const a = rangeOf(30, 4, outAt(35, 1)), b = rangeOf(38, 2, outAt(42, -1)), runs = rangeOf(54, 5);
  assert.equal(lastBroken([a, b, runs]), b);
  assert.equal(lastBroken([b, runs, a]), b);
  assert.equal(lastBroken([a, { ...b, out: null }, runs]), a, 'a breakout that failed is none');
  for (const none of [undefined, null, [], [runs]]) assert.equal(lastBroken(none), null);
});

test('the last broken range\'s outline: green (red) and white, second by second, and nothing but its colour; another one breaks: that one alone', () => {
  const { up, down, white } = RANGE_COLORS.last, quiet = RANGE_COLORS.out.edge;
  const older = rangeOf(30, 4, outAt(35, 1)), last = rangeOf(38, 4, outAt(44, -1)), runs = rangeOf(50, 5);
  const draw = (rs, left, size = { width: 1280, height: 720 }) => { const c = painter(); drawPip(c, withRanges(rs, {}, left), size); return c; };
  const edges = (rs, left) => outlinesOf(draw(rs, left), false).map((o) => o.color);
  // second by second, the older one quiet all the while; up: green, down: red
  assert.deepEqual([10, 9, 8, 7, 1, 0].map((s) => edges([older, last, runs], s)), [white, down, white, down, down, white].map((x) => [quiet, x]));
  assert.deepEqual([10, 9].map((s) => edges([older, runs], s)), [[white], [up]]);
  assert.deepEqual(edges([older, last, runs], null), [quiet, down], 'no clock: its side\'s colour');
  // the one that runs breaks: it alone from then on; that breakout fails: the one before again
  const broke = { ...runs, ...outAt(57, 1) }, failed = { ...runs, failed: [{ t: CHART[57].t, dir: 1, back: CHART[58].t }] };
  assert.deepEqual([10, 9].map((s) => edges([older, last, broke], s)), [[quiet, quiet, white], [quiet, quiet, up]]);
  assert.deepEqual([10, 9].map((s) => edges([older, last, failed], s)), [[quiet, white], [quiet, down]]);
  // the last broken one off the chart's left: no other one takes its place
  assert.deepEqual(edges([{ ...older, start: CHART[2].t, end: CHART[5].t, ...outAt(6, 1) }, runs], 10), []);
  // from one second to the next nothing moves and nothing gets thicker, at every shape: every shape on the chart is the same but for that one colour
  const plain = (c) => c.shapes.filter((s) => s.kind === 'stroke' && s.pts.length > 3).map((s) => [s.pts, s.lineWidth, s.dashed]);
  for (const aspect of SHAPES) for (const r of [last, { ...last, start: CHART[0].t }, broke]) {
    const [a, b] = [10, 9].map((s) => draw([older, r], s, pictureSize(aspect))), [oa, ob] = [a, b].map((c) => outlinesOf(c, false).find((o) => o.color !== quiet));
    assert.deepEqual(plain(a), plain(b), `@ ${aspect.toFixed(2)}`);
    assert.deepEqual({ ...oa, color: 0 }, { ...ob, color: 0 });
    assert.ok(near(oa.w, outlinesOf(a, false)[0].w), 'as thick as any broken one\'s');
    assert.deepEqual(a.calls.filter(([n]) => n === 'rect'), b.calls.filter(([n]) => n === 'rect'), 'no candle moves');
  }
});

test('a failed breakout: a hollow grey △ / ▽ on its candle (not filled), the same range running on', () => {
  const fail = (i, dir) => ({ t: CHART[i].t, dir, back: CHART[i + 1].t });
  const running2 = rangeOf(48, 4, { failed: [fail(53, -1), fail(56, 1)] });
  for (const aspect of SHAPES) checkDrawing(withRanges([running2]), aspect, 80, `failed @ ${aspect.toFixed(2)}`);
  const hollow = (c) => c.shapes.filter((s) => s.kind === 'stroke' && s.pts.length === 3);
  const c = painter();
  const L = drawPip(c, withRanges([running2]), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line, pocAt = pocsOf(c)[0].at;
  // it runs on: the bright room to the right edge, no filled mark, two hollow grey ones
  assert.equal(outlinesOf(c).length, 1);
  assert.equal(outlinesOf(c, false).length, 0);
  assert.deepEqual([roomsOf(c).length, roomsOf(c, false).length], [1, 0], 'blue, whichever way it had tried');
  assert.ok(near(outlinesOf(c)[0].x1, A.x + A.w), 'it runs: to the right edge');
  assert.ok(!c.shapes.some((s) => s.kind === 'fill' && [COLORS.bull, COLORS.bear].includes(s.color) && s.at > pocAt && s.at < candlesAt(c)), 'no ▲ / ▼');
  const marks = hollow(c);
  assert.equal(marks.length, 2, 'two outlines');
  // each a triangle on its candle: ▽ (down) at candle 53, △ (up) at candle 56, inside the chart
  marks.forEach((s, k) => {
    assert.match(s.color, /^rgba\(138,147,166/, 'grey');
    assert.ok(s.lineWidth > 2.5 && s.lineWidth < 3 && !s.dashed, `${s.lineWidth} px`);
    assert.ok(s.at > pocAt && s.at < candlesAt(c), 'over the POC, under the candles');
    const [apex, b1, b2] = s.pts, [j, dir] = [[53, -1], [56, 1]][k];
    assert.ok([apex, b1, b2].every(([x]) => Math.abs(x - midOf(A, slot, j)) <= 0.2 * L.line), `on candle ${j}`);
    assert.ok(dir > 0 ? apex[1] < b1[1] : apex[1] > b1[1], dir > 0 ? '△ points up' : '▽ points down');
    assert.ok([apex, b1, b2].every(([, y]) => y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6), 'inside the chart');
  });
  // broken for real after them: the filled ▲ on its breakout candle, the hollow ones stay
  const broken = painter();
  drawPip(broken, withRanges([{ ...running2, ...outAt(58, 1) }]), { width: 1280, height: 720 });
  assert.equal(hollow(broken).length, 2);
  assert.deepEqual(broken.shapes.filter((s) => s.kind === 'fill' && s.at > pocsOf(broken, false)[0].at && s.at < candlesAt(broken)).map((s) => s.color), [COLORS.bull]);
  // off the chart, or not a failed breakout the chart can draw: nothing
  const none = painter();
  const bad = [{ t: CHART[2].t - 1e9, dir: 1 }, { t: CHART[54].t, dir: 0 }, { t: NaN, dir: 1 }, null, { dir: -1 }];
  drawPip(none, withRanges([rangeOf(48, 4, { failed: bad }), rangeOf(30, 4, { ...outAt(35, 1), failed: 'x' })]), { width: 1280, height: 720 });
  assert.equal(hollow(none).length, 0);
});

test('every range since the latest E CHoCH at once, each as it was found; bad ones are left out', () => {
  const rs = [rangeOf(30, 4, outAt(35, 1)), rangeOf(38, 2, outAt(42, -1)), rangeOf(44, 3, outAt(52, 1)), rangeOf(54, 5)];
  const c = painter();
  const L = drawPip(c, withRanges(rs), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  const all = [...outlinesOf(c, false), ...outlinesOf(c)], lines = [...pocsOf(c, false), ...pocsOf(c)];
  assert.deepEqual([outlinesOf(c, false).length, outlinesOf(c).length], [3, 1], 'only the newest runs (bright)');
  assert.equal(lines.length, 4, 'a POC line each');
  rs.forEach((r, k) => {
    const [x0] = slotOf(A, slot, CHART.findIndex((b) => b.t === r.start));
    const xEnd = r.out ? midOf(A, slot, CHART.findIndex((b) => b.t === r.out.t)) : A.x + A.w, what = `range ${k}: from its first candle to ${r.out ? 'its breakout' : 'the right edge'}`;
    assert.ok(near(all[k].x0 - all[k].w / 2, x0) && near(all[k].x1, xEnd), what);
    assert.ok(lines[k].x0 >= x0 - 1e-6 && lines[k].x0 < xEnd && near(lines[k].x1, xEnd), what);
  });
  assert.deepEqual(c.shapes.filter((s) => s.kind === 'fill' && s.at > lines[0].at && s.at < candlesAt(c)).map((s) => s.color), [COLORS.bull, COLORS.bear, COLORS.bull], 'a mark on each breakout');
  // the model keeps the good ones, in order
  const bad = [{ ...rs[0], hi: NaN }, { ...rs[1], hi: 1, lo: 2 }, { ...rs[2], end: undefined }, null, rs[3]];
  assert.deepEqual(chartOf(CHART, running, 'M5', bad).ranges, [rs[3]]);
  assert.deepEqual(chartOf(CHART, running, 'M5', null).ranges, []);
});

test('ranges off the chart: begun earlier = from the left edge, open there, and whole on the scale; running = drawn however long ago; broken earlier = not drawn', () => {
  // the chart shows candles 22 .. 59 and the running one at 1280 × 720
  // the scale: a range's outline, all of it, is on the chart; the upper edge of the widest at the top of the area, its lower one at the bottom
  const room = 0.25 * 6; // (the scale keeps a hair more than the outline needs)
  const whole = (o, A) => o.top - o.w / 2 >= A.y - 1e-6 && o.top - o.w / 2 < A.y + room && o.bottom + o.w / 2 <= A.y + A.h + 1e-6 && o.bottom + o.w / 2 > A.y + A.h - room;
  /** The lowest point of the candles drawn (their wicks' bottoms). */
  const candlesBottom = (c) => Math.max(...c.calls.filter(([n]) => n === 'rect').map(([, , y, , h]) => y + h));
  const old = { ...rangeOf(15, 12), hi: 100_400, lo: 99_500, poc: 99_900 };
  const c = painter();
  const L = drawPip(c, withRanges([old]), { width: 1280, height: 720 });
  const right = L.chart.x + L.chart.w, [o] = outlinesOf(c);
  assert.equal(outlinesOf(c).length, 1);
  assert.ok(whole(o, areaOf(L)), 'the scale holds the whole range');
  assert.ok(near(o.x0, L.chart.x) && near(o.x1, right) && !o.closed, 'from the left edge to the right one: two edges, open at both ends');
  assert.equal(barsOf(c).length, 24, 'some of its own candles are shown: its profile, from the left edge');
  // still running, its own candles all off the chart: across the whole chart, no profile
  const long = painter();
  const LO = drawPip(long, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, poc: 99_900 }]), { width: 1280, height: 720 });
  const [oo] = outlinesOf(long), [pp] = pocsOf(long);
  assert.ok(near(oo.x0, LO.chart.x) && near(oo.x1, right) && !oo.closed && near(pp.x0, LO.chart.x) && near(pp.x1, right), 'across the whole chart');
  assert.equal(barsOf(long).length, 0, 'no profile');
  assert.ok(whole(oo, areaOf(LO)), 'the scale holds the whole range');
  assert.ok(!long.shapes.some((s) => s.pts.length === 3), 'no mark');
  // broken before the first candle shown: nothing of it, the scale is the candles' own
  const gone = painter();
  const LG0 = drawPip(gone, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, out: { t: CHART[12].t, dir: 1 } }]), { width: 1280, height: 720 });
  assert.ok(![...gone.bars, ...gone.shapes].some((s) => RANGE_INKS.includes(s.color)), 'nothing of it is drawn');
  const AG = areaOf(LG0);
  assert.ok(near(candlesBottom(gone), AG.y + AG.h), 'the scale is the candles\' own: the lowest candle reaches the bottom');
  // its candles off the chart, its breakout on it: from the left edge to the breakout candle's middle, the mark, the whole box on
  // the scale; no profile
  const late = painter();
  const LL = drawPip(late, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, poc: 99_900, out: { t: CHART[30].t, dir: 1 } }]), { width: 1280, height: 720 });
  const A = areaOf(LL), mid = midOf(A, 0.4 * LL.line, 30), [ol] = outlinesOf(late, false), [pl] = pocsOf(late, false);
  assert.ok(near(ol.x0, LL.chart.x) && near(ol.x1, mid) && !ol.closed && near(pl.x0, LL.chart.x) && near(pl.x1, mid), 'from the left edge to the breakout');
  assert.equal(barsOf(late, false).length, 0, 'no profile');
  assert.ok(ol.top - ol.w / 2 >= A.y - 1e-6 && ol.top - ol.w / 2 < A.y + 2 * room + ol.w && ol.bottom + ol.w / 2 <= A.y + A.h + 1e-6, 'the scale holds the whole range');
  assert.equal(late.shapes.filter((s) => s.kind === 'fill' && s.pts.length === 3 && s.at > pl.at).length, 1, 'its mark');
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
  assert.ok(ch.at < candlesAt(c) && ch.at > bos.at, 'under the candles, the CHoCH over the BOS');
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

// ---------- the status badge (top centre) and the volatility (the chart's top left) ----------

/** The volatility as the picture takes it (volOf's value): level 0 QUIET … 5 WILD, trend ±1 / 0, a burst or not. */
const VOLS = (level, trend = 0, spike = false) => ({ level, trend, spike });
const full = (status = 'live', vol = VOLS(2), extra = {}) => model({ status, vol, ...extra });
const STATES = ['live', 'loading', 'sync', 'stale', 'offline'];
/** "#22c58b" → "rgba(34,197,139": the start of that colour at any opacity. */
const rgbaOf = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255}`; };
const box = (pts) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
/** The chart's top row (label, time, badge: from the top line down to the candles) and the volatility's row at the chart's top left (0.34 of a line; its bolt reaches a hair further), at a picture's layout. */
const rowsOf = (L) => {
  const ls = 0.7 * L.line, ps = 0.6 * L.line, A = areaOf(L);
  return { ls, ps, A, top: { y0: L.head.y, y1: A.y }, strip: { y0: L.chart.y - 0.04 * L.line, y1: L.chart.y + 0.38 * L.line, mid: L.chart.y + 0.17 * L.line } };
};
/** The shapes drawn inside a horizontal band (all their points and arcs). */
const shapesIn = (c, band) => c.shapes.filter((sh) => {
  const ys = [...sh.pts.map((p) => p[1]), ...sh.arcs.flatMap((a) => [a.y - a.r, a.y + a.r])];
  return ys.length && ys.every((y) => y >= band.y0 - 1e-6 && y <= band.y1 + 1e-6);
});
/** The badge's pill: the one rounded fill of the status colour at 17 % in the top row, with its box. */
const pillOf = (c, L, st) => {
  const pill = shapesIn(c, rowsOf(L).top).find((sh) => sh.kind === 'fill' && sh.pts.length === 9 && sh.color.startsWith(rgbaOf(STATUS[st].color)));
  return pill ? { ...box(pill.pts), shape: pill } : null;
};
const draw = (m, width = 1280, height = 720, radius = 0) => {
  const c = recorder();
  const L = drawPip(c, m, { width, height, radius });
  return { c, L };
};
/** The sRGB relative luminance contrast of two #rrggbb colours (WCAG). */
const contrast = (a, b) => {
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hueOf = (hex) => {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return { h: 0, s: 0 };
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d / (1 - Math.abs(mx + mn - 1)) };
};

test('status: from what the feed knows: offline, loading, sync, stale, live; live exactly when the picture is not dimmed', () => {
  const live = { connection: 'live', session: true, synced: true, stale: false };
  assert.equal(statusOf(live), 'live');
  assert.equal(statusOf({ ...live, stale: true }), 'stale', 'connected, no trade for a while');
  assert.equal(statusOf({ ...live, synced: false }), 'sync', 'rebuilding the candles');
  assert.equal(statusOf({ ...live, synced: false, stale: true }), 'sync');
  assert.equal(statusOf({ ...live, session: false }), 'loading', 'connected, no candle yet');
  assert.equal(statusOf({ ...live, connection: 'connecting' }), 'loading');
  assert.equal(statusOf({ ...live, connection: 'connecting', session: false }), 'loading');
  assert.equal(statusOf({ ...live, connection: 'offline' }), 'offline');
  assert.equal(statusOf({ connection: 'offline' }), 'offline', 'closed wins over everything');
  assert.equal(statusOf({ connection: 'offline', session: true, synced: true, stale: true }), 'offline');
  assert.equal(statusOf({}), 'loading', 'nothing known yet');
  assert.equal(statusOf(), 'loading');
  assert.equal(statusOf({ connection: 'whatever', session: true, synced: true }), 'loading', 'an unknown connection is not live');
  // main.js's isLive, the dimming: connection live, synced, not stale, a candle exists
  const dimmed = (x) => !(x.connection === 'live' && x.synced && !x.stale && x.session);
  for (const connection of ['connecting', 'live', 'offline']) for (const session of [true, false]) for (const synced of [true, false]) for (const stale of [true, false]) {
    const x = { connection, session, synced, stale };
    assert.equal(statusOf(x) === 'live', !dimmed(x), JSON.stringify(x));
    assert.ok(STATUS[statusOf(x)], JSON.stringify(x));
  }
});

test('status: one word and one colour each, told apart by more than the colour', () => {
  assert.deepEqual(Object.keys(STATUS), STATES);
  assert.deepEqual(STATES.map((k) => STATUS[k].word), ['LIVE', 'LOADING', 'SYNC', 'STALE', 'OFFLINE']);
  assert.equal(STATUS.live.color, COLORS.bull, 'green: connected, trades coming');
  assert.equal(STATUS.offline.color, COLORS.bear, 'red: closed');
  assert.equal(STATUS.loading.color, STATUS.sync.color, 'amber while it is catching up');
  assert.notEqual(STATUS.stale.color, STATUS.loading.color, 'orange is not amber');
  assert.equal(new Set(STATES.map((k) => STATUS[k].word)).size, 5, 'five words');
  for (const k of STATES) assert.ok(contrast(STATUS[k].color, COLORS.bg) >= 3, `${k} is clear on the background`);
  assert.ok(Object.isFrozen(STATUS));
  // each state also has a shape of its own (a dot, a turning ring, a ring with a hand, a cross)
  const kinds = new Set();
  for (const st of STATES) {
    const { c, L } = draw(full(st));
    const own = shapesIn(c, rowsOf(L).top).filter((sh) => sh !== pillOf(c, L, st)?.shape);
    assert.ok(own.length >= 1, st);
    kinds.add(own.map((sh) => `${sh.kind}:${sh.arcs.length}:${sh.pts.length}`).join('|'));
  }
  assert.ok(kinds.size >= 4, `the shapes differ: ${[...kinds]}`);
});

test('badge: the top centre, between the label and the time, a pill with its shape and its word, at every shape', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const st of STATES) {
      const label = `${st} @ ${aspect.toFixed(2)}`;
      const c = checkDrawing(full(st), aspect, 80, label);
      const L = pipLayout(width, height, 80), R = rowsOf(L);
      const word = c.texts.find((t) => t.str === STATUS[st].word), name = c.texts.find((t) => t.str === 'M5'), left = c.texts.find((t) => t.str === '3:42');
      const pill = pillOf(c, L, st);
      assert.ok(pill, `${label}: the pill is drawn`);
      const cx = L.chart.x + L.chart.w / 2;
      assert.ok(Math.abs((pill.x0 + pill.x1) / 2 - cx) < 1e-6, `${label}: centred on the chart`);
      assert.ok(pill.x0 >= name.x1 - 1e-6 && pill.x1 <= left.x0 + 1e-6, `${label}: between the label and the time`);
      assert.ok(pill.y0 >= L.head.y - 1e-6 && pill.y1 <= R.A.y + 1e-6, `${label}: in the top row, over the candles' area`);
      assert.ok(Math.abs((pill.y0 + pill.y1) / 2 - (name.y0 + name.y1) / 2) < 1e-6, `${label}: on the label's line`);
      if (word) {
        assert.ok(word.x0 >= pill.x0 && word.x1 <= pill.x1, `${label}: the word is inside the pill`);
        assert.equal(word.color, STATUS[st].color);
        assert.equal(word.alpha, 1);
      }
      // nothing of it outside the margins or cut by a rounded corner
      for (const sh of shapesIn(c, R.top)) {
        const b = box([...sh.pts, ...sh.arcs.flatMap((a) => [[a.x - a.r, a.y - a.r], [a.x + a.r, a.y + a.r]])]);
        assert.ok(b.x0 >= L.head.x - 0.5 && b.x1 <= L.head.x + L.head.w + 0.5 && b.y0 >= L.edge - 0.5, `${label}: inside the margin`);
        for (const [px, py] of [[b.x0, b.y0], [b.x1, b.y0]]) assert.ok(clearOfCorners(px, py, width, height, 80), `${label}: clear of the corners`);
      }
    }
  }
});

test('badge: the state\'s colour, the word and the pill (tinted fill, line of the same colour)', () => {
  for (const st of STATES) {
    const { c, L } = draw(full(st));
    const word = c.texts.find((t) => t.str === STATUS[st].word);
    const { ls } = rowsOf(L);
    assert.ok(word, st);
    assert.equal(word.color, STATUS[st].color);
    assert.ok(Math.abs(word.size - 0.6 * ls) < 0.06, `${st}: ${word.size} (the font size has one decimal)`);
    assert.equal(word.alpha, 1);
    const pill = pillOf(c, L, st);
    assert.ok(pill, st);
    assert.equal(pill.shape.color, `${rgbaOf(STATUS[st].color)},0.17)`);
    const edge = shapesIn(c, rowsOf(L).top).find((sh) => sh.kind === 'stroke' && sh.pts.length === 9);
    assert.ok(edge && edge.color === `${rgbaOf(STATUS[st].color)},0.65)`, `${st}: the pill's line`);
    assert.deepEqual(box(edge.pts), { x0: pill.x0, x1: pill.x1, y0: pill.y0, y1: pill.y1 });
    // its shape is in the state's colour, left of the word
    const mine = shapesIn(c, rowsOf(L).top).filter((sh) => sh.color.startsWith(rgbaOf(STATUS[st].color)) || sh.color === STATUS[st].color);
    assert.ok(mine.some((sh) => sh.color === STATUS[st].color), `${st}: a shape in the colour itself`);
  }
});

test('badge: shapes drawn as paths: a dot, a turning open ring, a ring with a hand, a cross', () => {
  const at = (st, left) => draw(model({ status: st, chart: chartOf(candles(60), running, 'M5', [], left) }));
  const own = (c, L, st) => shapesIn(c, rowsOf(L).top).filter((sh) => sh !== pillOf(c, L, st)?.shape && !(sh.kind === 'stroke' && sh.pts.length === 9));
  // LIVE: a solid dot, a soft halo behind it on the beat
  const { c: on, L } = at('live', 222);
  const dot = own(on, L, 'live');
  assert.equal(dot.length, 2, 'halo and dot');
  assert.ok(dot.every((sh) => sh.kind === 'fill' && sh.arcs.length === 1 && Math.abs(sh.arcs[0].a1 - sh.arcs[0].a0 - 2 * Math.PI) < 1e-9), 'two circles');
  const [halo, core] = dot;
  assert.equal(core.color, STATUS.live.color);
  assert.ok(Math.abs(halo.arcs[0].r / core.arcs[0].r - 1.6) < 1e-9 && halo.color === `${rgbaOf(STATUS.live.color)},0.3)`);
  assert.equal(core.arcs[0].x, halo.arcs[0].x);
  // LOADING / SYNC: an open ring (three quarters), whose gap is a quarter further each second
  const starts = [222, 223, 224, 225, 226].map((t) => {
    const { c, L: LL } = at('loading', t);
    const [ring, ...rest] = own(c, LL, 'loading');
    assert.equal(rest.length, 0);
    assert.equal(ring.kind, 'stroke');
    assert.equal(ring.color, STATUS.loading.color);
    const a = ring.arcs[0];
    assert.ok(Math.abs(a.a1 - a.a0 - 1.5 * Math.PI) < 1e-9, 'three quarters: open');
    return a.a0;
  });
  assert.deepEqual(starts.map((x) => Math.round((x / (Math.PI / 2)) * 1e6) / 1e6), [2, 3, 0, 1, 2], 'a quarter turn each second');
  assert.equal(at('sync', 222).c.shapes.length, at('loading', 222).c.shapes.length);
  // STALE: a closed ring with a clock hand (two short lines)
  const { c: st, L: LS } = at('stale', 222);
  const stale = own(st, LS, 'stale');
  assert.equal(stale.length, 2);
  assert.ok(stale.every((sh) => sh.kind === 'stroke' && sh.color === STATUS.stale.color));
  assert.ok(Math.abs(stale[0].arcs[0].a1 - stale[0].arcs[0].a0 - 2 * Math.PI) < 1e-9, 'a closed ring');
  assert.equal(stale[1].pts.length, 3, 'the hand: up from the middle, then a short one to the right');
  // OFFLINE: a cross (two crossing lines)
  const { c: off, L: LO } = at('offline', 222);
  const cross = own(off, LO, 'offline');
  assert.equal(cross.length, 1);
  assert.equal(cross[0].kind, 'stroke');
  assert.equal(cross[0].pts.length, 4);
  const [a, b, c2, d] = cross[0].pts;
  assert.ok(a[0] < b[0] && a[1] < b[1] && c2[0] > d[0] && c2[1] < d[1], 'one ↘ line and one ↙ line');
  assert.ok(Math.abs((a[0] + b[0]) / 2 - (c2[0] + d[0]) / 2) < 1e-9 && Math.abs((a[1] + b[1]) / 2 - (c2[1] + d[1]) / 2) < 1e-9, 'crossing in the middle');
  // none of them is a font glyph
  for (const k of STATES) assert.ok(!draw(full(k)).c.texts.some((t) => /[●○✕✖⏱◔◌•]/.test(t.str)));
});

test('badge: LIVE\'s dot lights on the even second of the market clock and dims on the odd one; a picture that stops stops it', () => {
  const dotAt = (left) => {
    const { c, L } = draw(model({ status: 'live', chart: chartOf(candles(60), running, 'M5', [], left) }));
    const own = shapesIn(c, rowsOf(L).top).filter((sh) => sh.arcs.length === 1 && sh.pts.length === 0);
    return { own, L };
  };
  const secs = [300, 299, 298, 297, 222, 221, 61, 60, 1, 0];
  for (const t of secs) {
    const { own } = dotAt(t);
    if (t % 2 === 0) {
      assert.equal(own.length, 2, `${t}: halo and a full dot`);
      assert.equal(own[1].color, STATUS.live.color);
    } else {
      assert.equal(own.length, 1, `${t}: only a smaller, dimmer dot`);
      assert.equal(own[0].color, `${rgbaOf(STATUS.live.color)},0.5)`);
      assert.ok(own[0].arcs[0].r < dotAt(t + 1).own[1].arcs[0].r, `${t}: smaller`);
    }
  }
  // the beat is the second's parity: the same second, the same picture, call after call
  const one = draw(full('live')), two = draw(full('live'));
  assert.deepEqual(one.c.calls, two.c.calls, 'a pure function of the model: it stops with the picture');
  // the only thing that changes the badge from one second to the next is that second (no other redraw is asked for)
  const s1 = draw(model({ status: 'live', chart: chartOf(candles(60), running, 'M5', [], 222) }));
  const s2 = draw(model({ status: 'live', chart: chartOf(candles(60), running, 'M5', [], 221) }));
  assert.notDeepEqual(s1.c.calls, s2.c.calls);
  // no time (no beat to follow): the dot stays lit rather than showing a wrong state
  const none = draw(model({ status: 'live', chart: chartOf(candles(60), running) }));
  assert.equal(shapesIn(none.c, rowsOf(none.L).top).filter((sh) => sh.arcs.length === 1 && sh.pts.length === 0).length, 2);
  // the other states do not beat
  for (const st of ['stale', 'offline', 'loading', 'sync']) {
    const { c, L } = draw(model({ status: st, chart: chartOf(candles(60), running, 'M5', [], 222) }));
    assert.ok(!shapesIn(c, rowsOf(L).top).some((sh) => sh.color === `${rgbaOf(STATUS[st].color)},0.3)`), `${st}: no halo`);
  }
});

test('badge: at full brightness when the picture is dimmed, also with no candle yet ("no data yet")', () => {
  const { c, L } = draw(full('offline', VOLS(2), { live: false }));
  const word = c.texts.find((t) => t.str === 'OFFLINE'), name = c.texts.find((t) => t.str === 'M5');
  assert.equal(word.alpha, 1);
  assert.equal(name.alpha, 0.55, 'the rest of the picture is dimmed');
  assert.ok(shapesIn(c, rowsOf(L).top).every((sh) => sh.alpha === 1), 'its shapes too');
  assert.ok(c.texts.filter((t) => t !== word).every((t) => t.alpha === 0.55));
  assert.ok(!c.texts.some((t) => t.str === 'M5' && t.alpha === 1));
  // the global alpha is put back: the candles, drawn after the badge, are still dimmed
  const { ground, rects: candleRects } = candleRectsOf(c);
  assert.ok(candleRects.length > 50 && candleRects.every((r) => r.at(-1) === 0.55), 'the candles are dimmed');
  assert.ok(ground.every((r) => r.at(-1) === 1), 'on a ground that is not: nothing shines through them');
  // no candle yet: the badge, "no data yet", nothing else of the chart
  for (const st of ['loading', 'offline', 'sync']) {
    for (const aspect of SHAPES) {
      const m = { live: false, status: st };
      const cc = checkDrawing(m, aspect, 80, `no session: ${st} @ ${aspect.toFixed(2)}`);
      const strs = cc.texts.map((t) => t.str);
      assert.ok(strs.includes('no data yet'), st);
      assert.ok(strs.includes(STATUS[st].word) || st !== 'loading' || aspect < 1, `${st}`);
    }
    const { c: e, L: LE } = draw({ live: false, status: st });
    assert.ok(e.texts.some((t) => t.str === STATUS[st].word && t.alpha === 1), `${st}: its word`);
    assert.ok(pillOf(e, LE, st), `${st}: its pill`);
    assert.ok(e.texts.some((t) => t.str === 'no data yet' && t.alpha === 0.55));
  }
  // no status: no badge (the picture of before)
  for (const m of [{}, model(), { live: false }, { live: true, status: 'nonsense' }, { status: null }]) {
    const { c: n, L: LN } = draw(m);
    assert.ok(!n.texts.some((t) => Object.values(STATUS).some((s) => s.word === t.str)));
    assert.equal(shapesIn(n, rowsOf(LN).top).length, 0);
  }
});

test('badge: a crowded top row shrinks the word first, then keeps only the shape, then nothing; it never covers the label or the time', () => {
  // the label may take 40 % of the width and the time as much as is left: a long label and a very long time crowd the middle
  const modes = new Set();
  for (const [width, height] of [[1280, 720], [720, 1280], [500, 1195], [1280, 536]]) {
    const seq = [];
    for (const label of ['M5', 'M5 PERPETUAL FUTURES BTC LONGER LABEL STILL']) {
      for (let k = 2; k <= 15; k++) {
        const { c, L } = draw(model({ status: 'offline', chart: chartOf(candles(60), running, label, [], 10 ** k) }), width, height, 0);
        const name = c.texts[0], word = c.texts.find((t) => t.str === 'OFFLINE'), left = c.texts.find((t) => /^\d+:\d\d$/.test(t.str));
        const pill = pillOf(c, L, 'offline');
        const mode = !pill ? 'none' : word ? 'word' : 'shape';
        modes.add(mode);
        if (label === 'M5') seq.push(mode);
        const tag = `${width}x${height} ${label.length} 1e${k}`;
        if (pill) {
          assert.ok(pill.x0 >= name.x1 - 1e-6 && pill.x1 <= left.x0 + 1e-6, `${tag}: clear of the label and the time (${mode})`);
          assert.ok(pill.x0 >= L.chart.x && pill.x1 <= L.chart.x + L.chart.w, `${tag}: inside the chart`);
          if (word) assert.ok(word.x0 >= pill.x0 && word.x1 <= pill.x1, `${tag}: the word inside its pill`);
        } else {
          assert.ok(!word, `${tag}: no word without its pill`);
        }
        for (const t of c.texts) assert.ok(Number.isFinite(t.x0) && Number.isFinite(t.x1) && !BAD.test(t.str), `${tag}: ${t.str}`);
        for (const sh of shapesIn(c, rowsOf(L).top)) for (const [x, y] of sh.pts) assert.ok(Number.isFinite(x) && Number.isFinite(y), tag);
      }
    }
    const rank = { word: 0, shape: 1, none: 2 };
    assert.ok(seq.every((m, i) => i === 0 || rank[m] >= rank[seq[i - 1]]), `${width}x${height}: as the time grows: word → shape → nothing, never back: ${seq}`);
  }
  assert.deepEqual([...modes].sort(), ['none', 'shape', 'word']);
  // the word shrinks (a smaller size than the 0.6 × a row line) before it gives way to the shape alone
  const shrunk = draw(model({ status: 'offline', chart: chartOf(candles(60), running, 'M5 PERPETUAL FUTURES BTC LONGER LABEL STILL', [], 300) }), 720, 1280, 0);
  const sw = shrunk.c.texts.find((t) => t.str === 'OFFLINE'), plain = draw(full('offline'), 720, 1280, 0).c.texts.find((t) => t.str === 'OFFLINE');
  assert.ok(sw && sw.size < plain.size - 1, `shrunk: ${sw?.size} < ${plain.size}`);
  // the states' words at every shape with the long label: never over each other
  for (const st of STATES) for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    const { c, L } = draw(model({ status: st, vol: VOLS(2), chart: chartOf(candles(60), running, 'M5 PERPETUAL FUTURES BTC LONGER LABEL STILL', [], 300) }), width, height, 80);
    const word = c.texts.find((t) => t.str === STATUS[st].word), name = c.texts[0], tm = c.texts.find((t) => t.str === '5:00');
    const pill = pillOf(c, L, st);
    if (pill) assert.ok(pill.x0 >= name.x1 - 1e-6 && pill.x1 <= tm.x0 + 1e-6, `${st} @ ${aspect}`);
    if (word) assert.ok(word.x1 <= tm.x0 && word.x0 >= name.x1, `${st} @ ${aspect}`);
  }
});

test('volatility: five rising bars, the level\'s word, at the chart\'s top left, one line; no price there', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (let level = 0; level < VOL_LEVELS.length; level++) {
      for (const trend of [1, 0, -1]) for (const spike of [false, true]) {
        const label = `vol ${VOL_LEVELS[level]} ${trend} ${spike} @ ${aspect.toFixed(2)}`;
        const c = checkDrawing(full('live', VOLS(level, trend, spike)), aspect, 80, label);
        const L = pipLayout(width, height, 80), R = rowsOf(L);
        const word = c.texts.find((t) => t.str === VOL_LEVELS[level]), tag = c.texts.find((t) => t.str === 'VOL');
        assert.ok(word && tag, label);
        assert.equal(word.color, VOL_COLORS[level], label);
        assert.equal(tag.color, COLORS.muted, label);
        assert.ok(tag.size < word.size, `${label}: the tag is the smaller`);
        assert.ok(word.size <= 0.34 * L.line + 0.06 && word.size >= 0.3 * L.line - 0.06, `${label}: the tiny size, shrunk at most`);
        assert.ok(tag.x1 < word.x0, label);
        // at the chart's top left, on its line, from the chart's left edge
        const mid = (word.y0 + word.y1) / 2;
        assert.ok(Math.abs(mid - R.strip.mid) < 1e-6, `${label}: the row's line`);
        assert.ok(word.y0 >= R.strip.y0 - 1e-6 && word.y1 <= R.strip.y1 + 1e-6, `${label}: inside the row`);
        const parts = shapesIn(c, R.strip);
        const xs = [...parts.flatMap((sh) => [...sh.pts.map((p) => p[0]), ...sh.arcs.flatMap((a) => [a.x - a.r, a.x + a.r])]), word.x0, word.x1, tag.x0];
        assert.ok(Math.abs(Math.min(...xs) - L.chart.x) < 1e-6 && Math.abs(tag.x0 - L.chart.x) < 1e-6, `${label}: from the left edge`);
        assert.ok(Math.max(...xs) <= L.chart.x + 0.9 * L.chart.w, `${label}: one line, at most 90 % of the chart's width`);
      }
    }
  }
  // no price anywhere
  const c = recorder();
  drawPip(c, full(), { width: 1280, height: 720 });
  assert.deepEqual(pricesOf(c), []);
});

test('volatility: the bars: as many filled as the level has (QUIET 1 … WILD 5), the rest dim, growing in height', () => {
  const { c: _c } = draw(full());
  for (let level = 0; level < VOL_LEVELS.length; level++) {
    const { c, L } = draw(full('live', VOLS(level)));
    const R = rowsOf(L);
    const bars = shapesIn(c, R.strip).filter((sh) => sh.kind === 'fill' && sh.pts.length === 9).map((sh) => ({ ...box(sh.pts), color: sh.color })).sort((a, b) => a.x0 - b.x0);
    assert.equal(bars.length, 5, VOL_LEVELS[level]);
    const filled = bars.filter((b) => b.color === VOL_COLORS[level]);
    assert.equal(filled.length, Math.min(5, level + 1), `${VOL_LEVELS[level]}: filled bars`);
    assert.deepEqual(bars.map((b) => b.color === VOL_COLORS[level]), bars.map((_, i) => i < level + 1), 'the filled ones are the left ones');
    assert.ok(bars.filter((b) => b.color !== VOL_COLORS[level]).every((b) => b.color === 'rgba(255,255,255,0.16)'), 'the empty ones are dim');
    for (let i = 1; i < 5; i++) assert.ok(bars[i].y1 - bars[i].y0 > bars[i - 1].y1 - bars[i - 1].y0, 'rising');
    assert.ok(bars.every((b) => Math.abs(b.y1 - bars[0].y1) < 1e-6), 'on one base line');
    const tag = c.texts.find((t) => t.str === 'VOL'), word = c.texts.find((t) => t.str === VOL_LEVELS[level]);
    assert.ok(bars[0].x0 >= tag.x1 && bars[4].x1 <= word.x0, 'between the tag and the word');
    // clear of the text's own line
    assert.ok(bars[4].y0 >= R.strip.y0 - 1e-6 && bars[0].y1 <= R.strip.y1 + 1e-6, 'inside the row');
  }
});

test('volatility: expanding = two arrows pointing out, contracting = two pointing in, neither = a dot; not the ▲ ▼ of the rows', () => {
  const trendOfLine = (trend) => {
    const { c, L } = draw(full('live', VOLS(3, trend)));
    const R = rowsOf(L);
    const word = c.texts.find((t) => t.str === 'ACTIVE');
    const strokes = shapesIn(c, R.strip).filter((sh) => sh.kind === 'stroke' && sh.pts.length === 5);
    const dots = shapesIn(c, R.strip).filter((sh) => sh.kind === 'fill' && sh.arcs.length === 1);
    return { strokes, dots, word, c, L };
  };
  const up = trendOfLine(1), down = trendOfLine(-1), flat = trendOfLine(0);
  for (const [name, t, tone] of [['expanding', up, COLORS.text], ['contracting', down, COLORS.muted]]) {
    assert.equal(t.strokes.length, 2, `${name}: two arrows`);
    assert.ok(t.strokes.every((sh) => sh.color === tone), `${name}: ${tone}`);
    assert.ok(t.strokes.every((sh) => sh.pts[0][1] === sh.pts[1][1]), `${name}: shafts are level`);
    assert.ok(t.strokes[0].pts[0][0] > t.word.x1 - 1e-6, `${name}: after the word`);
    assert.equal(t.dots.length, 0, `${name}: no dot`);
  }
  // an arrow's head (the apex: the 4th point) sits at the end of its shaft: out ← → / in → ←
  const side = (sh) => (sh.pts[3][0] < Math.min(sh.pts[0][0], sh.pts[1][0]) + 1e-6 ? 'left' : 'right');
  const [u1, u2] = [...up.strokes].sort((a, b) => a.pts[0][0] - b.pts[0][0]);
  const [d1, d2] = [...down.strokes].sort((a, b) => a.pts[0][0] - b.pts[0][0]);
  assert.deepEqual([side(u1), side(u2)], ['left', 'right'], 'expanding: ← →');
  assert.deepEqual([side(d1), side(d2)], ['right', 'left'], 'contracting: → ←');
  assert.ok(u2.pts[0][0] > u1.pts[1][0], 'two separate arrows');
  // neither: a small muted dot, no arrow
  assert.equal(flat.strokes.length, 0);
  assert.equal(flat.dots.length, 1);
  assert.equal(flat.dots[0].color, `${rgbaOf(COLORS.muted)},0.8)`);
  const dot = flat.dots[0].arcs[0];
  assert.ok(dot.x - dot.r > flat.word.x1 && dot.x - dot.r < flat.word.x1 + 0.6 * flat.word.size, 'right after the word');
  // none of it is a triangle (the E / I rows' marks are 3-point paths) or a font arrow
  for (const t of [up, down, flat]) {
    assert.ok(!shapesIn(t.c, rowsOf(t.L).strip).some((sh) => sh.pts.length === 3));
    assert.ok(!t.c.texts.some((x) => /[▲▼△▽←→↑↓⇢⇠]/.test(x.str)));
  }
  // the arrows are the same size whatever the direction
  assert.ok(Math.abs((up.strokes[0].pts[1][0] - up.strokes[0].pts[0][0]) - (down.strokes[0].pts[1][0] - down.strokes[0].pts[0][0])) < 1e-6);
});

test('volatility: a burst of the running candle puts a small bolt before the word, in the level\'s colour', () => {
  for (let level = 3; level < 6; level++) {
    const bolt = (spike) => {
      const { c, L } = draw(full('live', VOLS(level, 1, spike)));
      const R = rowsOf(L);
      const word = c.texts.find((t) => t.str === VOL_LEVELS[level]);
      const shapes = shapesIn(c, R.strip).filter((sh) => sh.kind === 'fill' && sh.pts.length === 6);
      return { shapes, word, c, L };
    };
    const on = bolt(true), off = bolt(false);
    assert.equal(off.shapes.length, 0, 'no burst, no bolt');
    assert.equal(on.shapes.length, 1);
    const sh = on.shapes[0], b = box(sh.pts);
    assert.equal(sh.color, VOL_COLORS[level]);
    assert.ok(b.x1 <= on.word.x0 + 1e-6 && b.x0 > on.c.texts.find((t) => t.str === 'VOL').x1, 'between the bars and the word');
    const bars = shapesIn(on.c, rowsOf(on.L).strip).filter((s) => s.pts.length === 9);
    assert.ok(b.x0 >= Math.max(...bars.map((s) => box(s.pts).x1)) - 0.2 * on.word.size, 'after the bars');
    assert.equal(on.c.texts.find((t) => t.str === 'VOL').x0, off.c.texts.find((t) => t.str === 'VOL').x0, 'from the left edge: the tag and the bars stay');
    assert.ok(on.word.x0 > off.word.x0 && on.word.x0 - off.word.x0 < 1.3 * on.word.size, 'the word moves right by the bolt\'s room');
  }
});

test('volatility: unknown, or the data not live: "VOL --", never a guess; nothing without the key', () => {
  const dash = (m) => {
    const { c, L } = draw(m);
    const R = rowsOf(L);
    return { c, L, R, strs: c.texts.map((t) => t.str) };
  };
  const cases = [
    ['null', full('live', null)],
    ['not live', full('stale', VOLS(4, 1, true), { live: false })],
    ['bad level', full('live', { level: 9, trend: 1, spike: false })],
    ['no level', full('live', {})],
    ['NaN level', full('live', { level: NaN })],
    ['fraction', full('live', { level: 2.5 })],
  ];
  for (const [name, m] of cases) {
    const { c, L, R, strs } = dash(m);
    assert.ok(strs.includes('VOL') && strs.includes('--'), name);
    assert.ok(!strs.some((x) => VOL_LEVELS.includes(x)), `${name}: no level word`);
    assert.equal(c.texts.find((t) => t.str === '--').color, COLORS.na, `${name}: grey`);
    assert.equal(shapesIn(c, R.strip).length, 0, `${name}: no bars`);
    const v = c.texts.find((t) => t.str === 'VOL'), d = c.texts.find((t) => t.str === '--');
    assert.ok(Math.abs(v.x0 - L.chart.x) < 1e-6 && d.x0 > v.x1 && d.x0 < v.x1 + L.line, `${name}: at the left edge`);
    for (const aspect of SHAPES) checkDrawing(m, aspect, 80, `${name} @ ${aspect.toFixed(2)}`);
  }
  // not live: even a known level is not shown
  const { strs, c } = dash(full('live', VOLS(5, 1, true), { live: false }));
  assert.ok(strs.includes('--') && !strs.includes('WILD'));
  assert.ok(c.texts.find((t) => t.str === '--').alpha === 0.55);
  // no key: no line at all (and no price either)
  const none = dash(model({ status: 'live' }));
  assert.ok(!none.strs.includes('VOL') && !none.strs.includes('--'));
  assert.equal(shapesIn(none.c, none.R.strip).length, 0);
  assert.deepEqual(pricesOf(none.c), []);
});

test('volatility: volOf keeps a whole level 0–5, the trend as −1 / 0 / 1 and a burst only when true; anything else is unknown', () => {
  assert.deepEqual(volOf({ level: 3, trend: 1, spike: true }), { level: 3, trend: 1, spike: true });
  assert.deepEqual(volOf({ level: 0, trend: -5, spike: false }), { level: 0, trend: -1, spike: false });
  assert.deepEqual(volOf({ level: 5, trend: 0.2, spike: 1 }), { level: 5, trend: 1, spike: false }, 'only true is a burst');
  assert.deepEqual(volOf({ level: 2 }), { level: 2, trend: 0, spike: false });
  for (const x of [null, undefined, {}, { level: -1 }, { level: 6 }, { level: 1.5 }, { level: '2' }, { level: NaN }, { level: Infinity }, 3, 'x']) assert.equal(volOf(x), null, String(x));
  assert.equal(VOL_LEVELS.length, 6);
});

test('volatility: colours: no green or red (those mean bullish and bearish), told apart, clear on the dark background', () => {
  assert.equal(VOL_COLORS.length, VOL_LEVELS.length);
  assert.ok(Object.isFrozen(VOL_COLORS));
  assert.equal(new Set(VOL_COLORS).size, 6);
  for (const [i, col] of VOL_COLORS.entries()) {
    const { h, s } = hueOf(col);
    assert.ok(s < 0.25 || h < 15 === false && (h < 60 || h > 190), `${VOL_LEVELS[i]} ${col}: hue ${h.toFixed(0)}, not green or red`);
    assert.ok(!(h >= 70 && h <= 170 && s > 0.25), `${col}: not green`);
    assert.ok(!((h <= 12 || h >= 345) && s > 0.25), `${col}: not red`);
    assert.ok(contrast(col, COLORS.bg) >= 3, `${VOL_LEVELS[i]}: contrast ${contrast(col, COLORS.bg).toFixed(1)}`);
    assert.notEqual(col.toLowerCase(), COLORS.bull);
    assert.notEqual(col.toLowerCase(), COLORS.bear);
  }
  // cool when slow, warm when restless: QUIET and SLOW are on the blue side, ACTIVE … WILD are not
  assert.ok(hueOf(VOL_COLORS[0]).h > 190 && hueOf(VOL_COLORS[1]).h > 190);
  assert.ok(hueOf(VOL_COLORS[3]).h < 60 && hueOf(VOL_COLORS[4]).h < 60);
  // every colour drawn in the row is one of the ramp, the muted greys or the dim bars: never the candles' green and red
  for (let level = 0; level < 6; level++) {
    const { c, L } = draw(full('live', VOLS(level, 1, true)));
    const colors = [...shapesIn(c, rowsOf(L).strip).map((sh) => sh.color), ...c.texts.filter((t) => t.y0 >= rowsOf(L).strip.y0 - 1e-6 && t.y1 <= rowsOf(L).strip.y1 + 1e-6 && t.x0 > L.pad).map((t) => t.color)];
    assert.ok(colors.length >= 8, 'bars, bolt, arrows and texts');
    assert.ok(!colors.some((x) => x === COLORS.bull || x === COLORS.bear || x.startsWith(rgbaOf(COLORS.bull)) || x.startsWith(rgbaOf(COLORS.bear))), `level ${level}: no green or red in the row`);
  }
});

test('volatility: shrinks as a whole to fit a narrow picture, never past 90 % of the chart or the corner margin', () => {
  for (const width of [900, 500, 360, 260, 190, 120]) {
    const height = Math.round(width * 1.4);
    for (const spike of [false, true]) {
      const { c, L } = draw(full('live', VOLS(4, 1, spike)), width, height, 0);
      const R = rowsOf(L);
      const parts = shapesIn(c, R.strip);
      const texts = c.texts.filter((t) => t.y0 >= R.strip.y0 - 1e-6 && t.y1 <= R.strip.y1 + 1e-6 && ['VOL', 'VOLATILE'].includes(t.str));
      assert.equal(texts.length, 2, `${width}`);
      const xs = [...parts.flatMap((sh) => [...sh.pts.map((p) => p[0]), ...sh.arcs.flatMap((a) => [a.x - a.r, a.x + a.r])]), ...texts.flatMap((t) => [t.x0, t.x1])];
      assert.ok(Math.max(...xs) - Math.min(...xs) <= 0.9 * L.chart.w + 0.5, `${width}: ${Math.max(...xs) - Math.min(...xs)} of ${L.chart.w}`);
      assert.ok(Math.min(...xs) >= L.chart.x - 0.5 && Math.max(...xs) <= L.chart.x + L.chart.w + 0.5, `${width}: inside the chart`);
      for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0, `${width}: the texts do not overlap`);
    }
  }
});

test('badge and volatility: nothing else moved: the chart, the E / I line, the corners and the picture size', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    const plain = recorder(), more = recorder();
    const L0 = drawPip(plain, model(), { width, height, radius: 80 });
    const L1 = drawPip(more, full('live', VOLS(4, 1, true)), { width, height, radius: 80 });
    assert.deepEqual(L1, L0, 'the same layout');
    // the E / I line and its texts are drawn exactly as before
    const row = (c) => c.texts.filter((t) => t.y0 >= L0.smc.y - 1e-6).map((t) => [t.str, t.x0, t.y0, t.color]);
    assert.deepEqual(row(more), row(plain), `E / I line @ ${aspect.toFixed(2)}`);
    // the candles, in the same places
    const rects = (c) => c.calls.filter(([n]) => n === 'rect');
    assert.deepEqual(rects(more), rects(plain), `candles @ ${aspect.toFixed(2)}`);
    // the label and the time stay where they were
    for (const str of ['M5', '3:42']) {
      const a = plain.texts.find((t) => t.str === str), b = more.texts.find((t) => t.str === str);
      assert.deepEqual([a.x0, a.y0, a.size], [b.x0, b.y0, b.size], str);
    }
  }
});

test('floating window: the badge and the volatility repaint only when they change', async () => {
  let t = 0, m = full('live', VOLS(2));
  const pip = new VideoPip(() => {}, { source: () => m, now: () => t });
  try {
    await pip.open();
    const before = pip.canvas.ctx.calls.length;
    t += 500;
    m = full('live', VOLS(2)); // a new object, the same picture
    pip.refresh();
    assert.equal(pip.canvas.ctx.calls.length, before, 'unchanged: not painted again');
    t += 500;
    m = full('stale', VOLS(2));
    pip.refresh();
    const afterStatus = pip.canvas.ctx.calls.length;
    assert.ok(afterStatus > before, 'the state changed: painted');
    assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'STALE'));
    t += 500;
    m = full('stale', VOLS(3, 1, true));
    pip.refresh();
    assert.ok(pip.canvas.ctx.calls.length > afterStatus, 'the volatility changed: painted');
    assert.ok(pip.canvas.ctx.texts.some((x) => x.str === 'ACTIVE'));
  } finally {
    await pip.close();
  }
});

// ---------- the RSI engine's line (src/analyzers/rsi.js rsiModel) ----------

const { trendOf } = await import('../src/ui/pipDraw.js');
/** The RSI engine's value as rsiModel gives it: a state of side dir, both direction engines on it. */
const pull = (state, dir, extra = {}) => ({ state, dir, dev: false, wait: false, ago: 0, reason: null, depth: 0, power: null, candle: false, side: dir, E: dir, r: [43, 47, 45], ...extra });
/** Every state the picture shows, unknown ones and the widest. */
const RSI_CASES = {
  entry: pull('entry', -1, { depth: 33, power: 2, candle: true }),
  'entry of before': pull('entry', 1, { depth: 29, power: 2, candle: true, ago: 3, r: [89, 72, 66] }),
  developing: pull('entry', 1, { dev: true, depth: 17, power: 2, candle: true }),
  'M15 not there yet': pull('entry', -1, { dev: true, wait: true, depth: 21, power: 2, candle: true }),
  setup: pull('setup', 1, { depth: 37, power: 1, candle: true }),
  'setup of before, the card waits now': pull('setup', -1, { depth: 14, power: 1, candle: true, ago: 1, side: 0 }),
  'setup developing': pull('setup', -1, { dev: true, depth: 12, power: 1, candle: true }),
  'setup, M15 not there yet': pull('setup', 1, { dev: true, wait: true, depth: 12, power: 1, candle: true }),
  waiting: pull('waiting', 1, { power: 0, r: [5, 0, 99] }),
  'waiting, just begun': pull('waiting', -1),
  pullback: pull('pullback', 1, { depth: 23, power: 2, r: [24, 44, 56] }),
  'pullback, a good candle': pull('pullback', 1, { depth: 23, power: 0, candle: true }),
  'pullback, everything missing': pull('pullback', -1, { depth: 11, power: 0, side: 1, E: -1 }),
  'pullback, the card waits': pull('pullback', -1, { depth: 35, power: 1, side: 0 }),
  running: pull('running', 1, { depth: 37, power: 0 }),
  weak: pull('weak', -1, { depth: 23, power: 2, side: 0 }),
  'weak now': pull('weak', 1, { depth: 23, dev: true }),
  'too deep': pull('cancelled', 1, { depth: 99, reason: 'deep', side: 0 }),
  'too long': pull('cancelled', -1, { depth: 14, reason: 'long' }),
  'E turned': pull('cancelled', 1, { depth: 28, reason: 'structure', side: 1, E: -1 }),
  'trend turned': pull('cancelled', -1, { depth: 12, reason: 'trend', side: 1, E: -1, ago: 1 }),
  'none, the card waits': pull('none', 0, { E: -1 }),
  'none, they differ': pull('none', 0, { side: 1, E: -1 }),
  unknown: null,
  junk: { state: 'nope', dir: 7, r: ['x'], depth: 1e9 },
};
const withRsi = (rsi, extra = {}) => model({ trend: trendOf({ M1: null, M5: null, M15: null }), rsi, ...extra });
/** The RSI lines of a layout drawn with 2 lines below them (E / I and trend). */
const rsiRowsOf = (L) => L.rows.slice(2);
/** The state's place: the left end of the RSI line. */
const readingOf = (L) => rsiRowsOf(L)[0];
/** The RSI line, as a band. */
const rsiBandOf = (L) => { const r = rsiRowsOf(L)[0]; return { ...r, y0: r.y, y1: r.y + r.h }; };
const textsIn = (c, r) => c.texts.filter((t) => t.y0 >= r.y - 1e-6 && t.y1 <= r.y + r.h + 1e-6);

/**
 * What the RSI line says, chip by chip from the left: [{ words, x0, x1, edge: 'solid' | 'dashed' | null, ink: the edge's colour,
 * lit: which of POWER's signal bars are lit, null without them }].
 */
function rsiSays(c, L) {
  const r = readingOf(L), T = textsIn(c, r).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0), all = shapesIn(c, rsiBandOf(L)).filter((sh) => sh.pts.length === 9);
  const small = (sh) => box(sh.pts).y1 - box(sh.pts).y0 < 0.5 * r.h, shapes = all.filter((sh) => !small(sh)), signal = all.filter(small).map((sh) => ({ ...box(sh.pts), color: sh.color }));
  return shapes.filter((sh) => sh.kind === 'fill').map((sh) => box(sh.pts)).sort((a, b) => a.x0 - b.x0).map((b) => {
    const edge = shapes.find((sh) => sh.kind === 'stroke' && Math.abs(box(sh.pts).x0 - b.x0) < 1e-6), bars = signal.filter((q) => q.x0 > b.x0 && q.x1 < b.x1).sort((p, q) => p.x0 - q.x0);
    for (let i = 1; i < bars.length; i++) assert.ok(bars[i].x0 > bars[i - 1].x1 && bars[i].y0 < bars[i - 1].y0 && Math.abs(bars[i].y1 - bars[0].y1) < 1e-6, 'the bars rise side by side');
    return { words: T.filter((t) => t.x0 >= b.x0 - 1e-6 && t.x1 <= b.x1 + 1e-6).map((t) => t.str), x0: b.x0, x1: b.x1, edge: edge ? (edge.dashed ? 'dashed' : 'solid') : null, ink: edge?.color ?? null, lit: bars.length ? bars.map((q) => [RSI_COLORS.bull, RSI_COLORS.bear].includes(q.color)) : null };
  });
}
const rsiLine = (rsi, aspect = 16 / 9) => {
  const frame = pictureFrame(aspect, true), c = recorder();
  return rsiSays(c, drawPip(c, withRsi(rsi), { ...frame, radius: (CORNER_CSS * frame.width) / 260 }));
};

test('RSI line: every state, unknown and broken values, at every shape: inside the corners, no overlap, no text under 8 px; never a price, a % or the score', () => {
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, true);
    for (const [name, rsi] of Object.entries(RSI_CASES)) {
      const c = checkDrawing(withRsi(rsi), aspect, (CORNER_CSS * frame.width) / 260, `${name} @ ${aspect.toFixed(2)}`, frame);
      const L = drawPip(recorder(), withRsi(rsi), { ...frame, radius: (CORNER_CSS * frame.width) / 260 }), strs = textsIn(c, readingOf(L)).map((t) => t.str);
      assert.ok(strs.length >= 9, name);
      assert.ok(strs.every((x) => !/\d{3}|%|SCORE|\/18/.test(x)), `${name}: ${strs}`);
    }
  }
});

test('RSI line: the state and what it is about at the left, then the four questions SIDE, DIP, POWER, CANDLE, each with its answer', () => {
  const says = (name) => rsiLine(RSI_CASES[name]).map((b) => b.words.join(' | '));
  assert.deepEqual(says('entry'), ['PULLBACK TURNED | JUST NOW', 'SIDE | DOWN', 'DIP | 3.3 ATR', 'POWER | ENOUGH', 'CANDLE | YES']);
  assert.deepEqual(says('entry of before'), ['PULLBACK TURNED | 15 MIN AGO', 'SIDE | UP', 'DIP | 2.9 ATR', 'POWER | ENOUGH', 'CANDLE | YES']);
  assert.deepEqual(says('developing'), ['PULLBACK TURNED | IF IT CLOSES', 'SIDE | UP', 'DIP | 1.7 ATR', 'POWER | ENOUGH', 'CANDLE | ON CLOSE']);
  assert.deepEqual(says('M15 not there yet'), ['PULLBACK TURNED | WAITS FOR M15', 'SIDE | DOWN', 'DIP | 2.1 ATR', 'POWER | ENOUGH', 'CANDLE | WAITS']);
  // a setup: the same questions, half of the points; "look at the chart yourself", never "confirmed"
  assert.deepEqual(says('setup'), ['BUY SETUP | CHECK CHART', 'SIDE | UP', 'DIP | 3.7 ATR', 'POWER | HALF', 'CANDLE | YES']);
  assert.deepEqual(says('setup of before, the card waits now'), ['SELL SETUP | 5 MIN AGO', 'SIDE | WAITS', 'DIP | 1.4 ATR', 'POWER | HALF', 'CANDLE | YES']);
  assert.deepEqual(says('setup developing'), ['SELL SETUP | IF IT CLOSES', 'SIDE | DOWN', 'DIP | 1.2 ATR', 'POWER | HALF', 'CANDLE | ON CLOSE']);
  assert.deepEqual(says('setup, M15 not there yet'), ['BUY SETUP | WAITS FOR M15', 'SIDE | UP', 'DIP | 1.2 ATR', 'POWER | HALF', 'CANDLE | WAITS']);
  assert.deepEqual(says('waiting'), ['WAIT PULLBACK | RSI 05 · 00 · 99', 'SIDE | UP', 'DIP | NOT YET', 'POWER | LOW', 'CANDLE | NOT YET']);
  assert.deepEqual(says('waiting, just begun'), ['WAIT PULLBACK | RSI 43 · 47 · 45', 'SIDE | DOWN', 'DIP | NOT YET', 'POWER | ––', 'CANDLE | NOT YET']);
  // a pullback: what it still needs, by name; a good candle is said whatever the others say
  assert.deepEqual(says('pullback'), ['PULLBACK RUNS | NEEDS CANDLE', 'SIDE | UP', 'DIP | 2.3 ATR', 'POWER | ENOUGH', 'CANDLE | NOT YET']);
  assert.deepEqual(says('pullback, the card waits'), ['PULLBACK RUNS | NEEDS SIDE + CANDLE', 'SIDE | WAITS', 'DIP | 3.5 ATR', 'POWER | HALF', 'CANDLE | NOT YET']);
  assert.deepEqual(says('pullback, a good candle'), ['PULLBACK RUNS | NEEDS POWER', 'SIDE | UP', 'DIP | 2.3 ATR', 'POWER | LOW', 'CANDLE | YES']);
  assert.deepEqual(says('pullback, everything missing'), ['PULLBACK RUNS | NEEDS 3 MORE', 'SIDE | DIFFER', 'DIP | 1.1 ATR', 'POWER | LOW', 'CANDLE | NOT YET']);
  // after an entry: what it was made on
  assert.deepEqual(says('running'), ['MOMENTUM ON | RSI 43 · 47 · 45', 'SIDE | UP', 'DIP | 3.7 ATR', 'POWER | ENOUGH', 'CANDLE | YES']);
  assert.deepEqual(says('weak'), ['MOMENTUM WEAK | RSI 43 · 47 · 45', 'SIDE | WAITS', 'DIP | 2.3 ATR', 'POWER | ENOUGH', 'CANDLE | YES']);
  assert.deepEqual(says('too deep'), ['SETUP CANCELLED | TOO DEEP', 'SIDE | WAITS', 'DIP | 9.9 ATR', 'POWER | ––', 'CANDLE | NOT YET']);
  assert.deepEqual(says('too long'), ['SETUP CANCELLED | TOO LONG', 'SIDE | DOWN', 'DIP | 1.4 ATR', 'POWER | ––', 'CANDLE | NOT YET']);
  assert.deepEqual(says('E turned'), ['SETUP CANCELLED | E TURNED', 'SIDE | TURNED', 'DIP | 2.8 ATR', 'POWER | ––', 'CANDLE | NOT YET']);
  assert.deepEqual(says('trend turned'), ['SETUP CANCELLED | TREND TURNED', 'SIDE | TURNED', 'DIP | 1.2 ATR', 'POWER | ––', 'CANDLE | NOT YET']);
  assert.deepEqual(says('none, the card waits'), ['NO COMMON SIDE | RSI 43 · 47 · 45', 'SIDE | WAITS', 'DIP | NOT YET', 'POWER | ––', 'CANDLE | NOT YET']);
  assert.deepEqual(says('none, they differ'), ['NO COMMON SIDE | RSI 43 · 47 · 45', 'SIDE | DIFFER', 'DIP | NOT YET', 'POWER | ––', 'CANDLE | NOT YET']);
  for (const name of ['unknown', 'junk']) assert.deepEqual(says(name), ['RSI NO DATA', 'SIDE | ––', 'DIP | ––', 'POWER | ––', 'CANDLE | ––']);
  assert.deepEqual(Object.keys(RSI_STATES), ['none', 'waiting', 'pullback', 'entry', 'setup', 'running', 'weak', 'cancelled']);
  assert.deepEqual(Object.keys(RSI_REASONS), ['deep', 'long', 'structure', 'trend']);
});

test('RSI line: an entry says what happened and never to enter; a setup beside it keeps words, small words and a sign of its own', () => {
  for (const [name, x] of Object.entries(RSI_CASES)) for (const { words } of rsiLine(x)) for (const w of words) assert.doesNotMatch(w, /ENTRY|ENTER|CONFIRMED|\bNOW!|\bGO\b/, name);
  const E = RSI_CASES.entry, S = RSI_CASES.setup, top = (m) => rsiLine(m)[0].words;
  for (const dir of [1, -1]) for (const ago of [0, 1, 3]) {
    const e = top({ ...E, dir, ago }), q = top({ ...S, dir, ago });
    assert.deepEqual(e, ['PULLBACK TURNED', ago ? `${5 * ago} MIN AGO` : 'JUST NOW']); assert.deepEqual(q, [`${dir > 0 ? 'BUY' : 'SELL'} SETUP`, ago ? `${5 * ago} MIN AGO` : 'CHECK CHART']);
    for (const w of e) assert.doesNotMatch(w, /BUY|SELL|SETUP|CHECK/);
  }
  const words = Object.values(RSI_STATES).map((x) => x.word(1)); assert.equal(new Set(words).size, words.length, 'no two states say the same');
  // at the smallest window too its words are whole, and its sign is not the setup's eye
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, true), draw = (m) => { const c = recorder(), L = drawPip(c, withRsi(m), { ...frame, radius: (CORNER_CSS * frame.width) / 260 }); return textsIn(c, readingOf(L)); };
    const e = draw(E).find((t) => t.str === 'PULLBACK TURNED'), long = draw(RSI_CASES['too deep']).find((t) => t.str === 'SETUP CANCELLED');
    assert.ok(e && long && e.size >= long.size - 0.1, `${aspect.toFixed(2)}: as large as the longest word there was`);
  }
});

test('RSI line: POWER as a phone\'s signal, one, two or three bars lit; none where it is not known; no other question has bars', () => {
  const lit = (name) => { const cells = rsiLine(RSI_CASES[name]); assert.ok(cells.every((q, i) => i === 3 || q.lit === null), name); return cells[3].lit; };
  for (const name of ['waiting', 'pullback, a good candle', 'pullback, everything missing']) assert.deepEqual(lit(name).slice(1), [false, false], name);
  assert.equal(lit('waiting').length, 3);
  for (const name of ['setup', 'setup developing', 'pullback, the card waits']) assert.deepEqual(lit(name), [true, true, false], name);
  for (const name of ['entry', 'developing', 'pullback', 'running', 'weak']) assert.deepEqual(lit(name), [true, true, true], name);
  for (const name of ['waiting, just begun', 'too deep', 'E turned', 'none, they differ', 'unknown']) assert.equal(lit(name), null, name);
});

test('RSI line: only if the candle closes so: dashed and hollow; confirmed: solid, an entry alone filled strongly; what a pullback still needs has a white edge; every state has a sign of its own shape', () => {
  const edges = (name, aspect) => rsiLine(RSI_CASES[name], aspect).map((b) => b.edge);
  for (const aspect of [16 / 9, 1]) {
    assert.deepEqual(edges('entry', aspect), ['solid', null, null, null, null]);
    assert.deepEqual(edges('developing', aspect), ['dashed', null, null, null, 'dashed']);
    assert.deepEqual(edges('M15 not there yet', aspect), ['dashed', null, null, null, 'dashed']);
    assert.deepEqual(edges('weak now', aspect)[0], 'dashed');
    for (const name of ['setup', 'setup of before, the card waits now']) assert.deepEqual(edges(name, aspect), ['solid', null, null, null, null], name);
    for (const name of ['setup developing', 'setup, M15 not there yet']) assert.deepEqual(edges(name, aspect), ['dashed', null, null, null, 'dashed'], name);
    for (const name of ['waiting', 'running', 'none, they differ', 'too deep']) assert.deepEqual(edges(name, aspect), [null, null, null, null, null], name);
    // the questions a pullback still has open, and only those
    for (const [name, open] of [['pullback', ['CANDLE']], ['pullback, the card waits', ['SIDE', 'CANDLE']], ['pullback, a good candle', ['POWER']], ['pullback, everything missing', ['SIDE', 'POWER', 'CANDLE']]]) {
      const cells = rsiLine(RSI_CASES[name], aspect).slice(1);
      assert.deepEqual(cells.filter((q) => q.edge).map((q) => q.words[0]), open, name);
      for (const q of cells) if (q.edge) assert.deepEqual([q.edge, q.ink], ['solid', 'rgba(255,255,255,0.5)'], name);
    }
  }
  // an entry's chip is the only one filled strongly: a setup is never taken for it
  const fill = (name) => { const frame = pictureFrame(16 / 9, true), c = recorder(), L = drawPip(c, withRsi(RSI_CASES[name]), { ...frame, radius: 0 }), r = readingOf(L); return Number(/([\d.]+)\)$/.exec(shapesIn(c, rsiBandOf(L)).find((sh) => sh.kind === 'fill' && sh.pts.length === 9 && Math.abs(box(sh.pts).x0 - r.x) < 1e-6).color)[1]); };
  for (const name of ['setup', 'setup developing', 'developing', 'pullback', 'running']) assert.ok(fill(name) < 0.5 * fill('entry'), name);
  // the signs, told apart without their colour: how they are drawn in the state's chip
  const sign = (name) => {
    const frame = pictureFrame(16 / 9, true), c = recorder(), L = drawPip(c, withRsi(RSI_CASES[name]), { ...frame, radius: 0 }), r = readingOf(L);
    const left = shapesIn(c, rsiBandOf(L)).filter((sh) => sh.pts.length !== 9 && sh.pts.length > 0 && sh.pts.every(([x]) => x < r.x + 0.8 * r.h)), bars = c.bars.filter((b) => b.x < r.x + 0.8 * r.h && b.y > r.y && b.y < r.y + r.h && b.w < r.h);
    return JSON.stringify([left.map((sh) => [sh.kind, sh.pts.map(([x, y]) => [Math.round(x - r.x), Math.round(y - r.y)])]), bars.length]);
  };
  const signs = ['entry of before', 'developing', 'setup', 'waiting', 'pullback', 'running', 'weak now', 'too deep', 'none, they differ'].map(sign);
  assert.equal(new Set(signs).size, signs.length);
});

test('RSI line: as easy to read as the trend line under it: its state ≥ 0.38 line at 16:9, nothing under 0.29; never under 0.25 at any shape', () => {
  for (const [name, rsi] of Object.entries(RSI_CASES)) for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, true), c = recorder();
    const L = drawPip(c, withRsi(rsi), { ...frame, radius: (CORNER_CSS * frame.width) / 260 });
    const sizes = textsIn(c, rsiBandOf(L)).map((t) => ({ str: t.str, k: t.size / L.line }));
    assert.deepEqual(sizes.filter((t) => t.k < (aspect === 16 / 9 ? 0.29 : 0.25)), [], `${name} @ ${aspect.toFixed(2)}`);
    if (aspect === 16 / 9) assert.ok(sizes.reduce((a, b) => (b.k > a.k ? b : a)).k >= 0.38, name);
  }
});

test('RSI: one line above the trend line, touching it, from end to end: the state at its left end, then four chips as wide as each other; nothing of it in the chart, whose candles reach its bottom', () => {
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, true), c = recorder();
    const L = drawPip(c, withRsi(RSI_CASES.entry, { vol: VOLS(2) }), { ...frame, radius: (CORNER_CSS * frame.width) / 260 });
    const rows = rsiRowsOf(L), r = rows[0], at = `${aspect.toFixed(2)}`;
    assert.equal(rows.length, 1, at);
    for (let k = 1; k < L.rows.length; k++) assert.equal(L.rows[k].y + L.rows[k].h, L.rows[k - 1].y, 'the lines touch');
    assert.equal(r.h, L.line, 'a full line');
    const chips = rsiSays(c, L);
    assert.equal(chips.length, 5, at);
    assert.ok(Math.abs(chips[0].x0 - r.x) < 1e-6 && Math.abs(chips[4].x1 - (r.x + r.w)) < 1e-6, `${at}: from end to end`);
    for (let i = 1; i < 5; i++) {
      assert.ok(chips[i].x0 > chips[i - 1].x1, `${at}: a gap`);
      assert.ok(Math.abs(chips[i].x1 - chips[i].x0 - (chips[1].x1 - chips[1].x0)) < 1e-6, `${at}: as wide as each other`);
    }
    // nothing of it in the chart: the candles down to the chart's bottom, the volatility alone at the chart's top left
    assert.ok(!c.texts.some((t) => t.str === 'PULLBACK TURNED' && t.y1 <= L.chart.y + L.chart.h), at);
    const R = rowsOf(L), vol = c.texts.find((t) => t.str === 'VOL');
    assert.ok(Math.abs((vol.y0 + vol.y1) / 2 - R.strip.mid) < 1e-6 && Math.abs(vol.x0 - L.chart.x) < 1e-6, `${at}: the volatility's row at the chart's top left`);
    const { rects } = candleRectsOf(c);
    assert.ok(rects.length > 0 && rects.every(([, , y, , h]) => y + h <= R.A.y + R.A.h + 1e-6), `${at}: no candle below the chart`);
    assert.ok(Math.abs(Math.max(...rects.map(([, , y, , h]) => y + h)) - (R.A.y + R.A.h)) < 1e-6, `${at}: the lowest wick reaches the chart's bottom`);
    const volAt = c.calls.findIndex((x) => x[0] === 'fillText' && Math.abs(x[1] - vol.x0) < 1e-6 && Math.abs(x[2] - (vol.y0 + vol.y1) / 2) < 1e-6);
    assert.ok(volAt >= 0 && volAt < c.calls.findIndex((x) => x[0] === 'rect'), `${at}: the volatility drawn under the candles`);
    assert.ok(L.chart.y + L.chart.h < r.y, 'the chart above the line');
  }
});

test('taller picture: the engine\'s line is added under the chart, which keeps its height (one gap less, as since the RSI engine came); only a picture that cannot grow (1:2.39) gives up chart', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect), frame = pictureFrame(aspect, true), radius = (CORNER_CSS * width) / 260;
    assert.equal(frame.width, width);
    assert.equal(frame.base, height);
    const L = drawPip(recorder(), withRsi(RSI_CASES.entry), { ...frame, radius });
    const { line, gap } = lineOf(width, height);
    assert.equal(L.line, line, 'lines as tall as at the base shape');
    // the base picture: the chart over the trend line and the E / I line
    const base = pipLayout(width, height, radius, 2, height, [SMC_H, TREND_H]);
    assert.deepEqual([L.pad, L.edge, L.head, L.chart.y], [base.pad, base.edge, base.head, base.chart.y]);
    if (frame.height === height + rsiExtra(width, height)) assert.equal(L.chart.h, base.chart.h - gap, `${aspect.toFixed(2)}`);
    else {
      assert.equal(frame.height, Math.floor(width * 2.39), 'never taller than a window can be');
      assert.ok(L.chart.h < base.chart.h - gap && L.chart.h > 0.3 * height, `${aspect.toFixed(2)}: ${L.chart.h}`);
    }
  }
  // 16:9: 1280 × 783 (the RSI line); the candles 466 px high (were 479 with the trend line 0.84 of a line high:
  // it is a whole one since it says one answer over its reason; 422 with the strip of 0.72 of a line
  // under them: that line now floats over their bottom; 403 with a whole line for the E / I line,
  // 299 before that: the top line and the E / I line out at the edges, the strip back to 0.72 of a line
  // without the reading, the trend line lower, the E / I line lower: its age is beside the mark)
  const f = pictureFrame(16 / 9, true);
  assert.deepEqual(f, { width: 1280, height: 783, base: 720 });
  const L16 = drawPip(recorder(), withRsi(null), { ...f, radius: (CORNER_CSS * 1280) / 260 });
  assert.equal(Math.round(areaOf(L16).h), 466);
  // without the RSI engine: the picture is as before
  for (const aspect of SHAPES) assert.deepEqual(pictureFrame(aspect), { ...pictureSize(aspect), base: pictureSize(aspect).height });
});

test('taller picture: the window\'s shape gives back the base shape (no resize loop); the picture\'s shape grows with it', () => {
  let last = 0;
  for (let a = 1 / 2.39; a <= 2.39; a *= 1.07) {
    const f = pictureFrame(a, true), shape = f.width / f.height;
    assert.ok(shape >= last - 1e-12, 'the picture widens as the base does');
    last = shape;
    const back = baseAspect(shape, true), g = pictureFrame(back, true);
    assert.ok(Math.abs(g.width / g.height - shape) / shape < 0.005, `${a.toFixed(3)}: ${back.toFixed(3)}`);
  }
  assert.equal(baseAspect(1.3), 1.3, 'without the RSI engine: the window\'s shape itself');
  assert.equal(baseAspect(9), 2.39);
  assert.equal(baseAspect(0.1, true), 1 / 2.39);
});

test('floating window: with the RSI engine the picture has the same size, its line in it', async () => {
  for (const [window, m, n] of [[{ width: 410, height: 615 }, withRsi(RSI_CASES.entry), 1], [{ width: 400, height: 225 }, withRsi(RSI_CASES.entry), 1], [{ width: 400, height: 225 }, model(), 0]]) {
    FakeVideo.window = window;
    const pip = new VideoPip(() => {}, { source: () => m });
    try {
      await pip.open();
      assert.equal(pip.lines, n);
      assert.deepEqual([pip.canvas.width, pip.canvas.height], [912, 1368]);
      if (n) assert.ok(checkDrawing(m, 2 / 3, 0, 'the tall window', pipFrame(n)));
    } finally {
      await pip.close();
      FakeVideo.window = { width: 400, height: 225 };
    }
  }
});

test('RSI values the picture takes: whole numbers and known words only, anything else unknown', () => {
  for (const name of ['entry', 'M15 not there yet', 'setup', 'pullback, a good candle', 'E turned', 'none, they differ']) assert.deepEqual(rsiOf(RSI_CASES[name]), RSI_CASES[name], name);
  for (const x of [null, undefined, 'x', {}, RSI_CASES.junk, { ...RSI_CASES.entry, state: 'strong' }, { ...RSI_CASES.entry, state: 'constructor' }, { ...RSI_CASES.entry, r: [1, 2] }, { ...RSI_CASES.entry, r: [1, NaN, 3] }]) assert.equal(rsiOf(x), null);
  assert.equal(rsiOf({ ...RSI_CASES.entry, dir: 0 }), null, 'a state about a side needs its side');
  const odd = rsiOf({ ...RSI_CASES.entry, r: [150, -3, 49.6], depth: 1e9, reason: 'toString', power: 3, candle: 'yes', side: 4, ago: -2, wait: true });
  assert.deepEqual(odd, { ...RSI_CASES.entry, r: [99, 0, 50], depth: 99, reason: null, power: null, candle: false, side: 0, ago: 0, wait: false });
});

test('volume line: the same to the last call whatever the RSI line says, and as wide as before its pullback states', () => {
  // its state chip's width in px at each shape, measured in the app before the RSI line got its pullback states (commit f6a1c89)
  const WIDE = { 1.78: 418.7, '2.00': 397.5, 2.39: 360.4, '1.50': 455.8, '1.30': 434.6, '1.00': 381.6, 0.75: 328.6, 0.56: 286.2, 0.42: 247.019 };
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, 2), flowCalls = (rsi) => {
      const c = recorder(), L = drawPip(c, withFlow(FLOW_CASES.entry, rsi), { ...frame, radius: (CORNER_CSS * frame.width) / 260 }), r = flowRowOf(L);
      const chip = shapesIn(c, bandOf(r)).filter((sh) => sh.kind === 'fill' && sh.pts.length === 9).map((sh) => box(sh.pts)).find((b) => Math.abs(b.x0 - r.x) < 1e-6);
      return { r, wide: chip.x1 - chip.x0, all: JSON.stringify([textsIn(c, r), shapesIn(c, bandOf(r)), c.lineCap, c.lineJoin]) };
    };
    const want = flowCalls(null);
    for (const [name, rsi] of Object.entries(RSI_CASES)) assert.equal(flowCalls(rsi).all, want.all, `${name} @ ${aspect.toFixed(2)}`);
    assert.ok(Math.abs(want.wide - WIDE[aspect.toFixed(2)]) < 0.01, `${aspect.toFixed(2)}: ${want.wide}`);
  }
});

// ---------- the volume engine's line, FLOW (src/analyzers/volume.js flowModel) ----------

/** The volume values as flowModel gives them: forces in tenths of normal, [your side's, the other's]. */
const flowV = (kind, word, dir, extra = {}) => ({ kind, word, src: 'both', dir, dev: false, ago: 0, wait: null, push: null, dip: null, back: null, now: null, ...extra });
const PUSHED = { push: [32, 18] }, DIPPED = { ...PUSHED, dip: [9, 14] }, RETURNED = { ...DIPPED, back: [21, 8] };
const FLOW_CASES = {
  entry: flowV('back', 'strong', -1, RETURNED),
  'entry of before': flowV('back', 'strong', 1, { ...RETURNED, ago: 3 }),
  'quiet entry': flowV('back', 'quiet', 1, { ...DIPPED, back: [6, 14] }),
  'weaker entry': flowV('back', 'light', -1, { ...DIPPED, back: [11, 9] }),
  'so far': flowV('back', 'strong', 1, { ...RETURNED, dev: true }),
  'just begun': flowV('back', 'soon', -1, { ...DIPPED, dev: true }),
  heavy: flowV('push', 'heavy', 1, PUSHED),
  push: flowV('push', 'normal', -1, { push: [14, 9] }),
  'light push': flowV('push', 'light', 1, { push: [7, 6] }),
  weaker: flowV('dip', 'weak', 1, DIPPED),
  even: flowV('dip', 'even', -1, { ...PUSHED, dip: [20, 26] }),
  stronger: flowV('dip', 'strong', 1, { ...PUSHED, dip: [12, 999], back: [3, 999] }),
  absorbed: flowV('dip', 'held', -1, { ...PUSHED, dip: [20, 41] }),
  asleep: flowV('dip', 'asleep', 1, { push: [9, 7], dip: [3, 4] }),
  stay: flowV('now', 'on', 1, { ...RETURNED, now: [27, 13] }),
  ease: flowV('now', 'less', -1, { ...RETURNED, now: [0, 5] }),
  'no side': flowV('market', 'quiet', 0),
  'no side, busy': flowV('market', 'busy', 0, { src: 'spot' }),
  'spot alone': flowV('back', 'strong', 1, { ...RETURNED, src: 'spot' }),
  'waits for M1': flowV('wait', null, 1, { wait: 'M1' }),
  'waits for M15': flowV('wait', null, -1, { wait: 'M15', src: 'spot' }),
  'waits for futures': flowV('wait', null, 1, { wait: 'FUT' }),
  unknown: null,
  junk: { kind: 'climax', word: 'boom', src: 'nyse', dir: 9, push: ['x', NaN], dip: 7, ago: 1e9 },
};
const withFlow = (flow, rsi = RSI_CASES.entry, extra = {}) => model({ trend: trendOf({ M1: null, M5: null, M15: null }), rsi, flow, ...extra });
/** The volume line: right under the chart, above the RSI line (E / I, trend and RSI under it). */
const flowRowOf = (L) => L.rows[3];
/** A box as a band for shapesIn. */
const bandOf = (r) => ({ ...r, y0: r.y, y1: r.y + r.h });
/** The volume line drawn alone with its picture's frame: { c, L, F (its row) }. */
const flowDrawn = (flow, aspect = 16 / 9, rsi = null) => {
  const frame = pictureFrame(aspect, 2), c = recorder(), L = drawPip(c, withFlow(flow, rsi), { ...frame, radius: (CORNER_CSS * frame.width) / 260 });
  return { c, L, F: flowRowOf(L) };
};
/** What it says, chip by chip from the left (as rsiSays): [{ words, x0, x1, edge }]. */
function flowSays(flow, aspect) {
  const { c, F } = flowDrawn(flow, aspect), T = textsIn(c, F).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0), shapes = shapesIn(c, bandOf(F)).filter((sh) => sh.pts.length === 9 && box(sh.pts).y1 - box(sh.pts).y0 > 0.8 * F.h);
  return shapes.filter((sh) => sh.kind === 'fill').map((sh) => box(sh.pts)).sort((a, b) => a.x0 - b.x0).map((b) => {
    const edge = shapes.find((sh) => sh.kind === 'stroke' && Math.abs(box(sh.pts).x0 - b.x0) < 1e-6);
    return { words: T.filter((t) => t.x0 >= b.x0 - 1e-6 && t.x1 <= b.x1 + 1e-6).map((t) => t.str), x0: b.x0, x1: b.x1, edge: edge ? (edge.dashed ? 'dashed' : 'solid') : null };
  });
}

test('volume line: every state, unknown and broken values, at every shape: inside the corners, no overlap, no text under 8 px; whose volume on it; never a price, "VOL", an order or a %', () => {
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, 2);
    for (const [name, flow] of Object.entries(FLOW_CASES)) {
      const c = checkDrawing(withFlow(flow), aspect, (CORNER_CSS * frame.width) / 260, `${name} @ ${aspect.toFixed(2)}`, frame);
      const L = drawPip(recorder(), withFlow(flow), { ...frame, radius: (CORNER_CSS * frame.width) / 260 });
      const strs = textsIn(c, flowRowOf(L)).map((t) => t.str);
      assert.ok(['PUSH', 'DIP', 'BACK', 'NOW'].every((x) => strs.includes(x)), `${name}: ${strs}`);
      assert.equal(strs.filter((x) => (flow?.src === 'both' ? /^SPOT\+FUT · / : /^SPOT · /).test(x)).length, 1, `${name}: ${strs}`);
      assert.ok(strs.every((x) => !/VOL\b|%|\bBUY\b|\bSELL\b|ENTRY|EXIT|CLOSE NOW|\d{4}|,/.test(x)), `${name}: ${strs}`);
    }
  }
});

test('volume line: the part the setup is in at the left, whose volume and of when under it, then the four parts, each with its side\'s force', () => {
  const says = (name) => flowSays(FLOW_CASES[name]).map((b) => b.words.join(' | '));
  assert.deepEqual(says('entry'), ['SELLERS RETURN | SPOT+FUT · ON THE CLOSE', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 2.1', 'NOW']);
  assert.deepEqual(says('entry of before'), ['BUYERS RETURN | SPOT+FUT · 15 MIN AGO', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 2.1', 'NOW']);
  assert.deepEqual(says('quiet entry'), ['QUIET BUYING | SPOT+FUT · ON THE CLOSE', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 0.6', 'NOW']);
  assert.deepEqual(says('weaker entry'), ['WEAKER RETURN | SPOT+FUT · ON THE CLOSE', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 1.1', 'NOW']);
  assert.deepEqual(says('so far'), ['BUYERS RETURN | SPOT+FUT · SO FAR', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 2.1', 'NOW']);
  assert.deepEqual(says('just begun'), ['RETURN ·· | SPOT+FUT · SO FAR', 'PUSH | 3.2', 'DIP | 1.4', 'BACK', 'NOW']);
  assert.deepEqual(says('heavy'), ['BUYERS HEAVY | SPOT+FUT · IN THE PUSH', 'PUSH | 3.2', 'DIP', 'BACK', 'NOW']);
  assert.deepEqual(says('push'), ['SELLERS PUSH | SPOT+FUT · IN THE PUSH', 'PUSH | 1.4', 'DIP', 'BACK', 'NOW']);
  assert.deepEqual(says('light push')[0], 'BUYERS LIGHT | SPOT+FUT · IN THE PUSH');
  assert.deepEqual(says('weaker'), ['SELLERS WEAKER | SPOT+FUT · IN THE DIP', 'PUSH | 3.2', 'DIP | 1.4', 'BACK', 'NOW'], 'a dip against buyers is the sellers\'');
  assert.deepEqual(says('even')[0], 'BUYERS EVEN | SPOT+FUT · IN THE DIP');
  assert.deepEqual(says('stronger'), ['SELLERS STRONGER | SPOT+FUT · IN THE DIP', 'PUSH | 3.2', 'DIP | 100', 'BACK | 0.3', 'NOW'], 'from ten times normal on a whole number');
  assert.deepEqual(says('absorbed')[0], 'BUYERS ABSORBED | SPOT+FUT · IN THE DIP');
  assert.deepEqual(says('asleep')[0], 'BOTH ASLEEP | SPOT+FUT · IN THE DIP');
  assert.deepEqual(says('stay'), ['BUYERS STAY | SPOT+FUT · LAST 15 MIN', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 2.1', 'NOW | 2.7']);
  assert.deepEqual(says('ease'), ['SELLERS EASE | SPOT+FUT · LAST 15 MIN', 'PUSH | 3.2', 'DIP | 1.4', 'BACK | 2.1', 'NOW | 0.0']);
  assert.deepEqual(says('no side'), ['QUIET MARKET | SPOT+FUT · NO SIDE', 'PUSH', 'DIP', 'BACK', 'NOW']);
  assert.deepEqual(says('no side, busy')[0], 'BUSY MARKET | SPOT · NO SIDE');
  assert.deepEqual(says('spot alone')[0], 'BUYERS RETURN | SPOT · ON THE CLOSE', 'without the futures: spot, and it says so');
  assert.deepEqual(says('waits for M1'), ['VOLUME WAITS | SPOT+FUT · NO M1 YET', 'PUSH', 'DIP', 'BACK', 'NOW']);
  assert.deepEqual(says('waits for M15')[0], 'VOLUME WAITS | SPOT · NO M15 YET');
  assert.deepEqual(says('waits for futures')[0], 'VOLUME WAITS | SPOT+FUT · NO FUT YET');
  for (const name of ['unknown', 'junk']) assert.deepEqual(says(name), ['FLOW NO DATA | SPOT · ––', 'PUSH', 'DIP', 'BACK', 'NOW'], name);
  assert.deepEqual(Object.keys(FLOW_WORDS), ['none', 'wait', 'market', 'push', 'dip', 'back', 'now']);
  assert.deepEqual(FLOW_SOURCES, { spot: 'SPOT', both: 'SPOT+FUT' });
  for (const [kind, words] of Object.entries(FLOW_WORDS)) for (const [word, say] of Object.entries(words)) for (const side of [1, -1]) assert.match(say(side), /^[A-Z][A-Z ]+(··)?$/, `${kind} ${word}`);
});

test('volume line: never a call the other way: your side in its colour, the other one plain grey, no colour of a side when there is none', () => {
  const colours = (flow) => { const { c, F } = flowDrawn(flow); return new Set([...textsIn(c, F).map((t) => t.color), ...shapesIn(c, bandOf(F)).map((sh) => sh.color)].map((x) => String(x).toLowerCase())); };
  const has = (set, hex) => { const n = parseInt(hex.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`; return [...set].some((x) => x === hex || x.replaceAll(' ', '').startsWith(`rgba(${rgb},`)); };
  for (const [name, flow] of Object.entries(FLOW_CASES)) {
    const set = colours(flow), idle = !flow || !flowOf(flow).dir || flowOf(flow).kind === 'wait' ? 0 : flow.dir;
    assert.equal(has(set, COLORS.bull), idle > 0, `${name}: green`);
    assert.equal(has(set, COLORS.bear), idle < 0, `${name}: red`);
    assert.ok(!has(set, RSI_COLORS.warn), `${name}: no amber, nothing here is a warning`);
  }
  for (const name of ['weaker', 'even', 'stronger', 'absorbed']) assert.ok(has(colours(FLOW_CASES[name]), FLOW_OTHER), name);
});

test('volume line: only so far: dashed and hollow; closed: solid and filled; the part of now is lit; every part has a sign of its own shape', () => {
  const edges = (name) => flowSays(FLOW_CASES[name]).map((b) => b.edge);
  assert.deepEqual(edges('entry'), ['solid', null, null, 'solid', null]);
  assert.deepEqual(edges('so far'), ['dashed', null, null, 'dashed', null]);
  assert.deepEqual(edges('just begun'), ['dashed', null, null, 'dashed', null]);
  assert.deepEqual(edges('weaker entry'), [null, null, null, 'solid', null], 'a return that is weaker has no full chip');
  assert.deepEqual(edges('heavy'), [null, 'solid', null, null, null]);
  assert.deepEqual(edges('weaker'), [null, null, 'solid', null, null]);
  assert.deepEqual(edges('ease'), [null, null, null, null, 'solid']);
  assert.deepEqual(edges('no side'), [null, null, null, null, null]);
  for (const name of ['waits for M1', 'waits for futures', 'unknown']) assert.deepEqual(edges(name), ['dashed', 'dashed', 'dashed', 'dashed', 'dashed'], name);
  // the sign, left of the words: its shapes
  const sign = (name) => {
    const { c, F, L } = flowDrawn(FLOW_CASES[name]), word = textsIn(c, F).sort((a, b) => a.x0 - b.x0)[0];
    return shapesIn(c, bandOf(F)).filter((sh) => (sh.pts.length || sh.arcs.length) && sh.pts.length !== 9).map((sh) => ({ ...sh, b: sh.arcs.length ? { x0: sh.arcs[0].x - sh.arcs[0].r, x1: sh.arcs[0].x + sh.arcs[0].r } : box(sh.pts) })).filter((sh) => sh.b.x0 > F.x + 0.05 * L.line && sh.b.x1 < word.x0).map((sh) => `${sh.kind} ${sh.arcs.length ? 'arc' : sh.pts.length}`).join(', ');
  };
  const signs = Object.fromEntries(['entry', 'so far', 'heavy', 'light push', 'weaker', 'waits for M1', 'stay', 'ease'].map((n) => [n, sign(n)]));
  assert.equal(signs.entry, 'fill 3', 'a filled triangle');
  assert.equal(signs['so far'], 'stroke 3', 'a hollow one');
  assert.equal(signs.heavy, 'stroke 3, stroke 3', 'two chevrons');
  assert.equal(signs['light push'], 'stroke 3', 'one');
  assert.equal(signs.stay, signs.heavy);
  assert.equal(signs.ease, signs['light push']);
  assert.equal(signs['waits for M1'], 'stroke arc, stroke arc, stroke arc', 'three rings');
  assert.notEqual(signs.weaker, signs.heavy, `a step: ${signs.weaker}`);
});

test('volume line: the gauges: longer for more force, full at six times normal; a notch at what it is held against; a ring for a part that is not there yet', () => {
  const parts = (flow) => {
    const { c, F, L } = flowDrawn(flow), chips = flowSays(flow).slice(1), y = F.y + 0.7 * F.h;
    const near = shapesIn(c, bandOf(F)).filter((sh) => sh.pts.length === 9 && Math.abs((box(sh.pts).y0 + box(sh.pts).y1) / 2 - y) < 0.02 * L.line).map((sh) => ({ ...sh, b: box(sh.pts) }));
    const rects = c.bars.filter((b) => Math.abs(b.y + b.h / 2 - y) < 0.02 * L.line).map((b) => ({ x: b.x + b.w / 2, w: b.w }));
    return chips.map((b) => {
      const mine = near.filter((sh) => sh.b.x0 >= b.x0 && sh.b.x1 <= b.x1), track = mine.find((sh) => sh.kind === 'fill' && /^rgba\(255, ?255, ?255/.test(sh.color))?.b, bar = mine.find((sh) => sh !== mine[0] && !/^rgba\(255, ?255, ?255/.test(sh.color));
      const notch = rects.filter((q) => q.x > b.x0 && q.x < b.x1 + 3).at(-1), of = (x) => (x - track.x0) / (track.x1 - track.x0);
      return { filled: bar ? of(bar.b.x1) : 0, hollow: bar?.kind === 'stroke', notch: notch ? of(notch.x) : null, ring: shapesIn(c, bandOf(F)).filter((sh) => sh.kind === 'stroke' && sh.arcs.length === 1 && sh.arcs[0].x > b.x0 && sh.arcs[0].x < b.x1).length };
    });
  };
  const close = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} for ${b}`), at = (tenths) => Math.sqrt(tenths / 60);
  const [push, dip, back, now] = parts(FLOW_CASES.entry);
  close(push.filled, at(32)); close(push.notch, at(10)); // against normal
  close(dip.filled, at(14)); close(dip.notch, at(32)); // their dip against your push
  close(back.filled, at(21)); close(back.notch, at(14)); // your return against their dip
  assert.deepEqual([now.filled, now.notch, now.ring], [0, null, 1], 'not there yet');
  assert.deepEqual([push.hollow, back.hollow, push.ring], [false, false, 0]);
  close(parts(FLOW_CASES.stay)[3].notch, at(32)); // now against your push
  close(parts(FLOW_CASES.stronger)[1].filled, 1);
  assert.equal(parts(FLOW_CASES['so far'])[2].hollow, true, 'so far: hollow');
  for (const name of ['no side', 'waits for M1', 'unknown']) assert.ok(parts(FLOW_CASES[name]).every((p) => p.filled === 0 && p.notch === null && p.ring === 1), name);
});

test('volume line: as easy to read as the lines under it: the state ≥ 0.38 line at 16:9, nothing under 0.3 of the line at any shape', () => {
  for (const aspect of SHAPES) for (const name of ['entry', 'absorbed', 'stronger', 'waits for M15']) {
    const { c, F, L } = flowDrawn(FLOW_CASES[name], aspect), sizes = textsIn(c, F).map((t) => ({ str: t.str, k: t.size / L.line }));
    assert.ok(sizes.length >= 6, `${aspect}`);
    assert.deepEqual(sizes.filter((t) => t.k < 0.299), [], `${name} @ ${aspect.toFixed(2)}`);
    if (aspect === 16 / 9) assert.ok(sizes.some((t) => t.k >= 0.38 && /[A-Z] [A-Z]/.test(t.str)), JSON.stringify(sizes));
  }
});

test('volume line: right under the chart, above the RSI line, touching it; its state right over the RSI reading, as wide; its four parts right over the four questions', () => {
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, 2), c = recorder();
    const L = drawPip(c, withFlow(FLOW_CASES.entry, RSI_CASES.entry, { vol: VOLS(2) }), { ...frame, radius: (CORNER_CSS * frame.width) / 260 });
    const at = aspect.toFixed(2), F = flowRowOf(L);
    assert.equal(L.rows.length, 4, at);
    for (let k = 1; k < L.rows.length; k++) assert.equal(L.rows[k].y + L.rows[k].h, L.rows[k - 1].y, 'the lines touch');
    assert.ok(L.chart.y + L.chart.h < F.y, 'the chart above it');
    // the RSI line under it, the reading at its left end
    assert.ok(textsIn(c, L.rows[2]).some((t) => t.str === 'PULLBACK TURNED'), at);
    const T = textsIn(c, F).sort((a, b) => a.x0 - b.x0), word = T.find((t) => t.str === 'SELLERS RETURN'), reading = textsIn(c, readingOf(L)).find((t) => t.str === 'PULLBACK TURNED');
    assert.ok(Math.abs(word.x0 - reading.x0) < 1e-6, `${at}: over the reading (${word.x0} vs ${reading.x0})`);
    // chip over chip: the same left and right ends, at every shape
    const chips = (band) => shapesIn(c, bandOf(band)).filter((sh) => sh.kind === 'fill' && sh.pts.length === 9).map((sh) => box(sh.pts)).filter((b) => b.y1 - b.y0 > 0.8 * F.h).sort((a, b) => a.x0 - b.x0);
    const top = chips(F), low = chips(readingOf(L));
    assert.deepEqual([top.length, low.length], [5, 5], at);
    top.forEach((b, i) => { assert.ok(Math.abs(b.x1 - low[i].x1) < 1e-6 && Math.abs(b.x1 - b.x0 - (low[i].x1 - low[i].x0)) < 1e-6, `${at}: chip ${i} (${b.x0.toFixed(1)}–${b.x1.toFixed(1)} over ${low[i].x0.toFixed(1)}–${low[i].x1.toFixed(1)})`); });
    assert.ok(Math.abs(top[4].x1 - (F.x + F.w)) < 1e-6, `${at}: to the right end`);
  }
  // without the RSI engine: right above the lines under it
  const frame = pictureFrame(16 / 9, 1), c = recorder();
  const L = drawPip(c, model({ trend: trendOf({ M1: null, M5: null, M15: null }), flow: FLOW_CASES.heavy }), { ...frame, radius: 0 });
  assert.equal(L.rows.length, 3);
  assert.ok(textsIn(c, L.rows[2]).some((t) => t.str === 'BUYERS HEAVY'));
});

test('volume line: nothing of its drawing is left on the canvas for the next picture: its line ends are its own, put back after it; no dash is left', () => {
  for (const [name, flow] of Object.entries(FLOW_CASES)) {
    const frame = pictureFrame(16 / 9, 2), opts = { ...frame, radius: 0 }, c = recorder(), stack = [];
    c.save = () => stack.push([c.lineCap, c.lineJoin]);
    c.restore = () => { [c.lineCap, c.lineJoin] = stack.pop(); };
    const L = drawPip(c, withFlow(null), opts), left = [c.lineCap, c.lineJoin];
    drawPip(c, withFlow(flow), opts);
    assert.ok(flowRowOf(L), name);
    assert.deepEqual([c.lineCap, c.lineJoin, stack.length, c.dash], [...left, 0, []], name);
  }
});

test('taller picture for two engine lines: the chart keeps its height (one gap less, as with one line); one line exactly as before; only 1:2.39 gives up chart', () => {
  for (const aspect of SHAPES) {
    const one = pictureFrame(aspect, 1);
    assert.deepEqual(one, pictureFrame(aspect, true), 'one line: as the RSI engine\'s picture');
    const { width, height } = pictureSize(aspect), frame = pictureFrame(aspect, 2), radius = (CORNER_CSS * width) / 260;
    const L = drawPip(recorder(), withFlow(FLOW_CASES.entry), { ...frame, radius });
    const { line, gap } = lineOf(width, height), today = pipLayout(width, height, radius, 2, height, [SMC_H, TREND_H]).chart.h - gap;
    assert.equal(engineExtra(width, height, 2), 2 * line - gap);
    assert.equal(engineExtra(width, height, 1), rsiExtra(width, height));
    assert.equal(engineExtra(width, height, 0), 0);
    if (frame.height === height + 2 * line - gap) assert.equal(L.chart.h, today, `${aspect.toFixed(2)}`);
    else {
      assert.equal(frame.height, Math.floor(width * 2.39));
      assert.ok(L.chart.h < today && L.chart.h > 0.3 * height, `${aspect.toFixed(2)}: ${L.chart.h}`);
    }
  }
  assert.deepEqual(pictureFrame(16 / 9, 2), { width: 1280, height: 720 + 2 * 79 - 16, base: 720 });
  let last = 0;
  for (let a = 1 / 2.39; a <= 2.39; a *= 1.07) {
    const f = pictureFrame(a, 2), shape = f.width / f.height;
    assert.ok(shape >= last - 1e-12);
    last = shape;
    const g = pictureFrame(baseAspect(shape, 2), 2);
    assert.ok(Math.abs(g.width / g.height - shape) / shape < 0.005, `${a.toFixed(3)}`);
  }
});

test('floating window: with the RSI and volume engines the picture has the same size, both lines in it', async () => {
  for (const flow of [FLOW_CASES.entry, null]) {
    const pip = new VideoPip(() => {}, { source: () => withFlow(flow) });
    try {
      await pip.open();
      assert.equal(pip.lines, 2);
      assert.deepEqual([pip.canvas.width, pip.canvas.height], [912, 1368]);
      assert.ok(checkDrawing(withFlow(flow), 2 / 3, 0, 'the tall window', pipFrame(2)));
    } finally {
      await pip.close();
    }
  }
});

test('volume values the picture takes: whole numbers and known words only, anything else no data', () => {
  const none = { kind: 'none', src: 'spot', word: null, dir: 0, dev: false, ago: 0, wait: null, push: null, dip: null, back: null, now: null };
  for (const [name, flow] of Object.entries(FLOW_CASES)) if (!['unknown', 'junk'].includes(name)) assert.deepEqual(flowOf(flow), flow, name);
  for (const x of [null, undefined, 'x', {}, FLOW_CASES.junk, { ...FLOW_CASES.junk, kind: 'constructor' }, { ...FLOW_CASES.entry, word: 'boom', src: 'spot' }, { ...FLOW_CASES.entry, word: 'toString', src: 'spot' }]) assert.deepEqual(flowOf(x), none);
  assert.deepEqual(flowOf({ ...FLOW_CASES.entry, dir: 0 }), { ...none, src: 'both' }, 'a part of a setup needs its side');
  assert.equal(flowOf({ ...FLOW_CASES['no side'], dir: 1 }).dir, 0, 'the market has none');
  assert.equal(flowOf({ ...FLOW_CASES['waits for M1'], wait: 'M5' }).kind, 'none', 'it waits for something it knows');
  assert.equal(flowOf({ ...FLOW_CASES.stay, dev: true }).dev, false, 'only a return can be so far');
  assert.equal(flowOf({ ...FLOW_CASES['just begun'], dev: false }).dev, true);
  assert.deepEqual(flowOf({ ...FLOW_CASES.entry, push: [5000, 1], dip: [1.5, 2], back: [-1, 2], now: [1], ago: 500 }), { ...FLOW_CASES.entry, push: [999, 1], dip: null, back: null, now: null, ago: 99 }, 'tenths are whole numbers');
});

test('RSI drawing unchanged by the volume line: the same texts at the same sizes and places (its line moved down by the new line only), the same shapes', () => {
  for (const aspect of SHAPES) {
    const draw = (flow) => {
      const frame = pictureFrame(aspect, flow === undefined ? 1 : 2), c = recorder();
      const m = withFlow(flow, RSI_CASES.entry, { vol: VOLS(2) });
      if (flow === undefined) delete m.flow;
      return { c, L: drawPip(c, m, { ...frame, radius: (CORNER_CSS * frame.width) / 260 }) };
    };
    const a = draw(undefined), b = draw(FLOW_CASES.entry), at = aspect.toFixed(2);
    // the RSI line: the same, moved down with the picture's bottom
    const row = ({ c, L }) => textsIn(c, L.rows[2]).map((t) => [t.str, +t.x0.toFixed(6), +(t.y0 - L.rows[2].y).toFixed(6), t.size, t.color]);
    assert.deepEqual(row(b), row(a), `RSI line @ ${at}`);
    assert.equal(b.L.rows[2].h, a.L.rows[2].h);
    const sh = ({ c, L }) => shapesIn(c, bandOf(L.rows[2])).map((s) => [s.kind, s.color, s.dashed ?? false, s.pts.length, s.arcs.length]);
    assert.deepEqual(sh(b), sh(a), `RSI shapes @ ${at}`);
    // the state is in that line (its left end), so it is the same too
    assert.ok(row(a).some(([str]) => str === 'PULLBACK TURNED'), at);
  }
});

test('floating window: the volume line repaints only when its values change', async () => {
  let t = 0, m = withFlow(FLOW_CASES.heavy);
  const pip = new VideoPip(() => {}, { source: () => m, now: () => t });
  try {
    await pip.open();
    const before = pip.canvas.ctx.calls.length;
    t += 500;
    m = withFlow(JSON.parse(JSON.stringify(FLOW_CASES.heavy))); // a new object, the same picture
    pip.refresh();
    assert.equal(pip.canvas.ctx.calls.length, before, 'unchanged: not painted again');
    t += 500;
    m = withFlow({ ...FLOW_CASES.heavy, push: [33, 18] });
    pip.refresh();
    assert.ok(pip.canvas.ctx.calls.length > before, 'a force changed: painted');
    assert.ok(pip.canvas.ctx.texts.some((x) => x.str === '3.3'));
  } finally {
    await pip.close();
  }
});

// ---------- the room for the chart: the top line and the lowest line out at the edges, a snug trend line ----------

test('top line: the label, the badge and the time up at the top edge, moved in from the rounded corners (the label to the right, the time to the left); the candles start right under them', () => {
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, 2), radius = (CORNER_CSS * frame.width) / 260, at = aspect.toFixed(2);
    const c = checkDrawing(withFlow(FLOW_CASES.entry, RSI_CASES.entry, { status: 'live', vol: VOLS(2) }), aspect, radius, `top @ ${at}`, frame);
    const L = drawPip(recorder(), withFlow(FLOW_CASES.entry, RSI_CASES.entry, { status: 'live' }), { ...frame, radius });
    const name = c.texts.find((t) => t.str === 'M5'), time = c.texts.find((t) => t.str === '3:42'), word = c.texts.find((t) => t.str === 'LIVE');
    assert.ok(Math.abs(name.y0 - L.edge) < 1e-6 && Math.abs(time.y0 - L.edge) < 1e-6, `${at}: up at the top edge`);
    assert.ok(Math.abs(name.x0 - L.head.x) < 1e-6 && Math.abs(time.x1 - (frame.width - L.head.x)) < 1e-6, `${at}: moved in as far as the corners need`);
    assert.ok(L.head.x > L.pad, `${at}: moved in from the side margin`);
    assert.ok(Math.abs((word.y0 + word.y1) / 2 - (name.y0 + name.y1) / 2) < 1e-6, `${at}: the badge on their line`);
    // the candles from right under the top line
    const rects = c.calls.filter((x) => x[0] === 'rect');
    assert.ok(rects.every(([, , y]) => y >= L.chart.y - 1e-6) && L.chart.y <= name.y1 + 0.1 * 0.7 * L.line + 1e-6 + Math.max(0, L.pad - name.y1), at);
  }
});

test('lowest line: the E / I line down at the bottom edge, moved in from the rounded corners; the lines above it come down with it', () => {
  for (const aspect of SHAPES) {
    const frame = pictureFrame(aspect, 2), radius = (CORNER_CSS * frame.width) / 260, at = aspect.toFixed(2);
    const c = recorder(), L = drawPip(c, withFlow(FLOW_CASES.entry), { ...frame, radius });
    assert.equal(L.smc.y + L.smc.h, frame.height - L.edge, at);
    assert.ok(L.edge < L.pad || radius === 0, `${at}: lower than the side margin would have put it`);
    for (let k = 1; k < L.rows.length; k++) assert.equal(L.rows[k].y + L.rows[k].h, L.rows[k - 1].y, `${at}: touching`);
    // its marks and texts inside its box, which is clear of the corners
    const { marks, pills } = smcShapes(c, L);
    for (const sh of [...marks, ...pills]) {
      assert.ok(sh.x0 >= L.smc.x - 0.5 && sh.x1 <= L.smc.x + L.smc.w + 0.5, at);
      for (const [px, py] of [[sh.x0, sh.y1], [sh.x1, sh.y1]]) assert.ok(clearOfCorners(px, py, frame.width, frame.height, radius), `${at}: a mark cut by a corner`);
    }
  }
});

test('trend line: a whole line high (TREND_H): the answer at its left end, as wide as the RSI reading above it at 16:9, then M1 · M5 · M15, each its label, its chip, three marks, a number behind each and a word inside it, shrunk only to fit', () => {
  // (until the trend engine v2 it was 0.84 of a line high with chips 1.45 lines wide: a number over three bars; its count of
  // timeframes that lean gave its place to the one answer)
  // (and Main's strength, one number of 0.42 of a line, to how sure each of the three is: src/ui/trendTrust.js)
  const q = (side, o = {}) => ({ side, to: 0, phase: side ? 'steady' : 'flat', strength: side ? 86 : 10, up: side > 0 ? 0.74 : 0.1, down: side < 0 ? 0.74 : 0.1, ...o });
  const row = (a, b, c) => ({ t: 1, micro: q(a), middle: q(b), main: q(c) });
  const value = { M1: row(1, 1, 1), M5: row(-1, 1, 1), M15: row(1, -1, 1) };
  assert.equal(TREND_H, 1);
  for (const aspect of SHAPES) {
    const frame = pictureSize(aspect), radius = (CORNER_CSS * frame.width) / 260, at = aspect.toFixed(2);
    const c = checkDrawing(model({ trend: trendOf(value) }), aspect, radius, `trend @ ${at}`, frame);
    const L = pipLayout(frame.width, frame.height, radius, 2, frame.height, [SMC_H, TREND_H]);
    const r = L.rows[1], line = L.line, k = Math.min(1, r.w / (14.9 * line));
    assert.equal(r.h, line, at);
    const T = textsIn(c, r), nums = T.filter((t) => /^\d\d$/.test(t.str)), labels = T.filter((t) => /^M\d+$/.test(t.str)).sort((a, b) => a.x0 - b.x0);
    const chips = shapesIn(c, bandOf(r)).filter((sh) => sh.kind === 'fill' && sh.pts.length === 9).map((sh) => box(sh.pts)).filter((b) => b.y1 - b.y0 > 0.8 * line).sort((a, b) => a.x0 - b.x0);
    assert.equal(chips.length, 4, `${at}: the answer and three chips`);
    assert.ok(Math.abs(chips[0].x0 - r.x) < 1e-6 && Math.abs(chips[3].x1 - (r.x + r.w)) < 1e-6, `${at}: from end to end`);
    assert.ok(Math.abs(chips[0].x1 - chips[0].x0 - 5.45 * line * k) < 1e-6, at);
    const inside = (b) => T.filter((t) => t.x0 >= b.x0 - 1e-6 && t.x1 <= b.x1 + 1e-6).map((t) => t.str);
    assert.deepEqual(inside(chips[0]), ['BULL SIDE ONLY', '74%', 'M5 + M15'], at);
    assert.deepEqual(chips.slice(1).map(inside), ['TREND', 'PULLBACK', 'DEEP PULLBACK'].map((w) => ['74', '74', '74', w]), at);
    assert.deepEqual(labels.map((t) => t.str), ['M1', 'M5', 'M15'], at);
    labels.forEach((t, i) => assert.ok(t.x0 > chips[i].x1 && t.x1 < chips[i + 1].x0, `${at}: ${t.str} before its chip`));
    for (const b of chips) {
      assert.ok(Math.abs(b.y0 - (r.y + 0.04 * line)) < 1e-6 && Math.abs(b.y1 - (r.y + r.h - 0.04 * line)) < 1e-6, `${at}: 0.04 of a line inside the line at the top and the bottom`);
    }
    // three marks a chip, small to large, inside it and over its word
    for (const b of chips.slice(1)) {
      const marks = shapesIn(c, bandOf(r)).filter((sh) => sh.kind === 'fill' && sh.pts.length === 3).map((sh) => box(sh.pts)).filter((x) => x.x0 >= b.x0 && x.x1 <= b.x1).sort((x, y) => x.x0 - y.x0);
      assert.equal(marks.length, 3, at);
      assert.ok(marks.every((x, i) => !i || (x.x1 - x.x0 > marks[i - 1].x1 - marks[i - 1].x0 && x.x0 > marks[i - 1].x1 - 0.08 * line)), `${at}: Micro, Middle, Main`);
    }
    for (const t of nums) assert.ok(t.size < 0.31 * line * k + 0.11 && t.size > 0.24 * line * k, `${at}: ${t.size}`);
    for (const t of labels) assert.ok(Math.abs(t.size - 0.32 * line * k) < 0.11, `${at}: ${t.size}`);
    if (aspect === 16 / 9) assert.ok(nums.every((t) => t.size >= 0.27 * line), 'as easy to read as the word under it');
  }
});
