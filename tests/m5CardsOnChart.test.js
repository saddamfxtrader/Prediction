import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The two M5 cards on the chart, in the floating window and on the dashboard:
 *  - the E / I line's M5 cards (pipDraw's cardLines, src/ui/structureDraw.js): the latest CHoCH and BOS of I and E;
 *  - the trend-strength line's M5 chip (src/ui/adxDraw.js): the ADX engine's Micro, Middle and Main.
 * What must hold:
 *  (a) the chart and the M5 card always say the same: the same breaks, sides, lit / grey, the same depths in the
 *      same colours, and nothing where the card knows nothing;
 *  (b) nothing of M1 or M15 ever reaches the chart: whatever they are, the chart is the same call for call;
 *  and: the words never lie on another text, the bars never on a candle, everything moves with the candles, and a
 *  model without the new keys gives the chart it always gave.
 * On the app's own engines fed with real BTC/USDT candles (mockups/doubles/data: the app never downloads them), on a
 * fake 2D context that records every call.
 */

function recorder() {
  const calls = [], texts = [], strokes = [], fills = [], bars = [], rects = [];
  let path = [];
  const ctx = {
    font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, dash: [], calls, texts, strokes, fills, bars, rects,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(str) { return { width: String(str).length * 0.6 * this.size() }; },
    fillText(str, x, y) {
      const size = this.size(), w = String(str).length * 0.6 * size;
      const x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(str), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, color: this.fillStyle });
      calls.push({ y0: y, y1: y, say: ['fillText', String(str), x, y, this.fillStyle, this.font] });
    },
  };
  const log = (pts, ...say) => { const ys = pts.map((p) => p[1]); calls.push({ y0: Math.min(...ys), y1: Math.max(...ys), say: [...say, JSON.stringify(pts)] }); };
  for (const name of ['closePath', 'save', 'restore', 'clip', 'setTransform', 'clearRect', 'strokeText']) ctx[name] = () => {};
  ctx.fillRect = (x, y, w, h) => { bars.push({ x, y, w, h, color: ctx.fillStyle }); log([[x, y], [x + w, y + h]], 'fillRect', ctx.fillStyle); };
  ctx.beginPath = () => { path = []; };
  ctx.arc = (x, y, r) => { path.push([x - r, y - r], [x + r, y + r]); };
  ctx.moveTo = (x, y) => { path.push([x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); };
  ctx.arcTo = (x1, y1, x2, y2) => { path.push([x1, y1], [x2, y2]); };
  ctx.rect = (x, y, w, h) => { rects.push({ x, y, w, h, color: ctx.fillStyle }); path.push([x, y], [x + w, y + h]); };
  ctx.fill = () => { if (path.length) { fills.push({ color: ctx.fillStyle, ...box(path) }); log(path, 'fill', ctx.fillStyle); } };
  ctx.stroke = () => { if (path.length) { strokes.push({ color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash.slice(), ...box(path) }); log(path, 'stroke', ctx.strokeStyle, ctx.lineWidth, ctx.dash.join()); } };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); };
  return ctx;
}
const box = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });

const { drawPip, chartOf, cardLines, depthSides, structureLines, smcOf, trendOf, statusOf, volOf, COLORS, TREND_COLORS, CANDLE_BODY } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { STRUCTURE_STYLE, structureWordOf } = await import('../src/ui/structureDraw.js');
const { adxOf, adxWord, ADX_NAMES } = await import('../src/ui/adxDraw.js');
const { buildContext } = await import('../src/session/context.js');
const { shownStructure, structureOf } = await import('../src/analyzers/structure.js');
const { trendStrength, TREND_BANDS } = await import('../src/analyzers/trend.js');
const { TrendFeed, TREND_TIMEFRAMES, TREND_CANDLES } = await import('../src/data/trendFeed.js');
const { trendlineHistory, trendlineReading } = await import('../src/analyzers/trendlines.js');
const { doubleHistory, doubleReading } = await import('../src/analyzers/doubles.js');

const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const M5 = 300_000, e = 1e-6;
const DATA = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8'));
const bar = ([t, o, h, l, c, v]) => ({ t, o, h, l, c, v });
const REAL = { M1: DATA.M1.map(bar), M5: DATA.M5.map(bar), M15: DATA.M15.map(bar) };
const MS = { M1: 60_000, M5, M15: 900_000 };
/** The newest `keep` candles of tf finished by `now`. */
const finished = (tf, now, keep) => { const all = REAL[tf]; let n = all.length; while (n && all[n - 1].t + MS[tf] > now) n--; return all.slice(Math.max(0, n - keep), n); };

