import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PATTERN_COLORS, PATTERN_ROW, STEPS, patternCard, patternCardOf, patternSign } from '../src/ui/patternScoreDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';
import { boardHeight } from '../src/ui/chartBoard.js';

/*
 * The Pattern Engine's card (src/ui/patternScoreDraw.js, called from src/ui/pipDraw.js) on a fake 2D context that records every call: it is there at every size and in every state, whatever else is in the picture; it covers nothing
 * and nothing is lost to it; without its key the picture is what it always was, call for call.
 */
const M5 = 300_000, file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap'];
function recorder(char = 0.6) { // (one width of a letter for all: the picture keeps the widths it has measured)
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * char * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  c.fillText = (s, x, y) => { const w = String(s).length * char * c.size(), left = c.textAlign === 'center' ? x - w / 2 : c.textAlign === 'right' ? x - w : x; calls.push(['fillText', String(s), left, y, w, c.size(), c.fillStyle, c.globalAlpha]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo', 'bezierCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; c.createLinearGradient = (...a) => ({ at: a, addColorStop() {} }); return c;
}
const LIST = Array.from({ length: 130 }, (_, i) => { const y = (k) => 60_000 + 200 * Math.cos((k - 100) / 9), o = y(i), c = y(i + 1); return { t: i * M5, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c }; });
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(LIST.slice(0, -1), LIST.at(-1), 'M5', [], 270, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, odds: { side: 1, pct: 78 }, liquidity: { side: 1, pct: 67, up: 60_150, down: 59_700 }, ...o });
const cell = (tf, code, dir, st, q = 0.7) => ({ tf, code, dir, st, q }), CELLS = [cell('H4', 'BRK', 1, 'done'), cell('H1', 'UP', 1, 'none', 0.3), cell('M30', 'TRI', 0, 'ready'), cell('M15', 'FLAG', 1, 'ready'), cell('M5', 'H&S', 1, 'done'), cell('M1', 'PIN', 0, 'fail', 0.2)];
const FOCUS = { name: 'INVERSE H&S', dir: 1, st: 'done', say: 'CONFIRMED', trig: 100_250, out: 99_810, edges: null, back: false, now: 100_400 }, five = (c) => CELLS.map((x) => (x.tf === 'M5' ? { ...x, ...c } : x));
const V = {
  bull: { kind: 'side', dir: 1, score: 78, word: 'BULLISH', sub: '5/6 AGREE', rival: null, cells: CELLS, focus: FOCUS, old: null },
  bear: { kind: 'side', dir: -1, score: 100, word: 'BEAR SETUP', sub: '6/6 AGREE', rival: null, cells: five({ dir: -1, st: 'ready' }), focus: { ...FOCUS, name: 'HEAD & SHOULDERS', dir: -1, st: 'ready', say: 'READY', trig: 99_810, out: 100_250, now: 99_900 }, old: null },
  clash: { kind: 'clash', dir: 0, score: 38, word: 'CONFLICT', sub: '', rival: 'M15', cells: five({}).map((x) => (x.tf === 'M15' ? { ...x, dir: -1 } : x)), focus: { ...FOCUS, say: 'M15 AGAINST' }, old: null },
  calm: { kind: 'calm', dir: 0, score: null, word: 'NO PATTERN', sub: { tf: 'M15', dir: -1, code: 'FLAG' }, rival: null, cells: five({ code: 'FLAT', dir: 0, st: 'none', q: 0.1 }), focus: { name: 'SIDEWAYS', dir: 0, st: 'none', say: '', trig: null, out: null, edges: [100_250, 99_810], back: false, now: 100_000 }, old: null },
  held: { kind: 'calm', dir: 0, score: null, word: 'NO SIDE YET', sub: 'M5 TRI', rival: null, cells: five({ code: 'TRI', dir: 0, st: 'ready' }), focus: { name: 'TRIANGLE', dir: 0, st: 'ready', say: 'NO SIDE YET', trig: null, out: null, edges: [100_250, 99_810], back: false, now: 100_000 }, old: null },
  hint: { kind: 'calm', dir: 0, score: null, word: 'NOT YET', sub: 'M5 DBL FORMS', rival: null, cells: five({ code: 'DBL', dir: -1, st: 'form', q: 0.3 }), focus: { name: 'DOUBLE TOP', dir: -1, st: 'form', say: 'FORMING', trig: null, out: null, edges: [100_250, 99_810], back: false, now: 100_000 }, old: null },
  wait: { kind: 'wait', dir: 0, score: null, word: 'LOADING', sub: 'H4 H1 M30', rival: null, cells: CELLS.map((x) => ({ tf: x.tf, code: '', dir: 0, st: 'wait', q: 0 })), focus: null, old: null },
};
const SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39], phone = [360, 412, 480].map((w) => [Math.round(w * 2.625), Math.round(boardHeight(w, 800, 2.625) * 2.625)]), SIZES = [...SHAPES.map((a) => [a, null]), ...phone.map((p) => [1, p]), [1, [1200, 644]], [1, [1810, 980]]];
const draw = (m, [aspect, page], { lines, own = false } = {}) => { const n = lines ?? (m.rsi !== undefined ? 1 : 0) + (m.flow !== undefined ? 1 : 0) + (m.patternScore !== undefined ? 1 : 0), f = page ? { width: page[0], height: page[1], base: page[1], view: { offset: 0 } } : { ...pictureFrame(own ? aspect : baseAspect(aspect, n), n), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); assert.equal(c.globalAlpha, 1); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, f }; };
const words = (L) => L.filter((k) => k[0] === 'fillText'), said = (L) => words(L).map((k) => k[1]), within = (r, k) => k[2] > r.x - 0.5 && k[2] + k[4] < r.x + r.w + 0.5 && k[3] > r.y && k[3] < r.y + r.h;
const card = (D) => words(D.calls).filter((k) => k[3] > D.L.rows.at(-1).y && k[3] < D.L.rows.at(-1).y + D.L.rows.at(-1).h);

