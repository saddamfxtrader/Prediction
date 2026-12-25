import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPip, COLORS, TREND_COLORS, LEVEL_COLORS, chartOf, smcOf, statusOf, volOf } from '../src/ui/pipDraw.js';
import { rangeRows, rangeRowsOf, ROW_NEW, RANGE_WORDS, RANGE_ROW_COLORS } from '../src/ui/rangeRow.js';
import { TL_ROW, NO_DATA } from '../src/ui/trendlineRow.js';
import { TL_COLORS } from '../src/ui/trendDraw.js';
import { RANGE_COLORS } from '../src/ui/rangeDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The rows of M1's and M15's ranges under those of their trendlines (src/ui/rangeRow.js, called from src/ui/pipDraw.js), on a fake 2D
 * context that records every call, at every picture shape and on the dashboard. Without the model's `rangeRows` key the picture is what
 * it always was, call for call.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha', 'dash'];
function recorder(char = 0.62) {
  const calls = [], texts = [], fills = [], strokes = [], stack = [], clips = []; let path = [], rect = null;
  const ctx = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, fills, strokes, stack, clips,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, now() { return STATE.map((k) => (k === 'dash' ? ctx.dash.join() : ctx[k])); },
    measureText(str) { return { width: String(str).length * char * this.size() }; },
    fillText(str, x, y) { const w = this.measureText(str).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ str: String(str), x: x0, x1: x0 + w, y, size: this.size(), font: this.font, color: this.fillStyle, a: this.globalAlpha }); calls.push(['fillText', str, x, y, this.fillStyle, this.font]); } };
  ctx.save = () => { stack.push(STATE.map((k) => (k === 'dash' ? ctx.dash.slice() : ctx[k]))); calls.push(['save']); };
  ctx.restore = () => { stack.pop()?.forEach((v, i) => { ctx[STATE[i]] = v; }); calls.push(['restore']); };
  ctx.beginPath = () => { path = []; calls.push(['beginPath']); };
  ctx.rect = (x, y, w, h) => { rect = { x0: x, x1: x + w, y0: y, y1: y + h }; calls.push(['rect', x, y, w, h]); }; ctx.clip = () => { clips.push(rect); calls.push(['clip']); };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); calls.push(['setLineDash', ...a]); };
  for (const n of ['moveTo', 'lineTo', 'arcTo']) ctx[n] = (...a) => { path.push([n, ...a]); calls.push([n, ...a]); };
  ctx.closePath = () => { path.push(['closePath']); calls.push(['closePath']); };
  for (const n of ['setTransform', 'arc', 'strokeText', 'fillRect']) ctx[n] = (...a) => { calls.push([n, ...a, ...(n === 'fillRect' ? [ctx.fillStyle] : [])]); };
  const shape = (color) => { const p = path.filter((q) => q[0] !== 'closePath'), xs = p.map((q) => q[1]), ys = p.map((q) => q[2]); return { path: path.slice(), n: p.length, closed: path.at(-1)?.[0] === 'closePath', color, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), w: ctx.lineWidth }; };
  ctx.fill = () => { fills.push(shape(ctx.fillStyle)); calls.push(['fill', ...ctx.now()]); }; ctx.stroke = () => { strokes.push(shape(ctx.strokeStyle)); calls.push(['stroke', ...ctx.now()]); };
  return ctx;
}
const row = (n, d, k, { failed = false, live = 0 } = {}) => ({ run: n ? { n } : null, out: d ? { d, k, failed } : null, live });
const KINDS = [1, -1].flatMap((d) => [row(2, d, 5), row(16, d, 22), row(16, d, 22, { failed: true }), row(11, d, 3, { live: 1 }), row(11, d, 3, { live: -1 }), row(0, d, 0), row(0, d, 5), row(0, d, 5, { failed: true })]);
const G = (c, o = {}) => { const t = (cc, s, x, y, size, color) => { cc.font = `800 ${size}px x`; cc.textAlign = 'left'; cc.fillStyle = color; cc.fillText(s, x, y); return cc.measureText(s).width; };
  return { area: { x: 40, y: 100, w: 900, h: 500 }, right: 860, line: 79, colors: { ...TREND_COLORS, bg: COLORS.bg }, measure: (cc, s, size) => { cc.font = `800 ${size}px x`; return cc.measureText(s).width; }, text: t,
    plain: (cc, s, x, y, size, color, { maxW = Infinity } = {}) => t(cc, s, x, y, Math.min(size, (size * maxW) / (cc.measureText(s).width / cc.size() * size)), color), ...o }; };
