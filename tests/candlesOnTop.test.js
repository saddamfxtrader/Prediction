import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The chart's candles are drawn last (candleChart in src/ui/pipDraw.js), in the floating window and on the dashboard: no line, mark,
 * word, tile or plate ever hides one, however small the picture is. Over them only the line at the price now (src/ui/priceLine.js), which nothing hides at all. Run on a fake 2D context that notes everything painted, on the real
 * moments of the mockups with every engine on, and with the calls whose plates are the largest.
 */
const { drawPip, chartOf, COLORS, CANDLE_EDGE, CORNER_CSS } = await import('../src/ui/pipDraw.js');
const { PRICE_LINE } = await import('../src/ui/priceLine.js');
const { pictureFrame, PIP_ZOOM } = await import('../src/ui/videoPip.js');

const MOMENTS = JSON.parse(readFileSync(new URL('../mockups/ten-engines/data/moments.json', import.meta.url), 'utf8'));
const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const TONES = [COLORS.bull, COLORS.bear, COLORS.na];

/** A 2D context that notes what is painted, in order: { op, color, alpha, x0, x1, y0, y1, rects: a path of rects alone, or null }. */
function painter() {
  const paints = [], stack = [], keys = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'textAlign', 'globalAlpha'];
  let pts = [], rects = [], other = false;
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: 'left', globalAlpha: 1, paints };
  const add = (op, color, points, own = null) => {
    const X = points.map((p) => p[0]), Y = points.map((p) => p[1]);
    if (X.length) paints.push({ op, color, alpha: c.globalAlpha, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), rects: own });
  };
  const point = (...p) => { other = true; pts.push(...p); }, corners = (x, y, w, h) => [[x, y], [x + w, y + h]], size = () => parseFloat(/([\d.]+)px/.exec(c.font)[1]);
  const word = (op) => (s, x, y) => { const w = c.measureText(s).width, x0 = c.textAlign === 'right' ? x - w : c.textAlign === 'center' ? x - w / 2 : x; add(op, c.fillStyle, corners(x0, y - size() / 2, w, size())); };
  return Object.assign(c, {
    save() { stack.push(keys.map((k) => c[k])); }, restore() { stack.pop().forEach((v, i) => { c[keys[i]] = v; }); },
    beginPath() { pts = []; rects = []; other = false; }, moveTo: (x, y) => point([x, y]), lineTo: (x, y) => point([x, y]), arcTo: (a, b, d, e) => point([a, b], [d, e]),
    quadraticCurveTo: (a, b, d, e) => point([a, b], [d, e]), bezierCurveTo: (a, b, d, e, f, g) => point([a, b], [d, e], [f, g]), arc: (x, y, r) => point([x - r, y - r], [x + r, y + r]),
    rect(x, y, w, h) { pts.push(...corners(x, y, w, h)); rects.push({ x, y, w, h }); },
    fill() { add('fill', c.fillStyle, pts, other ? null : rects); }, stroke() { add('stroke', c.strokeStyle, pts); },
    fillRect(x, y, w, h) { add('fillRect', c.fillStyle, corners(x, y, w, h)); }, strokeRect(x, y, w, h) { add('strokeRect', c.strokeStyle, corners(x, y, w, h)); },
    fillText: word('fillText'), strokeText: word('strokeText'), measureText: (s) => ({ width: String(s).length * 0.6 * size() }),
    createLinearGradient: () => ({ addColorStop() {} }), closePath() {}, clip() {}, setTransform() {}, setLineDash() {}, clearRect() {},
  });
}

const CALLS = [{}, { five: { side: 1, grade: 2, late: false } }, { five: { side: -1, grade: 2, late: false } }];
/** Every picture: the floating window at every shape, the dashboard at the newest candle, scrolled back and on its own price scale. */
function* pictures(change = {}) {
  for (const [name, { pip }] of Object.entries(MOMENTS)) for (const [i, call] of CALLS.entries()) {
    const m = { ...pip, ...call, ...change }, top = Math.max(...pip.chart.candles.slice(-30).map((b) => b.h));
    const sizes = [...SHAPES.map((a) => { const f = pictureFrame(a, 3); return { ...f, radius: (CORNER_CSS * f.width) / 300, zoom: PIP_ZOOM }; }),
      ...[{ offset: 0 }, { offset: 7.4, slot: 21 }, { offset: 0, price: { hi: top, lo: top * 0.997 } }].map((view) => ({ width: 1170, height: 1500, base: 1500, radius: 30, view }))];
    for (const o of sizes) { const c = painter(); yield { c, L: drawPip(c, m, o), m, at: `${name} ${i} ${o.width}x${o.height} ${JSON.stringify(o.view ?? '')}` }; }
  }
}
/** One of the two bars of the line at the price now: its dark edge, then the line. */
const isPrice = (q, L) => q.op === 'fillRect' && q.color === PRICE_LINE.color && Math.abs(q.x1 - L.chart.x - L.chart.w) < 1e-6 && q.x1 - q.x0 > 0.7 * L.chart.w && q.y1 - q.y0 < 0.1 * L.line + 1;
/** The candles' own paints: { ground: its index, tones: theirs }. */
function candlesIn({ c, at }) {
  const ground = c.paints.findIndex((p) => p.op === 'fill' && p.color === COLORS.bg && p.rects?.length > 2);
  assert.ok(ground > 0, `${at}: a ground`);
  const tones = []; for (let i = ground + 1; c.paints[i]?.rects?.length && TONES.includes(c.paints[i].color); i++) tones.push(i);
  assert.ok(tones.length > 0 && tones.length <= 3 && new Set(tones.map((i) => c.paints[i].color)).size === tones.length, `${at}: one fill per colour, right on the ground`);
  return { ground, tones };
}

