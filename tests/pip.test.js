import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The phone's floating window (video Picture-in-Picture): the M5 chart and the M5 E / I line,
 * the layout and the drawing. The drawing runs on a fake 2D context that
 * records every call, so the tests can check that each text stays inside the area the rounded
 * corners cannot reach, that no two texts overlap, and that nothing prints undefined / NaN.
 */

// ---------- fake DOM (only what VideoPip touches) ----------
const BAD = /undefined|NaN|Infinity|null|\[object/;

/** A 2D context that records calls. Text width = 0.6 × font size per character. */
function recorder() {
  const calls = [];
  const texts = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts,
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
  // a rectangle added to the path, with the colour it will be filled in (the charts' candles)
  ctx.rect = (...args) => { calls.push(['rect', ...args, ctx.fillStyle, ctx.globalAlpha]); };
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
const SMC = { external: { trend: 1, bos: 1, choch: 1 }, internal: { trend: -1, bos: 1, choch: -1 } };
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
    for (const str of ['E', 'CH▲', 'BOS▲', 'I', 'CH▼']) assert.ok(Math.abs(yOf(str) - (L.smc.y + L.smc.h / 2)) < 1e-6, `${str}: still at the very bottom`);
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
        assert.deepEqual(strs.slice(3), ['E', 'CH▲', 'BOS▲', '·', 'I', 'CH▼', 'BOS▲']);
      }
      if (name === 'no structure') assert.deepEqual(strs.slice(3), ['E', 'CH–', 'BOS–', '·', 'I', 'CH–', 'BOS–']);
    }
  }
});

