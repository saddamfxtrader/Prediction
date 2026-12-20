import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The head & shoulders, the flags (src/ui/patternDraw.js) and the engulfing candles
 * (src/ui/engulfDraw.js) on the phone's floating window, called from src/ui/pipDraw.js; the feed
 * that picks one pattern (src/data/patternFeed.js); the M5 engine that makes their histories; and
 * the boundaries of the new files. Run on a fake 2D context that records every call, at every
 * picture shape. Without the model's `patterns` and `engulfing` keys (or with none) the picture must
 * be what it always was, call for call; with a pattern, its calls are only added.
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

const { drawPip, COLORS, TREND_COLORS, LEVEL_COLORS, LEVEL_GUTTER, chartOf, smcOf, statusOf, volOf } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { TL_COLORS } = await import('../src/ui/trendDraw.js');
const { DB_COLORS, DB_STYLE } = await import('../src/ui/doubleDraw.js');
const { CP_COLORS, CP_STYLE, patternsOf } = await import('../src/ui/patternDraw.js');
const { EG_COLORS, EG_STYLE, engulfOf } = await import('../src/ui/engulfDraw.js');
const { hsHistory, hsReading } = await import('../src/analyzers/headShoulders.js');
const { flagHistory, flagReading } = await import('../src/analyzers/flags.js');
const { engulfHistory, engulfReading } = await import('../src/analyzers/engulfing.js');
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

