import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The key level on the phone's floating window (src/ui/pipDraw.js): one dashed line behind the
 * candles, its price and role in a narrow column at the right, its reading on the floating line at
 * the chart's bottom (over the candles, beside the volatility). Run on a fake 2D context that records every call, at every picture shape. With the model's
 * `level` key missing the chart must be what it always was.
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
  for (const name of ['closePath', 'save', 'restore', 'clip', 'setTransform']) ctx[name] = (...a) => { calls.push([name, ...a]); };
  ctx.fillRect = (x, y, w, h) => { bars.push({ x, y, w, h, color: ctx.fillStyle }); calls.push(['fillRect', x, y, w, h, ctx.fillStyle]); };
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

const { drawPip, pipLayout, COLORS, TREND_COLORS, chartOf, smcOf, statusOf, volOf, levelOf, LEVEL_COLORS, LEVEL_GUTTER, LEVEL_CAP_ATR, lineOf } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { ROLES, STATES } = await import('../src/analyzers/levels.js');

const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const BAD = /undefined|NaN|Infinity|null|\[object/;
const M5 = 300_000, T = Date.UTC(2026, 0, 5, 10), ATR = 40;
/** n finished M5 candles before T (a wave around 100 000, about 70 high), then the running one. */
const candles = (n) => Array.from({ length: n }, (_, i) => {
  const o = 100_000 + 60 * Math.sin(i / 4), c = o + (i % 2 ? -22 : 22);
  return { t: T - (n - i) * M5, o, h: Math.max(o, c) + 12, l: Math.min(o, c) - 12, c };
});
const CHART = candles(60);
const running = { t: T, o: 100_010, h: 100_050, l: 99_980, c: 100_030 };
const rangeOf = (i0, n) => {
  const own = CHART.slice(i0, i0 + n), hi = Math.max(...own.map((b) => Math.max(b.o, b.c))), lo = Math.min(...own.map((b) => Math.min(b.o, b.c)));
  return { start: own[0].t, end: own.at(-1).t, n, hi, lo, poc: (hi + lo) / 2, pocBin: 8, profile: Array.from({ length: 24 }, (_, k) => (k === 8 ? 1 : 0.3)), out: null };
};
const br = (dir, from, t, price) => ({ dir, from: CHART[from].t, t: CHART[t].t, price });
const STRUCT = { bos: 1, choch: 1, bosT: CHART[58].t, chochT: CHART[50].t, bosBreak: br(1, 44, 58, 100_090), chochBreak: br(1, 40, 50, 99_960) };
const model = (level, { ranges = [], structure = null } = {}) => {
  const m = { live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(CHART, running, 'M5', ranges, 222, structure),
    smc: smcOf(null), vol: volOf(null) };
  if (level !== undefined) m.level = level;
  return m;
};
/** A level as the engine gives it: ATR 40, the price now 100 030. */
const lv = (price, o = {}) => ({ price, role: price > 100_030 ? 'RES' : 'SUP', tags: ['PDH', 'EQH'], str: 3, st: 'TESTING', dev: true, d: Math.round(((price - 100_030) / ATR) * 10) / 10, a: ATR, ...o });

/** True when the point is inside the picture, 2 px clear of the window's rounded corners (radius R). */
function clearOfCorners(px, py, W, H, R) {
  const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
  if (cx === px || cy === py) return true;
  return Math.hypot(px - cx, py - cy) <= R - 2 + 1e-6;
}
/**
 * Draws the model in the picture of a shape (the corners of a 80 px rounded window) and checks what holds
 * for every picture: each text inside the area the corners and edges leave, none over another, none
 * unreadable (≥ 8 px), no bad text, every number finite.
 */
function render(m, aspect = 16 / 9, radius = 80) {
  const { width, height } = pictureSize(aspect);
  const c = recorder();
  const L = drawPip(c, m, { width, height, radius, base: height });
  const e = 0.5, at = aspect.toFixed(2);
  for (const t of c.texts) {
    assert.doesNotMatch(t.str, BAD, `${at}: ${t.str}`);
    assert.ok(t.x0 >= L.pad - e && t.x1 <= width - L.pad + e, `${at}: "${t.str}" off the sides`);
    assert.ok(t.y0 >= L.edge - e && t.y1 <= height - L.edge + e, `${at}: "${t.str}" off the top / bottom`);
    for (const [px, py] of [[t.x0, t.y0], [t.x1, t.y0], [t.x0, t.y1], [t.x1, t.y1]]) assert.ok(clearOfCorners(px, py, width, height, radius), `${at}: "${t.str}" cut by a corner`);
    assert.ok(t.size >= 8, `${at}: "${t.str}" is ${t.size.toFixed(1)} px`);
  }
  for (let i = 0; i < c.texts.length; i++) for (let j = i + 1; j < c.texts.length; j++) {
    const a = c.texts[i], b = c.texts[j];
    assert.ok(!(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > e && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > e), `${at}: "${a.str}" overlaps "${b.str}"`);
  }
  for (const [name, ...args] of c.calls) for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${at}: ${name} got ${x}`);
  return { c, L, width, height };
}
/** The chart less the floating line at its bottom (0.72 of a line): where the level's column texts stay; the line's reading lies under it, over the candles' bottom. */
const areaOf = (L) => ({ x: L.chart.x, y: L.chart.y, w: L.chart.w, h: L.chart.h - 0.6 * L.line * 1.2 });
const slotOf = (L) => Math.max(5, 0.4 * L.line);
const VIOLET = /180,\s*140,\s*255|141,\s*123,\s*184/; // the level's violet, and its dimmed one (broken)
const violetStrokes = (c) => c.strokes.filter((s) => VIOLET.test(s.color) && s.dash.length > 0);
const candleCount = (c) => c.rects.filter((r) => [COLORS.bull, COLORS.bear, COLORS.na].includes(r.color)).length / 2;
const overlap = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);

test('the level of the model: whole values only', () => {
  const ok = lv(100_100);
  assert.deepEqual(levelOf(ok), { price: 100_100, role: 'RES', tags: ['PDH', 'EQH'], str: 3, st: 'TESTING', dev: true, d: 1.8, a: ATR });
  assert.equal(levelOf(null), null);
  assert.equal(levelOf(undefined), null);
  assert.equal(levelOf('x'), null);
  for (const bad of [{ price: NaN }, { price: -1 }, { role: 'BUY' }, { role: undefined }, { st: 'GO' }, { str: 0 }, { str: 4 }, { str: 1.5 }, { tags: [] }, { tags: null }, { d: NaN }, { a: 0 }, { a: NaN }]) {
    assert.equal(levelOf({ ...ok, ...bad }), null, JSON.stringify(bad));
  }
  assert.deepEqual(levelOf({ ...ok, tags: ['A', 'B', 'C', 'D'], dev: 'yes' }).tags, ['A', 'B', 'C']);
  assert.equal(levelOf({ ...ok, dev: 'yes' }).dev, false);
  for (const r of ROLES) for (const s of STATES) assert.ok(levelOf({ ...ok, role: r, st: s }));
});

test('without the level key the chart is what it was: full width, no violet, no dashes, nothing of the column', () => {
  for (const aspect of SHAPES) {
    const { c, L } = render(model(undefined), aspect);
    const A = areaOf(L), slot = slotOf(L);
    assert.equal(candleCount(c), Math.min(61, Math.floor(A.w / slot)), `${aspect}: the candles fill the whole width`);
    assert.equal(violetStrokes(c).length, 0);
    assert.ok(c.calls.every(([n]) => n !== 'setLineDash'), 'no dash is set');
    assert.ok(!c.calls.some((x) => VIOLET.test(JSON.stringify(x))));
    assert.equal(c.texts.filter((t) => /^\d{1,3}(,\d{3})+$/.test(t.str)).length, 0, 'no price on the chart');
  }
  // explicitly undefined is the same as missing
  const a = render(model(undefined)).c.calls, b = render({ ...model(undefined), level: undefined }).c.calls;
  assert.deepEqual(a, b);
});

test('the engine without a level: the column is kept (the candles do not change width when a level comes and goes), nothing is drawn in it', () => {
  for (const aspect of SHAPES) {
    const none = render(model(null), aspect), some = render(model(lv(100_070)), aspect);
    const A = areaOf(none.L), slot = slotOf(none.L), gut = Math.round(LEVEL_GUTTER * A.w);
    assert.equal(candleCount(none.c), Math.min(61, Math.floor((A.w - gut) / slot)));
    assert.equal(candleCount(some.c), candleCount(none.c), 'the same candles with and without a level');
    assert.equal(violetStrokes(none.c).length, 0);
    assert.ok(!none.c.calls.some((x) => VIOLET.test(JSON.stringify(x))), 'nothing violet');
    assert.ok(candleCount(none.c) < Math.min(61, Math.floor(A.w / slot)) || A.w / slot > 61 + 8, 'narrower than without the engine (unless the candles are few anyway)');
  }
  // an invalid value draws like none
  assert.deepEqual(render(model({ price: 1 })).c.calls, render(model(null)).c.calls);
});

test('exactly one level line: dashed, violet, across the whole chart, behind the candles', () => {
  for (const aspect of SHAPES) {
    for (const st of STATES) {
      const { c, L } = render(model(lv(100_070, { st })), aspect);
      const A = areaOf(L), s = violetStrokes(c);
      assert.equal(s.length, 1, `${aspect} ${st}: one dashed violet line`);
      const [p0, p1] = s[0].pts;
      assert.equal(s[0].pts.length, 2);
      assert.equal(p0[1], p1[1], 'horizontal');
      assert.ok(Math.abs(p0[0] - A.x) < 1e-6 && Math.abs(p1[0] - (A.x + A.w)) < 1e-6, 'from the left edge to the right edge of the chart');
      assert.ok(p0[1] > A.y && p0[1] < A.y + A.h, 'inside the chart');
      // behind the candles: its stroke comes before the first candle is filled
      const at = c.calls.findIndex(([n, color]) => n === 'stroke' && VIOLET.test(color)), firstCandle = c.calls.findIndex(([n]) => n === 'rect');
      assert.ok(at >= 0 && at < firstCandle, 'drawn before the candles');
    }
  }
});

test('the level line is told from every other line by more than its colour: its own violet, a dash pattern, a width per state', () => {
  const others = [...Object.values(COLORS), ...Object.values(TREND_COLORS)].map((x) => x.toLowerCase());
  for (const v of Object.values(LEVEL_COLORS)) assert.ok(!others.includes(v.toLowerCase()), v);
  const dash = {}, width = {};
  for (const st of STATES) {
    const s = violetStrokes(render(model(lv(100_070, { st }))).c)[0];
    dash[st] = s.dash.map((d) => d.toFixed(1)).join(','); width[st] = s.width;
    assert.ok(s.dash.length >= 2 && s.dash.every((d) => d > 0));
  }
  assert.notEqual(dash.TESTING, dash.SWEPT, 'a sweep has its own dash and dot');
  assert.notEqual(dash.TESTING, dash.BROKEN);
  assert.ok(width.TESTING > width.FRESH, 'a level under test is heavier');
  assert.ok(width.BROKEN <= width.FRESH);
  // a broken level is dimmed
  assert.match(violetStrokes(render(model(lv(100_070, { st: 'BROKEN' }))).c)[0].color, /141,\s*123,\s*184/);
});

test('texts: the price and the role in the column away from the price now, the reading in the strip, every text whole and big enough, none over another', () => {
  for (const aspect of SHAPES) {
    for (const [name, price] of [['inside, above', 100_090], ['inside, below', 99_960], ['just beyond the candles', 100_150], ['far beyond', 100_600]]) {
      const { c, L } = render(model(lv(price)), aspect);
      const A = areaOf(L), gut = Math.round(LEVEL_GUTTER * A.w), colX = A.x + A.w - gut;
      const at = `${aspect.toFixed(2)} ${name}`;
      assert.ok(c.texts.every((t) => !/undefined|NaN|Infinity|null|\[object/.test(t.str)), at);
      const word = c.texts.find((t) => t.str === Math.round(price).toLocaleString('en-US'));
      assert.ok(word, `${at}: the price is written`);
      assert.ok(word.x0 >= colX - 1e-6 && word.x1 <= A.x + A.w + 1e-6, `${at}: inside the column`);
      assert.ok(word.y0 >= A.y - 1e-6 && word.y1 <= A.y + A.h + 1e-6, `${at}: inside the chart`);
      // the reading in the strip: names, state, distance, in the strip's height, at its left, never reaching the volatility
      const strip = c.texts.filter((t) => t.y0 >= A.y + A.h - 1e-6 && t.x0 < A.x + A.w * 0.5 + 1 && /TESTING|PDH/.test(t.str));
      assert.ok(strip.length >= 2, `${at}: the reading`);
      for (const t of strip) assert.ok(t.x1 <= A.x + A.w * 0.5 + 1e-6, `${at}: ${t.str} stays on the left half`);
      // text size: the smallest of the level's texts is at least 0.3 of a line
      const mine = [word, ...strip, ...c.texts.filter((t) => /^(RES|SUP|BSL|SSL)/.test(t.str) && t.x0 >= colX)];
      for (const t of mine) assert.ok(t.size >= 0.3 * L.line - 1e-6, `${at}: ${t.str} ${t.size.toFixed(1)} < 0.3 line ${L.line}`);
      // no two texts of the picture overlap
      for (let i = 0; i < c.texts.length; i++) for (let j = i + 1; j < c.texts.length; j++) {
        assert.ok(!overlap(c.texts[i], c.texts[j]), `${at}: "${c.texts[i].str}" over "${c.texts[j].str}"`);
      }
    }
  }
});

test('the column: the price and the role on the far side of the line from the price now, nothing of the candles, ranges or structure there', () => {
  const m = (price, role) => model(lv(price, { role }), { ranges: [rangeOf(40, 12)], structure: STRUCT });
  for (const aspect of SHAPES) {
    for (const [price, role, dir] of [[100_050, 'RES', -1], [99_990, 'SUP', 1], [100_050, 'BSL', -1], [99_990, 'SSL', 1]]) {
      const { c, L } = render(m(price, role), aspect);
      const A = areaOf(L), gut = Math.round(LEVEL_GUTTER * A.w), colX = A.x + A.w - gut;
      const y = violetStrokes(c)[0].pts[0][1];
      const word = c.texts.find((t) => t.str === price.toLocaleString('en-US')), tag = c.texts.find((t) => t.str === role);
      assert.ok(word && tag, `${aspect} ${role}`);
      const mid = (t) => (t.y0 + t.y1) / 2;
      assert.ok(dir < 0 ? mid(word) < y && mid(tag) < mid(word) : mid(word) > y && mid(tag) > mid(word), `${aspect} ${role}: price next to the line, role beyond it, away from the price now`);
      // both inside the column, at its right
      for (const t of [word, tag]) assert.ok(t.x0 >= colX - 1e-6 && t.x1 <= A.x + A.w + 1e-6, `${aspect} ${role}: "${t.str}" in the column`);
      // three importance dots, drawn on the canvas (not typed), all in the column, beside the role
      const dots = c.strokes.concat(c.fills).flatMap((s) => s.arcs).filter((a) => a.x >= colX - 1);
      assert.equal(dots.length, 3, 'three dots');
      for (const d of dots) assert.ok(Math.abs(d.y - mid(tag)) < 1 && d.x >= tag.x1 - 1e-6, 'the dots stand at the role\'s right');
      // nothing else of the chart in the column: candles and the words of the structure end at its left edge
      for (const r of c.rects) assert.ok(r.x + r.w <= colX + 1e-6, 'a candle in the column');
      for (const t of c.texts.filter((x) => /CHoCH|BOS/.test(x.str))) assert.ok(t.x1 <= colX + 1e-6, `${t.str} reaches the column`);
    }
  }
});

test('the scale: a level within the candles or LEVEL_CAP_ATR beyond them is at its true price; a farther one only gets a tag and leaves the candles alone', () => {
  assert.equal(LEVEL_CAP_ATR, 1);
  for (const aspect of SHAPES) {
    const base = render(model(null), aspect), A = areaOf(base.L);
    const shown = CHART.concat([running]).slice(-candleCount(base.c));
    const hi = Math.max(...shown.map((b) => b.h)), lo = Math.min(...shown.map((b) => b.l));
    const topY = (c) => Math.min(...c.rects.filter((r) => r.color === COLORS.bull || r.color === COLORS.bear).map((r) => r.y));
    const botY = (c) => Math.max(...c.rects.filter((r) => r.color === COLORS.bull || r.color === COLORS.bear).map((r) => r.y + r.h));
    // inside: the candles do not move
    const inside = render(model(lv((hi + lo) / 2)), aspect);
    assert.equal(topY(inside.c), topY(base.c));
    // 0.5 ATR above the highest high: on the scale, the candles move down to make room, and the line is above them
    const near = render(model(lv(hi + 0.5 * ATR)), aspect);
    assert.ok(topY(near.c) > topY(base.c) + 1, `${aspect}: the scale grew`);
    const ly = violetStrokes(near.c)[0].pts[0][1];
    assert.ok(ly < topY(near.c) - 1e-6 && ly >= A.y - 1e-6, 'the line is above the candles, in the chart');
    // 0.5 ATR below the lowest low
    const below = render(model(lv(lo - 0.5 * ATR)), aspect);
    assert.ok(botY(below.c) < botY(base.c) - 1, 'the scale grew at the bottom');
    // beyond the cap: the candles are not moved, there is no line, a tag at the edge with the arrow and the distance
    for (const [price, up] of [[hi + 3 * ATR, true], [lo - 3 * ATR, false]]) {
      const far = render(model(lv(price)), aspect);
      assert.equal(topY(far.c), topY(base.c), 'the candles stay');
      assert.equal(botY(far.c), botY(base.c));
      assert.equal(violetStrokes(far.c).length, 0, 'no line at a price off the scale');
      const tag = far.c.texts.find((t) => /^[+−]\d+\.\d( ?ATR)?$/.test(t.str));
      assert.ok(tag, 'the distance in ATR');
      assert.ok(tag.str.startsWith(up ? '+' : '−'), 'above is +, below is −');
      assert.ok(far.c.texts.some((t) => ROLES.includes(t.str)), 'and its role');
      assert.ok(tag.y0 >= A.y - 1e-6 && tag.y1 <= A.y + A.h + 1e-6);
      // an arrow (a canvas triangle) beside the price where it fits at 0.3 line (the wide pictures): up for above, down for below; the sign tells it anyway
      const arrow = far.c.fills.find((f) => f.color === LEVEL_COLORS.line && f.pts.length === 3);
      if (aspect >= 1.7) assert.ok(arrow, `${aspect.toFixed(2)}: an arrow`);
      if (arrow) {
        const [tip, l, r] = arrow.pts;
        assert.ok(up ? tip[1] < l[1] && tip[1] < r[1] : tip[1] > l[1] && tip[1] > r[1], 'it points the way');
        assert.ok(arrow.pts.every(([x, y]) => x >= A.x + A.w - Math.round(LEVEL_GUTTER * A.w) - 1e-6 && y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6), 'inside the column');
      }
      assert.ok(far.c.texts.some((t) => t.str === Math.round(price).toLocaleString('en-US')), 'the price too');
    }
  }
});

test('with a range and the E CHoCH / BOS lines on the chart: they stay as they are, the words stay out of the column, the line is one more line', () => {
  const m = (level) => model(level, { ranges: [rangeOf(40, 12)], structure: STRUCT });
  for (const aspect of SHAPES) {
    const { c, L } = render(m(lv(100_030 + 0.3 * ATR)), aspect);
    const A = areaOf(L), gut = Math.round(LEVEL_GUTTER * A.w), colX = A.x + A.w - gut;
    assert.equal(violetStrokes(c).length, 1);
    const words = c.texts.filter((t) => /CHoCH|BOS/.test(t.str));
    assert.ok(words.length >= 1, 'the structure words are still there');
    for (const w of words) assert.ok(w.x1 <= colX + 1e-6);
    // the blue range edges, the amber POC and the structure lines are drawn as ever
    assert.ok(c.bars.some((b) => b.color === COLORS.poc));
    assert.ok(c.bars.some((b) => b.color === COLORS.info));
    assert.ok(c.bars.some((b) => b.color === COLORS.bull));
  }
});

test('every shape, every state and role, a level in the candles, just beyond and far beyond: all the picture rules hold (render checks them), nothing is off a sane size', () => {
  for (const aspect of SHAPES) {
    for (const st of STATES) for (const role of ROLES) for (const price of [100_070, 99_950, 100_200, 99_800, 101_000]) {
      const { c, L } = render(model(lv(price, { st, role, dev: st === 'REJECT' })), aspect);
      const A = areaOf(L), gut = Math.round(LEVEL_GUTTER * A.w), colX = A.x + A.w - gut;
      // the level's texts (in the column, and the strip's reading) are at least 0.3 of a line
      for (const t of c.texts) if ((t.y1 > A.y && t.y0 < A.y + A.h && t.x0 >= colX - 1e-6) || /PDH|TESTING|SWEPT|BROKEN|RETEST|FRESH|TESTED|APPROACH|REJECT/.test(t.str)) {
        assert.ok(t.size >= 0.3 * L.line - 1e-6, `${aspect.toFixed(2)} ${st} ${role} ${price}: "${t.str}" ${(t.size / L.line).toFixed(3)} line`);
      }
      assert.ok(c.texts.some((t) => t.str === Math.round(price).toLocaleString('en-US')), 'the price is written');
    }
  }
});

test('the floating line (the reading at its left, the volatility at its right) takes no room: the candles and the level line reach the chart\'s bottom behind it, it is drawn over them, no text of the chart under it', () => {
  const low = Math.min(...CHART.map((b) => b.l), running.l);
  for (const aspect of SHAPES) {
    const at = aspect.toFixed(2);
    // a support right at the lowest low: its line lies at the very bottom of the chart, behind the floating line
    const { c, L } = render(model(lv(low, { role: 'SUP' }), { structure: STRUCT }), aspect);
    const bottom = L.chart.y + L.chart.h, band = { y0: bottom - 0.6 * L.line * 1.2, y1: bottom };
    // without a level below them the lowest wick shown is the scale's bottom: the chart's bottom, under the floating line
    const plain = render(model(null), aspect).c.rects.filter((r) => [COLORS.bull, COLORS.bear, COLORS.na].includes(r.color));
    assert.ok(Math.abs(Math.max(...plain.map((r) => r.y + r.h)) - bottom) < 1e-6, `${at}: the lowest wick at the chart's bottom`);
    const [line] = violetStrokes(c);
    assert.ok(Math.abs(line.pts[0][1] - bottom) < 1e-6, `${at}: the level line at the chart's bottom, under the floating line`);
    // the floating line: its texts in the band, drawn after every candle and the level line
    const idx = (f) => c.calls.findIndex(f), last = (f) => c.calls.findLastIndex(f);
    const reading = c.texts.find((t) => t.str.startsWith('PDH')), vol = c.texts.find((t) => t.str === 'VOL');
    for (const t of [reading, vol]) assert.ok(t.y0 >= band.y0 - 1e-6 && t.y1 <= band.y1 + 1e-6, `${at}: ${t.str} on the floating line`);
    const first = Math.min(idx((x) => x[0] === 'fillText' && x[1] === reading.str), idx((x) => x[0] === 'fillText' && x[1] === 'VOL'));
    assert.ok(first > last((x) => x[0] === 'rect' && [COLORS.bull, COLORS.bear, COLORS.na].includes(x[5])), `${at}: over the candles`);
    assert.ok(first > last((x) => x[0] === 'stroke' && VIOLET.test(x[1])), `${at}: over the level line`);
    // the chart's own texts (the price and role in the column, the CHoCH / BOS words) stay where they were, above it (render: none over another)
    for (const t of c.texts.filter((x) => /^(\d{1,3}(,\d{3})+|SUP|RES|CHoCH|BOS)/.test(x.str))) assert.ok((t.y0 + t.y1) / 2 <= band.y0 + 1e-6, `${at}: "${t.str}" above the floating line`);
    // the picture keeps its size and the chart its box
    assert.deepEqual(L, render(model(undefined), aspect).L);
  }
});