/** A real moment, as src/main.js pipModel() makes it: T the running candle's open time (3 minutes in). Kept, the engines run once. */
const kept = new Map();
function moment(T) {
  if (kept.has(T)) return kept.get(T);
  const done = finished('M5', T, 999), ctx = buildContext({ openTime: T, candles: done }), last = ctx.last ? { ...ctx.last, ms: M5 } : null;
  const smc = { internal: shownStructure(ctx.internal, last), external: shownStructure(ctx.external, last) };
  const n = REAL.M5.find((b) => b.t === T), running = { t: T, o: n.o, h: Math.max(n.o, n.c), l: Math.min(n.o, n.c), c: n.c };
  const m1 = finished('M1', T + 180_000, 999), m15 = finished('M15', T + 180_000, 999);
  const x = {
    T, done, smc, running, ranges: ctx.range?.ranges ?? [],
    others: { M1: structureOf(m1, MS.M1), M15: structureOf(m15, MS.M15) },
    trend: { M1: trendStrength(m1.slice(-TREND_CANDLES)), M5: trendStrength(done.slice(-TREND_CANDLES)), M15: trendStrength(m15.slice(-TREND_CANDLES)) },
    trendlines: trendlineReading(trendlineHistory(done), running), doubles: doubleReading(doubleHistory(done), running),
  };
  kept.set(T, x);
  return x;
}
/** Moments spread over the data's last days. */
const LAST = REAL.M5.at(-2).t;
const MOMENTS = Array.from({ length: 24 }, (_, i) => LAST - i * 97 * M5);
const NO_KEY = Symbol('no adx key');
/** The picture's model of a moment; o: what is changed in it. where: 'pip' (its newest 60 candles) or 'board' (every one). */
function model(x, { where = 'pip', smc = x.smc, others = x.others, trend = x.trend, adx = x.done.at(-1).t, bare = false } = {}) {
  const m = {
    live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), vol: volOf(null),
    chart: chartOf(where === 'pip' ? x.done.slice(-60) : x.done, x.running, 'M5', bare ? [] : x.ranges, 120, smc),
    smc: smcOf({ ...others, M5: smc }), trend: trendOf(trend),
    level: bare ? null : { price: x.running.c * 1.001, role: 'RES', tags: ['PDH', 'EQH'], str: 2, st: 'TESTING', dev: false, d: 0.8, a: 48 },
    trendlines: bare ? null : x.trendlines, doubles: bare ? null : x.doubles,
  };
  if (adx !== NO_KEY) m.adx = adx;
  return m;
}
function draw(m, view, aspect = 16 / 9, radius = 80) {
  const { width, height } = pictureSize(aspect), c = recorder();
  const L = drawPip(c, m, { width, height, radius, base: height, view });
  return { c, L, width, height };
}
const WORD = /^([EI]) (CHoCH|BOS)([▲▼])$/, DEPTH = /^(Micro|Middle|Main)([▲▼]?)$/;
const inChart = (L, t) => t.y0 >= L.chart.y - 1 && t.y1 <= L.chart.y + L.chart.h + 1;
/** What the chart says of the structure: { "E CHoCH▲": lit? }. */
const saidOf = ({ c, L }) => Object.fromEntries(c.texts.filter((t) => WORD.test(t.str)).map((t) => {
  assert.ok(inChart(L, t));
  const [, level, , arrow] = WORD.exec(t.str), side = COLORS[arrow === '▲' ? 'bull' : 'bear'];
  const same = (hex, a) => t.color === (a === 1 ? hex : rgba(hex, a));
  const S = STRUCTURE_STYLE[level];
  assert.ok(same(side, S.lit) || same(COLORS.na, S.old), `${t.str}: ${t.color}`);
  return [t.str, same(side, S.lit)];
}));
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
/** What the M5 cards of the E / I line say, from the very cells they are drawn from (smcOf): the same form. */
function cardSays(m) {
  const out = {};
  for (const { key, cells } of m.smc) {
    const cell = cells.find((x) => x.tf === 'M5');
    if (cell.choch) out[`${key} CHoCH${cell.choch > 0 ? '▲' : '▼'}`] = cell.state === 'choch';
    if (cell.bos) out[`${key} BOS${cell.bos > 0 ? '▲' : '▼'}`] = cell.state === 'bos';
  }
  return out;
}
const DEPTH_COLORS = [TREND_COLORS.bull, TREND_COLORS.bear, rgba(TREND_COLORS.na, 0.6)];
/** The chart's ADX bars, shortest first, and its words. */
function adxSaid({ c, L }) {
  const bars = c.fills.filter((f) => DEPTH_COLORS.includes(f.color) && inChart(L, f) && Math.abs(f.y1 - f.y0 - 0.1 * L.line) < 0.01).sort((a, b) => a.x1 - a.x0 - (b.x1 - b.x0));
  return { bars, words: c.texts.filter((t) => DEPTH.test(t.str)), tag: c.texts.filter((t) => t.str === 'ADX') };
}
/** The M5 chip's three little bars, left to right: drawn with M1 and M15 unknown (theirs are outlines then). */
function chipBars(x, trend) {
  const { c, L } = draw(model(x, { trend: { M1: null, M5: trend, M15: null } })), r = L.rows[1];
  return c.fills.filter((f) => DEPTH_COLORS.includes(f.color) && f.y0 >= r.y && f.y1 <= r.y + r.h && f.y1 - f.y0 < 0.16 * r.h && f.x1 - f.x0 > f.y1 - f.y0).sort((a, b) => a.x0 - b.x0);
}
/** Every depth's value of a trend with the sides asked for (1, −1, 0 or null: unknown). */
const D = (side) => (side == null ? null : side > 0 ? { bull: 70, bear: 6, agree: 0.9 } : side < 0 ? { bull: 6, bear: 70, agree: 0.9 } : { bull: 10, bear: 10, agree: 0.9 });
const sides = (micro, middle, main) => ({ micro: D(micro), middle: D(middle), main: D(main) });
/** A structure as the engine gives it, its breaks at given candles of the moment (how many back from the newest finished one). */
function struct(x, { choch, bos }) {
  const at = (k) => x.done.at(-1 - k), br = (b) => b && { dir: b.dir, price: b.price ?? at(b.back).c, from: at(b.back + (b.long ?? 6)).t, t: at(b.back).t };
  return { choch: choch?.dir ?? 0, bos: bos?.dir ?? 0, chochT: choch ? at(choch.back).t : null, bosT: bos ? at(bos.back).t : null, chochBreak: br(choch) ?? null, bosBreak: br(bos) ?? null };
}

