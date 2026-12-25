import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPip, COLORS, TREND_COLORS, LEVEL_COLORS, chartOf, smcOf, statusOf, trendOf, volOf } from '../src/ui/pipDraw.js';
import { trendlineRows, trendlineRowsOf, tlWordOf, awayOf, TL_ROW, TL_WORDS, NO_DATA } from '../src/ui/trendlineRow.js';
import { TL_COLORS } from '../src/ui/trendDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';
import { TrendFeed } from '../src/data/trendFeed.js';

/*
 * The M1 and M15 trendline rows under the volatility's row (src/ui/trendlineRow.js, called from src/ui/pipDraw.js), on a fake 2D context that
 * records every call, at every picture shape and on the dashboard. Without the model's `trendlineRows` key the picture is what it
 * always was, call for call; with it, its calls are only added, in one run of their own that gives every canvas setting back
 * (the key level's label, drawn after them, keeps off them: it alone may stand elsewhere).
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha', 'dash'];
function recorder(char = 0.62) {
  const calls = [], texts = [], stack = [], clips = [];
  const ctx = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, clips, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, now() { return STATE.map((k) => (k === 'dash' ? ctx.dash.join() : ctx[k])); },
    measureText(str) { return { width: String(str).length * char * this.size() }; },
    fillText(str, x, y) { const w = this.measureText(str).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ str: String(str), x: x0, x1: x0 + w, y, size: this.size(), font: this.font, color: this.fillStyle, a: this.globalAlpha }); calls.push(['fillText', String(str), x, y, this.fillStyle, this.font, this.globalAlpha]); } };
  ctx.save = () => { stack.push(STATE.map((k) => (k === 'dash' ? ctx.dash.slice() : ctx[k]))); calls.push(['save']); };
  ctx.restore = () => { stack.pop()?.forEach((v, i) => { ctx[STATE[i]] = v; }); calls.push(['restore']); };
  let rect = null; ctx.rect = (x, y, w, h) => { rect = { x0: x, x1: x + w, y0: y, y1: y + h }; calls.push(['rect', x, y, w, h, ctx.fillStyle]); }; ctx.clip = () => { clips.push(rect); calls.push(['clip']); };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); calls.push(['setLineDash', ...a]); };
  for (const n of ['closePath', 'setTransform', 'beginPath', 'arc', 'moveTo', 'lineTo', 'arcTo', 'strokeText']) ctx[n] = (...a) => { calls.push([n, ...a]); };
  for (const n of ['fillRect']) ctx[n] = (...a) => { calls.push([n, ...a, ctx.fillStyle]); };
  ctx.fill = () => { calls.push(['fill', ...ctx.now()]); }; ctx.stroke = () => { calls.push(['stroke', ...ctx.now()]); };
  return ctx;
}
const M5 = 300_000, DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8')), bar = ([t, o, h, l, c]) => ({ t, o, h, l, c });
const C = DATA.M5.slice(-700).map(bar), done = C.slice(0, -1), run = C.at(-1), NOW = run.t + 120_000;
const finished = (id, ms) => DATA[id].map(bar).filter((b) => b.t + ms <= NOW).slice(-999);
const { rows: TREND, adx: ADX } = new TrendFeed({ structures: { state: { M1: { candles: finished('M1', 60_000) }, M15: { candles: finished('M15', 900_000) } } } }).value({ now: NOW, m5: { history: done, running: run } });
const model = ({ tl, live = true, adx = true, board = false, level } = {}) => {
  const recent = board ? done : done.slice(-60);
  const m = { live, status: statusOf({ connection: 'live', session: true, synced: true, stale: !live }), chart: chartOf(recent, run, 'M5', [], 180, null), smc: smcOf(null), trend: trendOf(TREND), vol: volOf(null) };
  if (adx) m.adx = { ...ADX, rows: ADX.rows.slice(-recent.length) };
  if (level !== undefined) m.level = level;
  if (tl !== undefined) m.trendlineRows = tl;
  return m;
};
const LEVEL = { price: run.c * 1.001, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 48 };
const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
function render(m, aspect = 16 / 9, view) {
  const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: 60, base: height, view });
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|Infinity|null|\[object/);
  for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  assert.equal(c.stack.length, 0);
  return { c, L, width };
}
/** The calls `a` has beyond `b`: one run at one place, or it fails. */
function added(a, b) {
  const A = a.map((x) => JSON.stringify(x)), B = b.map((x) => JSON.stringify(x)), n = A.length - B.length; let i = 0; while (i < B.length && A[i] === B[i]) i++;
  // (the run may begin with calls like those right after it: any place where the rest agrees will do)
  for (; i >= 0; i--) if (B.slice(i).every((x, k) => x === A[i + n + k])) return a.slice(i, i + n);
  return assert.fail('more than one run of calls differs');
}
const line = (o = {}) => ({ d: 1, st: 'active', n: 3, x: 0.8, live: null, sure: o.st === 'retest', fails: 0, ...o });
const rows = (a, b = []) => ({ M1: a && { lines: a }, M15: b && { lines: b } });
/** Every state a line can be in, the numbers aside. */
const KINDS = [1, -1].flatMap((d) => [0, 1, 2].flatMap((fails) => [
  ...['forming', 'active', 'strong'].flatMap((st) => [null, 'touch', 'pierce', 'break'].map((live) => line({ d, st, live, fails, n: { forming: 2, active: 3, strong: 5 }[st] }))),
  ...[[false, 'broken'], [true, 'broken'], [true, 'retest']].flatMap(([sure, st]) => [null, 'retest'].map((live) => line({ d, st, sure, live, fails }))),
]));

