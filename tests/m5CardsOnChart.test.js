import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The two M5 cards on the chart, in the floating window and on the dashboard:
 *  - the E / I line's M5 cards (pipDraw's cardLines, src/ui/structureDraw.js): the latest CHoCH and BOS of I and E;
 *  - the trend-strength line's M5 chip (src/ui/adxDraw.js): the ADX engine's Micro, Middle and Main, three lines
 *    under the candles, one point per candle (src/data/trendFeed.js depths, src/analyzers/trendLife.js).
 * What must hold:
 *  (a) the chart and the M5 card always say the same: the same breaks, sides, lit / grey, the same depths in the
 *      same colours, and nothing where the card knows nothing;
 *  (b) nothing of M1 or M15 ever reaches the chart: whatever they are, the chart is the same call for call;
 *  and: the words never lie on another text, the lines never on a candle, everything moves with the candles, and a
 *  model without the new keys gives the chart it always gave.
 * On the app's own engines fed with real BTC/USDT candles (mockups/doubles/data: the app never downloads them), on a
 * fake 2D context that records every call.
 */

function recorder() {
  const calls = [], texts = [], strokes = [], fills = [], bars = [], rects = [];
  let path = [], round = null;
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
  ctx.beginPath = () => { path = []; round = null; };
  ctx.arc = (x, y, r) => { round = path.length ? null : { x, y, r }; path.push([x - r, y - r], [x + r, y + r]); };
  ctx.createLinearGradient = (x0, y0, x1, y1) => { const stops = []; return { stops, x0, x1, addColorStop: (at, color) => { assert.ok(at >= 0 && at <= 1); stops.push(color); }, toString: () => `${x0 === x1 ? 'fade' : 'ribbon'} ${[x0, y0, x1, y1]} ${stops}` }; };
  ctx.moveTo = (x, y) => { path.push([x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); };
  ctx.arcTo = (x1, y1, x2, y2) => { path.push([x1, y1], [x2, y2]); };
  ctx.rect = (x, y, w, h) => { rects.push({ x, y, w, h, color: ctx.fillStyle }); path.push([x, y], [x + w, y + h]); };
  ctx.fill = () => { if (path.length) { fills.push({ color: ctx.fillStyle, pts: path.slice(), round, ...box(path) }); log(path, 'fill', String(ctx.fillStyle)); } };
  ctx.stroke = () => { if (path.length) { strokes.push({ color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash.slice(), pts: path.slice(), round, ...box(path) }); log(path, 'stroke', ctx.strokeStyle, ctx.lineWidth, ctx.dash.join()); } };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); };
  return ctx;
}
const box = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });

