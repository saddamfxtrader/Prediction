import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/*
 * The two M5 cards on the chart, in the floating window and on the dashboard:
 *  - the E / I line's M5 cards (pipDraw's cardLines, src/ui/structureDraw.js): the latest CHoCH and BOS of I and E;
 *  - the trend line's M5 chip (src/ui/adxDraw.js): the trend engine's Micro, Middle and Main, three lines, a bullish side under
 *    the candles, a bearish one over them, one point per candle (src/data/trendFeed.js `adx`, src/analyzers/trendLife.js).
 * What must hold:
 *  (a) the chart and the M5 card always say the same: the same breaks, sides, lit / grey, the same depths with the
 *      same marks, and nothing where the card knows nothing;
 *  (b) nothing of M1 or M15 ever reaches the chart: whatever they are, the chart is the same call for call;
 *  and: the words never lie on another text, the lines never on a candle, everything moves with the candles, and a
 *  model without the new keys gives the chart it always gave.
 * The tests of the ADX lines were written anew with the trend engine v2 (its states and its lines are others than the old engine's; the
 * questions are the same). The feed's own: tests/trend.test.js.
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
  const saved = [];
  let group = 0; // (counts the save()s: what one drawing function paints is one group)
  ctx.save = () => { group++; saved.push(ctx.dash); };
  ctx.restore = () => { ctx.dash = saved.pop() ?? []; };
  for (const name of ['closePath', 'clip', 'setTransform', 'clearRect', 'strokeText']) ctx[name] = () => {};
  ctx.fillRect = (x, y, w, h) => { bars.push({ x, y, w, h, color: ctx.fillStyle }); log([[x, y], [x + w, y + h]], 'fillRect', ctx.fillStyle); };
  ctx.beginPath = () => { path = []; round = null; };
  ctx.arc = (x, y, r, from = 0, to = 7) => { round = path.length ? null : { x, y, r }; ctx.turn = (to - from) / (2 * Math.PI); path.push([x - r, y - r], [x + r, y + r]); };
  ctx.createLinearGradient = (x0, y0, x1, y1) => { const stops = []; return { stops, x0, x1, addColorStop: (at, color) => { assert.ok(at >= 0 && at <= 1); stops.push(color); }, toString: () => `${x0 === x1 ? 'fade' : 'ribbon'} ${[x0, y0, x1, y1]} ${stops}` }; };
  ctx.moveTo = (x, y) => { path.push([x, y]); };
  ctx.lineTo = (x, y) => { path.push([x, y]); };
  ctx.arcTo = (x1, y1, x2, y2) => { path.push([x1, y1], [x2, y2]); };
  ctx.rect = (x, y, w, h) => { rects.push({ x, y, w, h, color: ctx.fillStyle }); path.push([x, y], [x + w, y + h]); };
  ctx.fill = () => { if (path.length) { fills.push({ at: calls.length, group, color: ctx.fillStyle, pts: path.slice(), round, turn: ctx.turn, ...box(path) }); log(path, 'fill', String(ctx.fillStyle)); } };
  ctx.stroke = () => { if (path.length) { strokes.push({ at: calls.length, group, color: ctx.strokeStyle, width: ctx.lineWidth, dash: ctx.dash.slice(), pts: path.slice(), round, ...box(path) }); log(path, 'stroke', ctx.strokeStyle, ctx.lineWidth, ctx.dash.join()); } };
  ctx.setLineDash = (a) => { ctx.dash = a.slice(); };
  return ctx;
}
const box = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });

const { drawPip, chartOf, cardLines, structureLines, smcOf, trendOf, statusOf, volOf, COLORS, TREND_COLORS, CANDLE_BODY } = await import('../src/ui/pipDraw.js');
const { pictureSize } = await import('../src/ui/videoPip.js');
const { STRUCTURE_STYLE, structureWordOf } = await import('../src/ui/structureDraw.js');
const { adxOf, adxPlan, adxPlace, adxBetween, adxSegments } = await import('../src/ui/adxDraw.js');
const { trustOf, TRUST_SIZE } = await import('../src/ui/trendTrust.js');
const { soonOf, stayOf } = await import('../src/analyzers/trendSoon.js');
const { buildContext } = await import('../src/session/context.js');
const { shownStructure, structureOf } = await import('../src/analyzers/structure.js');
const { trendHistory, trendAhead, TREND_DEPTHS } = await import('../src/analyzers/trend.js');
const { trendlineHistory, trendlineReading } = await import('../src/analyzers/trendlines.js');
const { doubleHistory, doubleReading } = await import('../src/analyzers/doubles.js');

const SHAPES = [16 / 9, 2.39, 1.3, 1, 0.75, 0.5625, 1 / 2.39];
const M5 = 300_000, e = 1e-6;
/** The seconds left of the running candle in every picture here. */
const LEFT = 120;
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
  const H15 = trendHistory(m15, 'M15'), H = trendHistory(done, 'M5'), x = {
    T, done, smc, running, ranges: ctx.range?.ranges ?? [],
    others: { M1: structureOf(m1, MS.M1), M15: structureOf(m15, MS.M15) },
    trend: { M1: trendHistory(m1, 'M1').rows.at(-1), M5: H.rows.at(-1), M15: H15.rows.at(-1) },
    adx: { t: H.t, rows: H.rows, ahead: [trendAhead(H, running)] }, // (as src/data/trendFeed.js gives them)
    trendlines: trendlineReading(trendlineHistory(done), running), doubles: doubleReading(doubleHistory(done), running),
  };
  kept.set(T, x);
  return x;
}
/** Moments spread over the data's last days. */
const LAST = REAL.M5.at(-2).t;
const MOMENTS = Array.from({ length: 24 }, (_, i) => LAST - i * 97 * M5);
const NO_KEY = Symbol('no adx key');
/** The chart's rows of a moment with other M5 states on its newest finished candle (and the running candle's gone). */
const adxWith = (x, row) => row && { t: x.adx.t, rows: [...x.adx.rows.slice(0, -1), row], ahead: [] };
/** The picture's model of a moment; o: what is changed in it. where: 'pip' (its newest 60 candles) or 'board' (every one). */
function model(x, { where = 'pip', smc = x.smc, others = x.others, trend = x.trend, adx = trend.M5 === x.trend.M5 ? x.adx : adxWith(x, trend.M5), bare = false } = {}) {
  const m = {
    live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), vol: volOf(null),
    chart: chartOf(where === 'pip' ? x.done.slice(-60) : x.done, x.running, 'M5', bare ? [] : x.ranges, LEFT, smc),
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
const inkOf = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16},${(n >> 8) & 255},${n & 255})`; };
const adxInk = (color) => String(color).startsWith('rgb('); // only the ADX lines are drawn in these
/** What the chart shows of the ADX: parts: its strokes [{ color, w, dash, pts }], dots: [{ x, y, r, hollow, color }], chevrons: [{ x, y, up, color, disc: the radius of the disc it is on }], pies: the circles that fill up [{ x, y, p, color }], its words. */
function adxSaid({ c, L }) {
  const mine = [...c.fills.map((f) => ({ ...f, fill: true })), ...c.strokes].filter((q) => adxInk(q.color) && q.y1 >= L.chart.y && q.y0 <= L.chart.y + L.chart.h).sort((a, b) => a.at - b.at).map((q, i, all) => ({ ...q, after: q.group > all[0].group })); // (the lines are drawn first, the marks after them)
  const chevron = (q) => q.after && !q.fill, open = mine.filter((q) => !q.round), pies = open.filter((q) => q.after && q.fill).map((q) => ({ x: q.pts[0][0], y: q.pts[0][1], p: Math.round(100 * q.turn), color: q.color }));
  return {
    pies,
    parts: open.filter((q) => !q.after).map((q) => ({ color: q.color, w: q.width, dash: q.dash.length > 0, pts: q.pts })),
    chevrons: open.filter(chevron).map((q) => ({ x: q.pts[1][0], y: q.pts[1][1], up: q.pts[1][1] < q.pts[0][1], color: q.color, disc: (1.25 / 0.55) * (q.pts[2][0] - q.pts[1][0]) })),
    dots: mine.filter((q) => q.round && !pies.some((p) => p.x === q.round.x && p.y === q.round.y)).map((q) => ({ ...q.round, hollow: !q.fill, color: q.color, after: q.after })),
    words: c.texts.filter((t) => DEPTH.test(t.str) || t.str === 'ADX'), // (no name of a depth is written anywhere)
  };
}
/** The strokes that arrive at the middle x of a candle from the one before it, in a lane (1 under the candle, −1 over it), the nearest to the candle first. */
const arriving = (said, x, lane, k) => said.parts.filter((q) => Math.abs(q.pts.at(-1)[0] - x) < 0.01).map((q) => ({ ...q, y: q.pts.at(-1)[1] }))
  .filter((q) => (lane > 0 ? q.y > (k.y0 + k.y1) / 2 : q.y < (k.y0 + k.y1) / 2)).sort((a, b) => lane * (a.y - b.y));
/**
 * What a depth's state should look like, said here a second time: per lane { sign: 'line' (a side: solid), 'none' (grey hair), 'dots' (forming),
 * dot: 'full' | 'ring' | null }.
 */
function lanesOf(q) {
  const out = {};
  if (q.side) {
    out[q.side] = { sign: 'line', dot: q.phase === 'start' ? 'full' : null };
    if (q.phase === 'start' && q.was === -q.side) out[-q.side] = { sign: 'line', dot: 'ring', gone: true };
  } else {
    out[q.last || 1] = { sign: 'none', dot: q.phase === 'end' ? 'ring' : null };
    if (q.to) out[q.to] = { sign: 'dots', dot: null };
  }
  return out;
}
/** Where things are in a picture: slot, mid(t) (the middle x of the candle opened at t), candles: [{ x, y0, y1 }] (wick and all), right: the candles' right edge. */
function placesOf(x, { c, L }) {
  const slot = L.view?.slot ?? Math.max(5, 0.4 * L.line), body = Math.max(1, slot * CANDLE_BODY), byX = new Map();
  for (const q of c.rects.filter((k) => [COLORS.bull, COLORS.bear, COLORS.na].includes(k.color) && k.w <= body + e)) {
    const key = Math.round((q.x + q.w / 2) * 100), k = byX.get(key) ?? { x: q.x + q.w / 2, y0: Infinity, y1: -Infinity };
    byX.set(key, { ...k, y0: Math.min(k.y0, q.y), y1: Math.max(k.y1, q.y + q.h) });
  }
  const bodies = c.rects.filter((k) => [COLORS.bull, COLORS.bear, COLORS.na].includes(k.color) && Math.abs(k.w - body) < e);
  const candles = [...byX.values()].sort((a, b) => a.x - b.x), run = L.view ? L.view.x1 - slot / 2 + L.view.offset * slot : candles.at(-1).x;
  return { slot, candles, bodies, mid: (t) => run - ((x.T - t) / M5) * slot, right: L.view?.x1 ?? run + slot / 2 };
}
const SIDE = { 1: TREND_COLORS.bull, [-1]: TREND_COLORS.bear, 0: TREND_COLORS.na };
/** The three marks of the M5 chip under the chart, Micro · Middle · Main: { up, color, look: 'on' (solid), 'risk' (solid, amber rim), 'out' (hollow), 'form' (hollow, dashed) } or null (a bar: no side). */
function chipMarks({ c, L }) {
  const r = L.rows[1], label = c.texts.filter((t) => t.str === 'M5' && t.y0 >= r.y && t.y1 <= r.y + r.h).at(-1), next = c.texts.find((t) => t.str === 'M15' && t.y0 >= r.y && t.y1 <= r.y + r.h);
  const mine = (q) => q.x0 > label.x1 && q.x1 < next.x0 && q.y0 >= r.y && q.y1 <= r.y + r.h, tris = [...c.fills.map((q) => ({ ...q, fill: true })), ...c.strokes].filter((q) => mine(q) && q.pts.length === 3), mids = new Map();
  for (const q of tris) { const x = q.pts[0][0].toFixed(2); mids.set(x, [...(mids.get(x) ?? []), q]); }
  for (const q of c.fills.filter((b) => mine(b) && b.pts.length === 9 && b.y1 - b.y0 < 0.1 * L.line)) mids.set(((q.x0 + q.x1) / 2).toFixed(2), null);
  return [...mids].sort((a, b) => a[0] - b[0]).map(([, q]) => q && { up: q[0].pts[0][1] < q[0].pts[1][1], color: q[0].color, look: q[0].fill ? (q.some((z) => z.color === TREND_COLORS.warn) ? 'risk' : 'on') : q[0].dash.length ? 'form' : 'out' }); // (a confirmed one has a white rim)
}
/** A depth's state made up: its side, phase and what else is changed. */
const Q = (side, phase = side ? 'steady' : 'flat', o = {}) => ({ v: side * 1.1, side, was: side, to: 0, level: 3 * side, phase, way: null, fast: 0, last: side, age: 9, more: false, strength: side ? 79 : 9, ...o });
const rowWith = (x, micro, middle, main) => ({ t: x.adx.t, micro, middle, main: { ...main, risk: atRiskSaid(middle, main) } });
/** What is amber, said here a second time: Main while it is at risk (it ends, Middle is against it, or it has weakened to an ordinary noise); without a Main, Middle while it runs out; Micro never. */
const atRiskSaid = (middle, main) => Boolean(main.side) && (main.phase === 'ending' || middle.side * main.side < 0 || (main.phase === 'weakening' && Math.abs(main.v) < 0.6));
const amberSaid = (row) => ({ micro: false, middle: !row.main.side && ['weakening', 'ending'].includes(row.middle.phase), main: Boolean(row.main.side) && row.main.risk });
const sides = (micro, middle, main) => ({ t: 1, micro: Q(micro), middle: Q(middle), main: Q(main) });
/** A structure as the engine gives it, its breaks at given candles of the moment (how many back from the newest finished one). */
function struct(x, { choch, bos }) {
  const at = (k) => x.done.at(-1 - k), br = (b) => b && { dir: b.dir, price: b.price ?? at(b.back).c, from: at(b.back + (b.long ?? 6)).t, t: at(b.back).t };
  return { choch: choch?.dir ?? 0, bos: bos?.dir ?? 0, chochT: choch ? at(choch.back).t : null, bosT: bos ? at(bos.back).t : null, chochBreak: br(choch) ?? null, bosBreak: br(bos) ?? null };
}

/** A trendline row of n lines, as wide as they get. */
const tlRow = (n) => ({ lines: Array.from({ length: n }, (_, i) => ({ d: i % 2 ? -1 : 1, st: 'broken', n: 5, x: -12.4, live: null, sure: true, fails: 2 })) });

// ---------- (a) the chart and the M5 card are the same ----------

test('the chart says of I and E exactly what the M5 cards of the E / I line say: the same breaks, sides, lit and grey; in the floating window at every shape and on the dashboard', () => {
  let words = 0, lit = 0;
  for (const T of MOMENTS) {
    const x = moment(T);
    for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 0.75, { offset: 0 }]]) {
      const m = model(x, { where }), said = saidOf(draw(m, view, aspect)), card = cardSays(m);
      assert.deepEqual(said, card, `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`);
      words += Object.keys(said).length; lit += Object.values(said).filter(Boolean).length;
      for (const n of [0, 1, 3]) assert.deepEqual(saidOf(draw({ ...m, trendlineRows: { M1: tlRow(n), M15: tlRow(3 - n) } }, view, aspect)), card, `with the M1 and M15 rows: ${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`);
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

/** How a depth's mark on the chip should look, said here a second time: as chipMarks gives it. */
function chipWant(q, amber) {
  const to = q.side || q.to;
  if (!to) return null;
  const look = !q.side ? 'form' : q.phase === 'ending' ? 'out' : amber ? 'risk' : 'on';
  return { up: to > 0, color: look === 'out' && amber ? TREND_COLORS.warn : SIDE[to], look };
}

test('for every mix of states the M5 chip\'s three marks (way, colour, solid or hollow, amber); the strengths are written nowhere, and without a chance there is no number, on the chip or on the chart; no name', () => {
  const x = moment(MOMENTS[0]), ambers = new Set(), kinds = [Q(1), Q(-1), Q(0), Q(1, 'start'), Q(-1, 'weakening', { v: -0.5 }), Q(1, 'weakening'), Q(-1, 'ending'), Q(1, 'ending'), Q(0, 'forming', { to: 1 }), Q(0, 'forming', { to: -1 }), Q(0, 'end')];
  for (const [i, a] of kinds.entries()) for (const [j, b] of kinds.entries()) {
    const M = rowWith(x, a, b, kinds[(i + 2 * j) % kinds.length]), r = draw(model(x, { trend: { ...x.trend, M5: M } })), amber = amberSaid(M);
    assert.deepEqual(chipMarks(r), TREND_DEPTHS.map((d) => chipWant(M[d], amber[d])), TREND_DEPTHS.map((d) => `${d} ${M[d].phase} ${M[d].side}`).join());
    for (const d of TREND_DEPTHS) if (amber[d]) ambers.add(`${d} ${M[d].phase}`);
    assert.equal(r.c.texts.filter((t) => t.str === '79').length, 0, 'no strength');
    assert.deepEqual([trustSaid(r), chipNumbers(r)], [{}, []], 'no chance: no number');
    assert.equal(adxSaid(r).words.length, 0, 'no names');
  }
  assert.deepEqual([...ambers].sort(), ['main ending', 'main start', 'main steady', 'main weakening', 'middle ending', 'middle weakening']);
});

/** The numbers in the lines, by their sizes: { micro: { p, x0, x1, y0, y1, color, size }, … }. */
function trustSaid({ c, L }) {
  const out = {};
  c.texts.forEach((t, i) => {
    const d = TREND_DEPTHS.find((k) => Math.abs(t.size - TRUST_SIZE[k] * L.line) < 0.06), next = c.texts[i + 1];
    if (!d || !/^\d{1,2}$/.test(t.str) || next?.str !== '%' || Math.abs(next.size - 0.68 * t.size) > 0.11 || !inChart(L, t)) return;
    assert.ok(!out[d], `${d} once`);
    out[d] = { p: Number(t.str), x0: t.x0, x1: next.x1, y0: t.y0 + 0.1 * t.size, y1: t.y1 - 0.1 * t.size, color: t.color, size: t.size };
  });
  return out;
}
/** The numbers on the M5 chip, from the left. */
function chipNumbers({ c, L }) {
  const r = L.rows[1], own = c.texts.filter((t) => t.y0 >= r.y && t.y1 <= r.y + r.h), a = own.filter((t) => t.str === 'M5').at(-1), b = own.find((t) => t.str === 'M15');
  return own.filter((t) => /^\d{1,2}$/.test(t.str) && t.x0 > a.x1 && t.x1 < b.x0).sort((p, q) => p.x0 - q.x0).map((t) => Number(t.str));
}

test('how sure each line is stands at its head: the very numbers of the M5 chip, Micro\'s the smallest, Main\'s the largest, inside the chart, none on another; nothing else of the chart moves for them', () => {
  assert.ok(TRUST_SIZE.micro < TRUST_SIZE.middle && TRUST_SIZE.middle < TRUST_SIZE.main && TRUST_SIZE.main < 0.3, 'all smaller than the smallest words of the chart');
  let n = 0, free = 0, near = 0;
  for (const T of MOMENTS) for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 0.75, { offset: 0 }]]) {
    const x = moment(T), last = x.adx.rows.at(-1), r = draw(model(x, { where }), view, aspect), at = `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`, said = trustSaid(r);
    const want = TREND_DEPTHS.map((d) => trustOf(last[d]));
    assert.deepEqual(TREND_DEPTHS.map((d) => said[d]?.p), want.map((q) => q?.p), at);
    assert.deepEqual(chipNumbers(r), want.flatMap((q) => (q ? [q.p] : [])), `${at}: the chip says the same`);
    TREND_DEPTHS.forEach((d, i) => { if (want[i]) assert.equal(said[d].color === TREND_COLORS.sure, want[i].sure, `${at} ${d}: white is CONFIRMED`); });
    const list = Object.entries(said), over = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5;
    const head = placesOf(x, r).mid(last.t);
    for (const [d, q] of list) {
      n++;
      assert.ok(q.x0 >= r.L.chart.x - 1 && q.y0 >= r.L.chart.y - 1 && q.y1 <= r.L.chart.y + r.L.chart.h + 1, `${at} ${d}: inside`);
      for (const [e2, p] of list) assert.ok(e2 === d || !over(q, p), `${at}: ${d} on ${e2}`);
      if (!r.c.texts.some((t) => t.size >= 0.27 * r.L.line && inChart(r.L, t) && over(q, { x0: t.x0, x1: t.x1, y0: t.y0 + 0.14 * t.size, y1: t.y1 - 0.14 * t.size }))) free++;
      if (head - q.x1 < 1.5 * r.L.line) near++;
    }
    // the same picture without the chances: every call of the chart is there in the same order, the numbers only come in between
    const no = (row) => ({ ...row, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, { ...row[d], up: null, down: null }])) }), bare = draw(model(x, { where, trend: { ...x.trend, M5: no(last) }, adx: { ...x.adx, rows: x.adx.rows.map(no) } }), view, aspect);
    const calls = (p) => p.c.calls.filter((q) => q.y1 < p.L.chart.y + p.L.chart.h).map((q) => q.say.join()), all = calls(r); let k = 0;
    for (const q of calls(bare)) { while (k < all.length && all[k] !== q) k++; assert.ok(k < all.length, `${at}: ${q} has moved`); k++; }
    assert.deepEqual(trustSaid(bare), {});
  }
  assert.ok(n > 400, `${n} numbers looked at`);
  assert.ok(free > 0.97 * n && near > 0.85 * n, `${n}: ${free} on no word, ${near} near the head`);
});

test('a chart scrolled back to older candles has no number: it says how sure the lines are now', () => {
  for (const T of MOMENTS.slice(0, 8)) assert.deepEqual(trustSaid(draw(model(moment(T), { where: 'board' }), { offset: 40 }, 1)), {});
});

test('the ADX at real moments: the lines end in the very row the card is made of, and at the newest finished candle each line looks like it: in the floating window at every shape and on the dashboard', () => {
  let lines = 0;
  for (const T of MOMENTS) {
    const x = moment(T), t = trendOf(x.trend), last = x.adx.rows.at(-1);
    assert.equal(x.adx.t, x.done.at(-1).t);
    for (const d of TREND_DEPTHS) assert.equal(t.M5[d], last[d], 'one state, not two');
    for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 0.75, { offset: 0 }]]) {
      const r = draw(model(x, { where }), view, aspect), said = adxSaid(r), at = `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)}`, chip = chipMarks(r);
      TREND_DEPTHS.forEach((d, i) => {
        assert.deepEqual(chip[i], chipWant(last[d], amberSaid(last)[d]), `${at} ${d}`);
        assert.equal(chip[i]?.up ?? null, last[d].side || last[d].to ? (last[d].side || last[d].to) > 0 : null, at);
      });
      lines += looksRight(x, r, said, x.done.length - 1, at);
    }
  }
  assert.ok(lines > 500, `${lines} lines looked at`);
});

/**
 * At finished candle i of the moment: every line that arrives there from the candle before it is on its side of the candle, in the order Micro, Middle,
 * Main from the candle outwards, and has the colour, width and marks its own state asks for. Returns how many lines arrived (seen: the phases met).
 */
function looksRight(x, r, said, i, at, seen = {}) {
  const { mid, candles } = placesOf(x, r), run = i === x.done.length, t = run ? x.T : x.done[i].t, px = mid(t), k = candles.find((q) => Math.abs(q.x - px) < 0.5), byT = rowsOf(x), row = byT.get(t), prev = byT.get(t - M5);
  if (!row || !prev || !k) return 0;
  let n = 0;
  for (const lane of [1, -1]) {
    const here = TREND_DEPTHS.map((d) => ({ d, q: row[d], L: lanesOf(row[d])[lane], P: lanesOf(prev[d])[lane], amber: amberSaid(row)[d], was: amberSaid(prev)[d] })).filter((z) => z.L);
    const lines = arriving(said, px, lane, k), want = here.filter((z) => z.P && z.L.sign !== 'dots');
    const cuts = want.filter((z) => z.L.dot === 'ring').length; // (where price jumped through it, it stopped a candle earlier)
    assert.ok(lines.length <= want.length && lines.length >= want.length - cuts, `${at}: ${lines.length} lines, ${want.length} states`);
    if (lines.length === want.length) want.forEach((z, j) => {
      const l = lines[j], own = inkOf(SIDE[z.q.side]), hair = 0.03 * r.L.line;
      n++; seen[`${z.d} ${z.q.phase}`] = 1;
      if (run) assert.ok(l.dash, `${at}: the running candle's is dashed`); else assert.ok(!l.dash, at);
      if (z.L.sign === 'none') assert.ok(l.w <= hair && l.color !== own, `${at} ${z.d}: a thin grey one`);
      else if (z.L.gone) { // straight to the other side: only Main's end is amber
        const side = inkOf(SIDE[lane]);
        if (z.d === 'main') assert.ok(far(l.color, AMBER) < far(l.color, side), `${at} ${z.d}: ${l.color}`);
        else if (!z.was) assert.equal(l.color, side, `${at} ${z.d}`);
      }
      else {
        assert.ok(l.w > 0.4 * hair, `${at} ${z.d}`);
        if (z.amber) { // amber; on the way to it on its first candle
          seen[`${z.d} amber`] = 1;
          if (z.was) assert.equal(l.color, AMBER, `${at} ${z.d}`);
          else assert.ok(far(l.color, AMBER) < far(l.color, own), `${at} ${z.d}: ${l.color}`);
        } else if (!z.was) assert.equal(l.color, own, `${at} ${z.d} ${z.q.phase}`);
        else assert.ok(far(l.color, own) < far(l.color, AMBER), `${at} ${z.d}: ${l.color}`);
      }
    });
    // the dots: a full one where a side starts, a ring where one ended, small ones while it forms; on the running candle, for what comes or goes there,
    // a circle filled as far as it is likely to stay so (src/analyzers/trendSoon.js), grey for a side that goes
    const big = said.dots.filter((q) => q.after && Math.abs(q.x - px) < 0.01 && (lane > 0 ? q.y > k.y0 : q.y < k.y1)).sort((a, b) => lane * (a.y - b.y));
    const stay = (z) => (run && !z.L.gone ? stayOf(z.d, prev[z.d], z.q, LEFT) : null), marks = here.filter((z) => z.L.dot && !stay(z)).map((z) => z.L.dot), pies = said.pies.filter((q) => Math.abs(q.x - px) < 0.01 && (lane > 0 ? q.y > k.y0 : q.y < k.y1)).sort((a, b) => lane * (a.y - b.y));
    assert.deepEqual(pies.map((q) => [q.p, q.color]), here.filter((z) => z.L.dot && stay(z)).map((z) => [stay(z).p, inkOf(SIDE[z.q.side])]), `${at}: circles of lane ${lane}`);
    for (const q of pies) seen[q.color === inkOf(SIDE[0]) ? 'goes' : 'comes'] = 1;
    assert.deepEqual(big.filter((q) => !said.chevrons.some((v) => Math.abs(v.x - px) < 0.01 && Math.abs(v.y - q.y) < q.r && Math.abs(v.disc - q.r) < 1e-6)).map((q) => (q.hollow ? 'ring' : 'full')), marks, `${at}: dots of lane ${lane}`);
    const small = said.dots.filter((q) => !q.after && Math.abs(q.x - px) < 0.01 && (lane > 0 ? q.y > k.y0 : q.y < k.y1));
    assert.equal(small.length, here.filter((z) => z.L.sign === 'dots').length, `${at}: forming`);
    for (const z of here) if (z.L.sign === 'dots') seen[`${z.d} forming`] = 1;
    if (z0(here)) seen.start = 1;
  }
  const push = TREND_DEPTHS.filter((d) => row[d].fast), up = said.chevrons.filter((v) => Math.abs(v.x - px) < 0.01);
  assert.equal(up.length, 2 * push.length, `${at}: FAST CHANGE marks`);
  assert.deepEqual(up.map((v) => v.up).sort(), push.flatMap((d) => [row[d].fast > 0, row[d].fast > 0]).sort(), `${at}: they point the way price went`);
  if (push.length) seen.fast = 1;
  return n;
}
const AMBER = inkOf(TREND_COLORS.warn);
const far = (a, b) => { const [p, q] = [a, b].map((c) => c.match(/\d+/g).map(Number)); return Math.hypot(...p.map((v, i) => v - q[i])); };
const z0 = (here) => here.some((z) => z.L.dot === 'full');
const rowsOf = (x) => new Map([...x.adx.rows, ...x.adx.ahead].map((r) => [r.t, r]));

