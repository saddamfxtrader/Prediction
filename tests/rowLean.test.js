import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEAN, lineVoice, trendlineLean, rangeLean } from '../src/analyzers/rowLean.js';
import { SCORE } from '../src/analyzers/structureScore.js';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../src/analyzers/structure.js';
import { rangeStructure } from '../src/analyzers/range.js';
import { RowLeanFeed, rangeBox } from '../src/data/rowLeanFeed.js';
import { RangeRowFeed } from '../src/data/rangeRowFeed.js';
import { TrendlineRowFeed } from '../src/data/trendlineRowFeed.js';
import { rowLeanOf, LIT } from '../src/ui/rowLeanDraw.js';
import { TL_ROW } from '../src/ui/trendlineRow.js';
import { TL_COLORS } from '../src/ui/trendDraw.js';
import { drawPip, chartOf, smcOf, statusOf, volOf, TREND_COLORS } from '../src/ui/pipDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * Which way each of the four rows at the chart's top left leans (src/analyzers/rowLean.js, src/data/rowLeanFeed.js, src/ui/rowLeanDraw.js):
 * the number by hand from the row's own words, both sides alike, on real BTC/USDT candles (mockups/trendlines/data) the range's box and the
 * close it is read from, and the picture: right before each M1 / M15, nothing else changed, and without the key the picture as ever.
 */
const line = (o = {}) => ({ d: 1, st: 'active', n: 3, x: 0.8, live: null, sure: false, fails: 0, ...o }), lines = (...l) => ({ lines: l });
const flip = (L) => ({ ...L, d: -L.d }), STATES = ['forming', 'active', 'strong', 'broken', 'retest'];

test('a trendline row: a line that stands speaks for its own side, a broken one for the other, and how loud by its state; the numbers are the Structure Score\'s own', () => {
  assert.deepEqual([LEAN.SIGN, LEAN.PROVED, LEAN.HALF, LEAN.K], [SCORE.rho.choch, SCORE.life.M.RETEST_HELD, SCORE.d.half.E, SCORE.K / SCORE.weight.most]);
  for (const [o, up] of [[{ st: 'forming' }, 69], [{}, 75], [{ st: 'strong' }, 78], [{ live: 'touch' }, 75], [{ live: 'pierce' }, 69], [{ st: 'strong', live: 'break' }, 31],
    [{ st: 'broken' }, 31], [{ st: 'broken', sure: true }, 25], [{ st: 'broken', sure: true, live: 'retest' }, 25], [{ st: 'retest', sure: true }, 22]]) {
    assert.equal(trendlineLean(lines(line(o))), up, JSON.stringify(o)); assert.equal(trendlineLean(lines(line({ ...o, d: -1 }))), 100 - up, `the same down: ${JSON.stringify(o)}`);
  }
  assert.equal(trendlineLean(lines(line(), line({ d: -1 }))), 50); assert.equal(trendlineLean(lines(line({ st: 'strong' }), line({ d: -1, st: 'forming' }))), 61); // (1.25 + 0.5) ÷ (1.85 + 1)
  assert.equal(trendlineLean(lines(line({ st: 'strong' }), line({ d: -1, st: 'broken', sure: true }))), 85); // (2.25 + 0.5) ÷ 3.25
  for (const none of [null, undefined, {}, lines()]) assert.equal(trendlineLean(none), null);
  // every row there can be: whole, never 0 or 100, both sides alike, and one line more for a side never leans it the other way
  const all = [1, -1].flatMap((d) => STATES.flatMap((st) => (['broken', 'retest'].includes(st) ? [null, 'retest'] : [null, 'touch', 'pierce', 'break']).flatMap((live) => [true, false].map((sure) => line({ d, st, live, sure })))));
  for (const a of all) for (const b of all) { const v = trendlineLean(lines(a, b)); assert.ok(Number.isInteger(v) && v >= 10 && v <= 90); assert.equal(trendlineLean(lines(flip(a), flip(b))), 100 - v); assert.equal(trendlineLean(lines(b, a)), v);
    const one = trendlineLean(lines(a)); if (lineVoice(b) > 0) assert.ok(v >= one); else assert.ok(v <= one); }
});

