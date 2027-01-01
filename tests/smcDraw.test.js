import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smcSignalOf, SMC_COLORS, SMC_SIZE, SMC_PALE, SMC_HOOK } from '../src/ui/smcDraw.js';
import { PRICE_LINE } from '../src/ui/priceLine.js';
import { LAYERS } from '../src/analyzers/smcConfluence.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';
import { FOOT_SIZE } from '../src/ui/footDraw.js';
import { FOOT } from './footScene.js';

/*
 * SMC Confluence on the picture (src/ui/smcDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call: instructions sections 12 and 16 (test 10).
 * Without the key, not whole, or while the data is not live, the picture is what it always was, call for call. (In a real browser, on real moments, pixel by pixel: mockups/smc-confluence/tools/app.mjs.)
 */
const M5 = 300_000, STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap', 'lineJoin'];
function recorder() {
  const calls = [], stack = [], marks = []; let path = [];
  const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', lineJoin: 'miter', calls, stack, marks, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  const box = () => ({ x0: Math.min(...path.map((p) => p[0])), x1: Math.max(...path.map((p) => p[0])), y0: Math.min(...path.map((p) => p[1])), y1: Math.max(...path.map((p) => p[1])) });
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  const mark = (m, call) => { calls.push(call); marks.push({ ...m, key: JSON.stringify(call), alpha: c.globalAlpha }); };
  c.fillRect = (x, y, w, h) => mark({ kind: 'rect', x0: x, x1: x + w, y0: y, y1: y + h, color: c.fillStyle }, ['fillRect', x, y, w, h, c.fillStyle]);
  c.fill = () => mark({ kind: 'fill', ...box(), pts: path.slice(), color: c.fillStyle }, ['fill', path.flat().join(), c.fillStyle]);
  for (const n of ['stroke', 'strokeRect']) c[n] = (...a) => mark({ kind: n, ...(n === 'stroke' ? box() : { x0: a[0], x1: a[0] + a[2], y0: a[1], y1: a[1] + a[3] }), pts: path.slice(), color: c.strokeStyle, width: c.lineWidth }, [n, ...a, path.flat().join(), c.strokeStyle]);
  c.strokeText = (...a) => { calls.push(['strokeText', ...a, c.strokeStyle]); };
  c.fillText = (s, x, y) => { const size = c.size(), w = String(s).length * 0.6 * size, x0 = c.textAlign === 'center' ? x - w / 2 : c.textAlign === 'right' ? x - w : x; mark({ kind: 'text', str: String(s), size, x0, x1: x0 + w, y0: y - 0.42 * size, y1: y + 0.42 * size, color: c.fillStyle }, ['fillText', String(s), x, y, c.fillStyle, size]); };
  c.beginPath = () => { path = []; calls.push(['beginPath']); }; for (const n of ['moveTo', 'lineTo']) c[n] = (x, y) => { path.push([x, y]); calls.push([n, x, y]); };
  c.arcTo = (...a) => { path.push([a[0], a[1]], [a[2], a[3]]); calls.push(['arcTo', ...a]); }; c.arc = (x, y, r, ...a) => { path.push([x - r, y - r], [x + r, y + r]); calls.push(['arc', x, y, r, ...a]); }; c.rect = (x, y, w, h) => { path.push([x, y], [x + w, y + h]); calls.push(['rect', x, y, w, h]); };
  c.quadraticCurveTo = (...a) => { path.push([a[2], a[3]]); calls.push(['quadraticCurveTo', ...a]); }; for (const n of ['closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect']) c[n] = (...a) => { calls.push([n, ...a]); }; c.createLinearGradient = () => ({ addColorStop() {} });
  return c;
}
const wave = Array.from({ length: 130 }, (_, i) => { const y = (k) => 60_000 + 200 * Math.cos((k - 101) / 9), o = y(i), c = y(i + 1); return { t: i * M5, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c }; }), END = 129 * M5, SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]], [1, [862, 470]], [1, [1200, 644]], [1, [1810, 980]]];
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(wave.slice(0, -1), wave.at(-1), 'M5', [], 150, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL', 'R500', 'S5'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, ten: null, move: { p: 60_000, near: 60, far: 95, passed: false }, foot: null, absorb: null, odds: { side: 1, pct: 78 }, ...o });
const draw = (m, aspect = 16 / 9, page = null, offset = 0) => {
  const f = page ? { width: page[0], height: page[1], base: page[1], view: { offset } } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); assert.equal(c.globalAlpha, 1);
  for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, marks: c.marks, L, width: f.width, height: f.height };
};
/** What a picture has that another has not. */
const own = (a, b) => { const left = new Map(); for (const m of b.marks) left.set(m.key, (left.get(m.key) ?? 0) + 1); return a.marks.filter((m) => { const n = left.get(m.key) ?? 0; if (n) left.set(m.key, n - 1); return !n; }); };

