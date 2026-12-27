import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindOf, leanOf, patternScore, PATTERN_SCORE, PATTERN_FRAMES } from '../src/analyzers/patternScore.js';
import { PATTERN_WEIGHTS } from '../src/analyzers/patternScoreTable.js';
import { PatternScoreFeed } from '../src/data/patternScoreFeed.js';
import { patternScoreOf, patternFuse, patternPlace, PATTERN_SIZE, PATTERN_COLORS, PATTERN_LIFE_MS } from '../src/ui/patternScoreDraw.js';
import { ODDS_COLORS } from '../src/ui/oddsDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * Pattern Score: the engine (src/analyzers/patternScore.js), its data (src/data/patternScoreFeed.js) and the tile (src/ui/patternScoreDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call.
 * Without the key, or while the data is not live, the picture is what it always was, call for call.
 * (That the engine says the same as the measured rule on real candles: mockups/pattern-score/tools/app.mjs.)
 */
const M1 = 60_000, M5 = 300_000, M15 = 900_000, file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
/** A walk of candles from a seed: the same each time. from: the first one's time; end: how many times bigger the last three are. */
function walk(n, ms, seed = 1, from = 0, end = 1) {
  let s = seed, c = 60_000; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, out = [], move = () => (rnd() + rnd() + rnd() - 1.5) * 60, big = (i) => (i < n - 3 ? 1 : end);
  for (let i = 0; i < n; i++) { const o = c; c = o + move() * big(i); out.push({ t: from + i * ms, o, h: Math.max(o, c) + rnd() * 25 * big(i), l: Math.min(o, c) - rnd() * 25 * big(i), c }); }
  return out;
}
/** The three timeframes' finished candles at the M5 close T, each a walk of its own. */
const at = (T, seed = 1, n = 400) => { const C = Object.fromEntries(Object.entries(PATTERN_FRAMES).map(([f, ms], i) => { const end = Math.floor(T / ms) * ms; return [f, walk(n, ms, seed * 7 + i, end - n * ms, 1 + (seed % 5))]; })); C.M5[n - 1] = fiveOf(C.M1.slice(-5)); return C; };
/** The M5 candle that five M1 ones make. */
const fiveOf = (L) => ({ t: L[0].t, o: L[0].o, h: Math.max(...L.map((b) => b.h)), l: Math.min(...L.map((b) => b.l)), c: L[4].c });
/** The rule told once more, the long way. */
function slow(C) {
  let sum = PATTERN_WEIGHTS.base; const parts = {};
  for (const f of ['M1', 'M5', 'M15']) {
    const L = C[f]; let atr = 0; const A = []; for (let i = 0; i < L.length; i++) { const tr = i ? Math.max(L[i].h, L[i - 1].c) - Math.min(L[i].l, L[i - 1].c) : L[i].h - L[i].l; if (i < 14) { atr += tr / 14; A.push(i === 13 ? atr : NaN); } else { atr += (tr - atr) / 14; A.push(atr); } }
    const kind = (b, a) => { const up = b.c >= b.o, size = Math.abs(b.c - b.o) / a, ahead = (up ? b.h - Math.max(b.o, b.c) : Math.min(b.o, b.c) - b.l) / a; let k = up ? 6 : 0; if (size >= 0.7) k += 4; else if (size >= 0.2) k += 2; return ahead > 0.35 ? k + 1 : k; };
    const n = L.length, a = A[n - 1]; let own = PATTERN_WEIGHTS.patterns[f][12 * kind(L[n - 2], A[n - 2]) + kind(L[n - 1], a)];
    [L[n - 1], L[n - 2], L[n - 3]].forEach((b, q) => { const body = (b.c - b.o) / a, up = (b.h - Math.max(b.o, b.c)) / a, down = (Math.min(b.o, b.c) - b.l) / a, w = PATTERN_WEIGHTS.sizes[f].slice(3 * q, 3 * q + 3); own += w[0] * Math.max(-3, Math.min(3, body)) + w[1] * Math.min(3, up) + w[2] * Math.min(3, down); });
    parts[f] = own / 1e4; sum += own;
  }
  return { score: sum / 1e4, parts };
}
const T0 = 3000 * M15;

