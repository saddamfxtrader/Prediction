import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * The micro trendlines on the phone's floating window (src/ui/trendDraw.js, called from
 * src/ui/pipDraw.js): aqua diagonal lines clipped to the candles' area, then their
 * marks, under the E CHoCH / BOS lines and words and all of it under the candles. Run on a fake 2D context that
 * records every call, at every picture shape. Without the model's `trendlines` key (or with none)
 * the picture must be what it always was, call for call; with them, their calls are only added.
 */

function recorder() {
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
  // the drawing state is saved and restored as a canvas does (a trendline's width or dash never leaks into what follows)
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
  ctx.fill = () => { fills.push({ color: ctx.fillStyle, pts: path.slice(), arcs: arcs.slice() }); calls.push(['fill', ctx.fillStyle]); };
  ctx.stroke = () => {
    strokes.push({ color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash.slice(), pts: path.slice(), arcs: arcs.slice() });
    calls.push(['stroke', ctx.strokeStyle, ctx.lineWidth, ctx.dash.join(',')]);
  };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); calls.push(['setLineDash', ...a]); };
  return ctx;
}

const { drawPip, COLORS, TREND_COLORS, LEVEL_COLORS, chartOf, smcOf, statusOf, volOf } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { TL_COLORS, TL_STYLE, trendlinesOf } = await import('../src/ui/trendDraw.js');
const { trendlineHistory, trendlineReading } = await import('../src/analyzers/trendlines.js');