const NAMES = LAYERS.map((l) => l.name), layers = (n) => NAMES.map((name, i) => ({ name, state: i < n ? 'PASS' : ['FAIL', 'PART', 'UNKNOWN'][i % 3] })), P = wave.at(-1).c;
const BASE = { signal: 'NO TRADE', full: false, stage: 'NONE', late: false, end: null, born: null, side: 1, model: null, bull: 61, bear: 39, passed: 4, matched: 11, total: 28, waits: null, veto: null, price: null, invalid: null, target: null, t1: null, tf: { M1: 1, M5: 1, M15: 1, H1: 0, H4: -1 }, layers: layers(4), poi: null, sweep: null, place: 38 };
const POI = (side) => ({ kind: 'OB+FVG', tf: 'M15', side, lo: P - 30, hi: P - 10, state: 'TAPPED', born: END - 14 * M5 }), on = (side, o = {}) => ({ ...BASE, side, signal: side > 0 ? 'BUY' : 'SELL', stage: 'NEW', bull: side > 0 ? 72 : 28, bear: side > 0 ? 28 : 72, passed: 7, layers: layers(7), price: P, invalid: P - side * 60, target: P + side * 180, born: END, poi: POI(side), sweep: { t: END - 9 * M5, side }, ...o });
const NONE = BASE, WATCH = { ...BASE, stage: 'WATCH', waits: 'WAITS ZONE', poi: POI(1) }, ARMED = { ...BASE, side: -1, stage: 'ARMED', waits: 'WAITS M1', passed: 7, layers: layers(7), bull: 29, bear: 71, poi: POI(-1), sweep: { t: END - 9 * M5, side: -1 } };
const BUY = on(1), SELL = on(-1), SBUY = on(1, { signal: 'STRONG BUY', passed: 9, layers: layers(9) }), SSELL = on(-1, { signal: 'STRONG SELL', passed: 9, layers: layers(9) }), TEN = on(1, { signal: 'STRONG BUY', full: true, passed: 10, layers: layers(10), bull: 91, bear: 9 }), TENS = on(-1, { signal: 'STRONG SELL', full: true, passed: 10, layers: layers(10), bull: 9, bear: 91 });
const RUN = on(1, { stage: 'RUNNING' }), REACHED = { ...BUY, signal: 'NO TRADE', stage: 'REACHED' }, INVALID = { ...SELL, signal: 'NO TRADE', stage: 'INVALID' }, UNKNOWN = { ...BASE, bull: null, bear: null, passed: 0, layers: layers(0).map((l) => ({ ...l, state: 'UNKNOWN' })), side: 0 };
const EVERY = { NONE, WATCH, ARMED, BUY, SELL, SBUY, SSELL, TEN, TENS, RUN, REACHED, INVALID, UNKNOWN };
/** What stands over it in the strip left of the candles: the Footprint's column and the Whale Tracker's row, as they always do in the app; and an event's tile under them. */
const COLUMN = { foot: FOOT, whale: { side: 1, share: 71, buy: 0.2, sell: 0.08 } }, EVENT = { ...COLUMN, event: { name: 'CPI', m: 12, hot: true, left: 0.4 } };
const pair = (v, o = {}, a = 16 / 9, page = null, offset = 0) => { const was = draw(model(o), a, page, offset), r = draw(model({ smcSignal: v, ...o }), a, page, offset); return { was, r, own: own(r, was) }; };
const words = (list) => list.filter((m) => m.kind === 'text'), said = (list) => words(list).map((m) => m.str).join(' '), on2 = (a, b) => a.x1 > b.x0 + 0.5 && a.x0 < b.x1 - 0.5 && a.y1 > b.y0 + 0.5 && a.y0 < b.y1 - 0.5;
/** The candles' box of a picture. */
const candles = (L) => { const B = L.chart; return { x0: L.view?.x0 ?? Math.max(B.x, FOOT_SIZE.strip * L.line), x1: L.view?.x1 ?? B.x + B.w, y0: B.y, y1: L.view?.y1 ?? B.y + B.h }; };
/** Arrow heads: three points, the third the tip. up: 1, down: −1. */
const heads = (list) => list.filter((m) => m.kind === 'fill' && m.pts.length === 3 && m.pts[0][1] === m.pts[1][1]).map((m) => ({ ...m, way: m.pts[2][1] < m.pts[0][1] ? 1 : -1 }));