test('E / I rows: the latest CHoCH and BOS; a BOS against the CHoCH is older, so it is grey', () => {
  const rows = smcOf(SMC);
  assert.deepEqual(rows, [
    { key: 'E', choch: 1, bos: 1, bosOld: false, count: null },
    { key: 'I', choch: -1, bos: 1, bosOld: true, count: null },
  ]);
  assert.deepEqual(smcOf(null).map((r) => [r.key, r.choch, r.bos, r.bosOld]), [['E', 0, 0, false], ['I', 0, 0, false]]);
  const c = recorder();
  drawPip(c, model(), { width: 1280, height: 720 });
  const color = (str, n = 0) => c.texts.filter((t) => t.str === str)[n].color;
  assert.equal(color('CH▲'), COLORS.bull);
  assert.equal(color('BOS▲'), COLORS.bull);
  assert.equal(color('CH▼'), COLORS.bear);
  assert.equal(color('BOS▲', 1), COLORS.na, 'the internal BOS is older than its CHoCH');
  const none = recorder();
  drawPip(none, model({ smc: smcOf(null) }), { width: 1280, height: 720 });
  assert.ok(none.texts.filter((t) => t.str === 'CH–' || t.str === 'BOS–').every((t) => t.color === COLORS.na));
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
    m = model({ smc: smcOf({ ...SMC, external: { bos: -1, choch: -1 } }) });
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

// ---------- the ranges (src/analyzers/range.js) and the E / I rows' breakout counts ----------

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
const COUNTS = { external: { up: 3, down: 1 }, internal: { up: 0, down: 2 } };
const withRanges = (ranges, extra = {}) => model({ chart: chartOf(CHART, running, 'M5', ranges, LEFT), smc: smcOf(SMC, COUNTS), ...extra });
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
  for (const p of c.paints.filter((x) => x.op === 'fillRect' && ![COLORS.bg, COLORS.text].includes(x.color))) {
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

test('E / I rows: the breakouts since the latest CHoCH of each, "3/1" after CH (green / grey / red)', () => {
  const rows = smcOf(SMC, COUNTS);
  assert.deepEqual(rows.map((r) => r.count), [{ up: 3, down: 1 }, { up: 0, down: 2 }]);
  const c = recorder();
  const L = drawPip(c, model({ smc: rows }), { width: 1280, height: 720 });
  const strs = c.texts.map((t) => t.str);
  assert.deepEqual(strs.slice(3), ['E', 'CH▲', '3', '/', '1', 'BOS▲', '·', 'I', 'CH▼', '0', '/', '2', 'BOS▲']);
  const at = (s, n = 0) => c.texts.filter((t) => t.str === s)[n];
  assert.deepEqual(['3', '/', '1'].map((s) => at(s).color), [COLORS.bull, COLORS.muted, COLORS.bear]);
  assert.deepEqual([at('0').color, at('/', 1).color, at('2').color], [COLORS.bull, COLORS.muted, COLORS.bear]);
  assert.ok(Math.abs(at('3').x1 - at('/').x0) < 1e-6 && Math.abs(at('/').x1 - at('1').x0) < 1e-6, '"3/1" drawn as one word');
  assert.ok(Math.abs(at('0').x1 - at('/', 1).x0) < 1e-6 && Math.abs(at('/', 1).x1 - at('2').x0) < 1e-6, '"0/2" drawn as one word');
  assert.ok(at('CH▲').x1 < at('3').x0 && at('1').x1 < at('BOS▲').x0, 'E: between CH and BOS');
  assert.ok(at('CH▼').x1 < at('0').x0 && at('2').x1 < at('BOS▲', 1).x0, 'I: between CH and BOS');
  for (const t of c.texts.slice(3)) assert.ok(Math.abs((t.y0 + t.y1) / 2 - (L.smc.y + L.smc.h / 2)) < 1e-6, `${t.str}: one line`);
  // 0/0 right after a new CHoCH; none before any CHoCH of that row or without a count
  assert.deepEqual(smcOf(SMC, { external: { up: 0, down: 0 }, internal: { up: 0, down: 0 } }).map((r) => r.count), [{ up: 0, down: 0 }, { up: 0, down: 0 }]);
  assert.deepEqual(smcOf({ external: { bos: 1, choch: 0 }, internal: { bos: 1, choch: 0 } }, COUNTS).map((r) => r.count), [null, null]);
  assert.deepEqual(smcOf(SMC, { external: { up: 2, down: 0 }, internal: null }).map((r) => r.count), [{ up: 2, down: 0 }, null]);
  assert.deepEqual(smcOf(SMC, null).map((r) => r.count), [null, null]);
  assert.deepEqual(smcOf(SMC, { up: 3, down: 1 }).map((r) => r.count), [null, null], 'a bare count belongs to no row');
  assert.deepEqual(smcOf(SMC, { external: { up: -1, down: 2 }, internal: { up: 1.5, down: 2 } }).map((r) => r.count), [null, null]);
  // long counts on both rows: still one line at the very bottom, its text shrunk to fit, at every shape
  const long = smcOf(SMC, { external: { up: 128, down: 97 }, internal: { up: 264, down: 183 } });
  for (const aspect of SHAPES) {
    const d = checkDrawing(model({ smc: long }), aspect, 80, `counts @ ${aspect.toFixed(2)}`);
    const { width, height } = pictureSize(aspect);
    const S = pipLayout(width, height, 80).smc;
    const row = d.texts.slice(3);
    assert.equal(row.map((t) => t.str).join(' '), 'E CH▲ 128 / 97 BOS▲ · I CH▼ 264 / 183 BOS▲');
    for (const t of row) {
      assert.ok(Math.abs((t.y0 + t.y1) / 2 - (S.y + S.h / 2)) < 1e-6, `${t.str}: one line @ ${aspect.toFixed(2)}`);
      assert.ok(t.x0 >= S.x - 0.5 && t.x1 <= S.x + S.w + 0.5, `${t.str}: fits the width @ ${aspect.toFixed(2)}`);
    }
  }
});

test('E / I rows: a BOS from before the latest CHoCH is grey, even its own way; one after it is coloured', () => {
  // E: BOS▲ (candle 5), then a CHoCH▼ and a CHoCH▲ (candle 9): the BOS▲ is older than the CHoCH
  // I: CHoCH▼ (candle 9), then a BOS▼ (candle 12): it confirms the new trend
  const S = { external: { bos: 1, choch: 1, bosT: 5, chochT: 9 }, internal: { bos: -1, choch: -1, bosT: 12, chochT: 9 } };
  assert.deepEqual(smcOf(S).map((r) => [r.key, r.bosOld]), [['E', true], ['I', false]]);
  const c = recorder();
  drawPip(c, model({ smc: smcOf(S) }), { width: 1280, height: 720 });
  const at = (str) => c.texts.find((t) => t.str === str);
  assert.equal(at('BOS▲').color, COLORS.na, 'E: grey');
  assert.equal(at('BOS▼').color, COLORS.bear, 'I: red');
  assert.equal(at('CH▲').color, COLORS.bull);
  // against the CHoCH it is old whatever the times; without times, only against it
  assert.equal(smcOf({ external: { bos: -1, choch: 1, bosT: 12, chochT: 9 } })[0].bosOld, true);
  assert.equal(smcOf({ external: { bos: 1, choch: 1 } })[0].bosOld, false);
  assert.equal(smcOf({ external: { bos: 1, choch: 1, bosT: 5, chochT: null } })[0].bosOld, false);
  // no CHoCH yet: nothing to be older than
  assert.equal(smcOf({ external: { bos: 1, choch: 0, bosT: 5, chochT: null } })[0].bosOld, false);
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
