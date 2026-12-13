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

const { drawPip, pipLayout, cornerPad, CORNER_CSS, COLORS, smcOf, chartOf } = await import('../src/ui/pipDraw.js');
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
const model = (extra = {}) => ({ live: true, chart: chartOf(candles(60), running), smc: smcOf(SMC), ...extra });

test('layout: the chart and one line under it fill the picture inside the corner margin, at every shape', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const radius of [0, 60, 140]) {
      const L = pipLayout(width, height, radius);
      assert.deepEqual(Object.keys(L).sort(), ['chart', 'line', 'pad', 'smc']);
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
        // the chart: its label, the highest and the lowest price of the candles that fit
        assert.equal(strs[0], 'M5');
        const [hi, lo] = strs.slice(1, 3).map((x) => Number(x.replace(',', '')));
        assert.ok(hi > lo && hi >= 100_060 && lo <= 99_990, strs.slice(1, 3).join());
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
  assert.deepEqual(chartOf(recent, null), { label: 'M5', candles: recent, price: null, running: false, ranges: [] });
  assert.deepEqual(chartOf(undefined, { ...running, c: NaN }).candles, []);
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
  const line = c.calls.find(([n, x, , w, h]) => n === 'fillRect' && x === L.chart.x && w === L.chart.w && h === 1);
  assert.ok(line, 'the price line');
  const still = recorder();
  drawPip(still, model({ chart: chartOf(candles(5), null) }), { width: 1280, height: 720 });
  assert.ok(!still.calls.some(([n, x, , w, h]) => n === 'fillRect' && x === L.chart.x && w === L.chart.w && h === 1), 'no line without a running candle');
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

// ---------- the ranges (src/analyzers/range.js) and the E row's breakout count ----------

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
const withRanges = (ranges, extra = {}) => model({ chart: chartOf(CHART, running, 'M5', ranges), smc: smcOf(SMC, { up: 3, down: 1 }), ...extra });
/** The chart's candle area, as candleChart lays it out. */
const areaOf = (L) => { const ls = 0.7 * L.line, ps = 0.6 * L.line; return { x: L.chart.x, y: L.chart.y + ls * 1.2, w: L.chart.w, h: L.chart.h - ls * 1.2 - ps * 1.2 }; };
/** Left and right edge of CHART candle j's slot (60 finished + the running one at the right edge). */
const slotOf = (A, slot, j) => [A.x + A.w - (61 - j) * slot, A.x + A.w - (60 - j) * slot];
/** The width of a range's hairline edge at a picture's line size. */
const hair = (L) => Math.max(1, 0.0125 * L.line) + 1e-9;
const DASH = { 1: 'rgba(34,197,139,0.7)', '-1': 'rgba(255,83,103,0.7)' };

test('ranges: hairline edges over their own candles only, a small profile and a POC line each, at every shape', () => {
  const many = [rangeOf(30, 4, outAt(35, 1)), rangeOf(38, 2, outAt(42, -1)), rangeOf(44, 3, outAt(52, 1)), rangeOf(54, 5)];
  for (const aspect of SHAPES) {
    for (const rs of [[rangeOf()], [rangeOf(48, 6, outAt(58, 1))], [rangeOf(48, 6, outAt(59, -1))], many]) {
      checkDrawing(withRanges(rs), aspect, 80, `ranges ${rs.length} @ ${aspect.toFixed(2)}`);
    }
  }
  const c = painter();
  const L = drawPip(c, withRanges([rangeOf()]), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  // the candles are drawn as before: a wick and a body each, nothing of the range among them
  assert.equal(c.calls.filter(([n]) => n === 'rect').length, 2 * Math.min(61, Math.floor(L.chart.w / slot)));
  const candlesAt = c.paints.find((p) => p.op === 'fill').at;
  const edges = c.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.info);
  assert.equal(edges.length, 2, 'a line at the high and one at the low');
  const [x0] = slotOf(A, slot, 48), [, x1] = slotOf(A, slot, 53); // its own candles 48 .. 53
  for (const e of edges) {
    assert.ok(e.at < candlesAt, 'behind the candles');
    assert.ok(Math.abs(e.x - x0) < 1e-6 && Math.abs(e.x + e.w - x1) < 1e-6, 'over its own candles only, even while it runs');
    assert.ok(e.h >= 1 && e.h <= hair(L) && e.h <= 1.5, 'a hairline');
  }
  const profile = c.paints.filter((p) => p.op === 'fillRect' && p.at < candlesAt && ![COLORS.info, COLORS.bg].includes(p.color));
  assert.equal(profile.length, 24, 'one bar a price bin');
  const poc = profile.filter((p) => p.color.startsWith('rgba(245,184,61'));
  assert.equal(poc.length, 1, 'the POC bin is amber');
  assert.ok(profile.every((p) => p.x > x0 && p.x + p.w <= x0 + 0.45 * (x1 - x0) + 2 && p.w > 0), 'from the range\'s left edge, inside it');
  assert.equal(Math.max(...profile.map((p) => p.w)), poc[0].w, 'the POC bar is the longest');
  const line = c.paints.find((p) => p.op === 'fillRect' && p.color === COLORS.poc);
  assert.ok(line && line.at > candlesAt, 'the POC line, over the candles');
  assert.ok(Math.abs(line.x - x0) < 1e-6 && Math.abs(line.x + line.w - x1) < 1e-6);
  assert.ok(line.h > edges[0].h && line.h <= 0.02 * L.line, 'the strongest line, a little more than the edges, still thin');
  const [top, bottom] = edges.map((e) => e.y + e.h / 2).sort((a, b) => a - b);
  const yP = line.y + line.h / 2;
  assert.ok(yP > top && yP < bottom, 'the POC is inside the range');
  for (const p of c.paints.filter((x) => x.op === 'fillRect' && ![COLORS.bg, COLORS.text].includes(x.color))) {
    assert.ok(p.x >= L.chart.x - 1e-6 && p.x + p.w <= L.chart.x + L.chart.w + 1e-6 && p.y >= A.y - 3 && p.y + p.h <= A.y + A.h + 3, 'inside the chart');
  }
  assert.ok(!c.calls.some(([n]) => n === 'moveTo'), 'no breakout mark while it runs');
  assert.ok(!c.paints.some((p) => Object.values(DASH).includes(p.color)), 'no dotted line while it runs');
  // the bigger picture of a desktop window: still hairlines
  const big = painter();
  const LB = drawPip(big, withRanges([rangeOf()]), { width: 2560, height: 1440 });
  assert.ok(big.paints.filter((p) => p.color === COLORS.info).every((e) => e.h <= hair(LB)));
});

test('range breakout: the broken edge green / red, the other grey, a dotted hairline to the breakout candle, a ▲ / ▼ on it', () => {
  for (const [dir, tone] of [[1, COLORS.bull], [-1, COLORS.bear]]) {
    const c = painter();
    const L = drawPip(c, withRanges([rangeOf(48, 6, outAt(58, dir))]), { width: 1280, height: 720 });
    const A = areaOf(L), slot = 0.4 * L.line;
    const candlesAt = c.paints.find((p) => p.op === 'fill').at;
    const [x0] = slotOf(A, slot, 48), [, x1] = slotOf(A, slot, 53);
    const edges = c.paints.filter((p) => p.op === 'fillRect' && p.at < candlesAt && p.w > 3 * slot && p.h <= hair(L));
    assert.equal(edges.length, 2);
    const [top, bottom] = edges.sort((a, b) => a.y - b.y);
    assert.equal((dir > 0 ? top : bottom).color, tone, 'the broken edge');
    assert.match((dir > 0 ? bottom : top).color, /^rgba\(138,147,166/, 'the other edge grey');
    for (const e of edges) assert.ok(Math.abs(e.x - x0) < 1e-6 && Math.abs(e.x + e.w - x1) < 1e-6, 'the range keeps its size');
    const mid = slotOf(A, slot, 58)[0] + slot / 2;
    const dashes = c.paints.filter((p) => p.color === DASH[dir]);
    assert.ok(dashes.length >= 5, `${dashes.length} dashes`);
    const broken = dir > 0 ? top : bottom;
    for (const d of dashes) {
      assert.ok(d.at < candlesAt && d.x >= x1 && d.x + d.w <= mid + 1e-6, 'between the range and the breakout candle');
      assert.ok(Math.abs(d.y - broken.y) < 1e-6 && d.h === broken.h, 'on the broken level, a hairline');
      assert.ok(d.w <= 0.08 * L.line + 1e-9, 'dotted');
    }
    const pocAt = c.paints.find((p) => p.op === 'fillRect' && p.color === COLORS.poc).at;
    const mark = c.paints.filter((p) => p.op === 'fill' && p.at > pocAt);
    assert.equal(mark.length, 1);
    assert.equal(mark[0].color, tone);
    const xs = c.calls.filter(([n]) => n === 'moveTo' || n === 'lineTo').map(([, x]) => x);
    assert.ok(xs.every((x) => Math.abs(x - mid) <= 0.2 * L.line), 'on the breakout candle');
    const ys = c.calls.filter(([n]) => n === 'moveTo' || n === 'lineTo').map(([, , y]) => y);
    assert.ok(ys.every((y) => y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6), 'inside the chart');
  }
  // broken on the candle right after it: no dotted line, only the mark
  const next = painter();
  drawPip(next, withRanges([rangeOf(48, 6, outAt(54, 1))]), { width: 1280, height: 720 });
  assert.ok(!next.paints.some((p) => p.color === DASH[1]));
  assert.equal(next.calls.filter(([n]) => n === 'moveTo').length, 1);
});

test('every range since the latest E CHoCH at once, each as it was found; bad ones are left out', () => {
  const rs = [rangeOf(30, 4, outAt(35, 1)), rangeOf(38, 2, outAt(42, -1)), rangeOf(44, 3, outAt(52, 1)), rangeOf(54, 5)];
  const c = painter();
  const L = drawPip(c, withRanges(rs), { width: 1280, height: 720 });
  const A = areaOf(L), slot = 0.4 * L.line;
  const lines = c.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.poc);
  assert.equal(lines.length, 4, 'a POC line each');
  rs.forEach((r, k) => {
    const i0 = CHART.findIndex((b) => b.t === r.start);
    const [x0] = slotOf(A, slot, i0), [, x1] = slotOf(A, slot, i0 + r.n - 1);
    assert.ok(Math.abs(lines[k].x - x0) < 1e-6 && Math.abs(lines[k].x + lines[k].w - x1) < 1e-6, `range ${k}: over its ${r.n} candles`);
  });
  const pocAt = lines[0].at;
  assert.deepEqual(c.paints.filter((p) => p.op === 'fill' && p.at > pocAt).map((p) => p.color), [COLORS.bull, COLORS.bear, COLORS.bull], 'a mark on each breakout');
  assert.ok(c.paints.some((p) => p.color === DASH[1]) && c.paints.some((p) => p.color === DASH[-1]));
  assert.equal(c.paints.filter((p) => p.color === COLORS.info).length, 2, 'only the newest runs (blue)');
  // the model keeps the good ones, in order
  const bad = [{ ...rs[0], hi: NaN }, { ...rs[1], hi: 1, lo: 2 }, { ...rs[2], end: undefined }, null, rs[3]];
  assert.deepEqual(chartOf(CHART, running, 'M5', bad).ranges, [rs[3]]);
  assert.deepEqual(chartOf(CHART, running, 'M5', null).ranges, []);
});

test('ranges off the chart: begun earlier = cut at the left edge and whole on the scale; broken earlier = not drawn', () => {
  // the chart shows candles 22 .. 59 and the running one at 1280 × 720
  const old = { ...rangeOf(15, 12), hi: 100_400, lo: 99_500, poc: 99_900 };
  const c = painter();
  const L = drawPip(c, withRanges([old]), { width: 1280, height: 720 });
  const strs = c.texts.map((t) => t.str);
  assert.deepEqual(strs.slice(1, 3), ['100,400', '99,500'], 'the scale holds the whole range');
  const edges = c.paints.filter((p) => p.op === 'fillRect' && p.color === COLORS.info);
  assert.equal(edges.length, 2);
  for (const e of edges) assert.ok(Math.abs(e.x - L.chart.x) < 1e-6, 'cut at the left edge');
  // broken before the first candle shown: nothing of it, the scale is the candles' own
  const gone = painter();
  drawPip(gone, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, out: { t: CHART[12].t, dir: 1 } }]), { width: 1280, height: 720 });
  assert.ok(!gone.paints.some((p) => [COLORS.poc, COLORS.info, DASH[1]].includes(p.color)), 'nothing of it is drawn');
  const scale = gone.texts.map((t) => t.str).slice(1, 3).map((x) => Number(x.replace(',', '')));
  assert.ok(scale[0] < 100_400 && scale[1] > 99_500, 'the scale is the candles\' own');
  // its candles off the chart, its breakout on it: the dotted line from the left edge and the mark;
  // only the broken level joins the scale
  const late = painter();
  const LL = drawPip(late, withRanges([{ ...rangeOf(5, 4), hi: 100_400, lo: 99_500, out: { t: CHART[30].t, dir: 1 } }]), { width: 1280, height: 720 });
  assert.ok(!late.paints.some((p) => p.color === COLORS.poc || p.color === COLORS.bull && p.w > 0.1 * LL.line), 'no box, no POC');
  const dashes = late.paints.filter((p) => p.color === DASH[1]);
  assert.ok(dashes.length >= 3 && Math.abs(dashes[0].x - LL.chart.x - 0.03 * LL.line) < 1e-6);
  const s2 = late.texts.map((t) => t.str).slice(1, 3).map((x) => Number(x.replace(',', '')));
  assert.ok(s2[0] === 100_400 && s2[1] > 99_500, `${s2}`);
  assert.equal(late.calls.filter(([n]) => n === 'moveTo').length, 1, 'its mark');
});