// ---------- (a) the chart and the M5 card are the same ----------

test('the chart says of I and E exactly what the M5 cards of the E / I line say: the same breaks, sides, lit and grey; in the floating window at every shape and on the dashboard', () => {
  let words = 0, lit = 0;
  for (const T of MOMENTS) {
    const x = moment(T);
    for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 0.75, { offset: 0 }]]) {
      const m = model(x, { where }), said = saidOf(draw(m, view, aspect)), card = cardSays(m);
      assert.deepEqual(said, card, `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`);
      words += Object.keys(said).length; lit += Object.values(said).filter(Boolean).length;
    }
  }
  assert.ok(words > 600 && lit > 250, `${words} words, ${lit} lit`);
});

test('cardLines: the breaks of the value the card is made of, untouched (price, candles), at most one lit per level: the card\'s big half', () => {
  for (const T of MOMENTS) {
    const x = moment(T), lines = cardLines(x.smc);
    for (const [level, s] of [['I', x.smc.internal], ['E', x.smc.external]]) {
      const own = lines.filter((b) => b.level === level);
      for (const [kind, from] of [['CHoCH', s.chochBreak], ['BOS', s.bosBreak]]) {
        const b = own.find((q) => q.kind === kind);
        if (!from) { assert.equal(b, undefined); continue; }
        assert.deepEqual([b.dir, b.price, b.from, b.t], [from.dir, from.price, from.from, from.t]);
      }
      assert.ok(own.filter((b) => !b.old).length <= 1);
      const cell = smcOf({ M5: x.smc }).find((g) => g.key === level).cells.find((q) => q.tf === 'M5');
      assert.equal(own.find((b) => !b.old)?.kind, { choch: 'CHoCH', bos: 'BOS' }[cell.state]);
      if (cell.age != null) assert.equal(own.find((b) => !b.old).t, x.done.at(-1 - cell.age).t, 'the card\'s age is the candle the lit line ends at');
    }
    assert.deepEqual(chartOf(x.done, x.running, 'M5', [], 1, x.smc).lines, lines);
  }
  assert.deepEqual(cardLines({ internal: null, external: null }), [], 'nothing known: nothing');
  assert.deepEqual(chartOf([], null, 'M5', [], null, null).lines, []);
});