test('the weights are the locked ones, 144 patterns a timeframe and nine sizes', () => {
  const W = JSON.parse(file('mockups/pattern-score/data/weights.json')); assert.equal(PATTERN_WEIGHTS.base, W.base);
  for (const f of ['M1', 'M5', 'M15']) { assert.deepEqual([...PATTERN_WEIGHTS.patterns[f]], W.patterns[f]); assert.deepEqual([...PATTERN_WEIGHTS.sizes[f]], W.sizes[f]); assert.equal(PATTERN_WEIGHTS.patterns[f].length, 144); assert.equal(PATTERN_WEIGHTS.sizes[f].length, 9); assert.ok(Object.isFrozen(PATTERN_WEIGHTS.patterns[f]) && Object.isFrozen(PATTERN_WEIGHTS.sizes[f])); }
});

test('a candle is one of 12 kinds: its side, its body, a long wick at the end it was going to', () => {
  const b = (o, h, l, c) => ({ o, h, l, c }), a = 100; assert.deepEqual([b(0, 10, -5, 10), b(0, 60, -5, 10), b(0, 40, -90, 40), b(0, 90, 0, 40), b(0, 90, 0, 80), b(0, 130, 0, 80)].map((x) => kindOf(x, a)), [6, 7, 8, 9, 10, 11]);
  assert.deepEqual([b(0, 5, -10, -10), b(0, 5, -60, -10), b(0, 90, -40, -40), b(0, 0, -90, -40), b(0, 0, -90, -80), b(0, 0, -130, -80)].map((x) => kindOf(x, a)), [0, 1, 2, 3, 4, 5]); assert.equal(kindOf(b(0, 0, 0, 0), a), 6, 'one that did not move'); assert.deepEqual([kindOf(b(0, 20, 0, 20), a), kindOf(b(0, 70, 0, 70), a), kindOf(b(0, 45, 0, 10), a)], [8, 10, 6], 'at the edges');
});

test('the score: each timeframe\'s pattern and sizes with their own weights, added up; said from 52.5 % on, strongly from 54 %', () => {
  assert.deepEqual({ ...PATTERN_SCORE }, { bar: 0.10, strong: 0.16, small: 0.2, big: 0.7, wick: 0.35, atr: 14, back: 3, body: 3, reach: 3, fewest: 250 }); const seen = { up: 0, down: 0, strong: 0, quiet: 0 }, kinds = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const C = at(T0 + (seed % 3) * M5, seed), r = patternScore(C), s = slow(C); assert.ok(Math.abs(r.score - s.score) < 1e-9, `${seed}`); for (const f of ['M1', 'M5', 'M15']) { assert.ok(Math.abs(r.parts[f] - s.parts[f]) < 1e-9, `${seed} ${f}`); kinds.add(leanOf(C[f], f).pattern); }
    assert.equal(r.side, r.score > 0 ? 1 : -1); assert.equal(r.speaks, Math.abs(r.score) >= 0.1); assert.equal(r.strong, Math.abs(r.score) >= 0.16); assert.equal(r.pct, Math.round(100 / (1 + Math.exp(-Math.abs(r.score))))); if (r.speaks) { seen[r.side > 0 ? 'up' : 'down']++; assert.ok(r.pct >= 52); if (r.strong) { seen.strong++; assert.ok(r.pct >= 54); } } else seen.quiet++;
  }
  assert.ok(seen.up > 20 && seen.down > 20 && seen.strong > 10 && seen.quiet > 100 && kinds.size > 80, `${JSON.stringify(seen)} ${kinds.size}`);
});

