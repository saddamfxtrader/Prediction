import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The dashboard's chart (src/ui/chartBoard.js): the floating window's picture on the page, under the trading
 * sessions, its chart scrolled back and zoomed as a trading chart (pipDraw's view). Without a view the
 * picture is the floating window's, call for call (mockups/chart-board/tools/pixel-check.mjs compares it pixel
 * for pixel with the code before the view); with one:
 *  - the view stays within its limits (chartView): no wider than the window shows every candle, no narrower
 *    than VIEW_MIN_SLOT, at most VIEW_MAX_ZOOM times the floating window's candles, never past the newest or
 *    the oldest candle;
 *  - the candles shown are exactly those in the window, each at its place and on a price scale that fits them;
 *  - every object on the candles (ranges, structure lines, trendlines) moves and scales with them;
 *  - what is off the window does not set the scale and gets no word; the price line only while on the scale;
 *  - the picture's rules hold at every shape and view (texts inside, none over another, no bad number);
 *  - the touch: one finger drags (every way: up or down too, on purpose or on the chart's own scale), two pinch
 *    around the point between them, the wheel zooms at the pointer, a fling glides and stops, new candles keep
 *    the candles scrolled back to in the window;
 *  - the chart's own price scale (priceView: within its limits): everything on the chart moved up or down, or
 *    stretched or squeezed around the middle, together; the top line, the volatility and the lines under it stay;
 *  - the price column only as wide as a price needs; one finger up on it stretches the scale, down squeezes it
 *    (and nothing else); a double tap fits it again; the button back to the newest candle shows while scrolled
 *    back or on the chart's own scale and takes it there, the scale fitted;
 *  - the candles close together: the gap between two a tenth of what it was, in the floating window too.
 * Run on a fake 2D context that records every call.
 */

function recorder() {
  const calls = [], texts = [], strokes = [], fills = [], bars = [], rects = [];
  let path = [], arcs = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, strokes, fills, bars, rects,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, color: this.fillStyle });
      calls.push(['fillText', String(str), x, y]);
    },
  };
  for (const name of ['closePath', 'save', 'restore', 'clip', 'setTransform', 'clearRect']) ctx[name] = (...a) => { calls.push([name, ...a]); };
  ctx.fillRect = (x, y, w, h) => { bars.push({ x, y, w, h, color: ctx.fillStyle, alpha: ctx.globalAlpha }); calls.push(['fillRect', x, y, w, h, ctx.fillStyle]); };
  ctx.beginPath = () => { path = []; arcs = []; calls.push(['beginPath']); };
  ctx.arc = (x, y, r, a0, a1) => { arcs.push({ x, y, r }); calls.push(['arc', x, y, r, a0, a1]); };
  ctx.moveTo = (x, y) => { path.push([x, y]); calls.push(['moveTo', x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); calls.push(['lineTo', x, y]); };
  ctx.arcTo = (x1, y1, x2, y2, r) => { path.push([x1, y1], [x2, y2]); calls.push(['arcTo', x1, y1, x2, y2, r]); };
  ctx.rect = (x, y, w, h) => { rects.push({ x, y, w, h, color: ctx.fillStyle }); path.push([x, y], [x + w, y + h]); calls.push(['rect', x, y, w, h, ctx.fillStyle]); };
  ctx.fill = () => { fills.push({ color: ctx.fillStyle, pts: path.slice(), arcs: arcs.slice() }); calls.push(['fill', ctx.fillStyle]); };
  ctx.stroke = () => { strokes.push({ color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash.slice(), pts: path.slice(), arcs: arcs.slice() }); calls.push(['stroke', ctx.strokeStyle, ctx.dash.join(',')]); };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); calls.push(['setLineDash', ...a]); };
  return ctx;
}

const { drawPip, chartView, priceView, VIEW_MIN_SLOT, VIEW_MAX_ZOOM, VIEW_MAX_STRETCH, VIEW_KEEP, CANDLE_BODY, COLORS, chartOf, smcOf, statusOf, volOf, lineOf, pipLayout, LEVEL_GUTTER, LEVEL_COLORS,
  scaleStep, SCALE_STEPS, SCALE_SIZE, SCALE_GAP } = await import('../src/ui/pipDraw.js');
