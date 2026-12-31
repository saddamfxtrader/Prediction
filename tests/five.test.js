import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fiveReading, fiveScores, FIVE } from '../src/analyzers/five.js';
import { fiveMeasures, FIVE_NEEDS } from '../src/analyzers/fiveMeasures.js';
import { FIVE_MODEL } from '../src/analyzers/fiveModel.js';
import { FiveFeed } from '../src/data/fiveFeed.js';
import { DipFeed } from '../src/data/dipFeed.js';
import { fiveOf } from '../src/ui/fiveDraw.js';
import { DIP_COLORS } from '../src/ui/dipDraw.js';
import { drawPip, chartOf, smcOf, statusOf, volOf } from '../src/ui/pipDraw.js';
import { pictureFrame } from '../src/ui/videoPip.js';
import { FiveSound, FIVE_TONES, DIP_TONES, BREAKOUT_TONES, CONFIRMED_TONES } from '../src/ui/sound.js';

/*
 * The five-minute call: the reading (src/analyzers/five.js), its feed, its place on the picture and its sound. The reading is held against what the
 * learned model said in Python on six real hours of BTCUSDT, minute by minute (research/five/sample.json).
 */
const MIN = 60_000, S = JSON.parse(readFileSync(new URL('../research/five/sample.json', import.meta.url), 'utf8')), MS = { M1: MIN, M5: 5 * MIN, M15: 15 * MIN };
const ALL = Object.fromEntries(Object.keys(MS).map((tf) => [tf, S[tf].rows.map(([m, o, h, l, c, v, bv]) => ({ t: S[tf].from + m * MIN, o, h, l, c, v, bv }))]));
const done = (tf, T, n = 999) => ALL[tf].filter((b) => b.t + MS[tf] <= T).slice(-n), TIMES = S.says.map((_, i) => S.start + i * MIN);
const read = (T) => fiveReading(done('M1', T), done('M15', T), done('M5', T), T), WANT = new Map(S.says.map(([score, side, grade], i) => [TIMES[i], side ? { side, grade } : null]));
const READ = new Map(TIMES.map((T) => [T, read(T)])), first = (f) => TIMES.find((T) => READ.get(T) && f(READ.get(T), T));

test('the page reads what was learned: the same number, side and grade in each of the 360 minutes, on the 999 candles it keeps', () => {
  let called = 0;
  TIMES.forEach((T, i) => {
    const x = READ.get(T), at = new Date(T).toISOString();
    assert.deepEqual(x && { side: x.side, grade: x.grade }, WANT.get(T), at);
    if (x) { called++; assert.equal(x.t, T); }
    if (i % 6 === 0) assert.ok(Math.abs(fiveScores(done('M1', T), done('M15', T), T)[0].score - S.says[i][0]) < 1e-4, at);
  });
  assert.ok(called >= 15 && called < 60);
  for (const grade of [0, 1, 2]) assert.ok([...READ.values()].some((x) => x?.grade === grade), `a call of grade ${grade} among them`);
});

test('fresh: with the trend, and not said by one of the five minutes before with this grade or a higher one', () => {
  for (const [i, T] of TIMES.entries()) {
    const x = READ.get(T); if (!x || i < FIVE.quiet) continue;
    const before = TIMES.slice(i - FIVE.quiet, i).map((t) => READ.get(t));
    assert.equal(x.fresh, x.grade > 0 && !before.some((b) => b && b.side === x.side && b.grade >= x.grade), new Date(T).toISOString());
  }
  assert.ok([...READ.values()].filter((x) => x?.fresh).length >= 2);
});