test('nothing is guessed: too few candles, a hole among them, one that is not whole, no move at all, or nothing: nothing', () => {
  const C = at(T0, 5); assert.ok(patternScore(C));
  for (const f of ['M1', 'M5', 'M15']) {
    assert.ok(patternScore({ ...C, [f]: C[f].slice(-250) })); assert.equal(patternScore({ ...C, [f]: C[f].slice(-249) }), null); assert.equal(patternScore({ ...C, [f]: C[f].filter((_, i) => i !== 390) }), null); assert.ok(patternScore({ ...C, [f]: C[f].filter((_, i) => i !== 20) }), 'a hole long before does not matter');
    assert.equal(patternScore({ ...C, [f]: C[f].map((b, i) => (i === 398 ? { ...b, h: NaN } : b)) }), null); assert.equal(patternScore({ ...C, [f]: C[f].map((b) => ({ ...b, o: 6e4, h: 6e4, l: 6e4, c: 6e4 })) }), null); for (const x of [null, undefined, []]) assert.equal(patternScore({ ...C, [f]: x }), null);
  }
  for (const x of [null, undefined, {}]) assert.equal(patternScore(x), null);
});

test('the feed: read at the M5 close, when all its candles are there (until then it waits), sure enough or not, and the same until the next one; the same after a reload; later candles are not read; not live: nothing', () => {
  let said = 0, quiet = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const T = T0 + (seed % 3) * M5, C = at(T, seed), ctx = { openTime: T, closed: C.M5 }, state = { M1: { candles: C.M1 }, M15: { candles: C.M15 } }, feed = () => new PatternScoreFeed({ structures: { state } }), f = feed(), x = patternScore(C), r = f.value({ live: true, ctx }); if (x.speaks) said++; else quiet++;
    const waits = { wait: true, t: T }; assert.deepEqual(r, { side: x.side, pct: x.pct, speaks: x.speaks, strong: x.strong, parts: x.parts, t: T }); assert.equal(f.value({ live: false, ctx }), null); assert.equal(f.value({ live: true, ctx: null }), null);
    const next = walk(4, M1, seed + 90, T); state.M1 = { candles: [...C.M1, ...next].slice(-399) }; state.M15 = { candles: [...C.M15, { ...C.M15.at(-1), t: Math.floor(T / M15) * M15 }] }; assert.equal(f.value({ live: true, ctx }), r, 'the very same one'); const again = feed().value({ live: true, ctx }); for (const k of ['side', 'pct', 'speaks', 'strong', 't']) assert.equal(again[k], r[k]); for (const k of ['M1', 'M5', 'M15']) assert.ok(Math.abs(again.parts[k] - r.parts[k]) < 1e-9, 'loaded again, four minutes on');
    state.M1 = { candles: C.M1.slice(0, -1) }; const g = feed(); assert.deepEqual(g.value({ live: true, ctx }), waits, 'the last M1 candle is on its way'); state.M1 = { candles: C.M1 }; state.M15 = { candles: C.M15.slice(0, -1) }; assert.deepEqual(g.value({ live: true, ctx }), waits, 'the last M15 one'); state.M15 = { candles: C.M15 }; assert.deepEqual(g.value({ live: true, ctx: { openTime: T, closed: C.M5.slice(0, -1) } }), waits, 'the last M5 one'); assert.equal(g.value({ live: false, ctx }), null, 'waiting, but not live'); assert.deepEqual(g.value({ live: true, ctx }), r, 'all there');
    assert.deepEqual(feed().value({ live: true, ctx: { openTime: T, closed: C.M5.map((b, i) => (i === 399 ? { ...b, o: b.o + 0.01, c: b.c - 3 } : b)) } }), r, 'the engine\'s own newest candle, a little off the exchange\'s, is not read');
    assert.deepEqual(f.value({ live: true, ctx: { openTime: T + M5, closed: C.M5 } }), { wait: true, t: T + M5 }, 'the next candle: not the old answer');
  }
  assert.ok(said > 8 && quiet > 8, `${said} ${quiet}`); assert.deepEqual(new PatternScoreFeed().value({ live: true, ctx: { openTime: T0, closed: [] } }), { wait: true, t: T0 }); assert.equal(new PatternScoreFeed().value(), null);
});