test('without the key, not whole, or not live: the picture is what it was, call for call', () => {
  const bad = [undefined, null, 5, 'BUY', {}, [], { ...BUY, signal: 'HOLD' }, { ...BUY, stage: 'SOON' }, { ...BUY, side: 2 }, { ...BUY, side: 0 }, { ...BUY, layers: [] }, { ...BUY, layers: null }, { ...BUY, layers: [{ name: 'HTF', state: 'YES' }] }, { ...BUY, passed: '7' }, { ...BUY, passed: undefined }, { ...BUY, bull: 72.5 }, { ...BUY, bull: null }, { ...BUY, bear: 101 }, { ...BUY, price: NaN }, { ...BUY, invalid: null }, { ...BUY, target: undefined }, { ...BUY, born: null }, { ...BUY, stage: 'ARMED' }, { ...NONE, stage: 'NEW' }];
  for (const [a, page] of ALL) { const was = draw(model(), a, page).calls; for (const smcSignal of bad) assert.deepEqual(draw(model({ smcSignal }), a, page).calls, was, JSON.stringify(smcSignal)); for (const v of Object.values(EVERY)) assert.deepEqual(draw(model({ smcSignal: v }, false), a, page).calls, draw(model({}, false), a, page).calls, 'not live'); }
  for (const v of bad) assert.equal(smcSignalOf(v), null); for (const v of Object.values(EVERY)) assert.equal(smcSignalOf(v).signal, v.signal);
  assert.equal(smcSignalOf({ ...BUY, poi: { ...BUY.poi, lo: NaN } }).poi, null, 'a zone that is not whole is left out, the rest stays'); assert.equal(smcSignalOf({ ...BUY, sweep: { t: 1 } }).sweep, null);
});

test('every state says SMC, how many layers are full, and the % of the side ahead; the way by the arrow head\'s shape too', () => {
  for (const [a, page] of ALL) for (const [name, v] of Object.entries(EVERY)) {
    const { r, own: list } = pair(v, {}, a, page), text = said(list), where = `${name} ${a} ${page}`; assert.match(text, /SMC/, where); assert.ok(text.includes(`${v.passed}/${NAMES.length}`), where); assert.ok(text.includes(v.bull === null ? '--' : `${v.side < 0 ? v.bear : v.bull}%`), where);
    if (v.stage === 'NEW') { assert.ok(words(list).some((m) => m.str === v.signal), where); const big = heads(list).filter((h) => h.x0 >= candles(r.L).x0 - 1).sort((p, q) => (q.x1 - q.x0) - (p.x1 - p.x0))[0]; assert.equal(big.way, v.side, `${where}: the plate's head`); assert.ok(text.includes(`${v.bull}%`) && text.includes(`${v.bear}%`), `${where}: both sides`); }
    if (v.stage === 'RUNNING') assert.ok(text.includes(`SMC ${v.signal}`), where); if (v.waits) assert.ok(text.includes(v.waits), where); if (v.stage === 'REACHED' || v.stage === 'INVALID') assert.ok(text.includes(`SMC ${v.side > 0 ? 'BUY' : 'SELL'} ${v.stage}`), where);
    if (v.signal === 'NO TRADE' && v.stage !== 'REACHED' && v.stage !== 'INVALID') assert.doesNotMatch(text, /BUY|SELL/, where);
  }
});

test('plain, STRONG and all layers full look different: a rim, a filled plate, the count on white with a white frame', () => {
  const C = SMC_COLORS; for (const side of [1, -1]) { const k = side > 0 ? C.up : C.down, plate = (v) => { const { own: list } = pair(v), i = list.findIndex((m) => m.kind === 'text' && m.str === v.signal), before = list.slice(0, i), ground = before.findLast((m) => m.kind === 'fill' && m.pts.length > 3), rim = before.findLast((m) => m.kind === 'stroke' && m.pts.length > 3); return { ground: ground.color, rim: rim.color, word: list[i].color, white: list.slice(i).some((m) => m.kind === 'fill' && m.pts.length > 3 && m.color === C.text) }; };
    assert.deepEqual(plate(side > 0 ? BUY : SELL), { ground: C.plate, rim: k, word: k, white: false }); assert.deepEqual(plate(side > 0 ? SBUY : SSELL), { ground: k, rim: k, word: C.dark, white: false }); assert.deepEqual(plate(side > 0 ? TEN : TENS), { ground: k, rim: C.text, word: C.dark, white: true }); }
});

test('no letter smaller than 0.3 of the line, everything inside the picture, no word of it on another word or on another of its own', () => {
  const V = { side: 1, grade: 2, late: false }, others = [{}, COLUMN, EVENT, { five: V }, { ...COLUMN, five: V }, { five: { side: -1, grade: 2, late: false } }];
  for (const [a, page] of ALL) for (const o of others) for (const [name, v] of Object.entries(EVERY)) {
    const { r, own: list } = pair(v, o, a, page), line = r.L.line, mine = words(list), rest = words(r.marks).filter((m) => !mine.includes(m)), where = `${name} ${a} ${page} ${Object.keys(o)}`;
    for (const m of mine) { assert.ok(m.size >= SMC_SIZE.small * line - 1e-6 || m.x1 - m.x0 >= 0.7 * line, `${where}: ${m.str} ${m.size / line}`); assert.ok(m.x0 >= -0.5 && m.x1 <= r.width + 0.5 && m.y0 >= 0 && m.y1 <= r.height, `${where}: ${m.str} inside`); }
    for (const [i, m] of mine.entries()) { for (const q of rest) assert.ok(!on2(m, q), `${where}: ${m.str} on ${q.str}`); for (const q of mine.slice(i + 1)) assert.ok(!on2(m, q), `${where}: ${m.str} on its own ${q.str}`); }
  }
});