test('no design is ever over a candle: once the candles are drawn only the line at the price now is painted in the chart, with every engine on, at every shape of the floating window and on the dashboard', () => {
  let under = 0;
  for (const p of pictures()) {
    const { c, L, at } = p, { ground, tones } = candlesIn(p), B = L.chart;
    const meets = (q) => q.x1 > B.x && q.x0 < B.x + B.w && q.y1 > B.y && q.y0 < B.y + B.h;
    const after = c.paints.slice(tones.at(-1) + 1).filter((q) => !isPrice(q, L));
    for (const q of after) assert.ok(!meets(q), `${at}: ${q.op} ${q.color} at ${[q.x0, q.y0, q.x1, q.y1].map(Math.round)} over the candles`);
    // and what used to hide them is still there, under them
    const bodies = tones.flatMap((i) => c.paints[i].rects);
    under += c.paints.slice(1, ground).filter((q) => ['fill', 'fillText'].includes(q.op) && bodies.some((b) => b.x < q.x1 && b.x + b.w > q.x0 && b.y < q.y1 && b.y + b.h > q.y0)).length;
  }
  assert.ok(under > 1000, `${under} paints meet a candle: all of them under it`);
});

test('nothing ever hides the line at the price now: pure white with nothing dark at its sides, whole from side to side, the last thing painted in the chart; thin', () => {
  let drawn = 0;
  for (const live of [true, false]) for (const p of pictures({ live })) {
    const { c, L, at } = p, first = at.includes('offset') ? [] : candlesIn(p).tones.flatMap((i) => c.paints[i].rects), B = L.chart, [line, ...more] = c.paints.map((q, i) => ({ ...q, i })).filter((q) => isPrice(q, L));
    if (!line) { assert.ok(/offset|price/.test(at), `${at}: there`); continue; } // (on the dashboard the price now may be off the scale)
    drawn++;
    assert.deepEqual([more.length, line.color, line.alpha], [0, '#ffffff', live ? 1 : 0.55], at);
    const w = Math.max(1, Math.round(0.025 * L.line)), whole = line.y0 > B.y + 1e-6 && line.y1 < B.y + B.h - 1e-6;
    assert.ok(line.x0 >= B.x - 1e-6 && Math.min(...first.map((r) => r.x), B.x + B.w) >= line.x0 - 1e-6 && Math.abs(line.x1 - B.x - B.w) < 1e-6 && line.y0 >= B.y - 1e-6 && line.y1 <= B.y + B.h + 1e-6, `${at}: across the chart, never out of it`);
    if (whole) assert.ok(Math.abs(line.y1 - line.y0 - w) < 1e-6 && Number.isInteger(line.y0), `${at}: ${line.y1 - line.y0} px at ${line.y0}: on whole pixels, or it is grey`);
    assert.ok(!c.paints.some((q) => q.op === 'fillRect' && q.color === COLORS.bg && q.x1 - q.x0 > 0.7 * B.w && q.y1 - q.y0 < 0.2 * L.line && q.y1 > line.y0 && q.y0 < line.y1), `${at}: no dark edge`);
    for (const q of c.paints.slice(line.i + 1)) assert.ok(!(q.x1 > line.x0 && q.x0 < line.x1 && q.y1 > line.y0 && q.y0 < line.y1), `${at}: ${q.op} ${q.color} on the line`);
  }
  assert.ok(drawn > 100, `${drawn}`);
});

test('a candle on a plate or a line of its own colour is still told from it: a dark edge round every wick and body, thin, never outside the candles\' box', () => {
  for (const p of pictures()) {
    const { c, L, at } = p, { ground, tones } = candlesIn(p), B = L.chart, e = CANDLE_EDGE * L.line, G = c.paints[ground].rects, near = (a, b) => Math.abs(a - b) < 1e-6;
    assert.ok(e >= 0.8 && e < 3, `${at}: ${e} px`);
    for (const g of G) assert.ok(g.w > 0 && g.h > 0 && g.x >= B.x - 1e-6 && g.x + g.w <= B.x + B.w + 1e-6 && g.y >= B.y - 1e-6 && g.y + g.h <= B.y + B.h + 1e-6, `${at}: in the box`);
    const right = Math.max(...G.map((g) => g.x + g.w)), left = Math.min(...G.map((g) => g.x)), cut = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    for (const b of tones.flatMap((i) => c.paints[i].rects)) {
      const want = { x0: b.x - e, x1: b.x + b.w + e, y0: cut(b.y - e, B.y, B.y + B.h), y1: cut(b.y + b.h + e, B.y, B.y + B.h) };
      if (want.x0 < left || want.x1 > right || want.y1 <= want.y0) continue; // (at the box's sides: cut there, or off it)
      assert.ok(G.some((g) => near(g.x, want.x0) && near(g.x + g.w, want.x1) && near(g.y, want.y0) && near(g.y + g.h, want.y1)), `${at}: the edge of ${JSON.stringify(b)}`);
    }
  }
});

test('data that is not live: the candles are dimmed with the picture, on a ground that is not, so that nothing shines through one', () => {
  for (const p of pictures({ live: false })) {
    const { c, at } = p, { ground, tones } = candlesIn(p);
    assert.equal(c.paints[ground].alpha, 1, at);
    for (const i of tones) assert.ok(c.paints[i].alpha > 0.4 && c.paints[i].alpha < 0.7, at);
  }
});

test('no candle: no ground and no candle is painted, only "no data yet"', () => {
  const c = painter();
  drawPip(c, { live: true, chart: chartOf([], null), smc: [] }, { width: 1280, height: 720 });
  assert.ok(!c.paints.some((p) => p.rects?.length || TONES.includes(p.color) && p.op === 'fill'));
});
