import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as SC from './patternScenes.js';

/*
 * The head & shoulders, the triple tops, the flags, the pennants, the triangles and wedges (src/ui/patternDraw.js) and the engulfing candles
 * (src/ui/engulfDraw.js) on the phone's floating window, called from src/ui/pipDraw.js; the feed
 * that picks one pattern (src/data/patternFeed.js); the M5 engine that makes their histories; and
 * the boundaries of the new files. Run on a fake 2D context that records every call, at every
 * picture shape. Without the model's `patterns` and `engulfing` keys (or with none) the picture must
 * be what it always was, call for call; with a pattern, its calls are only added (and its name: tests/patternNames.test.js).
 */

function recorder({ gradient = false } = {}) {
  const calls = [], texts = [], strokes = [], fills = [], rects = [];
  let path = [], arcs = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, strokes, fills, rects,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, color: this.fillStyle });
      calls.push(['fillText', String(str), x, y]);
    },
  };
  for (const name of ['closePath', 'clip', 'setTransform']) ctx[name] = (...a) => { calls.push([name, ...a]); };
  const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha', 'dash'];
  const stack = [];
  ctx.save = () => { stack.push(STATE.map((k) => (k === 'dash' ? ctx.dash.slice() : ctx[k]))); calls.push(['save']); };
  ctx.restore = () => { const v = stack.pop(); if (v) STATE.forEach((k, i) => { ctx[k] = v[i]; }); calls.push(['restore']); };
  ctx.fillRect = (x, y, w, h) => { calls.push(['fillRect', x, y, w, h, ctx.fillStyle]); };
  ctx.beginPath = () => { path = []; arcs = []; calls.push(['beginPath']); };
  ctx.arc = (x, y, r, a0, a1) => { arcs.push({ x, y, r }); calls.push(['arc', x, y, r, a0, a1]); };
  ctx.moveTo = (x, y) => { path.push([x, y]); calls.push(['moveTo', x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); calls.push(['lineTo', x, y]); };
  ctx.arcTo = (x1, y1, x2, y2, r) => { path.push([x1, y1], [x2, y2]); calls.push(['arcTo', x1, y1, x2, y2, r]); };
  ctx.rect = (x, y, w, h) => { rects.push({ x, y, w, h, color: ctx.fillStyle }); path.push([x, y], [x + w, y + h]); calls.push(['rect', x, y, w, h, ctx.fillStyle]); };
  ctx.fill = () => { fills.push({ color: ctx.fillStyle, pts: path.slice(), arcs: arcs.slice() }); calls.push(['fill', typeof ctx.fillStyle === 'string' ? ctx.fillStyle : ctx.fillStyle.stops]); };
  ctx.stroke = () => {
    strokes.push({ color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash.slice(), pts: path.slice(), arcs: arcs.slice() });
    calls.push(['stroke', ctx.strokeStyle, ctx.lineWidth, ctx.dash.join(',')]);
  };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); calls.push(['setLineDash', ...a]); };
  if (gradient) {
    ctx.createLinearGradient = (x0, y0, x1, y1) => {
      const g = { y0, y1, stops: [], addColorStop: (at, color) => { g.stops.push([at, color]); } };
      calls.push(['createLinearGradient', x0, y0, x1, y1]);
      return g;
    };
  }
  return ctx;
}

const { drawPip, COLORS, TREND_COLORS, LEVEL_COLORS, chartOf, smcOf, statusOf, volOf } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { TL_COLORS } = await import('../src/ui/trendDraw.js');
const { DB_COLORS, DB_STYLE } = await import('../src/ui/doubleDraw.js');
const { CP_COLORS, CP_STYLE, patternsOf } = await import('../src/ui/patternDraw.js');
const { EG_COLORS, EG_STYLE, engulfOf } = await import('../src/ui/engulfDraw.js');
const { PATTERN_NAMES } = await import('../src/ui/patternName.js');
const { hsHistory, hsReading } = await import('../src/analyzers/headShoulders.js');
const { flagHistory, flagReading } = await import('../src/analyzers/flags.js');
const { tripleHistory, tripleReading } = await import('../src/analyzers/triples.js');
const { triangleHistory, triangleReading } = await import('../src/analyzers/triangles.js');
const { pennantHistory, pennantReading } = await import('../src/analyzers/pennants.js');
const { engulfHistory, engulfReading } = await import('../src/analyzers/engulfing.js');
const { candleHistory } = await import('../src/analyzers/candlePatterns.js');
const { doubleHistory, doubleReading } = await import('../src/analyzers/doubles.js');
const { PatternFeed } = await import('../src/data/patternFeed.js');
const { MarketDataManager } = await import('../src/data/marketData.js');
const { CandleSession } = await import('../src/session/candleSession.js');
const { aggregateBars } = await import('../src/data/barBuilder.js');

const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const BAD = /undefined|NaN|Infinity|null|\[object/;
const M = 60_000, M5 = 5 * M, T0 = Date.UTC(2026, 0, 5);
const UP = 99_000; // the made-up candles of the engine tests, lifted to a bitcoin price

const bar = (i, x, up, t0 = T0) => ({ t: t0 + i * M5, o: up ? x - 3 : x + 3, h: x + 10, l: x - 10, c: up ? x + 3 : x - 3 });
const candlesOf = (m, t0) => m.map((x, i) => bar(i, x, i === 0 || x >= m[i - 1], t0));
function next(C, c, w = 5) {
  const p = C.at(-1);
  C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + w, l: Math.min(p.c, c) - w, c });
  return C;
}
/** The head & shoulders top of tests/headShoulders.test.js at 100 000: shoulders 100 050 (lead + 6, lead + 24), head 100 090, neckline 99 990. */
function hsBase({ lead = 30, at = 100_000, t0 = T0 } = {}) {
  const m = [];
  for (let i = 0; i < lead; i++) m.push(at);
  for (let k = 0; k <= 6; k++) m.push(at + (40 * k) / 6);
  for (let k = 1; k <= 4; k++) m.push(at + 40 - 10 * k);
  for (let k = 1; k <= 5; k++) m.push(at + 16 * k);
  for (let k = 1; k <= 5; k++) m.push(at + 80 - 16 * k);
  for (let k = 1; k <= 4; k++) m.push(at + 10 * k);
  return candlesOf(m, t0);
}
/** The bull flag of tests/flags.test.js at 100 000: the pole from 99 990 (29) to 100 110 (34), the second high 100 100 (39). */
function flagBase() {
  const m = [];
  for (let i = 0; i < 30; i++) m.push(100_000);
  m.push(100_020, 100_040, 100_060, 100_080, 100_100, 100_092, 100_082, 100_076, 100_084, 100_090, 100_080, 100_072);
  return candlesOf(m, T0);
}
/** The bullish engulfing of tests/engulfing.test.js at 100 000: candles 34 and 35 (low 99 935, high 99 965). */
function egBase() {
  const m = [];
  for (let i = 0; i < 30; i++) m.push(100_000);
  m.push(99_990, 99_975, 99_960, 99_948);
  const C = m.map((x, i) => bar(i, x, i < 30 ? i % 2 === 0 : false));
  C.push({ t: T0 + 34 * M5, o: 99_950, h: 99_953, l: 99_935, c: 99_940 }, { t: T0 + 35 * M5, o: 99_940, h: 99_965, l: 99_937, c: 99_962 });
  return C;
}
const HS_TAILS = {
  armed: [1030, 1015, 1005], confirmed: [1030, 1015, 1000, 980], hit: [1030, 1015, 1000, 980, 950, 920, 895],
  back: [1030, 1015, 1000, 980, 985, 992], over: [1030, 1020, 1035, 1055], time: [1030, 1020, 1010, 1015, 1005, 1012, 1008, 1015, 1010, 1006],
};
const FL_TAILS = {
  armed: [1075, 1078, 1074], confirmed: [1080, 1088, 1100], hit: [1080, 1088, 1100, 1140, 1180, 1205],
  back: [1080, 1088, 1100, 1095, 1084], deep: [1060, 1052], time: [1075, 1072, 1078, 1070, 1074, 1068, 1072, 1066, 1070, 1064],
};
const STATE_OF = { armed: 'armed', confirmed: 'confirmed', hit: 'done', back: 'failed', over: 'void', time: 'void', deep: 'void' };
/** A running candle after C: from its last close to c. */
const runAfter = (C, c, h = Math.max(C.at(-1).c, c) + 4, l = Math.min(C.at(-1).c, c) - 4) => ({ t: C.at(-1).t + M5, o: C.at(-1).c, h, l, c });
function hsScene(name, runC = null, o = {}) {
  const C = hsBase();
  for (const x of HS_TAILS[name]) next(C, UP + x);
  const running = runAfter(C, runC ?? C.at(-1).c, o.h, o.l);
  return { C, running, reading: hsReading(hsHistory(C), o.read === false ? null : running) };
}
function flagScene(name, runC = null, o = {}) {
  const C = flagBase();
  for (const x of FL_TAILS[name]) next(C, UP + x);
  const running = runAfter(C, runC ?? C.at(-1).c, o.h, o.l);
  return { C, running, reading: flagReading(flagHistory(C), o.read === false ? null : running) };
}
function egScene(fail = false) {
  const C = egBase();
  for (const c of fail ? [99_955, 99_945, 99_930] : [99_966, 99_970]) next(C, c, 2);
  return { C, running: runAfter(C, C.at(-1).c), reading: engulfReading(engulfHistory(C)) };
}
const HS = hsScene('confirmed'), FL = flagScene('confirmed'), EG = egScene();
/** The triangles and wedges, the pennant and the triple top of tests/patternScenes.js at 100 000, with a tail of closes; f: mirrored. */
const BASE = 100_000, of = { tri: [triangleHistory, triangleReading], pen: [pennantHistory, pennantReading], tpl: [tripleHistory, tripleReading] };
function scene(kind, C, { flip = false, c = null, h, l } = {}) {
  const D = flip ? SC.flip(C, 2 * BASE) : C, running = runAfter(D, c ?? D.at(-1).c, h, l), [history, reading] = of[kind];
  return { C: D, running, reading: reading(history(D), running) };
}
const triC = (form, tail = []) => SC.tailed(SC.triangle(form, BASE), tail), penC = (tail = []) => SC.tailed(SC.pennant(BASE), tail), tplC = (tail = []) => SC.tailed(SC.triple(BASE), tail);
const outUp = (form, i, x = 8) => SC.triUp(form, i, BASE) + x, outLo = (form, i, x = 8) => SC.triLo(form, i, BASE) - x;
const TRI = scene('tri', triC('sym', [outUp('sym', 60)])), PEN = scene('pen', penC([SC.penUp(49, BASE) + 8])), TPL = scene('tpl', tplC([BASE]));
const br = (C, dir, from, t, price) => ({ dir, from: C[from].t, t: C[t].t, price });
const structOf = (C) => {
  const n = C.length;
  return { bos: 1, choch: 1, bosT: C[n - 3].t, chochT: C[n - 9].t, bosBreak: br(C, 1, n - 14, n - 3, C[n - 14].h), chochBreak: br(C, 1, n - 20, n - 9, C[n - 20].h) };
};
const tlOf = (C) => ({ t: C.at(-1).t, a: 20, lines: [{ id: 'S1', d: 1, b0: 20, p0: 99_985, s: 1.5, touches: [20, 10], fails: [], st: 'active', brk: null, sure: false, rt: null, main: true, live: null }] });
/** A double top on the same candles, made by hand (its own engine is tested in tests/doublePip.test.js). */
const dbOf = (C, o = {}) => ({ t: C.at(-1).t, a: 20, pat: { id: 'T', s: 1, st: 'armed', why: null, f: 24, p1: 18, tr: 12, p2: 6, ci: null, end: null, p1p: 100_050, trp: 99_990, p2p: 100_050, tp: null, live: null, ...o } });
const LEVEL = { price: 100_060, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 20 };