// ---- the picture
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; c.fillText = (s, x, y) => { calls.push(['fillText', String(s), x, y, c.fillStyle, c.size()]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo', 'bezierCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; c.createLinearGradient = (...a) => ({ at: a, addColorStop() {} }); return c;
}
/** wave: the newest candles are the lowest; high: they reach the chart's top. */
const wave = (from) => Array.from({ length: 130 }, (_, i) => { const y = (k) => 60_000 + 200 * Math.cos((k - from) / 9), o = y(i), c = y(i + 1); return { t: i * M5, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c }; }), LOWER = wave(129 - 9 * Math.PI), HIGH = wave(120), SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const OPEN = LOWER.at(-1).t, LEFT = 270, ODDS = { side: 1, pct: 78 }, POOLS = { side: 1, pct: 67, up: 60_150, down: 59_700 }; // (30 seconds into the candle)
const UP = { side: 1, pct: 54, speaks: true, strong: false, parts: { M1: 0.08, M5: 0.05, M15: -0.02 }, t: OPEN }, DOWN = { side: -1, pct: 56, speaks: true, strong: true, parts: { M1: -0.07, M5: -0.02, M15: -0.16 }, t: OPEN }, HOT = { side: 1, from: OPEN - 7 * M1, t: OPEN }, WEAK = { side: 1, pct: 51, speaks: false, strong: false, parts: { M1: 0.05, M5: -0.03, M15: 0.02 }, t: OPEN }, WAIT = { wait: true, t: OPEN };
const model = (o = {}, live = true, list = LOWER, left = LEFT) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(list.slice(0, -1), list.at(-1), 'M5', [], left, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL', 'R500', 'S5'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, market: null, move: { p: 60_000, near: 60, far: 95, passed: false }, foot: null, absorb: null, odds: ODDS, liquidity: POOLS, ...o });
const draw = (m, aspect = 16 / 9, page = null, view = { offset: 0 }) => { const f = page ? { width: page[0], height: page[1], base: page[1], view } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); assert.equal(c.globalAlpha, 1); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, width: f.width }; };
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]], [1, [862, 470]], [1, [1200, 644]], [1, [1810, 980]]];
/** What a picture draws more than another, whose calls are all there in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };
const words = (L) => L.filter((k) => k[0] === 'fillText');
const pair = (v, o = {}, a = 16 / 9, page = null, list = LOWER, left = LEFT) => { const was = draw(model(o, true, list, left), a, page), r = draw(model({ patternScore: v, ...o }, true, list, left), a, page); return { was, r, own: more(r.calls, was.calls) }; };
const boxOf = (own) => { const k = own.filter((q) => q[0] === 'arcTo'), X = k.map((q) => q[1]), Y = k.map((q) => q[2]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; };
const tileOf = (a, page, o) => boxOf(more(draw(model(o), a, page).calls, draw(model({ ...o, liquidity: undefined }), a, page).calls)); // Draw on Liquidity's
const triOf = (own) => { const i = own.findIndex((k, j) => k[0] === 'moveTo' && own[j + 1][0] === 'lineTo' && own[j + 2][0] === 'lineTo' && own[j + 3]?.[0] === 'closePath'); return { foot: own[i][2], tip: own[i + 2][2], color: own.slice(i).find((k) => k[0] === 'fill')[1] }; };

test('without the key, not whole, without the Close Odds, or not live: the picture is what it was, call for call', () => {
  for (const [a, page] of ALL) { const was = draw(model(), a, page).calls; for (const x of [undefined, null, 5, 'up', {}, [], { side: 1 }, { ...UP, side: 0 }, { ...UP, pct: 54.2 }, { ...UP, pct: NaN }, { ...UP, pct: 49 }, { ...UP, pct: 100 }, { ...UP, t: undefined }, { ...UP, parts: null }, { ...UP, parts: { M1: 1, M5: 1 } }, { ...UP, parts: { M1: 1, M5: NaN, M15: 1 } }]) assert.deepEqual(draw(model({ patternScore: x }), a, page).calls, was, JSON.stringify(x));
    for (const x of [UP, WEAK, WAIT]) assert.deepEqual(draw(model({ patternScore: x }, false), a, page).calls, draw(model({}, false), a, page).calls); const bare = { odds: undefined, liquidity: undefined }; assert.deepEqual(draw(model({ ...bare, patternScore: UP }), a, page).calls, draw(model(bare), a, page).calls); }
  assert.deepEqual(patternScoreOf({ ...DOWN, more: 1 }), { side: -1, pct: 56, speaks: true, strong: true, parts: [-0.07, -0.02, -0.16], t: OPEN }); assert.deepEqual(patternScoreOf(WAIT), { wait: true }); const old = { ...DOWN }; delete old.speaks; assert.equal(patternScoreOf(old).strong, false, 'not said to be sure enough: grey');
});

test('sure enough and new, the whole tile: left of the others at the top right, as high; three small candles, its side and the %; the rest of the picture is as it was', () => {
  for (const [a, page] of ALL) for (const v of [UP, DOWN]) {
    const { r, own } = pair(v, {}, a, page), b = boxOf(own), L = tileOf(a, page), line = r.L.line, where = `${a} ${page} ${v.side}`, up = v.side > 0, tone = up ? ODDS_COLORS.up : ODDS_COLORS.down; assert.deepEqual(words(own).map((k) => k[1]).sort(), ['%', String(v.pct)], where); assert.ok(words(own).every((k) => k[4] === ODDS_COLORS.white && k[2] > b.x0 && k[2] < b.x1));
    assert.ok(Math.abs(b.y0 - L.y0) < 0.01 && Math.abs(b.y1 - L.y1) < 0.01, `${where}: as high`); assert.ok(b.x1 < L.x0 && b.x1 > L.x0 - 0.12 * line, `${where}: beside it`); assert.ok(b.x1 - b.x0 < 1.6 * line, `${where}: small`);
    const fills = own.filter((k) => k[0] === 'fill').map((k) => k[1]), t = triOf(own); assert.equal(fills[0], v.strong ? (up ? ODDS_COLORS.upDeep : ODDS_COLORS.downDeep) : ODDS_COLORS.plate, `${where}: filled only when strong`); assert.ok(up ? t.tip < t.foot : t.tip > t.foot, `${where}: its way`); assert.equal(t.color, v.strong ? ODDS_COLORS.white : tone); assert.equal(own.find((k) => k[0] === 'stroke')[1], v.strong ? tone : up ? PATTERN_COLORS.upRim : PATTERN_COLORS.downRim);
    const bars = own.filter((k) => k[0] === 'fillRect').slice(1); assert.equal(bars.length, 6, `${where}: three small candles`); const bodies = bars.filter((_, i) => i % 2 === 0), mid = up ? bodies[0][2] + bodies[0][4] : bodies[0][2], leans = Object.values(v.parts); bodies.forEach((k, i) => { const u = leans[i] > 0; assert.ok(Math.abs((u ? k[2] + k[4] : k[2]) - mid) < 0.01, `${where}: from the middle`); assert.equal(k[5], v.strong ? ODDS_COLORS.white : u ? ODDS_COLORS.up : ODDS_COLORS.down); assert.ok(!i || k[1] > bodies[i - 1][1]); }); for (const k of bars) assert.ok(k[1] > b.x0 && k[1] + k[3] < b.x1 && k[2] > b.y0 && k[2] + k[4] < b.y1, `${where}: in the tile`);
    const by = (i) => Math.abs(leans[i]); assert.ok(by(0) > by(1) && bodies[0][4] > bodies[1][4], 'the more it leans, the longer'); assert.equal(Math.max(...bodies.map((k) => k[4])) <= PATTERN_SIZE.most * PATTERN_SIZE.tall * line + 1e-9, true);
  }
});

test('its neighbours: left of Overheat when it is hot, of the Close Odds without Draw on Liquidity; the same tile everywhere', () => {
  for (const [a, page] of ALL) { const line = draw(model(), a, page).L.line, wide = (b) => (b.x1 - b.x0) / line, first = boxOf(pair(UP, {}, a, page).own), hot = pair(UP, { heat: HOT }, a, page), fire = boxOf(more(draw(model({ heat: HOT }), a, page).calls, draw(model(), a, page).calls).slice(-60)), b = boxOf(hot.own); assert.ok(b.x1 < fire.x0 && b.x1 > fire.x0 - 0.12 * line, `${a} ${page}`); assert.ok(Math.abs(wide(b) - wide(first)) < 0.01 || a < 0.5, `${a} ${page}`); const alone = boxOf(pair(UP, { liquidity: undefined }, a, page).own); assert.ok(alone.x1 > first.x1 + 0.8 * line); }
  // as wide for every number, and place itself
  const one = [52, 54, 58, 61].map((pct) => boxOf(pair({ ...UP, pct }).own)); for (const b of one) assert.deepEqual(b, one[0]);
  const c = recorder(), measure = (q, s, size) => String(s).length * 0.6 * size, beside = { x0: 900, x1: 1000, y0: 10, y1: 30 }, place = (x1, y = [10, 30], whole = true) => patternPlace(c, { whole, beside, line: 40, rows: [{ x0: 0, x1, y0: y[0], y1: y[1] }] }, measure), p = place(0); assert.ok(p.trio); assert.deepEqual([p.x1, p.y0, p.y1], [900 - PATTERN_SIZE.apart * 40, 10, 30]);
  const less = place(p.x0); assert.equal(less.trio, false, 'no room for the small candles: the score alone'); assert.ok(less.x0 > p.x0 + 0.3 * 40); assert.equal(place(less.x0), null, 'no room at all: nothing'); assert.deepEqual(place(890, [30, 50]), p, 'a row under it is not in its way'); assert.deepEqual(place(0, [10, 30], false), less, 'the slim one: as wide as the score alone, its right end where it was');
});

test('no room: the small candles go first, then the tile; it is never on the volatility\'s row or the event beside it', () => {
  const event = { name: 'CPI', m: 12, strong: true, hot: false, left: 0.5 }; let bare = 0, none = 0;
  for (const [a, page] of ALL) for (const [heat, vol, ev] of [[null, { level: 2, trend: 0, spike: false }, null], [HOT, { level: 4, trend: 1, spike: true }, null], [HOT, { level: 4, trend: 1, spike: true }, event]]) {
    const o = { heat, vol, event: ev }, { r, own } = pair(UP, o, a, page); if (!own.length) { none++; continue; } const b = boxOf(own), rects = own.filter((k) => k[0] === 'fillRect').length; if (rects < 7) bare++; const mine = new Set(own.filter((k) => k[0] === 'fillText')); for (const k of words(r.calls)) { if (mine.has(k)) continue; const w = k[1].length * 0.6 * k[5], y = Math.abs(k[3] - (b.y0 + b.y1) / 2) < 0.3 * (b.y1 - b.y0); assert.ok(!y || k[2] + w <= b.x0 || k[2] >= b.x0, `${a} ${page}: ${k[1]}`); }
  }
  assert.ok(bare + none < 12, `${bare} ${none}`);
});

test('the fuse burns down in the candle\'s first two minutes, then the tile is slim and grey, its arrow in a dim colour, until the candle closes', () => {
  const v = patternScoreOf(UP), run = { t: OPEN }; assert.equal(PATTERN_LIFE_MS, 120_000); assert.deepEqual([300, 270, 240, 180, 100].map((left) => patternFuse(v, run, left)), [1, 0.75, 0.5, 0, 0]); for (const x of [null, undefined, NaN]) assert.equal(patternFuse(v, run, x), 0); assert.equal(patternFuse(v, undefined, 270), 0); for (const x of [WEAK, WAIT]) assert.equal(patternFuse(patternScoreOf(x), run, 290), 0);
  for (const [left, share] of [[300, 1], [285, 0.875], [240, 0.5], [181, 1 / 120]]) { const { own } = pair(UP, {}, 16 / 9, null, LOWER, left), b = boxOf(own), k = own.find((q) => q[0] === 'fillRect'); assert.ok(Math.abs(k[3] / (b.x1 - b.x0) - share) < 0.005, `${left}`); assert.equal(k[1], b.x0); assert.ok(Math.abs(k[2] + k[4] - b.y1) < 0.01, 'along its foot'); assert.equal(k[5], ODDS_COLORS.up); }
  for (const [a, page] of ALL) for (const v of [UP, DOWN]) { const whole = boxOf(pair(v, {}, a, page).own); for (const left of [180, 120, 5, 0]) { const { r, own } = pair(v, {}, a, page, LOWER, left), b = boxOf(own), where = `${a} ${page} ${v.side} ${left}`; slimIs(own, v, r.L.line, where); assert.equal(triOf(own).color, v.side > 0 ? ODDS_COLORS.up : ODDS_COLORS.down, where); assert.ok(Math.abs(b.x1 - whole.x1) < 0.01 && Math.abs(b.y0 - whole.y0) < 0.01, `${where}: its right end stays`); assert.ok(b.x0 > whole.x0 + 0.3 * r.L.line, `${where}: slimmer`); } }
});

/** The slim tile: a dark ground with a grey rim, no small candles, no fuse, a grey number. */
function slimIs(own, v, line, where) {
  assert.deepEqual(words(own).map((k) => [k[1], k[4]]).sort(), [['%', PATTERN_COLORS.ink], [String(v.pct), PATTERN_COLORS.ink]], where); assert.equal(own.filter((k) => k[0] === 'fillRect').length, 0, `${where}: no small candles, no fuse`); assert.equal(own.find((k) => k[0] === 'fill')[1], ODDS_COLORS.plate, where); assert.deepEqual(own.filter((k) => k[0] === 'stroke').map((k) => k[1]), [ODDS_COLORS.rim], where); const b = boxOf(own); assert.ok(b.x1 - b.x0 < 1.15 * line, `${where}: small`);
}

