import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The double tops and bottoms on the phone's floating window (src/ui/doubleDraw.js, called from
 * src/ui/pipDraw.js): a champagne M (W) behind the trendlines, clipped to the
 * candles' area, its marks after the trendlines' marks and under the E CHoCH /
 * BOS lines and words, all of it under the candles. Run on a fake 2D context that records every call, at every picture shape.
 * Without the model's `doubles` key (or with none) the picture must be what it always was, call for
 * call; with a pattern, its calls are only added.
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
const { DB_COLORS, DB_STYLE, doublesOf } = await import('../src/ui/doubleDraw.js');
const { PATTERN_NAMES } = await import('../src/ui/patternName.js');
const { doubleHistory, doubleReading } = await import('../src/analyzers/doubles.js');

const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const BAD = /undefined|NaN|Infinity|null|\[object/;
const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);

/**
 * The M of tests/doubles.test.js at 100 000: 30 flat candles (an ATR of 20), the first top (high
 * 100 050, index 38), the trough (low 99 990: the neckline, 44), the second top (100 050, 50).
 */
function mBase() {
  const m = [];
  for (let i = 0; i < 30; i++) m.push(100_000);
  for (let k = 0; k <= 8; k++) m.push(100_000 + 5 * k);
  for (let k = 1; k <= 6; k++) m.push(100_040 - (40 * k) / 6);
  for (let k = 1; k <= 6; k++) m.push(100_000 + (40 * k) / 6);
  return m.map((x, i) => {
    const up = i === 0 || x >= m[i - 1];
    return { t: T0 + i * M5, o: up ? x - 3 : x + 3, h: x + 10, l: x - 10, c: up ? x + 3 : x - 3 };
  });
}
/** The M, then a candle to each close (given less 99 000, as in tests/doubles.test.js). */
function story(tail) {
  const C = mBase();
  for (const x of tail) {
    const p = C.at(-1), c = 99_000 + x;
    C.push({ t: p.t + M5, o: p.c, h: Math.max(p.c, c) + 5, l: Math.min(p.c, c) - 5, c });
  }
  return C;
}
const TAILS = {
  armed: [1030, 1015, 1005],
  confirmed: [1030, 1015, 1000, 980],
  hit: [1030, 1015, 1000, 980, 960, 945, 925],
  back: [1030, 1015, 1000, 980, 985, 992],
  over: [1030, 1020, 1035, 1055],
  time: [1030, 1020, 1010, 1015, 1005, 1012, 1008, 1015, 1010, 1006, 1012, 1009, 1014],
};
/** A running candle after C: from its last close to c. */
const runAfter = (C, c, h = Math.max(C.at(-1).c, c) + 4, l = Math.min(C.at(-1).c, c) - 4) => ({ t: C.at(-1).t + M5, o: C.at(-1).c, h, l, c });
/** A story's candles, running candle and reading (read without the running candle: no second top forming beats a finished pattern). */
function scene(name, runC = null, readRun = true) {
  const C = story(TAILS[name]), running = runAfter(C, runC ?? C.at(-1).c);
  return { C, running, reading: doubleReading(doubleHistory(C), readRun ? running : null) };
}
const MAIN = scene('confirmed');
const READING = MAIN.reading;
const br = (C, dir, from, t, price) => ({ dir, from: C[from].t, t: C[t].t, price });
const structOf = (C) => {
  const n = C.length;
  return { bos: 1, choch: 1, bosT: C[n - 3].t, chochT: C[n - 9].t, bosBreak: br(C, 1, n - 14, n - 3, C[n - 14].h), chochBreak: br(C, 1, n - 20, n - 9, C[n - 20].h) };
};
/** A micro trendline on the same candles (trendlinesOf's form): a rising support under the M. */
const tlOf = (C) => ({ t: C.at(-1).t, a: 20, lines: [{ id: 'S1', d: 1, b0: 20, p0: 99_985, s: 1.5, touches: [20, 10], fails: [], st: 'active', brk: null, sure: false, rt: null, main: true, live: null }] });