const { METER_H } = await import('../src/ui/meterDraw.js');
const { PRICE_LINE } = await import('../src/ui/priceLine.js');
const { RANGE_COLORS } = await import('../src/ui/rangeDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { trendlineHistory, trendlineReading } = await import('../src/analyzers/trendlines.js');
const { offsetIn, backOf, zoomOffset, glide, ChartBoard, boardHeight, boardBase, CHART_SHARE, LIVE_SHOW, DRAG_SLOP, SCALE_DRAG, stretchPrice, shiftPrice } = await import('../src/ui/chartBoard.js');
const { stretchRoom } = await import('../src/ui/stretchDraw.js');

const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const BAD = /undefined|NaN|Infinity|null|\[object/;
const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);
const CANDLE = [COLORS.bull, COLORS.bear, COLORS.na];
const e = 1e-6;

/**
 * The history: 150 candles waving around 100 040 (their wave rises slowly, so every window has its own
 * highest and lowest candle), then a leg up whose swing lows are on one line (as tests/trendlinePip.test.js:
 * the trendline engine reads one STRONG support from it), then the running candle.
 */
function history() {
  const m = [];
  for (let i = 0; i < 150; i++) m.push(99_900 + i * 0.8 + 60 * Math.sin(i / 5) + 25 * Math.sin(i * 1.7));
  for (let i = 0; i < 30; i++) m.push(100_040 + 25 * Math.sin(i * 1.7));
  for (let k = 0; k < 6; k++) for (let j = 0; j < 6; j++) m.push(100_000 + k * 30 + (j <= 3 ? 40 * j : 120 - 30 * (j - 3)));
  return m.map((x, i) => {
    const up = i === 0 || x >= m[i - 1];
    return { t: T0 + i * M5, o: up ? x - 5 : x + 5, h: x + 15, l: x - 15, c: up ? x + 5 : x - 5 };
  });
}
const ALL = history();
const LEG = ALL.slice(150);
const running = { t: ALL.at(-1).t + M5, o: ALL.at(-1).c, h: ALL.at(-1).c + 30, l: ALL.at(-1).c - 10, c: ALL.at(-1).c + 20 };
/** The trendlines read from the leg (b candles back from the newest finished candle, whatever came before it). */
const READING = trendlineReading(trendlineHistory(LEG), running);
const idx = (i) => ALL.length - LEG.length + i; // a candle of the leg in the whole history
const br = (dir, from, t, price) => ({ dir, from: ALL[from].t, t: ALL[t].t, price });
const STRUCT = { bos: 1, choch: 1, bosT: ALL[idx(63)].t, chochT: ALL[idx(57)].t, bosBreak: br(1, idx(51), idx(63), ALL[idx(51)].h), chochBreak: br(1, idx(45), idx(57), ALL[idx(45)].h) };
/** A range over candles i0 .. i0 + n − 1 of the history: running (no breakout), or broken up at candle `out`. */
const rangeOf = (i0, n, out = null) => {
  const own = ALL.slice(i0, i0 + n), hi = Math.max(...own.map((b) => Math.max(b.o, b.c))), lo = Math.min(...own.map((b) => Math.min(b.o, b.c)));
  return { start: own[0].t, end: own.at(-1).t, n, hi, lo, poc: (hi + lo) / 2, pocBin: 8, profile: Array.from({ length: 24 }, (_, k) => (k === 8 ? 1 : 0.3)),
    out: out == null ? null : { dir: 1, t: ALL[out].t, price: hi + 1 } };
};

/** The dashboard's model: the whole history on the chart; objects only when asked (level: null = the engine runs, no level now). */
const model = ({ ranges = [], structure = null, trendlines, level, candles = ALL, run = running } = {}) => {
  const m = { live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }),
    chart: chartOf(candles, run, 'M5', ranges, 222, structure), smc: smcOf(null), vol: volOf(null) };
  if (trendlines !== undefined) m.trendlines = trendlines;
  if (level !== undefined) m.level = level;
  return m;
};
/** A key level as the engine gives it (ATR 48). */
const lv = (price, o = {}) => ({ price, role: price > running.c ? 'RES' : 'SUP', tags: ['PDH', 'EQH'], str: 2, st: 'TESTING', dev: false, d: Math.round(((price - running.c) / 48) * 10) / 10, a: 48, ...o });
/** The most the dashboard's price column may take of the chart's width. */
const pipGutOf = (L) => Math.round(LEVEL_GUTTER * L.chart.w);
/** The key level's label: { box, texts, arrow } (its plate, the texts on it, the arrow of a level off the chart), or null without one. */
function labelOf(c) {
  const own = c.fills.find((f) => f.color === LEVEL_COLORS.tab);
  if (!own) return null;
  const xs = own.pts.map((p) => p[0]), ys = own.pts.map((p) => p[1]), box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const inside = (x, y) => x >= box.x0 - e && x <= box.x1 + e && y >= box.y0 - e && y <= box.y1 + e;
  return { box, inside, texts: c.texts.filter((t) => inside((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2)).map((t) => t.str), arrow: c.fills.find((f) => f.color === LEVEL_COLORS.line && f.pts.length === 3 && f.pts.every(([x, y]) => inside(x, y))) ?? null };
}
/**
 * The dashboard's price column (kept with a view, the scale's place): as wide as its widest price (its digits as
 * zeros) at the scale's size needs, with the recorder's widths (0.6 × size a character, the size as the font has
 * it), and 8 px; never wider than LEVEL_GUTTER of the chart. BTC's prices here: 7 characters (100,040).
 */
const gutOf = (L, chars = 7) => Math.min(pipGutOf(L), Math.ceil((chars * 0.6 * Number((SCALE_SIZE * L.line).toFixed(1))) / 0.98) + 8);
/** The candles' right edge on the dashboard: left of its price column. */
const rightOf = (L) => L.chart.x + L.chart.w - gutOf(L);

/** True when the point is inside the picture, 2 px clear of the window's rounded corners (radius R). */
function clearOfCorners(px, py, W, H, R) {
  const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
  if (cx === px || cy === py) return true;
  return Math.hypot(px - cx, py - cy) <= R - 2 + 1e-6;
}
/** Draws the model with a view in the picture of a shape and checks what holds for every picture (as tests/levelPip.test.js). */
function render(m, view, aspect = 16 / 9, radius = 80) {
  const { width, height } = pictureSize(aspect);
  const c = recorder();
  const L = drawPip(c, m, { width, height, radius, base: height, view });
  const at = `${aspect.toFixed(2)} ${JSON.stringify(view)}`;
  for (const t of c.texts) {
    assert.doesNotMatch(t.str, BAD, `${at}: ${t.str}`);
    assert.ok(t.x0 >= L.pad - 0.5 && t.x1 <= width - L.pad + 0.5, `${at}: "${t.str}" off the sides`);
    assert.ok(t.y0 >= L.edge - 0.5 && t.y1 <= height - L.edge + 0.5, `${at}: "${t.str}" off the top / bottom`);
    for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) assert.ok(clearOfCorners(px, py, width, height, radius), `${at}: "${t.str}" cut by a corner`);
    assert.ok(t.size >= 8, `${at}: "${t.str}" is ${t.size.toFixed(1)} px`);
  }
  for (let i = 0; i < c.texts.length; i++) for (let j = i + 1; j < c.texts.length; j++) {
    const a = c.texts[i], b = c.texts[j];
    assert.ok(!(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5), `${at}: "${a.str}" overlaps "${b.str}"`);
  }
  for (const [name, ...args] of c.calls) for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${at}: ${name} got ${x}`);
  // every save has its restore (the view's clip is undone)
  assert.equal(c.calls.filter((x) => x[0] === 'save').length, c.calls.filter((x) => x[0] === 'restore').length, `${at}: save / restore`);
  return { c, L, width, height };
}

/** The x of candle j (of the model's candles, running included) as the view places it: the newest at the right edge, moved right by the offset. */
const midOf = (L, j) => L.view.x1 - (L.view.n - 1 - j) * L.view.slot - L.view.slot / 2 + L.view.offset * L.view.slot;
/** The candles' bodies drawn (the clip's rect and the wicks left out): { x: middle, y, h, color }. */
const bodiesOf = (c, slot) => {
  const body = Math.max(1, slot * CANDLE_BODY);
  return c.rects.filter((r) => CANDLE.includes(r.color) && Math.abs(r.w - body) < e).map((r) => ({ x: r.x + r.w / 2, y: r.y, h: r.h, color: r.color }));
};
const colorOf = (b) => COLORS[b.c > b.o ? 'bull' : b.c < b.o ? 'bear' : 'na'];
const VIEWS = (slot0) => [
  { offset: 0 }, { offset: 1 }, { offset: 7.5 }, { offset: 40 }, { offset: 1e9 },
  { offset: 0, slot: slot0 * 3 }, { offset: 12.25, slot: slot0 * VIEW_MAX_ZOOM }, { offset: 0, slot: 1 }, { offset: 30, slot: slot0 * 0.5 },
];
const slot0Of = (L) => Math.max(5, 0.4 * L.line);

// ---------- the view's limits ----------

test('chartView: the default is the floating window\'s candles at the newest; the slot and the offset stay within their limits', () => {
  // 1000 candles in a window 1000 px wide, the default slot 10
  let V = chartView({}, 1000, 1000, 10);
  assert.deepEqual(V, { slot: 10, offset: 0, minSlot: 2, maxSlot: 10 * VIEW_MAX_ZOOM, maxOffset: 900, price: null });
  // its own price scale (stretched, squeezed, moved up or down): kept as it is (its limits need the candles' prices:
  // priceView, as the chart is drawn); a bad one is none (the scale fits); nothing else changes
  for (const [price, want] of [[{ hi: 101_000, lo: 99_000 }, { hi: 101_000, lo: 99_000 }], [{ hi: 5, lo: -5 }, { hi: 5, lo: -5 }], [null, null], [undefined, null],
    [{ hi: 1, lo: 1 }, null], [{ hi: 1, lo: 2 }, null], [{ hi: NaN, lo: 0 }, null], [{ hi: Infinity, lo: 0 }, null], [{ hi: '9', lo: 0 }, null], ['x', null]]) {
    const M = chartView({ price, offset: 30, slot: 12 }, 1000, 1000, 10);
    assert.deepEqual([M.price, M.offset, M.slot], [want, 30, 12], JSON.stringify(price));
  }
  // zoomed out to the end: VIEW_MIN_SLOT (here every candle would need 1 px: narrower than the least slot)
  V = chartView({ slot: 0.1 }, 1000, 1000, 10);
  assert.equal(V.slot, VIEW_MIN_SLOT);
  assert.equal(V.maxOffset, 1000 - 1000 / VIEW_MIN_SLOT);
  // fewer candles: zoomed out no further than every candle in the window
  V = chartView({ slot: 0.1 }, 200, 1000, 10);
  assert.equal(V.slot, 5);
  assert.equal(V.maxOffset, 0);
  // fewer candles than the default fills: no zooming out at all, and no scrolling
  V = chartView({ slot: 1, offset: 50 }, 40, 1000, 10);
  assert.deepEqual([V.slot, V.offset, V.minSlot, V.maxOffset], [10, 0, 10, 0]);
  // zoomed in to the end: VIEW_MAX_ZOOM times the default
  assert.equal(chartView({ slot: 999 }, 1000, 1000, 10).slot, 10 * VIEW_MAX_ZOOM);
  // never past the newest candle (a negative offset) nor the oldest one
  assert.equal(chartView({ offset: -5 }, 1000, 1000, 10).offset, 0);
  assert.equal(chartView({ offset: 5000 }, 1000, 1000, 10).offset, 900);
  assert.equal(chartView({ offset: 5000, slot: 20 }, 1000, 1000, 10).offset, 950);
  // anything else is the default
  for (const bad of [null, undefined, { slot: NaN, offset: Infinity }, { slot: -3, offset: 'x' }, { slot: 0 }]) {
    const D = chartView(bad, 1000, 1000, 10);
    assert.deepEqual([D.slot, D.offset], [10, 0], JSON.stringify(bad));
  }
  // no candles: nothing to scroll
  assert.deepEqual([chartView({ offset: 3 }, 0, 1000, 10).offset, chartView({}, 0, 1000, 10).maxOffset], [0, 0]);
});

// ---------- the drawing with a view ----------

test('the candles stand close together, in the floating window and on the dashboard: the gap between two a tenth of what it was (0.034 of a slot, not 0.34), their wicks as thin as ever', () => {
  assert.equal(CANDLE_BODY, 0.966);
  for (const aspect of SHAPES) {
    const slot0 = slot0Of(render(model(), {}, aspect).L);
    for (const view of [undefined, { offset: 0 }, { offset: 9, slot: slot0 * 2.5 }, { offset: 3, slot: slot0 * 0.6 }]) {
      const { c, L } = render(model(), view, aspect), slot = L.view?.slot ?? slot0, at = `${aspect.toFixed(2)} ${JSON.stringify(view)}`;
      const body = Math.max(1, slot * 0.966), wick = Math.max(1, Math.max(1, slot * 0.66) / 4);
      const bodies = c.rects.filter((r) => CANDLE.includes(r.color) && Math.abs(r.w - body) < e).sort((a, b) => a.x - b.x);
      const wicks = c.rects.filter((r) => CANDLE.includes(r.color) && Math.abs(r.w - wick) < e);
      assert.ok(bodies.length >= 10 && wicks.length === bodies.length, `${at}: ${bodies.length} bodies, ${wicks.length} wicks`);
      for (let i = 1; i < bodies.length; i++) {
        const gap = bodies[i].x - (bodies[i - 1].x + bodies[i - 1].w);
        assert.ok(Math.abs(gap - (slot - body)) < 1e-6 && Math.abs(gap - 0.1 * 0.34 * slot) < 1e-6 * slot, `${at}: the gap ${gap.toFixed(3)} px of a ${slot.toFixed(2)} px slot`);
      }
    }
  }
});


test('without a view the picture has no view (the floating window\'s, as ever); at the newest with the default slot the same candles, as far apart, moved left by the price scale\'s column, which the floating window does not have', () => {
  for (const aspect of SHAPES) {
    // (the level engine running, as on the page)
    const plain = render(model({ candles: ALL.slice(-60), level: null }), undefined, aspect);
    assert.equal(plain.L.view, undefined);
    const viewed = render(model({ level: null }), {}, aspect);
    assert.equal(viewed.L.view.x1, rightOf(viewed.L));
    const a = bodiesOf(plain.c, slot0Of(plain.L)), b = bodiesOf(viewed.c, viewed.L.view.slot);
    assert.equal(viewed.L.view.slot, slot0Of(viewed.L));
    // the floating window's newest candle stands at the chart's right edge, the dashboard's at the price scale's column
    const gut = gutOf(viewed.L), at = aspect.toFixed(2), right = Math.max(...a.map((x) => x.x)) + slot0Of(plain.L) / 2;
    assert.ok(Math.abs(right - (plain.L.chart.x + plain.L.chart.w)) < 1e-6, `${at}: no column in the floating window`);
    assert.equal(viewed.L.view.x1, plain.L.chart.x + plain.L.chart.w - gut, `${at}: the dashboard's column`);
    for (const x of a) if (x.x - gut > viewed.L.chart.x) assert.ok(b.some((y) => Math.abs(y.x - (x.x - gut)) < 1e-6), `${at}: a candle of the floating window at ${x.x} is ${gut} px left of it`);
    assert.ok(a.length >= b.length - 1 && a.length - b.length <= Math.ceil(gut / viewed.L.view.slot) + 1, `${at}: ${a.length} → ${b.length} candles`);
    assert.deepEqual(plain.L.chart, viewed.L.chart, 'the same chart box');
  }
});

test('the dashboard\'s price column is only as wide as a price needs: well under LEVEL_GUTTER of the chart on a phone, and the same while the price moves', () => {
  // a phone's board (Pixel 7: 412 × 568 CSS px at 2.625): the column a third narrower or more
  for (const [w, h] of [[1082, 1491], [800, 1100], [1170, 1600], [2000, 1000], [1280, 720]]) {
    const at = `${w}×${h}`;
    const draw = (m) => { const c = recorder(); return drawPip(c, m, { width: w, height: h, radius: 20, base: h, view: {} }); };
    const L = draw(model({ level: null }));
    const gut = L.chart.x + L.chart.w - L.view.x1;
    assert.equal(gut, gutOf(L), at);
    // (the recorder's characters are wide, 0.6 of the size each: a phone's font, narrower, gives more)
    assert.ok(gut <= 0.85 * pipGutOf(L), `${at}: ${pipGutOf(L)} → ${gut} px`);
    // the key level's price, a price of other digits, a level there or not: the same column (the candles do not shift)
    for (const m of [model({ level: lv(100_111) }), model({ level: lv(99_990) }), model({ level: null, run: { ...running, c: 101_888 } }), model()]) {
      const M = draw(m);
      assert.equal(M.chart.x + M.chart.w - M.view.x1, gut, `${at}: the column keeps its width`);
    }
  }
  // the floating window (no view): no column, with a key level or without
  for (const level of [null, lv(100_111)]) {
    const { c, L } = render(model({ candles: ALL.slice(-60), level }), undefined, 1), slot = slot0Of(L);
    assert.equal(L.view, undefined);
    assert.ok(Math.abs(Math.max(...bodiesOf(c, slot).map((x) => x.x)) + slot / 2 - (L.chart.x + L.chart.w)) < 1e-6, 'its newest candle at the right edge');
  }
});