test('how much of the chart it covers: nothing without a setup, little before a signal, the new signal at most 2.5 %', () => {
  // the words' boxes and the filled shapes on the candles' box, thin lines apart (thinner than 0.1 of the line)
  const V = { side: 1, grade: 2, late: false }, frames = [{}, COLUMN, { five: V }, { ...COLUMN, five: V }, { five: { side: -1, grade: 2, late: false } }]; // (in the other engines' frames too)
  for (const [a, page] of ALL) for (const o of frames) for (const [name, v] of Object.entries(EVERY)) {
    const { r, own: list } = pair(v, o, a, page), line = r.L.line, box = candles(r.L), cut = (m) => Math.max(0, Math.min(m.x1, box.x1) - Math.max(m.x0, box.x0)) * Math.max(0, Math.min(m.y1, box.y1) - Math.max(m.y0, box.y0));
    const shapes = list.filter((m) => ['text', 'fill', 'rect'].includes(m.kind) && m.y1 - m.y0 > 0.1 * line && m.x1 - m.x0 > 0.1 * line), plate = shapes.find((m) => m.kind === 'fill' && m.pts.length > 3), sum = shapes.filter((m) => m === plate || !plate || !on2(m, plate)).reduce((n, m) => n + cut(m), 0), share = (100 * sum) / ((box.x1 - box.x0) * (box.y1 - box.y0));
    const most = v.stage === 'NEW' ? 2.6 : v.stage === 'WATCH' || v.stage === 'ARMED' ? 1.05 : 0.5; assert.ok(share <= most, `${name} ${a} ${page} ${Object.keys(o)}: ${share.toFixed(2)} %`); // (whole boxes, the plate's rim and the small marks too: a little over the limits themselves, 2.5, 1 and 0.5; the real letters' pixels: tools/app.mjs)
  }
});

test('nothing on the chart while it is scrolled back: only the words beside and under it', () => {
  for (const page of [[1040, 1383], [1200, 644]]) for (const v of Object.values(EVERY)) { const { r, own: list } = pair(v, {}, 1, page, 30), { y1, x0 } = candles(r.L); assert.ok(list.length); for (const m of list) assert.ok(m.x0 < x0 || m.y1 > y1 - 0.02 * r.L.line, `${v.stage}: ${m.kind} ${m.str ?? ''}`); }
});

test('one mark of each: a zone, a sweep, two prices; the zone as a bracket, not a filled box; off the chart a small head at the edge', () => {
  for (const [a, page] of ALL) { const { r, own: list } = pair(ARMED, {}, a, page), line = r.L.line, box = candles(r.L); assert.ok(words(list).filter((m) => m.str.startsWith('M15 OB+FVG')).length <= 1); for (const m of list.filter((q) => q.kind === 'fill' || q.kind === 'rect')) if (m.x0 > box.x0 && m.y1 < box.y1 - 0.01) assert.ok(m.y1 - m.y0 < 0.4 * line || m.x1 - m.x0 < 0.4 * line, 'no filled box');
    const far = pair({ ...WATCH, poi: { ...POI(1), lo: P - 9000, hi: P - 8900 } }, {}, a, page).own, edge = heads(far).filter((h) => h.x0 > box.x1 - 0.7 * line && h.y1 < box.y1 + 1); assert.equal(edge.length, 1, `${a} ${page}`); assert.equal(edge[0].way, -1); }
});

/** The hook of a picture, or null: the line's points from the bow's one end round to the arrow head, half its thickness, the middle of its bow. Drawn once: its dark rim, then its ink. */
const hookOf = (r) => {
  const u = r.L.line, is = (m) => m.kind === 'stroke' && m.pts.length === 7 && Math.abs(m.pts[1][0] - m.pts[0][0] - 2 * SMC_HOOK.s * u) < 1e-6, all = r.marks.filter(is); if (!all.length) return null; assert.equal(all.length, 2, 'once, its dark rim and its ink'); assert.deepEqual(all.map((m) => m.color), [SMC_COLORS.dark, SMC_COLORS.text]);
  const { pts: p, width } = all[1], s = SMC_HOOK.s * u, x = (p[0][0] + p[1][0]) / 2, y = (p[0][1] + p[1][1]) / 2, d = Math.sign(p[2][1] - p[3][1]), line = Array.from({ length: 25 }, (_, i) => [x + s * Math.cos((Math.PI * i) / 24), y + d * s * Math.sin((Math.PI * i) / 24)]);
  for (const [q, w] of [[p[2], p[3]], [p[4], p[5]], [p[5], p[6]]]) for (let i = 0; i <= 12; i++) line.push([q[0] + ((w[0] - q[0]) * i) / 12, q[1] + ((w[1] - q[1]) * i) / 12]); return { x, y, d, line, half: width / 2 };
};
/** The boxes the candles are drawn in, last of all on the chart, with their dark edges. */
const solid = (r) => r.calls.slice(r.calls.findLastIndex(([n]) => n === 'clip')).filter(([n]) => n === 'rect').map(([, x, y, w, h]) => ({ x0: x, x1: x + w, y0: y, y1: y + h }));
const inside = (h, b) => h.line.some(([x, y]) => x + h.half > b.x0 && x - h.half < b.x1 && y + h.half > b.y0 && y - h.half < b.y1);