test('the same market upside down gives the same number with the other sign, and so do its measures; the plain ones do not change', () => {
  const flip = (list) => list.map((b) => ({ ...b, o: 4e9 / b.o, h: 4e9 / b.l, l: 4e9 / b.h, c: 4e9 / b.c, bv: b.v - b.bv }));
  const T = first((x) => x.grade === 2), m1 = done('M1', T), m15 = done('M15', T), a = new Map(), b = new Map(), last = (m) => (name, signed, v) => m.set(name, [signed, v.at(-1)]);
  fiveMeasures(m1, m15, last(a)); fiveMeasures(flip(m1), flip(m15), last(b));
  assert.equal(a.size, 131);
  for (const [name, [signed, v]] of a) assert.ok(Math.abs(b.get(name)[1] - (signed ? -v : v)) < 1e-4 * (1 + Math.abs(v)), name);
  for (let i = 0; i < 360; i += 20) { const t = TIMES[i], x = fiveScores(done('M1', t), done('M15', t), t)[0], y = fiveScores(flip(done('M1', t)), flip(done('M15', t)), t)[0]; assert.ok(Math.abs(x.score + y.score) < 0.01, `${x.score} ${y.score}`); }
});

test('every measure the model asks for is made, each once; its text is whole', () => {
  const T = TIMES[0], made = []; fiveMeasures(done('M1', T), done('M15', T), (name) => made.push(name));
  assert.equal(new Set(made).size, made.length);
  for (const [name, cuts] of FIVE_MODEL.cuts) { assert.ok(made.includes(name), name); assert.ok(cuts.every((v, i) => Number.isFinite(v) && (!i || v > cuts[i - 1])), name); }
  assert.equal(FIVE_MODEL.count, 300); assert.ok(Object.isFrozen(FIVE_MODEL) && Object.isFrozen(FIVE) && FIVE.strong > FIVE.bar);
});

test('candles that do not reach the minute, too few, with a gap or not whole say nothing; newer ones do no harm', () => {
  const T = first((x) => x.grade === 2), m1 = done('M1', T), m15 = done('M15', T), m5 = done('M5', T), want = READ.get(T), hole = (list) => list.toSpliced(-100, 1);
  assert.deepEqual(fiveReading(m1, m15, m5, T), want);
  assert.equal(fiveReading(m1.slice(0, -1), m15, m5, T), null); assert.equal(fiveReading(m1, m15.slice(0, -1), m5, T), null); assert.equal(fiveReading(m1, m15, m5.slice(0, -1), T), null);
  assert.equal(fiveReading(m1.slice(1 - FIVE_NEEDS.M1), m15, m5, T), null); assert.equal(fiveReading(hole(m1), m15, m5, T), null); assert.equal(fiveReading(m1, hole(m15), m5, T), null);
  assert.equal(fiveReading(m1.with(-1, { ...m1.at(-1), c: NaN }), m15, m5, T), null);
  for (const none of [null, undefined, []]) { assert.equal(fiveReading(none, m15, m5, T), null); assert.equal(fiveReading(m1, none, m5, T), null); assert.equal(fiveReading(m1, m15, none, T), null); }
  assert.deepEqual(fiveReading([...m1, { ...m1.at(-1), t: T }], m15, m5, T), want, 'the next minute has come');
});

const page = (T, { dip = null } = {}) => { const state = { M1: { candles: done('M1', T) }, M15: { candles: done('M15', T) } }; return { state, feed: new FiveFeed({ structures: { state } }), m5: { history: done('M5', T) }, dip }; };

test('the feed: a call is for its own minute, late until the next candle comes, then gone or new; the same after a reload', () => {
  const T = first((x, t) => x.grade > 0 && !WANT.get(t + MIN) && (t + MIN) % MS.M5), want = READ.get(T), { state, feed, m5 } = page(T);
  const said = { ...want, late: false, dip: false };
  assert.deepEqual(feed.value({ now: T + 2_000, m5 }), said); assert.deepEqual(feed.value({ now: T + MIN - 1, m5 }), said);
  assert.deepEqual(page(T).feed.value({ now: T + 40_000, m5 }), said, 'a page opened later');
  assert.deepEqual(feed.value({ now: T + MIN + 500, m5 }), { ...said, late: true });
  assert.equal(feed.value({ now: T + 2 * MIN, m5 }), null, 'two minutes without a candle');
  state.M1.candles = done('M1', T + MIN);
  assert.equal(feed.value({ now: T + MIN + 2_000, m5 }), null);
  assert.equal(feed.value({ now: T + 2_000, m5: null }), null); assert.equal(new FiveFeed().value({ now: T, m5 }), null); assert.equal(feed.value(), null);
});