const drawn = (M1, M15 = null, o, char) => { const c = recorder(char); c.end = rangeRows(c, rangeRowsOf({ M1, M15 }), G(c, o)); return c; };
const said = (r) => drawn(r).texts.map((t) => t.str).slice(1, -2); // (without M1, M15 and its NO DATA)
const S = TL_ROW.size * 79;

const M5 = 300_000, DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const C = DATA.M5.slice(-700).map(([t, o, h, l, c]) => ({ t, o, h, l, c })), done = C.slice(0, -1), run = C.at(-1);
const LEVEL = { price: run.c * 1.001, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 48 };
const LINE = { lines: [{ d: 1, st: 'active', n: 3, x: 0.8, live: null, sure: false, fails: 0 }] };
const model = ({ rr, live = true, board = false, level, tl = { M1: LINE, M15: LINE } } = {}) => ({ live, status: statusOf({ connection: 'live', session: true, synced: true, stale: !live }), chart: chartOf(board ? done : done.slice(-60), run, 'M5', [], 180, null), smc: smcOf(null), vol: volOf(null), level, trendlineRows: tl, ...(rr === undefined ? {} : { rangeRows: rr }) });
const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
function render(m, aspect = 16 / 9, view) {
  const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: 60, base: height, view });
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|Infinity|null|\[object/);
  for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  assert.equal(c.stack.length, 0); return { c, L };
}
const BOTH = { M1: row(16, 1, 22), M15: row(0, -1, 1) };

test('without the key the picture is what it always was, call for call; with it, only the rows are new and the other words keep clear of them', () => {
  for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }], [1, { offset: 40, slot: 12 }]]) for (const live of [true, false]) for (const level of [undefined, LEVEL]) {
    const o = { live, level, board: Boolean(view) }, base = render(model(o), aspect, view).c;
    for (const rr of [null, 'x', 5]) assert.deepEqual(render(model({ ...o, rr }), aspect, view).c.calls, base.calls);
    const c = render(model({ ...o, rr: BOTH }), aspect, view).c, at = c.texts.findIndex((t) => t.str === 'RANGE'), own = c.texts.slice(at - 1, at + 7).map((t) => t.str);
    assert.deepEqual(own, ['M1', 'RANGE', '16', '22', 'M15', 'RANGE', '1', 'AGO']);
    const rest = c.texts.toSpliced(at - 1, 8); assert.deepEqual(rest.map((t) => [t.str, t.color]), base.texts.map((t) => [t.str, t.color]), 'the same words');
    for (const t of rest) for (const q of c.texts.slice(at - 1, at + 7)) assert.ok(t.x >= q.x1 || t.x1 <= q.x || Math.abs(t.y - q.y) >= 0.36 * (t.size + q.size), `${t.str} on ${q.str}`);
    const tab = c.fills.find((f) => f.color === LEVEL_COLORS.tab), rooms = c.fills.filter((f) => [RANGE_ROW_COLORS.run.fill, RANGE_ROW_COLORS.out.fill].includes(f.color));
    assert.equal(rooms.length, 2); if (tab) for (const r of rooms) assert.ok(tab.x0 >= r.x1 || tab.y0 >= r.y1 - 0.5 || tab.y1 <= r.y0, 'the key level\'s label');
  }
});

test('the rows stand right under the trendlines\' two, M1 then M15, with their letters and their pitch, from the same edge; every shape', () => {
  for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }]]) {
    const { c, L } = render(model({ rr: BOTH, board: Boolean(view) }), aspect, view), at = c.texts.filter((t) => (t.str === 'M1' || t.str === 'M15') && t.x === L.chart.x && t.y < L.chart.y + 2 * L.line);
    assert.deepEqual(at.map((t) => t.str), ['M1', 'M15', 'M1', 'M15']); assert.equal(new Set(at.map((t) => t.font + t.color)).size, 1);
    at.slice(1).forEach((t, i) => assert.ok(Math.abs(t.y - at[i].y - TL_ROW.pitch * L.line) < 1e-6));
  }
});

