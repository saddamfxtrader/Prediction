import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, CORNER_CSS, METER_LINES, pipLayout, COLORS, SMC_H, TREND_H } from '../src/ui/pipDraw.js';
import { pictureFrame, pipFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';
import { boardHeight, boardBase } from '../src/ui/chartBoard.js';
import { METER, METER_H, METER_COLORS, STATES } from '../src/ui/meterDraw.js';
import { ICONS, SHAPES, pathOf } from '../src/ui/meterIcons.js';
import { PRICE_LINE, priceWidth } from '../src/ui/priceLine.js';
import { leanMeter, BOXES } from '../src/analyzers/lean.js';
import { CODES } from '../src/analyzers/patternShapes.js';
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
  c.fillRect = (x, y, w, h) => { num(x, y, w, h); put({ kind: 'rect', x0: x, x1: x + w, y0: y, y1: y + h, color: c.fillStyle }); }; c.fill = () => { if (path.length) put({ kind: 'fill', ...box(), n: path.length, pts: path.slice(), color: c.fillStyle }); }; c.stroke = () => { if (path.length) put({ kind: 'stroke', ...box(), n: path.length, pts: path.slice(), to: path.to, color: c.strokeStyle, width: c.lineWidth }); };
  c.strokeRect = (x, y, w, h) => { num(x, y, w, h); put({ kind: 'strokeRect', x0: x, x1: x + w, y0: y, y1: y + h, color: c.strokeStyle }); };
  c.beginPath = () => { path = []; }; for (const n of ['moveTo', 'lineTo']) c[n] = (x, y) => { num(x, y); path.push([x, y]); }; c.arcTo = (...a) => { num(...a); path.push([a[0], a[1]], [a[2], a[3]]); }; c.arc = (x, y, r, a, b) => { num(x, y, r, a, b); path.push([x - r, y - r], [x + r, y + r]); path.to = b; }; c.rect = (x, y, w, h) => { num(x, y, w, h); path.push([x, y], [x + w, y + h]); };
  c.quadraticCurveTo = (...a) => { path.push([a[2], a[3]]); }; c.bezierCurveTo = (...a) => { path.push([a[4], a[5]]); }; c.clip = () => { if (path.length) put({ kind: 'clip', ...box(), n: path.length, color: '' }); }; for (const n of ['closePath', 'setTransform', 'setLineDash', 'clearRect', 'strokeText']) c[n] = () => {};
  return c;
}
/** The picture's shapes: the floating window's, and the page's chart on three phones and a wide screen. */
const FRAMES = [...[16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39].map((a) => { const f = pictureFrame(a, METER_LINES); return { name: a.toFixed(2), ...f, radius: (CORNER_CSS * f.width) / 300, zoom: PIP_ZOOM }; }),
  ...[[360, 560, 3], [396, 700, 2.625], [480, 800, 2.625], [1280, 700, 1]].map(([w, fill, dpr]) => { const h = Math.round(boardHeight(w, fill, dpr) * dpr); return { name: `page ${w}`, width: Math.round(w * dpr), height: h, base: boardBase(Math.round(w * dpr), h), radius: 10 * dpr, view: { offset: 0 } }; })];
/** The app's model at one of the moments (src/main.js): the chart as it was there and the meter. */
const model = (id, more = {}, said = {}) => { const { pip, raw } = MOMENTS[id]; return { live: pip.live, status: pip.status, chart: pip.chart, trendlines: pip.trendlines, smcSignal: pip.smcSignal, meter: leanMeter({ ...pip, ...said }, TIMES, raw), ...more }; };
const draw = (m, f) => { const c = recorder(), L = drawPip(c, m, f); assert.equal(c.stack.length, 0); return { marks: c.marks, L, texts: c.marks.filter((k) => k.kind === 'text') }; };
const on = (a, b, e = 0.5) => a.x1 > b.x0 + e && a.x0 < b.x1 - e && a.y1 > b.y0 + e && a.y0 < b.y1 - e;
/** What is drawn of the meter (drawMeter is the picture's last part), in its own units: where its price line runs, its width. */
const meterOf = (r) => { const from = r.L.rows[0].y, first = r.marks.findIndex((k) => k.kind === 'fill' && k.color === METER_COLORS.plate && k.y0 >= from), u = (METER_H * r.L.line) / 540; return { list: r.marks.slice(first), from, u, y: from + 101.5 * u }; };
const copy = (x) => JSON.parse(JSON.stringify(x)), same = (k) => JSON.stringify(k), F0 = FRAMES[0], PIP = { ...pipFrame(), radius: (CORNER_CSS * 912) / 300, zoom: PIP_ZOOM };
/** What was drawn for a meter, the chart as it is. */
const shown = (meter, f = PIP) => meterOf(draw({ ...model('down'), meter }, f)), WHITE = PRICE_LINE.color;