test('the candles shown are exactly those in the window, each at its place, in its colour, on a scale that fits them', () => {
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    const slot0 = slot0Of(render(model(), {}, aspect).L);
    for (const view of VIEWS(slot0)) {
      const { c, L } = render(model(), view, aspect);
      const V = L.view, all = model().chart.candles, A = { x: L.chart.x, y: L.chart.y, h: L.chart.h };
      // the candles end left of the price column (kept with a view for the price scale, even with no level engine)
      assert.deepEqual([V.x0, V.x1, V.n, V.slot0], [L.chart.x, rightOf(L), all.length, slot0]);
      const want = chartView(view, all.length, V.x1 - V.x0, slot0);
      assert.deepEqual([V.slot, V.offset], [want.slot, want.offset]);
      // which candles: every one whose slot reaches into the window, no other
      const shown = all.map((b, j) => ({ b, j, x: midOf(L, j) })).filter(({ x }) => x + V.slot / 2 > V.x0 + e && x - V.slot / 2 < V.x1 - e);
      const bodies = bodiesOf(c, V.slot);
      assert.ok(Math.abs(bodies.length - shown.length) <= 1, `${JSON.stringify(view)}: ${bodies.length} drawn, ${shown.length} in the window`);
      // the scale: the highest and lowest of the candles shown at the window's top and bottom
      const jOf = (d) => all.length - 1 - Math.round((V.x1 + V.offset * V.slot - V.slot / 2 - d.x) / V.slot); // midOf backwards
      const list = bodies.map((d) => all[jOf(d)]);
      const hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l));
      const py = (p) => A.y + ((hi - p) / (hi - lo)) * A.h;
      for (const [k, d] of bodies.entries()) {
        const j = all.indexOf(list[k]), b = all[j];
        assert.ok(Math.abs(d.x - midOf(L, j)) < e, 'at its place');
        assert.equal(d.color, colorOf(b), 'in its colour');
        assert.ok(Math.abs(d.y - py(Math.max(b.o, b.c))) < 1e-6, `${JSON.stringify(view)}: candle ${j} on the scale`);
        assert.ok(d.x + V.slot / 2 > V.x0 - e && d.x - V.slot / 2 < V.x1 + e, 'in the window');
      }
      for (const { j } of shown) assert.ok(list.includes(all[j]), `${JSON.stringify(view)}: candle ${j} drawn`);
      // what lies on the candles is clipped to the window: no candle drawn beyond it shows
      const clips = c.calls.map((x, i) => [x, i]).filter(([x]) => x[0] === 'clip').map(([, i]) => c.calls[i - 1]);
      assert.ok(clips.some((r) => r[0] === 'rect' && Math.abs(r[1] - V.x0) < e && Math.abs(r[1] + r[3] - V.x1) < e && Math.abs(r[2] - A.y) < e && Math.abs(r[4] - A.h) < e), 'clipped to the window');
    }
  }
});

test('every object on the candles moves and scales with them: the ranges, the structure lines, the trendlines', () => {
  const m = model({ ranges: [rangeOf(idx(20), 14), rangeOf(idx(2), 10, idx(14))], structure: STRUCT, trendlines: READING });
  assert.ok(READING?.lines?.length, 'the trendline engine reads a line from the leg');
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    const slot0 = slot0Of(render(m, {}, aspect).L);
    let seen = 0;
    for (const view of [{ offset: 0 }, { offset: 3 }, { offset: 10.5 }, { offset: 4, slot: slot0 * 2.5 }, { offset: 0, slot: slot0 * 0.6 }, { offset: 60, slot: slot0 * 0.4 }]) {
      const { c, L } = render(m, view, aspect);
      const V = L.view, all = m.chart.candles, at = `${aspect.toFixed(2)} ${JSON.stringify(view)}`;
      const x = (j) => midOf(L, j), clamp = (v) => Math.max(V.x0, v);
      // the running range: its room from its first candle (or the window's left edge) to the newest candle's right edge, its outline and its POC on to there
      const ends = (pts) => { const xs = pts.map(([px]) => px); return [Math.min(...xs), Math.max(...xs)]; }, wide = L.line * 0.2;
      const rangeAt = (C, a, b, what) => {
        assert.ok(c.fills.some((f) => f.color === C.fill && Math.abs(ends(f.pts)[0] - a) < e && Math.abs(ends(f.pts)[1] - b) < e), `${at}: ${what}`);
        for (const ink of [C.edge, C.poc]) assert.ok(c.strokes.some((s) => s.color === ink && ends(s.pts)[0] >= a - e && ends(s.pts)[0] < Math.min(a + wide, b + e) && Math.abs(ends(s.pts)[1] - b) < e), `${at}: ${what}: ${ink}`);
      };
      const run = rangeOf(idx(20), 14), broken = rangeOf(idx(2), 10, idx(14));
      const edge = V.x1 + V.offset * V.slot;
      const runX0 = clamp(x(all.findIndex((b) => b.t === run.start)) - V.slot / 2);
      rangeAt(RANGE_COLORS.run, runX0, edge, 'the running range');
      // the broken range: to its breakout candle's middle
      const brX0 = clamp(x(all.findIndex((b) => b.t === broken.start)) - V.slot / 2), brX1 = x(idx(14));
      if (brX1 > brX0) rangeAt({ ...RANGE_COLORS.out, fill: RANGE_COLORS.out.up, edge: RANGE_COLORS.last.white }, brX0, brX1, 'the broken range');
      // the structure lines: from the swing's candle to the breaking candle
      for (const [from, to] of [[idx(51), idx(63)], [idx(45), idx(57)]]) {
        const x0 = x(from), x1 = x(to);
        assert.ok(c.bars.some((b) => [COLORS.bull, COLORS.na].includes(b.color) && Math.abs(b.x - x0) < e && Math.abs(b.x + b.w - x1) < e), `${at}: the structure line ${from} → ${to}`);
      }
      // the trendline: its stroke starts at its first candle and runs to the newest candle's right edge; its touches' dots on their candles
      const iLast = all.length - 2, line = READING.lines[0];
      const trend = c.strokes.filter((s) => /^rgba\((62,224,207|127,158,155),/.test(s.color));
      assert.ok(trend.some((s) => Math.abs(s.pts[0][0] - x(iLast - line.b0)) < e && Math.abs(s.pts[1][0] - edge) < e), `${at}: the trendline`);
      const dots = c.fills.filter((f) => f.arcs.length).map((f) => f.arcs[0].x);
      for (const b of line.touches) {
        const tx = x(iLast - b);
        if (tx < V.x0 || tx > V.x1) continue;
        seen++;
        assert.ok(dots.some((d) => Math.abs(d - tx) < e), `${at}: the touch ${b} candles back`);
      }
    }
    assert.ok(seen > 0, 'touches were checked');
  }
});

test('what is off the window does not set the scale and gets no word; the price line only while the price is on the scale', () => {
  const m = model({ structure: STRUCT });
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    const slot0 = slot0Of(render(m, {}, aspect).L);
    // at the newest: the CHoCH / BOS words and the price line
    let { c, L } = render(m, {}, aspect);
    const words = (cc) => cc.texts.filter((t) => /CHoCH|BOS/.test(t.str));
    const priceLine = (cc, LL) => cc.bars.filter((b) => b.color === PRICE_LINE.color && Math.abs(b.x - LL.chart.x) < e && Math.abs(b.w - LL.chart.w) < e);
    assert.ok(words(c).length >= 1, 'the words at the newest');
    assert.equal(priceLine(c, L).length, 1, 'the price line at the newest');
    // scrolled back past the leg (the structure lines and the running candle are off to the right): no word, the scale is the candles'
    const back = 70 + Math.ceil((L.chart.w) / slot0);
    ({ c, L } = render(m, { offset: back }, aspect));
    assert.equal(words(c).length, 0, `${aspect.toFixed(2)}: no word for a line off the window`);
    const all = m.chart.candles, bodies = bodiesOf(c, L.view.slot);
    const list = all.filter((b, j) => { const x = midOf(L, j); return x + L.view.slot / 2 > L.view.x0 + e && x - L.view.slot / 2 < L.view.x1 - e; });
    const hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l));
    const wicks = c.rects.filter((r) => CANDLE.includes(r.color) && r.w < Math.max(1, L.view.slot * CANDLE_BODY) - e);
    assert.ok(Math.abs(Math.min(...wicks.map((r) => r.y)) - L.chart.y) < 1e-6, 'the highest wick at the top');
    assert.ok(Math.abs(Math.max(...wicks.map((r) => r.y + r.h)) - (L.chart.y + L.chart.h)) < 1e-6, 'the lowest wick at the bottom');
    assert.ok(bodies.length > 0 && hi > lo);
    // the price now is above these candles (the leg rose): off the scale, no line
    assert.ok(running.c > hi, 'the price now is above the candles scrolled back to');
    assert.equal(priceLine(c, L).length, 0, `${aspect.toFixed(2)}: no price line off the scale`);
  }
});

test('every shape, every view (newest, scrolled, the oldest, zoomed in and out to the ends), with every object: the picture\'s rules hold', () => {
  const m = model({ ranges: [rangeOf(idx(20), 14), rangeOf(idx(2), 10, idx(14))], structure: STRUCT, trendlines: READING });
  m.level = { price: running.c + 40, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 48 };
  for (const aspect of SHAPES) {
    const slot0 = slot0Of(render(m, {}, aspect).L);
    for (const view of VIEWS(slot0)) {
      const { L } = render(m, view, aspect);
      // the price column is kept out of the window: the candles end left of it
      assert.ok(L.view.x1 < L.chart.x + L.chart.w, 'the price scale\'s column right of the candles');
    }
    // the dimmed picture (data not live)
    render({ ...m, live: false, status: statusOf({ connection: 'live', session: true, synced: true, stale: true }) }, { offset: 9 }, aspect);
  }
  // no candles yet: no data, the view as it can be
  const none = render(model({ candles: [], run: null }), { offset: 4, slot: 30 });
  assert.equal(none.L.view.offset, 0);
  assert.ok(none.c.texts.some((t) => t.str === 'no data yet'));
});

// ---------- the chart moved up or down (its price scale dragged) ----------