/** A picture's calls cut at the key level's label: before it, the label's own ([] without one), after it. */
function cutAtLabel(calls) {
  const fill = calls.findIndex((x) => x[0] === 'fill' && x[2] === LEVEL_COLORS.tab);
  if (fill < 0) return [calls, [], []];
  let from = calls.slice(0, fill).findLastIndex(([n]) => n === 'beginPath');
  if (calls[from - 1][0] === 'fillRect' && calls[from - 1][5] === LEVEL_COLORS.line) from--; // (its stem, where it stands under the rows)
  const to = calls.findIndex((x, i) => i > fill && x[0] === 'fillText' && / ATR$/.test(x[1])) + 1;
  assert.ok(from >= 0 && to > fill, 'the label from its plate to its distance');
  return [calls.slice(0, from), calls.slice(from, to), calls.slice(to)];
}

test('without the key the picture is what it always was, call for call; with it, its calls are only added, in one run (the key level\'s label says the same, clear of them): every shape, live and frozen, with and without the ADX lines, on the dashboard', () => {
  for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }], [1, { offset: 40, slot: 12 }]]) for (const live of [true, false]) for (const adx of [true, false]) for (const level of [undefined, LEVEL]) {
    const o = { live, adx, level, board: Boolean(view) }, base = render(model(o), aspect, view).c.calls;
    for (const tl of [null, 'x', 5]) assert.deepEqual(render(model({ ...o, tl }), aspect, view).c.calls, base);
    for (const tl of [rows([line(), line({ d: -1, st: 'broken', sure: true })], [line({ st: 'retest', live: 'retest' })]), rows([], null), {}]) {
      const { c } = render(model({ ...o, tl }), aspect, view), [now, label, end] = cutAtLabel(c.calls), [was, label0, end0] = cutAtLabel(base), run1 = added(now, was);
      assert.deepEqual(end, end0, 'what is drawn after the label');
      const says = (x) => x.filter(([n]) => n === 'fillText').map(([, s, , , color, font]) => [s, color, font]);
      assert.equal(label.length > 0, level !== undefined && (!view || label0.length > 0)); assert.deepEqual(says(label), says(label0), 'the label: the same words');
      assert.deepEqual(run1.filter(([n]) => n === 'save').length, run1.filter(([n]) => n === 'restore').length);
      assert.deepEqual(run1.filter(([n]) => n === 'fillText').map(([, s]) => s).filter((s) => s === 'M1' || s === 'M15'), ['M1', 'M15']);
    }
  }
});

test('right under the volatility\'s row, M1 then M15, from the same left edge, in the smallest letters: size, weight, rim, colour of the labels; every shape', () => {
  for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }]]) {
    const { c, L } = render(model({ tl: rows([line()], [line({ d: -1 })]), board: Boolean(view) }), aspect, view), vol = c.texts.find((t) => t.str === 'VOL');
    const [m1, m15] = ['M1', 'M15'].map((s) => c.texts.find((t) => t.str === s && t.x === vol.x && t.y > vol.y && t.y < vol.y + L.line)), w = c.texts.find((t) => t.str === 'ACTIVE');
    for (const t of [m15, w]) assert.equal(t.font, m1.font);
    assert.match(m1.font, /^800 /); assert.equal(m1.color, TREND_COLORS.label); assert.equal(m15.color, m1.color); assert.ok(Math.abs(m1.size - TL_ROW.size * L.line) < 0.06);
    assert.ok(Math.abs(vol.y - L.chart.y - TL_ROW.y * L.line) < 1e-6, 'the volatility in the first row');
    assert.ok(Math.abs(m1.y - vol.y - TL_ROW.pitch * L.line) < 1e-6 && Math.abs(m15.y - m1.y - TL_ROW.pitch * L.line) < 1e-6);
  }
});