const SHAPES = [16 / 9, 2, 2.39, 1.5, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const BAD = /undefined|NaN|Infinity|null|\[object/;
const M5 = 300_000, T0 = Date.UTC(2026, 0, 5);

/** Candles from mid prices (as tests/trendlines.test.js): a quiet lead-in, then a leg up whose swing lows are on one line. */
function leg() {
  const m = [];
  for (let i = 0; i < 30; i++) m.push(100_040 + 25 * Math.sin(i * 1.7));
  for (let k = 0; k < 6; k++) for (let j = 0; j < 6; j++) m.push(100_000 + k * 30 + (j <= 3 ? 40 * j : 120 - 30 * (j - 3)));
  return m.map((x, i) => {
    const up = i === 0 || x >= m[i - 1];
    return { t: T0 + i * M5, o: up ? x - 5 : x + 5, h: x + 15, l: x - 15, c: up ? x + 5 : x - 5 };
  });
}
const C = leg();
const H = trendlineHistory(C);
const running = { t: C.at(-1).t + M5, o: C.at(-1).c, h: C.at(-1).c + 30, l: C.at(-1).c - 10, c: C.at(-1).c + 20 };
/** The engine's reading of the leg: one STRONG support of 6 touches. */
const READING = trendlineReading(H, running);
/** The reading with its line changed (state, marks), as the engine could give it. */
const withLine = (o) => ({ ...READING, lines: [{ ...READING.lines[0], ...o }] });
const br = (dir, from, t, price) => ({ dir, from: C[from].t, t: C[t].t, price });
const STRUCT = { bos: 1, choch: 1, bosT: C[63].t, chochT: C[57].t, bosBreak: br(1, 51, 63, C[51].h), chochBreak: br(1, 45, 57, C[45].h) };

const model = ({ tl, level, live = true, structure = STRUCT } = {}) => {
  const m = {
    live, status: statusOf({ connection: 'live', session: true, synced: true, stale: !live }),
    chart: chartOf(C.slice(-60), running, 'M5', [], 222, structure), smc: smcOf(null), vol: volOf(null),
  };
  if (level !== undefined) m.level = level;
  if (tl !== undefined) m.trendlines = tl;
  return m;
};
/** A key level as the engine gives it. */
const LEVEL = { price: C.at(-1).c + 40, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 48 };

function render(m, aspect = 16 / 9, radius = 80) {
  const { width, height } = pictureSize(aspect);
  const c = recorder();
  const L = drawPip(c, m, { width, height, radius, base: height });
  for (const t of c.texts) assert.doesNotMatch(t.str, BAD);
  for (const [name, ...args] of c.calls) for (const x of args) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${name} got ${x}`);
  return { c, L, width, height };
}
/** The candles' area (as pipDraw: the whole chart). */
const areaOf = (L) => ({ x: L.chart.x, y: L.chart.y, w: L.chart.w, h: L.chart.h });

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
  assert.equal(j, B.length, 'every call of the picture without trendlines is still there, in order');
  return runs.flatMap(apart);
}
const isTrend = (color) => /^rgba\((62,224,207|127,158,155),/.test(String(color));
const candleRect = ([n, , , , , color]) => n === 'rect' && [COLORS.bg, COLORS.bull, COLORS.bear, COLORS.na].includes(color);

test('the model\'s trendlines: whole values only', () => {
  const ok = trendlinesOf(READING);
  assert.equal(ok.t, READING.t);
  assert.equal(ok.lines.length, 1);
  assert.deepEqual(Object.keys(ok.lines[0]).sort(), ['b0', 'brk', 'd', 'fails', 'id', 'live', 'main', 'p0', 'rt', 's', 'st', 'sure', 'touches']);
  for (const bad of [null, undefined, 'x', 1, {}, { ...READING, t: NaN }, { ...READING, a: 0 }, { ...READING, lines: null }]) assert.equal(trendlinesOf(bad), null);
  for (const badLine of [{ d: 0 }, { b0: -1 }, { b0: 1.5 }, { p0: NaN }, { s: Infinity }, { st: 'gone' }, { st: undefined }]) {
    assert.deepEqual(trendlinesOf(withLine(badLine)).lines, [], JSON.stringify(badLine));
  }
  const odd = trendlinesOf(withLine({ touches: [1, -2, 2.5, 'x', 3], brk: -1, rt: 1.5, live: 'buy', sure: 'yes', main: undefined })).lines[0];
  assert.deepEqual(odd.touches, [1, 3]);
  assert.deepEqual([odd.brk, odd.rt, odd.live, odd.sure, odd.main], [null, null, null, false, true]);
});

test('without trendlines the picture is what it always was, call for call: key missing, undefined, null, not whole, no lines, or the lines of another candle', () => {
  for (const aspect of SHAPES) {
    for (const live of [true, false]) {
      for (const level of [undefined, LEVEL]) {
        const base = render(model({ live, level }), aspect).c.calls;
        for (const tl of [undefined, null, { t: 1 }, { ...READING, lines: [] }, { ...READING, t: READING.t - M5 }]) {
          assert.deepEqual(render(model({ tl, live, level }), aspect).c.calls, base, `${aspect.toFixed(2)} ${live} ${JSON.stringify(tl)?.slice(0, 40)}`);
        }
      }
    }
  }
});

test('with trendlines their calls are only added, in two runs: the lines after the key level, the marks after them and before the CHoCH / BOS lines and words, all of it under the candles', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const without = render(model({ level }), aspect).c.calls;
      const { c } = render(model({ tl: READING, level }), aspect);
      const runs = inserted(c.calls, without);
      assert.equal(runs.length, 2, `${aspect.toFixed(2)}: the lines and the marks`);
      const [back, front] = runs;
      const firstCandle = without.findIndex(candleRect);
      assert.ok(back.at <= front.at && front.at < firstCandle, 'the lines, then the marks, then the candles');
      if (level) {
        const levelLine = without.findIndex(([n, color]) => n === 'stroke' && /180,\s*140,\s*255/.test(color));
        assert.ok(levelLine >= 0 && levelLine < back.at, 'after the key level line');
      }
      const words = without.findIndex(([n, s]) => n === 'fillText' && /CHoCH|BOS/.test(s));
      assert.ok(words < 0 || front.at <= words, 'under the CHoCH / BOS words');
      const structure = without.findIndex(([n, color], k) => n === 'stroke' && k >= back.at && [COLORS.bull, COLORS.bear].includes(color));
      assert.ok(structure < 0 || front.at <= structure, 'under the CHoCH / BOS lines');
      // no text, the same layout
      assert.ok(![...back.calls, ...front.calls].some(([n]) => n === 'fillText'), 'no text at all');
      // every run closes what it opens
      for (const r of runs) {
        assert.equal(r.calls[0][0], 'save');
        assert.equal(r.calls.at(-1)[0], 'restore');
        assert.ok(r.calls.some(([n]) => n === 'setLineDash'), 'the dash is set, never left to chance');
      }
    }
  }
});

test('the lines are clipped to the candles\' area: the whole width, down to the chart\'s bottom, never the top line', () => {
  for (const aspect of SHAPES) {
    for (const level of [undefined, LEVEL]) {
      const without = render(model({ level }), aspect).c.calls;
      const { c, L } = render(model({ tl: READING, level }), aspect);
      const [back] = inserted(c.calls, without);
      const A = areaOf(L);
      const [s, b, rect, clip] = back.calls;
      assert.deepEqual([s[0], b[0], rect[0], clip[0]], ['save', 'beginPath', 'rect', 'clip']);
      const [, x, y, w, h] = rect;
      assert.ok(Math.abs(x - A.x) < 1e-6 && Math.abs(y - A.y) < 1e-6, `${aspect.toFixed(2)}: from the candles' top left`);
      assert.ok(Math.abs(x + w - (A.x + A.w)) < 1e-6, 'up to the right edge, with a level or without');
      assert.ok(Math.abs(h - A.h) < 1e-6, 'down to the chart\'s bottom');
    }
  }
});