test('the hook where the stops were taken is seen whole: no candle lies over any part of it, nor does it lie on a word; it stands at its own candle, under its low or over its high', () => {
  const D = (d, k) => ({ d, pct: 72, n: 2, of: 3, k, sure: true }), LINE = { lines: [{ d: 1, st: 'active', n: 3, x: 0.8, live: null, sure: false, fails: 0 }] }, RANGE = { run: { n: 16 }, out: { d: 1, k: 22, failed: false }, live: 0 };
  const rows = { trendlineRows: { M1: LINE, M15: LINE }, rangeRows: { M1: RANGE, M15: RANGE }, rowLean: { trendline: { M1: 75, M15: 25 }, range: { M1: 60, M15: 40 } }, divRows: { M1: D(1, 3), M5: D(-1, 9), M15: D(1, 15) } }; let all = 0, hooks = 0;
  for (const more of [{}, rows]) for (const [a, page] of ALL) for (let k = 1; k < 40; k += 2) for (const side of [1, -1]) {
    const r = draw(model({ smcSignal: { ...WATCH, sweep: { t: END - k * M5, side } }, ...more }), a, page), box = candles(r.L), h = hookOf(r), at = `${a} ${page} ${k} ${side}`, own = solid(r).filter((b) => b.x1 - b.x0 > 2); all++; if (!h) continue; hooks++;
    assert.ok(own.length > 20, 'the candles'); assert.equal(solid(r).some((b) => inside(h, b)), false, `a candle over it: ${at}`); assert.deepEqual(r.marks.filter((m) => m.kind === 'text' && inside(h, m)).map((m) => m.str), [], `on a word: ${at}`);
    for (const [x, y] of h.line) assert.ok(x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1, `out of the chart: ${at}`); assert.equal(h.d, side);
  }
  assert.ok(hooks > 0.75 * all, `${hooks} of ${all}`);
});

test('the hook between tall candles: beside them, its arrow head to the other side where that is nearer; at the chart\'s lowest low still there', () => {
  // a candle whose low is taken, right of it one that falls far under it; and the chart's lowest low
  const flat = (i, o = {}) => ({ t: i * M5, o: 60_000, h: 60_030, l: 59_970, c: i % 2 ? 60_010 : 59_990, ...o }), deep = (k) => Array.from({ length: 130 }, (_, i) => (i === k ? flat(i, { l: 59_900 }) : i === k + 1 ? flat(i, { o: 59_990, c: 59_700, l: 59_690 }) : i > k + 1 ? flat(i, { o: 59_720, c: 59_740, h: 59_760, l: 59_700 }) : flat(i)));
  const shown = (list, t, side) => draw(model({ chart: chartOf(list.slice(0, -1), list.at(-1), 'M5', [], 150, null), smcSignal: { ...WATCH, poi: null, sweep: { t, side } } })); const c = deep(118), r = shown(c, 118 * M5, 1), h = hookOf(r); assert.ok(h); assert.equal(solid(r).some((b) => inside(h, b)), false);
  const tip = h.line.at(-13); assert.ok(tip[0] < h.x, 'the arrow head away from the tall candle');
  const low = Array.from({ length: 130 }, (_, i) => flat(i, i === 110 ? { l: 59_600 } : {})), q = shown(low, 110 * M5, 1), g = hookOf(q); assert.ok(g, 'at the very bottom it is beside the wick'); assert.equal(solid(q).some((b) => inside(g, b)), false); assert.ok(Math.max(...g.line.map((p) => p[1])) <= candles(q.L).y1);
});

test('the hook does not go to and fro while trades come in: within one candle it leaves its place three times at most, and the white line at the price now crosses it only where there is no place near without', () => {
  let seed = 7, runs = 0, crossed = 0, seen = 0; const rnd = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  for (const k of [1, 2, 3, 5]) for (const side of [1, -1]) for (let n = 0; n < 6; n++) {
    const t = END - k * M5, b = wave.at(-1 - k), o = wave.at(-1).o, near = side > 0 ? b.l : b.h; let h = o, l = o; const places = [];
    for (let j = 0; j < 20; j++) {
      const p = o + rnd() * 1.3 * (near - o) + (rnd() - 0.5) * 12; h = Math.max(h, p); l = Math.min(l, p); const r = draw(model({ chart: chartOf(wave.slice(0, -1), { t: END, o, h, l, c: p }, 'M5', [], 150, null), smcSignal: { ...WATCH, poi: null, sweep: { t, side } } })), g = hookOf(r), box = candles(r.L); if (!g) { places.push(null); continue; } seen++;
      places.push(Math.round((100 * (g.x - box.x0)) / r.L.line)); const now = r.marks.findLast((m) => m.kind === 'rect' && m.color === PRICE_LINE.color && m.x1 - m.x0 > 0.95 * (box.x1 - box.x0)); assert.ok(now, 'the line at the price now'); if (inside(g, now)) crossed++;
    }
    runs++; assert.ok(places.filter((x, j) => j && x !== places[j - 1]).length <= 3, `${k} ${side}: ${places}`);
  }
  assert.ok(runs === 48 && seen > 800, `${runs} ${seen}`); assert.ok(crossed < 0.1 * seen, `${crossed} of ${seen}`);
});