test('the labels never move: whatever the lines are, none, not known, with or without the ADX lines', () => {
  for (const aspect of SHAPES) {
    const at = [rows([]), rows(null, null), rows([line(), line({ d: -1, x: -12.4 }), line({ st: 'broken' })], null), rows([line({ live: 'pierce' })], [line()])].flatMap((tl) => [true, false].map((adx) => {
      const { c, L } = render(model({ tl, adx }), aspect); return JSON.stringify(['M1', 'M15'].map((s) => c.texts.find((t) => t.str === s && t.x === L.chart.x && t.y < L.chart.y + 1.2 * L.line)).map((t) => [t.x, t.y, t.size]));
    }));
    assert.equal(new Set(at).size, 1);
  }
});

const G = (c, o = {}) => ({ area: { x: 40, y: 100, w: 900, h: 500 }, right: 860, line: 79, colors: { ...TREND_COLORS, bg: COLORS.bg }, measure: (cc, s, size) => { cc.font = `800 ${size}px x`; return cc.measureText(s).width; },
  text: (cc, s, x, y, size, color) => { cc.font = `800 ${size}px x`; cc.textAlign = 'left'; cc.fillStyle = color; cc.fillText(s, x, y); return cc.measureText(s).width; }, ...o });
const drawn = (tl, o, char) => { const c = recorder(char); trendlineRows(c, trendlineRowsOf(tl), G(c, o)); return c; };
const said = (tl) => drawn(tl).texts.map((t) => t.str);

test('the words: every state its own, "?" only for what the running candle says; touches, distance; no line is a dash, not known says so', () => {
  assert.deepEqual(said(rows([line({ st: 'strong', n: 5, x: 1.2 })], [line({ d: -1, st: 'forming', n: 2, x: -0.4 })])), ['M1', 'STRONG', '5', '+1.2', 'M15', 'FORMING', '2', '−0.4']);
  assert.deepEqual(said(rows([], null)), ['M1', 'M15', NO_DATA]); assert.deepEqual(said({}), ['M1', NO_DATA, 'M15', NO_DATA]);
  const word = (o) => tlWordOf(line(o));
  assert.deepEqual([{ st: 'broken' }, { st: 'broken', sure: true }, { st: 'retest' }, { st: 'broken', sure: true, live: 'retest' }, { live: 'touch' }, { live: 'pierce' }, { live: 'break' }].map(word), ['BREAK', 'BROKEN', 'RETEST', 'RETEST?', 'TOUCH?', 'PIERCE?', 'BREAK?']);
  for (const L of KINDS) assert.equal(tlWordOf(L).endsWith('?'), L.live !== null);
  assert.deepEqual([0, 0.04, -0.04, 0.1, -0.3, 18.3, -7].map(awayOf), ['0.0', '0.0', '0.0', '+0.1', '−0.3', '+18.3', '−7.0']);
  assert.deepEqual(Object.keys(TL_WORDS), ['forming', 'active', 'strong', 'mayFail', 'broken', 'retest', 'live']);
});