test('in every shape: under the chart no letter and no number, all of it inside the picture, clear of the window\'s round corners, and nothing of it on the chart', () => {
  for (const f of [...FRAMES, PIP]) for (const id of IDS) {
    const r = draw(model(id), f), m = meterOf(r), where = `${f.width} × ${f.height} ${id}`; assert.equal(r.L.rows.length, 1); assert.ok(Math.abs(r.L.rows[0].h - METER_H * r.L.line) <= 1, where); assert.ok(m.list.length > 300, where);
    assert.deepEqual(m.list.filter((k) => k.kind === 'text').map((k) => k.str), [], where); assert.ok(r.texts.every((t) => (t.y0 + t.y1) / 2 < m.from), `${where}: the chart's words are over it`);
    for (const k of m.list) {
      const e = k.kind === 'stroke' ? k.width / 2 : 0; assert.ok(k.x0 - e >= 0 && k.x1 + e <= f.width && k.y0 - e >= m.from - 0.5 && k.y1 + e <= f.height, `${where}: ${same(k).slice(0, 200)}`);
      const R = f.radius; for (const [x, y] of k.pts && k.n < 12 ? k.pts : []) { const dx = Math.max(R - x, x - (f.width - R), 0), dy = Math.max(y - (f.height - R), 0); assert.ok(dx === 0 || dy === 0 || Math.hypot(dx, dy) <= R, `${where}: in a round corner`); }
    }
  }
});

test('the picture is as high and as wide as it was with its numbers: not one pixel more or less', () => {
  const was = 0.05 + 2 * 1.5 + 2 * 0.1 + 0.46 + 10 * 0.41 + 0.14; assert.ok(Math.abs(METER_H - was) < 1e-9);
  for (const f of FRAMES) for (const line of [f.height / 20, 40, 68, 81]) assert.equal(Math.round(METER_H * line), Math.round(was * line));
  assert.deepEqual([PIP.width, PIP.height], [912, 1368]);
});

