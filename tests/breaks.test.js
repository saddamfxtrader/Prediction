import test from 'node:test';
import assert from 'node:assert/strict';
import { breakWatch, followBreak, BREAKS, BREAK_HOLDS } from '../src/analyzers/breaks.js';
import { boardsOf, holdLevel } from '../src/analyzers/levels.js';
import { buildContext } from '../src/session/context.js';
import { BreakFeed, BREAK_CANDLES, BREAK_HOLDS_H4, BOARDS_AT_ONCE, PAST_AT_ONCE } from '../src/data/breakFeed.js';
import { LATE_MS } from '../src/data/absorbFeed.js';
import { breaksOf, breakPlaces, breakWords, BREAK_COLORS, BREAK_TIMES } from '../src/ui/breakDraw.js';
import { TIMES } from '../src/data/timesFeed.js';
import { drawPip, chartOf, smcOf, LEVEL_COLORS, COLORS } from '../src/ui/pipDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The Break Watch: the engine (src/analyzers/breaks.js), its feed (src/data/breakFeed.js) and its place on the chart (src/ui/breakDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every
 * call. Without a break the picture is what it always was, call for call.
 */
const M1 = 60_000, M5 = 300_000, M15 = 900_000;

/** closes: of the candles 0, 1, 2 …; hold: the level at each opening (one for all, or a function of the candle's number); now: the running candle's number. */
const watch = (closes, hold, now = closes.length) => breakWatch({ holds: closes.map((_, i) => ({ T: i * M5, atr: 10, ...(typeof hold === 'function' ? hold(i) : hold) })), closeOf: (t) => closes[t / M5], now: now * M5 });
const UP = { price: 100, side: 1 }, DOWN = { price: 100, side: -1 }, B = (n, word, o = {}) => [{ t: M5, price: 100, side: 1, n, word, ...o }];

test('a break is watched close by close; one close back: FAKE at once; six beyond: HELD; the same downwards', () => {
  assert.equal(watch([99], UP), null); assert.deepEqual(watch([99, 101], UP), B(0, null)); assert.deepEqual(watch([99, 101, 102, 103], UP), B(2, null)); assert.deepEqual(watch([99, 101, 99], UP), B(1, 'FAKE')); assert.deepEqual(watch([99, 101, 102, 101, 100], UP), B(3, 'FAKE'), 'exactly on the level is back');
  const six = [99, 101, 102, 103, 104, 105, 106, 107]; assert.deepEqual(watch(six.slice(0, 7), UP), B(5, null)); assert.deepEqual(watch(six, UP), B(6, 'HELD')); const flip = (L) => L.map((x) => 200 - x);
  assert.deepEqual(watch(flip([99, 101, 102]), DOWN), B(1, null, { side: -1 })); assert.deepEqual(watch(flip([99, 101, 99]), DOWN), B(1, 'FAKE', { side: -1 })); assert.deepEqual(watch(flip(six), DOWN), B(6, 'HELD', { side: -1 }));
});

test('the word stands for six candles more, then the break is gone; a later close changes nothing', () => {
  const fake = [99, 101, 99, ...Array(8).fill(98)], held = [99, 101, 102, 103, 104, 105, 106, 107, ...Array(8).fill(90)];
  for (let k = 3; k < 3 + BREAKS.shown; k++) assert.deepEqual(watch(fake.slice(0, k), UP), B(1, 'FAKE'), `${k}`); assert.equal(watch(fake.slice(0, 3 + BREAKS.shown), UP), null);
  for (let k = 8; k < 8 + BREAKS.shown; k++) assert.deepEqual(watch(held.slice(0, k), (i) => (i < 8 ? UP : { price: null, side: 0 })), B(6, 'HELD'), `${k}`); assert.equal(watch(held.slice(0, 8 + BREAKS.shown), (i) => (i < 8 ? UP : { price: null })), null);
});

test('no break: the close on the guarded side, the candle before already beyond, no level, the other side of the level, or a candle missing', () => {
  assert.equal(watch([99, 100], UP), null); assert.equal(watch([101, 102, 103], UP), null); assert.equal(watch([99, 101], { price: null, side: 0 }), null); assert.equal(watch([101, 99], UP), null); assert.equal(watch([99, 101], { price: NaN, side: 1 }), null);
  assert.equal(watch([99, 101, NaN, 103], UP), null); assert.equal(watch([undefined, 101], UP), null); assert.equal(breakWatch({ holds: [], closeOf: () => 1, now: 0 }), null); assert.equal(breakWatch(), null); assert.equal(followBreak({ t: 0, price: 1, side: 1 }, () => undefined, M5 * 3), null);
});