test('no two states look alike: not in their calls, and not without any colour', () => {
  const grey = (calls) => calls.map((x) => x.map((v) => (typeof v === 'string' && /^#|^rgba/.test(v) ? { [TL_COLORS.ring]: 'dark' }[v] ?? 'light' : v)));
  for (const f of [(x) => x, grey]) {
    const seen = new Map();
    for (const tl of [...KINDS.map((L) => rows([L])), rows([]), rows(null)]) { const key = JSON.stringify(f(drawn(tl).calls)); assert.ok(!seen.has(key), `${JSON.stringify(tl)} looks like ${seen.get(key)}`); seen.set(key, JSON.stringify(tl)); }
    assert.equal(seen.size, KINDS.length + 2);
  }
});

test('the running candle moves nothing: its word comes and goes in the room kept for it, the numbers and the next line stay', () => {
  for (const L of KINDS.filter((k) => k.live)) {
    const next = line({ d: -1, st: 'strong', n: 4, x: -2 }), xs = (q) => drawn(rows([q, next])).texts.slice(2).map((t) => t.x);
    assert.deepEqual(xs(L), xs({ ...L, live: null }), JSON.stringify(L));
  }
});

test('never in the price column: three lines at their widest, every room, letters of any width; what goes first is the least; and nothing is drawn beyond the clip', () => {
  const big = KINDS.map((L) => ({ ...L, fails: 2, x: -18.3 * L.d }));
  for (const room of [44, 38.8, 35, 33.7]) for (let i = 0; i < big.length; i += 3) for (let j = i; j < big.length; j += 5) {
    const s = 0.3 * 79, right = 40 + room * s, c = drawn(rows([big[i], big[j], big[(i + j) % big.length]], [big[j], big[i]]), { right }, 0.56);
    assert.equal(c.clips.length, 1); assert.equal(c.clips[0].x1, Math.floor(right));
    for (const t of c.texts) assert.ok(t.x >= 40 && t.x1 <= right, `${room}: "${t.str}" ends at ${t.x1} of ${right}`);
  }
  const all = [line({ st: 'strong', n: 5, fails: 2, x: -0.5, live: 'pierce' }), line({ d: -1, st: 'strong', n: 4, fails: 2, x: -1 }), line({ st: 'broken', sure: true, n: 3, fails: 2, x: -8.1 })];
  const at = (n) => said(rows(all)).length && drawn(rows(all), { right: 40 + n }).texts.map((t) => t.str).join(' ');
  const wide = at(2000), steps = new Set(); for (let n = 2000; n > 780; n -= 5) steps.add(at(n)); assert.equal([...steps][0], wide); assert.match(wide, /BROKEN 3 −8\.1/);
  for (const t of steps) { assert.match(t, /PIERCE\?.*−0\.5.*STRONG.*−1\.0.*BROKEN.*−8\.1/, 'the words and the distances always stay'); }
  assert.ok([...steps].some((t) => /BROKEN −8\.1/.test(t) && /PIERCE\? 5/.test(t)), 'the broken line\'s touches go before a standing line\'s');
});

test('every canvas setting is given back, and the picture frozen dims the rows with it', () => {
  for (const L of KINDS) { const c = recorder(); Object.assign(c, { strokeStyle: '#123456', lineWidth: 7, lineCap: 'square', lineJoin: 'bevel', globalAlpha: 0.4, dash: [3, 1], fillStyle: '#abcdef' }); const was = c.now(); trendlineRows(c, trendlineRowsOf(rows([L], null)), G(c)); assert.deepEqual(c.now(), was); for (const t of c.texts) assert.equal(t.a, 0.4); }
  const a = (live) => render(model({ tl: rows([line({ st: 'strong' })]), live })).c.texts.filter((t) => ['STRONG', 'VOL'].includes(t.str)).map((t) => t.a), frozen = a(false);
  assert.equal(frozen[0], frozen[1]); assert.ok(frozen[1] < 1); assert.deepEqual(a(true), [1, 1]);
});

test('whole values only: anything else is left out, never guessed', () => {
  assert.equal(trendlineRowsOf(null), null); assert.equal(trendlineRowsOf(3), null); assert.deepEqual(trendlineRowsOf({ M1: { lines: 'x' } }), { M1: null, M15: null });
  for (const o of [{ d: 0 }, { st: 'gone' }, { n: 1.5 }, { n: -1 }, { x: NaN }, { x: undefined }]) assert.deepEqual(trendlineRowsOf(rows([line(o)])).M1.lines, []);
  const one = (o) => trendlineRowsOf(rows([line(o)])).M1.lines[0];
  assert.equal(one({ live: 'buy' }).live, null); assert.equal(one({ live: 'retest' }).live, null, 'a standing line has no retest'); assert.equal(one({ st: 'broken', live: 'touch' }).live, null);
  assert.equal(one({ st: 'retest', sure: false }).sure, true); assert.equal(one({ sure: true }).sure, false); assert.equal(one({ fails: 'x' }).fails, 0);
  assert.equal(trendlineRowsOf(rows([line(), line(), line(), line()])).M1.lines.length, 3);
});

test('only a description: no advice, no score, no chance; short English words, and no sign from the phone\'s font', () => {
  for (const L of KINDS) for (const s of said(rows([L], null))) { assert.match(s, /^[A-Z0-9 ?+−.]+$/); assert.doesNotMatch(s, /BUY|SELL|LONG|SHORT|HOLD|%/); }
});
