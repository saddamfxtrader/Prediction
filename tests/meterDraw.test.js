import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, CORNER_CSS, METER_LINES, pipLayout, COLORS, SMC_H, TREND_H } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';
import { boardHeight, boardBase } from '../src/ui/chartBoard.js';
import { METER, METER_H, METER_COLORS } from '../src/ui/meterDraw.js';
import { leanMeter, BOXES } from '../src/analyzers/lean.js';
import { scene, MOMENTS } from './meterScene.js';

/* The meter's drawing (src/ui/meterDraw.js) in the picture (src/ui/pipDraw.js), at eight real moments and in every shape the floating window and the page have, on a fake 2D context that keeps where everything went. */
const NOW = Date.UTC(2026, 11, 19, 16, 0, 2), env = scene(NOW); await env.ask(); const TIMES = env.whole(), IDS = Object.keys(MOMENTS);
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
/** Its marks { kind, box, color, … }; the box of a word turned on its side is turned too. */
function recorder() {
  const marks = [], stack = [], c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'middle', globalAlpha: 1, marks, stack }; let path = [], move = [0, 0], turned = false;
  const size = () => parseFloat(/([\d.]+)px/.exec(c.font)[1]), num = (...a) => a.forEach((x) => { if (typeof x === 'number') assert.ok(Number.isFinite(x)); }), put = (m) => marks.push({ ...m, alpha: c.globalAlpha });
  const box = () => ({ x0: Math.min(...path.map((p) => p[0])), x1: Math.max(...path.map((p) => p[0])), y0: Math.min(...path.map((p) => p[1])), y1: Math.max(...path.map((p) => p[1])) });
  c.measureText = (s) => ({ width: String(s).length * 0.6 * size() }); c.save = () => { stack.push([STATE.map((k) => c[k]), move, turned]); }; c.restore = () => { const [s, m, t] = stack.pop(); STATE.forEach((k, i) => { c[k] = s[i]; }); move = m; turned = t; };
  c.translate = (x, y) => { move = [move[0] + x, move[1] + y]; }; c.rotate = () => { turned = true; }; c.createLinearGradient = () => ({ addColorStop() {} });
  c.fillText = (s, x, y) => { num(x, y); const z = size(), w = String(s).length * 0.6 * z, a = c.textAlign === 'center' ? w / 2 : c.textAlign === 'right' ? w : 0, X = x + move[0], Y = y + move[1]; put({ kind: 'text', str: String(s), size: z, color: c.fillStyle, ...(turned ? { x0: X - 0.42 * z, x1: X + 0.42 * z, y0: Y - w / 2, y1: Y + w / 2 } : { x0: X - a, x1: X - a + w, y0: Y - 0.42 * z, y1: Y + 0.42 * z }) }); };
  c.fillRect = (x, y, w, h) => { num(x, y, w, h); put({ kind: 'rect', x0: x, x1: x + w, y0: y, y1: y + h, color: c.fillStyle }); }; c.fill = () => { if (path.length) put({ kind: 'fill', ...box(), n: path.length, pts: path.slice(), color: c.fillStyle }); }; c.stroke = () => { if (path.length) put({ kind: 'stroke', ...box(), n: path.length, color: c.strokeStyle, width: c.lineWidth }); };
  c.strokeRect = (x, y, w, h) => { num(x, y, w, h); put({ kind: 'strokeRect', x0: x, x1: x + w, y0: y, y1: y + h, color: c.strokeStyle }); };
  c.beginPath = () => { path = []; }; for (const n of ['moveTo', 'lineTo']) c[n] = (x, y) => { num(x, y); path.push([x, y]); }; c.arcTo = (...a) => { num(...a); path.push([a[0], a[1]], [a[2], a[3]]); }; c.arc = (x, y, r) => { num(x, y, r); path.push([x - r, y - r], [x + r, y + r]); }; c.rect = (x, y, w, h) => { num(x, y, w, h); path.push([x, y], [x + w, y + h]); };
  c.quadraticCurveTo = (...a) => { path.push([a[2], a[3]]); }; c.bezierCurveTo = (...a) => { path.push([a[4], a[5]]); }; for (const n of ['closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'strokeText']) c[n] = () => {};
  return c;
}
/** The picture's shapes: the floating window's, and the page's chart on three phones and a wide screen. */
const FRAMES = [...[16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39].map((a) => { const f = pictureFrame(a, METER_LINES); return { name: a.toFixed(2), ...f, radius: (CORNER_CSS * f.width) / 300, zoom: PIP_ZOOM }; }),
  ...[[360, 560, 3], [396, 700, 2.625], [480, 800, 2.625], [1280, 700, 1]].map(([w, fill, dpr]) => { const h = Math.round(boardHeight(w, fill, dpr) * dpr); return { name: `page ${w}`, width: Math.round(w * dpr), height: h, base: boardBase(Math.round(w * dpr), h), radius: 10 * dpr, view: { offset: 0 } }; })];
/** The app's model at one of the moments (src/main.js): the chart as it was there and the meter. */
const model = (id, more = {}, said = {}) => { const { pip, raw } = MOMENTS[id]; return { live: pip.live, status: pip.status, chart: pip.chart, trendlines: pip.trendlines, smcSignal: pip.smcSignal, meter: leanMeter({ ...pip, ...said }, TIMES, raw), ...more }; };
const draw = (m, f) => { const c = recorder(), L = drawPip(c, m, f); assert.equal(c.stack.length, 0); return { marks: c.marks, L, texts: c.marks.filter((k) => k.kind === 'text') }; };
const on = (a, b, e = 0.5) => a.x1 > b.x0 + e && a.x0 < b.x1 - e && a.y1 > b.y0 + e && a.y0 < b.y1 - e, under = (r) => r.texts.filter((t) => (t.y0 + t.y1) / 2 > r.L.rows[0].y);

test('in every shape: under the chart every word whole inside the picture, none on another, and the page has one row for it all', () => {
  for (const f of FRAMES) for (const id of IDS) {
    const r = draw(model(id), f), list = under(r), where = `${f.name} ${id}`; assert.equal(r.L.rows.length, 1); assert.ok(Math.abs(r.L.rows[0].h - METER_H * r.L.line) <= 1, where); assert.ok(list.length > 90, where);
    for (const t of list) assert.ok(t.x0 >= 0 && t.x1 <= f.width && t.y1 <= f.height, `${where}: ${t.str} ${t.x0} ${t.x1}`);
    list.forEach((a, i) => { for (const b of list.slice(i + 1)) assert.ok(!on(a, b), `${where}: "${a.str}" on "${b.str}"`); });
  }
});

test('every signal has its place and its name in every picture, and every timeframe from M1 to H4 its column', () => {
  for (const f of FRAMES) for (const id of IDS) {
    const said = under(draw(model(id), f)).map((t) => t.str), want = ['NOW', 'RETURN', ...BOXES.flatMap((b) => [b.id, ...b.of]), 'M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4', 'ALL', 'MICRO', 'MIDDLE', 'MAIN', 'I', 'E', 'LINE', 'RANGE', 'FOOT', 'PATTERN', 'NAME', 'CONFIRM', 'CANCEL', 'ALSO'];
    for (const w of want) assert.ok(said.includes(w), `${f.name} ${id}: ${w}`);
  }
});

test('the answers: the number, the arrow and the colour of their side; full only when strong; none leans: a bar and grey', () => {
  const C = METER_COLORS, f = FRAMES[0]; for (const id of IDS) {
    const m = model(id), r = draw(m, f), boxes = r.L.line; for (const [q, name] of [[m.meter.now, 'NOW'], [m.meter.back, 'RETURN']]) {
      const word = under(r).filter((t) => t.str === name).sort((a, b) => b.size - a.size)[0], n = under(r).filter((t) => t.str === String(Math.abs(q.v)) && Math.abs((t.y0 + t.y1) / 2 - (word.y0 + word.y1) / 2) < 1 && t.x1 < 0.32 * f.width); assert.equal(n.length, 1, `${id} ${name}`); assert.ok(n[0].size > 0.4 * boxes, 'large');
      const ground = r.marks.filter((k) => k.kind === 'fill' && k.n > 6 && k.x0 < word.x0 && k.x1 > n[0].x1 && k.y0 < word.y0 && k.y1 > word.y1).at(-1), color = q.side > 0 ? C.up : C.down; assert.equal(ground.color === color, q.side !== 0 && q.strong, `${id} ${name}`);
      const heads = r.marks.filter((k) => k.kind === 'fill' && k.n === 3 && k.x1 < word.x0 && k.y0 < word.y1 && k.y1 > word.y0); assert.equal(heads.length, q.side ? 1 : 0, `${id} ${name}`); if (q.side) assert.equal(Math.sign(heads[0].pts[0][1] - heads[0].pts[2][1]), q.side, 'its tip up or down');
    }
  }
});

test('a bar goes up for up and down for down, as long as its number, and its number stands in the empty half', () => {
  const C = METER_COLORS, f = FRAMES[0]; let seen = 0;
  for (const id of IDS) { const m = model(id), r = draw(m, f), list = under(r); for (const name of BOXES.flatMap((b) => b.of)) {
    const x = m.meter.boxes[name], label = list.find((t) => t.str === name), mid = (label.x0 + label.x1) / 2; if (x.p || x.v === null || Math.abs(x.v) < 10) continue; seen++;
    const bar = r.marks.find((k) => k.kind === 'rect' && [C.up, C.down].includes(k.color) && Math.abs((k.x0 + k.x1) / 2 - mid) < 1 && k.y1 < label.y0 && k.y0 > label.y0 - 1.1 * r.L.line), n = list.find((t) => t.str === String(Math.abs(x.v)) && Math.abs((t.x0 + t.x1) / 2 - mid) < 1 && t.y1 < label.y0 && t.y0 > label.y0 - 1.1 * r.L.line);
    assert.ok(bar && n, `${id} ${name}`); assert.equal(bar.color, x.v > 0 ? C.up : C.down); assert.equal(n.color, bar.color); assert.equal(x.v > 0 ? n.y0 >= bar.y1 - 1 : n.y1 <= bar.y0 + 1, true, `${id} ${name}: the empty half`);
  } }
  assert.ok(seen > 40);
});

test('the chart has what it had and nothing of the engines: no trend lines, no rows, no plates; candles, ranges, trendlines and CHoCH / BOS as ever', () => {
  for (const f of FRAMES) for (const id of IDS) {
    const r = draw(model(id), f), chart = r.texts.filter((t) => t.y0 > r.L.chart.y && (t.y0 + t.y1) / 2 < r.L.rows[0].y).map((t) => t.str); for (const t of chart) assert.doesNotMatch(t, /DOUBLE|TRIPLE|FLAG|WEDGE|ENGULF|INSIDE|^(TREND|RANGE|DIP|BUY|SELL|BSL|SSL|DIV\??)$/, `${f.name} ${id}`);
    assert.ok(r.marks.filter((k) => k.kind === 'fill' && k.n > 6 && [COLORS.bull, COLORS.bear].includes(k.color) && k.y1 < r.L.rows[0].y).reduce((n, k) => n + k.n / 2, 0) >= 20, `${f.name} ${id}: the candles`);
  }
});

test('SMC Confluence says on the chart what it said there with the Footprint\'s column over it, in every shape: the same words, as large, and the same ways and bar', () => {
  const { foot, whale, smc, trend, rsi, flow, patternScore } = MOMENTS.down.pip, own = (a, b) => { const left = new Map(), key = (k) => JSON.stringify(k); for (const k of b.marks) left.set(key(k), (left.get(key(k)) ?? 0) + 1); return a.marks.filter((k) => { const n = left.get(key(k)) ?? 0; if (n) left.set(key(k), n - 1); return !n; }); };
  for (const [i, f] of FRAMES.entries()) for (const id of IDS) {
    const m = model(id, { trendlines: undefined }), was = { live: true, status: m.status, chart: m.chart, foot, whale, smc, trend, rsi, flow, patternScore }, g = f.view ? f : { ...pictureFrame([16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39][i], 3), radius: f.radius, zoom: PIP_ZOOM };
    const now = own(draw(m, f), draw({ ...m, smcSignal: null }, f)), then = own(draw({ ...was, smcSignal: m.smcSignal }, g), draw(was, g)), words = (l) => l.filter((k) => k.kind === 'text' && !/^M\d|BOS|CHoCH/.test(k.str)).flatMap((k) => (f.width > 1.5 * f.height && f.view ? k.str.split(' ') : [k.str])).sort(); // (a wide page's chart is higher than it was, so the strip has room for the count too)
    assert.ok(words(now).length > 0, `${f.name} ${id}`); assert.deepEqual(words(now), words(then), `${f.name} ${id}`); const sizes = (l) => l.filter((k) => k.kind === 'text' && /^(SMC|SMC \d.*|\d+\/10)$/.test(k.str)).map((k) => Math.round(k.size)); if (!f.view || f.width < f.height) sizes(now).forEach((s, k) => assert.ok(Math.abs(s - sizes(then)[k]) <= 1, `${f.name} ${id}`));
  }
});

test('the chart\'s top line: how restless it is, an event that is near and the ±%, none on another, clear of the label, the badge and the time left', () => {
  for (const f of FRAMES) for (const id of IDS) for (const event of [null, { name: 'CPI', m: 12, hot: true, left: 0.4 }, { name: 'FOMC', m: -5, hot: true, left: 0.4 }]) {
    const r = draw(model(id, {}, { event }), f), top = r.texts.filter((t) => t.y1 < r.L.chart.y + 1), where = `${f.name} ${id} ${event?.name}`, said = top.map((t) => t.str); top.forEach((a, i) => { for (const b of top.slice(i + 1)) assert.ok(!on(a, b), `${where}: "${a.str}" on "${b.str}"`); });
    assert.ok(said.includes('M5') && said.includes('VOL'), where); if (event) assert.ok(said.some((t) => t.startsWith(event.name)), where); else assert.ok(said.some((t) => t.startsWith('±')), where);
  }
});

test('not live: every name is there, no number and no side', () => {
  for (const f of FRAMES) { const r = draw({ ...model('down'), live: false, status: 'offline', meter: leanMeter({ live: false }) }, f), said = under(r).map((t) => t.str); assert.ok(said.includes('NOW') && said.includes('H4')); assert.ok(said.every((t) => !/^\d\d+$|%/.test(t)), said.join()); assert.ok(r.marks.filter((k) => k.y0 > r.L.rows[0].y).every((k) => ![METER_COLORS.up, METER_COLORS.down].includes(k.color) )); }
  const none = draw({ live: false, status: 'loading', smcSignal: null, meter: leanMeter({ live: false }) }, FRAMES[0]); assert.ok(none.texts.some((t) => t.str === 'NOW'), 'also before the first candle');
});

/** The columns of the table: { M1: { x0, x1, mid } … H4, ALL }, from the heads' places. */
const columns = (r) => { const head = r.texts.filter((t) => ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4', 'ALL'].includes(t.str) && t.y0 > r.L.rows[0].y + 3 * r.L.line), list = ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4'], frame = r.marks.filter((k) => k.kind === 'stroke' && k.n > 6 && k.y1 - k.y0 > 4 * r.L.line).at(-1), cw = frame.x1 - frame.x0; assert.equal(head.length, 9); return Object.fromEntries(list.map((id, i) => [id, { x0: frame.x0 + (i - 2) * cw, x1: frame.x0 + (i - 1) * cw }])); };
/** What stands in a timeframe's cells in the rows NAME … ALSO, from the top down. */
const told = (r, id, from = 'NAME') => { const C = columns(r)[id], y = under(r).find((t) => t.str === from), last = under(r).find((t) => t.str === 'ALSO'), pattern = under(r).find((t) => t.str === 'PATTERN'); return under(r).filter((t) => (t.x0 + t.x1) / 2 > C.x0 && (t.x0 + t.x1) / 2 < C.x1 && t.y0 > pattern.y1 && t.y1 < last.y1 + 0.2 * r.L.line && y).sort((a, b) => a.y0 - b.y0); };
const num = (p) => Math.round(p).toLocaleString('en-US');

test('the patterns of M1 to H4: each with its whole name, the price that confirms it, the one that ends it and a second one, in its own column; at the right the total and how many go up and down', () => {
  let names = 0, seconds = 0; for (const f of FRAMES) for (const id of IDS) {
    const m = model(id), r = draw(m, f), where = `${f.name} ${id}`; for (const t of m.meter.times) {
      const list = told(r, t.id).map((k) => k.str), q = t.detail; if (!q) { assert.deepEqual(list, ['–'], `${where} ${t.id}`); continue; }
      const name = q.name ?? '–', words = name.includes(' ') ? 2 : 1, prices = q.yes !== null ? [`✓${num(q.yes)}`, `✕${num(q.no)}`] : q.edges ? [`▲${num(q.edges[0])}`, `▼${num(q.edges[1])}`] : ['–', '–'];
      assert.equal(list.slice(0, words).join(' '), name, `${where} ${t.id}`); assert.deepEqual(list.slice(words), [...prices, q.also ? q.also.code : '–'], `${where} ${t.id}`); names += q.name !== null; seconds += q.also !== null;
    }
    const all = under(r).filter((t) => t.x0 > columns(r).H4.x1 - 1 && t.y0 > under(r).find((k) => k.str === 'PATTERN').y0 - 0.2 * r.L.line).map((t) => t.str), v = m.meter.table.PATTERN; assert.deepEqual(all, [v === null ? '--' : String(Math.abs(Math.round(v))), String(m.meter.patterns.up), String(m.meter.patterns.down)], where);
  }
  assert.ok(names > 200 && seconds > 50, `${names} ${seconds}`);
});

test('nothing of the patterns is ever cut: the longest names and six-digit prices stay whole inside their own cells and clear of the window\'s round corners, in every shape', () => {
  const N = ['HEAD & SHOULDERS', 'FAILED BREAKDOWN', 'BULL ENGULFING', 'DOUBLE BOTTOM', 'TRIPLE BOTTOM', 'SWEEP OF HIGHS', 'SHOOTING STAR', 'DESC TRIANGLE'];
  for (const f of FRAMES) {
    const m = model('down'); m.meter = { ...m.meter, patterns: { up: 8, down: 8 }, table: { ...m.meter.table, PATTERN: -100 }, times: m.meter.times.map((t, i) => ({ ...t, pattern: { code: ['H&S', 'FAKE', 'PENN', 'STAR'][i % 4], dir: i % 2 ? 1 : -1, st: ['done', 'ready', 'form'][i % 3] }, detail: { name: N[i], yes: 128888, no: 124444, over: true, edges: null, also: { code: ['PENN', 'STAR', 'FAKE'][i % 3], dir: -1, st: 'ready' } } })) };
    const r = draw(m, f), C = columns(r), list = under(r); m.meter.times.forEach((t, i) => { const own = told(r, t.id); assert.equal(own.length, 5, `${f.name} ${t.id}`); assert.equal(`${own[0].str} ${own[1].str}`, N[i]); for (const k of own) assert.ok(k.x0 > C[t.id].x0 && k.x1 < C[t.id].x1, `${f.name} ${t.id}: ${k.str}`); });
    list.forEach((a, i) => { for (const b of list.slice(i + 1)) assert.ok(!on(a, b), `${f.name}: "${a.str}" on "${b.str}"`); });
    const R = f.radius; for (const t of list) for (const x of [t.x0, t.x1]) { const dx = Math.max(R - x, x - (f.width - R), 0), dy = Math.max(t.y1 - (f.height - R), 0); assert.ok(t.y1 <= f.height && (dx === 0 || dy === 0 || Math.hypot(dx, dy) <= R), `${f.name}: ${t.str} in a round corner`); }
  }
});

test('a price that price is beyond now is white, one it has yet to reach is soft; before there is data the cells are empty and nothing is counted', () => {
  const r = (over) => { const m = model('down'); m.meter = { ...m.meter, times: m.meter.times.map((t) => ({ ...t, detail: { name: 'BEAR FLAG', yes: 72000, no: 73000, over, edges: null, also: null } })) }; return told(draw(m, FRAMES[6]), 'H1').find((t) => t.str === '✓72,000').color; };
  assert.equal(r(true), METER_COLORS.text); assert.equal(r(false), METER_COLORS.soft);
  const off = draw({ ...model('down'), live: false, status: 'offline', meter: leanMeter({ live: false }) }, FRAMES[6]); for (const id of ['M1', 'M5', 'H4']) assert.deepEqual(told(off, id).map((t) => t.str), ['–']); assert.equal(under(off).filter((t) => t.str === '0').length, 2 * 2, 'only the two answers count');
});

test('its height: the picture is taller by what the meter has more, less what the chart gives; the chart stays the larger half in a tall window', () => {
  assert.ok(Math.abs(METER_H - (METER.top + 2 * METER.box + 2 * METER.gap + METER.head + 9 * METER.row + METER.name + 2 * METER.price + METER.also + METER.end)) < 1e-9); assert.ok(METER_LINES < METER_H - SMC_H - TREND_H && METER_LINES > 0);
  for (const a of [16 / 9, 1, 9 / 16]) { const f = pictureFrame(a, METER_LINES), L = pipLayout(f.width, f.height, 0, 1, f.base, [METER_H]); assert.ok(L.chart.h > 3.4 * L.line, `${a}: ${L.chart.h / L.line}`); if (a < 1) assert.ok(L.chart.h > 0.5 * f.height); }
  for (const [w, fill, dpr] of [[1280, 560, 1], [1280, 700, 1], [1920, 900, 1], [1024, 600, 2], [600, 251, 1]]) { const W = Math.round(w * dpr), H = Math.round(boardHeight(w, fill, dpr) * dpr), L = pipLayout(W, H, 10 * dpr, 1, boardBase(W, H), [METER_H]); assert.ok(L.chart.h > L.rows[0].h - 1, `a wide page ${w}: the chart is as high as the meter`); }
  assert.ok(baseAspect(1.2, METER_LINES) > 1.2);
});

test('on the page the candles have the whole width: no round numbers beside them; the price scale is still stretched at the right edge', () => {
  for (const f of FRAMES.filter((x) => x.view)) for (const id of IDS) { const r = draw(model(id), f), C = r.L.chart; assert.equal(r.L.view.x1, C.x + C.w); assert.ok(r.L.view.grip < C.x + C.w && r.L.view.grip > C.x + 0.8 * C.w); assert.ok(r.texts.filter((t) => t.y0 > C.y && t.y1 < C.y + C.h).every((t) => !/^\d{2,3},\d{3}$/.test(t.str)), `${f.name} ${id}`); }
});