test('a range row: by where price stands in its box, ever softer after the breakout; a breakout that came back is not told as one', () => {
  const box = { hi: 110, lo: 100 }, run = { run: { n: 9 }, out: { d: -1, k: 30, failed: false }, live: 0 }, out = (k, o = {}) => ({ run: null, out: { d: 1, k, failed: false, ...o }, live: 0 });
  for (const [price, up] of [[110, 75], [140, 75], [105, 50], [107.5, 67], [106, 58], [100, 25], [60, 25], [102.5, 33]]) assert.equal(rangeLean(run, box, price), up, `it runs, price ${price}`);
  assert.equal(rangeLean({ ...run, live: 1 }, box, 103), 75); assert.equal(rangeLean({ ...run, live: -1 }, box, 108), 25); // (BREAK?: as if it had closed there)
  for (const [k, up] of [[0, 75], [5, 74], [30, 67], [60, 60], [99, 55], [400, 50]]) assert.equal(rangeLean(out(k), box, 112), up, `${k} candles after, still over it`);
  assert.equal(rangeLean(out(3), box, 105), 50, 'back in the middle'); assert.equal(rangeLean(out(0), box, 90), 25, 'through the other side'); assert.equal(rangeLean(out(0, { failed: true }), box, 101), 28); // (0.8 down: 1.3 ÷ 1.8)
  for (let p = 90; p <= 120; p += 0.25) for (const r of [run, out(0), out(12)]) { const v = rangeLean(r, box, p); assert.ok(Number.isInteger(v) && v >= 25 && v <= 75); assert.equal(rangeLean(r, box, 210 - p), 100 - v, `both sides alike, ${p}`); assert.ok(rangeLean(r, box, p + 0.25) >= v); }
  for (const bad of [[null, box, 105], [{ run: null, out: null, live: 0 }, box, 105], [run, null, 105], [run, { hi: 5, lo: 5 }, 5], [run, box, NaN], [run, box, undefined]]) assert.equal(rangeLean(...bad), null);
});

const DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8')), MS = { M1: 60_000, M15: 900_000 }, IDS = ['M1', 'M15'];
const C = Object.fromEntries(['M1', 'M5', 'M15'].map((id) => [id, DATA[id].map(([t, o, h, l, c]) => ({ t, o, h, l, c }))])), END = C.M15.at(-1).t;
const finished = (id, now) => { const end = Math.floor((now - C[id][0].t) / MS[id]); return C[id].slice(Math.max(0, end - 999), end); };
const world = (now) => { const structures = { state: Object.fromEntries(IDS.map((id) => [id, { candles: finished(id, now) }])) }, ranges = new RangeRowFeed({ structures }); return { structures, ranges, rows: { trendlineRows: new TrendlineRowFeed({ structures }).value({ now }), rangeRows: ranges.value({ now }) } }; };
const TIMES = Array.from({ length: 120 }, (_, i) => END - 40_000 - i * 83 * 60_000);