test('each ADX line has one point per candle and shows step by step what its depth does: dots forming, a filled dot at the start, thicker, amber while Main is at risk, a ring at the end, grey without a side; a double chevron at a FAST CHANGE; dashed on the running candle, a filling circle for what comes or goes there', () => {
  const seen = {}; let n = 0;
  for (const T of MOMENTS) for (const [where, view, aspect] of [['pip', undefined, 16 / 9], ['pip', undefined, 0.75], ['board', { offset: 0 }, 1], ['board', { offset: 7 }, 1], ['board', { offset: 0, slot: 14 }, 1]]) {
    const x = moment(T), r = draw(model(x, { where }), view, aspect), said = adxSaid(r), { mid, right, candles } = placesOf(x, r);
    for (let i = x.done.length; i > 520; i--) {
      const px = mid(i === x.done.length ? x.T : x.done[i].t);
      if (px > right - 1) continue;
      if (px < candles[0].x + 1) break; // (the first candle has none before it)
      n += looksRight(x, r, said, i, `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)} ${JSON.stringify(view)} candle ${i}`, seen);
    }
  }
  assert.ok(n > 6000, `${n} lines looked at`);
  for (const d of TREND_DEPTHS) for (const phase of ['flat', 'end', 'rising', 'steady', 'weakening', 'ending']) assert.ok(seen[`${d} ${phase}`], `${d} ${phase} is among the real moments`);
  assert.ok(seen['middle forming'] && seen['main forming'] && !seen['micro forming'] && seen.start && seen.fast);
  assert.ok(seen['main amber'] && seen['middle amber'] && !seen['micro amber']);
  assert.ok(seen.comes && seen.goes);
});