test('always there: in every state and at every size, in the floating window and on the page: the side and its score, all six timeframes, M5\'s pattern by its name; every word inside the card, none on another', () => {
  for (const size of SIZES) for (const [id, v] of Object.entries(V)) {
    const D = draw(model({ patternScore: v }), size), r = D.L.rows.at(-1), own = card(D), T = own.map((k) => k[1]), at = `${id} ${size}`; assert.ok(Math.abs(r.h - PATTERN_ROW * D.L.line) < 0.01, at); assert.ok(own.length > 7, at);
    for (const tf of ['H4', 'H1', 'M30', 'M15', 'M5', 'M1']) assert.ok(T.includes(tf), `${at} ${tf}`); assert.ok(T.includes(v.word), at); if (v.score !== null) assert.ok(T.includes(String(v.score)), at); assert.ok(T.includes(v.focus?.name ?? 'WAITS FOR CANDLES'), at); for (const c of v.cells) if (c.code && c.tf !== 'M5') assert.ok(T.includes(c.code), `${at} ${c.code}`);
    if (v.focus?.trig) for (const p of [v.focus.trig, v.focus.out]) assert.ok(T.includes(p.toLocaleString('en-US')), `${at} ${p}`); if (v.focus?.edges) assert.ok(T.includes('100,250') && T.includes('99,810'), at); assert.ok(!T.some((t) => t.includes('%')), `${at}: no chance to win`);
    for (const k of own) assert.ok(within(r, k), `${at}: ${k[1]} in the card`); for (const a of own) for (const b of own) if (a !== b && a[2] < b[2] + b[4] - 0.5 && b[2] < a[2] + a[4] - 0.5) assert.ok(Math.abs(a[3] - b[3]) > 0.3 * (a[5] + b[5]), `${at}: ${a[1]} on ${b[1]}`);
  }
});