test('on real candles: the box is the range\'s the row tells of, dropped by a CHoCH or not; the close is M1\'s last; the same after a reload', () => {
  const seen = new Set();
  for (const now of TIMES) {
    const w = world(now), v = new RowLeanFeed(w).value(w.rows); assert.deepEqual(new RowLeanFeed(w).value(w.rows), v);
    for (const id of IDS) {
      const list = finished(id, now), row = w.rows.rangeRows[id], times = (strength) => fractalStructure(list, { strength }).chochs, cuts = { external: times(EXTERNAL_PIVOT), internal: times(INTERNAL_PIVOT) }, box = rangeBox(list, cuts);
      // the box by hand: of the range that runs, or of the one that broke at the row's own breakout candle, told from the candles up to it
      const at = row.run ? list.length : list.length - row.out.k, upTo = list.slice(0, at), before = (l) => (row.run ? l : l.filter((t) => t < upTo.at(-1).t)), r = rangeStructure(upTo, { external: before(cuts.external), internal: before(cuts.internal) }).ranges.at(-1);
      assert.deepEqual(box, { hi: r.hi, lo: r.lo }); if (!row.run) assert.deepEqual(r.out, { t: upTo.at(-1).t, dir: row.out.d });
      const own = rangeStructure(list, cuts).ranges; seen.add(row.run ? 'runs' : own.some((q) => q.out?.t === upTo.at(-1).t) ? 'kept' : 'dropped');
      const price = finished('M1', now).at(-1).c; assert.equal(v.range[id], rangeLean(row, box, price)); assert.equal(v.trendline[id], trendlineLean(w.rows.trendlineRows[id]));
      if (row.out && !row.run) seen.add((v.range[id] - 50) * row.out.d > 0 ? 'its way' : 'come back');
    }
  }
  assert.deepEqual([...seen].sort(), ['come back', 'dropped', 'its way', 'kept', 'runs'], 'every kind was there');
});

test('not known stays not known: no rows, no candles, no feeds; nothing given is changed; an M15 row goes on without M1\'s candles', () => {
  const none = { trendline: { M1: null, M15: null }, range: { M1: null, M15: null } }, w = world(TIMES[3]), was = JSON.stringify(w.rows);
  for (const f of [new RowLeanFeed(), new RowLeanFeed(w)]) for (const rows of [undefined, {}, { trendlineRows: null, rangeRows: null }, { trendlineRows: { M1: null, M15: null }, rangeRows: { M1: null, M15: null } }]) assert.deepEqual(f.value(rows), none);
  assert.deepEqual(new RowLeanFeed().value(w.rows).range, none.range);
  for (const s of Object.values(w.structures.state)) { Object.freeze(s.candles); s.candles.forEach(Object.freeze); } const v = new RowLeanFeed(w).value(w.rows); assert.equal(JSON.stringify(w.rows), was);
  const alone = new RowLeanFeed({ structures: { state: { M15: w.structures.state.M15 } }, ranges: w.ranges }).value(w.rows); assert.ok(Number.isInteger(alone.range.M15)); assert.deepEqual(alone.trendline, v.trendline);
});

/* ---- the picture ---- */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha', 'dash'];
function recorder() {
  const calls = [], texts = [], fills = [], stack = []; let path = [];
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, fills, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; },
    fillText(s, x, y) { const w = this.measureText(s).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ s: String(s), x: x0, x1: x0 + w, y, size: this.size(), color: this.fillStyle }); calls.push(['fillText', s, x, y, this.font, this.fillStyle]); },
    save() { stack.push(STATE.map((k) => (k === 'dash' ? c.dash.slice() : c[k]))); calls.push(['save']); }, restore() { stack.pop()?.forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); }, beginPath() { path = []; calls.push(['beginPath']); }, setLineDash(a) { c.dash = a.slice(); calls.push(['dash', ...a]); },
    fill() { fills.push({ color: c.fillStyle, path: path.slice() }); calls.push(['fill', c.fillStyle]); }, createLinearGradient: () => ({ addColorStop() {} }) };
  for (const n of ['moveTo', 'lineTo', 'arcTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'rect']) c[n] = (...a) => { path.push([n, ...a]); calls.push([n, ...a]); };
  for (const n of ['closePath', 'clip', 'stroke', 'setTransform', 'strokeText', 'fillRect', 'strokeRect', 'clearRect', 'translate', 'rotate', 'scale']) c[n] = (...a) => calls.push([n, ...a, c.fillStyle]);
  return c;
}
const done = C.M5.slice(-120, -1), run = C.M5.at(-1), ROWS = { trendlineRows: { M1: lines(line()), M15: lines(line({ st: 'strong' }), line({ d: -1, st: 'forming' }), line({ d: -1, st: 'broken', sure: true })) }, rangeRows: { M1: { run: { n: 6 }, out: { d: 1, k: 22, failed: false }, live: 0 }, M15: { run: null, out: { d: -1, k: 4, failed: false }, live: 0 } } };
const model = (o = {}) => ({ live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(done.slice(-60), run, 'M5', [], 180, null), smc: smcOf(null), vol: volOf(null), ...ROWS, ...o });
const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39].map((a) => [a]).concat([[1, { offset: 0 }]]);
const render = (m, [aspect, view]) => { const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: 60, base: height, view }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { c, L }; };
const V = { trendline: { M1: 75, M15: 47 }, range: { M1: null, M15: 26 } };