test('every mark is on a candle inside the candles\' area: one dot a touch, none off the left edge', () => {
  for (const aspect of SHAPES) {
    const without = render(model(), aspect).c.calls;
    const { c, L } = render(model({ tl: READING }), aspect);
    const [, front] = inserted(c.calls, without);
    const A = areaOf(L);
    const arcs = front.calls.filter(([n]) => n === 'arc');
    for (const [, x, y] of arcs) assert.ok(x >= A.x && x <= A.x + A.w && y >= A.y && y <= A.y + A.h, `${aspect.toFixed(2)}: (${x}, ${y})`);
    // the candles shown: the touches inside them get a dot each
    const count = Math.min(61, Math.floor(A.w / Math.max(5, 0.4 * L.line))); // the candles drawn, the running one last
    const visible = READING.lines[0].touches.filter((b) => b <= count - 2).length;
    assert.equal(arcs.length, visible, `${aspect.toFixed(2)}: ${visible} touches on the chart`);
  }
});

test('the trendlines\' own colour: aqua, which no other layer has; each state is told by more than the colour', () => {
  const others = [...Object.values(COLORS), ...Object.values(TREND_COLORS), ...Object.values(LEVEL_COLORS)].map((x) => String(x).toLowerCase());
  assert.ok(!others.includes(TL_COLORS.line.toLowerCase()));
  assert.ok(!others.includes(TL_COLORS.dim.toLowerCase()));
  const without = render(model()).c.calls;
  const lineStrokes = (o) => {
    const { c } = render(model({ tl: withLine(o) }));
    const [back] = inserted(c.calls, without);
    const out = [];
    let dash = [], width = 0;
    for (const [n, ...a] of back.calls) {
      if (n === 'setLineDash') dash = a;
      if (n === 'stroke' && isTrend(a[0])) { [, width] = a; out.push({ color: a[0], width, dash: dash.join(',') }); }
    }
    return out;
  };
  const forming = lineStrokes({ st: 'forming', touches: [35, 29] }), active = lineStrokes({ st: 'active' }), strong = lineStrokes({ st: 'strong' });
  assert.equal(forming.length, 1);
  assert.notEqual(forming[0].dash, '', 'FORMING: dashed');
  assert.equal(active.at(-1).dash, '', 'ACTIVE: solid');
  assert.equal(strong.length, 2, 'STRONG: a glow under the line');
  assert.ok(strong.at(-1).width > active.at(-1).width && active.at(-1).width > forming[0].width, 'heavier as it holds more');
  // broken: solid and faded up to its break, then dotted grey beyond; retested: dashed aqua beyond
  const broken = lineStrokes({ st: 'broken', brk: 4, sure: true }), retest = lineStrokes({ st: 'retest', brk: 4, sure: true, rt: 1 });
  assert.equal(broken.length, 2);
  assert.equal(broken[0].dash, '');
  assert.notEqual(broken[1].dash, '');
  assert.match(broken[1].color, /^rgba\(127,158,155,/, 'grey beyond the break');
  assert.match(retest[1].color, /^rgba\(62,224,207,/, 'aqua again once retested');
  assert.notEqual(retest[1].dash, broken[1].dash);
  assert.ok(Number(/,([\d.]+)\)$/.exec(broken[0].color)[1]) < Number(/,([\d.]+)\)$/.exec(active.at(-1).color)[1]), 'faded once broken');
  for (const st of Object.keys(TL_STYLE)) assert.ok(TL_STYLE[st].w > 0 && TL_STYLE[st].a > 0 && TL_STYLE[st].a <= 1);
});