test('it stands on no other tile, and answers whatever is given to it: without the key alone the picture is what it was', () => {
  const bare = { odds: undefined, liquidity: undefined, heat: null, vol: undefined, rsi: undefined, flow: undefined, trend: null, level: undefined };
  for (const size of SIZES) { const all = (o) => card(draw(model({ ...o, patternScore: V.bull }), size)).map((k) => k[1]).filter((t) => t !== 'CONFIRMED').sort(); assert.deepEqual(all(bare), all({}), 'the same card (its last word only where there is room)'); assert.deepEqual(draw(model({ patternScore: undefined }), size).calls, draw(model(), size).calls); }
  for (const x of [null, 5, 'up', {}, [], { kind: 'side' }, { ...V.bull, score: NaN }, { ...V.bull, focus: null }, { ...V.bull, cells: null }, { ...V.bull, cells: [null, 7] }, { ...V.calm, focus: { edges: [1] } }, { ...V.bull, old: 'x' }, { wait: true }]) for (const size of [SIZES[0], SIZES[6], SIZES[8]]) { const T = card(draw(model({ patternScore: x }), size)).map((k) => k[1]); assert.ok(T.includes('M5') && T.includes('H4') && T.length >= 7, JSON.stringify(x)); }
  assert.deepEqual([patternCardOf(null).kind, patternCardOf(null).word, patternCardOf({ ...V.bull, score: 140 }).score, patternCardOf({ ...V.bull, dir: 5 }).dir], ['wait', 'LOADING', 100, 0]); assert.equal(patternCardOf(V.bull).cells.length, 6);
});

test('nothing is lost to it and nothing covered: the floating picture is a line taller, its chart as high as before; every other word is still there', () => {
  for (const size of SIZES.filter(([, p]) => !p)) { const a = draw(model(), size), b = draw(model({ patternScore: V.bull }), size), left = said(b.calls); assert.ok(b.L.chart.h > 0.92 * a.L.chart.h, `${size[0]}: in a window whose shape is fixed the chart gives a little`); for (const t of said(a.calls)) { const i = left.indexOf(t); assert.ok(i >= 0, `${size[0]}: ${t}`); left.splice(i, 1); } }
  { const a = draw(model(), [16 / 9, null], { own: true }), b = draw(model({ patternScore: V.bull }), [16 / 9, null], { own: true }); assert.ok(b.f.height > a.f.height + 0.9 * b.L.line); assert.equal(b.L.line, a.L.line); assert.ok(Math.abs(a.L.chart.h - b.L.chart.h) < 1.5, `the window as it opens: ${a.L.chart.h} ${b.L.chart.h}`); }
  for (const size of SIZES) { const D = draw(model({ patternScore: V.bull }), size), r = D.L.rows.at(-1), below = D.L.rows.at(-2); assert.ok(D.L.chart.y + D.L.chart.h <= r.y + 0.5, 'right under the chart'); assert.ok(r.y + r.h <= below.y + 0.5, 'over the volume engine\'s'); }
  assert.ok(file('src/ui/videoPip.js').includes('(model.flow !== undefined ? 1 : 0) + (model.patternScore !== undefined ? 1 : 0);'), 'the floating window makes the room');
});

test('not live: the last answer, its sides nearly without colour, and how old it is, as bright as ever', () => {
  const at = (old, size = SIZES[0]) => { const D = draw(model({ patternScore: { ...V.bull, old } }, false), size); return card(D); }, tag = (L) => L.find((k) => k[6] === PATTERN_COLORS.old); for (const size of SIZES) { const L = at(4, size), T = L.map((k) => k[1]), k = tag(L); assert.ok(T.includes('78') && T.includes('INVERSE H&S') && T.includes('100,250')); assert.deepEqual([k[1], k[7]], ['OLD 4 MIN', 1]); assert.ok(L.filter((x) => x !== k).every((x) => x[7] < 0.6 && ![PATTERN_COLORS.up, PATTERN_COLORS.down].includes(x[6])), 'nothing else is bright'); }
  assert.deepEqual([0, 1, 99, 130, 5999, 6000].map((m) => tag(at(m))[1]), ['NOT LIVE', 'OLD 1 MIN', 'OLD 99 MIN', 'OLD 2 H', 'OLD 99 H', 'VERY OLD']); assert.equal(tag(card(draw(model({ patternScore: V.bull }), SIZES[0]))), undefined, 'live: no age');
});