test('a new break shows on the chart in the same drawing as on the card', () => {
  const x = moment(MOMENTS[0]);
  const before = { internal: struct(x, { choch: { dir: 1, back: 12 } }), external: struct(x, { choch: { dir: -1, back: 20 }, bos: { dir: -1, back: 9 } }) };
  const after = { ...before, internal: struct(x, { choch: { dir: 1, back: 12 }, bos: { dir: 1, back: 0 } }) };
  for (const smc of [before, after]) { const m = model(x, { smc }); assert.deepEqual(saidOf(draw(m)), cardSays(m)); }
  assert.deepEqual(saidOf(draw(model(x, { smc: before }))), { 'I CHoCH▲': true, 'E CHoCH▼': false, 'E BOS▼': true });
  assert.deepEqual(saidOf(draw(model(x, { smc: after }))), { 'I CHoCH▲': false, 'I BOS▲': true, 'E CHoCH▼': false, 'E BOS▼': true });
  assert.deepEqual(saidOf(draw(model(x, { smc: { internal: null, external: null } }))), {}, 'the card knows nothing: nothing on the chart');
});

test('the ADX bars are the M5 chip\'s: for every mix of sides the same three colours, the same arrows; "ADX" over them', () => {
  const x = moment(MOMENTS[0]);
  for (const a of [1, -1, 0]) for (const b of [1, -1, 0]) for (const d of [1, -1, 0]) {
    const M = sides(a, b, d), said = adxSaid(draw(model(x, { trend: { ...x.trend, M5: M } }))), chip = chipBars(x, M);
    assert.equal(chip.length, 3);
    assert.deepEqual(said.bars.map((q) => q.color), chip.map((q) => q.color), `${a} ${b} ${d}`);
    const arrow = (s) => (s > 0 ? '▲' : s < 0 ? '▼' : '');
    assert.deepEqual(new Set(said.words.map((w) => w.str)), new Set([`Micro${arrow(a)}`, `Middle${arrow(b)}`, `Main${arrow(d)}`]));
    assert.equal(said.tag.length, 1);
  }
});

test('the ADX bars at real moments: the engine\'s own reading, in the floating window at every shape and on the dashboard', () => {
  for (const T of MOMENTS) {
    const x = moment(T), chip = chipBars(x, x.trend.M5).map((q) => q.color), lean = trendOf(x.trend).tfs[1].reading.lean;
    assert.equal(chip.length, 3);
    for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 0.75, { offset: 0 }]]) {
      const said = adxSaid(draw(model(x, { where }), view, aspect)), at = `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`;
      assert.deepEqual(said.bars.map((q) => q.color), chip, at);
      assert.deepEqual(said.words.map((w) => w.str).sort(), Object.keys(ADX_NAMES).map((key) => adxWord({ key, side: lean[key] })).sort(), at);
    }
  }
});

test('each ADX bar is as long as the candles its depth is measured on, all ending at the newest finished candle (the running one is not measured)', () => {
  const x = moment(MOMENTS[1]), { c, L } = draw(model(x, { where: 'board', bare: true }), { offset: 0 }, 1), { slot, x1 } = L.view;
  const { bars } = adxSaid({ c, L });
  assert.deepEqual([TREND_BANDS.micro[1], TREND_BANDS.middle[1], TREND_BANDS.main[1]], [4, 9, 14]);
  [4, 9, 14].forEach((n, i) => {
    assert.ok(Math.abs(bars[i].x1 - (x1 - slot)) < e, 'ends left of the running candle');
    assert.ok(Math.abs(bars[i].x1 - bars[i].x0 - n * slot) < e, `${n} candles`);
  });
  // a reading one candle old (the new one still being asked for): the bars stay at the candles it was measured on
  const old = adxSaid(draw(model(x, { where: 'board', bare: true, adx: x.done.at(-2).t }), { offset: 0 }, 1)).bars;
  old.forEach((b, i) => assert.ok(Math.abs(b.x1 - (bars[i].x1 - slot)) < e));
});

