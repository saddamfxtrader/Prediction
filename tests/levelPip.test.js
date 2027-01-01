import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The key level on the phone's floating window (src/ui/pipDraw.js): one dashed line behind the
 * candles and on it, at the chart's left, one label with all there is to say in one row: names, importance, state,
 * price, distance. Nothing of it anywhere else. Run on a fake 2D context that records every call, at every picture shape. With the model's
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
  const kept = []; // (save and restore keep the dash, as a canvas does)
  ctx.save = () => { kept.push(ctx.dash.slice()); calls.push(['save']); };
  ctx.restore = () => { ctx.dash = kept.pop() ?? []; calls.push(['restore']); };
  for (const name of ['closePath', 'clip', 'setTransform']) ctx[name] = (...a) => { calls.push([name, ...a]); };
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

const { drawPip, pipLayout, COLORS, TREND_COLORS, chartOf, smcOf, statusOf, volOf, levelOf, LEVEL_COLORS, LEVEL_CAP_ATR } = await import('../src/ui/pipDraw.js');
const { PRICE_LINE } = await import('../src/ui/priceLine.js');
const { RANGE_COLORS, rangeEdge } = await import('../src/ui/rangeDraw.js');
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
const areaOf = (L) => ({ x: L.chart.x, y: L.chart.y, w: L.chart.w, h: L.chart.h });
/** The level's label: its box, the texts in it left to right, its dots { x, y, r, full }, and its arrow (off the scale) or null. */
function labelOf(c) {
  const tabs = c.fills.filter((f) => f.color === LEVEL_COLORS.tab);
  assert.equal(tabs.length, 1, 'one label');
  const xs = tabs[0].pts.map((p) => p[0]), ys = tabs[0].pts.map((p) => p[1]), box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const holds = (x, y) => x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1;
  const dots = [...c.fills.map((f) => [f, true]), ...c.strokes.map((f) => [f, false])].flatMap(([f, full]) => f.arcs.filter((a) => holds(a.x, a.y) && VIOLET.test(rgbOf(f.color))).map((a) => ({ ...a, full }))).sort((a, b) => a.x - b.x);
  return { box, texts: c.texts.filter((t) => holds((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2)).sort((a, b) => a.x0 - b.x0), dots, arrow: c.fills.find((f) => f.color === LEVEL_COLORS.line && f.pts.length === 3) ?? null };
}
const rgbOf = (x) => (x.startsWith('#') ? [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)).join(',') : x);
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