test('the picture: right before each M1 / M15 the leading side\'s arrow and %, the labels in one column that never moves; every shape, floating window and page', () => {
  for (const shape of SHAPES) {
    const base = render(model(), shape), { c, L } = render(model({ rowLean: V }), shape), s = TL_ROW.size * L.line, at = L.chart.x, pct = c.texts.filter((t) => /^\d+%$/.test(t.s) && Math.abs(t.size - s) < 1e-6 && t.x < at + 2 * s && t.y < L.chart.y + 2 * L.line);
    assert.deepEqual(pct.map((t) => [t.s, t.color]), [['75%', TL_COLORS.bull], ['53%', TREND_COLORS.na], ['74%', TL_COLORS.bear]]);
    const labels = c.texts.filter((t) => /^M15?$/.test(t.s) && Math.abs(t.size - s) < 1e-6 && t.y < L.chart.y + 2 * L.line && t.x > at), old = base.c.texts.filter((t) => /^M15?$/.test(t.s) && t.x === at && t.y < L.chart.y + 2 * L.line);
    assert.deepEqual(labels.map((t) => t.s), ['M1', 'M15', 'M1', 'M15']); assert.equal(new Set(labels.map((t) => t.x)).size, 1); labels.forEach((t, i) => assert.ok(Math.abs(t.y - old[i].y) < 1e-6, 'the rows\' own heights'));
    for (const [p, l] of [[0, 0], [1, 1], [2, 3]]) { assert.ok(Math.abs(pct[p].y - labels[l].y) < 1e-6); assert.ok(pct[p].x1 < labels[l].x && labels[l].x - pct[p].x1 < s, 'right before its label'); }
    // the arrows: up, down, a dash, down
    const arrows = c.fills.filter((f) => f.path.length && f.path.every(([, x, y]) => x >= at - 1e-6 && x <= at + s && y > L.chart.y && y < L.chart.y + 2 * L.line) && [TL_COLORS.bull, TL_COLORS.bear, TREND_COLORS.na].includes(f.color)).slice(-4);
    assert.deepEqual(arrows.map((f) => (f.path[0][0] === 'rect' ? 0 : Math.sign(f.path[1][2] - f.path[0][2]))), [1, -1, 0, -1]); assert.deepEqual(arrows.map((f) => f.color), [TL_COLORS.bull, TREND_COLORS.na, TREND_COLORS.na, TL_COLORS.bear]);
    // whatever the numbers, the labels stand still; every other word is the same one
    const other = render(model({ rowLean: { trendline: { M1: null, M15: 90 }, range: { M1: 50, M15: 10 } } }), shape).c.texts.filter((t) => /^M15?$/.test(t.s) && t.x === labels[0].x); assert.equal(other.length, 4);
    const words = (r, no) => r.texts.filter((t) => !no.includes(t)).map((t) => t.s + t.color); assert.deepEqual(words(c, pct).sort(), words(base.c, []).sort());
  }
});