test('the close that judges a break is not one itself, though the level guards the other side by then, nor when it has moved a little; after that a new break counts; the newest two are shown', () => {
  const turned = (i) => (i < 3 ? UP : { price: 100.6, side: -1 }); assert.deepEqual(watch([99, 101, 102, 99], turned), B(2, 'FAKE'));
  assert.deepEqual(watch([99, 101, 102, 99, 101, 99], turned), [{ t: 5 * M5, price: 100.6, side: -1, n: 0, word: null }, ...B(2, 'FAKE')]); assert.deepEqual(watch([99, 101, 102, 95], (i) => (i < 3 ? UP : { price: 97, side: -1 })), [{ t: 3 * M5, price: 97, side: -1, n: 0, word: null }, ...B(2, 'FAKE')], 'another level');
  const three = watch([99, 101, 99, 101, 99, 101, 99], UP); assert.deepEqual(three.map((w) => w.t / M5), [5, 3]); assert.equal(BREAKS.most, 2); assert.equal(watch([99.001, 101], { price: 100.12345, side: 1 })[0].price, 100.12);
});

// ---- the feed, on candles that wander (the same every time)
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const T0 = Math.ceil(1_760_000_000_000 / M15) * M15, MINUTES = 15 * 1100, ONE = []; for (let i = 0, p = 60_000; i < MINUTES; i++) { const o = p; p += 60 * rnd() + 25 * Math.sin(i / 90); ONE.push({ t: T0 + i * M1, o, h: Math.max(o, p) + 15 * Math.abs(rnd()), l: Math.min(o, p) - 15 * Math.abs(rnd()), c: p, v: 5 + 4 * rnd(), bv: 2.5 + 2 * rnd() }); }
const grouped = (k) => Array.from({ length: MINUTES / k }, (_, i) => { const g = ONE.slice(i * k, (i + 1) * k); return { t: g[0].t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g.at(-1).c, v: g.reduce((s, b) => s + b.v, 0), bv: g.reduce((s, b) => s + b.bv, 0) }; });
const FIVE = grouped(5), QUARTER = grouped(15), kept = (L, ms, now) => L.filter((b) => b.t + ms <= now).slice(-999), state = (now) => { const a = kept(ONE, M1, now), b = kept(QUARTER, M15, now); return { M1: { candles: a, last: a.at(-1).t }, M15: { candles: b, last: b.at(-1).t } }; };
const ctxAt = (T) => ({ openTime: T, closed: kept(FIVE, M5, T) }), feedAt = (now) => { const at = { now }, structures = { state: state(now) }, feed = new BreakFeed({ structures, now: () => at.now }); return { at, structures, feed }; }, LAST = T0 + MINUTES * M1 - 5 * M15;
const settled = (feed, ctx) => { let out; for (let i = 0; i < 20; i++) out = feed.value({ live: true, ctx }); return out; };

test('the feed: the breaks of the very level the key level feed showed then; a running page and a fresh one say the same, at any second of the candle', () => {
  const run = feedAt(LAST - 60 * M5), holds = []; let seen = 0;
  for (let T = LAST - 60 * M5; T <= LAST; T += M5) {
    const s = state(T), c = ctxAt(T), h = holdLevel(boardsOf({ m1: s.M1.candles, m15: s.M15.candles, ranges: buildContext({ openTime: T, candles: c.closed }).range?.ranges ?? [] })); holds.push({ T, price: h ? h.level.price : null, side: h ? h.level.H.side : 0, atr: h ? h.board.atr : 0 });
    if (holds.length <= BREAK_HOLDS) continue; run.at.now = T + 500; run.structures.state = s; const out = settled(run.feed, c), close = new Map(c.closed.map((b) => [b.t, b.c])); assert.deepEqual(out, breakWatch({ holds: holds.slice(-BREAK_HOLDS - 1, -1), closeOf: (t) => close.get(t), now: T }), new Date(T).toISOString()); if (out) seen++;
    if (holds.length % 7 === 0) { const again = feedAt(T + 4 * M1 + 30_000); assert.deepEqual(settled(again.feed, ctxAt(T)), out); }
  }
  assert.ok(seen > 5, `breaks seen at ${seen} candles`);
});