test('the candles have the whole width: as many with a level, with none now and without the engine; none now draws nothing', () => {
  for (const aspect of SHAPES) {
    const none = render(model(null), aspect), some = render(model(lv(100_070)), aspect), bare = render(model(undefined), aspect);
    const A = areaOf(none.L), slot = slotOf(none.L);
    assert.equal(candleCount(none.c), Math.min(61, Math.floor(A.w / slot)));
    assert.equal(candleCount(some.c), candleCount(none.c), 'the same candles with and without a level');
    assert.deepEqual(none.c.calls, bare.c.calls, 'without a level the picture is the one without the engine, call for call');
    const right = Math.max(...some.c.rects.filter((r) => [COLORS.bull, COLORS.bear, COLORS.na].includes(r.color)).map((r) => r.x + r.w));
    assert.ok(A.x + A.w - right < slot, 'the newest candle at the right edge: no column beside it');
    assert.equal(violetStrokes(none.c).length, 0);
    assert.ok(!none.c.calls.some((x) => VIOLET.test(JSON.stringify(x))), 'nothing violet');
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

test('one label, on the line: the names, three dots, the state, the price and the distance in one row of the smallest letters, at the left; every text of the picture whole and none over another', () => {
  for (const aspect of SHAPES) {
    for (const [name, price] of [['inside, above', 100_090], ['inside, below', 99_960], ['just beyond the candles', 100_110], ['far beyond', 100_600]]) {
      const { c, L } = render(model(lv(price)), aspect), A = areaOf(L), at = `${aspect.toFixed(2)} ${name}`, { box, texts, dots } = labelOf(c);
      assert.deepEqual(texts.map((t) => t.str), ['PDH·EQH', 'TESTING', Math.round(price).toLocaleString('en-US'), `${Math.abs(lv(price).d).toFixed(1)} ATR`], at);
      for (const t of texts) {
        assert.ok(Math.abs(t.size - 0.3 * L.line) < 0.06, `${at}: ${t.str} in the smallest letters of the picture`);
        assert.equal(t.y0, texts[0].y0, `${at}: one row`);
        assert.ok(t.x0 >= box.x0 + 0.05 * L.line && t.x1 <= box.x1 - 0.05 * L.line && t.y0 >= box.y0 && t.y1 <= box.y1, `${at}: "${t.str}" inside its label`);
      }
      for (let i = 1; i < texts.length; i++) assert.ok(texts[i].x0 > texts[i - 1].x1 + 0.1 * L.line, `${at}: a gap`);
      // the dots: between the names and the state, on the row's middle
      assert.equal(dots.length, 3, at);
      for (const d of dots) assert.ok(d.x - d.r > texts[0].x1 && d.x + d.r < texts[1].x0 && Math.abs(d.y - (texts[0].y0 + texts[0].y1) / 2) < 1e-6, `${at}: the dots`);
      assert.ok(box.x0 >= A.x - 1e-6 && box.x1 <= A.x + 0.75 * A.w && box.y0 >= A.y - 1e-6 && box.y1 <= A.y + A.h + 1e-6, `${at}: inside the chart, the newest quarter free`);
      const line = violetStrokes(c)[0];
      if (line) { const y = line.pts[0][1]; assert.ok((y >= box.y0 - 1e-6 && y <= box.y1 + 1e-6) || y < box.y0, `${at}: the line runs into it`); } else assert.equal(name, 'far beyond');
      // nowhere else: one price, no role
      assert.equal(c.texts.filter((t) => /^\d{1,3}(,\d{3})+$/.test(t.str)).length, 1, `${at}: one price`);
      assert.ok(!c.texts.some((t) => ROLES.includes(t.str)), `${at}: no role`);
    }
  }
});

test('the dots in the label: as many filled as the level is important', () => {
  for (const aspect of SHAPES) for (const str of [1, 2, 3]) {
    const { dots } = labelOf(render(model(lv(100_050, { str })), aspect).c);
    assert.deepEqual(dots.map((d) => d.full), [0, 1, 2].map((i) => i < str), `${aspect.toFixed(2)}: importance ${str}`);
  }
});

/** The line at the price now: its height y, the room it keeps (r at each side), and where the running candle's prices reach from it: { y, r, top, low }. level: the key level's { price, y }. */
function nowOf(c, L, level, b = running) {
  const bar = c.bars.filter((q) => q.color === PRICE_LINE.color && Math.abs(q.w - L.chart.w) < 1e-6).at(-1), y = bar.y + bar.h / 2, k = (level.y - y) / (level.price - b.c), r = (PRICE_LINE.width / 2 + PRICE_LINE.edge + PRICE_LINE.air) * L.line;
  return { y, r, top: y + k * (b.h - b.c), low: y + k * (b.l - b.c) };
}
/** True when that line comes onto the box, at the price now or (candle) at any price of the running candle. */
const nowOn = (n, box, candle = false) => box.y1 > (candle ? n.top : n.y) - n.r + 1e-6 && box.y0 < (candle ? n.low : n.y) + n.r - 1e-6;

test('the label stands in the middle of its line, or, at the chart\'s edges, with the line still running through it, unless the line at the price now comes there; over the line, under the candles', () => {
  const lo = Math.min(...CHART.map((b) => b.l), running.l); let clear = 0;
  for (const aspect of SHAPES) for (const price of [99_950, 100_050, 99_990, lo, lo + 1]) {
    const { c, L } = render(model(lv(price)), aspect), A = areaOf(L), { box } = labelOf(c), y = violetStrokes(c)[0].pts[0][1], mid = (box.y0 + box.y1) / 2;
    assert.equal(box.x0, A.x, 'at the left edge');
    const h = box.y1 - box.y0, now = nowOf(c, L, { price, y }), own = Math.min(Math.max(y - h / 2, A.y), A.y + A.h - h);
    if (nowOn(now, { y0: own, y1: own + h }, true)) { assert.ok(!nowOn(now, box), 'clear of the price now'); assert.ok(Math.abs(mid - y) < 2 * h + now.r, 'next to its line'); continue; }
    clear++;
    assert.ok(y >= box.y0 - 1e-6 && y <= box.y1 + 1e-6, 'on its line');
    if (y - A.y > 1.5 * L.line && A.y + A.h - y > 0.5 * L.line) assert.ok(Math.abs(mid - y) < 1e-6, 'its middle on the line');
    const at = c.calls.findIndex(([n, color]) => n === 'fill' && color === LEVEL_COLORS.tab);
    assert.ok(at >= 0 && at < c.calls.findIndex((x) => x[0] === 'rect' && [COLORS.bg, COLORS.bull, COLORS.bear, COLORS.na].includes(x[5])), 'under the candles');
    assert.ok(at > c.calls.findIndex(([n, color]) => n === 'stroke' && VIOLET.test(color)), 'over its line');
  }
  assert.ok(clear > 2 * SHAPES.length, `${clear}`);
});

test('the label never lies on the rows at the top left (the volatility, M1 and M15): under them, further right along its line, or under them on a stem (or beside its line, where the line at the price now comes onto it)', () => {
  const tl = (n) => ({ lines: Array.from({ length: n }, (_, i) => ({ d: i % 2 ? -1 : 1, st: 'broken', n: 5, x: -1.2, live: null, sure: true, fails: 2 })) }), seen = new Set();
  const top = Math.max(...CHART.map((b) => b.h), running.h);
  for (const aspect of SHAPES) for (const [a, b] of [[0, 0], [1, 1], [3, 1], [1, 3], [3, 3]]) for (let price = top + 38; price > 99_960; price -= 4) {
    const { c, L } = render({ ...model(lv(price)), trendlineRows: { M1: tl(a), M15: tl(b) } }, aspect), A = areaOf(L), { box } = labelOf(c), y = violetStrokes(c)[0].pts[0][1], at = `${aspect.toFixed(2)} ${a} ${b} ${price}`;
    const rows = c.texts.filter((t) => t.y1 <= A.y + 1.1 * L.line && t.y0 >= A.y - 1 && !(t.x0 >= box.x0 && t.x1 <= box.x1 && t.y0 >= box.y0 && t.y1 <= box.y1));
    assert.ok(rows.some((t) => t.str === 'VOL') && rows.some((t) => t.str === 'M15'), at);
    for (const t of rows) assert.ok(!overlap(t, box), `${at}: on "${t.str}"`);
    assert.ok(box.x1 <= A.x + 0.75 * A.w + 1e-6, `${at}: the newest candles are free`);
    const h = box.y1 - box.y0, now = Math.abs(price - running.c) > 1e-6 ? nowOf(c, L, { price, y }) : null, off = Math.max(box.y0 - y, y - box.y1);
    if (now) assert.ok(!nowOn(now, box), `${at}: clear of the line at the price now`);
    if (off > 1e-6 && off < h && now && [-1, 1].some((s) => nowOn(now, { y0: box.y0 + s * (h + 2 * now.r), y1: box.y1 + s * (h + 2 * now.r) }, true))) { seen.add('beside'); continue; }
    if (box.x0 > A.x) { seen.add('right'); assert.ok(Math.abs((box.y0 + box.y1) / 2 - y) < 0.5 * (box.y1 - box.y0) + 1e-6, `${at}: on its line`); continue; }
    if (y >= box.y0 - 1e-6) { seen.add('on'); assert.ok(y <= box.y1 + 1e-6, at); continue; }
    seen.add('stem'); // tied to its line by a thin upright stroke
    assert.ok(c.bars.some((q) => VIOLET.test(rgbOf(q.color)) && Math.abs(q.y - y) < 1e-6 && Math.abs(q.y + q.h - box.y0) < 1e-6 && q.x > box.x0 && q.x < box.x1 && q.w < 0.05 * L.line), `${at}: the stem`);
  }
  assert.deepEqual([...seen].sort(), ['beside', 'on', 'right', 'stem']);
});

test('ranges and structure words: whole and clear of the label', () => {
  const m = (price, role) => model(lv(price, { role }), { ranges: [rangeOf(40, 12)], structure: STRUCT });
  for (const aspect of SHAPES) for (const [price, role] of [[100_050, 'RES'], [99_990, 'SUP'], [100_050, 'BSL'], [99_990, 'SSL']]) {
    const { c } = render(m(price, role), aspect), { box } = labelOf(c), words = c.texts.filter((x) => /CHoCH|BOS/.test(x.str));
    assert.ok(words.length >= 1);
    for (const t of words) assert.ok(!overlap(t, box), `${aspect} ${role}: ${t.str}`);
  }
});

test('the scale: a level within the candles or LEVEL_CAP_ATR beyond them is at its true price; a farther one only gets its label at the edge and leaves the candles alone', () => {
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
    // beyond the cap: the candles are not moved, there is no line, the label at the edge with an arrow and the distance
    for (const [price, up] of [[hi + 3 * ATR, true], [lo - 3 * ATR, false]]) {
      const far = render(model(lv(price)), aspect);
      assert.equal(topY(far.c), topY(base.c), 'the candles stay');
      assert.equal(botY(far.c), botY(base.c));
      assert.equal(violetStrokes(far.c).length, 0, 'no line at a price off the scale');
      const { box, texts, arrow } = labelOf(far.c);
      assert.deepEqual(texts.map((t) => t.str), ['PDH·EQH', 'TESTING', Math.round(price).toLocaleString('en-US'), `${Math.abs(lv(price).d).toFixed(1)} ATR`]);
      assert.equal(box.x0, A.x, 'at the left');
      const vol = far.c.texts.find((t) => t.str === 'VOL');
      if (up) assert.ok(box.y0 >= vol.y1 - 1e-6 && box.y0 < vol.y1 + 0.2 * far.L.line, 'right under the volatility\'s row'); else assert.ok(Math.abs(box.y1 - (A.y + A.h)) < 1e-6, 'at the bottom edge');
      // an arrow (a canvas triangle) before the names: up for above, down for below
      assert.ok(arrow, `${aspect.toFixed(2)}: an arrow`);
      const [tip, l, r] = arrow.pts;
      assert.ok(up ? tip[1] < l[1] && tip[1] < r[1] : tip[1] > l[1] && tip[1] > r[1], 'it points the way');
      assert.ok(arrow.pts.every(([x, y]) => x > box.x0 && x < texts[0].x0 && y > box.y0 && y < box.y1), 'inside the label, before its words');
    }
  }
});

test('with a range and the E CHoCH / BOS lines on the chart: they stay as they are, the line is one more line', () => {
  const m = (level) => model(level, { ranges: [rangeOf(40, 12)], structure: STRUCT });
  for (const aspect of SHAPES) {
    const { c, L } = render(m(lv(100_030 + 0.3 * ATR)), aspect);
    const A = areaOf(L);
    assert.equal(violetStrokes(c).length, 1);
    const words = c.texts.filter((t) => /CHoCH|BOS/.test(t.str));
    assert.ok(words.length >= 1, 'the structure words are still there');
    for (const w of words) assert.ok(w.x1 <= A.x + A.w + 1e-6);
    // the range's outline, its POC and the structure lines are drawn as ever
    assert.ok(c.strokes.some((s) => s.color === RANGE_COLORS.run.edge));
    assert.ok(c.strokes.some((s) => s.color === RANGE_COLORS.run.poc));
    assert.ok(c.bars.some((b) => b.color === COLORS.bull));
  }
});

test('a level at the price of a range\'s edge is not lost under the outline: its dashes run on inside that edge, and only there', () => {
  const own = rangeOf(40, 12), inks = (c) => c.strokes.filter((s) => s.color === RANGE_COLORS.level);
  for (const aspect of SHAPES) {
    for (const [price, end] of [[own.hi, 0], [own.lo, 1]]) {
      const { c, L } = render(model(lv(price), { ranges: [own] }), aspect), w = rangeEdge(L.line, true);
      const ys = c.strokes.find((s) => s.color === RANGE_COLORS.run.edge).pts.map(([, y]) => y), edge = end ? Math.max(...ys) : Math.min(...ys), [dash] = inks(c);
      assert.equal(inks(c).length, 1, `${aspect.toFixed(2)}: one edge`);
      assert.ok(dash.pts.every(([, y]) => Math.abs(y - edge) < 1e-6) && dash.width < w && dash.width > 0.4 * w && dash.dash.length === 2, 'inside the edge, which stays seen around it');
      assert.equal(violetStrokes(c).length, 1, 'the level\'s own line as ever');
    }
    assert.equal(inks(render(model(lv((own.hi + own.lo) / 2), { ranges: [own] }), aspect).c).length, 0, 'in the middle of the range: nothing to add');
    assert.equal(inks(render(model(null, { ranges: [own] }), aspect).c).length, 0, 'no level: nothing');
  }
});

test('every shape, every state and role, a level in the candles, just beyond and far beyond: all the picture rules hold (render checks them), nothing is off a sane size', () => {
  for (const aspect of SHAPES) {
    for (const st of STATES) for (const role of ROLES) for (const price of [100_070, 99_950, 100_200, 99_800, 101_000]) {
      const { c, L } = render(model(lv(price, { st, role, dev: st === 'REJECT' })), aspect);
      const A = areaOf(L), { box, texts, arrow } = labelOf(c), at = `${aspect.toFixed(2)} ${st} ${role} ${price}`;
      assert.deepEqual(texts.map((t) => t.str), ['PDH·EQH', st === 'REJECT' ? 'REJECT?' : st, Math.round(price).toLocaleString('en-US'), `${Math.abs(lv(price).d).toFixed(1)} ATR`], at);
      for (const t of texts) assert.ok(t.size >= 0.3 * L.line - 0.06, `${at}: "${t.str}" ${(t.size / L.line).toFixed(3)} line`);
      assert.ok(box.x0 >= A.x - 1e-6 && box.y0 >= A.y - 1e-6 && box.y1 <= A.y + A.h + 1e-6, at);
      assert.equal(violetStrokes(c).length, arrow ? 0 : 1, `${at}: a line, or an arrow in the label`);
    }
  }
});

test('nothing stands at the chart\'s bottom: the candles and the level line go down to it, the volatility is at the top left', () => {
  const low = Math.min(...CHART.map((b) => b.l), running.l);
  for (const aspect of SHAPES) {
    const at = aspect.toFixed(2);
    const { c, L } = render(model(lv(low, { role: 'SUP' }), { structure: STRUCT }), aspect), A = areaOf(L), bottom = A.y + A.h;
    const plain = render(model(null), aspect), wicks = plain.c.rects.filter((r) => [COLORS.bull, COLORS.bear, COLORS.na].includes(r.color));
    assert.ok(Math.abs(Math.max(...wicks.map((r) => r.y + r.h)) - bottom) < 1e-6, `${at}: the lowest wick at the chart's bottom`);
    assert.ok(Math.abs(violetStrokes(c)[0].pts[0][1] - bottom) < 1e-6, `${at}: the level line at the chart's bottom`);
    // without a level there is no text in the chart's lower part at all
    assert.ok(!plain.c.texts.some((t) => t.y1 > A.y + 0.5 * A.h && t.y0 < bottom - 1e-6), `${at}: no text at the bottom`);
    const vol = c.texts.find((t) => t.str === 'VOL');
    assert.ok(Math.abs(vol.x0 - A.x) < 1e-6 && Math.abs((vol.y0 + vol.y1) / 2 - (A.y + 0.17 * L.line)) < 1e-6, `${at}: the volatility at the top left`);
    // the picture keeps its size and the chart its box
    assert.deepEqual(L, render(model(undefined), aspect).L);
  }
});

test('the label: a rejection the running candle makes only is marked; too wide for the chart: the names after the first go, then the distance, never the letters\' size', () => {
  const says = (level, aspect) => { const { c, L } = render(model(level), aspect), { box, texts } = labelOf(c); return { words: texts.map((t) => t.str), sizes: texts.map((t) => t.size / L.line), share: (box.x1 - box.x0) / L.chart.w }; };
  assert.deepEqual(says(lv(100_090, { st: 'REJECT', dev: true })).words, ['PDH·EQH', 'REJECT?', '100,090', '1.5 ATR']);
  assert.deepEqual(says(lv(100_090, { st: 'REJECT', dev: false })).words, ['PDH·EQH', 'REJECT', '100,090', '1.5 ATR']);
  const long = ['S240', 'S60', 'S15'], seen = new Set();
  for (const aspect of SHAPES) for (const pad of ['', 'XXXX', 'XXXXXXXX', 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX']) {
    const tags = long.map((t) => t + pad), { words, sizes, share } = says(lv(100_090, { tags }), aspect);
    assert.ok(words[0].startsWith(tags[0]) && tags.join('·').startsWith(words[0]), 'the first name always');
    assert.deepEqual(words.slice(1, 3), ['TESTING', '100,090'], 'the state and the price always');
    assert.ok(words.length === 4 || words[0] === tags[0], 'the distance goes last');
    for (const x of sizes) assert.ok(Math.abs(x - 0.3) < 2e-3);
    if (words.length === 4) assert.ok(share <= 0.62 + 1e-6, `${share}`);
    seen.add(`${words[0].split('·').length} ${words.length}`);
  }
  assert.ok(seen.has('3 4') && seen.has('2 4') && seen.has('1 4') && seen.has('1 3'), [...seen].join());
});

test('the level adds no row and no height: the layout is the same with and without it, at every shape', () => {
  for (const aspect of SHAPES) {
    const without = render(model(undefined), aspect), withLevel = render(model(lv(100_070)), aspect), none = render(model(null), aspect);
    assert.deepEqual(withLevel.L, without.L);
    assert.deepEqual(none.L, without.L);
    assert.deepEqual([withLevel.width, withLevel.height], [without.width, without.height]);
  }
});