const FULL = () => model({ ranges: [rangeOf(idx(20), 14), rangeOf(idx(2), 10, idx(14))], structure: STRUCT, trendlines: READING, level: lv(running.c + 30) });
/** The price scale as its labels show it (the key level may widen it beyond the candles): py, or null with fewer than 2 labels. */
const labelScale = (c, L) => {
  const ls = scaleLabels(c).filter((x) => x.t.x0 >= rightOf(L) - 1e-6);
  if (ls.length < 2) return null;
  const [a, b] = [ls[0], ls.at(-1)], k = (b.y - a.y) / (b.value - a.value);
  return (p) => a.y + (p - a.value) * k;
};
/** A text as a plain record (to compare pictures). */
const plainText = (t) => `${t.str}|${t.x0.toFixed(6)}|${t.y0.toFixed(6)}|${t.size}|${t.color}`;
/** The texts that are no price's: those over and under the chart's box, and the volatility's row in it (VOL and what follows it). */
const fixedOf = (c, L) => {
  const A = L.chart, vol = c.texts.find((t) => t.str === 'VOL');
  assert.ok(vol && Math.abs(vol.x0 - A.x) < e && vol.y0 >= A.y - e && vol.y1 < A.y + 0.4 * L.line, 'the volatility at the top left');
  return c.texts.filter((t) => { const y = (t.y0 + t.y1) / 2; return y < A.y || y > A.y + A.h || t === vol || (Math.abs(y - (vol.y0 + vol.y1) / 2) < 1e-6 && t.str === '--'); }).map(plainText).sort();
};
/** The chart's own price scale: the fitted one of a drawn view moved down by `lift` of the chart's height (up when negative). */
const moved = (V, lift) => { const s = V.fit.hi - V.fit.lo; return { hi: V.fit.hi + lift * s, lo: V.fit.lo + lift * s }; };
/** The chart's own price scale: the fitted one of a drawn view, its span times k around its middle (k < 1 stretched: taller; k > 1 squeezed). */
const stretched = (V, k) => { const m = (V.fit.hi + V.fit.lo) / 2, h = ((V.fit.hi - V.fit.lo) / 2) * k; return { hi: m + h, lo: m - h }; };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const nearPrice = (a, b, tol) => Boolean(a && b) && near(a.hi, b.hi, tol) && near(a.lo, b.lo, tol);

test('priceView: the chart\'s own price scale within its limits: at most VIEW_MAX_STRETCH times stretched or squeezed, moved up or down until VIEW_KEEP is left on the candles; unchanged within them', () => {
  const fit = { hi: 100_200, lo: 100_000 }; // the candles' span: 200
  for (const p of [{ hi: 100_200, lo: 100_000 }, { hi: 100_300, lo: 100_100 }, { hi: 100_150, lo: 100_050 }, { hi: 100_600, lo: 99_600 }, { hi: 100_110, lo: 100_090 }]) {
    assert.deepEqual(priceView(p, fit), p, JSON.stringify(p));
  }
  // none, or a bad one: none (the scale fits); no candles' span: as it is
  for (const bad of [null, undefined, {}, { hi: 1, lo: 1 }, { hi: 1, lo: 2 }, { hi: NaN, lo: 0 }, { hi: Infinity, lo: 0 }]) assert.equal(priceView(bad, fit), null);
  assert.deepEqual(priceView({ hi: 5, lo: 1 }, null), { hi: 5, lo: 1 });
  const at = (p, want) => assert.ok(nearPrice(priceView(p, fit), want, 1e-12), `${JSON.stringify(p)} → ${JSON.stringify(priceView(p, fit))}`);
  assert.equal(VIEW_MAX_STRETCH, 10);
  assert.equal(VIEW_KEEP, 0.2);
  at({ hi: 100_101, lo: 100_099 }, { hi: 100_110, lo: 100_090 }); // stretched too far: a tenth of the span, around its middle
  at({ hi: 110_100, lo: 90_100 }, { hi: 101_100, lo: 99_100 }); // squeezed too far: ten times the span
  at({ hi: 100_700, lo: 100_500 }, { hi: 100_360, lo: 100_160 }); // moved down too far: 40 of the candles' 200 still in the window
  at({ hi: 99_000, lo: 98_800 }, { hi: 100_040, lo: 99_840 }); // up too far
  at({ hi: 100_500, lo: 100_450 }, { hi: 100_240, lo: 100_190 }); // stretched (50): a fifth of the window still on the candles
  at({ hi: 102_000, lo: 101_000 }, { hi: 101_160, lo: 100_160 }); // squeezed (1000): a fifth of the candles' span still in the window
});

test('the price scale stretched or squeezed: everything on the chart taller or shorter by the same factor around the chart\'s middle, the scale\'s labels at their prices; the candles\' times, the top line, the volatility and the lines under the chart stay', () => {
  const m = FULL();
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    const L0 = render(m, {}, aspect).L;
    for (const base of [{ offset: 0 }, { offset: 3, slot: slot0Of(L0) * 1.5 }]) {
      const flat = render(m, base, aspect), fy = labelScale(flat.c, flat.L);
      for (const k of [0.25, 0.6, 1.7, 4]) {
        const price = stretched(flat.L.view, k), at = `${aspect.toFixed(2)} ${JSON.stringify(base)} ×${k}`;
        const { c, L } = render(m, { ...base, price }, aspect), A = L.chart, ym = A.y + A.h / 2, to = (y) => ym + (y - ym) / k;
        assert.deepEqual([L.view.price, L.view.fit, L.view.offset, L.view.slot], [price, flat.L.view.fit, flat.L.view.offset, flat.L.view.slot], `${at}: its own scale, nothing else`);
        // the candles: the same ones at the same x, their heights over k, around the middle
        const a = bodiesOf(flat.c, L.view.slot), b = bodiesOf(c, L.view.slot);
        assert.equal(b.length, a.length, `${at}: the same candles`);
        a.forEach((x, i) => {
          assert.ok(Math.abs(b[i].x - x.x) < e, `${at}: candle ${i} at its time`);
          if (x.h / k > 1 && x.h > 1) assert.ok(Math.abs(b[i].y - to(x.y)) < 1e-6 && Math.abs(b[i].h - x.h / k) < 1e-6, `${at}: candle ${i} ×${1 / k} around the middle`);
        });
        // the scale: every label at its price on the stretched scale
        const labels = scaleLabels(c).filter((x) => x.t.x0 >= rightOf(L) - 1e-6);
        assert.ok(labels.length >= 1, `${at}: the scale`);
        for (const { value, y } of labels) assert.ok(Math.abs(y - to(fy(value))) < 1e-6, `${at}: ${value} at its price`);
        // the labels as far apart as ever: stretched, a finer step of prices (fewer prices on the chart); squeezed, a coarser one
        const stepOf = (ls) => Math.min(...ls.slice(1).map((x, i) => Math.abs(x.value - ls[i].value)));
        const step = stepOf(scaleLabels(c)), step0 = stepOf(scaleLabels(flat.c));
        assert.ok(k < 1 ? step <= step0 : step >= step0, `${at}: the step ${step0} → ${step}`);
        // the top line, the volatility at the chart's top left, the lines under the chart: the same texts at the same places
        assert.deepEqual(fixedOf(c, L), fixedOf(flat.c, L), `${at}: what is not on the chart stays`);
      }
    }
  }
});

test('the chart moved up or down (its own price scale): everything on it (candles, ranges, structure lines, trendlines, the key level, the price line, the scale) moves by the same px; the top line, the volatility and the lines under the chart stay; nothing else changes', () => {
  const m = FULL();
  for (const aspect of [16 / 9, 1, 1 / 2.39]) {
    const L0 = render(m, {}, aspect).L;
    for (const base of [{ offset: 0 }, { offset: 3, slot: slot0Of(L0) * 1.5 }]) {
      const flat = render(m, base, aspect);
      const fy = labelScale(flat.c, flat.L); // (the key level on the scale: it may reach beyond the candles)
      for (const lift of [0.04, -0.06, 0.3, -0.5]) {
        const price = moved(flat.L.view, lift);
        const { c, L } = render(m, { ...base, price }, aspect), at = `${aspect.toFixed(2)} ${JSON.stringify(base)} ${lift}`;
        const A = L.chart, dy = lift * A.h, inBox = (y) => y >= A.y - e && y <= A.y + A.h + e;
        assert.deepEqual([L.view.price, L.view.fit, L.view.offset, L.view.slot, L.view.x1], [price, flat.L.view.fit, flat.L.view.offset, flat.L.view.slot, flat.L.view.x1], `${at}: only the vertical position`);
        assert.deepEqual(L.chart, flat.L.chart, `${at}: the same chart box`);
        // the candles: the same ones at the same x, dy lower (or higher)
        const a = bodiesOf(flat.c, L.view.slot), b = bodiesOf(c, L.view.slot);
        assert.equal(b.length, a.length, `${at}: the same candles`);
        a.forEach((x, i) => assert.ok(Math.abs(b[i].x - x.x) < e && Math.abs(b[i].y - (x.y + dy)) < 1e-6 && Math.abs(b[i].h - x.h) < 1e-6, `${at}: candle ${i} moved by ${dy}`));
        // every bar on the chart (wicks, the ranges' profiles, the structure lines, the price line) and every line
        // (trendlines, the ranges' outlines and POC lines, the key level's line): there dy lower, while still on the chart
        const tab0 = labelOf(flat.c), tab = labelOf(c);
        for (const x of flat.c.bars) {
          if (!inBox(x.y) || !inBox(x.y + dy) || x.x < A.x || x.x + x.w > A.x + A.w + e || x.y + x.h > A.y + A.h) continue;
          const near = x.color === PRICE_LINE.color && Math.abs(x.w - A.w) < e ? 1 : 1e-6; // (the line at the price now stands on whole pixels, the nearest: tests/candlesOnTop.test.js)
          assert.ok(c.bars.some((y) => y.color === x.color && Math.abs(y.x - x.x) < e && Math.abs(y.w - x.w) < e && Math.abs(y.h - x.h) < e && Math.abs(y.y - (x.y + dy)) < near + 1e-6), `${at}: the ${x.color} bar at ${x.y.toFixed(1)} moved`);
        }
        for (const s of flat.c.strokes) {
          if (s.pts.length < 2 || !s.pts.every(([px, qy]) => px >= A.x - e && px <= A.x + A.w + e && inBox(qy) && inBox(qy + dy))) continue;
          if (s.pts.every(([px, qy]) => tab0.inside(px, qy))) continue; // the key level's label: its own check below
          assert.ok(c.strokes.some((t) => t.color === s.color && t.pts.length === s.pts.length && t.pts.every(([px, qy], k) => Math.abs(px - s.pts[k][0]) < e && Math.abs(qy - (s.pts[k][1] + dy)) < 1e-6)), `${at}: the ${s.color} line moved`);
        }
        // the top line, the volatility at the chart's top left, the lines under the chart: the same texts at the same places
        assert.deepEqual(fixedOf(c, L), fixedOf(flat.c, L), `${at}: what is not on the chart stays`);
        // the price scale: its labels at their prices, moved with everything else
        const labels = scaleLabels(c).filter((x) => x.t.x0 >= rightOf(L) - 1e-6);
        assert.ok(labels.length >= 1, `${at}: the scale`);
        for (const { value, y } of labels) assert.ok(Math.abs(y - (fy(value) + dy)) < 1e-6, `${at}: ${value} at its price`);
        // the key level's label: on its line while the line is on the chart; moved off it, at that edge with an arrow
        // the way to it, never as if it were there; the same words either way, and none of the level's in the column
        const lvY = fy(m.level.price) + dy;
        assert.deepEqual(tab.texts.slice(1), ['TESTING', Math.round(m.level.price).toLocaleString('en-US'), `${Math.abs(m.level.d).toFixed(1)} ATR`], at);
        assert.ok(['PDH·EQH', 'PDH'].includes(tab.texts[0]) && (aspect < 1 || tab.texts[0] === 'PDH·EQH'), `${at}: ${tab.texts[0]} (the second name goes where the chart is narrow)`);
        assert.ok(!c.texts.some((t) => t.x0 >= rightOf(L) - 1e-6 && t.color !== COLORS.muted && inBox((t.y0 + t.y1) / 2)), `${at}: only the scale in the column`);
        if (lvY >= A.y && lvY <= A.y + A.h) {
          assert.equal(tab.arrow, null, `${at}: the level on the chart`);
          assert.ok(lvY <= tab.box.y1 + 1e-6 && (lvY >= tab.box.y0 - 1e-6 || tab.box.y0 < A.y + 1.5 * L.line), `${at}: the label on its line, or under the rows at the top right below it`);
        } else {
          assert.ok(tab.arrow, `${at}: the level moved off the chart: an arrow`);
          assert.equal(tab.arrow.pts[0][1] < tab.arrow.pts[1][1], lvY < A.y, `${at}: the way to it`);
          assert.ok(lvY < A.y ? tab.box.y0 < A.y + 1.5 * L.line : Math.abs(tab.box.y1 - (A.y + A.h)) < 1e-6, `${at}: at that edge`);
        }
        // what may leave the chart's box is cut off at it: the candles (and what lies on them) and the key level's line
        const clips = c.calls.map((x, i) => [x, i]).filter(([x]) => x[0] === 'clip').map(([, i]) => c.calls[i - 1]);
        assert.ok(clips.some((r) => r[0] === 'rect' && Math.abs(r[2] - A.y) < e && Math.abs(r[4] - A.h) < e && Math.abs(r[1] - A.x) < e && Math.abs(r[3] - A.w) < e), `${at}: the key level's line clipped to the chart`);
      }
    }
  }
});