/** The strokes of the CONFIRMED core on the chart (white, under the candles): each { x: where it ends, y, w, pts }. */
const coresOf = ({ c, L }) => c.strokes.filter((q) => q.color === TREND_COLORS.sure && !q.round && q.y1 >= L.chart.y && q.y0 <= L.chart.y + L.chart.h).map((q) => ({ x: q.pts.at(-1)[0], y: q.pts.at(-1)[1], w: q.width, pts: q.pts, at: q.at }));
test('CONFIRMED on the chart: a white core in the line exactly on the candles whose row says so, on the line itself and thinner than it, under the candles, never on the running one; nothing else is different', () => {
  let n = 0;
  for (const T of MOMENTS) for (const [where, view, aspect] of [['pip', undefined, 16 / 9], ['board', { offset: 0 }, 1], ['board', { offset: 7 }, 1]]) {
    const x = moment(T), m = model(x, { where }), r = draw(m, view, aspect), said = adxSaid(r), cores = coresOf(r), { mid, right, candles } = placesOf(x, r), byT = rowsOf(x), name = `${new Date(T).toISOString()} ${where}`;
    for (const k of candles) {
      const b = [...x.done.slice(-499), x.running].find((q) => Math.abs(mid(q.t) - k.x) < 0.5), row = b && byT.get(b.t), here = cores.filter((q) => Math.abs(q.x - k.x) < 0.5);
      if (!row || k.x < candles[0].x + 1 || k.x > right) continue;
      // (a side's first candle on its way over or under the candles has a dot and no line that comes to it, so no core either)
      const before = byT.get(b.t - M5), want = b.t === x.T || !before ? [] : TREND_DEPTHS.filter((d) => row[d].confirmed && lanesOf(before[d])[row[d].side]);
      assert.equal(here.length, want.length, `${name} ${new Date(b.t).toISOString()}: ${want}`);
      for (const q of here) {
        const line = said.parts.filter((l) => Math.abs(l.pts.at(-1)[0] - q.x) < 0.01 && Math.abs(l.pts.at(-1)[1] - q.y) < 0.01);
        assert.equal(line.length, 1, `${name}: it ends where its line does`);
        assert.ok(q.w < 0.6 * line[0].w && !line[0].dash, `${name}: ${q.w} in ${line[0].w}`);
        n++;
      }
    }
    // the same picture without the grade: the very same calls but for the cores (and the card's own line)
    const no = (row) => ({ ...row, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, { ...row[d], confirmed: false }])) }), plain = draw({ ...m, adx: { ...m.adx, rows: m.adx.rows.map(no) } }, view, aspect), strip = (p) => p.c.strokes.filter((q) => q.color !== TREND_COLORS.sure).map(({ at, ...q }) => q);
    assert.equal(coresOf(plain).length, 0, name);
    assert.deepEqual(strip(r), strip(plain)); assert.deepEqual(r.c.rects.length, plain.c.rects.length); assert.deepEqual(r.c.texts.map((t) => t.str), plain.c.texts.map((t) => t.str));
  }
  assert.ok(n > 150, `${n} cores looked at`);
});