test('its words beside another engine\'s frame: smaller, clear of that engine\'s own plate', () => {
  const V = { side: 1, grade: 2, late: false }; for (const [a, page] of ALL) for (const v of [BUY, SSELL, TEN]) { const { r, own: list } = pair(v, { five: V }, a, page), plate = list.find((m) => m.kind === 'fill' && m.pts.length > 3), call = words(r.marks).find((m) => m.str === 'STRONG UP'); assert.ok(call && plate); assert.ok(!on2(plate, call), `${a} ${page}`); assert.ok(plate.y1 - plate.y0 < 0.5 * r.L.line); }
});

/** The two halves of the range's bar, the bottom's first: green, red. */
const barOf = (list) => list.filter((m) => m.kind === 'rect' && [SMC_COLORS.cheap, SMC_COLORS.dear].includes(m.color)).sort((a, b) => (a.color === SMC_COLORS.dear) - (b.color === SMC_COLORS.dear));
/** The timeframes' ways in the strip: the big arrow heads (1, −1) and the wide dashes (0), from the top down (those of the % are small). */
const waysOf = (strip, line) => [...heads(strip), ...strip.filter((m) => m.kind === 'rect' && m.color === SMC_COLORS.dim).map((m) => ({ ...m, way: 0 }))].filter((m) => m.x1 - m.x0 > 0.2 * line).sort((a, b) => a.y0 - b.y0);
/** Every floating window, and the page's chart on a phone. */
const LEFT = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]]];

test('which way M1, M5 and M15 go and where price stands in the range: left of the candles in every floating window and on the page, at every stage, under the Footprint and the Whale Tracker; the arrow heads and the upright bar under or beside them in the middle of the strip, big, without letters', () => {
  const tf = { M1: 1, M5: -1, M15: 0, H1: 0, H4: -1 }, C = SMC_COLORS;
  for (const [a, page] of LEFT) for (const [name, v] of Object.entries(EVERY)) {
    const { r, own: list } = pair({ ...v, tf }, COLUMN, a, page), line = r.L.line, wide = candles(r.L).x0, strip = list.filter((m) => m.x1 <= wide + 1e-6), where = `${name} ${a} ${page}`, ways = waysOf(strip, line);
    assert.deepEqual(ways.map((m) => [m.way, m.color]), [[1, C.up], [-1, C.down], [0, C.dim]], `${where}: M1, M5, M15 one under the other; no side, a dash`); assert.ok(ways.every((m, i) => !i || m.y0 >= ways[i - 1].y1), `${where}: apart`); assert.ok(ways[0].y0 > words(r.marks).find((m) => m.str === 'W').y1, `${where}: under the Whale Tracker`);
    const bar = barOf(strip), even = (x0, x1) => Math.abs(x0 - (wide - x1)) < 1e-6; // (from the picture's edge to the candles)
    const [low, top] = bar, long = low.y1 - top.y0, below = top.y0 >= ways[2].y1, first = ways.slice(0, 2), mid = (m) => (m.x0 + m.x1) / 2, room = page || a < 0.9; assert.ok(!room || below, `${where}: where there is room the bar stands under the arrows`);
    for (const m of ways) assert.ok(Math.abs(mid(m) - mid(ways[0])) < 1e-6, `${where}: one under the other`); if (below) for (const m of [...ways, ...bar]) assert.ok(even(m.x0, m.x1), `${where}: as much room at its left as at its right`);
    else { assert.ok(even(ways[0].x0, low.x1), `${where}: as much room left of the arrows as right of the bar`); assert.ok(low.x0 > ways[0].x1 + 0.1 * line && top.y0 <= ways[0].y0 + 1e-6 && low.y1 >= ways[2].y1 - 1e-6, `${where}: beside all three of them`); }
    for (const m of first) assert.ok(m.x1 - m.x0 > (room ? 0.43 : 0.32) * line, `${where}: bigger than the 0.26 and 0.24 they were`); assert.ok(long > (room ? 2.1 : 0.98) * line && low.x1 - low.x0 > (below ? 0.16 : 0.19) * line, `${where}: a bigger bar than the 1.3 and 0.8 it was`);
    assert.ok(top.y0 > words(r.marks).find((m) => m.str === 'W').y1 && words(strip).every((m) => m.y0 > low.y1), `${where}: between the Whale Tracker and the count`);
    assert.deepEqual(words(strip).filter((m) => /^([PD]|M\d+)$/.test(m.str)), [], `${where}: no letters beside the arrows and the bar`); assert.deepEqual(barOf(strip).map((m) => m.color), [C.cheap, C.dear], where); const text = said(list); const counts = text.split(`${v.passed}/${NAMES.length}`).length - 1; assert.ok(counts === 1 || (v.full && counts === 2), `${where}: the count once, there or in the gap (all layers full: on the plate too)`); assert.match(text, /SMC/);
  }
  // the one minute of another engine's frame, which lies on that side of the strip: the count and the % where there is room for one of the two only
  const V = { side: 1, grade: 2, late: false }, left = (a, o) => { const { r, own: list } = pair({ ...WATCH, tf }, { ...COLUMN, ...o }, a), strip = list.filter((m) => m.x1 <= candles(r.L).x0 + 1); return [words(strip).map((m) => m.str), barOf(strip).length ? waysOf(strip, r.L.line).map((m) => m.way) : null]; };
  assert.deepEqual(left(16 / 9, { five: V }), [['SMC', '4/10', '61%'], null]); assert.deepEqual(left(16 / 9, {}), [[], [1, -1, 0]]); assert.deepEqual(left(9 / 16, {}), [['SMC', '4/10', '61%'], [1, -1, 0]]); assert.deepEqual(left(9 / 16, { five: V }), left(9 / 16, {})); assert.deepEqual(left(16 / 9, EVENT), [[], null], 'an event\'s tile stands there');
});