/** The calls `a` has beyond `b`, as runs inserted into b ({ at, calls }); fails unless every call of b is in a, in order. */
function inserted(a, b) {
  const A = a.map((x) => JSON.stringify(x)), B = b.map((x) => JSON.stringify(x)), runs = [];
  let i = 0, j = 0;
  while (i < A.length) {
    if (j < B.length && A[i] === B[j]) { i++; j++; continue; }
    if (j === B.length) { runs.push({ at: j, calls: a.slice(i) }); break; }
    let k = 1;
    for (; i + k < A.length; k++) {
      const r = Math.min(40, B.length - j);
      let ok = i + k + r <= A.length;
      for (let q = 0; ok && q < r; q++) ok = A[i + k + q] === B[j + q];
      if (ok) break;
    }
    runs.push({ at: j, calls: a.slice(i, i + k) });
    i += k;
  }
  assert.equal(j, B.length, 'every call of the picture without it is still there, in order');
  return runs;
}
const isChampagne = (color) => /^rgba\((238,221,136|138,147,166),/.test(String(color));
const isFrame = (color) => /^rgba\((223,231,245|138,147,166),/.test(String(color));
const isTrend = (color) => /^rgba\((62,224,207|127,158,155),/.test(String(color)) || [TL_COLORS.line, TL_COLORS.dim].includes(color);
function candleAt(calls, k) {
  if (calls[k][0] !== 'rect' || ![COLORS.bull, COLORS.bear, COLORS.na].includes(calls[k][5])) return false;
  let q = k + 1;
  while (calls[q]?.[0] === 'rect') q++;
  return calls[q]?.[0] === 'fill' && calls[q][1] === calls[k][5];
}
const firstCandleOf = (calls) => calls.findIndex((x, k) => candleAt(calls, k));
const lastCandleOf = (calls) => calls.findLastIndex((x, k) => candleAt(calls, k));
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

test('the model\'s engulfing: whole values only', () => {
  const ok = engulfOf(EG.reading);
  assert.deepEqual(ok, EG.reading);
  assert.deepEqual(Object.keys(ok.pat).sort(), ['at', 'end', 'hi', 'id', 'lo', 's', 'st']);
  for (const bad of [null, 'x', {}, { ...EG.reading, t: undefined }, { ...EG.reading, a: NaN }]) assert.equal(engulfOf(bad), null);
  const eg = (o) => engulfOf({ ...EG.reading, pat: { ...EG.reading.pat, ...o } }).pat;
  for (const broken of [{ s: 0 }, { st: 'old' }, { at: -1 }, { at: 1.5 }, { hi: NaN }, { lo: EG.reading.pat.hi + 1 }]) assert.equal(eg(broken), null, JSON.stringify(broken));
  assert.deepEqual([eg({ end: -3 }).end, eg({ id: 5 }).id], [null, '5']);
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

test('with a head & shoulders or a flag its calls are only added, in two runs: behind the trendlines and the candles (after the key level line and the double top), the marks over the candles and the trendlines\' marks, under the CHoCH / BOS lines and words', () => {
  for (const sc of [HS, FL]) {
    for (const aspect of SHAPES) {
      for (const level of [undefined, LEVEL]) {
        for (const tl of [undefined, tlOf(sc.C)]) {
          const without = render(model({ sc, level, tl }), aspect).c.calls;
          const all = render(model({ sc, cp: sc.reading, level, tl }), aspect).c.calls;
          const runs = inserted(all, without);
          assert.equal(runs.length, 2, `${aspect.toFixed(2)}: the pattern and its marks`);
          assert.ok(![...runs[0].calls, ...runs[1].calls].some(([n]) => n === 'fillText'), 'no text at all');
          const first = firstCandleOf(all), last = lastCandleOf(all), mine = painted(all, isChampagne);
          const back = mine.filter((k) => k < first), front = mine.filter((k) => k > last);
          assert.ok(back.length > 0, `${aspect.toFixed(2)}: the pattern behind the candles`);
          assert.equal(back.length + front.length, mine.length, 'nothing of it among the candles');
          if (level) {
            const levelLine = all.findIndex(([n, color]) => n === 'stroke' && /180,\s*140,\s*255/.test(color));
            assert.ok(levelLine >= 0 && levelLine < back[0], 'after the key level line');
          }
          if (tl) {
            const trend = painted(all, isTrend), marks = trend.filter((k) => k > last);
            assert.ok(trend.length > 0 && back.at(-1) < trend[0], 'behind the trendlines');
            if (marks.length && front.length) assert.ok(front[0] > marks.at(-1), 'its marks over the trendlines\' marks');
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
    const dbPaint = painted(withDb, isChampagne), first = firstCandleOf(withDb), last = lastCandleOf(withDb);
    assert.equal(runs.length, 2);
    assert.ok(runs[0].at > dbPaint.filter((k) => k < first).at(-1) && runs[0].at < first, 'after the double top\'s M, before the candles');
    assert.ok(runs[1].at > dbPaint.filter((k) => k > last).at(-1), 'after the double top\'s marks');
  }
});

test('with an engulfing its calls are only added, in one run: after the key level line, before the double top, the patterns, the trendlines and the candles', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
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
        if (level) assert.ok(all.findIndex(([n, color]) => n === 'stroke' && /180,\s*140,\s*255/.test(color)) < mine[0]);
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

test('every run is clipped to the candles\' area: never the price column or the top line, down behind the floating line at the chart\'s bottom', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const { L } = render(model({ level }), aspect);
      const A = areaOf(L), gut = level ? Math.round(LEVEL_GUTTER * A.w) : 0;
      const runs = [...runsOf(model({ cp: HS.reading, level }), aspect), ...runsOf(model({ sc: FL, cp: FL.reading, level }), aspect), ...runsOf(model({ sc: EG, eg: EG.reading, level }), aspect, 'engulfing')];
      for (const run of runs) {
        const [s, b, rect, clip] = run.calls;
        assert.deepEqual([s[0], b[0], rect[0], clip[0]], ['save', 'beginPath', 'rect', 'clip']);
        const [, x, y, w, h] = rect;
        assert.ok(Math.abs(x - A.x) < 1e-6 && Math.abs(y - A.y) < 1e-6, `${aspect.toFixed(2)}: from the candles' top left`);
        assert.ok(Math.abs(x + w - (A.x + A.w - gut)) < 1e-6, 'up to the price column (or the right edge without it)');
        assert.ok(Math.abs(h - A.h) < 1e-6, 'down to the chart\'s bottom (behind the floating line)');
      }
    }
  }
});

test('a head & shoulders\' marks sit on candles inside the candles\' area: a bar on each shoulder at one height, the chevron under the neckline at the breaking candle', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const { L } = render(model({ level }), aspect);
      const A = areaOf(L), gut = level ? Math.round(LEVEL_GUTTER * A.w) : 0, right = A.x + A.w - gut, slot = Math.max(5, 0.4 * L.line);
      const onCandle = (x) => Math.abs((right - slot / 2 - x) / slot - Math.round((right - slot / 2 - x) / slot)) < 1e-6;
      const [back, front] = runsOf(model({ cp: HS.reading, level }), aspect);
      const S = shapes(front.calls);
      for (const m of S) {
        assert.ok(m.x >= A.x && m.x <= right && m.y >= A.y && m.y <= A.y + A.h, `${aspect.toFixed(2)}: ${m.kind}`);
        if (m.kind !== 'tick') assert.ok(onCandle(m.x), `${aspect.toFixed(2)}: the ${m.kind} on a candle`);
      }
      const shown = Math.floor((A.w - gut) / slot) - 1, P = HS.reading.pat;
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
  const lastX = (L, level) => { const A = areaOf(L), gut = level ? Math.round(LEVEL_GUTTER * A.w) : 0; return A.x + A.w - gut - Math.max(5, 0.4 * L.line) / 2; };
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
      const x = lastX(L, level), mine = shapes(runsOf(m)[1].calls).filter((s) => Math.abs(s.x - x) < 1e-6);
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
 * A run's calls without the fill colour the recorder notes on a clip's rectangle: that rectangle is never filled,
 * the colour is only whatever was drawn before it (the status badge's, another one when the data is not live).
 */
const clipFree = (calls) => calls.map((x, i) => (x[0] === 'rect' && calls[i + 1]?.[0] === 'clip' ? x.slice(0, 5) : x));
test('the dimmed picture (data not live): the patterns and the frame dim with it, once; no canvas opacity of their own', () => {
  for (const aspect of SHAPES) {
    for (const [sc, key, val] of [[HS, 'cp', HS.reading], [FL, 'cp', FL.reading], [EG, 'eg', EG.reading]]) {
      const k = key === 'cp' ? 'patterns' : 'engulfing';
      const a = runsOf(model({ sc, [key]: val }), aspect, k), b = runsOf(model({ sc, [key]: val, live: false }), aspect, k);
      assert.deepEqual(b.map((r) => clipFree(r.calls)), a.map((r) => clipFree(r.calls)));
    }
  }
});

test('the layout and every text are the same with and without the patterns, at every shape', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      for (const sc of [HS, FL, EG]) {
        const a = render(model({ sc, level }), aspect), b = render(model({ sc, level, cp: sc === EG ? undefined : sc.reading, eg: EG.reading }), aspect);
        assert.deepEqual(b.L, a.L);
        assert.deepEqual(b.c.texts, a.c.texts);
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

test('boundaries: the new engines, the feed and the drawing make no request, keep nothing and write no word; the engines take only the ATR and the swing size from the other engines', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const files = ['../src/analyzers/headShoulders.js', '../src/analyzers/flags.js', '../src/analyzers/engulfing.js', '../src/data/patternFeed.js', '../src/ui/patternDraw.js', '../src/ui/engulfDraw.js'];
  const src = files.map(read).join('\n');
  for (const word of ['fetch(', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'http://', 'https://', 'localStorage', 'indexedDB', 'setInterval', 'setTimeout', 'Date.now', 'fillText', 'globalAlpha']) {
    assert.ok(!src.includes(word), `no ${word}`);
  }
  const imports = [...src.matchAll(/import\s+\{([^}]*)\}\s+from\s+'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [
    ['./range.js', 'atrSeries'], ['./structure.js', 'INTERNAL_PIVOT'],
    ['./range.js', 'atrSeries'], ['./structure.js', 'INTERNAL_PIVOT'],
    ['./range.js', 'atrSeries'],
    ['../analyzers/headShoulders.js', 'hsReading'], ['../analyzers/flags.js', 'flagReading'],
    ['./doubleDraw.js', 'DB_COLORS, DB_STYLE'],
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

test('the M5 engine makes the three histories once per candle from the same finished candles as the chart, with no request of its own', async () => {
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
  assert.deepEqual(m5.ctx.eng, engulfHistory(finished));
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
    const cp = new PatternFeed().value({ hs: hsHistory(finished), flag: flagHistory(finished), running, doubles: db });
    const eg = engulfReading(engulfHistory(finished));
    if (db?.pat) assert.equal(cp.pat, null, 'a double top goes first');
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
  for (const k of ['hs:confirmed', 'flag:confirmed', 'eg:fresh']) assert.ok(seen.has(k), [...seen].join());
});