test('the stronger a depth, the thicker its line; Main the thickest of the three and the furthest from the candles, Micro the nearest; a bearish one over the candles', () => {
  const x = moment(MOMENTS[1]);
  const at = (v) => {
    const q = Q(Math.sign(v), 'steady', { v }), adx = { t: x.adx.t, rows: x.adx.rows.map((row) => ({ t: row.t, micro: q, middle: q, main: q })), ahead: [] };
    const r = draw(model(x, { where: 'board', bare: true, smc: null, adx, trend: { ...x.trend, M5: adx.rows.at(-1) } }), { offset: 0 }, 1), { mid, candles } = placesOf(x, r), px = mid(x.done.at(-3).t), k = candles.find((c) => Math.abs(c.x - px) < 0.5);
    return { k, l: arriving(adxSaid(r), px, Math.sign(v), k) };
  };
  for (const side of [1, -1]) {
    const [weak, mid, strong] = [0.3, 0.9, 1.9].map((v) => at(side * v));
    for (const i of [0, 1, 2]) assert.ok(weak.l[i].w < mid.l[i].w && mid.l[i].w < strong.l[i].w);
    assert.ok(strong.l[0].w < strong.l[1].w && strong.l[1].w < strong.l[2].w);
    assert.equal(strong.l.length, 3);
    assert.ok(strong.l.every((q) => (side > 0 ? q.y - q.w / 2 > strong.k.y1 - 0.1 : q.y + q.w / 2 < strong.k.y0 + 0.1)));
  }
});