const model = ({ db, tl, level, live = true, sc = MAIN, left = 222, structure = structOf(sc.C) } = {}) => {
  const m = {
    live, status: statusOf({ connection: 'live', session: true, synced: true, stale: !live }),
    chart: chartOf(sc.C.slice(-60), sc.running, 'M5', [], left, structure), smc: smcOf(null), vol: volOf(null),
  };
  if (level !== undefined) m.level = level;
  if (tl !== undefined) m.trendlines = tl;
  if (db !== undefined) m.doubles = db;
  return m;
};
/** A key level as the engine gives it. */
const LEVEL = { price: 100_060, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 20 };

function render(m, aspect = 16 / 9, radius = 80, o) {
  const { width, height } = pictureSize(aspect);
  const c = recorder(o);
  const L = drawPip(c, m, { width, height, radius, base: height });
  for (const t of c.texts) assert.doesNotMatch(t.str, BAD);
  for (const [name, ...args] of c.calls) for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${name} got ${x}`);
  return { c, L, width, height };
}
/** The candles' area (as pipDraw: the whole chart). */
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
/**
 * The calls `a` has beyond `b`, as runs inserted into b ({ at: index in b, calls }); fails unless
 * every call of b is in a, in the same order (nothing changed, nothing taken away).
 */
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
  assert.equal(j, B.length, 'every call of the picture without doubles is still there, in order');
  return runs.flatMap(apart);
}
const isDouble = (color) => /^rgba\((238,221,136|138,147,166),/.test(String(color));
const isTrend = (color) => /^rgba\((62,224,207|127,158,155),/.test(String(color)) || [TL_COLORS.line, TL_COLORS.dim].includes(color);
/** Whether call k of `calls` draws a candle: a rect in a candle's colour (or in its ground's, drawn first) filled in that colour (not a layer's clip or mark). */
function candleAt(calls, k) {
  if (calls[k][0] !== 'rect' || ![COLORS.bg, COLORS.bull, COLORS.bear, COLORS.na].includes(calls[k][5])) return false;
  let q = k + 1;
  while (calls[q]?.[0] === 'rect') q++;
  return calls[q]?.[0] === 'fill' && calls[q][1] === calls[k][5];
}
const firstCandleOf = (calls) => calls.findIndex((x, k) => candleAt(calls, k));
/** The indices of the calls that paint (stroke or fill) in a colour matching `is`. */
const painted = (calls, is) => calls.flatMap(([n, color], k) => ((n === 'stroke' || n === 'fill') && is(color) ? [k] : []));
/** The double's two runs of a picture: [back, front]. */
const runsOf = (m, aspect) => {
  const { doubles, ...rest } = m;
  return inserted(render(m, aspect).c.calls, render(rest, aspect).c.calls);
};
const withDb = (o = {}) => { const { db, ...m } = o; return model({ ...m, db: db === undefined ? READING : db }); };

/**
 * The shapes a run draws: bars (a rect, filled or hollow), chevrons (six points, closed), crosses
 * (two strokes), rings (an arc), ticks (one short stroke of two points).
 */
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
      if (out.at(-1)?.kind === 'cross' && out.at(-1).x === (body[0][1] + body[1][1]) / 2) { out.at(-1).color = stroke[1]; continue; } // its second (coloured) stroke
      out.push({ kind: 'cross', color: stroke[1], x: (body[0][1] + body[1][1]) / 2, y: (body[0][2] + body[1][2]) / 2 });
    } else if (names.slice(0, 3).join() === 'moveTo,lineTo,stroke' && body[0][2] === body[1][2]) {
      out.push({ kind: 'tick', color: stroke[1], dash, y: body[0][2], x: (body[0][1] + body[1][1]) / 2 });
    }
  }
  return out;
}
/** The strokes of a run with the dash each was drawn with: { color, width, dash, pts }. */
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
/** The skeleton (foot, first top, trough, second top: four points) of a back run. */
const skeleton = (back) => strokesOf(back.calls).find((s) => s.pts.length === 4);
const alphaOf = (color) => Number(/,([\d.]+)\)$/.exec(color)[1]);

test('the model\'s pattern: whole values only', () => {
  const ok = doublesOf(READING);
  assert.deepEqual(Object.keys(ok).sort(), ['a', 'pat', 't']);
  assert.deepEqual(Object.keys(ok.pat).sort(), ['ci', 'end', 'f', 'id', 'live', 'p1', 'p1p', 'p2', 'p2p', 's', 'st', 'tp', 'tr', 'trp', 'why']);
  assert.deepEqual(ok.pat, READING.pat);
  assert.deepEqual(doublesOf({ ...READING, pat: null }), { t: READING.t, a: READING.a, pat: null });
  for (const bad of [null, undefined, 'x', 1, {}, { ...READING, t: NaN }, { ...READING, a: 0 }, { ...READING, a: -1 }]) assert.equal(doublesOf(bad), null);
  const withPat = (o) => ({ ...READING, pat: { ...READING.pat, ...o } });
  for (const broken of [{ s: 0 }, { st: 'gone' }, { f: 1.5 }, { p1: -2 }, { tr: NaN }, { p2p: Infinity }, { trp: undefined }, { f: 0 }, { tr: 50 }, { p2: 40 }]) {
    assert.equal(doublesOf(withPat(broken)).pat, null, JSON.stringify(broken));
  }
  const odd = doublesOf(withPat({ why: 'because', live: 'buy', ci: -2, end: 2.5, tp: NaN, id: 7 })).pat;
  assert.deepEqual([odd.why, odd.live, odd.ci, odd.end, odd.tp, odd.id], [null, null, null, null, null, '7']);
});

test('without a pattern the picture is what it always was, call for call: key missing, undefined, null, not whole, no pattern, a broken one, or the reading of another candle', () => {
  const others = [undefined, null, { t: 1 }, { ...READING, pat: null }, { ...READING, t: READING.t - M5 }, { ...READING, pat: { ...READING.pat, p1: READING.pat.tr } }];
  for (const aspect of SHAPES) {
    for (const live of [true, false]) {
      for (const level of [undefined, LEVEL]) {
        for (const tl of [undefined, tlOf(MAIN.C)]) {
          const base = render(model({ live, level, tl }), aspect).c.calls;
          for (const db of others) assert.deepEqual(render(model({ db, live, level, tl }), aspect).c.calls, base, `${aspect.toFixed(2)} ${live} ${JSON.stringify(db)?.slice(0, 40)}`);
        }
      }
    }
  }
});

test('with a pattern its calls are only added, in two runs: the M right after the key level line and before the trendlines and the candles, the marks after the trendlines\' marks, before the CHoCH / BOS lines and words, all of it under the candles', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      for (const tl of [undefined, tlOf(MAIN.C)]) {
        const without = render(model({ level, tl }), aspect).c.calls;
        const all = render(model({ db: READING, level, tl }), aspect).c.calls;
        const runs = inserted(all, without);
        assert.equal(runs.length, 2, `${aspect.toFixed(2)}: the M and its marks`);
        assert.ok(![...runs[0].calls, ...runs[1].calls].some(([n]) => n === 'fillText'), 'no text but its name');
        // the order, read in the whole picture: the double's paint, the trendlines', the double's marks, the candles'
        const mine = painted(all, isDouble), many = painted(runs[0].calls, isDouble).length, back = mine.slice(0, many), front = mine.slice(many);
        assert.ok(back.length > 0 && front.length > 0, `${aspect.toFixed(2)}: the M and its marks`);
        assert.ok(mine.at(-1) < firstCandleOf(all), 'all of it under the candles');
        if (level) {
          const levelLine = all.findIndex(([n, color]) => n === 'stroke' && /180,\s*140,\s*255/.test(color));
          assert.ok(levelLine >= 0 && levelLine < back[0], 'after the key level line');
        }
        if (tl) {
          const trend = painted(all, isTrend);
          assert.ok(trend.length > 0 && back.at(-1) < trend[0], 'behind the trendlines');
          assert.ok(front[0] > trend.at(-1), 'its marks over the trendlines and their marks');
        }
        const words = all.findIndex(([n, str]) => n === 'fillText' && /CHoCH|BOS/.test(str));
        assert.ok(words > 0 && front.at(-1) < words, 'under the CHoCH / BOS words');
        const structure = all.findIndex(([n, , , , , color], k) => n === 'fillRect' && k > front[0] && [COLORS.bull, COLORS.bear].includes(color));
        assert.ok(structure > 0 && front.at(-1) < structure, 'under the CHoCH / BOS lines');
        for (const r of runs) {
          assert.equal(r.calls.filter(([n]) => n === 'save').length, r.calls.filter(([n]) => n === 'restore').length, 'every run closes what it opens');
          assert.ok(r.calls.some(([n]) => n === 'setLineDash'), 'the dash is set, never left to chance');
        }
        if (!tl) for (const r of runs) assert.deepEqual([r.calls[0][0], r.calls.at(-1)[0]], ['save', 'restore']);
      }
    }
  }
});

test('both runs are clipped to the candles\' area: the whole width, down to the chart\'s bottom, never the top line', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const { L } = render(model({ level }), aspect);
      const A = areaOf(L);
      for (const run of runsOf(model({ db: READING, level }), aspect)) {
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

test('the marks sit on candles inside the candles\' area: a bar on each top at its own height, the chevron under the neckline at the breaking candle', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const { L } = render(model({ level }), aspect);
      const A = areaOf(L), right = A.x + A.w, slot = Math.max(5, 0.4 * L.line);
      const onCandle = (x) => Math.abs((right - slot / 2 - x) / slot - Math.round((right - slot / 2 - x) / slot)) < 1e-6;
      const [back, front] = runsOf(model({ db: READING, level }), aspect);
      const S = shapes(front.calls);
      for (const m of S) {
        assert.ok(m.x >= A.x && m.x <= right && m.y >= A.y && m.y <= A.y + A.h, `${aspect.toFixed(2)}: ${m.kind} at (${m.x}, ${m.y})`);
        if (m.kind !== 'tick') assert.ok(onCandle(m.x), `${aspect.toFixed(2)}: the ${m.kind} on a candle`);
      }
      const bars = S.filter((m) => m.kind === 'bar'), chevrons = S.filter((m) => m.kind === 'chevron');
      // the candles shown: the M's first top (11 candles back from the newest finished one) may be off a narrow picture's left edge
      const shown = Math.min(MAIN.C.length + 1, Math.floor(A.w / slot));
      assert.equal(bars.length, (shown - 2 >= READING.pat.p1 ? 1 : 0) + (shown - 2 >= READING.pat.p2 ? 1 : 0), `${aspect.toFixed(2)}: a bar on each top shown`);
      if (bars.length === 2) assert.equal(bars[0].y, bars[1].y, 'tops alike: at one height');
      assert.equal(chevrons.length, 1);
      const neck = skeleton(back).pts[2][1];
      assert.ok(chevrons[0].y > neck && chevrons[0].tipDown, 'a top broke down: under the neckline, pointing down');
      for (const b of bars) assert.ok(b.y < neck, 'the bars on the tops, above the neckline');
    }
  }
});

test('the double\'s own colour: champagne, which no other layer has; each state is told by more than the colour', () => {
  const others = [...Object.values(COLORS), ...Object.values(TREND_COLORS), ...Object.values(LEVEL_COLORS), ...Object.values(TL_COLORS)].map((x) => String(x).toLowerCase());
  assert.ok(!others.includes(DB_COLORS.line.toLowerCase()));
  for (const st of Object.keys(DB_STYLE)) assert.ok(DB_STYLE[st].w > 0 && DB_STYLE[st].a > 0 && DB_STYLE[st].a <= 1 && DB_STYLE[st].glow >= 0);
  const look = (name, low = null) => {
    const sc = scene(name, null, false), n = sc.C.length;
    assert.equal(sc.reading.pat.st, { armed: 'armed', confirmed: 'confirmed', hit: 'done', back: 'failed', over: 'void', time: 'void' }[name], name);
    // a down CHoCH line under the measured move keeps it on the price scale (the chart's scale is its candles and lines only)
    const structure = low == null ? structOf(sc.C) : { ...structOf(sc.C), choch: -1, chochBreak: { dir: -1, from: sc.C[n - 20].t, t: sc.C[n - 2].t, price: low } };
    const [back, front] = runsOf(model({ db: sc.reading, sc, structure }), 16 / 9);
    return { sk: skeleton(back), glow: back.calls.some(([n]) => n === 'fill'), marks: shapes(front.calls), back };
  };
  const armed = look('armed'), confirmed = look('confirmed', 99_920), hit = look('hit'), back = look('back'), over = look('over'), time = look('time');
  // armed: a solid M with a faint glow, its right leg dashed down to the newest close, two filled bars, no chevron
  assert.equal(armed.sk.dash, '');
  assert.ok(armed.glow);
  assert.ok(strokesOf(armed.back.calls).some((s) => s.pts.length === 2 && s.dash !== '' && s.pts[0][1] < s.pts[1][1]), 'the right leg dashed down');
  assert.deepEqual(armed.marks.map((m) => [m.kind, m.hollow]), [['bar', false], ['bar', false]]);
  // confirmed: heavier, a filled chevron at the break, the measured move's tick dashed
  assert.ok(confirmed.sk.width > armed.sk.width);
  assert.deepEqual(confirmed.marks.map((m) => [m.kind, m.hollow ?? null]), [['bar', false], ['bar', false], ['chevron', false], ['tick', null]]);
  assert.notEqual(confirmed.marks[3].dash, '', 'not reached: dashed');
  // done (the move reached): faded, the tick solid
  assert.ok(alphaOf(hit.sk.color) < alphaOf(confirmed.sk.color));
  assert.equal(hit.marks.find((m) => m.kind === 'tick').dash, '', 'reached: solid');
  // failed: grey, the chevron hollow
  assert.match(back.sk.color, /^rgba\(138,147,166,/);
  assert.deepEqual(back.marks.find((m) => m.kind === 'chevron').hollow, true);
  // void: grey and dashed, a cross where it went void, no glow
  for (const v of [over, time]) {
    assert.match(v.sk.color, /^rgba\(138,147,166,/);
    assert.notEqual(v.sk.dash, '');
    assert.ok(!v.glow);
    assert.equal(v.marks.filter((m) => m.kind === 'cross').length, 1);
  }
  const neck = (v) => v.sk.pts[2][1];
  assert.ok(over.marks.find((m) => m.kind === 'cross').y < neck(over), 'over the tops: the cross at the tops');
  assert.equal(time.marks.find((m) => m.kind === 'cross').y, neck(time), 'out of time: on the neckline');
  // every colour drawn is the double's own (champagne or its grey) or the dark rim
  for (const v of [armed, confirmed, hit, back, over, time]) {
    for (const [n, color] of v.back.calls) if (n === 'stroke') assert.ok(isDouble(color), color);
  }
});

test('a second top forming (developing): the M dashed, the forming bar hollow and breathing with the market clock', () => {
  const C = mBase().slice(0, 50);
  const running = runAfter(C, 100_044, 100_048, 100_033);
  const sc = { C, running, reading: doubleReading(doubleHistory(C), running) };
  assert.equal(sc.reading.pat.st, 'dev');
  const at = (left) => runsOf(model({ db: sc.reading, sc, left, structure: null }), 16 / 9);
  const [back, front] = at(222);
  assert.notEqual(skeleton(back).dash, '', 'dashed');
  assert.ok(!back.calls.some(([n]) => n === 'fill'), 'no glow while forming');
  const bars = shapes(front.calls);
  assert.deepEqual(bars.map((m) => [m.kind, m.hollow]), [['bar', false], ['bar', true]], 'the forming top hollow');
  const odd = shapes(at(223)[1].calls);
  assert.ok(bars[1].w > odd[1].w, 'bigger on the even second');
  assert.equal(bars[0].w, odd[0].w, 'the first top does not breathe');
});

test('the running candle\'s developing marks: the neckline giving way now, the tops given way now, back inside now, the move reached now; on the running candle, hollow', () => {
  const lastX = (L) => { const A = areaOf(L); return A.x + A.w - Math.max(5, 0.4 * L.line) / 2; };
  const cases = [
    ['armed', 99_985, 'break', 'chevron', DB_COLORS.line],
    ['armed', 100_052, 'over', 'cross', DB_COLORS.dim],
    ['confirmed', 99_991, 'back', 'chevron', DB_COLORS.dim],
    ['confirmed', 99_940, 'hit', 'ring', DB_COLORS.line],
  ];
  for (const [name, c, live, kind, tone] of cases) {
    const C = story(TAILS[name]);
    const running = runAfter(C, c, c + 3, live === 'hit' ? 99_925 : c - 3);
    const sc = { C, running, reading: doubleReading(doubleHistory(C), running) };
    assert.equal(sc.reading.pat.live, live);
    for (const level of [undefined, LEVEL]) {
      const m = model({ db: sc.reading, sc, level });
      const { L } = render(m);
      const marks = shapes(runsOf(m, 16 / 9)[1].calls), x = lastX(L);
      const mine = marks.filter((s) => Math.abs(s.x - x) < 1e-6);
      assert.equal(mine.length, 1, `${live}: one mark on the running candle`);
      assert.equal(mine[0].kind, kind);
      if (kind === 'chevron') assert.equal(mine[0].hollow, true, 'developing: hollow until the close');
      const n = parseInt(tone.slice(1), 16);
      assert.ok(String(mine[0].color).startsWith(`rgba(${n >> 16},${(n >> 8) & 255},${n & 255},`), `${live}: ${mine[0].color}`);
    }
    // the same pattern without its running mark: only that mark goes
    const still = { ...sc.reading, pat: { ...sc.reading.pat, live: null } };
    const a = shapes(runsOf(model({ db: sc.reading, sc }), 16 / 9)[1].calls), b = shapes(runsOf(model({ db: still, sc }), 16 / 9)[1].calls);
    assert.equal(a.length, b.length + 1);
  }
});

test('the glow: a soft gradient from the tops down to the neckline where the canvas has gradients (a flat fill where it has none)', () => {
  const m = model({ db: READING });
  const { doubles, ...rest } = m;
  const g = inserted(render(m, 16 / 9, 80, { gradient: true }).c.calls, render(rest, 16 / 9, 80, { gradient: true }).c.calls)[0].calls;
  const made = g.find(([n]) => n === 'createLinearGradient'), fill = g.find(([n]) => n === 'fill');
  assert.ok(made && made[2] < made[4], 'from the tops (above) down to the neckline');
  const [[, top], [, low]] = fill[1];
  assert.ok(alphaOf(top) > alphaOf(low), 'brightest at the tops');
  assert.ok(alphaOf(top) <= DB_STYLE.confirmed.glow + 1e-9);
});

/**
 * A run's calls without the fill colour the recorder notes on a rectangle's path: what it is painted in is said by the fill or the
 * stroke after it, that colour is only whatever was drawn before it (the status badge's, another one when the data is not live).
 */
const clipFree = (calls) => calls.map((x) => (x[0] === 'rect' ? x.slice(0, 5) : x));
test('the dimmed picture (data not live): the pattern dims with it, once (the same colours: the picture\'s own opacity does it)', () => {
  for (const aspect of SHAPES) {
    const a = runsOf(model({ db: READING }), aspect), b = runsOf(model({ db: READING, live: false }), aspect);
    assert.deepEqual(b.map((r) => clipFree(r.calls)), a.map((r) => clipFree(r.calls)));
  }
  const src = readFileSync(new URL('../src/ui/doubleDraw.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('globalAlpha'), 'the canvas\'s own opacity is never set by the pattern');
});

test('the layout and every other text are the same with and without a pattern, at every shape (no row, no height): only its name is added', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const a = render(model({ level }), aspect), b = render(model({ db: READING, level }), aspect);
      assert.deepEqual(b.L, a.L);
      assert.deepEqual(b.c.texts.filter((t) => !NAMES.has(t.str)), a.c.texts);
    }
  }
});

test('the engine\'s readings of real BTCUSDT M5 candles draw whole pictures at every close shown, at every shape (every number finite, only added calls)', () => {
  const R = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
  let drawn = 0;
  const seen = new Set();
  for (let e = R.length - 1200; e < R.length; e += 3) {
    const finished = R.slice(e - 999, e), last = R[e];
    const running = { t: last.t, o: last.o, h: last.h, l: last.l, c: last.c };
    const db = doubleReading(doubleHistory(finished), running);
    if (!db?.pat) continue;
    seen.add(db.pat.st);
    const sc = { C: finished, running };
    for (const aspect of [16 / 9, 1, 0.5625]) {
      const runs = runsOf(model({ db, sc, structure: null }), aspect);
      assert.ok(runs.length <= 2, `${e}: only the M and its marks`);
      drawn++;
    }
  }
  assert.ok(drawn >= 60, `${drawn} pictures`);
  assert.ok(seen.size >= 4, [...seen].join());
});