const model = ({ cp, eg, db, tl, level, live = true, sc = HS, left = 222, structure = structOf(sc.C) } = {}) => {
  const m = {
    live, status: statusOf({ connection: 'live', session: true, synced: true, stale: !live }),
    chart: chartOf(sc.C.slice(-60), sc.running, 'M5', [], left, structure), smc: smcOf(null), vol: volOf(null),
  };
  if (level !== undefined) m.level = level;
  if (tl !== undefined) m.trendlines = tl;
  if (db !== undefined) m.doubles = db;
  if (cp !== undefined) m.patterns = cp;
  if (eg !== undefined) m.engulfing = eg;
  return m;
};

function render(m, aspect = 16 / 9, radius = 80, o) {
  const { width, height } = pictureSize(aspect);
  const c = recorder(o);
  const L = drawPip(c, m, { width, height, radius, base: height });
  for (const t of c.texts) assert.doesNotMatch(t.str, BAD);
  for (const [name, ...args] of c.calls) for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${name} got ${x}`);
  return { c, L, width, height };
}
const areaOf = (L) => ({ x: L.chart.x, y: L.chart.y, w: L.chart.w, h: L.chart.h });

/** The patterns' names (src/ui/patternName.js; tests/patternNames.test.js tests where they stand): the only text a pattern adds. */
const NAMES = new Set(Object.values(PATTERN_NAMES).flatMap((N) => Object.values(N)));
const nameless = (calls) => calls.filter(([n, str]) => !(n === 'fillText' && NAMES.has(str)));
/** A run that is several whole save … restore groups, one right after the other (nothing else is drawn between them), as those groups. */
function apart(run) {
  if (run.calls[0][0] !== 'save') return [run];
  const out = [];
  let depth = 0, from = 0;
  run.calls.forEach(([n], k) => {
    depth += n === 'save' ? 1 : n === 'restore' ? -1 : 0;
    if (n === 'restore' && depth === 0) { out.push({ at: run.at, calls: run.calls.slice(from, k + 1) }); from = k + 1; }
  });
  return from === run.calls.length ? out : [run];
}
/** The calls `a` has beyond `b` (the patterns' names left out), as runs inserted into b ({ at, calls }); fails unless every call of b is in a, in order. */
function inserted(withIt, without) {
  const a = nameless(withIt), b = nameless(without);
  const A = a.map((x) => JSON.stringify(x)), B = b.map((x) => JSON.stringify(x)), runs = [];
  let i = 0, j = 0;
  while (i < A.length) {
    if (j < B.length && A[i] === B[j]) { i++; j++; continue; }
    if (j === B.length) { runs.push({ at: j, calls: a.slice(i) }); break; }
    let k = 1;
    for (; i + k < A.length; k++) {
      const r = Math.min(B.length - j, 40, Math.max(6, B.indexOf('["restore"]', j) + 1 - j)); // (to the end of its save … restore: right after it more may be added)
      let ok = i + k + r <= A.length;
      for (let q = 0; ok && q < r; q++) ok = A[i + k + q] === B[j + q];
      if (ok) break;
    }
    runs.push({ at: j, calls: a.slice(i, i + k) });
    i += k;
  }
  assert.equal(j, B.length, 'every call of the picture without it is still there, in order');
  return runs.flatMap(apart);
}
const isChampagne = (color) => /^rgba\((238,221,136|138,147,166),/.test(String(color));
const isFrame = (color) => /^rgba\((223,231,245|138,147,166),/.test(String(color));
const isTrend = (color) => /^rgba\((62,224,207|127,158,155),/.test(String(color)) || [TL_COLORS.line, TL_COLORS.dim].includes(color);
function candleAt(calls, k) {
  if (calls[k][0] !== 'rect' || ![COLORS.bg, COLORS.bull, COLORS.bear, COLORS.na].includes(calls[k][5])) return false;
  let q = k + 1;
  while (calls[q]?.[0] === 'rect') q++;
  return calls[q]?.[0] === 'fill' && calls[q][1] === calls[k][5];
}
const firstCandleOf = (calls) => calls.findIndex((x, k) => candleAt(calls, k));
const painted = (calls, is) => calls.flatMap(([n, color], k) => ((n === 'stroke' || n === 'fill') && is(color) ? [k] : []));
/** The runs a key adds to a picture. */
const runsOf = (m, aspect = 16 / 9, key = 'patterns') => {
  const { [key]: gone, ...rest } = m;
  return inserted(render(m, aspect).c.calls, render(rest, aspect).c.calls);
};

/** The shapes a run draws: bars, chevrons, crosses, rings, ticks (as tests/doublePip.test.js reads them). */
function shapes(calls) {
  const out = [];
  let dash = '';
  for (let k = 0; k < calls.length; k++) {
    const [n] = calls[k];
    if (n === 'setLineDash') dash = calls[k].slice(1).join(',');
    if (n !== 'beginPath') continue;
    const body = [];
    for (let q = k + 1; q < calls.length && calls[q][0] !== 'beginPath' && calls[q][0] !== 'restore'; q++) body.push(calls[q]);
    const names = body.map(([x]) => x);
    const fill = body.find(([x]) => x === 'fill'), stroke = body.find(([x]) => x === 'stroke');
    if (names[0] === 'rect' && names[1] === 'clip') continue;
    if (names[0] === 'rect') {
      const [, x, y, w, h] = body[0], hollow = fill?.[1] === DB_COLORS.ring;
      out.push({ kind: 'bar', hollow, color: hollow ? stroke[1] : fill[1], x: x + w / 2, y: y + h / 2, w });
    } else if (names[0] === 'arc') {
      out.push({ kind: 'ring', color: stroke[1], x: body[0][1], y: body[0][2] });
    } else if (names.slice(0, 7).join() === 'moveTo,lineTo,lineTo,lineTo,lineTo,lineTo,closePath') {
      const hollow = fill?.[1] === DB_COLORS.ring;
      out.push({ kind: 'chevron', hollow, color: hollow ? stroke[1] : fill[1], x: body[1][1], y: body[1][2], tipDown: body[1][2] > body[0][2] });
    } else if (names.slice(0, 5).join() === 'moveTo,lineTo,moveTo,lineTo,stroke') {
      if (out.at(-1)?.kind === 'cross' && out.at(-1).x === (body[0][1] + body[1][1]) / 2) { out.at(-1).color = stroke[1]; continue; }
      out.push({ kind: 'cross', color: stroke[1], x: (body[0][1] + body[1][1]) / 2, y: (body[0][2] + body[1][2]) / 2 });
    } else if (names.slice(0, 3).join() === 'moveTo,lineTo,stroke' && body[0][2] === body[1][2]) {
      out.push({ kind: 'tick', color: stroke[1], dash, y: body[0][2], x: (body[0][1] + body[1][1]) / 2 });
    }
  }
  return out;
}
function strokesOf(calls) {
  const out = [];
  let dash = '', pts = [];
  for (const [n, ...a] of calls) {
    if (n === 'setLineDash') dash = a.join(',');
    if (n === 'beginPath') pts = [];
    if (n === 'moveTo' || n === 'lineTo') pts.push(a);
    if (n === 'stroke') out.push({ color: a[0], width: a[1], dash, pts: pts.slice() });
  }
  return out;
}
const alphaOf = (color) => Number(/,([\d.]+)\)$/.exec(color)[1]);
/** The head & shoulders' skeleton (foot, shoulder, trough, head, trough, shoulder: six points) of a back run. */
const skeleton = (back) => strokesOf(back.calls).find((s) => s.pts.length === 6);
/** The flag's pole: its halo and its line (the two strokes drawn on the same two points). */
const poleOf = (back) => {
  const two = strokesOf(back.calls).filter((s) => s.pts.length === 2);
  return two.filter((s) => two.some((o) => o !== s && JSON.stringify(o.pts) === JSON.stringify(s.pts)));
};

test('the model\'s pattern: whole values only (a head & shoulders or a flag), the rest is no pattern', () => {
  for (const R of [HS.reading, FL.reading]) {
    const ok = patternsOf(R);
    assert.deepEqual(Object.keys(ok).sort(), ['a', 'pat', 't']);
    assert.deepEqual(ok.pat, R.pat);
    assert.deepEqual(patternsOf({ ...R, pat: null }), { t: R.t, a: R.a, pat: null });
    for (const bad of [null, undefined, 'x', 1, {}, { ...R, t: NaN }, { ...R, a: 0 }, { ...R, a: -2 }]) assert.equal(patternsOf(bad), null);
  }
  assert.deepEqual(Object.keys(patternsOf(HS.reading).pat).sort(), ['ci', 'end', 'f', 'hd', 'hdp', 'id', 'kind', 'live', 'ls', 'lsp', 'np', 'rs', 'rsp', 's', 'st', 't1', 't1p', 't2', 't2p', 'tp', 'why']);
  assert.deepEqual(Object.keys(patternsOf(FL.reading).pat).sort(), ['ci', 'end', 'f', 'fp', 'id', 'kind', 'live', 'np', 'p1', 'p1p', 'p2', 'p2p', 's', 'st', 'tp', 'w', 'why']);
  const hs = (o) => patternsOf({ ...HS.reading, pat: { ...HS.reading.pat, ...o } }).pat, fl = (o) => patternsOf({ ...FL.reading, pat: { ...FL.reading.pat, ...o } }).pat;
  for (const broken of [{ s: 0 }, { st: 'gone' }, { kind: 'cup' }, { ls: 1.5 }, { rs: -2 }, { hd: HS.reading.pat.t1 }, { hdp: NaN }, { rsp: undefined }, { f: 0 }]) assert.equal(hs(broken), null, JSON.stringify(broken));
  for (const broken of [{ s: 2 }, { st: 7 }, { p2: FL.reading.pat.p1 }, { w: 0 }, { w: -3 }, { fp: Infinity }, { p1: 0.5 }]) assert.equal(fl(broken), null, JSON.stringify(broken));
  const odd = hs({ why: 'because', live: 'buy', ci: -2, end: 2.5, tp: NaN, id: 7 });
  assert.deepEqual([odd.why, odd.live, odd.ci, odd.end, odd.tp, odd.id], [null, null, null, null, null, '7']);
  assert.equal(fl({ live: 'over' }).live, null, 'a head & shoulders\' mark is not a flag\'s');
});

test('the model\'s triangle, pennant and triple top: whole values only; a triangle has no side until it breaks', () => {
  const KEYS = {
    tri: [TRI, ['form', 'l0', 'l1', 'side', 'tip', 'u0', 'u1', 'x1', 'xl', 'xu'], [{ form: 'box' }, { s: 0 }, { xu: 1.5 }, { x1: TRI.reading.pat.xl }, { tip: TRI.reading.pat.x1 }, { u1: TRI.reading.pat.l1 }, { l0: NaN }]],
    pen: [PEN, ['d', 'dp', 'e', 'ep', 'f', 'fp', 'p1', 'p1p', 'p2', 'p2p', 'tip', 'x'], [{ s: 0 }, { x: 0 }, { d: PEN.reading.pat.e }, { p2: PEN.reading.pat.p1 }, { f: 1 }, { tip: 9 }, { ep: undefined }]],
    tpl: [TPL, ['f', 'm1', 'm1p', 'm2', 'm2p', 'p1', 'p1p', 'p2', 'p2p', 'p3', 'p3p'], [{ s: 0 }, { p3: -2 }, { m1: TPL.reading.pat.p1 }, { f: 0 }, { np: NaN }, { p2p: Infinity }]],
  };
  for (const [kind, [sc, own, broken]] of Object.entries(KEYS)) {
    const P = sc.reading.pat, get = (o) => patternsOf({ ...sc.reading, pat: { ...P, ...o } }).pat;
    assert.deepEqual([P.kind, P.st], [kind, 'confirmed']);
    assert.deepEqual(patternsOf(sc.reading), sc.reading);
    assert.deepEqual(Object.keys(get({})).sort(), [...own, 'ci', 'end', 'id', 'kind', 'live', 'np', 's', 'st', 'tp', 'why'].sort());
    for (const b of broken) assert.equal(get(b), null, `${kind} ${JSON.stringify(b)}`);
    const odd = get({ why: 'because', live: 'buy', end: 2.5, tp: NaN });
    assert.deepEqual([odd.why, odd.live, odd.end, odd.tp], [null, null, null, null]);
  }
  assert.equal(patternsOf(scene('tri', triC('sym')).reading).pat.s, 0, 'not broken yet: no side');
  assert.equal(patternsOf({ ...TRI.reading, pat: { ...TRI.reading.pat, live: 'over' } }).pat.live, null, 'a triple top\'s mark is not a triangle\'s');
});

test('the model\'s engulfing: whole values only', () => {
  const ok = engulfOf(EG.reading);
  assert.deepEqual(ok, { ...EG.reading, pat: { kind: 'eng', k: 2, ...EG.reading.pat } });
  assert.deepEqual(Object.keys(ok.pat).sort(), ['at', 'end', 'hi', 'id', 'k', 'kind', 'lo', 's', 'st']);
  for (const bad of [null, 'x', {}, { ...EG.reading, t: undefined }, { ...EG.reading, a: NaN }]) assert.equal(engulfOf(bad), null);
  const eg = (o) => engulfOf({ ...EG.reading, pat: { ...EG.reading.pat, ...o } }).pat;
  for (const broken of [{ s: 0 }, { st: 'old' }, { at: -1 }, { at: 1.5 }, { hi: NaN }, { lo: EG.reading.pat.hi + 1 }, { kind: 'doji' }, { kind: 'pin', s: 0 }]) assert.equal(eg(broken), null, JSON.stringify(broken));
  assert.deepEqual([eg({ end: -3 }).end, eg({ id: 5 }).id], [null, '5']);
  assert.deepEqual([['pin', 1], ['star', -1], ['in', 0], ['eng', 1]].map(([kind, s]) => [eg({ kind, s }).kind, eg({ kind, s, k: 9 }).k]), [['pin', 1], ['star', 3], ['in', 2], ['eng', 2]], 'how many candles is the kind\'s own');
});

test('without a pattern the picture is what it always was, call for call: keys missing, undefined, null, not whole, no pattern, a broken one, or a reading of another candle', () => {
  const cps = [undefined, null, { t: 1 }, { ...HS.reading, pat: null }, { ...HS.reading, t: HS.reading.t - M5 }, { ...HS.reading, pat: { ...HS.reading.pat, hd: HS.reading.pat.t1 } }];
  const egs = [undefined, null, { a: 3 }, { ...EG.reading, pat: null }, { ...EG.reading, t: HS.reading.t + M5 }, { ...EG.reading, pat: { ...EG.reading.pat, lo: 1e9 } }];
  for (const aspect of SHAPES) {
    for (const live of [true, false]) {
      for (const level of [undefined, LEVEL]) {
        for (const tl of [undefined, tlOf(HS.C)]) {
          for (const db of [undefined, dbOf(HS.C)]) {
            const base = render(model({ live, level, tl, db }), aspect).c.calls;
            for (let k = 0; k < cps.length; k++) {
              assert.deepEqual(render(model({ cp: cps[k], eg: egs[k], live, level, tl, db }), aspect).c.calls, base, `${aspect.toFixed(2)} ${live} ${k}`);
            }
          }
        }
      }
    }
  }
});

test('with a pattern of any kind its calls are only added, in two runs: behind the trendlines and the candles (after the key level line and the double top), the marks over the trendlines\' marks, under the CHoCH / BOS lines and words, all of it under the candles', () => {
  for (const sc of [HS, FL, TRI, PEN, TPL]) {
    for (const aspect of SHAPES) {
      for (const level of [undefined, LEVEL]) {
        for (const tl of [undefined, tlOf(sc.C)]) {
          const without = render(model({ sc, level, tl }), aspect).c.calls;
          const all = render(model({ sc, cp: sc.reading, level, tl }), aspect).c.calls;
          const runs = inserted(all, without);
          assert.equal(runs.length, 2, `${aspect.toFixed(2)}: the pattern and its marks`);
          assert.ok(![...runs[0].calls, ...runs[1].calls].some(([n]) => n === 'fillText'), 'no text but its name');
          const mine = painted(all, isChampagne), many = painted(runs[0].calls, isChampagne).length, back = mine.slice(0, many), front = mine.slice(many);
          assert.ok(back.length > 0, `${aspect.toFixed(2)}: the pattern`);
          assert.ok(mine.at(-1) < firstCandleOf(all), 'all of it under the candles');
          if (level) {
            const levelLine = all.findIndex(([n, color]) => n === 'stroke' && /180,\s*140,\s*255/.test(color));
            assert.ok(levelLine >= 0 && levelLine < back[0], 'after the key level line');
          }
          if (tl) {
            const trend = painted(all, isTrend);
            assert.ok(trend.length > 0 && back.at(-1) < trend[0], 'behind the trendlines');
            if (front.length) assert.ok(front[0] > trend.at(-1), 'its marks over the trendlines and their marks');
          }
          const words = all.findIndex(([n, str]) => n === 'fillText' && /CHoCH|BOS/.test(str));
          if (front.length) assert.ok(words > 0 && front.at(-1) < words, 'under the CHoCH / BOS words');
          for (const r of runs) {
            assert.equal(r.calls.filter(([n]) => n === 'save').length, r.calls.filter(([n]) => n === 'restore').length, 'every run closes what it opens');
            assert.ok(r.calls.some(([n]) => n === 'setLineDash'), 'the dash is set, never left to chance');
          }
        }
      }
    }
    // with a double top on the chart too (the feed never sends both; the picture still keeps the order)
    const db = dbOf(sc.C), withDb = render(model({ sc, db }), 16 / 9).c.calls;
    const runs = inserted(render(model({ sc, db, cp: sc.reading }), 16 / 9).c.calls, withDb);
    const dbPaint = painted(withDb, isChampagne), M = painted(runsOf(model({ sc, db }), 16 / 9, 'doubles')[0].calls, isChampagne).length;
    assert.equal(runs.length, 2);
    assert.ok(runs[0].at > dbPaint[M - 1] && runs[0].at < dbPaint[M], 'after the double top\'s M, before its marks');
    assert.ok(runs[1].at > dbPaint.at(-1) && runs[1].at < firstCandleOf(withDb), 'after the double top\'s marks, before the candles');
  }
});

test('with an engulfing its calls are only added, in one run: after the key level line, before the double top, the patterns, the trendlines and the candles', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, { ...LEVEL, price: EG.C.at(-1).c }]) {
      for (const tl of [undefined, tlOf(EG.C)]) {
        const without = render(model({ sc: EG, level, tl }), aspect).c.calls;
        const all = render(model({ sc: EG, eg: EG.reading, level, tl }), aspect).c.calls;
        const runs = inserted(all, without);
        assert.equal(runs.length, 1, aspect.toFixed(2));
        const r = runs[0].calls;
        assert.ok(r.some(([n]) => n === 'clip') && r.some(([n]) => n === 'stroke'), 'clipped, then drawn');
        assert.ok(!r.some(([n]) => n === 'fillText'));
        const mine = painted(all, isFrame);
        assert.ok(mine.length === 2 && mine[1] < firstCandleOf(all), 'a frame (fill and outline) behind the candles');
        if (level) { // (the line is a stroke across the chart, the label's come after the candles)
          const at = all.findIndex(([n, color]) => n === 'stroke' && /180,\s*140,\s*255/.test(color));
          assert.ok(at >= 0 && at < mine[0], 'the key level line first');
        }
        if (tl) assert.ok(mine[1] < painted(all, isTrend)[0], 'behind the trendlines');
      }
    }
  }
  const sc = EG, db = dbOf(sc.C), cp = { t: sc.reading.t, a: 20, pat: { kind: 'flag', id: 'U', s: 1, st: 'armed', why: null, f: 20, p1: 15, p2: 10, ci: null, end: null, fp: 99_990, p1p: 100_050, p2p: 100_040, w: 20, np: null, tp: null, live: null } };
  const base = render(model({ sc, db, cp }), 16 / 9).c.calls;
  const runs = inserted(render(model({ sc, db, cp, eg: sc.reading }), 16 / 9).c.calls, base);
  assert.equal(runs.length, 1);
  assert.ok(runs[0].at < painted(base, isChampagne)[0], 'before the double top and the pattern');
});

test('every run is clipped to the candles\' area: the whole width, down to the chart\'s bottom, never the top line', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const { L } = render(model({ level }), aspect);
      const A = areaOf(L);
      const runs = [...runsOf(model({ cp: HS.reading, level }), aspect), ...[FL, TRI, PEN, TPL].flatMap((sc) => runsOf(model({ sc, cp: sc.reading, level }), aspect)), ...runsOf(model({ sc: EG, eg: EG.reading, level }), aspect, 'engulfing')];
      for (const run of runs) {
        const [s, b, rect, clip] = run.calls;
        assert.deepEqual([s[0], b[0], rect[0], clip[0]], ['save', 'beginPath', 'rect', 'clip']);
        const [, x, y, w, h] = rect;
        assert.ok(Math.abs(x - A.x) < 1e-6 && Math.abs(y - A.y) < 1e-6, `${aspect.toFixed(2)}: from the candles' top left`);
        assert.ok(Math.abs(x + w - (A.x + A.w)) < 1e-6, 'up to the right edge, with a level or without');
        assert.ok(Math.abs(h - A.h) < 1e-6, 'down to the chart\'s bottom');
      }
    }
  }
});