test('what the chip does not know is not on the chart: no reading, no M5 value, a depth unknown, no candle to end at', () => {
  const x = moment(MOMENTS[0]), none = (o) => { const s = adxSaid(draw(model(x, o))); assert.deepEqual([s.bars.length, s.words.length, s.tag.length], [0, 0, 0]); };
  none({ trend: { ...x.trend, M5: null } });
  none({ trend: { ...x.trend, M5: sides(null, null, 1) } }); // one depth: the chip says "––"
  none({ adx: null });
  none({ adx: x.T + M5 }); // a candle the chart does not have yet
  none({ adx: x.done[0].t - M5 });
  const two = adxSaid(draw(model(x, { trend: { ...x.trend, M5: sides(null, 1, -1) } })));
  assert.deepEqual(two.words.map((w) => w.str).sort(), ['Main▼', 'Middle▲'], 'an unknown depth is an outline on the chip, nothing on the chart');
  assert.deepEqual(depthSides(trendOf({ M5: sides(null, 1, -1) }).tfs[1]), { micro: null, middle: 1, main: -1 });
  // the trend row missing altogether
  const m = model(x); delete m.trend;
  assert.equal(adxSaid(draw(m)).bars.length, 0);
});

test('the chip\'s amber edge (Micro and Middle against Main) is on the bars, and only then', () => {
  const x = moment(MOMENTS[0]);
  const amber = (M) => { const r = draw(model(x, { bare: true, smc: null, trend: { M1: null, M5: M, M15: null } })), { bars } = adxSaid(r);
    return bars.map((b) => r.c.strokes.some((s) => s.color === TREND_COLORS.warn && Math.abs(s.x0 - b.x0) < e && Math.abs(s.x1 - b.x1) < e && Math.abs(s.y0 - b.y0) < e)); };
  const turn = sides(1, 1, -1);
  assert.equal(trendOf({ M5: turn }).tfs[1].reading.state, 'reversal');
  assert.deepEqual(amber(turn), [true, true, true]);
  assert.deepEqual(amber(sides(1, 1, 1)), [false, false, false]);
  assert.deepEqual(amber(sides(-1, 1, 1)), [false, false, false], 'a pullback has no amber edge');
});

// ---------- (b) nothing of M1 or M15 on the chart ----------

test('whatever M1 and M15 are (structure, trend strength, unknown), the chart is the same call for call: floating window and dashboard', () => {
  const chartCalls = ({ c, L }) => c.calls.filter((k) => k.y1 <= L.chart.y + L.chart.h + 0.5).map((k) => k.say.join('|'));
  let changed = 0;
  for (const T of MOMENTS.slice(0, 8)) {
    const x = moment(T), flip = (s) => s && { ...s, choch: -s.choch, bos: -s.bos, chochBreak: s.chochBreak && { ...s.chochBreak, dir: -s.chochBreak.dir }, bosBreak: s.bosBreak && { ...s.bosBreak, dir: -s.bosBreak.dir } };
    const both = (o) => o && { internal: flip(o.internal), external: flip(o.external) };
    const ways = [
      { others: { M1: null, M15: null }, trend: { M1: null, M5: x.trend.M5, M15: null } },
      { others: { M1: both(x.others.M1), M15: both(x.others.M15) }, trend: { M1: sides(1, 1, 1), M5: x.trend.M5, M15: sides(-1, -1, -1) } },
      { others: { M1: x.others.M15, M15: x.others.M1 }, trend: { M1: x.trend.M15, M5: x.trend.M5, M15: x.trend.M1 } },
      { others: { M1: { internal: null, external: null }, M15: x.others.M15 }, trend: { M1: sides(-1, -1, 1), M5: x.trend.M5, M15: sides(1, 1, -1) } },
    ];
    for (const [where, view, aspect] of [['pip', undefined, 16 / 9], ['pip', undefined, 0.5625], ['board', { offset: 0 }, 1], ['board', { offset: 6 }, 1]]) {
      const now = draw(model(x, { where }), view, aspect), was = chartCalls(now), lines = now.c.calls.length;
      assert.ok(was.some((s) => s.includes('ADX')) || view?.offset, 'the chart is among the calls compared');
      for (const o of ways) {
        const other = draw(model(x, { where, ...o }), view, aspect);
        assert.deepEqual(chartCalls(other), was);
        if (other.c.calls.length !== lines) changed++;
      }
    }
  }
  assert.ok(changed > 20, 'the lines under the chart did change');
});