const { drawPip, chartOf, cardLines, depthSides, structureLines, smcOf, trendOf, statusOf, volOf, COLORS, TREND_COLORS, CANDLE_BODY } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { STRUCTURE_STYLE, structureWordOf } = await import('../src/ui/structureDraw.js');
const { adxOf, adxWord, adxPlan, ADX_NAMES } = await import('../src/ui/adxDraw.js');
const { buildContext } = await import('../src/session/context.js');
const { shownStructure, structureOf } = await import('../src/analyzers/structure.js');
const { trendStrength, trendNet, TREND_DEPTHS, TREND_LEAN } = await import('../src/analyzers/trend.js');
const { lifeAt } = await import('../src/analyzers/trendLife.js');
const { TrendFeed, TREND_TIMEFRAMES, TREND_CANDLES, TREND_FIRST } = await import('../src/data/trendFeed.js');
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
/** The app's own feed (src/data/trendFeed.js), its exchange the real candles: the newest finished one `done`'s last. fills: how many times the older candles are measured on (60 each). */
async function feedOf(done, fills = 0) {
  const now = done.at(-1).t + M5 + 2_000, all = [...done.slice(-999), { ...done.at(-1), t: done.at(-1).t + M5 }];
  const feed = new TrendFeed({ now: () => now, exchange: { klines: async (interval, { limit }) => (interval === '5m' ? all.slice(-limit) : []) } });
  feed.tick();
  await new Promise((r) => setTimeout(r, 0));
  for (let i = 1; i < fills; i++) feed.tick();
  return feed;
}
/** Moments spread over the data's last days. */
const LAST = REAL.M5.at(-2).t;
const MOMENTS = Array.from({ length: 24 }, (_, i) => LAST - i * 97 * M5);
const NO_KEY = Symbol('no adx key');
/** The feed's depths at every moment, as the model gets them (the first four: all the way back). */
const DEPTHS = new Map();
for (const [i, T] of MOMENTS.entries()) { const x = moment(T); DEPTHS.set(T, (await feedOf(x.done, i < 4 ? 9 : 0)).depths({ recent: x.done.slice(-60), running: x.running })); }
/** The same with the newest finished candle's depths as in M (and the running one's gone). */
const depthsWith = (x, M) => {
  const { t, rows } = DEPTHS.get(x.T), prev = rows.at(-2);
  return { t, rows: [...rows.slice(0, -1), { t, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, lifeAt(prev[d], trendNet(M?.[d]))])) }], ahead: [] };
};
/** The picture's model of a moment; o: what is changed in it. where: 'pip' (its newest 60 candles) or 'board' (every one). */
function model(x, { where = 'pip', smc = x.smc, others = x.others, trend = x.trend, adx = trend.M5 === x.trend.M5 ? DEPTHS.get(x.T) : depthsWith(x, trend.M5), bare = false } = {}) {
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
const WORD = /^([EI]) (CHoCH|BOS)([▲▼])$/, DEPTH = /^(Micro|Middle|Main)$/;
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
const inkOf = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16},${(n >> 8) & 255},${n & 255})`; };
const adxInk = (color) => (typeof color === 'object' ? color.x0 !== color.x1 : String(color).startsWith('rgb(')); // only the ADX lines are drawn in these (the other shapes' gradients go down)
/**
 * What the chart shows of the ADX: lines: { micro, middle, main }, each its strokes from left to right, { kind ('' solid,
 * 'dots', 'dash'), colors, pts: [{ x, y, w }] }; dots: [{ x, y, hollow, color }]; its words.
 */
function adxSaid({ c, L }, keys = TREND_DEPTHS) {
  const drawn = [...c.fills.map((f) => ({ ...f, fill: true })), ...c.strokes].filter((q) => adxInk(q.color) && inChart(L, { y0: q.y0, y1: Math.min(q.y1, L.chart.y + L.chart.h) }));
  const order = c.calls.filter((k) => /^(fill|stroke)$/.test(k.say[0]) && (/^(rgb\(|ribbon )/.test(k.say[1]))).map((k) => k.say.at(-1));
  const parts = drawn.filter((q) => !q.round).sort((a, b) => order.indexOf(JSON.stringify(a.pts)) - order.indexOf(JSON.stringify(b.pts))).map((q) => {
    if (!q.fill) return { kind: q.dash[0] < 0.1 ? 'dots' : 'dash', colors: [q.color], pts: q.pts.map(([x, y]) => ({ x, y, w: q.width })) };
    const n = (q.pts.length - 6) / 2; // the ribbon's upper edge, its lower edge backwards, then its round ends
    return { kind: '', colors: q.color.stops ?? [q.color], pts: Array.from({ length: n }, (_, k) => { const [a, b] = [q.pts[k], q.pts[2 * n - 1 - k]]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: Math.hypot(a[0] - b[0], a[1] - b[1]) }; }) };
  });
  const lines = Object.fromEntries(keys.map((k) => [k, []]));
  let d = 0, x = -Infinity;
  for (const p of parts) { if (p.pts[0].x < x - 1) d++; lines[keys[d]].push(p); x = p.pts.at(-1).x; } // (one depth after the other, each from left to right)
  const dots = drawn.filter((q) => q.round).map((q) => ({ ...q.round, hollow: !q.fill, color: q.color }));
  return { lines, dots, parts, words: c.texts.filter((t) => DEPTH.test(t.str)), tag: c.texts.filter((t) => t.str === 'ADX') };
}
/** What a depth's line looks like at the middle x: the stroke that comes to it, its width there. */
const lookAt = (strokes, x) => { const q = strokes.find((l) => l.pts.some((p, i) => i && Math.abs(p.x - x) < 0.01)); return q && { ...q, color: q.colors[Math.abs(q.pts.at(-1).x - x) < 0.01 ? q.colors.length - 1 : 0], w: q.pts.findLast((p) => Math.abs(p.x - x) < 0.01).w }; };
/** Where things are in a picture: slot, mid(t) (the middle x of the candle opened at t), candles: [{ x, y0, y1 }] (wick and all), right: the candles' right edge. */
function placesOf(x, { c, L }) {
  const slot = L.view?.slot ?? Math.max(5, 0.4 * L.line), body = Math.max(1, slot * CANDLE_BODY), byX = new Map();
  for (const q of c.rects.filter((k) => [COLORS.bull, COLORS.bear, COLORS.na].includes(k.color) && k.w <= body + e)) {
    const key = Math.round((q.x + q.w / 2) * 100), k = byX.get(key) ?? { x: q.x + q.w / 2, y0: Infinity, y1: -Infinity };
    byX.set(key, { ...k, y0: Math.min(k.y0, q.y), y1: Math.max(k.y1, q.y + q.h) });
  }
  const candles = [...byX.values()].sort((a, b) => a.x - b.x), run = L.view ? L.view.x1 - slot / 2 + L.view.offset * slot : candles.at(-1).x;
  return { slot, candles, mid: (t) => run - ((x.T - t) / M5) * slot, right: L.view?.x1 ?? run + slot / 2 };
}
const SIDE = { 1: TREND_COLORS.bull, [-1]: TREND_COLORS.bear, 0: TREND_COLORS.na };
/** The mark right of a name in the row of names, with its colour ('' none). */
const markOf = (c, word) => { const m = c.texts.find((t) => /^[▲▼△▽]$/.test(t.str) && t.size === word.size && t.y0 === word.y0 && t.x0 >= word.x1 - 1 && t.x0 < word.x1 + word.size); return m ? [m.str, m.color] : ['', null]; };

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

test('the ADX names are the M5 chip\'s: for every mix of sides the same three colours, the same arrows, after "ADX", always in the same row', () => {
  const x = moment(MOMENTS[0]), rows = new Set();
  for (const a of [1, -1, 0]) for (const b of [1, -1, 0]) for (const d of [1, -1, 0]) {
    const M = sides(a, b, d), r = draw(model(x, { trend: { ...x.trend, M5: M } })), said = adxSaid(r), chip = chipBars(x, M);
    assert.equal(chip.length, 3);
    assert.deepEqual(said.words.map((w) => w.str), ['Micro', 'Middle', 'Main']);
    assert.deepEqual(said.words.map((w) => (w.color === TREND_COLORS.na ? rgba(w.color, 0.6) : w.color)), chip.map((q) => q.color), `${a} ${b} ${d}`);
    assert.deepEqual(said.words.map((w) => markOf(r.c, w)[0]), [a, b, d].map((q) => (q > 0 ? '▲' : q < 0 ? '▼' : '')));
    assert.equal(said.tag.length, 1);
    rows.add([said.tag[0].x0, said.tag[0].y0, said.words[0].x0].join());
  }
  assert.equal(rows.size, 1);
});

test('the ADX lines at real moments: at the newest finished candle the chip\'s own reading, in the floating window at every shape and on the dashboard', () => {
  for (const T of MOMENTS) {
    const x = moment(T), chip = chipBars(x, x.trend.M5).map((q) => q.color), lean = trendOf(x.trend).tfs[1].reading.lean, { rows, ahead } = DEPTHS.get(T);
    assert.equal(chip.length, 3);
    assert.deepEqual(TREND_DEPTHS.map((d) => rows.at(-1)[d].v), TREND_DEPTHS.map((d) => trendNet(x.trend.M5[d])), 'the very numbers of the card');
    assert.deepEqual(TREND_DEPTHS.map((d) => rows.at(-1)[d].side), TREND_DEPTHS.map((d) => lean[d]));
    for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 0.75, { offset: 0 }]]) {
      const r = draw(model(x, { where }), view, aspect), said = adxSaid(r), at = `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`, { mid } = placesOf(x, r);
      assert.deepEqual(said.words.map((w) => (w.color === TREND_COLORS.na ? rgba(w.color, 0.6) : w.color)), chip, at);
      for (const [i, d] of TREND_DEPTHS.entries()) {
        const word = adxWord(d, ahead.at(-1)[d]);
        assert.deepEqual([said.words[i].str, ...markOf(r.c, said.words[i])], [ADX_NAMES[d], word.mark, word.mark ? (word.ending ? TREND_COLORS.warn : SIDE[word.to]) : null], at);
        const q = rows.at(-1)[d], look = lookAt(said.lines[d], mid(x.done.at(-1).t));
        assert.ok(look, `${at}: a line at the newest finished candle`);
        if (q.side && q.phase !== 'fade') assert.equal(look.color, inkOf(SIDE[q.side]), `${at} ${d}`);
      }
    }
  }
});

test('each ADX line has one point per candle and shows step by step what its depth does: dotted forming, a dot at the start, solid, thinner to amber, a ring at the end, grey without a side; dashed on the running candle', () => {
  const seen = {}, amber = inkOf(TREND_COLORS.warn), hair = [];
  for (const T of MOMENTS) for (const [where, view, aspect] of [['pip', undefined, 16 / 9], ['pip', undefined, 0.75], ['board', { offset: 0 }, 1], ['board', { offset: 7 }, 1]]) {
    const x = moment(T), r = draw(model(x, { where }), view, aspect), said = adxSaid(r), { mid, right, candles } = placesOf(x, r), { rows, ahead } = DEPTHS.get(T);
    const inside = (px) => px > Math.max(r.L.chart.x + 1, candles[0].x - 1) && px < right - 1, dots = said.dots.filter((q) => inside(q.x)), want = [];
    for (const [i, d] of TREND_DEPTHS.entries()) for (const row of [...rows, ...ahead]) {
      const q = row[d], px = mid(row.t);
      if (!inside(px)) continue;
      const running = row.t === x.T, look = lookAt(said.lines[d], px);
      seen[q.phase] = (seen[q.phase] ?? 0) + 1;
      if (['start', 'end', 'starting', 'ending'].includes(q.phase)) want.push({ x: px, hollow: q.phase !== 'start', color: q.phase === 'ending' ? amber : inkOf(SIDE[q.dir]) });
      if (!look) { assert.ok(px < r.L.chart.x + 2 * (r.L.view?.slot ?? 0.4 * r.L.line), 'only the first one has no line coming to it'); continue; }
      const own = inkOf(SIDE[q.side]);
      if (running) { assert.equal(look.kind, 'dash'); assert.ok(q.phase !== 'ending' || look.color === amber); continue; }
      assert.equal(look.kind, q.phase === 'build' ? 'dots' : '', `${q.phase}`);
      if (q.phase === 'run' || q.phase === 'start') assert.equal(look.color, own);
      if (q.phase === 'fade') assert.ok(look.color !== own && (q.k < 1 || look.color !== amber), 'on its way to amber');
      if (q.phase === 'off' || q.phase === 'end') hair.push(look.w / r.L.line);
      if (q.side) assert.ok(look.w > 0.05 * r.L.line, `${d} ${look.w}`);
    }
    const key = (q) => `${q.x.toFixed(1)} ${q.hollow} ${q.color}`;
    assert.deepEqual(dots.map(key).sort(), want.map(key).sort(), `${new Date(T).toISOString()} ${where}`);
  }
  assert.ok(Math.max(...hair) < 0.03, 'without a side only a hair line');
  for (const phase of ['off', 'build', 'start', 'run', 'fade', 'end', 'starting', 'ending']) assert.ok(seen[phase] > 0, `${phase} is among the real moments`);
});

test('the stronger a depth, the thicker its line; Main the thickest of the three and the furthest from the candles, Micro the nearest', () => {
  const x = moment(MOMENTS[1]), { t, rows } = DEPTHS.get(x.T);
  const at = (v) => { const q = { v, side: 1, dir: 1, phase: 'run', k: 0, peak: v }, r = draw(model(x, { where: 'board', bare: true, smc: null, adx: { t, rows: rows.map((row) => ({ t: row.t, micro: q, middle: q, main: q })), ahead: [] } }), { offset: 0 }, 1);
    return TREND_DEPTHS.map((d) => lookAt(adxSaid(r).lines[d], placesOf(x, r).mid(x.done.at(-3).t))); };
  const [weak, mid, strong] = [at(16), at(35), at(60)];
  for (const i of [0, 1, 2]) assert.ok(weak[i].w < mid[i].w && mid[i].w < strong[i].w);
  assert.ok(strong[0].w < strong[1].w && strong[1].w < strong[2].w);
  const y = (l) => l.pts.at(-1).y;
  assert.ok(y(strong[0]) < y(strong[1]) && y(strong[1]) < y(strong[2]));
});

test('just after a close (the new reading still being asked for): the lines go on over the closed candle and the running one, dashed, and are the card\'s where the card was measured', async () => {
  const x = moment(MOMENTS[1]), feed = await feedOf(x.done.slice(0, -1));
  const adx = feed.depths({ recent: x.done.slice(-60), running: x.running }), M5now = feed.value().M5;
  assert.equal(adx.t, x.done.at(-2).t);
  assert.deepEqual(adx.ahead.map((r) => r.t), [x.done.at(-1).t, x.T]);
  assert.deepEqual(TREND_DEPTHS.map((d) => adx.ahead[0][d].v), TREND_DEPTHS.map((d) => trendNet(x.trend.M5[d])), 'what the card says a moment later');
  const r = draw(model(x, { where: 'board', bare: true, trend: { ...x.trend, M5: M5now }, adx }), { offset: 0 }, 1), { mid } = placesOf(x, r);
  for (const d of TREND_DEPTHS) assert.deepEqual([x.done.at(-1).t, x.T].map((t) => lookAt(adxSaid(r).lines[d], mid(t)).kind), ['dash', 'dash']);
});

test('what is drawn never moves later: a candle\'s place for the lines and its state are the same however many candles follow', () => {
  const x = moment(MOMENTS[2]), adx = adxOf(trendOf(x.trend).tfs[1], depthSides(trendOf(x.trend).tfs[1]), DEPTHS.get(x.T)), all = x.done.slice(-200);
  const plan = (n) => adxPlan(null, adx, { all: all.slice(0, n), i0: 0, midOf: (i) => 1000 - (n - 1 - i) * 30, slot: 30, slot0: 30, area: { x: 0, y: 0, w: 1000, h: 500 }, right: 1015, strip: 0, line: 79, measure: () => 50 });
  const rail = (n) => new Map(plan(n).points.map((p) => [p.b.t, p.rail]));
  const now = rail(200);
  for (const n of [199, 195, 180]) for (const [t, p] of rail(n)) if (now.has(t)) assert.ok(Math.abs(now.get(t) - p) < 1e-3, `${n}: ${now.get(t)} ${p}`);
  for (const p of plan(200).points) assert.ok(p.rail <= p.b.l, 'never over a low');
});

test('what the chip does not know is not on the chart: no reading, no M5 value, a depth unknown, other candles than the reading\'s', () => {
  const x = moment(MOMENTS[0]), adx = DEPTHS.get(x.T);
  const none = (o) => { const s = adxSaid(draw(model(x, o))); assert.deepEqual([s.parts.length, s.dots.length, s.words.length, s.tag.length], [0, 0, 0, 0]); };
  none({ trend: { ...x.trend, M5: null }, adx });
  none({ trend: { ...x.trend, M5: sides(null, null, 1) } }); // one depth: the chip says "––"
  none({ adx: null });
  none({ adx: { ...adx, t: x.T } });
  none({ adx: { ...adx, rows: [] } });
  const r = draw(model(x, { trend: { ...x.trend, M5: sides(null, 1, -1) } })), two = adxSaid(r, ['middle', 'main']);
  assert.deepEqual(two.words.map((w) => [w.str, markOf(r.c, w)[0]]), [['Middle', '▲'], ['Main', '▼']], 'an unknown depth is an outline on the chip, nothing on the chart');
  assert.ok(two.lines.middle.length && two.lines.main.length);
  assert.deepEqual(depthSides(trendOf({ M5: sides(null, 1, -1) }).tfs[1]), { micro: null, middle: 1, main: -1 });
  // the trend row missing altogether
  const m = model(x); delete m.trend;
  assert.equal(adxSaid(draw(m)).parts.length, 0);
});

test('the row of names: ▲ ▼ on, a hollow △ ▽ about to form (its side\'s colour) or to end (amber), nothing without a side; the name always in the card\'s colour', () => {
  const q = (o) => ({ v: 0, side: 0, dir: 0, phase: 'off', k: 0, peak: 0, ...o }), word = (o) => { const w = adxWord('main', q(o)); return [w.name, w.side, w.mark, w.to, w.ending]; };
  assert.deepEqual(word({ side: 1, dir: 1, phase: 'run' }), ['Main', 1, '▲', 1, false]);
  assert.deepEqual(word({ side: -1, dir: -1, phase: 'start' }), ['Main', -1, '▼', -1, false]);
  assert.deepEqual(word({ side: -1, dir: -1, phase: 'fade' }), ['Main', -1, '▽', -1, true]);
  assert.deepEqual(word({ dir: 1, phase: 'build' }), ['Main', 0, '△', 1, false]);
  assert.deepEqual(word({ dir: 1, phase: 'end' }), ['Main', 0, '', 0, false]);
  // on the running candle the name keeps the card's side: nothing has started or ended yet
  assert.deepEqual(word({ side: 1, dir: 1, from: 0, phase: 'starting' }), ['Main', 0, '△', 1, false]);
  assert.deepEqual(word({ side: 0, dir: 1, from: 1, phase: 'ending' }), ['Main', 1, '△', 1, true]);
  assert.deepEqual(word({ side: -1, dir: -1, from: 1, phase: 'ending' }), ['Main', 1, '△', 1, true]);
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
  for (const tf of t.tfs) assert.equal(adxOf(tf, depthSides(tf), DEPTHS.get(MOMENTS[0])) != null, tf.id === 'M5', tf.id);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /chart: chartOf\(recent, running, 'M5', ses\.ranges, left, ses\.smc\), smc: smcOf\(\{ \.\.\.structures\.value\(\), M5: ses\.smc \}\)/, 'the chart and the card: one value');
  assert.match(main, /boardChart = \{[^}]*structure: ses\.smc, adx \}/);
  assert.match(main, /const adx = trends\.depths\(\{ recent, running \}\);/, 'one value for both');
  assert.match(main, /trend: trendOf\(trends\.value\(\)\), adx: adx && \{ \.\.\.adx, rows: adx\.rows\.slice\([^)]*\) \}/, 'the floating window: its newest candles');
  assert.match(main, /b\.structure\), adx: b\.adx \}/, 'the dashboard: every candle');
});

test('TrendFeed.depths: null exactly when the card\'s value is; it asks for nothing; the first time (and after a gap) one longer request, the older candles measured a part at a time', async () => {
  let now = 1000 * 900_000 + 2_000, fail = false;
  const asked = [], exchange = { async klines(interval, { limit }) {
    asked.push(`${interval} ${limit}`);
    if (fail) throw new Error('down');
    const tf = TREND_TIMEFRAMES.find((q) => q.interval === interval), open = Math.floor(now / tf.ms) * tf.ms, end = REAL.M5.length - 40 + Math.floor((now - 1000 * 900_000) / M5);
    return REAL.M5.slice(0, end).slice(-limit).map((b, i, a) => ({ ...b, t: open - (a.length - 1 - i) * tf.ms }));
  } };
  const feed = new TrendFeed({ now: () => now, exchange }), settle = () => new Promise((r) => setTimeout(r, 0)), card = () => TREND_DEPTHS.map((d) => trendNet(feed.value().M5[d]));
  const lastOf = () => TREND_DEPTHS.map((d) => feed.depths().rows.at(-1)[d].v);
  assert.equal(feed.depths(), null, 'nothing asked yet');
  feed.tick(); await settle();
  assert.deepEqual(asked.sort(), [`15m ${TREND_CANDLES}`, `1m ${TREND_CANDLES}`, `5m ${TREND_FIRST}`]);
  const open = Math.floor(now / M5) * M5;
  assert.equal(feed.depths().t, open - M5, 'the newest finished candle');
  assert.deepEqual(lastOf(), card());
  const sizes = [feed.depths().rows.length];
  for (let i = 0; i < 9; i++) { feed.tick(); sizes.push(feed.depths().rows.length); }
  assert.ok(sizes[0] >= 60 && sizes[0] <= 61 && sizes.every((n, i) => !i || n - sizes[i - 1] <= 60), `${sizes}`);
  const rows = feed.depths().rows;
  assert.equal(rows.length, TREND_FIRST - 1 - (TREND_CANDLES - 1), 'every candle with all the history it is measured with');
  assert.ok(rows.every((r, i) => !i || r.t - rows[i - 1].t === M5), 'in order, none missing, none twice');
  assert.equal(asked.length, 3);
  // the next candle: the usual request, one row more, the ones before it as they were
  now += M5; asked.length = 0; feed.tick(); await settle();
  assert.ok(asked.includes(`5m ${TREND_CANDLES}`));
  assert.deepEqual(feed.depths().rows.slice(0, -1), rows);
  assert.deepEqual(lastOf(), card());
  // a failed request: the last reading, at its own candle; too old: neither
  fail = true; now += M5; feed.tick(); await settle();
  assert.ok(feed.value().M5 && feed.depths().t === open);
  now += 2 * M5;
  assert.equal(feed.value().M5, null); assert.equal(feed.depths(), null, 'too old: neither');
  const before = asked.length; for (let i = 0; i < 50; i++) feed.depths();
  assert.equal(asked.length, before);
  // after the gap: the longer one again, no candle missing
  fail = false; asked.length = 0; feed.tick(); await settle();
  assert.ok(asked.includes(`5m ${TREND_FIRST}`), `${asked}`);
  const after = feed.depths().rows;
  assert.ok(after.every((r, i) => !i || r.t - after[i - 1].t === M5));
  assert.deepEqual(lastOf(), card());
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

test('the ADX lines and their dots never touch the candle they belong to, the row of names or the floating line, and are behind the candles, in the floating window and on the dashboard', () => {
  for (const T of MOMENTS) for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 1, { offset: 5 }], ['board', 1, { offset: 0, slot: 60 }], ['board', 1, { offset: 0, slot: 9 }], ['board', 1, { offset: 0, slot: 4 }]]) {
    const x = moment(T), r = draw(model(x, { where }), view, aspect), { c, L } = r, said = adxSaid(r), { candles } = placesOf(x, r), at = `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)} ${JSON.stringify(view)}`;
    assert.ok(candles.length > 5 && said.parts.length >= 3, at);
    const names = { x1: Math.max(...said.words.map((w) => w.x1)), y1: said.tag[0].y1 };
    for (const k of candles) {
      for (const p of said.parts.flatMap((q) => q.pts).filter((q) => Math.abs(q.x - k.x) < 0.01)) assert.ok(p.y - p.w / 2 > k.y1 - 0.1, `${at}: ${p.y - p.w / 2} under ${k.y1}`);
      for (const d of said.dots.filter((q) => Math.abs(q.x - k.x) < 0.01)) assert.ok(d.y - d.r > k.y1 - 0.1, `${at}: a dot`);
      if (k.x < names.x1 && k.x > L.chart.x) assert.ok(k.y0 > names.y1 - 0.1, `${at}: a candle in the row of names`);
    }
    for (const p of said.parts.flatMap((q) => q.pts).filter((q) => q.x > L.chart.x && q.x < (L.view?.x1 ?? Infinity) && candles.some((k) => Math.abs(k.x - q.x) < 0.01))) assert.ok(p.y + p.w / 2 <= L.chart.y + L.chart.h - 0.7 * L.line, `${at}: above the floating line`);
    const said1 = c.calls.map((k) => k.say), lastLine = said1.findLastIndex((k) => k[0] === 'fill' && /^(rgb\(|ribbon )/.test(k[1]) && JSON.parse(k[2]).length > 10), firstCandle = said1.findIndex((k) => k[0] === 'fill' && [COLORS.bull, COLORS.bear].includes(k[1]) && JSON.parse(k[2]).length >= 4);
    assert.ok(lastLine < firstCandle || firstCandle < 0 || lastLine < 0, `${at}: behind the candles`);
  }
});

test('the dashboard: scrolled, zoomed and with its price scale dragged, the ADX lines and the structure lines stay with their candles', () => {
  const x = moment(MOMENTS[3]), price = x.done.at(-8).h, { rows } = DEPTHS.get(x.T);
  const smc = { internal: null, external: struct(x, { bos: { dir: 1, back: 7, long: 5, price } }) };
  const at = (view) => {
    const r = draw(model(x, { smc, where: 'board', bare: true }), view, 1), { c, L } = r, V = L.view, { hi, lo } = V.price ?? V.fit;
    const line = c.bars.find((b) => b.color === COLORS.bull && Math.abs(b.h - 0.04 * L.line) < 0.01 && b.w > 3 * b.h);
    const py = (p) => L.chart.y + ((hi - p) / (hi - lo)) * L.chart.h;
    const mid = (back) => V.x1 - (back + 1) * V.slot - V.slot / 2 + V.offset * V.slot; // the middle of the candle `back` from the newest finished one
    return { said: adxSaid(r), line, py, mid, V, L };
  };
  const fit = at({ offset: 0 }).V.fit, h = fit.hi - fit.lo, views = [{ offset: 0 }, { offset: 1 }, { offset: 2.5 }, { offset: 0, slot: 20 }, { offset: 2, slot: 45 }, { offset: 0, price: { hi: fit.hi + 0.1 * h, lo: fit.lo + 0.1 * h } }, { offset: 0, price: { hi: fit.hi + 0.3 * h, lo: fit.lo - 0.3 * h } }];
  let checked = 0;
  for (const view of [...views, { offset: 120 }, { offset: 200.5, slot: 25 }]) {
    const { said, line, py, mid, V, L } = at(view), what = JSON.stringify(view);
    // the line: from its swing's candle to the breaking candle, at the swing's price
    if (view.offset < 5) {
      assert.ok(Math.abs(line.x - Math.max(L.chart.x, mid(12))) < e && Math.abs(line.x + line.w - mid(7)) < e, what);
      assert.ok(Math.abs(line.y + line.h / 2 - py(price)) < e, what);
    }
    // the lines: at every candle in the window that candle's own state, a little under its low (the rail: not over it)
    for (let back = Math.floor(V.offset); mid(back) > L.chart.x + 1.5 * V.slot; back++) {
      if (mid(back) > V.x1) continue;
      const low = py(x.done.at(-1 - back).l), row = rows.at(-1 - back);
      let above = low;
      for (const d of TREND_DEPTHS) {
        const look = lookAt(said.lines[d], mid(back)), q = row[d], y = look?.pts.findLast((p) => Math.abs(p.x - mid(back)) < 0.01)?.y;
        assert.ok(look && y > above, `${what}: ${d} at ${back}`);
        above = y;
        assert.equal(look.kind, q.phase === 'build' ? 'dots' : '', what);
        if (q.phase === 'run' || q.phase === 'start') assert.equal(look.color, inkOf(SIDE[q.side]), what);
        checked++;
      }
    }
  }
  assert.ok(checked > 400, `${checked}`);
});

test('without the new keys the picture is what it always was: no ADX without `adx`, one structure alone as before (its words without I / E, no dashes)', () => {
  const x = moment(MOMENTS[4]), m = model(x, { adx: NO_KEY, smc: x.smc.external });
  assert.deepEqual(m.chart.lines, structureLines(x.smc.external));
  assert.ok(m.chart.lines.every((b) => b.level === undefined));
  const { c, L } = draw(m), said = adxSaid({ c, L });
  assert.deepEqual([said.parts.length, said.dots.length, said.words.length, said.tag.length], [0, 0, 0, 0]);
  assert.equal(c.texts.filter((t) => WORD.test(t.str)).length, 0);
});

test('the candles are drawn the same with the new drawings, only on a scale with room for the ADX lines', () => {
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