test('one language of signs: filled confirmed, hollow ready, dotted forming, two bars without a side, a cross failed, three dots on the way', () => {
  const sign = (dir, st) => { const c = recorder(); patternSign(c, 100, 100, 40, dir, st, '#fff'); return c.calls; }, n = (L, k) => L.filter((x) => x[0] === k).length, dashed = (L) => L.some((x) => x[0] === 'setLineDash' && x[1].length); const tip = (L) => { const i = L.findIndex((k) => k[0] === 'moveTo'); return L[i][2] < L[i + 1][2] ? 'up' : 'down'; };
  for (const d of [1, -1]) { assert.deepEqual([n(sign(d, 'done'), 'fill'), n(sign(d, 'done'), 'stroke'), n(sign(d, 'ready'), 'fill'), n(sign(d, 'ready'), 'stroke')], [1, 0, 0, 1]); assert.deepEqual([dashed(sign(d, 'ready')), dashed(sign(d, 'form')), dashed(sign(d, 'done'))], [false, true, false]); for (const st of ['done', 'ready', 'form']) assert.equal(tip(sign(d, st)), d > 0 ? 'up' : 'down'); }
  assert.deepEqual([n(sign(0, 'wait'), 'arc'), n(sign(0, 'ready'), 'moveTo'), n(sign(1, 'fail'), 'moveTo')], [3, 2, 2]); const all = [[1, 'done'], [1, 'ready'], [1, 'form'], [0, 'ready'], [1, 'fail'], [1, 'none'], [0, 'none'], [0, 'wait']].map((a) => JSON.stringify(sign(...a))); assert.equal(new Set(all).size, all.length);
  // the notch is the trigger: price beyond it fills the bar past it
  const bar = (now) => { const T = { text: () => 10, measure: () => 10, alpha: (c) => c, roundRect: (c, ...a) => c.calls.push(['box', ...a]) }, c = recorder(), u = 60; patternCard(c, patternCardOf({ ...V.bull, focus: { ...FOCUS, now } }), { x: 0, y: 0, w: 960, h: 60 }, u, T); const [track, fill] = c.calls.filter((k) => k[0] === 'box' && Math.abs(k[4] - 0.07 * u) < 1e-9), notch = c.calls.find((k) => k[0] === 'fillRect'); return { full: fill[3] / track[3], notch: (notch[1] + notch[3] / 2 - track[1]) / track[3] }; };
  const [under, on, over] = [99_900, 100_250, 100_400].map(bar); assert.ok(under.full < under.notch - 0.2 && Math.abs(on.full - on.notch) < 0.01 && over.full > over.notch + 0.1); assert.ok(bar(90_000).full > 0 && bar(120_000).full === 1);
});

test('less room, step by step: narrower steps, then the answer\'s words go, then the small timeframes (and the words are back); the side, the score and M5 never', () => {
  assert.ok(STEPS.wide > STEPS.words && STEPS.words > STEPS.frames); const T = { text: (c, s, x, y, size, color, { align = 'left', maxW = Infinity } = {}) => { const w = Math.min(maxW, String(s).length * 0.6 * size); c.calls.push(['fillText', String(s), align === 'center' ? x - w / 2 : x, y, w, size, color, 1]); return w; }, measure: (c, s, size) => String(s).length * 0.6 * size, alpha: (c) => c, roundRect: () => {} };
  for (const v of Object.values(V)) for (const lines of [18, 14, 12, 11, 10, 9, 7, 6, 4, 3]) { const c = recorder(), r = { x: 5, y: 7, w: lines * 50, h: 50 }, at = patternCard(c, patternCardOf(v), r, 50, T), L = said(c.calls), where = `${v.word} ${lines}`; assert.ok(L.includes('M5'), where); if (v.score !== null) assert.ok(L.includes(String(v.score)), where); assert.equal(L.includes('H4'), lines >= STEPS.frames, where); const whole = lines >= STEPS.words || (lines < STEPS.frames && lines >= STEPS.alone); if (whole || v.score !== null) assert.equal(L.includes(v.word), whole, where); /* (without a score there may be room for it even then) */ assert.ok(at.cells.M5.x1 > at.cells.M5.x0 + 40, where); for (const k of words(c.calls)) assert.ok(within(r, k), `${where}: ${k[1]}`); }
});