test('not sure enough: slim and grey from the first second to the last; 50 %: a dash, no side; its candles on their way: three dots', () => {
  for (const [a, page] of ALL) for (const v of [WEAK, { ...WEAK, side: -1, pct: 52 }]) { let first = null; for (const left of [299, 270, 181, 100, 3]) { const { r, own } = pair(v, {}, a, page, LOWER, left), where = `${a} ${page} ${v.side} ${left}`, t = triOf(own); slimIs(own, v, r.L.line, where); assert.equal(t.color, PATTERN_COLORS.mark, where); assert.ok(v.side > 0 ? t.tip < t.foot : t.tip > t.foot, `${where}: its way`); first ??= boxOf(own); assert.deepEqual(boxOf(own), first, 'where it was'); } }
  for (const side of [1, -1]) { const even = pair({ ...WEAK, side, pct: 50 }).own; assert.equal(even.filter((k) => k[0] === 'moveTo').length, pair(WEAK).own.filter((k) => k[0] === 'moveTo').length - 1, 'no arrow'); assert.equal(even.filter((k) => k[0] === 'rect').length, 1); assert.deepEqual(even, pair({ ...WEAK, pct: 50 }).own, 'the same for both sides'); }
  for (const [a, page] of ALL) { const { own } = pair(WAIT, {}, a, page, LOWER, 298), dots = own.filter((k) => k[0] === 'arc'); assert.equal(words(own).length, 0, 'no number'); assert.equal(dots.length, 3); const b = boxOf(own); assert.ok(dots.every((k) => k[1] > b.x0 && k[1] < b.x1 && k[2] > b.y0 && k[2] < b.y1)); assert.deepEqual(b, boxOf(pair(WEAK, {}, a, page).own), 'the slim tile\'s place'); }
});