test('the feed: a few boards a reading, not known until all are there; then one a candle, once; at a close the reading before stands a while', () => {
  const T = LAST, { at, structures, feed } = feedAt(T + 500), ctx = ctxAt(T); let n = 0; feed.last = null; while (feed.last === null) { const was = feed.boards.size; assert.equal(feed.value({ live: true, ctx }) === null || feed.last !== null, true); assert.ok(feed.boards.size - was <= BOARDS_AT_ONCE); n++; assert.ok(n < 20); }
  const { out } = feed.last, size = feed.boards.size, boards = [...feed.boards.values()]; for (let i = 0; i < 9; i++) assert.equal(feed.value({ live: true, ctx }), out); assert.deepEqual([...feed.boards.values()], boards);
  const next = { openTime: T + M5, closed: ctxAt(T + M5).closed }, late = [{ t: 1, price: 2, side: 1, n: 0, word: null }]; feed.last.out = late; at.now = T + M5 + 300; assert.equal(feed.value({ live: true, ctx: { ...next, closed: next.closed.slice(0, 50) } }), late, 'its candles are not there yet'); at.now = T + M5 + LATE_MS; assert.equal(feed.value({ live: true, ctx: { ...next, closed: next.closed.slice(0, 50) } }), null);
  structures.state = state(T + M5); feed.value({ live: true, ctx: next }); assert.equal(feed.last.T, T + M5); assert.equal(feed.boards.size, size); assert.equal([...feed.boards.values()].filter((b) => !boards.includes(b)).length, 1);
});

test('the feed: not live, no candle, no or too few candles kept: not known', () => {
  const T = LAST, { structures, feed } = feedAt(T + 500), ctx = ctxAt(T); settled(feed, ctx); assert.ok(feed.last); for (const o of [{ live: false, ctx }, { live: true, ctx: null }, { live: true, ctx: { openTime: T, closed: [] } }, {}]) assert.equal(feed.value(o), null); assert.equal(feed.value(), null); assert.equal(new BreakFeed().value({ live: true, ctx }), null);
  const s = structures.state; for (const [m1, m5, m15] of [[BREAK_CANDLES.M1 - 1, 999, 999], [999, BREAK_CANDLES.M5 - 1, 999], [999, 999, BREAK_CANDLES.M15 - 1]]) { const f = new BreakFeed({ structures: { state: { M1: { ...s.M1, candles: s.M1.candles.slice(-m1) }, M15: { ...s.M15, candles: s.M15.candles.slice(-m15) } } }, now: () => T + 500 }); assert.equal(settled(f, { openTime: T, closed: ctx.closed.slice(-m5) }), null); assert.equal(f.last, null); }
  assert.equal(settled(new BreakFeed({ structures: { state: { M1: { candles: [], last: null }, M15: { candles: [], last: null } } } }), ctx), null);
});

// ---- the feed of every timeframe
const MS = { M1, M3: 3 * M1, M5, M15, M30: 2 * M15, H1: 4 * M15, H2: 8 * M15, H4: 16 * M15 }, BY = new Map(ONE.map((b) => [b.t, b.c])), every = (feed, ctx) => { let out, n = 0; do { out = feed.times({ live: true, ctx }); n++; } while (!feed.reads.H4 && n < 400); return { out, n }; };
/** The level on the chart when the M5 candle t opened, of the candles kept then (M5's and M15's so many). */
const levelAt = (t, minutes = 840, quarters = 999) => { const s = state(t), c = ctxAt(t), h = holdLevel(boardsOf({ m1: s.M1.candles.slice(-minutes - 55), m15: s.M15.candles.slice(-quarters), ranges: buildContext({ openTime: t, candles: c.closed }).range?.ranges ?? [] })); return { price: h ? h.level.price : null, side: h ? h.level.H.side : 0, atr: h ? h.board.atr : 0 }; };