test('only the M5 chip can be drawn on the chart (adxOf), and src/main.js gives the chart M5\'s own values: the card\'s', () => {
  const t = trendOf({ M1: sides(1, 1, 1), M5: sides(1, 1, 1), M15: sides(1, 1, 1) });
  for (const tf of t.tfs) assert.equal(adxOf(tf, depthSides(tf), 1) != null, tf.id === 'M5', tf.id);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /chart: chartOf\(recent, running, 'M5', ses\.ranges, left, ses\.smc\), smc: smcOf\(\{ \.\.\.structures\.value\(\), M5: ses\.smc \}\)/, 'the chart and the card: one value');
  assert.match(main, /boardChart = \{[^}]*structure: ses\.smc \}/);
  assert.match(main, /trend: trendOf\(trends\.value\(\)\), adx: trends\.at\('M5'\)/);
  assert.equal(main.match(/adx:/g).length, 1, 'the dashboard has the floating window\'s');
});

test('TrendFeed.at: the finished candle the value was measured at, null exactly when the value is; it asks for nothing', async () => {
  let now = 1000 * 900_000 + 2_000, asked = 0, fail = false;
  const exchange = { async klines(interval, { limit }) {
    asked++;
    if (fail) throw new Error('down');
    const tf = TREND_TIMEFRAMES.find((q) => q.interval === interval), open = Math.floor(now / tf.ms) * tf.ms;
    return REAL.M5.slice(-limit).map((b, i, a) => ({ ...b, t: open - (a.length - 1 - i) * tf.ms }));
  } };
  const feed = new TrendFeed({ now: () => now, exchange }), settle = () => new Promise((r) => setTimeout(r, 0));
  assert.equal(feed.at('M5'), null, 'nothing asked yet');
  feed.tick(); await settle();
  assert.equal(asked, 3);
  const open = Math.floor(now / M5) * M5;
  assert.equal(feed.at('M5'), open - M5, 'the newest finished candle');
  assert.equal(feed.at('M1'), Math.floor(now / 60_000) * 60_000 - 60_000);
  fail = true; now += M5; feed.tick(); await settle();
  assert.ok(feed.value().M5 && feed.at('M5') === open - M5, 'the next candle\'s request failed: the last reading, at its own candle');
  now += 2 * M5;
  assert.equal(feed.value().M5, null); assert.equal(feed.at('M5'), null, 'too old: neither');
  const before = asked; for (let i = 0; i < 50; i++) feed.at('M5');
  assert.equal(asked, before);
});

// ---------- the drawing ----------

test('E and I are told apart without colour: E a solid thick line and a larger word, I a thin dashed line and a smaller word', () => {
  const x = moment(MOMENTS[0]), hi = Math.max(...x.done.slice(-30).map((b) => b.h));
  const smc = { internal: struct(x, { bos: { dir: 1, back: 3, price: hi } }), external: struct(x, { bos: { dir: 1, back: 14, price: hi * 1.001 } }) };
  const { c, L } = draw(model(x, { smc, bare: true }));
  const E = c.bars.find((b) => b.color === COLORS.bull && b.w > 50 && Math.abs(b.h - STRUCTURE_STYLE.E.width * L.line) < 0.01);
  const I = c.strokes.filter((s) => s.dash.length && s.color === rgba(COLORS.bull, STRUCTURE_STYLE.I.lit) && s.y0 === s.y1);
  assert.ok(E, 'E: a solid line'); assert.equal(I.length, 1, 'I: a dashed line');
  assert.ok(I[0].width < 0.7 * E.h);
  const word = (s) => c.texts.find((t) => t.str === s);
  assert.ok(word('I BOS▲').size < 0.9 * word('E BOS▲').size);
  assert.equal(structureWordOf({ kind: 'CHoCH', dir: -1, level: 'I' }), 'I CHoCH▼');
});

test('a break further back than the candles shown: its word stays, at the left half of the chart, without a line; the scale is not stretched to it', () => {
  const x = moment(MOMENTS[2]), base = x.running.c;
  for (const price of [base, base * 1.03, base * 0.97]) for (const aspect of SHAPES) {
    const smc = { internal: null, external: struct(x, { choch: { dir: 1, back: 200, price }, bos: { dir: 1, back: 150, price } }) };
    const now = draw(model(x, { smc, where: 'board', bare: true }), { offset: 0 }, aspect), none = draw(model(x, { smc: { internal: null, external: null }, where: 'board', bare: true }), { offset: 0 }, aspect);
    assert.deepEqual(saidOf(now), { 'E CHoCH▲': false, 'E BOS▲': true });
    for (const t of now.c.texts.filter((q) => WORD.test(q.str))) assert.ok(t.x1 <= now.L.chart.x + 0.75 * now.L.chart.w, `${aspect}: ${t.str} at ${t.x1}`);
    assert.deepEqual(now.L.view.fit, none.L.view.fit);
    // scrolled back to it, its line is there
    const back = draw(model(x, { smc, where: 'board', bare: true }), { offset: 140 }, aspect);
    assert.ok(back.c.bars.some((b) => b.color === COLORS.bull && Math.abs(b.h - Math.max(1.5, 0.04 * back.L.line)) < 0.01 && b.w > b.h), 'a line once its candle is in the window');
  }
});