test('at a quarter of an hour it waits for the M15 candle too', () => {
  const T = TIMES.find((t) => t % MS.M15 === 0), { state, feed, m5 } = page(T), whole = state.M15.candles;
  state.M15.candles = whole.slice(0, -1);
  const early = feed.value({ now: T + 1_600, m5 }); assert.ok(early === null || (early.late && early.t === T - MIN));
  state.M15.candles = whole;
  const x = feed.value({ now: T + 2_500, m5 }); assert.deepEqual(x && { side: x.side, grade: x.grade }, WANT.get(T));
});

test('DIP and DON\'T CHASE go first: nothing while DON\'T CHASE is on, nothing against a DIP\'s trend; a DIP of its side is told', () => {
  let hushed = 0, both = 0;
  for (const T of TIMES) {
    const want = READ.get(T); if (!want) continue;
    const { state, feed, m5 } = page(T), dip = new DipFeed({ structures: { state } }).value({ now: T + 3_000, m5: { history: done('M5', T) } }), x = feed.value({ now: T + 3_000, m5, dip });
    if (dip?.kind === 'chase' || (dip && dip.side !== want.side)) { hushed++; assert.equal(x, null); } else { both += Boolean(dip); assert.deepEqual(x, { ...want, late: false, dip: Boolean(dip) }); }
  }
  assert.ok(hushed > 0 && both > 0, 'both happen in these hours');
  const T = first(() => true), { feed, m5 } = page(T), { side } = READ.get(T), at = (kind, s) => feed.value({ now: T + 3_000, m5, dip: { t: T, kind, side: s } });
  assert.equal(at('chase', side), null); assert.equal(at('chase', -side), null); assert.equal(at('dip', -side), null); assert.equal(at('dip', side).dip, true);
});

/** A 2D context that records its calls and its texts. */
function recorder() {
  const calls = [], texts = [], stack = [], keys = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'middle', globalAlpha: 1, calls, texts, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; },
    fillText(s, x, y) { const w = this.measureText(s).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x, z = this.size(); texts.push({ str: String(s), x0, x1: x0 + w, y0: y - z / 2, y1: y + z / 2 }); calls.push(['fillText', s, x, y, this.fillStyle, this.font]); },
    createLinearGradient(...a) { calls.push(['gradient', ...a]); return { addColorStop() {} }; }, save() { stack.push(keys.map((k) => c[k])); }, restore() { stack.pop().forEach((v, i) => { c[keys[i]] = v; }); } };
  for (const n of ['beginPath', 'closePath', 'moveTo', 'lineTo', 'arcTo', 'rect', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'strokeText', 'fill', 'stroke', 'fillRect', 'strokeRect']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle, c.strokeStyle, c.lineWidth]); };
  return c;
}
const CANDLES = ALL.M5.slice(-61), SHAPES = [16 / 9, 2.39, 1.5, 1, 0.5625, 1 / 2.39], X = (side, grade, more = {}) => ({ t: 0, side, grade, fresh: false, late: false, dip: false, ...more });
const model = (five, dip) => ({ live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(CANDLES.slice(0, -1), CANDLES.at(-1), 'M5', [], 180, null), smc: smcOf(null), vol: volOf({ level: 2, trend: 0, burst: false }), level: null, trendlineRows: { M1: null, M15: null }, ...(five === undefined ? {} : { five }), ...(dip ? { dip } : {}) });
const paint = (five, aspect, { dip, ...more } = {}) => { const f = pictureFrame(aspect, 2), c = recorder(), L = drawPip(c, model(five, dip), { ...f, radius: (28 * f.width) / 300, ...more }); assert.equal(c.stack.length, 0); return { c, L, f }; };
const WORDS = ['UP', 'DOWN', 'STRONG UP', 'STRONG DOWN', '5 MIN', 'WITH TREND', 'WITH TREND + DIP', 'NO CLEAR TREND', 'LATE', 'DIP', 'STRONG DIP', 'LOOK NOW', 'UP TREND'], words = (c) => c.texts.filter((t) => WORDS.includes(t.str)).map((t) => t.str), frames = (c) => c.calls.filter(([n]) => n === 'strokeRect').length;