test('the reading in the strip: names, three dots, the state and the distance; a developing rejection is marked; too narrow: the distance goes first, then names', () => {
  const { c } = render(model(lv(100_090, { st: 'REJECT', dev: true })));
  const txt = c.texts.map((t) => t.str);
  assert.ok(txt.includes('PDH·EQH'));
  assert.ok(txt.includes('REJECT?'), 'a rejection the running candle makes only is not yet confirmed');
  assert.ok(txt.includes('1.5 ATR'));
  assert.ok(render(model(lv(100_090, { st: 'REJECT', dev: false }))).c.texts.some((t) => t.str === 'REJECT'));
  // long names in a narrow picture: the reading is shortened, never printed smaller than 0.3 line
  const long = lv(100_090, { tags: ['S240', 'S60', 'S15'] });
  for (const aspect of [9 / 16, 0.5]) {
    const { c: cc, L } = render(model(long), aspect);
    const strip = cc.texts.filter((t) => t.y0 >= areaOf(L).y + areaOf(L).h - 1e-6 && /S240|S60|S15|TESTING/.test(t.str));
    assert.ok(strip.length >= 2);
    for (const t of strip) assert.ok(t.size >= 0.3 * L.line - 1e-6);
  }
});

test('the level adds no row and no height: the layout is the same with and without it, at every shape', () => {
  for (const aspect of SHAPES) {
    const without = render(model(undefined), aspect), withLevel = render(model(lv(100_070)), aspect), none = render(model(null), aspect);
    assert.deepEqual(withLevel.L, without.L);
    assert.deepEqual(none.L, without.L);
    assert.deepEqual([withLevel.width, withLevel.height], [without.width, without.height]);
  }
});