test('no word lies on any other text, every text is inside: every shape, every view (newest, scrolled, zoomed, on its own price scale), with everything on the chart', () => {
  const views = [undefined, { offset: 0 }, { offset: 2.5 }, { offset: 9 }, { offset: 60 }, { offset: 0, slot: 9 }, { offset: 1, slot: 90 }, 'up', 'down', 'tall', 'flat'];
  let n = 0;
  for (const T of MOMENTS.slice(0, 10)) for (const aspect of SHAPES) for (const v of views) {
    const x = moment(T), m = model(x, { where: v ? 'board' : 'pip' });
    let view = v;
    if (typeof v === 'string') { // the chart's own price scale: moved up or down, stretched or squeezed
      const { hi, lo } = draw(m, { offset: 0 }, aspect).L.view.fit, h = hi - lo;
      view = { offset: 0, price: { up: { hi: hi - 0.4 * h, lo: lo - 0.4 * h }, down: { hi: hi + 0.4 * h, lo: lo + 0.4 * h }, tall: { hi: hi - 0.3 * h, lo: lo + 0.3 * h }, flat: { hi: hi + h, lo: lo - h } }[v] };
    }
    const { c, L, width } = draw(m, view, aspect), at = `${new Date(T).toISOString()} ${aspect.toFixed(2)} ${JSON.stringify(v)}`;
    for (const t of c.texts) { assert.ok(t.x0 >= L.pad - 0.5 && t.x1 <= width - L.pad + 0.5, `${at}: "${t.str}" off the sides`); assert.doesNotMatch(t.str, /undefined|NaN|null/); }
    for (let i = 0; i < c.texts.length; i++) for (let j = i + 1; j < c.texts.length; j++) {
      const a = c.texts[i], b = c.texts[j];
      assert.ok(!(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5), `${at}: "${a.str}" overlaps "${b.str}"`);
    }
    n++;
  }
  assert.equal(n, 10 * SHAPES.length * views.length);
});

test('the ADX bars never touch a candle or the floating line, in the floating window and on the dashboard', () => {
  for (const T of MOMENTS) for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 1, { offset: 5 }], ['board', 1, { offset: 0, slot: 60 }]]) {
    const x = moment(T), { c, L } = draw(model(x, { where }), view, aspect), { bars } = adxSaid({ c, L });
    const candles = c.rects.filter((r) => [COLORS.bull, COLORS.bear, COLORS.na].includes(r.color) && r.w < 0.3 * L.chart.w); // (the clip's box left out)
    assert.ok(candles.length > 5);
    for (const b of bars) {
      for (const k of candles) assert.ok(!(Math.min(b.x1, k.x + k.w) - Math.max(b.x0, k.x) > 0.5 && Math.min(b.y1, k.y + k.h) - Math.max(b.y0, k.y) > 0.5), `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`);
      assert.ok(b.y0 >= L.chart.y - 0.5 && b.y1 <= L.chart.y + L.chart.h - 0.7 * L.line, 'above the floating line');
    }
  }
});