test('the feed of M1 to H4: each timeframe by the very same rule, on its own candles and the key level that stood when they opened; a fresh page says the same; the same array while nothing changes', () => {
  const now = LAST - 7 * M1 + 400, T = Math.floor(now / M5) * M5, { feed, at, structures } = feedAt(now), ctx = ctxAt(T), { out, n } = every(feed, ctx); assert.ok(n > 50 && n < 120, `${n} readings until H4 is known`); assert.ok(out.length > 3, `${out.length} breaks`); assert.deepEqual([...new Set(out.map((w) => w.tf))], Object.keys(MS).filter((id) => out.some((w) => w.tf === id)), 'M1 first');
  for (const id of ['M1', 'M3', 'M5', 'M15', 'M30', 'H1']) { const ms = MS[id], end = Math.floor(now / ms) * ms, holds = []; for (let t = end - BREAK_HOLDS * ms; t < end; t += ms) holds.push({ T: t, ...levelAt(Math.floor(t / M5) * M5) }); const own = breakWatch({ holds, closeOf: (t) => BY.get(t + ms - M1), now: end, ms }); assert.deepEqual(out.filter((w) => w.tf === id), (own ?? []).map((w) => ({ tf: id, ...w })), id); }
  assert.deepEqual(out.filter((w) => w.tf === 'M5'), (feed.value({ live: true, ctx }) ?? []).map((w) => ({ tf: 'M5', ...w }))); assert.equal(feed.times({ live: true, ctx }), out); assert.equal(feed.past.size, 0, 'what was only needed for the levels is let go'); assert.equal(BREAK_HOLDS_H4, 16);
  for (const o of [{ live: false, ctx }, { live: true, ctx: null }, {}]) assert.equal(feed.times(o), null);
  // a page that runs on and a fresh one say the same; a minute that does not come: after LATE_MS M1 says nothing
  const then = T + M5 + 400, fresh = feedAt(then), next = ctxAt(T + M5); at.now = then; structures.state = fresh.structures.state; assert.deepEqual(feed.times({ live: true, ctx: next }), every(fresh.feed, next).out);
  feed.reads.M1.out = [{ t: T, price: 60_000, side: 1, n: 0, word: null }]; const has = () => feed.times({ live: true, ctx: next }).filter((w) => w.tf === 'M1').length; at.now = T + M5 + M1 + LATE_MS - 1; assert.equal(has(), 1); at.now++; assert.equal(has(), 0);
});

test('the feed of M1 to H4: what is not known yet says nothing, M5 first, then M15 … H4, a few boards a reading', () => {
  const now = LAST - 2 * M1 + 400, { feed } = feedAt(now), ctx = ctxAt(Math.floor(now / M5) * M5), known = []; for (let i = 0; i < 400 && !feed.reads.H4; i++) { const was = feed.past.size; feed.times({ live: true, ctx }); assert.ok(feed.past.size - was <= PAST_AT_ONCE); for (const id of Object.keys(feed.reads)) if (!known.includes(id)) known.push(id); }
  assert.deepEqual(known, ['M1', 'M3', 'M15', 'M30', 'H1', 'H2', 'H4']);
});