test('E row: the breakouts since the latest E CHoCH, "3/1" after CH (green / grey / red), on E only', () => {
  const rows = smcOf(SMC, { up: 3, down: 1 });
  assert.deepEqual(rows.map((r) => r.count), [{ up: 3, down: 1 }, null]);
  const c = recorder();
  drawPip(c, model({ smc: rows }), { width: 1280, height: 720 });
  const strs = c.texts.map((t) => t.str);
  assert.deepEqual(strs.slice(3), ['E', 'CH▲', '3', '/', '1', 'BOS▲', '·', 'I', 'CH▼', 'BOS▲']);
  const at = (s) => c.texts.find((t) => t.str === s);
  assert.deepEqual(['3', '/', '1'].map((s) => at(s).color), [COLORS.bull, COLORS.muted, COLORS.bear]);
  assert.ok(Math.abs(at('3').x1 - at('/').x0) < 1e-6 && Math.abs(at('/').x1 - at('1').x0) < 1e-6, '"3/1" drawn as one word');
  assert.ok(at('CH▲').x1 < at('3').x0 && at('1').x1 < at('BOS▲').x0, 'between CH and BOS');
  // 0/0 right after a new E CHoCH; none before any E CHoCH or without a count
  assert.deepEqual(smcOf(SMC, { up: 0, down: 0 })[0].count, { up: 0, down: 0 });
  assert.equal(smcOf({ ...SMC, external: { bos: 1, choch: 0 } }, { up: 2, down: 0 })[0].count, null);
  assert.equal(smcOf(SMC, null)[0].count, null);
  assert.equal(smcOf(SMC, { up: -1, down: 2 })[0].count, null);
  assert.equal(smcOf(SMC, { up: 1.5, down: 2 })[0].count, null);
  // long counts still fit the line at every shape
  for (const aspect of SHAPES) checkDrawing(model({ smc: smcOf(SMC, { up: 128, down: 97 }) }), aspect, 80, `count @ ${aspect.toFixed(2)}`);
});