test('the dashboard: scrolled, zoomed and with its price scale dragged, the ADX bars and the structure lines stay with their candles', () => {
  const x = moment(MOMENTS[3]), price = x.done.at(-8).h;
  const smc = { internal: null, external: struct(x, { bos: { dir: 1, back: 7, long: 5, price } }) };
  const at = (view) => {
    const { c, L } = draw(model(x, { smc, where: 'board', bare: true }), view, 1), V = L.view, { hi, lo } = V.price ?? V.fit;
    const line = c.bars.find((b) => b.color === COLORS.bull && Math.abs(b.h - 0.04 * L.line) < 0.01 && b.w > 3 * b.h);
    const py = (p) => L.chart.y + ((hi - p) / (hi - lo)) * L.chart.h;
    const mid = (back) => V.x1 - (back + 1) * V.slot - V.slot / 2 + V.offset * V.slot; // the middle of the candle `back` from the newest finished one
    const said = adxSaid({ c, L }), left = Math.min(...[...said.words, ...said.tag, ...said.bars].map((t) => t.x0));
    return { bars: said.bars, left, line, py, mid, V, L };
  };
  const fit = at({ offset: 0 }).V.fit, h = fit.hi - fit.lo;
  const side = at({ offset: 0 }).bars[0].y0 > at({ offset: 0 }).py(x.done.at(-1).l) ? 'l' : 'h';
  const gaps = [];
  for (const view of [{ offset: 0 }, { offset: 1 }, { offset: 2.5 }, { offset: 0, slot: 20 }, { offset: 2, slot: 45 }, { offset: 0, price: { hi: fit.hi + 0.1 * h, lo: fit.lo + 0.1 * h } }, { offset: 0, price: { hi: fit.hi + 0.3 * h, lo: fit.lo - 0.3 * h } }]) {
    const { bars, left, line, py, mid, V, L } = at(view), what = JSON.stringify(view);
    // the line: from its swing's candle to the breaking candle, at the swing's price
    assert.ok(Math.abs(line.x - Math.max(L.chart.x, mid(12))) < e && Math.abs(line.x + line.w - mid(7)) < e, what);
    assert.ok(Math.abs(line.y + line.h / 2 - py(price)) < e, what);
    // the bars: under the 4, 9 and 14 candles (cut at the window's edge)
    [4, 9, 14].forEach((n, i) => {
      if (Math.abs(bars[i].x0 - (mid(n - 1) - V.slot / 2)) > e) assert.ok(bars[i].x0 >= mid(n - 1) - V.slot / 2 && mid(n - 1) - V.slot / 2 < L.chart.x + 3 * L.line, `${what}: ${n} candles, only cut at the left edge`);
      assert.ok(Math.abs(bars[i].x1 - Math.min(V.x1, mid(0) + V.slot / 2)) < e, what);
    });
    // and as far from the lowest (or highest) candle beside them
    const beside = x.done.filter((_, k) => mid(x.done.length - 1 - k) + V.slot / 2 > left).concat(x.running), ext = side === 'l' ? Math.min(...beside.map((b) => b.l)) : Math.max(...beside.map((b) => b.h));
    gaps.push(side === 'l' ? bars[0].y0 - py(ext) : py(ext) - bars[2].y1);
  }
  for (const g of gaps) assert.ok(g > 0 && g < 0.9 * at({ offset: 0 }).L.line, `beside its candles: ${gaps.map((q) => q.toFixed(1))}`);
});

test('without the new keys the picture is what it always was: no ADX without `adx`, one structure alone as before (its words without I / E, no dashes)', () => {
  const x = moment(MOMENTS[4]), m = model(x, { adx: NO_KEY, smc: x.smc.external });
  assert.deepEqual(m.chart.lines, structureLines(x.smc.external));
  assert.ok(m.chart.lines.every((b) => b.level === undefined));
  const { c, L } = draw(m), said = adxSaid({ c, L });
  assert.deepEqual([said.bars.length, said.words.length, said.tag.length], [0, 0, 0]);
  assert.equal(c.texts.filter((t) => WORD.test(t.str)).length, 0);
});

test('the candles are drawn the same with the new drawings, only on a scale with room for the bars', () => {
  for (const T of MOMENTS.slice(0, 6)) {
    const x = moment(T), of = (o) => { const { c, L } = draw(model(x, { bare: true, smc: { internal: null, external: null }, ...o }));
      const slot = Math.max(5, 0.4 * L.line), w = Math.max(1, slot * CANDLE_BODY);
      return c.rects.filter((r) => [COLORS.bull, COLORS.bear].includes(r.color) && Math.abs(r.w - w) < e); };
    const now = of({}), was = of({ adx: NO_KEY });
    assert.deepEqual(now.map((r) => [r.x, r.w, r.color]), was.map((r) => [r.x, r.w, r.color]), 'the same candles, places and colours');
    const k = now[0].h / was[0].h; // one factor for all: the scale's
    assert.ok(k <= 1 + e && k > 0.6, `${k}`);
    now.forEach((r, i) => { if (was[i].h > 3) assert.ok(Math.abs(r.h - k * was[i].h) < 1.5, `${r.h} ${was[i].h * k}`); });
  }
});