// ---- the picture
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; c.fillText = (s, x, y) => { calls.push(['fillText', String(s), x, y, c.fillStyle, c.size()]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; }), SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const KEY = { price: 60_150, role: 'RES', tags: ['PDL', 'ASL', 'R1K'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: null, rsi: null, flow: null, level: KEY, midline: null, ten: null, move: null, foot: null, absorb: null, ...o });
const draw = (m, aspect = 16 / 9, view) => { const { width, height } = view ? { width: 1040, height: 1383 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: view ? 26 : 60, base: height, view }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, width, height, c }; };
const ALL = [...SHAPES.map((a) => [a, undefined]), [1, {}]], at = (ago, n, word, o = {}) => ({ t: C.at(-1 - ago).t, price: 60_050, side: 1, n, word, ...o });
/** What a picture draws more than another: its calls without those of the other, in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };

test('without a break (none, not known, not whole, not live, off the chart) the picture is what it was, call for call', () => {
  for (const [aspect, view] of ALL) {
    const was = draw(model(), aspect, view).calls; for (const breaks of [undefined, null, [], 5, 'x', {}, [null], [{}], [at(3, 7, null)], [at(3, -1, null)], [at(3, 1.5, null)], [at(3, 0, 'FAKE')], [at(3, 2, 'REAL')], [at(3, 2, undefined)], [at(3, 2, null, { side: 0 })], [at(3, 2, null, { price: NaN })], [at(3, 2, null, { t: null })]]) assert.deepEqual(draw(model({ breaks }), aspect, view).calls, was);
    assert.deepEqual(draw(model({ breaks: [at(3, 2, null)] }, false), aspect, view).calls, draw(model({}, false), aspect, view).calls);
    for (const w of [at(3, 2, null, { price: 70_000 }), at(3, 2, null, { price: 50_000 }), at(3, 2, 'FAKE', { t: 12 }), at(3, 5, null)]) assert.deepEqual(more(draw(model({ breaks: [w] }), aspect, view).calls, was).filter((k) => !['save', 'restore', 'beginPath', 'rect', 'clip'].includes(k[0])), [], 'nothing of it to be seen');
  }
  assert.equal(breaksOf([at(3, 7, null)]), null); assert.equal(breaksOf([at(1, 0, null), at(5, 2, 'FAKE'), at(9, 6, 'HELD')]).length, BREAKS.most);
});

test('the beads: one at every close beyond, violet while it is watched, at the price that broke; nothing else moves', () => {
  for (const [aspect, view] of ALL) for (let n = 0; n <= 5; n++) {
    const a = draw(model({ breaks: [at(n + 1, n, null)] }), aspect, view), own = more(a.calls, draw(model(), aspect, view).calls), beads = own.filter((k) => k[0] === 'fill' && k[1] === BREAK_COLORS.watched), arcs = own.filter((k) => k[0] === 'arc'), lines = own.filter((k) => k[0] === 'fillRect');
    assert.equal(beads.length, n + 1, `${aspect} ${n}`); assert.equal(arcs.length, 2 * (n + 1)); assert.equal(new Set(arcs.map((k) => k[2])).size, 1); assert.equal(own.filter((k) => k[0] === 'stroke').length, 0); assert.deepEqual(own.filter((k) => k[0] === 'fillText').map((k) => [k[1], k[4]]), [['BREAK', BREAK_COLORS.watched], ['M5', BREAK_COLORS.watched]]); assert.deepEqual(lines.map((k) => k[5]), [BREAK_COLORS.bed, BREAK_COLORS.watched]);
    const xs = arcs.filter((_, i) => i % 2).map((k) => k[1]); for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1]); assert.ok(Math.abs(lines[1][1] + lines[1][3] - xs.at(-1)) < 1e-6, 'the line ends at the last closed candle'); assert.ok(xs.at(-1) < a.width);
  }
});

test('judged: grey with a cross and FAKE, or white with a tick and HELD; the word and its timeframe inside the chart, near its line', () => {
  for (const [aspect, view] of ALL) for (const [n, word] of [[1, 'FAKE'], [4, 'FAKE'], [6, 'HELD']]) for (const side of [1, -1]) for (const ago of [n + 1, n + 6]) {
    const a = draw(model({ breaks: [at(ago, n, word, { side })] }), aspect, view), own = more(a.calls, draw(model(), aspect, view).calls), said = own.filter((k) => k[0] === 'fillText'), arcs = own.filter((k) => k[0] === 'arc'), where = `${aspect} ${n} ${word} ${side}`;
    assert.deepEqual(said.map((k) => k[1]), [word, 'M5'], where); assert.equal(own.filter((k) => k[0] === 'fill' && k[1] === BREAK_COLORS[word]).length, n, where); assert.deepEqual(own.filter((k) => k[0] === 'stroke').map((k) => k[1]), [BREAK_COLORS.mark]);
    const y = arcs[0][2], [, , x, ty, , size] = said[0]; assert.ok(x >= 0 && said[1][2] + 2 * 0.6 * size <= a.width && said[1][2] > x + word.length * 0.6 * size && said[1][3] === ty, where); assert.ok(Math.abs(ty - y) < 3 * size, where); if (said[0][3] !== y) assert.ok(Math.abs(ty - y) > 0.5 * size, where);
  }
});

test('the word: under a break upwards and over one downwards; clear of the key level\'s label: on the other side of its line where the label lies, and where it was when both sides are taken', () => {
  const objs = C.slice(-20).map((b) => ({ ...b, h: 50_000, l: 49_900 })), G = { objs, midOf: (i) => 20 * i + 10, py: (p) => 60_250 - p, area: { x: 0, y: 0, w: 420, h: 400 }, right: 400, slot: 20, line: 40 }, wide = (_, s, size) => s.length * 0.6 * size, w = [{ tf: 'M5', t: objs[10].t, price: 60_050, side: 1, n: 2, word: 'FAKE' }];
  const word = (taken) => { let y; breakWords(recorder(), w, G, { taken, text: (_, s, x, at) => { y = at; }, measure: wide, roundRect: () => {} }); return y - 200; }, box = (y0, y1, x0 = 0, x1 = 400) => ({ x0, x1, y0, y1 });
  assert.ok(word([]) > 5); assert.equal(breakPlaces(recorder(), [{ ...w[0], tf: 'M5', side: -1 }], G, { measure: wide })[0].y - 200, -word([])); assert.equal(word([box(203, 240)]), -word([])); assert.equal(word([box(203, 240, 0, 150)]), word([]), 'the label ends before it'); assert.equal(word([box(203, 240), box(150, 199)]), word([]));
});

test('two breaks at one price: their words stand apart, the same word stands once; the older one is drawn first', () => {
  const own = (breaks) => more(draw(model({ breaks })).calls, draw(model()).calls), said = own([at(2, 1, 'FAKE'), at(8, 6, 'HELD')]).filter((k) => k[0] === 'fillText'); assert.deepEqual(said.map((k) => k[1]).sort(), ['FAKE', 'HELD', 'M5', 'M5']); const box = (k) => [k[2], k[2] + k[1].length * 0.6 * k[5], k[3] - 0.6 * k[5], k[3] + 0.6 * k[5]];
  for (const a of said.slice(0, 2).map(box)) for (const b of said.slice(2).map(box)) assert.ok(a[1] <= b[0] || a[0] >= b[1] || a[3] <= b[2] || a[2] >= b[3]);
  const same = own([at(2, 1, 'FAKE'), at(4, 3, 'FAKE')]); assert.deepEqual(same.filter((k) => k[0] === 'fillText').map((k) => k[1]), ['FAKE', 'M5'], 'the same word at the same price: once'); assert.equal(same.filter((k) => k[0] === 'stroke').length, 1, 'and one cross where both end');
  const a = more(draw(model({ breaks: [at(1, 0, null, { price: 60_100 }), at(8, 3, 'FAKE')] })).calls, draw(model()).calls).filter((k) => k[0] === 'fill').map((k) => k[1]); assert.ok(a.indexOf(BREAK_COLORS.FAKE) < a.indexOf(BREAK_COLORS.watched));
});

test('on the page\'s chart scrolled back: cut at the window\'s edge, and no word for a candle that is not in it', () => {
  const far = draw(model({ breaks: [at(3, 2, 'FAKE')] }), 1, { offset: 40 }).calls; assert.ok(!far.some((k) => k[0] === 'fillText' && k[1] === 'FAKE')); assert.ok(draw(model({ breaks: [at(45, 2, 'FAKE')] }), 1, { offset: 40 }).calls.some((k) => k[0] === 'fillText' && k[1] === 'FAKE'));
});

test('its colours: the key level\'s violet, grey and white; never the candles\' green or red', () => {
  assert.equal(BREAK_COLORS.watched, LEVEL_COLORS.line); for (const x of Object.values(BREAK_COLORS)) assert.ok(![COLORS.bull, COLORS.bear].includes(x)); assert.equal(BREAK_HOLDS, 18);
});

test('M1 to H4 on M5\'s candles: a bead of M15 stands at the M5 candle it closed with, small dots between, the line goes on to the last finished candle while it is watched; M1\'s and M3\'s at their minute', () => {
  assert.deepEqual(BREAK_TIMES, Object.fromEntries(TIMES.map(({ id, ms }) => [id, ms]))); const last = C.at(-1).t, own = (breaks) => more(draw(model({ breaks })).calls, draw(model()).calls), big = (calls, color) => { const a = []; calls.forEach((k, i) => { if (k[0] === 'arc' && calls[i + 1]?.[0] === 'fill' && calls[i + 1][1] === color) a.push(k); }); return a; };
  const slotOf = () => { const xs = big(own([at(4, 3, null)]), BREAK_COLORS.watched).map((k) => k[1]); return xs[1] - xs[0]; }, slot = slotOf(), five = big(own([at(1, 0, null)]), BREAK_COLORS.watched)[0]; // (the last finished candle's place)
  const t = last - 7 * M5, arcs = big(own([{ tf: 'M15', t, price: 60_050, side: 1, n: 1, word: null }]), BREAK_COLORS.watched), R = Math.max(...arcs.map((k) => k[3])), beads = arcs.filter((k) => k[3] === R), dots = arcs.filter((k) => k[3] < R); assert.equal(R, five[3]);
  assert.deepEqual(beads.map((k) => Math.round((five[1] - k[1]) / slot)), [4, 1]); assert.deepEqual(dots.map((k) => Math.round((five[1] - k[1]) / slot)).sort(), [0, 1, 2, 3]); const words = own([{ tf: 'M15', t, price: 60_050, side: 1, n: 1, word: null }]).filter((k) => k[0] === 'fillText').map((k) => k[1]); assert.deepEqual(words, ['BREAK', 'M15']);
  for (const [tf, ms, n] of [['M1', M1, 4], ['M3', 3 * M1, 3]]) { const xs = big(own([{ tf, t: last - 2 * M5, price: 60_050, side: 1, n, word: null }]), BREAK_COLORS.watched).map((k) => k[1]); assert.equal(xs.length, n + 1); for (let k = 1; k <= n; k++) assert.ok(Math.abs(xs[k] - xs[k - 1] - (slot * ms) / M5) < 1e-6, tf); assert.ok(Math.abs(xs[0] - (five[1] - 1.5 * slot + (slot * ms) / M5 / 2)) < 1e-6, tf); }
  assert.ok(!own([{ tf: 'H4', t: last - 200 * M5, price: 60_050, side: 1, n: 1, word: 'FAKE' }]).some((k) => k[0] === 'fillText'), 'judged further back than the candles shown'); assert.ok(own([{ tf: 'H4', t: last - 200 * M5, price: 60_050, side: 1, n: 3, word: null }]).some((k) => k[1] === 'H4'), 'still watched: its line is there');
});

test('timeframes that say the same of the same price share one word, in their order; another word or another price: one of its own; of each but M5 the newest that is on the chart', () => {
  const last = C.at(-1).t, said = (breaks) => more(draw(model({ breaks })).calls, draw(model()).calls).filter((k) => k[0] === 'fillText').map((k) => k[1]), w = (tf, ago, n, word, o = {}) => ({ tf, t: last - ago * M5, price: 60_050, side: 1, n, word, ...o }), pairs = (L) => L.flatMap((x, i) => (i % 2 ? [] : [`${x} ${L[i + 1]}`])).sort();
  assert.deepEqual(said([w('M30', 9, 0, null), w('M1', 3, 2, 'FAKE'), w('M5', 3, 2, 'FAKE'), w('M15', 6, 1, null), w('M3', 3, 1, 'FAKE')]).sort(), ['BREAK', 'FAKE', 'M1 M3 M5', 'M15 M30']); assert.deepEqual(pairs(said([w('M15', 6, 1, null), w('H1', 15, 0, null, { price: 60_140 })])), ['BREAK H1', 'BREAK M15']);
  assert.deepEqual(pairs(said([w('M15', 6, 1, null, { price: 90_000 }), w('M15', 15, 2, 'FAKE'), w('M15', 24, 1, 'FAKE', { price: 60_140 })])), ['FAKE M15']); assert.equal(breaksOf([w('D1', 6, 1, null)]), null); assert.equal(breaksOf([w('M1', 1, 0, null), w('M1', 2, 0, null), w('M1', 3, 0, null), w('H4', 1, 0, null)]).length, 3);
});

test('where the words stand: wherever there is room, clear of the candles and of each other', () => {
  const last = C.at(-1).t, objs = C.slice(-40), G = { objs, midOf: (i) => 20 * i + 10, py: (p) => 60_300 - p, area: { x: 0, y: 0, w: 820, h: 600 }, right: 800, slot: 20, line: 40 }, measure = (_, s, size) => s.length * 0.6 * size, hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0; let n = 0;
  for (let price = 59_850; price <= 60_150; price += 25) for (const side of [1, -1]) { const L = breaksOf([{ tf: 'M5', t: last - 4 * M5, price, side, n: 3, word: null }, { tf: 'H1', t: last - 15 * M5, price: price + 30, side, n: 0, word: null }, { tf: 'M1', t: last - M5, price, side, n: 2, word: 'FAKE' }]), at3 = breakPlaces(recorder(), L, G, { measure }); assert.equal(at3.length, 3);
    for (const [i, a] of at3.entries()) { assert.ok(a.x0 >= -3 && a.x1 <= 803 && a.y0 >= 0 && a.y1 <= 600); for (const b of at3.slice(i + 1)) assert.ok(!hit(a, b)); for (const [k, b] of objs.entries()) if (hit(a, { x0: 20 * k, x1: 20 * k + 20, y0: G.py(b.h), y1: G.py(b.l) })) n++; } }
  assert.equal(n, 0);
});