test('what is drawn never moves later: on one price scale a closed candle\'s point and the line to it from the candle before are the very same whatever comes after it (more candles, the running one, none)', () => {
  let n = 0;
  for (const T of MOMENTS.slice(0, 8)) {
    const x = moment(T), all = [...x.done, x.running], slot = 30, area = { x: 0, y: 0, w: 1500, h: 900 }, hi = Math.max(...all.slice(-60).map((b) => b.h)), lo = Math.min(...all.slice(-60).map((b) => b.l)), span = hi - lo;
    const py = (p) => 300 + ((hi - p) / span) * 300, colors = { ...TREND_COLORS, bg: COLORS.bg }; // (room above and below: the lines never meet the chart's edge)
    /** The picture when the newest candle was the k-th from the end, its places from the left of the timeline. */
    const then = (k) => {
      const list = all.slice(0, all.length - k), last = list.at(-1).t, rows = x.adx.rows.filter((r) => r.t <= last), ahead = last === x.T ? x.adx.ahead : [], row = rows.at(-1), off = (all.length - 45) * slot;
      const plan = adxPlan(null, adxOf(row, { t: row.t, rows, ahead }), { all: list, i0: 0, midOf: (i) => i * slot - off, slot, slot0: slot, area, right: 1500, line: 79, lines: [] }), at = adxPlace(plan, py, colors), out = new Map();
      for (const { d, lane, pts } of at) pts.forEach((p, i) => { const b = plan.points[i].b; if (b.t === x.T || i < 3 || p.x < 100) return; out.set(`${d} ${lane} ${b.t}`, p.t ? [p.y, p.t.kind, p.t.w, p.t.rgb.join(), p.t.dot, p.t.fast, p.cut, ...(pts[i - 1].t ? [0.2, 0.5, 0.8].map((s) => adxBetween(pts, i - 1, s).y) : [])] : null); });
      return out;
    };
    const now = then(0);
    for (const k of [1, 2, 3, 7, 20]) for (const [key, was] of then(k)) {
      const is = now.get(key); if (is === undefined) continue; n++;
      assert.equal(is === null, was === null, key);
      was?.forEach((v, i) => (typeof v === 'number' ? assert.ok(Math.abs(v - is[i]) < 0.02, `${key}: ${v} ${is[i]}`) : assert.equal(is[i], v, key)));
    }
  }
  assert.ok(n > 5000, `${n}`);
});