test('a candle up there: no ground, the small candles, the arrow and the number alone with a dark rim, in the side\'s colours', () => {
  for (const v of [UP, DOWN]) { const { own } = pair(v, {}, 16 / 9, null, HIGH), tone = v.side > 0 ? ODDS_COLORS.up : ODDS_COLORS.down; assert.equal(own.filter((k) => ['arcTo', 'clip'].includes(k[0])).length, 0, 'no ground'); assert.equal(triOf(own).color, tone); assert.deepEqual(own.filter((k) => k[0] === 'fillRect').map((k) => k[5]), Object.values(v.parts).flatMap((q) => Array(2).fill(q > 0 ? ODDS_COLORS.up : ODDS_COLORS.down))); assert.equal(own.filter((k) => k[0] === 'strokeRect' && k[5] === ODDS_COLORS.dark).length, 3); assert.equal(own.filter((k) => k[0] === 'strokeText').length, 2); }
  for (const v of [WEAK, { ...WEAK, pct: 50 }]) { const { own } = pair(v, {}, 16 / 9, null, HIGH); assert.equal(own.filter((k) => ['arcTo', 'clip', 'fillRect'].includes(k[0])).length, 0, 'the slim one: no ground'); assert.deepEqual(own.filter((k) => k[0] === 'stroke').map((k) => k[1]), [ODDS_COLORS.dark]); assert.equal(own.filter((k) => k[0] === 'strokeText').length, 2); }
});