test('the key level\'s label under the rows: its thin stem still goes up in the gap after the labels, never through a % or a word', () => {
  const LEVEL = { role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 48 }; let seen = 0;
  for (const shape of SHAPES) for (const k of [1.0005, 1.001, 1.002, 1.003, 1.004]) for (const rowLean of [undefined, V]) {
    const { c, L } = render(model({ level: { ...LEVEL, price: run.c * k }, ...(rowLean && { rowLean }) }), shape), s = TL_ROW.size * L.line, labels = c.texts.filter((t) => t.s === 'M15' && Math.abs(t.size - s) < 1e-6 && t.y < L.chart.y + 2 * L.line), rows = c.texts.filter((t) => Math.abs(t.size - s) < 0.2 * s && t.y > L.chart.y + 0.4 * L.line && t.y < L.chart.y + 1.7 * L.line);
    for (const [, x, y, w, h] of c.calls.filter(([n, , y, w, h]) => n === 'fillRect' && w > 0 && w < 0.05 * L.line && h > 0.3 * L.line && y > L.chart.y && y < L.chart.y + 1.6 * L.line)) { seen++; assert.ok(x >= labels[0].x1 && x + w <= labels[0].x1 + 0.42 * s, 'in the gap'); for (const t of rows) assert.ok(t.x1 <= x || t.x >= x + w || t.y < y || t.y > y + h, t.s); }
  }
  assert.ok(seen > 10, `${seen} stems`);
});

test('green or red from LIT % on, grey under it; without the key, or with one that is no answer, the picture is what it always was, call for call', () => {
  for (const [up, str, color] of [[LIT, `${LIT}%`, TL_COLORS.bull], [LIT - 1, `${LIT - 1}%`, TREND_COLORS.na], [50, '50%', TREND_COLORS.na], [101 - LIT, `${LIT - 1}%`, TREND_COLORS.na], [100 - LIT, `${LIT}%`, TL_COLORS.bear]]) {
    const { c, L } = render(model({ rowLean: { trendline: { M1: up, M15: null }, range: {} } }), [16 / 9]), t = c.texts.find((q) => /^\d+%$/.test(q.s) && q.x < L.chart.x + 2 * TL_ROW.size * L.line && q.y < L.chart.y + L.line); assert.deepEqual([t.s, t.color], [str, color]);
  }
  for (const shape of SHAPES) { const base = render(model(), shape).c.calls; for (const bad of [null, undefined, 3, 'x']) assert.deepEqual(render(model({ rowLean: bad }), shape).c.calls, base); }
  // (rows not there: nothing is said of them)
  const bare = render(model({ trendlineRows: null, rangeRows: null }), [1]).c, said = render(model({ trendlineRows: null, rangeRows: null, rowLean: V }), [1]).c; assert.deepEqual(said.texts, bare.texts); assert.equal(said.fills.length, bare.fills.length);
  assert.deepEqual(rowLeanOf({ trendline: { M1: 101, M15: -1 }, range: { M1: 50.5, M15: '60' } }), { trendline: { M1: null, M15: null }, range: { M1: null, M15: null } }); assert.deepEqual(rowLeanOf({}), rowLeanOf({ range: 4 })); assert.equal(rowLeanOf(null), null);
});

test('src/main.js: of the rows of the very model that is drawn; the files ask for nothing, know no clock, and work offline too', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), main = file('src/main.js'), sw = file('sw.js');
  assert.match(main, /const rowLeanFeed = new RowLeanFeed\(\{ structures, ranges: rangeRowFeed \}\);/); assert.match(main, /shared\.model\.rowLean \?\?= rowLeanFeed\.value\(shared\.model\);/);
  for (const f of ['src/analyzers/rowLean.js', 'src/data/rowLeanFeed.js', 'src/ui/rowLeanDraw.js']) { assert.doesNotMatch(file(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''), /fetch|WebSocket|Date\.now|setTimeout|setInterval|XMLHttp|localStorage|Sound/); assert.ok(sw.includes(`'./${f}'`), f); }
});