test('what the chip does not know is not on the chart: no M5 row, a broken one, other candles than the card\'s', () => {
  const x = moment(MOMENTS[0]);
  const none = (o) => { const s = adxSaid(draw(model(x, o))); assert.deepEqual([s.parts.length, s.dots.length, s.words.length], [0, 0, 0]); };
  none({ trend: { ...x.trend, M5: null }, adx: x.adx });
  none({ trend: { ...x.trend, M5: rowWith(x, Q(1), Q(1), Q(1, 'steady', { strength: 400 })) }, adx: x.adx });
  none({ adx: null });
  none({ adx: { ...x.adx, t: x.T } });
  none({ adx: { ...x.adx, rows: [] } });
  none({ adx: { ...x.adx, rows: x.adx.rows.slice(0, -1) } });
  const m = model(x); delete m.trend; // the trend line missing altogether
  assert.equal(adxSaid(draw(m)).parts.length, 0);
});

test('at the chart\'s top left stands the volatility, where the depths\' names were: whatever the depths do, at every shape and on the dashboard, no name of them is anywhere', () => {
  for (const T of MOMENTS) for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 1, { offset: 30, slot: 12 }]]) {
    const r = draw(model(moment(T), { where }), view, aspect), first = r.c.texts.filter((t) => t.y0 >= r.L.chart.y - e && t.y0 < r.L.chart.y + 0.1 * r.L.line && t.x0 < r.L.chart.x + 1);
    assert.deepEqual(first.map((t) => t.str), ['VOL']);
    assert.equal(adxSaid(r).words.length, 0);
  }
});