test('the words: NEW or RANGE and its candles, the breakout before it; NOW or how many candles AGO; BREAK? only from the running candle; not known says so', () => {
  assert.deepEqual(said(row(2, -1, 29)), ['NEW', '2', '29']); assert.deepEqual(said(row(16, 1, 22)), ['RANGE', '16', '22']); assert.deepEqual(said(row(11, 1, 3, { live: -1 })), ['RANGE', '11', 'BREAK?']);
  assert.deepEqual(said(row(0, 1, 0)), ['RANGE', 'NOW']); assert.deepEqual(said(row(0, 1, 5)), ['RANGE', '5', 'AGO']); assert.deepEqual(said(row(3, 1, 0)), ['NEW', '3', 'NOW']);
  assert.equal(said(row(ROW_NEW, 1, 9))[0], 'NEW'); assert.equal(said(row(ROW_NEW + 1, 1, 9))[0], 'RANGE');
  assert.deepEqual(said(row(0, 1, 99)), ['RANGE', '99', 'AGO']); assert.deepEqual(said(row(240, 1, 400)), ['RANGE', '99+', '99+']);
  assert.deepEqual(said(row(0)), ['RANGE'], 'known, and none ever broke'); assert.deepEqual(said(row(6)), ['RANGE', '6']); assert.deepEqual(drawn(null).texts.map((t) => t.str), ['M1', NO_DATA, 'M15', NO_DATA]);
  for (const r of KINDS) for (const s of said(r)) { assert.match(s, /^[A-Z0-9?+]+$/); assert.doesNotMatch(s, /BUY|SELL|LONG|SHORT|UP|DOWN|%/); assert.equal(s.endsWith('?'), s === RANGE_WORDS.live); }
});

test('the room is the M5 chart\'s, small: blue with its ice-blue outline, open at the right while it runs; quiet grey blue and closed once broken; no green or red in it', () => {
  for (const r of KINDS) {
    const c = drawn(r), C2 = r.run ? RANGE_ROW_COLORS.run : RANGE_ROW_COLORS.out, fill = c.fills.find((f) => f.color === C2.fill), edge = c.strokes.find((q) => q.color === C2.edge && q.n > 3);
    assert.ok(fill && edge); assert.equal(C2.edge, (r.run ? RANGE_COLORS.run : RANGE_COLORS.out).edge); assert.equal(edge.closed, !r.run); assert.deepEqual([edge.x0, edge.x1, edge.y0, edge.y1], [fill.x0, fill.x1, fill.y0, fill.y1]);
    for (const t of c.texts.filter((q) => q.x > fill.x0 && q.x < fill.x1)) assert.ok(t.x1 <= fill.x1 && !/22c58b|ff5367/i.test(t.color), `"${t.str}" inside, no green or red`);
  }
  const long = drawn(row(240, 1, 400)), box = long.fills.find((f) => f.color === RANGE_ROW_COLORS.run.fill); assert.ok(long.texts.find((t) => t.str === '99+').x1 <= box.x1, 'the longest number inside too');
});

test('the arrow: green up, red down, leaving a broken room; hollow with a "?" and for a failed one; small and grey blue beside a range that runs', () => {
  const tri = (r) => { const c = drawn(r), f = c.fills.filter((q) => q.n === 3), s = c.strokes.filter((q) => q.n === 3); assert.equal(f.length, 1); const p = f[0].path; return { up: p[0][2] < p[1][2], hollow: f[0].color === TL_COLORS.ring, color: f[0].color === TL_COLORS.ring ? s.at(-1).color : f[0].color, h: f[0].y1 - f[0].y0, x0: f[0].x0 }; };
  const quiet = RANGE_ROW_COLORS.out.edge, look = (r) => { const { up, hollow, color } = tri(r); return [up, hollow, color]; };
  assert.deepEqual(look(row(0, 1, 5)), [true, false, TL_COLORS.bull]); assert.deepEqual(look(row(0, -1, 0)), [false, false, TL_COLORS.bear]);
  assert.deepEqual(look(row(0, 1, 5, { failed: true })), [true, true, quiet]); assert.deepEqual(look(row(9, -1, 1, { failed: true })), [false, true, quiet]);
  assert.deepEqual(look(row(9, 1, 5)), [true, false, quiet]); assert.deepEqual(look(row(9, -1, 5, { live: 1 })), [true, true, TL_COLORS.bull]); assert.deepEqual(look(row(9, 1, 5, { live: -1, failed: true })), [false, true, TL_COLORS.bear]);
  assert.ok(tri(row(9, 1, 5)).h < tri(row(9, 1, 5, { live: 1 })).h && tri(row(9, 1, 5, { live: 1 })).h < tri(row(0, 1, 5)).h);
  assert.equal(drawn(row(0)).fills.filter((q) => q.n === 3).length, 0, 'none without a breakout');
});