test('a head & shoulders\' marks sit on candles inside the candles\' area: a bar on each shoulder at one height, the chevron under the neckline at the breaking candle', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const { L } = render(model({ level }), aspect);
      const A = areaOf(L), right = A.x + A.w, slot = Math.max(5, 0.4 * L.line);
      const onCandle = (x) => Math.abs((right - slot / 2 - x) / slot - Math.round((right - slot / 2 - x) / slot)) < 1e-6;
      const [back, front] = runsOf(model({ cp: HS.reading, level }), aspect);
      const S = shapes(front.calls);
      for (const m of S) {
        assert.ok(m.x >= A.x && m.x <= right && m.y >= A.y && m.y <= A.y + A.h, `${aspect.toFixed(2)}: ${m.kind}`);
        if (m.kind !== 'tick') assert.ok(onCandle(m.x), `${aspect.toFixed(2)}: the ${m.kind} on a candle`);
      }
      const shown = Math.floor(A.w / slot) - 1, P = HS.reading.pat;
      const bars = S.filter((m) => m.kind === 'bar'), chevrons = S.filter((m) => m.kind === 'chevron');
      assert.equal(bars.length, (shown - 1 >= P.ls ? 1 : 0) + 1, `${aspect.toFixed(2)}: a bar on each shoulder shown`);
      if (bars.length === 2) assert.equal(bars[0].y, bars[1].y, 'shoulders alike: at one height');
      assert.equal(chevrons.length, 1);
      const sk = skeleton(back), neck = sk.pts[2][1];
      assert.ok(chevrons[0].y > neck && chevrons[0].tipDown, 'a top broke down: under the neckline, pointing down');
      assert.ok(sk.pts[3][1] < sk.pts[1][1] && sk.pts[3][1] < sk.pts[5][1], 'the head over the shoulders');
      for (const b of bars) assert.ok(b.y < neck);
    }
  }
});