test('with nothing to say the picture is what it always was, call for call; anything not whole is nothing', () => {
  for (const aspect of SHAPES) { const was = paint(undefined, aspect).c.calls; for (const none of [null, {}, X(0, 1), X(1, 3)]) assert.deepEqual(paint(none, aspect).c.calls, was); }
  assert.equal(fiveOf(undefined), null); assert.deepEqual(fiveOf(X(-1, 2, { extra: 1 })), { side: -1, grade: 2, late: false, dip: false });
});

test('its words at every shape, whole inside the candles\' area, clear of the words at the top left, away from where the price came from', () => {
  for (const aspect of SHAPES) for (const side of [1, -1]) {
    const w = side > 0 ? 'UP' : 'DOWN';
    for (const [x, want, lines] of [[X(side, 2), [`STRONG ${w}`, '5 MIN', 'WITH TREND'], 1], [X(side, 1), [w, '5 MIN', 'WITH TREND'], 1], [X(side, 1, { dip: true }), [w, '5 MIN', 'WITH TREND + DIP'], 1], [X(side, 0), [w, '5 MIN', 'NO CLEAR TREND'], 0], [X(side, 2, { late: true }), [`STRONG ${w}`, '5 MIN', 'WITH TREND', 'LATE'], 0]]) {
      const { c, L } = paint(x, aspect), mine = c.texts.filter((t) => WORDS.includes(t.str)), rest = c.texts.filter((t) => !WORDS.includes(t.str) && t.y0 < L.chart.y + L.chart.h), at = `${aspect.toFixed(2)} ${want}`;
      assert.deepEqual(words(c), want, at); assert.equal(frames(c), lines, at);
      mine.forEach((t, i) => {
        assert.ok(t.x0 > L.chart.x && t.x1 < L.chart.x + L.chart.w && t.y0 > L.chart.y && t.y1 < L.chart.y + L.chart.h, at);
        for (const o of [...rest, ...mine.slice(i + 1)]) assert.ok(t.x1 <= o.x0 || o.x1 <= t.x0 || t.y1 <= o.y0 || o.y1 <= t.y0, `${at}: ${t.str} on ${o.str}`);
      });
      if (aspect >= 1) assert.equal(mine[0].y0 < L.chart.y + L.chart.h / 2, side > 0, at);
    }
  }
});

test('one plate at a time: it takes DIP\'s place for its minute, and DIP is there again after it; DON\'T CHASE keeps its field', () => {
  const dip = { t: 0, kind: 'dip', side: 1, strong: true, late: false };
  assert.deepEqual(words(paint(X(1, 1, { dip: true }), 1.5, { dip }).c), ['UP', '5 MIN', 'WITH TREND + DIP']); assert.deepEqual(words(paint(null, 1.5, { dip }).c), ['STRONG DIP', 'UP TREND', 'LOOK NOW']);
});

/** A call as it is seen (a rect: its place and its fill; the other settings are only what was drawn before it). */
const seen = (x) => String(x[0] === 'rect' ? x.slice(0, 6) : x);
test('it moves nothing, and the dashboard scrolled back to older candles does not have it', () => {
  for (const aspect of SHAPES) { const was = new Set(paint(null, aspect).c.calls.map(seen)); for (const x of [X(1, 2), X(-1, 1), X(1, 0)]) { const now = new Set(paint(x, aspect).c.calls.map(seen)); assert.ok([...was].filter((s) => /fillText|rect,/.test(s)).every((s) => now.has(s))); } }
  const f = pictureFrame(16 / 9, 2), draw = (offset) => words(paint(X(1, 1), 16 / 9, { ...f, view: { offset, slot: 20, price: null } }).c);
  assert.deepEqual(draw(0), ['UP', '5 MIN', 'WITH TREND']); assert.deepEqual(draw(20), []);
});