test('the % is the stronger side\'s with its own arrow and colour, also when the setup goes the other way; a new signal: both sides\'; even: a dash', () => {
  const C = SMC_COLORS, beside = (list, w) => heads(list).filter((h) => h.x1 <= w.x0 + 1 && h.x1 > w.x0 - 0.12 * w.size / SMC_SIZE.small && h.y0 < (w.y0 + w.y1) / 2 && h.y1 > (w.y0 + w.y1) / 2).map((h) => [h.way, h.color]), pcts = (v, a, page, o) => { const { own: list } = pair(v, o, a, page); return words(list).filter((m) => /%$/.test(m.str)).map((m) => [m.str, m.color, beside(list, m)]); };
  for (const [a, page] of ALL) for (const o of page ? [{}] : [{}, COLUMN]) for (const base of [WATCH, NONE, RUN, REACHED]) { // (in the strip, and in a wide window's gap)
    const where = `${base.stage} ${a} ${page} ${Object.keys(o)}`; assert.deepEqual(pcts({ ...base, side: 1, bull: 46, bear: 54 }, a, page, o), [['54%', C.down, [[-1, C.down]]]], where); assert.deepEqual(pcts({ ...base, side: 1, bull: 54, bear: 46 }, a, page, o), [['54%', C.up, [[1, C.up]]]], where); assert.deepEqual(pcts({ ...base, side: 1, bull: 50, bear: 50 }, a, page, o), [['50%', C.dim, []]], where);
  }
  for (const o of [{}, COLUMN]) { const both = pcts({ ...SELL, bull: 40, bear: 60 }, 16 / 9, null, o).sort(); assert.deepEqual(both, [['40%', C.up, [[1, C.up]]], ['60%', C.down, [[-1, C.down]]]]); }
  const { own: list } = pair({ ...WATCH, bull: 46, bear: 54 }, COLUMN), wait = words(list).find((m) => m.str === 'WAITS ZONE'); assert.deepEqual(beside(list, wait), [[1, C.up]], 'what it waits for keeps the setup\'s own way');
});

test('price\'s mark on the range\'s bar: in the green half below the middle, in the red one above it (the page\'s chart the same as the floating window: a needle, no ball, no letters); not known: no bar; a timeframe not known: a dash, none known: the count and the % as ever', () => {
  const ball = (place, a, page) => { const { r, own: list } = pair({ ...NONE, place }, COLUMN, a, page), box = candles(r.L), inside = (m) => m.x1 <= box.x0 + 1, bar = barOf(list.filter(inside)), line = r.L.line, dots = list.filter((m) => m.kind === 'rect' && m.color === SMC_COLORS.text && inside(m)); assert.equal(list.filter((m) => m.kind === 'fill' && m.color === SMC_COLORS.text && m.pts.length === 2 && inside(m)).length, 0, 'no ball'); return { bar, dots, line }; };
  for (const [a, page] of LEFT) {
    const at = [0, 25, 50, 100].map((place) => { const { bar, dots, line } = ball(place, a, page), where = `${a} ${page} ${place}`; assert.equal(bar.length, 2, where); assert.equal(dots.length, 1, where); const [low, top] = bar, mid = (m) => -(m.y0 + m.y1) / 2, long = (m) => m.y1 - m.y0; assert.ok(Math.abs(long(low) - long(top)) < 1e-6 && mid(low) < mid(top) && low.x0 === top.x0 && low.x1 === top.x1 && long(low) > 2 * (low.x1 - low.x0), `${where}: upright, green below`); const [d] = dots, thin = d.y1 - d.y0, across = [low.x0 - d.x0, d.x1 - low.x1]; assert.ok(thin < 0.05 * line && across.every((x) => x > 0.04 * line), `${where}: a thin needle across the whole bar`); assert.ok(d.y1 <= low.y1 + 1e-6 && d.y0 >= top.y0 - 1e-6, `${where}: past the bar's end`); return (mid(dots[0]) - (mid(low) + mid(top)) / 2) / long(low); });
    assert.ok(at.every((x, i) => !i || x > at[i - 1]), `${a}: from the bottom to the top`); assert.ok([-1, -0.5, 0, 1].every((x, i) => Math.abs(at[i] - x) < 0.06), `${a}: exactly where price is: ${at}`); const none = ball(null, a, page); assert.equal(none.bar.length + none.dots.length, 0);
    assert.equal(heads(pair({ ...NONE, tf: { M1: 1 } }, COLUMN, a, page).own).filter((h) => h.color === SMC_COLORS.up).length, 2, 'M1\'s and the one of the %'); const bare = pair({ ...NONE, tf: {} }, COLUMN, a, page), x0 = candles(bare.r.L).x0, texts = words(bare.own).filter((m) => m.x1 <= x0 + 1).map((m) => m.str); assert.deepEqual(texts, ['SMC', '4/10', '61%'], `${a}`);
  }
});