test('one pure white line, the price now: over the whole width, on whole pixels, drawn after everything but the ball on it; nothing else is white; not live: the price now is not known, none', () => {
  for (const f of [...FRAMES, PIP]) for (const id of IDS) {
    const m = meterOf(draw(model(id), f)), white = m.list.filter((k) => k.color.toLowerCase() === WHITE), [line, ball] = white, where = `${f.width} ${id}`; assert.equal(white.length, 2, where); assert.equal(line.kind, 'rect');
    assert.ok(Number.isInteger(line.y0) && line.y1 - line.y0 === priceWidth(m.u * 540 / METER_H) && Math.abs((line.y0 + line.y1) / 2 - m.y) <= 1, where); const all = m.list.filter((k) => k !== line); assert.ok(line.x0 <= Math.min(...all.map((k) => k.x0)) + 2 && line.x1 >= Math.max(...all.map((k) => k.x1)) - 2, where);
    const after = m.list.slice(m.list.indexOf(line) + 1); assert.equal(after.length, 2, where); assert.equal(after[1], ball); assert.ok(after.every((k) => k.x1 - k.x0 < 14 * m.u && Math.abs((k.y0 + k.y1) / 2 - m.y) < 1), `${where}: the ball and its edge`);
    assert.ok(m.list.every((k) => !/^rgba\(255, ?255, ?255/.test(k.color)), where);
  }
  for (const f of FRAMES) { const m = shown(leanMeter({ live: false }), f); assert.ok(m.list.every((k) => k.color.toLowerCase() !== WHITE)); }
});

test('nothing is left out: whatever changes in what the meter is told, its picture changes', () => {
  const base = copy(model('down').meter); base.times[2].pattern = { code: 'FLAG', dir: 1, st: 'done' }; base.times[3].also = { code: 'PIN', dir: -1, st: 'ready' }; base.key = { price: 72583, st: 'REJECT', side: 1, far: -1, touch: 46 }; const was = same(shown(base).list), missed = []; let tried = 0;
  const change = (name, edit) => { const m = copy(base); edit(m); tried++; if (same(shown(m).list) === was) missed.push(name); }, other = (v) => (v === null ? 55 : v >= 50 ? v - 31 : v + 31);
  for (const q of ['now', 'back']) { const x = base[q]; change(`${q} size`, (m) => { m[q].v = Math.sign(x.v) * (Math.abs(x.v) + 7); }); change(`${q} side`, (m) => { m[q].v = -x.v; m[q].side = -x.side; }); change(`${q} strong`, (m) => { Object.assign(m[q], { v: 20 * x.side, strong: false }); }); change(`${q} none`, (m) => { Object.assign(m[q], { v: 5, side: 0, strong: false }); }); change(`${q} unknown`, (m) => { Object.assign(m[q], { v: null, side: 0, strong: false }); }); for (const k of ['up', 'down']) change(`${q} ${k}`, (m) => { m[q][k]++; }); }
  { const m = copy(base), n = copy(base); Object.assign(m.now, { v: 34, side: 1, strong: false }); Object.assign(n.now, { v: 34, side: 1, strong: true }); assert.notEqual(same(shown(m).list), same(shown(n).list), 'strong'); }
  for (const q of ['now', 'back']) { const looks = [-11, -6, -2, 0, 2, 6, 11].map((v) => { const m = copy(base); Object.assign(m[q], { v, side: 0, strong: false }); return same(shown(m).list); }); assert.equal(new Set(looks).size, 7, `${q}: also under its first step`); }
  for (const id of BOXES.flatMap((b) => b.of)) { const s = base.boxes[id]; if (s.p) s.p.forEach((_, i) => { change(`${id} ${i}`, (m) => { m.boxes[id].p[i] = other(s.p[i]); }); change(`${id} ${i} unknown`, (m) => { m.boxes[id].p[i] = null; }); }); for (const v of [other(s.v), -60, ...(s.p ? [] : [6]), null]) if (v !== s.v) change(`${id} ${v}`, (m) => { m.boxes[id].v = v; }); } // (of three, a mean under ten is not said, as ever)
  for (const id of Object.keys(base.table)) for (const v of [other(base.table[id]), -70, Math.abs(base.table[id]) === 4 ? 7 : 4, null]) if (v !== base.table[id]) change(`ALL ${id} ${v}`, (m) => { m.table[id] = v; });
  for (const k of ['up', 'down']) change(`patterns ${k}`, (m) => { m.patterns[k]++; });
  for (const st of STATES) if (st !== base.key.st) change(`key ${st}`, (m) => { m.key.st = st; }); change('key side', (m) => { m.key.side = -1; }); change('key far', (m) => { m.key.far = -2; }); change('key touch', (m) => { m.key.touch = 47; }); change('key touch unknown', (m) => { m.key.touch = null; }); change('no key', (m) => { m.key = null; });
  base.times.forEach((t, i) => {
    const edit = (name, f) => change(`${t.id} ${name}`, (m) => f(m.times[i])); edit('head', (x) => { x.v = other(t.v); }); edit('head none', (x) => { x.v = t.v === 3 ? 30 : 3; });
    for (const d of ['micro', 'middle', 'main']) { const q = t.trend[d] ?? { side: 1, p: 60, on: true, sure: false, low: false }; if (t.trend[d]) edit(`${d} none`, (x) => { x.trend[d] = null; }); edit(`${d} side`, (x) => { x.trend[d] = { ...q, side: -q.side }; }); edit(`${d} p`, (x) => { x.trend[d] = { ...q, p: q.p - 4 }; }); edit(`${d} sure`, (x) => { x.trend[d] = { ...q, sure: !q.sure, low: false }; }); edit(`${d} low`, (x) => { x.trend[d] = { ...q, sure: false, low: !q.low }; }); }
    for (const k of ['I', 'E']) { const q = t[k] ?? { dir: 1, kind: 'BOS', age: 9, whip: false }; for (const [name, more] of Object.entries({ dir: { dir: -q.dir }, kind: { kind: q.kind === 'BOS' ? 'CHoCH' : 'BOS', whip: false }, age: { age: q.age > 9 ? 3 : 30 }, older: { age: null }, whip: { kind: 'CHoCH', whip: !q.whip } })) edit(`${k} ${name}`, (x) => { x[k] = { ...q, ...more }; }); if (t[k]) edit(`${k} none`, (x) => { x[k] = null; }); }
    for (const k of ['line', 'range']) for (const v of [other(t[k]), 50, 52, 48, null]) if (v !== t[k]) edit(`${k} ${v}`, (x) => { x[k] = v; });
    const q = t.foot ?? { share: 60, side: 1, stuck: false }; edit('foot share', (x) => { x.foot = { ...q, share: q.share + 5 }; }); edit('foot side', (x) => { x.foot = { ...q, side: q.side ? -q.side : 1 }; }); edit('foot stuck', (x) => { x.foot = { ...q, stuck: !q.stuck }; }); edit('no foot', (x) => { x.foot = t.foot ? null : q; });
    for (const k of ['pattern', 'also']) { const is = t[k], p = is && is.st !== 'none' ? is : { code: 'DBL', dir: 1, st: 'done' }; if (is) edit(`${k} none`, (x) => { x[k] = null; }); edit(`${k} dir`, (x) => { x[k] = { ...p, dir: p.dir ? -p.dir : 1 }; }); for (const code of CODES) if (code !== is?.code) edit(`${k} ${code}`, (x) => { x[k] = { ...p, code }; }); for (const st of ['form', 'ready', 'done', 'fail']) if (st !== is?.st) edit(`${k} ${st}`, (x) => { x[k] = { ...p, st }; }); }
    for (const dir of [-1, 0, 1]) if (!(t.pattern?.st === 'none' && t.pattern.dir === dir)) edit(`pattern drift ${dir}`, (x) => { x.pattern = { code: ['DN', 'FLAT', 'UP'][dir + 1], dir, st: 'none' }; });
  });
  const five = base.times[2].soon; change('soon p', (m) => { m.times[2].soon = { ...five, p: five.p + 9 }; }); change('soon side', (m) => { m.times[2].soon = { ...five, side: -five.side }; }); change('no soon', (m) => { m.times[2].soon = null; });
  assert.deepEqual(missed, []); assert.ok(tried > 700, String(tried));
});

test('a side is a place and a shape, never the colour alone: a signal\'s arrow stands over the line for up and under it for down, its tip away from the line, longer the stronger', () => {
  const C = METER_COLORS; let seen = 0; for (const f of [...FRAMES, PIP]) for (const id of IDS) { const { meter } = model(id), m = meterOf(draw(model(id), f)), arrows = m.list.filter((k) => k.kind === 'fill' && k.n === 7 && [C.up, C.down].includes(k.color)); // (seven corners: an arrow)
    for (const k of arrows) { const up = k.color === C.up, tip = k.pts[0][1]; assert.ok(up ? k.y1 < m.y : k.y0 > m.y, `${f.width} ${id}`); assert.equal(tip, up ? k.y0 : k.y1); }
    const said = BOXES.flatMap((b) => b.of).flatMap((s) => meter.boxes[s].p ?? [meter.boxes[s].v]).filter((v) => v !== null && Math.abs(v) >= 10), big = meter.now.side ? 1 : 0; assert.equal(arrows.length, said.length + big, `${f.width} ${id}`); seen += said.length;
    const list = arrows.filter((k) => !(big && k.x0 < 0.16 * f.width)).sort((a, b) => a.x0 - b.x0); said.forEach((v, i) => assert.equal(list[i].color, v > 0 ? C.up : C.down));
  }
  assert.ok(seen > 400);
  const long = (v) => { const meter = copy(model('down').meter); meter.boxes.WHAL = { v, p: null }; const m = shown(meter), k = m.list.filter((q) => q.kind === 'fill' && q.n === 7 && [C.up, C.down].includes(q.color) && q.x0 > 0.17 * 912).sort((a, b) => a.x0 - b.x0)[0]; return k.y1 - k.y0; };
  for (const e of [1, -1]) for (let v = 10; v < 100; v += 5) assert.ok(long(e * (v + 5)) > long(e * v) + 1, `${e * v}`);
});

test('the answers: no side a hand, a side its large arrow, wide when strong; RETURN\'s arrow points where price may go back to; one small ▲ or ▼ for each signal', () => {
  const C = METER_COLORS, base = copy(model('down').meter), of = (q, name = 'now') => shown({ ...base, [name]: { v: 0, side: 0, strong: false, up: 0, down: 0, still: 0, ...q } }), big = (m) => m.list.filter((k) => k.kind === 'fill' && k.n === 7 && k.x1 < 0.18 * 912 && [C.up, C.down].includes(k.color)), hand = (m) => m.list.filter((k) => k.color === C.ink && k.x0 > 50 && k.x1 < 0.18 * 912 && k.y1 - k.y0 > 45 * m.u && k.y0 < m.y && k.y1 > m.y);
  assert.equal(big(of({ v: 9 })).length, 0); assert.equal(hand(of({ v: 9 })).length, 1); for (const e of [1, -1]) { const soft = of({ v: 20 * e, side: e }), strong = of({ v: 60 * e, side: e, strong: true }), [a] = big(soft), [b] = big(strong); assert.equal(hand(soft).length, 0); assert.ok(b.x1 - b.x0 > 1.3 * (a.x1 - a.x0) && b.y1 - b.y0 > a.y1 - a.y0); assert.equal(a.color, e > 0 ? C.up : C.down); }
  for (const e of [1, -1]) { const m = of({ v: 50 * e, side: e, strong: true, up: 0, down: 0 }, 'back'), head = m.list.filter((k) => k.kind === 'fill' && k.n === 3 && k.x1 > 0.9 * 912 && k.y1 < m.from + 210 * m.u && [C.up, C.down].includes(k.color)); assert.equal(head.length, 1); assert.equal(head[0].color, e > 0 ? C.up : C.down); assert.equal(Math.sign(head[0].pts[1][1] - head[0].pts[0][1]), e, 'its tip'); assert.ok(m.list.some((k) => k.kind === 'stroke' && k.color === C.back && k.n > 10 && k.width > 8 * m.u), 'the turn'); }
  for (let n = 0; n <= 17; n++) { const m = of({ v: 40, side: 1, strong: true, up: n, down: 17 - n }), small = m.list.filter((k) => k.kind === 'fill' && k.n === 3 && k.x1 < 70 && k.y1 < m.from + 210 * m.u); assert.deepEqual([small.filter((k) => k.color === C.up && k.y1 < m.y).length, small.filter((k) => k.color === C.down && k.y0 > m.y).length], [n, 17 - n]); small.forEach((a, i) => small.slice(i + 1).forEach((b) => assert.ok(!on(a, b), `${n}: one on another`))); }
});

test('the key level: a wall over the line when it is over price, under it when under, farther off the farther it is, never on the line or the ball; the eight states all look different', () => {
  const C = METER_COLORS, base = copy(model('down').meter), of = (key, f) => shown({ ...base, key: { price: 1, st: 'FRESH', side: 1, far: -1, touch: 50, ...key } }, f), wall = (m) => m.list.filter((k) => k.kind === 'fill' && k.color === C.ink && Math.abs(k.y1 - k.y0 - 15 * m.u) < 0.1 && k.x1 - k.x0 > 60 * m.u && k.y1 < m.from + 210 * m.u)[0], looks = new Set();
  for (const f of [...FRAMES, PIP]) for (const st of STATES) for (const side of [1, -1]) for (const far of [0, 0.2, 1, 2, 3.5, undefined]) { const m = of({ st, side, far: far === undefined ? far : -side * far }, f), W = wall(m), ball = m.list.at(-1), at = `${f.width} ${st} ${side} ${far}`; assert.ok(W, at); assert.ok(side > 0 ? W.y0 >= ball.y1 - 0.01 : W.y1 <= ball.y0 + 0.01, `${at}: ${W.y0} ${W.y1} ${ball.y0} ${ball.y1}`); }
  const off = (far, st = 'FRESH') => { const m = of({ far: -far, st }); return wall(m).y0 - m.y; }; for (const st of STATES.filter((s) => s !== 'TESTING')) for (const d of [0, 0.5, 1, 1.5, 2]) assert.ok(off(d + 0.5, st) > off(d, st), `${st} ${d}`); for (const st of STATES) assert.ok(off(0.2, 'TESTING') <= off(0.2, st));
  for (const st of STATES) looks.add(same(of({ st }).list)); assert.equal(looks.size, 8); const touch = [5, 30, 60, 95].map((v) => of({ touch: v }).list.filter((k) => k.kind === 'stroke' && k.color === C.ink).length); assert.ok(touch.every((n) => n > 0));
});

test('amber is for care alone: RETURN\'s frame and turn, a CHoCH right after another, a trapped side, price at the wall', () => {
  const C = METER_COLORS, calm = copy(model('down').meter); for (const t of calm.times) { for (const k of ['I', 'E']) if (t[k]) t[k].whip = false; if (t.foot) t.foot.stuck = false; } calm.back = { v: 0, side: 0, strong: false, up: 0, down: 0, still: 4 }; calm.key.st = 'FRESH';
  const amber = (meter) => shown(meter).list.filter((k) => k.color === C.back), quiet = amber(calm); assert.equal(quiet.length, 1); assert.ok(quiet[0].alpha < 0.5, 'only the faint frame');
  for (const edit of [(m) => { m.back.side = 1; m.back.v = 40; }, (m) => { m.times[4].I = { dir: 1, kind: 'CHoCH', age: 4, whip: true }; }, (m) => { m.times[1].foot = { share: 60, side: 1, stuck: true }; }, (m) => { m.key.st = 'TESTING'; }]) { const m = copy(calm); edit(m); assert.ok(amber(m).some((k) => k.alpha === 1)); }
});

test('every signal, row and pattern has a sign of its own, and no two are the same; their paths are whole', () => {
  for (const code of CODES) assert.ok(SHAPES[code]?.length, code); assert.equal(Object.keys(SHAPES).length, CODES.length); const all = [...Object.values(ICONS), ...Object.values(SHAPES)].map(same); assert.equal(new Set(all).size, all.length);
  const paths = [...Object.values(ICONS).flat().map((l) => l[2]), ...Object.values(SHAPES).flat().filter((l) => typeof l[1] === 'string').map((l) => l[1])]; for (const d of paths) { const steps = pathOf(d); assert.equal(steps[0][0], 'M'); for (const [step, ...n] of steps) { assert.equal(n.length, { M: 2, L: 2, H: 1, V: 1, C: 6, Z: 0 }[step], d); assert.ok(n.every(Number.isFinite), d); } }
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

test('not live: every place is there, empty: no side, no colour of one, and the same before the first candle', () => {
  const C = METER_COLORS, sides = [C.up, C.down, C.upSoft, C.downSoft, C.upDeep, C.downDeep]; for (const f of [...FRAMES, PIP]) { const m = meterOf(draw({ ...model('down'), live: false, status: 'offline', meter: leanMeter({ live: false }) }, f)); assert.ok(m.list.length > 150); assert.ok(m.list.every((k) => !sides.includes(k.color))); }
  const none = meterOf(draw({ live: false, status: 'loading', smcSignal: null, meter: leanMeter({ live: false }) }, F0)); assert.ok(none.list.length > 150 && none.list.every((k) => !sides.includes(k.color)));
});

test('its height: the picture is taller by what the meter has more, less what the chart gives; the chart stays the larger half in a tall window', () => {
  assert.equal(METER_H, METER.h); assert.ok(METER_LINES < METER_H - SMC_H - TREND_H && METER_LINES > 0);
  for (const a of [16 / 9, 1, 9 / 16]) { const f = pictureFrame(a, METER_LINES), L = pipLayout(f.width, f.height, 0, 1, f.base, [METER_H]); assert.ok(L.chart.h > 3.4 * L.line, `${a}: ${L.chart.h / L.line}`); if (a < 1) assert.ok(L.chart.h > 0.5 * f.height); }
  for (const [w, fill, dpr] of [[1280, 560, 1], [1280, 700, 1], [1920, 900, 1], [1024, 600, 2], [600, 251, 1]]) { const W = Math.round(w * dpr), H = Math.round(boardHeight(w, fill, dpr) * dpr), L = pipLayout(W, H, 10 * dpr, 1, boardBase(W, H), [METER_H]); assert.ok(L.chart.h > L.rows[0].h - (fill < 300 ? 0.5 * L.line : 0), `a wide page ${w}: the chart is as high as the meter`); } // (fill < 300: the whole of a very low space, where a line's rounding to a px counts)
  assert.ok(baseAspect(1.2, METER_LINES) > 1.2);
});

test('on the page the candles have the whole width: no round numbers beside them; the price scale is still stretched at the right edge', () => {
  for (const f of FRAMES.filter((x) => x.view)) for (const id of IDS) { const r = draw(model(id), f), C = r.L.chart; assert.equal(r.L.view.x1, C.x + C.w); assert.ok(r.L.view.grip < C.x + C.w && r.L.view.grip > C.x + 0.8 * C.w); assert.ok(r.texts.filter((t) => t.y0 > C.y && t.y1 < C.y + C.h).every((t) => !/^\d{2,3},\d{3}$/.test(t.str)), `${f.name} ${id}`); }
});