test('a flag\'s marks: the chevron over the upper edge at the breaking candle, pointing up; the pole a stronger line than the channel', () => {
  for (const aspect of SHAPES) {
    const { L } = render(model({ sc: FL }), aspect);
    const A = areaOf(L);
    const [back, front] = runsOf(model({ sc: FL, cp: FL.reading }), aspect);
    const S = shapes(front.calls);
    const chevrons = S.filter((m) => m.kind === 'chevron');
    assert.equal(chevrons.length, 1, aspect.toFixed(2));
    assert.equal(chevrons[0].tipDown, false, 'a bull flag broke up');
    for (const m of S) assert.ok(m.x >= A.x && m.y >= A.y && m.y <= A.y + A.h);
    const [halo, pole] = poleOf(back).sort((x, y) => y.width - x.width);
    assert.ok(halo.width > pole.width && pole.pts[1][1] < pole.pts[0][1], 'the pole up from its foot, with a halo');
    const edges = strokesOf(back.calls).filter((s) => s.pts.length === 2 && s.width < pole.width);
    assert.ok(edges.length >= 2, 'the channel\'s two edges');
    assert.ok(back.calls.some(([n]) => n === 'fill'), 'the channel faintly filled');
  }
});

test('a triple top\'s marks: a bar on each of its three tops, the chevron under the neckline; the bottom is its mirror', () => {
  for (const flip of [false, true]) {
    const sc = scene('tpl', tplC([BASE]), { flip }), [back, front] = runsOf(model({ sc, cp: sc.reading }), 2), S = shapes(front.calls), sk = strokesOf(back.calls).find((q) => q.pts.length === 6), s = flip ? -1 : 1;
    const bars = S.filter((m) => m.kind === 'bar'), v = S.filter((m) => m.kind === 'chevron');
    assert.deepEqual([bars.length, v.length, v[0].tipDown], [3, 1, !flip]);
    assert.ok(new Set(bars.map((b) => b.y)).size === 1, 'three tops of one height');
    assert.ok(s * (v[0].y - sk.pts[2][1]) > 0 && bars.every((b) => s * (sk.pts[2][1] - b.y) > 0), 'the tops on one side of the neckline, the break on the other');
    const xs = bars.map((b) => b.x).sort((a, b) => a - b);
    assert.ok(Math.abs(xs[1] - xs[0] - (xs[2] - xs[1])) < 1e-6, 'twelve candles apart, both times');
  }
});