test('no two states look alike, not even without any colour', () => {
  const dark = new Set([TL_COLORS.ring, RANGE_ROW_COLORS.ground]), grey = (calls) => calls.map((x) => x.map((v) => (typeof v === 'string' && /^#|^rgba/.test(v) ? (dark.has(v) ? 'dark' : 'light') : v)));
  const all = [...KINDS, row(0), row(16), null].filter((r, i, a) => a.findIndex((q) => JSON.stringify(q?.live ? { ...q, out: 0 } : q) === JSON.stringify(r?.live ? { ...r, out: 0 } : r)) === i); // (with a BREAK? the breakout before is not told)
  for (const f of [(x) => x, grey]) assert.equal(new Set(all.map((r) => JSON.stringify(f(drawn(r).calls)))).size, all.length);
});

test('nothing moves: the labels, the room and where the words begin are the same whatever is said, and so is the place kept clear', () => {
  const at = [...KINDS, row(0), row(240, 1, 400)].map((r) => { const c = drawn(r, KINDS[3]), f = c.fills.find((q) => [RANGE_ROW_COLORS.run.fill, RANGE_ROW_COLORS.out.fill].includes(q.color)); return JSON.stringify([c.texts[0], c.texts.find((t) => t.str === 'M15'), f.x0, f.x1, f.y0, f.y1, c.end]); });
  assert.equal(new Set(at).size, 1); const far = drawn(null).end; assert.equal(JSON.stringify(far), JSON.stringify(drawn(KINDS[0]).end));
  for (const r of [...KINDS, row(240, 1, 400), row(0, 1, 400)]) { const c = drawn(r, r); for (const t of c.texts) assert.ok(t.x1 <= c.end.x1); for (const f of c.fills) assert.ok(f.x1 <= c.end.x1 + 1e-9 && f.y1 <= c.end.y1); }
  assert.ok(drawn(KINDS[0]).end.x1 - 40 < 15 * S, 'and it is short');
});

test('a dark ground behind each row, under its room and its words; everything within the clip, never in the price column', () => {
  for (const r of KINDS) {
    const c = drawn(r), g = c.fills[0], own = c.texts.slice(1, -2); assert.equal(g.color, RANGE_ROW_COLORS.ground); for (const t of own) assert.ok(t.x >= g.x0 && t.x1 <= g.x1 && g.y0 < t.y && g.y1 > t.y, t.str);
    assert.deepEqual(c.clips.map((q) => [q.x1, q.y0, q.y1]), [[860, 100, 600]]);
  }
  for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }]]) {
    const { c, L } = render(model({ rr: { M1: row(240, 1, 400), M15: row(0, 1, 400) }, board: Boolean(view) }), aspect, view), i = c.texts.findIndex((t) => t.str === 'RANGE');
    for (const t of c.texts.slice(i - 1, i + 7)) assert.ok(t.x >= L.chart.x - 1e-6 && t.x1 <= L.chart.x + 0.8 * L.chart.w, `${t.str} at ${aspect}`);
  }
});

test('every canvas setting is given back, and the picture frozen dims the rows with it', () => {
  for (const r of [...KINDS, null]) { const c = recorder(); Object.assign(c, { strokeStyle: '#123456', lineWidth: 7, lineCap: 'square', lineJoin: 'bevel', globalAlpha: 0.4, dash: [3, 1], fillStyle: '#abcdef' }); const was = c.now(); rangeRows(c, rangeRowsOf({ M1: r, M15: null }), G(c)); assert.deepEqual(c.now(), was); for (const t of c.texts) assert.equal(t.a, 0.4); }
  const a = (live) => render(model({ rr: BOTH, live })).c.texts.filter((t) => ['RANGE', 'VOL'].includes(t.str)).map((t) => t.a); assert.equal(new Set(a(false)).size, 1); assert.ok(a(false)[0] < 1); assert.deepEqual(a(true), [1, 1, 1]);
});

test('whole values only: anything else is left out, never guessed', () => {
  for (const bad of [null, undefined, 3, 'x']) assert.equal(rangeRowsOf(bad), null); assert.deepEqual(rangeRowsOf({}), { M1: null, M15: null }); assert.deepEqual(rangeRowsOf({ M1: 'x', M15: 4 }), { M1: null, M15: null });
  const one = (r) => rangeRowsOf({ M1: r }).M1;
  for (const n of [0, -2, 1.5, NaN, '4', undefined]) assert.equal(one({ run: { n }, out: null, live: 1 }).run, null); assert.equal(one({ run: null, live: 1 }).live, 0, 'no range runs: nothing to break');
  for (const o of [{ d: 0, k: 1 }, { d: 1, k: -1 }, { d: 1, k: 1.5 }, { d: 1 }, 'x']) assert.equal(one({ run: { n: 3 }, out: o }).out, null);
  assert.equal(one({ run: { n: 3 }, live: 'up' }).live, 0); assert.equal(one({ out: { d: 1, k: 2, failed: 'yes' } }).out.failed, false); assert.deepEqual(one(row(3, 1, 2, { live: -1 })), row(3, 1, 2, { live: -1 }));
});