test('the chart moved up or down (its own price scale): the scale shows the prices now in the chart, every round one; a structure line moved off the chart gets no word; the picture\'s rules hold at every shape, every way and as far as it goes', () => {
  for (const aspect of SHAPES) {
    const slot0 = slot0Of(render(model(), {}, aspect).L);
    for (const base of [{ offset: 0 }, { offset: 12 }, { offset: 4, slot: slot0 * 3 }, { offset: 30, slot: slot0 * 0.5 }]) {
      const flat = render(model(), base, aspect);
      const S = candleScale(flat.c, flat.L, model().chart.candles);
      for (const [ask, lift] of [[-5, -(1 - VIEW_KEEP)], [-0.75, -0.75], [-0.5, -0.5], [-0.2, -0.2], [0.15, 0.15], [0.45, 0.45], [0.75, 0.75], [5, 1 - VIEW_KEEP]]) {
        // the plain chart: every round price whose label fits on the chart, none by the price line
        // (moved farther than it goes: as far as it goes, VIEW_KEEP of the chart still on the candles)
        const { c, L } = render(model(), { ...base, price: moved(flat.L.view, ask) }, aspect), at = `${aspect.toFixed(2)} ${JSON.stringify(base)} ${lift}`;
        assert.ok(nearPrice(L.view.price, moved(flat.L.view, lift), 1e-12), `${at}: as far as it goes`);
        const A = L.chart, dy = lift * A.h, size = SCALE_SIZE * L.line, step = scaleStep(S.pxPer, SCALE_GAP * size);
        const py = (p) => S.py(p) + dy, top = A.y, bottom = A.y + A.h;
        const priceY = py(running.c), priceShown = priceY >= A.y && priceY <= A.y + A.h;
        const want = [];
        for (let k = Math.ceil((S.hi + (dy / A.h) * (S.hi - S.lo)) / step) + 1; k * step >= S.lo - ((A.h - dy) / A.h) * (S.hi - S.lo) - step; k--) {
          const y = py(k * step);
          if (y - size / 2 >= top && y + size / 2 <= bottom && !(priceShown && Math.abs(y - priceY) < 0.8 * size)) want.push(k * step);
        }
        assert.deepEqual(scaleLabels(c).map((x) => x.value).sort((x, y) => x - y), want.sort((x, y) => x - y), at);
        // the price line only while the price now is on the chart
        const priceBar = c.bars.some((x) => x.color === PRICE_LINE.color && x.w === A.w);
        const edge = Math.min(Math.abs(priceY - A.y), Math.abs(priceY - A.y - A.h)) < 1e-6; // (the price now right at an edge: either is right)
        if (!edge) assert.equal(priceBar, priceShown, `${at}: the price line`);
        // every object, a key level here and there: the rules hold; a word only for a structure line on the chart
        for (const price of [running.c + 30, S.lo - 0.3 * 48, S.hi + 6 * 48]) {
          const m = model({ ranges: [rangeOf(idx(20), 14), rangeOf(idx(2), 10, idx(14))], structure: STRUCT, trendlines: READING, level: lv(price) });
          const R = render(m, { ...base, price: moved(flat.L.view, ask) }, aspect), ry = labelScale(R.c, R.L);
          if (!ry) continue;
          const words = R.c.texts.filter((t) => /^(BOS|CHoCH)[▲▼]$/.test(t.str));
          const on = [STRUCT.bosBreak, STRUCT.chochBreak].filter((x) => { const y = ry(x.price); return y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6; });
          assert.ok(words.length <= on.length, `${at} ${Math.round(price)}: ${words.length} words for ${on.length} lines on the chart`);
        }
      }
    }
  }
});

// ---------- the dashboard's helpers ----------

test('the offset kept across new candles: the same candles stay in the window while new ones come; at the newest it follows the market', () => {
  const c = ALL.slice(0, 100);
  assert.equal(offsetIn(null, c), 0);
  assert.equal(backOf(0, c), null, 'at the newest: nothing kept (it follows)');
  assert.equal(backOf(1e-9, c), null);
  const back = backOf(12.5, c);
  assert.deepEqual(back, { t: c.at(-1).t, k: 12.5 });
  assert.equal(offsetIn(back, c), 12.5);
  // two new candles: two more candles to the right of the window
  assert.equal(offsetIn(back, ALL.slice(0, 102)), 14.5);
  // the newest one's update (the same candles): no change
  assert.equal(offsetIn(back, [...c.slice(0, -1), { ...c.at(-1), c: 1 }]), 12.5);
  assert.equal(backOf(3, []), null);
});

test('a zoom keeps the candle under the fingers (or the pointer) where it is; with the fingers moved, the chart moves with them', () => {
  for (const [offset, slot, next, u] of [[0, 10, 20, 300], [40, 10, 5, 120], [12.5, 7, 7, 0], [3, 4, 50, 999]]) {
    const o = zoomOffset(offset, slot, next, u);
    // the candle under u (counted from the newest edge) before and after
    assert.ok(Math.abs((u / slot + offset) - (u / next + o)) < 1e-9);
  }
  // no zoom, the point moved 30 px right at 10 px a candle: 3 candles older come in
  assert.ok(Math.abs(zoomOffset(5, 10, 10, 70, 100) - 8) < 1e-9);
});

test('the glide after a fling: it goes the fling\'s way, slows down and stops', () => {
  let s = { offset: 10, v: 0.05 }, n = 0, t = 0;
  const path = [];
  while (s.v && n++ < 10_000) { s = glide(s.offset, s.v, 16); t += 16; path.push(s.offset); }
  assert.ok(s.v === 0, 'it stops');
  assert.ok(path.every((x, i) => i === 0 || x >= path[i - 1]), 'always the same way');
  assert.ok(s.offset > 10 + 5 && s.offset < 10 + 0.05 / (1 - 0.996 ** 1) + 1, `${s.offset}: a few candles on, not without end`);
  assert.ok(t > 300 && t < 3000, `${t} ms`);
  s = glide(10, -0.05, 16);
  assert.ok(s.offset < 10 && s.v < 0, 'the other way');
});

// ---------- the dashboard's chart on a fake page ----------

/** A fake page: the board's section, the window's body, the canvas and the touch layer; frames run when flushed. */
function page({ width = 400, dpr = 2 } = {}) {
  const frames = new Map();
  let id = 0, clock = 1000;
  const listeners = (o) => { o.events = {}; o.addEventListener = (type, fn) => { (o.events[type] ??= []).push(fn); }; return o; };
  const made = [];
  globalThis.document = {
    hidden: false,
    createElement: (tag) => {
      const o = listeners({ tag, style: {}, dataset: {}, setAttribute() {}, setPointerCapture() {} });
      if (tag === 'canvas') {
        o.width = 300; o.height = 150; o.ctx = recorder();
        o.getContext = () => o.ctx;
        o.getBoundingClientRect = () => ({ left: 8, top: 120, width: el.clientWidth, height: o.height / dpr });
      }
      made.push(o);
      return o;
    },
  };
  globalThis.devicePixelRatio = dpr;
  globalThis.getComputedStyle = () => ({ paddingBottom: '8px' });
  globalThis.addEventListener = () => {};
  globalThis.requestAnimationFrame = (fn) => { frames.set(++id, fn); return id; };
  globalThis.cancelAnimationFrame = (k) => frames.delete(k);
  Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true, writable: true });
  const el = { clientWidth: width, offsetTop: 120, style: {}, append() {} };
  const body = { offsetTop: 0, clientHeight: 900 };
  return {
    el, body, made,
    tick(ms = 16) { clock += ms; const run = [...frames.entries()]; frames.clear(); for (const [, fn] of run) fn(clock); return run.length; },
    pending: () => frames.size,
    advance(ms) { clock += ms; },
  };
}
const realPerformance = globalThis.performance;
const ev = (o) => ({ pointerType: 'touch', button: 0, preventDefault() {}, ...o });
const fire = (target, type, o) => { for (const fn of target.events[type] ?? []) fn(ev({ currentTarget: target, ...o })); };

