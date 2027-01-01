import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The line at the price now (src/ui/priceLine.js): what is written on the chart makes room for it. That it is white, whole and over everything: tests/candlesOnTop.test.js.
 * Run on the real moments of the mockups, the running candle's price set where the test wants it.
 */
const { PRICE_LINE, priceRoom, clearOfPrice } = await import('../src/ui/priceLine.js');
const { absorbPlace } = await import('../src/ui/absorbDraw.js');
const { drawPip, LEVEL_COLORS, CORNER_CSS } = await import('../src/ui/pipDraw.js');
const { pipFrame, PIP_ZOOM } = await import('../src/ui/videoPip.js');
const MOMENTS = Object.values(JSON.parse(readFileSync(new URL('../mockups/ten-engines/data/moments.json', import.meta.url), 'utf8'))).map((m) => m.pip).filter((m) => m.level);

/** A 2D context that keeps the bars, the filled shapes' boxes and the words. */
function recorder() {
  const bars = [], plates = [], texts = []; let pts = [];
  const c = { font: '10px x', globalAlpha: 1, fillStyle: '', textAlign: 'left', bars, plates, texts };
  const size = () => parseFloat(/([\d.]+)px/.exec(c.font)[1]), own = {
    beginPath() { pts = []; }, moveTo(x, y) { pts.push([x, y]); }, lineTo(x, y) { pts.push([x, y]); }, arcTo(a, b, d, e) { pts.push([a, b], [d, e]); }, rect(x, y, w, h) { pts.push([x, y], [x + w, y + h]); },
    fill() { const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]); plates.push({ color: c.fillStyle, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }); },
    fillRect(x, y, w, h) { bars.push({ color: c.fillStyle, x0: x, x1: x + w, y0: y, y1: y + h }); }, measureText: (s) => ({ width: String(s).length * 0.6 * size() }), createLinearGradient: () => ({ addColorStop() {} }),
    fillText(s, x, y) { texts.push({ s: String(s), y }); } };
  for (const k of ['save', 'restore', 'closePath', 'stroke', 'strokeRect', 'strokeText', 'arc', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo', 'bezierCurveTo', 'translate', 'rotate', 'scale']) c[k] = () => {};
  return Object.assign(c, own);
}
const WALL = { M1: null, M3: null, M5: { side: 1, x: 2, st: 'held' }, M15: null, M30: null, H1: null, H2: null, H4: null };
/** The tall floating window with the price now at p and the running candle from low to high: { line, label, L }. */
function at(m, p, { low = p, high = p, o = p } = {}) {
  const c = recorder(), g = pipFrame(0), old = m.chart.candles, run = { ...old.at(-1), o, c: p, h: high, l: low };
  const L = drawPip(c, { ...m, chart: { ...m.chart, candles: [...old.slice(0, -1), run], price: p, running: true } }, { ...g, radius: (CORNER_CSS * g.width) / 300, zoom: PIP_ZOOM });
  return { L, line: c.bars.filter((b) => b.color === PRICE_LINE.color && b.x1 - b.x0 > 0.7 * L.chart.w).at(-1), label: c.plates.find((q) => q.color === LEVEL_COLORS.tab) };
}
const meet = (a, b) => a.y0 < b.y1 && a.y1 > b.y0;

test('the first place the line leaves free: of every price of the running candle, else of the price now, else the best; no line: the best; no place: null', () => {
  const now = priceRoom(50, { h: 40, l: 70 }, { py: (p) => p, area: { x: 0, w: 100 }, line: 20 }), r = (PRICE_LINE.width / 2 + PRICE_LINE.edge + PRICE_LINE.air) * 20, box = (y0, y1) => ({ y0, y1 });
  assert.deepEqual(now, { at: { x0: 0, x1: 100, y0: 50 - r, y1: 50 + r }, candle: { x0: 0, x1: 100, y0: 40 - r, y1: 70 + r } });
  const [on, by, off] = [box(45, 55), box(56, 66), box(80, 90)];
  assert.equal(clearOfPrice([on, by, off], now), off);
  assert.equal(clearOfPrice([on, by], now), by);
  assert.equal(clearOfPrice([on], now), on);
  assert.equal(clearOfPrice([on, off], null), on);
  assert.equal(clearOfPrice([], now), null);
  assert.equal(clearOfPrice([], null), null);
});

test('the key level\'s label: the line at the price now never crosses it, wherever the price is; away from the price it stands where it always stood', () => {
  let moved = 0, stayed = 0;
  for (const m of MOMENTS) {
    const list = m.chart.candles.slice(-40), hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l)), step = (hi - lo) / 90;
    for (let p = lo; p <= hi; p += step) {
      const { line, label, L } = at(m, p);
      assert.ok(line && label);
      assert.ok(!meet(line, label), `price ${p}, level ${m.level.price}`);
      const far = Math.abs(p - m.level.price) / (hi - lo) > 0.25; // (then the label stands as without a line)
      if (!far) { moved++; continue; }
      const still = recorder(), g = pipFrame(0); drawPip(still, { ...m, chart: { ...m.chart, candles: [...m.chart.candles.slice(0, -1), { ...m.chart.candles.at(-1), o: p, c: p, h: p, l: p }], price: p, running: false } }, { ...g, radius: (CORNER_CSS * g.width) / 300, zoom: PIP_ZOOM });
      const was = still.plates.find((q) => q.color === LEVEL_COLORS.tab); if (Math.abs(label.y0 - was.y0) < 1e-6) stayed++; else assert.ok(Math.abs(label.y0 - was.y0) < L.line && meet({ y0: was.y0 - 0.1 * L.line, y1: was.y1 + 0.1 * L.line }, line), 'moved only for the line');
    }
  }
  assert.ok(moved > 20 && stayed > 100, `${moved} ${stayed}`);
});

test('the label does not go to and fro with the trades: while the running candle has been at the level, it stays where it made room', () => {
  for (const m of MOMENTS) {
    const list = m.chart.candles.slice(-40), span = Math.max(...list.map((b) => b.h)) - Math.min(...list.map((b) => b.l)), P = m.level.price, far = P + 0.01 * span, near = P - 0.005 * span, seen = new Set();
    for (let k = 0; k <= 10; k++) seen.add(Math.round(at(m, near + ((far - near) * k) / 10, { low: near, high: far, o: far }).label.y0 * 100));
    assert.equal(seen.size, 1, `level ${P}: ${[...seen]}`);
  }
});

test('the label\'s eight tiles: under the label, over it when the line at the price now would cross them there, beside it when both are taken', () => {
  const tab = { x0: 0, x1: 300, y0: 200, y1: 240 }, area = { x: 0, y: 0, w: 900, h: 600 }, line = 90, G = { tab, area, right: 900, line, rows: [] }, room = (y, h = y, l = y) => priceRoom(y, { h, l }, { py: (p) => p, area, line });
  const place = (now) => absorbPlace({}, WALL, { ...G, now }), under = place(null);
  assert.ok(under.y0 > tab.y1);
  assert.deepEqual(place(room(100)), under, 'the price elsewhere');
  assert.ok(place(room(under.y0 + 10)).y1 < tab.y0, 'over it');
  const beside = place(room(under.y0 + 10, tab.y0 - 20, under.y0 + 10)); // (this candle has been over the label and under it)
  assert.ok(!meet(beside, room(under.y0 + 10).at), 'never on the price now');
});