// ---------- (b) nothing of M1 or M15 on the chart ----------

test('whatever M1 and M15 are (structure, trend, unknown), the chart is the same call for call: floating window and dashboard', () => {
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
      assert.ok(was.some((s) => s.includes('VOL')) && was.length > 100, `the chart is among the calls compared: ${was.length}`);
      for (const o of ways) {
        const other = draw(model(x, { where, ...o }), view, aspect);
        assert.deepEqual(chartCalls(other), was);
        if (other.c.calls.length !== lines) changed++;
      }
    }
  }
  assert.ok(changed > 20, 'the lines under the chart did change');
});

test('src/main.js gives the chart M5\'s own values, the card\'s: one reading for both, and nothing of M1 or M15', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /chart: chartOf\(recent, running, 'M5', ses\.ranges, left, ses\.smc\), smc: smcOf\(\{ \.\.\.structures\.value\(\), M5: ses\.smc \}\)/, 'the chart and the card: one value');
  assert.match(main, /boardChart = \{[^}]*structure: ses\.smc, adx \}/);
  assert.match(main, /const \{ rows, adx \} = trends\.value\(\{ now: market\.now\(\), m5: fresh \? \{ history: e\.ctx\.history, running \} : null \}\);/, 'one reading for both');
  assert.match(main, /trend: trendOf\(rows, trends\.card\(\{ now: market\.now\(\), m5: m5Candles\(e\) \}\)\.hint\), adx: adx && \{ \.\.\.adx, rows: adx\.rows\.slice\([^)]*\) \}/, 'the floating window: its newest candles, the card\'s hint from the same feed');
  assert.match(main, /const m5Candles = \(e\) => \(e\.session && e\.ctx\?\.openTime === e\.session\.openTime \? \{ history: e\.ctx\.history \} : null\);/, 'the hint reads the very candles');
  assert.match(main, /b\.structure\), adx: b\.adx \}/, 'the dashboard: every candle');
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

test('the ADX lines never cover a candle\'s body or its own candle\'s wick, the volatility\'s row or the chart\'s bottom, and are behind the candles, in the floating window and on the dashboard', () => {
  let n = 0;
  for (const T of MOMENTS) for (const [where, aspect, view] of [...SHAPES.map((a) => ['pip', a]), ['board', 1, { offset: 0 }], ['board', 1, { offset: 5 }], ['board', 1, { offset: 0, slot: 60 }], ['board', 1, { offset: 0, slot: 9 }], ['board', 1, { offset: 0, slot: 4 }]]) {
    const x = moment(T), r = draw({ ...model(x, { where }), vol: volOf({ level: 4, trend: 1, spike: true }) }, view, aspect), { c, L } = r, said = adxSaid(r), { candles, bodies, right } = placesOf(x, r), at = `${new Date(T).toISOString()} ${where} ${aspect.toFixed(2)} ${JSON.stringify(view)}`;
    assert.ok(candles.length > 5 && said.parts.length >= 3, at);
    const word = c.texts.find((t) => t.str === 'VOLATILE'), vol = { x1: word.x1 + 2.8 * word.size, y1: word.y1 }, floor = L.chart.y + L.chart.h, // (the row at its widest: its arrows reach 2.8 letters beyond the word)
       half = (bodies[0]?.w ?? 1) / 2, slot = placesOf(x, r).slot;
    const by = new Map(bodies.map((b) => [Math.round((b.x + half) / slot - (bodies[0].x + half) / slot), b]));
    for (const q of said.parts) for (const [px, y] of q.pts) {
      if (px < L.chart.x || px > right) continue;
      n++;
      const b = by.get(Math.round((px - bodies[0].x - half) / slot)), k = candles.find((z) => Math.abs(z.x - px) < 0.01);
      if (b && px > b.x + 1e-6 && px < b.x + b.w - 1e-6) { // (the thin grey one may pass behind a corner of a body when zoomed in: 4 % of a line at most)
        const room = q.w > 0.03 * L.line ? 1 : 0.04 * L.line;
        assert.ok(y + q.w / 2 <= b.y + room || y - q.w / 2 >= b.y + b.h - room, `${at}: over a body at ${px.toFixed(0)}`);
      }
      if (k) assert.ok(y - q.w / 2 > k.y1 - 0.1 || y + q.w / 2 < k.y0 + 0.1, `${at}: on its own candle`);
      if (px < vol.x1) assert.ok(y - q.w / 2 > vol.y1 - 0.5, `${at}: in the volatility's row`);
      assert.ok(y + q.w / 2 <= floor + 0.5, `${at}: below the chart`);
    }
    for (const d of said.dots) if (d.x - d.r > L.chart.x && d.x < right) assert.ok(d.y - d.r >= L.chart.y - 0.5 && d.y + d.r <= floor + 0.5, `${at}: a dot cut off at ${d.x.toFixed(0)}, ${d.y.toFixed(0)}`);
    for (const k of candles) if (k.x < vol.x1 && k.x > L.chart.x) assert.ok(k.y0 > vol.y1 - 0.1, `${at}: a candle in the volatility's row`);
    assert.ok(said.parts.every((q) => q.pts.length >= 2), 'behind the candles: every line is drawn before them (adxSaid)');
  }
  assert.ok(n > 100_000, `${n} places looked at`);
});