test('the plates at the top right stand where they did; the level\'s label and the words at the chart\'s top never lie on the tile', () => {
  const find = (r, s) => words(r.calls).find((k) => k[1] === s), on = (k, b, mid = 0) => { const w = k[1].length * 0.6 * k[5], x = k[2] - mid * w; return x < b.x1 && x + w > b.x0 && Math.abs(k[3] - (b.y0 + b.y1) / 2) < k[5] / 2 + (b.y1 - b.y0) / 2 - 1; };
  for (const [a, page] of ALL) { for (const [o, word] of [[{ five: { side: 1, grade: 2, late: false, dip: false } }, 'STRONG UP'], [{ dip: { side: 1, kind: 'dip', strong: true, late: false } }, 'STRONG DIP']]) { const { was, r } = pair(DOWN, o, a, page); assert.deepEqual(find(r, word), find(was, word), `${a} ${page} ${word}`); }
    const b = boxOf(pair(UP, {}, a, page).own); for (let price = 59_900; price <= 60_260; price += 10) { const p = { price, role: 'RES', tags: ['PDL', 'R500', 'S5'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }; for (const k of words(draw(model({ patternScore: UP, level: p }), a, page).calls)) assert.ok(k[1] === '54' || k[1] === '%' || !on(k, b), `${a} ${page} ${price}: ${k[1]}`); } }
  let was = 0; for (const a of SHAPES) { const b = boxOf(pair(UP, { level: null }, a).own); for (const back of [6, 9, 12, 15]) for (let price = 60_000; price <= 60_230; price += 10) { const end = LOWER.length - back, structure = { chochBreak: { dir: -1, price, from: LOWER[end - 6].t, t: LOWER[end].t } }, look = (o) => words(draw({ ...model({ level: null, ...o }), chart: chartOf(LOWER.slice(0, -1), LOWER.at(-1), 'M5', [], LEFT, structure) }, a).calls).find((k) => /^CHoCH/.test(k[1])), bare = look({}), now = look({ patternScore: UP }); if (!bare) continue; if (on(bare, b, 0.5)) was++; else if (now) assert.deepEqual(now, bare, 'one that was not in its way stays'); assert.ok(!now || !on(now, b, 0.5), `${a} ${back} ${price}`); } } assert.ok(was > 0, `without it a word would have stood there: ${was}`);
});

test('the app reads it out of what it has: no request, connection, timer or sound of its own; its files are in the offline shell', () => {
  const bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'); assert.match(main, /patternScore: patternScoreFeed\.value\(\{ live, ctx: fresh \? e\.ctx : null \}\)/); assert.match(main, /touch: null, patternScore: null, breaks: null/); assert.match(main, /new PatternScoreFeed\(\{ structures \}\)/);
  for (const f of ['src/analyzers/patternScore.js', 'src/analyzers/patternScoreTable.js', 'src/data/patternScoreFeed.js', 'src/ui/patternScoreDraw.js']) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /fetch|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random|Date\.now/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
});