test('the dashboard\'s chart: its size, one finger drags, two pinch around the point between them, the wheel zooms, a fling glides; the page outside the chart is not touched', () => {
  try {
    const P = page();
    const board = new ChartBoard(P.el, { body: P.body });
    const [canvas, touch] = P.made;
    // the whole width; the candles CHART_SHARE as high as the chart in a picture filling the height left under the session card
    // (900 − 8 padding − 120 above it), the Stretch Channels in the room that leaves, the lines under it at their own size
    const fill = 900 - 8 - 120, h = boardHeight(400, fill, 2);
    assert.equal(P.el.style.height, `${h}px`);
    assert.deepEqual([canvas.width, canvas.height], [800, h * 2]);
    const lay = (hh) => pipLayout(800, hh * 2, 20, 1, boardBase(800, hh * 2), [METER_H]);
    const now = lay(h), strip = stretchRoom(now.chart.h, now.line) * now.line; assert.ok(h < fill && strip > 0);
    assert.ok(Math.abs(now.chart.h - strip - CHART_SHARE * lay(fill).chart.h) <= 2 * 1, `the chart ${lay(fill).chart.h} → ${now.chart.h} px, the channels ${strip}`);
    assert.deepEqual(lay(h).rows.map((r) => r.h), lay(fill).rows.map((r) => r.h), 'the lines under it as high as before');
    const m = model();
    let made = 0;
    board.refresh(() => { made++; return m; });
    assert.equal(made, 1);
    const I0 = board.info;
    assert.equal(I0.offset, 0, 'at the newest');
    assert.equal(I0.slot, Math.max(5, 0.4 * lineOf(canvas.width, canvas.height).line), 'the floating window\'s candles');
    // the touch layers lie exactly over the chart's box (CSS px), nothing else of the picture: over the candles,
    // and over the price scale's column right of them
    const L = drawPip(recorder(), m, { width: canvas.width, height: canvas.height, radius: 20, base: canvas.height, view: {} });
    const [, , scale] = P.made;
    assert.deepEqual([touch.style.left, touch.style.top, touch.style.width, touch.style.height], [L.chart.x, L.chart.y, L.view.x1 - L.chart.x, L.chart.h].map((v) => `${v / 2}px`));
    assert.deepEqual([scale.style.left, scale.style.top, scale.style.width, scale.style.height], [L.view.x1, L.chart.y, L.chart.x + L.chart.w - L.view.x1, L.chart.h].map((v) => `${v / 2}px`));
    assert.deepEqual([touch.className, scale.className], ['board-touch', 'board-scale']);

    // one finger dragged 60 CSS px right: 60 · 2 / slot older candles; left again: back to the newest, not beyond
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 260, clientY: 410 });
    P.tick();
    assert.ok(Math.abs(board.info.offset - 120 / I0.slot) < 1e-9, `dragged right: ${board.info.offset}`);
    fire(touch, 'pointermove', { pointerId: 1, clientX: 100, clientY: 410 });
    P.tick();
    assert.equal(board.info.offset, 0, 'dragged left past the newest: at the newest');
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1, clientX: 100, clientY: 410 });
    assert.equal(P.pending(), 0, 'a finger at rest when lifted: no glide');
    // dragged far right: stops at the oldest candle
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 10, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 5000, clientY: 400 });
    P.tick();
    assert.ok(Math.abs(board.info.offset - board.info.maxOffset) < 1e-9, 'at the oldest candle');
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 5000, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 10, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    assert.equal(board.info.offset, 0);

    // two fingers spread apart (100 → 200 px): the candles twice as wide, the candle between the fingers stays where it is
    // first scrolled back 400 CSS px (zoomed out around the fingers, the newest candle stays at the right edge at the most)
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 160 - 400, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 160, clientY: 400 });
    P.tick();
    fire(touch, 'pointerdown', { pointerId: 2, clientX: 260, clientY: 400 });
    const before = { ...board.info };
    const mid = (210 - 8) * 2, under = (I) => (I.x1 - mid) / I.slot + I.offset; // the candle (counted back) under the fingers' middle
    fire(touch, 'pointermove', { pointerId: 1, clientX: 160 - 50, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 2, clientX: 260 + 50, clientY: 400 });
    P.tick();
    assert.ok(Math.abs(board.info.slot - before.slot * 2) < 1e-9, `zoomed in: ${before.slot} → ${board.info.slot}`);
    assert.ok(Math.abs(under(board.info) - under(before)) < 1e-9, 'the candle between the fingers stays under them');
    // together again, further than they began: zoomed out (fewer px a candle), the same candle under them
    fire(touch, 'pointermove', { pointerId: 1, clientX: 190, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 2, clientX: 230, clientY: 400 });
    P.tick();
    assert.ok(Math.abs(board.info.slot - before.slot * 0.4) < 1e-9, `zoomed out: ${board.info.slot}`);
    assert.ok(Math.abs(under(board.info) - under(before)) < 1e-9);
    // one finger lifted: the other one drags on from where it is
    fire(touch, 'pointerup', { pointerId: 2 });
    const z = { ...board.info };
    fire(touch, 'pointermove', { pointerId: 1, clientX: 190 + 30, clientY: 400 });
    P.tick();
    assert.ok(Math.abs(board.info.offset - (z.offset + 60 / z.slot)) < 1e-9, 'the finger left drags');
    assert.ok(Math.abs(board.info.slot - z.slot) < 1e-9);
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });

    // the wheel: up zooms in at the pointer; a sideways swipe scrolls
    const w0 = { ...board.info }, at = (I, x) => (I.x1 - (x - 8) * 2) / I.slot + I.offset;
    fire(touch, 'wheel', { deltaY: -100, deltaX: 0, deltaMode: 0, clientX: 300 });
    P.tick();
    assert.ok(Math.abs(board.info.slot - w0.slot * Math.exp(0.2)) < 1e-9, 'the wheel zooms');
    assert.ok(Math.abs(at(board.info, 300) - at(w0, 300)) < 1e-9, 'around the pointer');
    const w1 = { ...board.info };
    fire(touch, 'wheel', { deltaY: 0, deltaX: -40, deltaMode: 0, clientX: 300 });
    P.tick();
    assert.ok(Math.abs(board.info.offset - (w1.offset + 80 / w1.slot)) < 1e-9, 'a sideways swipe scrolls back');

    // a fling: still moving when lifted, the chart glides on, slows down and stops
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    for (let k = 1; k <= 5; k++) { P.advance(10); fire(touch, 'pointermove', { pointerId: 1, clientX: 100 + 10 * k, clientY: 400 }); }
    P.tick(0);
    const lifted = board.info.offset;
    fire(touch, 'pointerup', { pointerId: 1 });
    let frames = 0, last = lifted, ways = true;
    while (P.tick() && frames < 2000) { frames++; ways &&= board.info.offset >= last - 1e-12; last = board.info.offset; }
    assert.ok(frames > 5 && frames < 2000, `it glides ${frames} frames and stops`);
    assert.ok(ways && board.info.offset > lifted, 'on the fling\'s way');
    // a touch stops a glide at once
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 400, clientY: 400 });
    for (let k = 1; k <= 5; k++) { P.advance(10); fire(touch, 'pointermove', { pointerId: 1, clientX: 400 - 10 * k, clientY: 400 }); }
    P.tick(0);
    fire(touch, 'pointerup', { pointerId: 1 });
    P.tick(); P.tick();
    const gliding = board.info.offset;
    assert.ok(gliding < last, 'gliding back towards the newest');
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    while (P.tick()) { /* the frames already asked for */ }
    assert.equal(board.info.offset, gliding, 'stopped where the finger came down');
    fire(touch, 'pointerup', { pointerId: 1 });
  } finally {
    Object.defineProperty(globalThis, 'performance', { value: realPerformance, configurable: true, writable: true });
  }
});

test('the dashboard\'s chart: scrolled back, new candles leave the same candles in the window; at the newest it follows; hidden or popped out it does no work', () => {
  try {
    const P = page();
    const board = new ChartBoard(P.el, { body: P.body });
    const [, touch] = P.made;
    const short = model({ candles: ALL.slice(0, -2), run: { ...ALL.at(-2), c: ALL.at(-2).c } });
    board.refresh(() => short);
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 200, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    const I = { ...board.info };
    assert.ok(I.offset > 0);
    // two new candles: the offset grows by two, so the window shows the same candles (the same times at the same places)
    board.refresh(() => model());
    assert.ok(Math.abs(board.info.offset - (I.offset + 2)) < 1e-9, `${I.offset} → ${board.info.offset}`);
    assert.ok(Math.abs(board.info.slot - I.slot) < 1e-9);
    // dragged back to the newest: it follows new candles (stays at 0)
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 900, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 0, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    assert.equal(board.info.offset, 0);
    board.refresh(() => model({ candles: [...ALL, running], run: { ...running, t: running.t + M5 } }));
    assert.equal(board.info.offset, 0, 'at the newest: follows the market');
    // the page hidden, or the board not shown (popped out: display none): the model is not even made
    let made = 0;
    globalThis.document.hidden = true;
    board.refresh(() => { made++; return model(); });
    globalThis.document.hidden = false;
    P.el.clientWidth = 0;
    board.refresh(() => { made++; return model(); });
    assert.equal(made, 0);
    // a mouse's right button does not drag; no pointer of the gesture: moves do nothing
    P.el.clientWidth = 400;
    board.refresh(() => model());
    const before = board.info.offset;
    fire(touch, 'pointerdown', { pointerId: 7, pointerType: 'mouse', button: 2, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 7, pointerType: 'mouse', clientX: 300, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 9, clientX: 300, clientY: 400 });
    P.tick();
    assert.equal(board.info.offset, before);
  } finally {
    Object.defineProperty(globalThis, 'performance', { value: realPerformance, configurable: true, writable: true });
  }
});