test('a triangle, every form: its two edges from their own first touches, whole; dashed on toward the tip while armed; the chevron where it broke, up or down; a pennant with its pole', () => {
  for (const form of Object.keys(SC.FORMS)) {
    const sc = scene('tri', triC(form)), P = sc.reading.pat, [back] = runsOf(model({ sc, cp: sc.reading }), 2), lines = strokesOf(back.calls).filter((q) => q.pts.length === 2 && isChampagne(q.color)), whole = lines.filter((q) => q.dash === ''), ahead = lines.filter((q) => q.dash !== '');
    const x0 = whole.map((q) => q.pts[0][0]).sort((a, b) => a - b), slot = (x0.at(-1) - x0[0]) / 6;
    assert.equal(new Set(x0).size, 2, `${form}: two edges, the later one from its own first touch`);
    assert.ok(slot > 4 && ahead.length === 2, `${form}: both edges go on`);
    const dy = whole.map((q) => Math.sign(Math.round((q.pts[1][1] - q.pts[0][1]) * 100))), [u, l] = SC.FORMS[form];
    assert.deepEqual([...new Set(dy)].sort(), [...new Set([-Math.sign(u), -Math.sign(l)].map((x) => x + 0))].sort(), `${form}: ${dy}`);
    assert.equal(P.s, 0);
    for (const [way, c] of [[1, outUp(form, 60)], [-1, outLo(form, 60)]]) {
      const b = scene('tri', triC(form, [c])), front = runsOf(model({ sc: b, cp: b.reading }), 2)[1], v = shapes(front.calls).filter((m) => m.kind === 'chevron');
      assert.deepEqual([b.reading.pat.st, b.reading.pat.s, v.length, v[0].tipDown], ['confirmed', way, 1, way < 0], `${form} ${way}`);
    }
  }
  const [back, front] = runsOf(model({ sc: PEN, cp: PEN.reading }), 2), pole = poleOf(back);
  assert.equal(pole.length, 2, 'its pole: a halo and a line');
  assert.ok(pole[0].pts[1][1] < pole[0].pts[0][1]);
  assert.deepEqual(shapes(front.calls).filter((m) => m.kind === 'chevron').map((m) => m.tipDown), [false]);
});