test('a side\'s colour only for a call with the trend, in its minute', () => {
  const used = (x) => paint(x, 1.5).c.calls.flat().filter((v) => v === DIP_COLORS.up || v === DIP_COLORS.down).length;
  assert.ok(used(X(1, 2)) > 0 && used(X(-1, 1)) > 0); assert.equal(used(X(1, 0)), 0); assert.equal(used(X(1, 2, { late: true })), 0);
});

test('the sound: only a fresh call, once, in its own minute, also after a reload; notes of its own', () => {
  const list = [], speaker = { play: (notes, wave) => { list.push([notes, wave]); return true; }, unlock() {} }, m = new Map(), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }, sound = new FiveSound({ speaker, storage }), at = (t, side, grade, more = {}) => ({ ...X(side, grade, { fresh: true, ...more }), t });
  assert.equal(sound.check(null), 0); assert.equal(sound.check(at(1, 1, 1, { fresh: false })), 0); assert.equal(sound.check(at(1, 1, 1, { late: true })), 0);
  assert.equal(sound.check(at(2, 1, 1)), 1); assert.equal(sound.check(at(2, 1, 1)), 0); assert.equal(new FiveSound({ speaker, storage }).check(at(2, 1, 1)), 0, 'a reload');
  assert.equal(sound.check(at(3, -1, 1)), -1); assert.equal(sound.check(at(4, 1, 2)), 2); assert.equal(sound.check(at(5, -1, 2)), -2);
  assert.deepEqual(list, [1, -1, 2, -2].map((d) => [FIVE_TONES[d], 'sine']));
  for (const d of [1, -1]) { assert.ok(d * (FIVE_TONES[d].at(-1)[0] - FIVE_TONES[d][0][0]) > 0); assert.equal(FIVE_TONES[2 * d].length, 4); for (const T of [BREAKOUT_TONES, CONFIRMED_TONES, DIP_TONES]) assert.notDeepEqual(FIVE_TONES[d], T[d]); }
});

test('a DIP in a five-minute call stands out: its word on a plate of its own behind it, in a larger line; without a DIP the plate is what it was', () => {
  for (const aspect of SHAPES) for (const side of [1, -1]) for (const grade of [1, 2]) {
    const on = paint(X(side, grade, { dip: true }), aspect), off = paint(X(side, grade), aspect), said = (p, s) => p.c.calls.findLastIndex(([n, t]) => n === 'fillText' && t === s), size = (p, s) => parseFloat(/([\d.]+)px/.exec(p.c.calls[said(p, s)][5])[1]);
    const i = said(on, 'WITH TREND + DIP'), before = on.c.calls.slice(0, i), at = before.findLastIndex(([n]) => n === 'beginPath'), path = before.slice(at), xs = path.filter(([n]) => n === 'arcTo').flatMap((a) => [a[1], a[3]]), ys = path.filter(([n]) => n === 'arcTo').flatMap((a) => [a[2], a[4]]), t = on.c.texts.find((q) => q.str === 'WITH TREND + DIP'), w = (t.x1 - t.x0) / 16;
    assert.ok(path.some(([n]) => n === 'fill') && path.some(([n]) => n === 'stroke')); assert.ok(Math.min(...xs) < t.x1 - 3 * w + 1e-6 && Math.min(...xs) > t.x1 - 4 * w && Math.max(...xs) > t.x1 && Math.min(...ys) < t.y0 && Math.max(...ys) > t.y1, 'around the word DIP alone');
    assert.ok(size(on, 'WITH TREND + DIP') / size(on, '5 MIN') > 1.3); assert.ok(Math.abs(size(off, 'WITH TREND') - size(off, '5 MIN')) < 1e-6); assert.ok(Math.max(...xs) < on.L.chart.x + on.L.chart.w && Math.min(...ys) > on.L.chart.y && Math.max(...ys) < on.L.chart.y + on.L.chart.h);
  }
  const late = paint(X(1, 2, { dip: true, late: true }), 1.5); assert.ok(!late.c.calls.flat().includes(DIP_COLORS.call)); assert.ok(paint(X(1, 1, { dip: true }), 1.5).c.calls.flat().includes(DIP_COLORS.call));
});