test('the dashboard\'s chart: one finger up on the price scale stretches it, down squeezes it, around the middle; a double tap fits it again; one finger on the candles moves the chart every way; the button back shows while scrolled back or on its own scale and takes it back', () => {
  const realMatch = globalThis.matchMedia;
  try {
    const P = page();
    const board = new ChartBoard(P.el, { body: P.body });
    const [canvas, touch, scale, live] = P.made;
    board.refresh(() => model());
    const I0 = { ...board.info }, H = I0.y1 - I0.y0, F0 = I0.fit, span0 = F0.hi - F0.lo, mid0 = (F0.hi + F0.lo) / 2;
    assert.ok(I0.price === null && board.view.price === null && F0.hi > F0.lo, 'the scale fits the candles');
    // the button: by the price scale, above the chart's bottom (CSS px); hidden at the newest
    assert.deepEqual([live.tag, live.type, live.className], ['button', 'button', 'board-live']);
    assert.deepEqual([live.style.left, live.style.top], [`${I0.x1 / 2 - 8 - 34}px`, `${I0.y1 / 2 - 8 - 34}px`]);
    assert.ok(!('show' in live.dataset), 'hidden at the newest');
    const spanOf = (p) => p.hi - p.lo, midOf2 = (p) => (p.hi + p.lo) / 2;

    // ---- the price scale: one finger 50 CSS px down squeezes it (100 picture px: e^(SCALE_DRAG · 100 / H) times the
    // prices), around the chart's middle; up stretches it
    assert.equal(SCALE_DRAG, 2);
    fire(scale, 'pointerdown', { pointerId: 1, clientX: 395, clientY: 300 });
    assert.ok('drag' in scale.dataset && !('drag' in touch.dataset));
    fire(scale, 'pointermove', { pointerId: 1, clientX: 380, clientY: 350 });
    P.tick();
    assert.ok(nearPrice(board.info.price, stretchPrice(F0, 100, H), 1e-12), `squeezed: ${JSON.stringify(board.info.price)}`);
    assert.ok(near(spanOf(board.info.price), span0 * Math.exp((2 * 100) / H), 1e-9) && near(midOf2(board.info.price), mid0, 1e-12), 'more prices, the same middle');
    assert.deepEqual([board.info.offset, board.info.slot], [I0.offset, I0.slot], 'not sideways, not zoomed');
    assert.deepEqual(board.view.price, board.info.price, 'drawn so');
    assert.ok('show' in live.dataset, 'on its own scale: the button');
    fire(scale, 'pointermove', { pointerId: 1, clientX: 380, clientY: 260 });
    P.tick();
    assert.ok(near(spanOf(board.info.price), span0 * Math.exp((2 * -80) / H), 1e-9) && near(midOf2(board.info.price), mid0, 1e-12), 'stretched: fewer prices, taller candles');
    // as far as it goes: VIEW_MAX_STRETCH times either way; the way back changes it at once
    fire(scale, 'pointermove', { pointerId: 1, clientX: 380, clientY: 300 + 5000 });
    P.tick();
    const most = spanOf(board.info.price);
    assert.ok(near(most, span0 * VIEW_MAX_STRETCH, 1e-9), `squeezed to the end: ${most / span0}`);
    fire(scale, 'pointermove', { pointerId: 1, clientX: 380, clientY: 300 + 4990 });
    P.tick();
    assert.ok(near(spanOf(board.info.price), most * Math.exp((2 * -20) / H), 1e-9), 'back at once');
    fire(scale, 'pointermove', { pointerId: 1, clientX: 380, clientY: 300 - 5000 });
    P.tick();
    assert.ok(near(spanOf(board.info.price), span0 / VIEW_MAX_STRETCH, 1e-9), 'stretched to the end');
    fire(scale, 'pointermove', { pointerId: 1, clientX: 380, clientY: 300 - 5000 + 50 });
    P.tick();
    assert.ok(near(spanOf(board.info.price), (span0 / VIEW_MAX_STRETCH) * Math.exp((2 * 100) / H), 1e-9), 'and back at once');
    // a second finger on the candles and off again: the first one, still on the scale, stretches it on
    fire(touch, 'pointerdown', { pointerId: 2, clientX: 200, clientY: 330 });
    fire(touch, 'pointerup', { pointerId: 2 });
    const held = { ...board.info.price };
    fire(scale, 'pointermove', { pointerId: 1, clientX: 300, clientY: 300 - 5000 + 60 });
    P.tick();
    assert.ok(nearPrice(board.info.price, stretchPrice(held, 20, H), 1e-12) && Math.abs(board.info.offset - I0.offset) < 1e-9, 'still the scale only');
    P.advance(200);
    fire(scale, 'pointerup', { pointerId: 1 });
    assert.ok(!('drag' in scale.dataset));
    assert.equal(P.pending(), 0, 'no glide after it');
    P.tick();
    assert.ok('show' in live.dataset, 'the button while on its own scale, at the newest too');

    // ---- a double tap on the scale: fitted again (one tap, or two far apart in time, change nothing)
    const own = { ...board.info.price };
    const tapScale = () => { fire(scale, 'pointerdown', { pointerId: 3, clientX: 395, clientY: 300 }); P.advance(60); fire(scale, 'pointerup', { pointerId: 3 }); };
    tapScale(); P.advance(600); tapScale();
    P.tick();
    assert.deepEqual(board.info.price, own, 'two taps far apart: nothing');
    P.advance(600);
    tapScale(); P.advance(120); tapScale();
    P.tick();
    assert.ok(board.info.price === null && board.view.price === null, 'a double tap: the scale fits the candles');
    assert.ok(!('show' in live.dataset), 'fitted at the newest: no button');

    // ---- one finger on the candles: sideways with a little up or down (under DRAG_SLOP, or less than half the way
    // sideways) only scrolls, the scale still fitted
    assert.equal(DRAG_SLOP, 8);
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 105, clientY: 406 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 160, clientY: 412 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 220, clientY: 425 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    assert.ok(Math.abs(board.info.offset - 240 / I0.slot) < 1e-9, 'scrolled back');
    assert.ok(board.info.price === null && board.view.price === null, 'still fitted');
    // up or down on purpose: the chart follows the finger (from where it went past the slop: no jump), sideways too
    let F = { ...board.info.fit };
    const off = board.info.offset;
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 200, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 200, clientY: 404 });
    P.tick();
    assert.equal(board.info.price, null, 'not yet');
    fire(touch, 'pointermove', { pointerId: 1, clientX: 200, clientY: 420 });
    P.tick();
    assert.deepEqual(board.info.price, F, 'its own scale, where the fitted one was');
    fire(touch, 'pointermove', { pointerId: 1, clientX: 230, clientY: 470 });
    P.tick();
    assert.ok(nearPrice(board.info.price, shiftPrice(F, 100, H), 1e-12), `50 CSS px down: the prices 100 px of the chart higher: ${JSON.stringify(board.info.price)}`);
    assert.ok(near(spanOf(board.info.price), spanOf(F), 1e-12), 'not stretched');
    assert.ok(Math.abs(board.info.offset - (off + 60 / I0.slot)) < 1e-9, 'and sideways with it');
    fire(touch, 'pointermove', { pointerId: 1, clientX: 230, clientY: 380 });
    P.tick();
    assert.ok(nearPrice(board.info.price, shiftPrice(F, -80, H), 1e-12), 'up');
    // as far as it goes: VIEW_KEEP of the chart still on the candles; the way back at once
    fire(touch, 'pointermove', { pointerId: 1, clientX: 230, clientY: 400 + 5000 });
    P.tick();
    F = board.info.fit;
    const far = { ...board.info.price };
    assert.ok(near(far.lo, F.hi - VIEW_KEEP * spanOf(F), 1e-12), `moved down to the end: ${JSON.stringify(far)}`);
    fire(touch, 'pointermove', { pointerId: 1, clientX: 230, clientY: 400 + 4990 });
    P.tick();
    assert.ok(nearPrice(board.info.price, shiftPrice(far, -20, H), 1e-12), 'back at once');
    fire(touch, 'pointermove', { pointerId: 1, clientX: 230, clientY: 420 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    // on its own scale a drag moves up or down at once; sideways, zoomed, new candles: its prices kept
    let p0 = { ...board.info.price };
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 100, clientY: 403 });
    P.tick();
    assert.ok(nearPrice(board.info.price, shiftPrice(p0, 6, H), 1e-12), 'up or down at once');
    fire(touch, 'pointermove', { pointerId: 1, clientX: 160, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    p0 = { ...board.info.price };
    fire(touch, 'wheel', { deltaY: -100, deltaX: 0, deltaMode: 0, clientX: 300 });
    P.tick();
    board.refresh(() => model({ candles: [...ALL, running], run: { ...running, t: running.t + M5 } }));
    assert.ok(nearPrice(board.view.price, p0, 1e-12), 'its prices kept');

    // ---- scrolled back on its own scale: the button; tapped: back to the newest candle, the scale fitted, in a quick glide
    assert.ok(board.info.offset > LIVE_SHOW && 'show' in live.dataset, 'shown while scrolled back');
    const from = { ...board.info };
    fire(live, 'click', {});
    let frames = 0, prev = from;
    while (P.tick() && frames < 100) {
      frames++;
      assert.ok(board.info.offset <= prev.offset + 1e-9, 'always towards the newest');
      prev = { ...board.info };
    }
    assert.ok(frames >= 10 && frames <= 25, `${frames} frames (about a quarter of a second)`);
    assert.deepEqual([board.info.offset, board.info.price, board.view.back, board.view.price], [0, null, null, null], 'at the newest, the scale fitted');
    assert.ok(Math.abs(board.info.slot - from.slot) < 1e-9, 'the zoom kept');
    P.tick();
    assert.ok(!('show' in live.dataset), 'hidden at the newest');
    // only a little back (under LIVE_SHOW candles): no button
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 100 + (0.4 * board.info.slot) / 2, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    assert.ok(board.info.offset > 0 && board.info.offset < LIVE_SHOW && !('show' in live.dataset), 'not for a little');
    // reduced motion: at once; a touch on the chart stops the glide where it is
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 300, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    globalThis.matchMedia = (q) => ({ matches: q.includes('reduce') });
    fire(live, 'click', {});
    assert.equal(P.tick(), 1);
    assert.equal(board.info.offset, 0, 'at once');
    globalThis.matchMedia = realMatch;
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    fire(touch, 'pointermove', { pointerId: 1, clientX: 300, clientY: 400 });
    P.tick();
    P.advance(200);
    fire(touch, 'pointerup', { pointerId: 1 });
    fire(live, 'click', {});
    P.tick(); P.tick(); P.tick();
    const stopped = board.info.offset;
    assert.ok(stopped > 0);
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 400 });
    while (P.tick()) { /* the frames already asked for */ }
    assert.equal(board.info.offset, stopped, 'stopped where the finger came down');
    fire(touch, 'pointerup', { pointerId: 1 });
  } finally {
    globalThis.matchMedia = realMatch;
    Object.defineProperty(globalThis, 'performance', { value: realPerformance, configurable: true, writable: true });
  }
});

// ---------- the dashboard's price scale and height ----------

test('the price scale\'s step: the least round number (1, 2, 2.5 or 5 times a power of ten) that keeps the labels apart', () => {
  // BTC at about 1 px a dollar, labels at least 70 px apart: every 100 dollars
  assert.equal(scaleStep(1.1, 70), 100);
  assert.equal(scaleStep(1, 50), 50);
  assert.equal(scaleStep(1, 1000), 1000);
  assert.equal(scaleStep(1, 1001), 2000);
  assert.equal(scaleStep(1, 2.2), 2.5);
  assert.equal(scaleStep(10, 3), 0.5);
  for (const bad of [[0, 10], [NaN, 10], [1, 0], [Infinity, 5], [-1, 10]]) assert.equal(scaleStep(...bad), null, JSON.stringify(bad));
  // always a round number, at least the least distance and under twice it
  for (let i = 0; i < 2000; i++) {
    const raw = 10 ** (Math.random() * 8 - 3), step = scaleStep(1, raw);
    const p = 10 ** Math.floor(Math.log10(step) + 1e-9), k = step / p;
    assert.ok(SCALE_STEPS.some((x) => Math.abs(x - k) < 1e-9) || Math.abs(k - 10) < 1e-9, `${raw}: ${step}`);
    assert.ok(step >= raw * (1 - 1e-9) && step < 2 * raw * (1 + 1e-9), `${raw}: ${step}`);
  }
});

/** The scale's labels drawn: { value, y, t } (muted, whole numbers with thousands' commas). */
const scaleLabels = (c) => c.texts.filter((t) => t.color === COLORS.muted && /^\d{1,3}(,\d{3})*$/.test(t.str))
  .map((t) => ({ value: Number(t.str.replace(/,/g, '')), y: (t.y0 + t.y1) / 2, t }));