test('the marks: a filled diamond once a break is real (hollow while it may fail), a hollow grey one where a break failed, a ring at a retest, the running candle\'s developing marks', () => {
  const without = render(model()).c.calls;
  const front = (o) => inserted(render(model({ tl: withLine(o) })).c.calls, without)[1].calls;
  const diamonds = (calls) => {
    const out = [];
    for (let k = 0; k < calls.length; k++) {
      if (calls[k][0] !== 'beginPath' || calls[k + 1]?.[0] !== 'moveTo' || calls[k + 5]?.[0] !== 'closePath') continue;
      const fill = calls.slice(k, k + 10).find(([n]) => n === 'fill'), stroke = calls.slice(k, k + 10).find(([n]) => n === 'stroke');
      out.push({ hollow: fill[1] === TL_COLORS.ring, color: fill[1] === TL_COLORS.ring ? stroke[1] : fill[1] });
    }
    return out;
  };
  const sure = diamonds(front({ st: 'broken', brk: 3, sure: true }));
  assert.deepEqual(sure, [{ hollow: false, color: TL_COLORS.bear }], 'a broken support: a filled red diamond');
  assert.deepEqual(diamonds(front({ st: 'broken', brk: 1, sure: false })), [{ hollow: true, color: TL_COLORS.bear }], 'not sure yet: hollow');
  assert.deepEqual(diamonds(front({ d: -1, st: 'broken', brk: 3, sure: true })), [{ hollow: false, color: TL_COLORS.bull }], 'a broken resistance: green');
  const failed = diamonds(front({ fails: [6] }));
  assert.equal(failed.length, 1);
  assert.ok(failed[0].hollow);
  assert.match(failed[0].color, /^rgba\(127,158,155,/, 'grey');
  const ring = front({ st: 'retest', brk: 3, sure: true, rt: 1 }).filter(([n]) => n === 'stroke');
  assert.ok(ring.some(([, color]) => color === TL_COLORS.bear), 'a ring in the break\'s colour at the retest');
  // the running candle: a ring (touching), a hollow diamond (piercing, breaking); none when nothing happens
  const plain = front({}).length;
  assert.ok(front({ live: 'touch' }).length > plain);
  assert.deepEqual(diamonds(front({ live: 'pierce' })), [{ hollow: true, color: TL_COLORS.bear }]);
  assert.deepEqual(diamonds(front({ live: 'break' })), [{ hollow: true, color: TL_COLORS.bear }], 'developing: hollow until the close');
  // a broken line beside the running ones: grey touch dots
  const side = front({ main: false }).filter(([n]) => n === 'fill').map(([, color]) => color);
  assert.ok(side.length > 0 && side.every((color) => !String(color).startsWith('rgba(62,224,207')), 'not aqua');
});

/**
 * A run's calls without the fill colour the recorder notes on a clip's rectangle: that rectangle is never filled,
 * the colour is only whatever was drawn before it (the status badge's, another one when the data is not live).
 */
const clipFree = (calls) => calls.map((x, i) => (x[0] === 'rect' && calls[i + 1]?.[0] === 'clip' ? x.slice(0, 5) : x));
test('the dimmed picture (data not live): the lines dim with it, once (the same colours: the picture\'s own opacity does it)', () => {
  for (const aspect of SHAPES) {
    const a = inserted(render(model({ tl: READING }), aspect).c.calls, render(model(), aspect).c.calls);
    const b = inserted(render(model({ tl: READING, live: false }), aspect).c.calls, render(model({ live: false }), aspect).c.calls);
    assert.deepEqual(b.map((r) => clipFree(r.calls)), a.map((r) => clipFree(r.calls)));
  }
});

test('the layout and every text are the same with and without trendlines, at every shape (no row, no word, no height)', () => {
  for (const aspect of SHAPES) {
    const a = render(model(), aspect), b = render(model({ tl: READING }), aspect);
    assert.deepEqual(b.L, a.L);
    assert.deepEqual(b.c.texts, a.c.texts);
  }
});

test('the engine\'s readings along a long leg and its break draw whole pictures at every shape (every number finite, the rules above hold)', () => {
  const add = [];
  const [L] = H.lines, a = H.atr, n = C.length, v = (i) => L.ap + L.slope * (i - L.ai);
  add.push({ t: T0 + n * M5, o: v(n) + 0.2 * a, h: v(n) + 0.3 * a, l: v(n) - 0.8 * a, c: v(n) - 0.6 * a });
  add.push({ t: T0 + (n + 1) * M5, o: v(n + 1) - 0.6 * a, h: v(n + 1) - 0.5 * a, l: v(n + 1) - 1.3 * a, c: v(n + 1) - 1.1 * a });
  add.push({ t: T0 + (n + 2) * M5, o: v(n + 2) - 0.9 * a, h: v(n + 2) - 0.1 * a, l: v(n + 2) - 1.0 * a, c: v(n + 2) - 0.5 * a });
  const all = [...C, ...add];
  for (let e = 40; e <= all.length; e++) {
    const run = { t: T0 + e * M5, o: all[e - 1].c, h: all[e - 1].c + 20, l: all[e - 1].c - 60, c: all[e - 1].c - 40 };
    const tl = trendlineReading(trendlineHistory(all.slice(0, e)), run);
    for (const aspect of [16 / 9, 1, 0.5625]) {
      const m = { ...model({ tl }), chart: chartOf(all.slice(Math.max(0, e - 60), e), run, 'M5', [], 222, null) };
      render(m, aspect);
    }
  }
});