test('the CHoCH / BOS words keep clear of the ADX lines: at most one in twelve has a line behind it (every shape together), and no word is lost by it', () => {
  let words = 0, hit = 0;
  for (const T of MOMENTS) for (const aspect of SHAPES) {
    const x = moment(T), r = draw(model(x), undefined, aspect), plain = draw(model(x, { adx: NO_KEY }), undefined, aspect), said = adxSaid(r), own = (q) => q.c.texts.filter((t) => WORD.test(t.str));
    assert.equal(own(r).length, own(plain).length);
    for (const t of own(r)) {
      words++;
      if (said.parts.some((q) => q.w > 0.03 * r.L.line && q.pts.some(([px, y]) => px > t.x0 && px < t.x1 && y + q.w / 2 > t.y0 && y - q.w / 2 < t.y1))) hit++;
    }
  }
  assert.ok(words > 300 && hit <= words / 12, `${hit} of ${words}`);
  assert.ok(adxSegments([{ pts: [{ x: 0, y: 1, lane: 1, t: { kind: 'line' } }, { x: 9, y: 4, lane: 1, t: { kind: 'none' } }] }]).length === 0, 'the thin grey ones are not in the way');
});

test('the dashboard: scrolled, zoomed and with its price scale dragged, the ADX lines and the structure lines stay with their candles', () => {
  const x = moment(MOMENTS[3]), price = x.done.at(-8).h;
  const smc = { internal: null, external: struct(x, { bos: { dir: 1, back: 7, long: 5, price } }) };
  const at = (view) => {
    const r = draw(model(x, { smc, where: 'board', bare: true }), view, 1), { c, L } = r, V = L.view, { hi, lo } = V.price ?? V.fit;
    const line = c.bars.find((b) => b.color === COLORS.bull && Math.abs(b.h - 0.04 * L.line) < 0.01 && b.w > 3 * b.h);
    const py = (p) => L.chart.y + ((hi - p) / (hi - lo)) * L.chart.h;
    const mid = (back) => V.x1 - (back + 1) * V.slot - V.slot / 2 + V.offset * V.slot; // the middle of the candle `back` from the newest finished one
    return { r, said: adxSaid(r), line, py, mid, V, L };
  };
  const fit = at({ offset: 0 }).V.fit, h = fit.hi - fit.lo, views = [{ offset: 0 }, { offset: 1 }, { offset: 2.5 }, { offset: 0, slot: 20 }, { offset: 2, slot: 45 }, { offset: 0, price: { hi: fit.hi + 0.1 * h, lo: fit.lo + 0.1 * h } }, { offset: 0, price: { hi: fit.hi + 0.3 * h, lo: fit.lo - 0.3 * h } }];
  let checked = 0;
  for (const view of [...views, { offset: 120 }, { offset: 200.5, slot: 25 }]) {
    const { r, said, line, py, mid, V, L } = at(view), what = JSON.stringify(view);
    // the line: from its swing's candle to the breaking candle, at the swing's price
    if (view.offset < 5) {
      assert.ok(Math.abs(line.x - Math.max(L.chart.x, mid(12))) < e && Math.abs(line.x + line.w - mid(7)) < e, what);
      assert.ok(Math.abs(line.y + line.h / 2 - py(price)) < e, what);
    }
    // the lines: at every candle in the window that candle's own state, in order outwards from the candle
    for (let back = Math.floor(V.offset); mid(back) > L.chart.x + 1.5 * V.slot; back++) if (mid(back) <= V.x1) checked += looksRight(x, r, said, x.done.length - 1 - back, `${what}: ${back}`);
  }
  assert.ok(checked > 400, `${checked}`);
});

test('without the new keys the picture is what it always was: no ADX without `adx`, one structure alone as before (its words without I / E, no dashes)', () => {
  const x = moment(MOMENTS[4]), m = model(x, { adx: NO_KEY, smc: x.smc.external });
  assert.deepEqual(m.chart.lines, structureLines(x.smc.external));
  assert.ok(m.chart.lines.every((b) => b.level === undefined));
  const { c, L } = draw(m), said = adxSaid({ c, L });
  assert.deepEqual([said.parts.length, said.dots.length, said.words.length], [0, 0, 0]);
  assert.equal(c.texts.filter((t) => WORD.test(t.str)).length, 0);
});

test('the candles are drawn the same with the new drawings, only on a scale with room for the ADX lines', () => {
  for (const T of MOMENTS) {
    const x = moment(T), of = (o) => { const { c, L } = draw(model(x, { bare: true, smc: { internal: null, external: null }, ...o }));
      const slot = Math.max(5, 0.4 * L.line), w = Math.max(1, slot * CANDLE_BODY);
      return c.rects.filter((r) => [COLORS.bull, COLORS.bear].includes(r.color) && Math.abs(r.w - w) < e); };
    const now = of({}), was = of({ adx: NO_KEY });
    assert.deepEqual(now.map((r) => [r.x, r.w, r.color]), was.map((r) => [r.x, r.w, r.color]), 'the same candles, places and colours');
    const big = was.reduce((m, r, i) => (r.h > was[m].h ? i : m), 0), k = now[big].h / was[big].h; // one factor for all: the scale's
    assert.ok(k <= 1 + e && k > 0.59, `${k}`); // (0.6 when all three lines were under the candles; now they can be on both sides)
    now.forEach((r, i) => { if (was[i].h > 3) assert.ok(Math.abs(r.h - k * was[i].h) < 1.5, `${r.h} ${was[i].h * k}`); });
  }
});