/** The candles drawn (from their bodies) and the price scale they set (no other object on the chart). */
function candleScale(c, L, all) {
  const V = L.view, A = L.chart;
  const list = bodiesOf(c, V.slot).map((d) => all[all.length - 1 - Math.round((V.x1 + V.offset * V.slot - V.slot / 2 - d.x) / V.slot)]);
  const hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l));
  return { hi, lo, py: (p) => A.y + ((hi - p) / (hi - lo)) * A.h, pxPer: A.h / (hi - lo) };
}

test('the price scale: in the column right of the candles, a label at every round step of the prices shown, at its price, inside the chart down to its bottom, none by the price line; none in the floating window', () => {
  for (const aspect of SHAPES) {
    const slot0 = slot0Of(render(model(), {}, aspect).L);
    for (const view of VIEWS(slot0)) {
      const { c, L } = render(model(), view, aspect), at = `${aspect.toFixed(2)} ${JSON.stringify(view)}`;
      const all = model().chart.candles, S = candleScale(c, L, all), labels = scaleLabels(c);
      const size = SCALE_SIZE * L.line, step = scaleStep(S.pxPer, SCALE_GAP * size);
      const top = L.chart.y, bottom = L.chart.y + L.chart.h;
      // every multiple of the step whose label fits on the chart is there, nothing else
      // (but by the price line, when it is drawn: the price now on the scale)
      const priceY = running.c <= S.hi && running.c >= S.lo ? S.py(running.c) : null;
      if (view.offset === 0) assert.ok(priceY != null, 'the price now is on the scale at the newest');
      const want = [];
      for (let k = Math.ceil(S.lo / step); k * step <= S.hi; k++) {
        const y = S.py(k * step);
        if (y - size / 2 >= top && y + size / 2 <= bottom && !(priceY != null && Math.abs(y - priceY) < 0.8 * size)) want.push(k * step);
      }
      assert.ok(want.length >= 2, `${at}: ${want.length} round prices on the scale`);
      assert.deepEqual(labels.map((x) => x.value), want, at);
      for (const { value, y, t } of labels) {
        assert.ok(Math.abs(y - S.py(value)) < 1e-6, `${at}: ${t.str} at its price`);
        assert.ok(t.x0 >= rightOf(L) - 1e-6 && Math.abs(t.x1 - (L.chart.x + L.chart.w - 3)) < 1e-6, `${at}: ${t.str} right-aligned in the column`);
        assert.ok(Math.abs(t.size - size) < 1e-6, `${at}: ${t.str} at ${SCALE_SIZE} line`);
      }
      for (let i = 1; i < labels.length; i++) assert.ok(Math.abs(labels[i].y - labels[i - 1].y) >= SCALE_GAP * size - 1e-6, `${at}: labels apart`);
      // the floating window: no scale
      if (view.offset === 0 && view.slot === undefined) {
        const pip = render(model({ candles: ALL.slice(-60), level: null }), undefined, aspect);
        assert.equal(scaleLabels(pip.c).length, 0, `${at}: no scale in the floating window`);
      }
    }
  }
});

test('the price scale and the key level: no price of the scale on the level\'s line or under its label, which has the level\'s price, once, wherever the level is (on the scale, at the edge, beyond it)', () => {
  for (const aspect of SHAPES) {
    const L0 = render(model({ level: null }), {}, aspect).L;
    for (const view of [{}, { offset: 30 }, { offset: 4, slot: slot0Of(L0) * 3 }]) {
      const base = render(model({ level: null }), view, aspect);
      const S = candleScale(base.c, base.L, model().chart.candles), span = S.hi - S.lo;
      for (const price of [S.lo + 0.5 * span, S.lo + 0.05 * span, S.hi - 0.02 * span, S.hi + 0.3 * 48, S.lo - 0.5 * 48, S.hi + 8 * 48, S.lo - 8 * 48]) {
        for (const role of ['RES', 'SUP']) {
          // render: no text over another (the level's label, the scale's labels, the volatility), all inside
          const { c, L } = render(model({ level: lv(price, { role }) }), view, aspect), at = `${aspect.toFixed(2)} ${JSON.stringify(view)} ${role} ${Math.round(price)}`;
          const labels = scaleLabels(c).filter((x) => x.t.x0 >= rightOf(L) - 1e-6);
          const word = Math.round(price).toLocaleString('en-US');
          const tab = labelOf(c);
          assert.ok(tab.texts.includes(word) && tab.box.x1 < rightOf(L), `${at}: the level's price in its label, left of the scale`);
          assert.equal(c.texts.filter((t) => t.str === word && t.color !== COLORS.muted).length, 1, `${at}: once`);
          assert.ok(!c.texts.some((t) => ['RES', 'SUP', 'BSL', 'SSL'].some((r) => t.str.startsWith(r))), `${at}: no role`);
          // no label crosses the level's line
          const line = c.strokes.find((s) => s.dash.length > 0 && s.pts.length === 2 && Math.abs(s.pts[0][1] - s.pts[1][1]) < 1e-9 && s.pts[1][0] - s.pts[0][0] > L.chart.w * 0.9);
          if (line) for (const x of labels) assert.ok(Math.abs(x.y - line.pts[0][1]) > SCALE_SIZE * L.line / 2, `${at}: ${x.t.str} on the level's line`);
          assert.ok(labels.length >= 1, `${at}: the scale is still there`);
        }
      }
    }
  }
});

test('the dashboard\'s height: the candles CHART_SHARE as high as the chart in the picture that fills the space, the Stretch Channels in the room that leaves, never higher than the space; the lines under them at their own size, on every screen', () => {
  let whole = 0;
  for (const [w, fill, dpr] of [[412, 673, 2.625], [396, 673, 2.625], [360, 560, 3], [390, 700, 3], [390, 800, 3], [768, 900, 2], [1280, 560, 1], [1920, 700, 1], [320, 240, 2], [600, 251, 1]]) {
    const h = boardHeight(w, fill, dpr), at = `${w}×${fill}@${dpr}`;
    const lay = (hh) => { const W = Math.round(w * dpr), H = Math.round(hh * dpr); return pipLayout(W, H, 10 * dpr, 1, boardBase(W, H), [METER_H]); };
    const was = lay(fill), now = lay(h), strip = stretchRoom(now.chart.h, now.line) * now.line, share = (now.chart.h - strip) / was.chart.h;
    assert.ok(h <= fill, `${at}: the page needs no scrolling (${fill} → ${h})`);
    assert.equal(strip > 0, stretchRoom(was.chart.h, was.line) > 0, at);
    // the share, within the rounding of a CSS px; where the channels need more than is free, the whole space
    if (h < fill) { whole++; assert.ok(Math.abs(share - CHART_SHARE) <= (2 * dpr) / was.chart.h, `${at}: the chart ${was.chart.h} → ${now.chart.h}, the channels ${strip} (${share.toFixed(3)})`); }
    else assert.ok(strip > 0 && share < CHART_SHARE + (2 * dpr) / was.chart.h && share > 0.6, `${at}: ${share.toFixed(3)}`);
    // a phone (the lines sized by the width, in the lower picture too): the lines under it keep their size, so they
    // move up by what the chart lost (on a short, wide screen the lines are sized by the height: a little smaller)
    if (lineOf(Math.round(w * dpr), boardBase(Math.round(w * dpr), Math.round(h * dpr))).line === Math.round(0.075 * Math.round(w * dpr))) {
      assert.deepEqual(now.rows.map((r) => r.h), was.rows.map((r) => r.h), `${at}: the lines as high as before`);
    }
  }
  assert.ok(whole > 1, `${whole}`);
});

test('the dashboard\'s chart: a tap on a Stretch Channel tells what it was there, the same tap again or one elsewhere ends it; a drag that begins on a channel moves the chart', async () => {
  const { LANES } = await import('../src/analyzers/stretch.js');
  try {
    const P = page(), board = new ChartBoard(P.el, { body: P.body }), [canvas, touch, scale] = P.made, n = ALL.length, open = running.t, h = ALL.map((_, i) => (i >= n - 9 && i < n - 5 ? 0.8 : 0));
    const spells = [{ side: 1, t0: open - 9 * M5, t1: open - 6 * M5, x: true, peak: open - 7 * M5, times: 1.5, ended: true, after: null }], stretch = { t: open, lanes: LANES.map((l) => ({ id: l.id, h, v: l.middle, now: 0, up: 0.3, mid: 0, down: -0.3, spells, divs: [], gone: [] })) };
    board.refresh(() => ({ ...model(), stretch }));
    const k = canvas.width / P.el.clientWidth, B = board.info.stretch, x = (ago) => 8 + (B.mid - ago * board.info.slot) / k, y = (i) => 120 + B.lanes[i].mid / k, clear = () => { canvas.ctx.texts.length = 0; }, said = () => { clear(); P.tick(); return canvas.ctx.texts.map((t) => t.str); };
    const tap = (on, cx, cy, held = 80) => { fire(on, 'pointerdown', { pointerId: 1, clientX: cx, clientY: cy }); P.advance(held); fire(on, 'pointerup', { pointerId: 1, clientX: cx, clientY: cy }); };
    assert.ok(board.info.y1 < B.lanes[0].y0, 'the candles end above the channels');
    tap(touch, x(7), y(0)); assert.deepEqual(board.pick, { id: 'AVG', t: open - 7 * M5 }); let words = said(); assert.ok(words.includes('20m') && words.includes('1.5×'), `${words}`);
    tap(touch, x(7), y(0)); assert.equal(board.pick, null, 'the same again'); assert.ok(!said().includes('1.5×'));
    tap(touch, x(3), y(1)); assert.deepEqual(board.pick, { id: 'RSI', t: open - 3 * M5 }); words = said(); assert.ok(words.includes('+0.30%') && words.includes('50'), 'no spell there: its levels');
    tap(scale, x(0), y(2)); assert.deepEqual(board.pick, { id: 'HEAT', t: open }, 'over the newest candles too, where the price scale is stretched'); P.tick();
    tap(touch, x(20), 120 + board.info.y0 / k + 5); assert.equal(board.pick, null, 'on the candles'); P.tick();
    tap(touch, x(7), y(0), 900); assert.equal(board.pick, null, 'held long: no tap'); P.tick();
    fire(touch, 'pointerdown', { pointerId: 1, clientX: 200, clientY: y(3) }); for (const dx of [20, 60, 100]) { P.advance(30); fire(touch, 'pointermove', { pointerId: 1, clientX: 200 + dx, clientY: y(3) }); } P.advance(200); fire(touch, 'pointerup', { pointerId: 1, clientX: 300, clientY: y(3) }); P.tick();
    assert.ok(board.info.offset > 3, `${board.info.offset}`); assert.equal(board.pick, null, 'a drag is no tap');
  } finally { Object.defineProperty(globalThis, 'performance', { value: realPerformance, configurable: true, writable: true }); }
});