test('the layers are pale until M5 has turned (the layer SHIFT full), and strong from then on, whatever is drawn beside them', () => {
  // the ten cells right under the candles: [colour, how strong], of a full one, and how many lie under a coloured one
  const C = SMC_COLORS, tiles = (v, a, page, o = {}) => { const { r, own: list } = pair(v, o, a, page), y1 = candles(r.L).y1, line = r.L.line; return list.filter((m) => m.kind === 'rect' && m.y0 > y1 - 0.02 * line && m.y1 < y1 + SMC_SIZE.gap * line && m.x0 >= candles(r.L).x0 - 1 && m.y1 - m.y0 < 0.1 * line); };
  const as = (states) => NAMES.map((name) => ({ name, state: states[name] ?? 'FAIL' })), few = { STRUCT: 'PART', LIQ: 'PASS', LOC: 'PASS', PROOF: 'PASS' }; assert.ok(SMC_PALE > 0.2 && SMC_PALE < 0.6);
  for (const [a, page] of ALL) for (const o of page ? [{}] : [{}, COLUMN]) for (const side of [1, -1]) {
    const k = side > 0 ? C.up : C.down, v = { ...WATCH, side, waits: 'WAITS SHIFT', passed: 3, poi: null }, where = `${a} ${page} ${side} ${Object.keys(o)}`, coloured = (x) => tiles(x, a, page, o).filter((m) => m.color === k), before = coloured({ ...v, layers: as(few) });
    assert.deepEqual(before.map((m) => m.alpha), Array(4).fill(SMC_PALE), where); assert.equal(tiles({ ...v, layers: as(few) }, a, page, o).filter((m) => m.color === C.track).length, 10, `${where}: over the empty cell, so that a pale one is not taken for an empty one`);
    assert.deepEqual(coloured({ ...v, layers: as({ ...few, SHIFT: 'PART' }) }).map((m) => m.alpha), Array(5).fill(SMC_PALE), `${where}: a break without force is no shift`);
    for (const x of [{ ...v, waits: 'WAITS SWEEP' }, { ...v, stage: 'ARMED', waits: 'WAITS ZONE' }]) assert.deepEqual(coloured({ ...x, layers: as({ ...few, SHIFT: 'PASS' }) }).map((m) => m.alpha), Array(5).fill(1), `${where} ${x.stage}: it has turned`);
  }
  for (const [a, page] of ALL) { const run = tiles(RUN, a, page).filter((m) => m.color === C.up); assert.equal(run.length, 7 + layers(7).filter((l) => l.state === 'PART').length); assert.ok(run.every((m) => m.alpha === 1), 'a signal that runs on'); }
  // nothing but the cells' colour differs
  const p = pair({ ...WATCH, layers: as(few) }).own, q = pair({ ...WATCH, layers: as({ ...few, SHIFT: 'PASS' }) }).own; assert.deepEqual(words(p).map((m) => m.key), words(q).map((m) => m.key));
});

test('it only draws: no request, timer, storage or clock of its own, no feed; its files are in the offline shell', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), sw = file('sw.js');
  for (const f of ['src/ui/smcDraw.js', 'src/data/smcFeed.js', 'src/analyzers/smcConfluence.js', 'src/analyzers/smcContext.js', 'src/analyzers/smcZones.js', 'src/analyzers/smcLiquidity.js', 'src/analyzers/smcStory.js']) assert.ok(sw.includes(`'./${f}'`), f);
  for (const f of ['src/ui/smcDraw.js', 'src/analyzers/smcConfluence.js', 'src/analyzers/smcContext.js', 'src/analyzers/smcZones.js', 'src/analyzers/smcLiquidity.js', 'src/analyzers/smcStory.js']) assert.doesNotMatch(bare(f), /fetch\(|https?:|WebSocket|XMLHttp|localStorage|indexedDB|AudioContext|setInterval|setTimeout|Date\.now|Math\.random/, f);
  assert.doesNotMatch(bare('src/ui/smcDraw.js'), /document|window\./);
});