test('the new kinds in every state: champagne while alive, grey once failed or void; dashed and no glow while forming; each ended one its own mark; the running candle\'s marks hollow', () => {
  const inside = (i) => (SC.triUp('sym', i, BASE) + SC.triLo('sym', i, BASE)) / 2, tri = (tail, o) => scene('tri', triC('sym', tail), o), pen = (tail, o) => scene('pen', penC(tail), o), tpl = (tail, o) => scene('tpl', tplC(tail), o);
  const grey = /^rgba\(138,147,166,/, champ = /^rgba\(238,221,136,/, u60 = outUp('sym', 60), pu = SC.penUp(49, BASE) + 8;
  const ALL = {
    armed: [tri(), pen(), tpl()], confirmed: [TRI, PEN, TPL], failed: [tri([u60, u60 + 2, inside(62)]), pen([pu, pu, SC.penUp(51, BASE) - 14]), tpl([BASE, BASE - 5, BASE + 20])],
    done: [tri([u60, u60 + 50, u60 + 120]), pen([pu, pu + 60, pu + 120]), tpl([BASE, BASE - 40, BASE - 65])], void: [pen([BASE + 77, BASE + 50]), tpl([BASE + 60, BASE + 84])],
  };
  for (const [st, scs] of Object.entries(ALL)) {
    for (const sc of scs) {
      const P = sc.reading.pat, runs = runsOf(model({ sc, cp: sc.reading }), 2), name = `${P?.kind} ${P?.st} ${P?.why}`;
      assert.equal(P.st, st, name);
      const mine = runs.flatMap((r) => r.calls).filter(([n, color]) => (n === 'stroke' || n === 'fill') && isChampagne(color)).map(([, color]) => color);
      assert.ok(mine.length > 0 && mine.every((color) => (st === 'failed' || st === 'void' ? grey : champ).test(color)), name);
      if (st === 'void' || st === 'failed') assert.ok(runs.length === 2, `${name}: a mark of its end`);
    }
  }
  const forming = [
    (() => { const C = SC.triangle('sym', BASE).slice(0, 58), c = inside(58); return scene('tri', C, { c, h: c + 2, l: c - 6 }); })(),
    scene('pen', SC.pennant(BASE).slice(0, 47), { c: BASE + 75, h: BASE + 78, l: BASE + 70 }), scene('tpl', SC.triple(BASE).slice(0, 61), { c: BASE + 64, h: BASE + 72, l: BASE + 60 }),
  ];
  for (const sc of forming) {
    const P = sc.reading.pat, runs = runsOf(model({ sc, cp: sc.reading }), 2);
    assert.equal(P.st, 'dev');
    assert.ok(strokesOf(runs[0].calls).filter((q) => isChampagne(q.color)).every((q) => q.dash !== ''), `${P.kind}: dashed`);
    assert.ok(!runs[0].calls.some(([n, color]) => n === 'fill' && isChampagne(color)), `${P.kind}: no glow`);
    assert.ok(shapes(runs.flatMap((r) => r.calls)).some((m) => m.kind === 'bar' && m.hollow), `${P.kind}: its forming point a hollow bar`);
  }
  const live = [['up', tri([], { c: outUp('sym', 60, 2) })], ['down', tri([], { c: outLo('sym', 60, 2) })], ['back', tri([u60], { c: SC.triUp('sym', 61, BASE) - 2 })], ['break', pen([], { c: SC.penUp(49, BASE) + 1 })], ['deep', pen([], { c: SC.penLo(49, BASE) - 1 })], ['break', tpl([], { c: BASE + 9 })], ['over', tpl([], { c: BASE + 81 })]];
  for (const [mark, sc] of live) {
    assert.equal(sc.reading.pat.live, mark, sc.reading.pat.kind);
    const quiet = { ...sc.reading, pat: { ...sc.reading.pat, live: null } }, a = shapes(runsOf(model({ sc, cp: sc.reading }), 2).flatMap((r) => r.calls)), b = shapes(runsOf(model({ sc, cp: quiet }), 2).flatMap((r) => r.calls));
    assert.equal(a.length, b.length + 1, `${sc.reading.pat.kind} ${mark}: one mark more`);
  }
});

test('the patterns\' own colour: champagne (the double tops\'); each state is told by more than the colour', () => {
  assert.equal(CP_COLORS, DB_COLORS);
  assert.equal(CP_STYLE, DB_STYLE);
  const others = [...Object.values(COLORS), ...Object.values(TREND_COLORS), ...Object.values(LEVEL_COLORS), ...Object.values(TL_COLORS)].map((x) => String(x).toLowerCase());
  assert.ok(!others.includes(CP_COLORS.line.toLowerCase()));
  const hsLook = (name, low = null) => {
    const sc = hsScene(name, null, { read: false }), n = sc.C.length;
    assert.equal(sc.reading.pat.st, STATE_OF[name], name);
    const structure = low == null ? structOf(sc.C) : { ...structOf(sc.C), choch: -1, chochBreak: { dir: -1, from: sc.C[n - 20].t, t: sc.C[n - 2].t, price: low } };
    const [back, front] = runsOf(model({ cp: sc.reading, sc, structure }));
    return { sk: skeleton(back), glow: back.calls.some(([k]) => k === 'fill'), marks: shapes(front.calls), back };
  };
  const armed = hsLook('armed'), confirmed = hsLook('confirmed', 99_880), hit = hsLook('hit'), back = hsLook('back'), over = hsLook('over'), time = hsLook('time');
  assert.equal(armed.sk.dash, '');
  assert.ok(armed.glow);
  assert.deepEqual(armed.marks.map((m) => [m.kind, m.hollow]), [['bar', false], ['bar', false]]);
  assert.ok(strokesOf(armed.back.calls).some((s) => s.dash !== '' && s.pts.length === 2), 'the neckline dashed on to the right edge');
  assert.ok(confirmed.sk.width > armed.sk.width);
  assert.deepEqual(confirmed.marks.map((m) => [m.kind, m.hollow ?? null]), [['bar', false], ['bar', false], ['chevron', false], ['tick', null]]);
  assert.notEqual(confirmed.marks[3].dash, '', 'not reached: dashed');
  assert.ok(alphaOf(hit.sk.color) < alphaOf(confirmed.sk.color), 'done: faded');
  assert.equal(hit.marks.find((m) => m.kind === 'tick')?.dash ?? '', '', 'reached: solid');
  assert.match(back.sk.color, /^rgba\(138,147,166,/);
  assert.equal(back.marks.find((m) => m.kind === 'chevron').hollow, true);
  for (const v of [over, time]) {
    assert.match(v.sk.color, /^rgba\(138,147,166,/);
    assert.notEqual(v.sk.dash, '');
    assert.ok(!v.glow);
    assert.equal(v.marks.filter((m) => m.kind === 'cross').length, 1);
  }
  const neck = (v) => v.sk.pts[2][1];
  assert.ok(over.marks.find((m) => m.kind === 'cross').y < neck(over), 'over the right shoulder: the cross at the shoulder');
  assert.ok(Math.abs(time.marks.find((m) => m.kind === 'cross').y - neck(time)) < 1e-6, 'out of time: on the neckline');
  for (const v of [armed, confirmed, hit, back, over, time]) for (const [k, color] of v.back.calls) if (k === 'stroke') assert.ok(isChampagne(color), color);

  const flLook = (name, high = null) => {
    const sc = flagScene(name, null, { read: false }), n = sc.C.length;
    assert.equal(sc.reading.pat.st, STATE_OF[name], name);
    // an up CHoCH line over the measured move keeps it on the price scale
    const structure = high == null ? structOf(sc.C) : { ...structOf(sc.C), chochBreak: { dir: 1, from: sc.C[n - 20].t, t: sc.C[n - 2].t, price: high } };
    const [back, front] = runsOf(model({ cp: sc.reading, sc, structure }));
    const [halo, pole] = poleOf(back).sort((x, y) => y.width - x.width);
    return { pole, halo, fill: back.calls.some(([k]) => k === 'fill'), marks: shapes(front.calls), back };
  };
  const f = Object.fromEntries(['armed', 'confirmed', 'hit', 'back', 'deep', 'time'].map((k) => [k, flLook(k, k === 'confirmed' ? 100_230 : null)]));
  assert.equal(f.armed.pole.dash, '');
  assert.ok(f.armed.fill);
  assert.deepEqual(f.armed.marks, []);
  assert.ok(f.confirmed.pole.width > f.armed.pole.width);
  assert.deepEqual(f.confirmed.marks.map((m) => m.kind), ['chevron', 'tick']);
  assert.ok(alphaOf(f.hit.pole.color) < alphaOf(f.confirmed.pole.color));
  assert.match(f.back.pole.color, /^rgba\(138,147,166,/);
  assert.equal(f.back.marks.find((m) => m.kind === 'chevron').hollow, true);
  for (const v of [f.deep, f.time]) {
    assert.match(v.pole.color, /^rgba\(138,147,166,/);
    assert.notEqual(v.pole.dash, '');
    assert.ok(!v.fill);
    assert.deepEqual(v.marks.map((m) => m.kind), ['cross']);
  }
  assert.ok(f.deep.marks[0].y > f.time.marks[0].y, 'given way: the cross on the lower edge; out of time: on the upper one');
});

test('forming now (developing): the pattern dashed, no glow, the forming point a hollow bar breathing with the market clock', () => {
  const hsC = hsBase().slice(0, 52), hsRun = runAfter(hsC, 100_045, 100_048, 100_030);
  const flC = flagBase().slice(0, 40), flRun = runAfter(flC, 100_085, 100_095, 100_080);
  for (const [C, running, reading] of [[hsC, hsRun, hsReading(hsHistory(hsC), hsRun)], [flC, flRun, flagReading(flagHistory(flC), flRun)]]) {
    assert.equal(reading.pat.st, 'dev', reading.pat.kind);
    const sc = { C, running };
    const at = (left) => runsOf(model({ cp: reading, sc, left, structure: null }));
    const [back, front] = at(222);
    for (const s of strokesOf(back.calls)) assert.notEqual(s.dash, '', `${reading.pat.kind}: dashed`);
    assert.ok(!back.calls.some(([n]) => n === 'fill'), 'no glow while forming');
    const hollow = shapes(front.calls).filter((m) => m.kind === 'bar' && m.hollow), odd = shapes(at(223)[1].calls).filter((m) => m.kind === 'bar' && m.hollow);
    assert.equal(hollow.length, 1, 'the forming point hollow');
    assert.ok(hollow[0].w > odd[0].w, 'bigger on the even second');
  }
});

test('the running candle\'s developing marks: on the running candle, one mark each, hollow until the close', () => {
  const lastX = (L) => { const A = areaOf(L); return A.x + A.w - Math.max(5, 0.4 * L.line) / 2; };
  const cases = [
    [hsScene, 'armed', 99_985, {}, 'break', 'chevron', CP_COLORS.line],
    [hsScene, 'armed', 100_055, {}, 'over', 'cross', CP_COLORS.dim],
    [hsScene, 'confirmed', 99_991, {}, 'back', 'chevron', CP_COLORS.dim],
    [hsScene, 'confirmed', 99_900, { l: 99_885 }, 'hit', 'ring', CP_COLORS.line],
    [flagScene, 'armed', 100_090, {}, 'break', 'chevron', CP_COLORS.line],
    [flagScene, 'armed', 100_045, {}, 'deep', 'cross', CP_COLORS.dim],
    [flagScene, 'confirmed', 100_087, {}, 'back', 'chevron', CP_COLORS.dim],
    [flagScene, 'confirmed', 100_200, { h: 100_212 }, 'hit', 'ring', CP_COLORS.line],
  ];
  for (const [make, name, c, o, live, kind, tone] of cases) {
    const sc = make(name, c, o);
    assert.equal(sc.reading.pat.live, live, `${sc.reading.pat.kind} ${live}`);
    for (const level of [undefined, LEVEL]) {
      const m = model({ cp: sc.reading, sc, level });
      const { L } = render(m);
      const x = lastX(L), mine = shapes(runsOf(m)[1].calls).filter((s) => Math.abs(s.x - x) < 1e-6);
      assert.equal(mine.length, 1, `${live}: one mark on the running candle`);
      assert.equal(mine[0].kind, kind);
      if (kind === 'chevron') assert.equal(mine[0].hollow, true);
      const n = parseInt(tone.slice(1), 16);
      assert.ok(String(mine[0].color).startsWith(`rgba(${n >> 16},${(n >> 8) & 255},${n & 255},`), `${live}: ${mine[0].color}`);
    }
    const still = { ...sc.reading, pat: { ...sc.reading.pat, live: null } };
    assert.equal(shapes(runsOf(model({ cp: sc.reading, sc }))[1].calls).length, shapes(runsOf(model({ cp: still, sc }))[1].calls).length + 1);
  }
});

test('the engulfing frame: around the two candles, from the higher high to the lower low; fresh whole, failed grey and dashed; none when a candle is off the chart', () => {
  for (const aspect of SHAPES) {
    const m = model({ sc: EG, eg: EG.reading }), { L } = render(m, aspect);
    const [run] = runsOf(m, aspect, 'engulfing');
    const s = strokesOf(run.calls)[0], slot = Math.max(5, 0.4 * L.line), A = areaOf(L);
    const right = A.x + A.w, mid = (b) => right - slot / 2 - (b + 1) * slot; // b candles back from the newest finished one (the running one is the last slot)
    const xs = run.calls.filter(([n]) => n === 'moveTo' || n === 'lineTo' || n === 'arcTo').flatMap((x) => (x[0] === 'arcTo' ? [x[1], x[3]] : [x[1]]));
    const at = EG.reading.pat.at;
    assert.ok(Math.min(...xs) > mid(at + 1) - slot / 2 - 1e-6 && Math.min(...xs) < mid(at + 1), `${aspect.toFixed(2)}: from the engulfed candle's left`);
    assert.ok(Math.max(...xs) < mid(at) + slot / 2 + 1e-6 && Math.max(...xs) > mid(at), 'to the engulfing candle\'s right');
    assert.equal(s.dash, '');
    assert.match(s.color, /^rgba\(223,231,245,/);
  }
  const F = egScene(true);
  assert.equal(F.reading.pat.st, 'failed');
  const s = strokesOf(runsOf(model({ sc: F, eg: F.reading }), 16 / 9, 'engulfing')[0].calls)[0];
  assert.notEqual(s.dash, '');
  assert.match(s.color, /^rgba\(138,147,166,/);
  assert.ok(alphaOf(s.color) < EG_STYLE.fresh.a);
  assert.ok(EG_COLORS.line !== CP_COLORS.line && !Object.values(COLORS).includes(EG_COLORS.line), 'its own ink: not the candles\' green or red, not champagne');
  // its two candles must be on the chart
  const far = { ...EG.reading, pat: { ...EG.reading.pat, at: 200 } };
  assert.deepEqual(render(model({ sc: EG, eg: far })).c.calls, render(model({ sc: EG })).c.calls);
});

test('the glow: a soft gradient from the head down to the neckline where the canvas has gradients', () => {
  const m = model({ cp: HS.reading });
  const { patterns, ...rest } = m;
  const g = inserted(render(m, 16 / 9, 80, { gradient: true }).c.calls, render(rest, 16 / 9, 80, { gradient: true }).c.calls)[0].calls;
  const made = g.find(([n]) => n === 'createLinearGradient'), fill = g.find(([n]) => n === 'fill');
  assert.ok(made && made[2] < made[4], 'from the head (above) down to the neckline');
  const [[, top], [, low]] = fill[1];
  assert.ok(alphaOf(top) > alphaOf(low) && alphaOf(top) <= CP_STYLE.confirmed.glow + 1e-9);
});

/**
 * A run's calls without the fill colour the recorder notes on a rectangle's path: what it is painted in is said by the fill or the
 * stroke after it, that colour is only whatever was drawn before it (the status badge's, another one when the data is not live).
 */
const clipFree = (calls) => calls.map((x) => (x[0] === 'rect' ? x.slice(0, 5) : x));
test('the dimmed picture (data not live): the patterns and the frame dim with it, once; no canvas opacity of their own', () => {
  for (const aspect of SHAPES) {
    for (const [sc, key, val] of [[HS, 'cp', HS.reading], [FL, 'cp', FL.reading], [EG, 'eg', EG.reading]]) {
      const k = key === 'cp' ? 'patterns' : 'engulfing';
      const a = runsOf(model({ sc, [key]: val }), aspect, k), b = runsOf(model({ sc, [key]: val, live: false }), aspect, k);
      assert.deepEqual(b.map((r) => clipFree(r.calls)), a.map((r) => clipFree(r.calls)));
    }
  }
});

test('the layout and every other text are the same with and without the patterns, at every shape: only their names are added', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      for (const sc of [HS, FL, TRI, PEN, TPL, EG]) {
        const a = render(model({ sc, level }), aspect), b = render(model({ sc, level, cp: sc === EG ? undefined : sc.reading, eg: EG.reading }), aspect);
        assert.deepEqual(b.L, a.L);
        assert.deepEqual(b.c.texts.filter((t) => !NAMES.has(t.str)), a.c.texts);
      }
    }
  }
});

test('the feed: nothing without histories; a double top on the chart goes first; else the stronger state, then the newer; a developing mark holds within a candle, afresh on the next', () => {
  const hsC = hsBase(); for (const x of HS_TAILS.armed) next(hsC, UP + x);
  const flC = flagBase(); for (const x of FL_TAILS.confirmed) next(flC, UP + x);
  const H1 = hsHistory(hsC), H2 = flagHistory(flC), run = (c) => ({ h: c + 2, l: c - 2, c });
  const feed = new PatternFeed();
  assert.equal(feed.value(), null);
  assert.equal(feed.value({ hs: null, flag: null, running: run(1) }), null);
  assert.equal(feed.value({ hs: H1 }).pat.kind, 'hs');
  assert.equal(feed.value({ flag: H2 }).pat.kind, 'flag');
  assert.equal(feed.value({ hs: H1, flag: H2 }).pat.kind, 'flag', 'a confirmed flag over an armed head & shoulders');
  const db = { t: 1, a: 1, pat: { st: 'armed' } };
  assert.deepEqual(feed.value({ hs: H1, flag: H2, doubles: db }), { t: H1.t, a: hsReading(H1).a, pat: null });
  assert.equal(feed.value({ hs: H1, flag: H2, doubles: { t: 1, a: 1, pat: null } }).pat.kind, 'flag', 'a double top\'s reading with none: no matter');
  // two armed ones: the newer (the head & shoulders' right shoulder 3 candles back, the flag's second high 5)
  const flA = flagBase(); for (const x of FL_TAILS.armed) next(flA, UP + x);
  const A = feed.value({ hs: H1, flag: flagHistory(flA) }).pat;
  assert.deepEqual([A.kind, A.rs], ['hs', 3]);
  // the hold, per engine and candle
  const f2 = new PatternFeed();
  assert.equal(f2.value({ hs: H1, running: run(99_985) }).pat.live, 'break');
  assert.equal(f2.value({ hs: H1, running: run(99_991) }).pat.live, 'break', 'held');
  assert.equal(f2.value({ hs: H1, running: run(99_993) }).pat.live, null);
  f2.value({ hs: H1, running: run(99_985) });
  assert.equal(f2.value({ hs: { ...H1, t: H1.t + M5 }, running: run(99_991) }).pat.live, null, 'a new candle: afresh');
  assert.deepEqual(new PatternFeed().value({ hs: H1, running: null }), hsReading(H1));
});

test('the feed with all the engines: the stronger, then the newer; a pennant before the flag on its own pole; a double top that has become a triple top gives it its place, and no other', () => {
  const triple = tripleHistory(tplC()), broken = tripleHistory(tplC([BASE])), triangle = triangleHistory(triC('sym')), pennant = pennantHistory(penC()), feed = new PatternFeed(), kind = (o) => feed.value(o)?.pat?.kind ?? null;
  assert.deepEqual([kind({ triple }), kind({ triangle }), kind({ pennant }), kind({})], ['tpl', 'tri', 'pen', null]);
  assert.deepEqual([kind({ triple: broken, triangle }), kind({ triple, triangle: triangleHistory(triC('sym', [outUp('sym', 60)])) })], ['tpl', 'tri'], 'confirmed over armed');
  // of one state: the newer point (the triangle's last touch 2 candles back, a triple's third top 4)
  assert.equal(kind({ triple: tripleHistory(tplC([BASE + 40, BASE + 42])), triangle }), 'tri');
  // a flag on the pennant's pole gives way in the same state; a stronger one, or another pole's, does not
  const pen = pennantReading(pennant).pat, flag = (o) => ({ ...pennant, open: [null, null], pats: [{ id: 'F', s: 1, fi: 29, fp: pen.fp, ti: 34, tp1: pen.p1p, bi: 42, bp: pen.p2p, w: 40, L: 120, a: 20, np: null, tp: null, born: 48, st: 'armed', why: null, ci: null, end: null, ...o }] });
  assert.equal(kind({ flag: flag() }), 'flag');
  assert.equal(kind({ flag: flag(), pennant }), 'pen');
  assert.equal(kind({ flag: flag({ st: 'confirmed', ci: 47, np: BASE + 90, tp: BASE + 210 }), pennant }), 'flag');
  assert.equal(kind({ flag: flag({ ti: 35, bi: 47 }), pennant }), 'flag', 'another pole, a newer point');
  // the double top the triple grew out of
  const T = tripleReading(triple).pat, D = (o) => ({ t: triple.t, a: 20, pat: { s: 1, st: 'armed', p1: T.p1, p2: T.p2, ...o } }), over = (doubles, o = { triple }) => { const got = feed.value({ ...o, doubles }); return [got.pat?.kind ?? null, feed.over]; };
  for (const [p1, p2] of [[T.p1, T.p2], [T.p2, T.p3], [T.p1, T.p3]]) assert.deepEqual(over(D({ p1, p2 })), ['tpl', true]);
  assert.deepEqual(over(D({ st: 'void' })), ['tpl', true], 'the third top voided the double');
  for (const other of [D({ p1: T.p1 + 9 }), D({ s: -1 }), D({ st: 'confirmed' })]) assert.deepEqual(over(other), [null, false], 'another double, or a stronger one: it goes first');
  assert.deepEqual(over(D(), { triangle }), [null, false]);
  assert.deepEqual(over({ t: 1, a: 1, pat: null }), ['tpl', false]);
  // a developing mark holds within a candle, afresh on the next
  const e = SC.triUp('sym', 60, BASE), run = (c) => ({ h: c + 1, l: c - 1, c }), H = triangle, f2 = new PatternFeed();
  assert.deepEqual([f2.value({ triangle: H, running: run(e + 1) }).pat.live, f2.value({ triangle: H, running: run(e - 1) }).pat.live, f2.value({ triangle: { ...H, t: H.t + M5 }, running: run(e - 1) }).pat.live], ['up', 'up', null]);
});

test('boundaries: the new engines, the feed and the drawing make no request, keep nothing and write no word; the engines take only the ATR and the swing size from the other engines', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const files = ['../src/analyzers/headShoulders.js', '../src/analyzers/flags.js', '../src/analyzers/triples.js', '../src/analyzers/triangles.js', '../src/analyzers/pennants.js', '../src/analyzers/engulfing.js', '../src/analyzers/candlePatterns.js', '../src/data/patternFeed.js', '../src/ui/patternDraw.js', '../src/ui/engulfDraw.js'];
  const src = files.map(read).join('\n');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB', 'setInterval', 'setTimeout', 'Date.now', 'fillText', 'globalAlpha']) {
    assert.ok(!src.includes(word), `no ${word}`);
  }
  const imports = [...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [
    ...Array(5).fill([['./range.js', 'atrSeries'], ['./structure.js', 'INTERNAL_PIVOT']]).flat(),
    ['./range.js', 'atrSeries'], ['./range.js', 'atrSeries'],
    ['../analyzers/headShoulders.js', 'hsReading'], ['../analyzers/flags.js', 'flagReading'],
    ['../analyzers/triples.js', 'tripleReading'], ['../analyzers/triangles.js', 'triangleReading'], ['../analyzers/pennants.js', 'pennantReading'],
    ['./doubleDraw.js', 'DB_COLORS, DB_STYLE, toneOf'],
  ]);
  const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const word of ['buy', 'sell', 'entry', 'stop', 'target', 'profit', 'reliable', 'signal', 'win']) {
    assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(code), `no ${word} in the code: geometry, not advice`);
  }
});

function exchange() {
  const calls = [];
  const rec = (name) => async () => { calls.push(name); return []; };
  return { calls, klines: rec('klines'), klineRange: rec('klineRange'), serverTime: async () => { calls.push('serverTime'); return Date.now(); } };
}
const waitFor = async (f, ms = 2000) => {
  for (const end = Date.now() + ms; !f();) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
};

test('the M5 engine makes the patterns\' histories once per candle from the same finished candles as the chart, with no request of its own', async () => {
  const ex = exchange();
  const feed = new MarketDataManager({ onChange: () => {}, exchange: ex });
  const m5 = feed.engines.M5;
  const T = Date.UTC(2026, 0, 5, 8), open0 = T + 5 * M, next0 = T + 10 * M;
  m5.session = new CandleSession(open0, 100_000, null, 'M5');
  m5.synced = true;
  m5.builder.reset(next0, 100_000);
  const kept = [];
  for (let t = open0, p = 100_000; t < next0; t += 1000) {
    const o = p; p += Math.sin(t / 7000) * 3;
    kept.push({ t, o, h: Math.max(o, p) + 1, l: Math.min(o, p) - 1, c: p, v: 0.5, bv: 0.3, n: 3 });
  }
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  const lead = 230, leg = hsBase({ lead, at: 100_000, t0: open0 - (lead + 28) * M5 });
  for (const c of [100_030, 100_015, 100_005]) next(leg, c);
  const candles = [...leg.map((b) => ({ ...b, v: 30, bv: 15, n: 9 })), { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }];
  m5.pre = { openTime: next0, at: next0 - 30_000, bars: { candles } };
  feed.now = () => next0 + 200;
  feed.socket.onMessage('aggTrade', { a: 1, p: '100123', q: '0.4', T: next0 + 100, E: next0 + 100, m: false, f: 1, l: 1 });
  await waitFor(() => m5.synced && !m5.syncing);
  assert.deepEqual(ex.calls, [], 'no request');
  const finished = [...candles.slice(0, -1), aggregateBars(kept, 5 * M)[0]];
  assert.deepEqual(m5.ctx.hs, hsHistory(finished));
  assert.deepEqual(m5.ctx.flag, flagHistory(finished));
  assert.deepEqual([m5.ctx.triple, m5.ctx.triangle, m5.ctx.pennant], [tripleHistory(finished), triangleHistory(finished), pennantHistory(finished)]);
  assert.deepEqual([m5.ctx.eng, m5.ctx.cand], [engulfHistory(finished), candleHistory(finished)]);
  assert.equal(m5.ctx.hs.t, open0, 'up to the candle that just closed');
  assert.ok(m5.ctx.hs.pats.some((p) => p.id === `H${leg[lead + 6].t}-${leg[lead + 24].t}`), 'the head & shoulders');
  assert.deepEqual(m5.ctx.dbl, doubleHistory(finished), 'the double tops as they were');
  assert.ok('tl' in m5.ctx && 'rsi' in m5.ctx && 'vol' in m5.ctx);
});

test('the engines\' readings of real BTCUSDT M5 candles, through the feed, draw whole pictures at every close shown, at every shape (only added calls, one pattern at a time)', () => {
  const R = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
  let drawn = 0;
  const seen = new Set();
  for (let e = R.length - 1200; e < R.length; e += 4) {
    const finished = R.slice(e - 999, e), last = R[e];
    const running = { t: last.t, o: last.o, h: last.h, l: last.l, c: last.c };
    const db = doubleReading(doubleHistory(finished), running);
    const feed = new PatternFeed(), cp = feed.value({ hs: hsHistory(finished), flag: flagHistory(finished), triple: tripleHistory(finished), triangle: triangleHistory(finished), pennant: pennantHistory(finished), running, doubles: db });
    const eg = engulfReading(engulfHistory(finished));
    if (feed.over) assert.equal(cp.pat.kind, 'tpl');
    else if (db?.pat) assert.equal(cp.pat, null, 'a double top goes first');
    if (feed.over) db.pat = null; // (as main.js: the triple alone)
    if (!cp?.pat && !eg?.pat) continue;
    if (cp?.pat) seen.add(`${cp.pat.kind}:${cp.pat.st}`);
    if (eg?.pat) seen.add(`eg:${eg.pat.st}`);
    const sc = { C: finished, running };
    for (const aspect of [16 / 9, 1, 0.5625]) {
      const base = render(model({ sc, db, structure: null }), aspect).c.calls;
      const runs = inserted(render(model({ sc, db, cp, eg, structure: null }), aspect).c.calls, base);
      assert.ok(runs.length <= 3, `${e}: the frame, the pattern and its marks`);
      drawn++;
    }
  }
  assert.ok(drawn >= 100, `${drawn} pictures`);
  for (const k of ['hs:confirmed', 'flag:confirmed', 'tri:armed', 'tri:confirmed', 'tri:failed', 'eg:fresh']) assert.ok(seen.has(k), [...seen].join());
});
