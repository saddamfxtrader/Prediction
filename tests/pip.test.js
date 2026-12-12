import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The phone's floating window (video Picture-in-Picture): the M5 chart, the M5 E / I line and
 * the M15 section line with the time to the M15 close, the layout and the drawing. The drawing runs on a fake 2D context that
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
const model = (extra = {}) => ({ live: true, chart: chartOf(candles(60), running), smc: smcOf(SMC), section: { up: 31, down: 19, pct: 62 }, m15Left: 462, ...extra });

test('layout: the chart and two lines under it fill the picture inside the corner margin, at every shape', () => {
  for (const aspect of SHAPES) {
    const { width, height } = pictureSize(aspect);
    for (const radius of [0, 60, 140]) {
      const L = pipLayout(width, height, radius);
      for (const r of [L.chart, L.smc, L.section]) {
        assert.equal(r.x, L.pad);
        assert.equal(r.w, width - 2 * L.pad);
        assert.ok(r.h > 0, `${aspect}`);
      }
      assert.equal(L.chart.y, L.pad);
      assert.ok(L.smc.y > L.chart.y + L.chart.h, 'a gap under the chart');
      assert.equal(L.section.y, L.smc.y + L.smc.h);
      assert.equal(L.section.y + L.section.h, height - L.pad);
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

test('drawing: only the M5 chart, the E / I line and the M15 line, clear of the corners, at every shape', () => {
  for (const aspect of SHAPES) {
    for (const [name, m] of [['data', model()], ['empty', {}], ['no votes', model({ section: { up: 0, down: 0, pct: null } })]]) {
      const c = checkDrawing(m, aspect, 80, `${name} @ ${aspect.toFixed(2)}`);
      const strs = c.texts.map((t) => t.str);
      if (name === 'empty') assert.ok(strs.includes('no data yet'));
      if (name === 'data') {
        // the chart: its label, the highest and the lowest price of the candles that fit
        assert.equal(strs[0], 'M5');
        const [hi, lo] = strs.slice(1, 3).map((x) => Number(x.replace(',', '')));
        assert.ok(hi > lo && hi >= 100_060 && lo <= 99_990, strs.slice(1, 3).join());
        assert.deepEqual(strs.slice(3), ['E', 'CH▲', 'BOS▲', '·', 'I', 'CH▼', 'BOS▲', 'M15', '07:42', '▲ 62%', '38% ▼']);
      }
      if (name === 'no votes') assert.deepEqual(strs.slice(-4), ['M15', '07:42', '▲ --%', '--% ▼']);
    }
  }
});

test('E / I rows: the latest CHoCH and BOS; a BOS against the CHoCH is older, so it is grey', () => {
  const rows = smcOf(SMC);
  assert.deepEqual(rows, [
    { key: 'E', choch: 1, bos: 1, bosOld: false },
    { key: 'I', choch: -1, bos: 1, bosOld: true },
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

test('M15 line: green Up share and red Down share, the bar split the same way', () => {
  const c = recorder();
  const L = drawPip(c, model(), { width: 1280, height: 720 });
  const up = c.texts.find((t) => t.str === '▲ 62%'), down = c.texts.find((t) => t.str === '38% ▼');
  assert.equal(up.color, COLORS.bull);
  assert.equal(down.color, COLORS.bear);
  const bar = c.calls.filter(([n, , y]) => n === 'fillRect' && y > L.section.y && y < L.section.y + L.section.h);
  assert.equal(bar.length, 2, 'the whole bar in red, its Up part in green over it');
  assert.ok(Math.abs(bar[1][3] / bar[0][3] - 0.62) < 1e-9);
  assert.ok(bar[0][1] > up.x1 && bar[0][1] + bar[0][3] < down.x0, 'between the two shares');
  const none = recorder();
  drawPip(none, model({ section: { pct: null } }), { width: 1280, height: 720 });
  assert.equal(none.calls.filter(([n, , y]) => n === 'fillRect' && y > L.section.y).length, 1, 'an empty grey bar');
});

test('M15 line: the time to the M15 close, a little smaller, right after the label', () => {
  const at = (m15Left) => {
    const c = recorder();
    drawPip(c, model({ m15Left }), { width: 1280, height: 720 });
    return c.texts;
  };
  const texts = at(462);
  const label = texts.find((t) => t.str === 'M15'), time = texts.find((t) => t.str === '07:42');
  const up = texts.find((t) => t.str === '▲ 62%');
  assert.ok(label.x1 < time.x0 && time.x1 < up.x0, 'between the label and the Up share');
  assert.ok(Math.abs(time.size / label.size - 0.8) < 0.01, 'a little smaller'); // sizes are drawn to 0.1 px
  assert.equal(time.color, COLORS.text);
  assert.ok(at(900).some((t) => t.str === '15:00'));
  assert.ok(at(5).some((t) => t.str === '00:05'));
  for (const none of [undefined, null, -1, 1.5, NaN]) {
    assert.ok(!at(none).some((t) => /\d\d:\d\d/.test(t.str)), `no time for ${none}`);
  }
});

test('chart data: finished candles from the context, then the running one; empty without data', () => {
  const recent = candles(3);
  const ch = chartOf([...recent, { ...running, c: 1 }], running);
  assert.deepEqual(ch.candles, [...recent, running], 'a context candle at the running one\'s time is not drawn twice');
  assert.equal(ch.price, running.c);
  assert.equal(ch.running, true);
  assert.equal(ch.label, 'M5');
  assert.deepEqual(chartOf(recent, null), { label: 'M5', candles: recent, price: null, running: false });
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
    m = model({ section: { pct: 63 } });
    t += 250;
    pip.refresh(); // the section moved: painted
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
    assert.ok(ctx.texts.length >= 13);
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
