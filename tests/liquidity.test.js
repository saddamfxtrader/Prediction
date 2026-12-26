import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { poolsOf, drawOnLiquidity, LIQUIDITY } from '../src/analyzers/liquidity.js';
import { groupCandles, swingsOf } from '../src/analyzers/levels.js';
import { LiquidityFeed } from '../src/data/liquidityFeed.js';
import { LATE_MS } from '../src/data/absorbFeed.js';
import { liquidityOf, liquidityPlace, LIQUIDITY_COLORS, LIQUIDITY_SIZE } from '../src/ui/liquidityDraw.js';
import { ODDS_COLORS } from '../src/ui/oddsDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * Draw on Liquidity: the pools and the chance (src/analyzers/liquidity.js), their data (src/data/liquidityFeed.js) and the tile with its arrow heads (src/ui/liquidityDraw.js, called from
 * src/ui/pipDraw.js), on a fake 2D context that records every call. Without the key, or while the data is not live, the picture is what it always was, call for call.
 * (That the engine says the same as the measured rule on real candles: mockups/liquidity-draw/tools/app.mjs.)
 */
const M1 = 60_000, M5 = 300_000, M15 = 900_000;
/** A walk of M5 candles from a seed: the same each time. */
function walk(n, seed = 1, from = 0) {
  let s = seed, c = 60_000; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, out = [];
  for (let i = 0; i < n; i++) { const o = c, d = () => (rnd() + rnd() + rnd() - 1.5) * 90; c = o + d(); out.push({ t: from + i * M5, o, h: Math.max(o, c) + rnd() * 40, l: Math.min(o, c) - rnd() * 40, c, v: 1 }); }
  return out;
}
/** The rule told once more, the long way: every swing of the last 5 days against every candle after it. */
function slow(m15, m5, run) {
  const list = m15.slice(-484), T = list.at(-1).t + M15, after = [...m5.filter((b) => b.t >= T), run], up = [], down = [];
  for (let j = 2; j < list.length - 2; j++) {
    const b = list[j], q = [list[j - 2], list[j - 1], list[j + 1], list[j + 2]], later = [...list.slice(j + 1), ...after]; if (b.t < T - 480 * M15) continue;
    if (q.every((x, i) => (i < 2 ? b.h > x.h : b.h >= x.h)) && later.every((x) => x.h < b.h)) up.push(b.h);
    if (q.every((x, i) => (i < 2 ? b.l < x.l : b.l <= x.l)) && later.every((x) => x.l > b.l)) down.push(b.l);
  }
  if (!up.length || !down.length) return null;
  const u = Math.min(...up), d = Math.max(...down), a = Math.log(u / run.c), b = Math.log(run.c / d), pct = (100 * b) / (a + b); return { side: pct >= 50 ? 1 : -1, pct: Math.min(99, Math.round(Math.max(pct, 100 - pct))), up: u, down: d };
}

test('the pools: the nearest swing high and low of M15 of 5 days that no candle has been at since; the chance is the other distance as a share of both', () => {
  let said = 0, none = 0; const sides = { 1: 0, '-1': 0 };
  for (let seed = 1; seed <= 40; seed++) { const m5 = walk(1500, seed), m15 = groupCandles(m5, M5, M15); for (const cut of [0, 1, 2]) { const run = m5.at(-1 - cut), kept = m15.filter((b) => b.t + M15 <= run.t), since = m5.filter((b) => b.t >= kept.at(-1).t + M15 && b.t < run.t), r = drawOnLiquidity(poolsOf(kept, since), run); assert.deepEqual(r, slow(kept, since, run), `${seed}, ${cut}`); if (r) { said++; sides[r.side]++; assert.ok(r.up > run.h && r.down < run.l && r.pct >= 50 && r.pct <= 99); } else none++; } }
  assert.ok(said > 60 && none > 0 && sides[1] > 10 && sides[-1] > 10, `${said} ${none}`);
  const at = (h, l, c) => drawOnLiquidity({ up: [100, 110], down: [90, 80] }, { h, l, c });
  assert.deepEqual(at(96, 94, 95), { side: 1, pct: 51, up: 100, down: 90 }); assert.deepEqual(at(99, 94, 98), { side: 1, pct: 81, up: 100, down: 90 }); assert.deepEqual(at(93, 90.5, 91), { side: -1, pct: 90, up: 100, down: 90 });
  assert.deepEqual(at(100, 94, 98), { side: -1, pct: 58, up: 110, down: 90 }, 'touched to the cent: the next one'); assert.deepEqual(at(99, 90, 95), { side: 1, pct: 77, up: 100, down: 80 }); assert.equal(at(99.999, 90.001, 99.999).pct, 99, 'never sure');
  assert.equal(at(110, 94, 98), null, 'none above any more'); assert.equal(at(99, 80, 95), null); assert.equal(at(99.5, 94, 94.868).pct, 50);
});

test('nothing is guessed: fewer candles than 5 days need, or anything missing: nothing; a swing older than 5 days does not count', () => {
  const m15 = groupCandles(walk(1500, 3), M5, M15), run = { h: 60_010, l: 59_990, c: 60_000 };
  assert.ok(poolsOf(m15.slice(-484))); assert.equal(poolsOf(m15.slice(-483)), null); for (const x of [null, undefined, []]) assert.equal(poolsOf(x), null);
  for (const x of [null, undefined, {}, { h: 1, l: 1 }, { ...run, c: NaN }, { ...run, l: 0 }, { ...run, c: 60_020 }, { ...run, c: 59_980 }]) assert.equal(drawOnLiquidity({ up: [70_000], down: [50_000] }, x), null, JSON.stringify(x)); assert.equal(drawOnLiquidity(null, run), null); assert.equal(drawOnLiquidity({ up: [], down: [50_000] }, run), null); assert.equal(drawOnLiquidity({ up: [70_000], down: [] }, run), null);
  // one swing high and one low, then a calm: known as long as their candles are among the last 480
  const calm = (n, j) => Array.from({ length: n }, (_, i) => ({ t: i * M15, o: 100, h: i === j ? 110 : 101, l: i === j ? 90 : 99, c: 100 })); assert.equal(LIQUIDITY.keep, 480);
  assert.deepEqual(poolsOf(calm(600, 120)), { up: [110], down: [90] }); assert.deepEqual(poolsOf(calm(600, 119)), { up: [], down: [] }); assert.deepEqual(poolsOf(calm(600, 597)), { up: [110], down: [90] }); assert.deepEqual(poolsOf(calm(600, 598)), { up: [], down: [] }, 'a swing is one once two candles have closed after it');
  assert.deepEqual(poolsOf(calm(600, 300), [{ h: 110, l: 99 }]), { up: [], down: [90] }, 'the M5 candles after them count'); assert.ok(swingsOf(calm(600, 300), 2, M15).length === 2);
});

test('the feed: once a candle out of what the app has; the same after a reload; late M15 candles for a minute, then nothing; a hole, no candles or not live: nothing', () => {
  const all = walk(1800, 7), T = 1650 * M5; assert.equal(T % M15, 0); let now = T + 1000; const state = { M15: { candles: [], last: null } }, feed = (s = state) => new LiquidityFeed({ structures: { state: s }, now: () => now });
  const have = (until) => { const c = groupCandles(all.filter((b) => b.t < until), M5, M15).slice(-999); state.M15 = { candles: c, last: c.at(-1).t }; }, ask = (open, o = {}) => { const b = all.find((q) => q.t === open); return { live: true, ctx: { openTime: open, closed: all.filter((q) => q.t < open).slice(-999) }, running: b, ...o }; };
  const right = (open, until) => slow(groupCandles(all.filter((b) => b.t < until), M5, M15), all.filter((b) => b.t < open), all.find((q) => q.t === open));
  have(T); const f = feed(); assert.ok(f.value(ask(T))); for (let k = 0; k < 9; k++) { const open = T + k * M5; now = open + 1000; if (open % M15 === 0) have(open); const r = f.value(ask(open)); assert.deepEqual(r, right(open, Math.floor(open / M15) * M15), `${k}`); assert.deepEqual(feed().value(ask(open)), r, 'after a reload'); }
  // the M15 candle that closed at T is not there yet: what the M5 candles say meanwhile, for a minute
  have(T - M15); now = T + LATE_MS - 1; const late = feed().value(ask(T)); assert.deepEqual(late, right(T, T - M15)); assert.ok(late); now = T + LATE_MS; assert.equal(feed().value(ask(T)), null); have(T - 2 * M15); now = T + 1000; assert.equal(feed().value(ask(T)), null, 'two are missing');
  now = T + M1; have(T); assert.ok(feed().value(ask(T))); now = T + 2 * M5 + 1; const two = ask(T + 2 * M5); assert.ok(feed().value(two)); for (const cut of [1, 2]) assert.equal(feed().value({ ...two, ctx: { ...two.ctx, closed: two.ctx.closed.filter((b) => b.t !== T + 2 * M5 - cut * M5) } }), null, 'a hole after the M15 candles');
  // inside a candle: the pools stay the same list, the running candle's own high takes one away
  const g = feed(), q = ask(T), r = g.value(q), kept = g.last.pools; assert.equal(g.value({ ...q, running: { ...q.running, c: q.running.l } }).up, r.up); assert.equal(g.last.pools, kept); const next = g.value({ ...q, running: { ...q.running, h: r.up } }); assert.ok(next === null || next.up > r.up); assert.equal(g.last.pools, kept);
  for (const o of [{ live: false }, { ctx: null }, { ctx: { openTime: T } }, { running: null }]) assert.equal(feed().value(ask(T, o)), null, JSON.stringify(Object.keys(o))); assert.equal(feed({ M15: { candles: [], last: null } }).value(ask(T)), null); assert.equal(new LiquidityFeed().value(ask(T)), null); assert.equal(feed().value(), null);
});

// ---- the picture
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; c.fillText = (s, x, y) => { calls.push(['fillText', String(s), x, y, c.fillStyle, c.size()]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; c.createLinearGradient = () => ({ addColorStop() {} }); return c;
}
/** wave: the newest candles are the lowest; high: they reach the chart's top. */
const wave = (from) => Array.from({ length: 130 }, (_, i) => { const y = (k) => 60_000 + 200 * Math.cos((k - from) / 9), o = y(i), c = y(i + 1); return { t: i * M5, o, h: Math.max(o, c) + 5, l: Math.min(o, c) - 5, c }; }), LOWER = wave(129 - 9 * Math.PI), HIGH = wave(127), SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const UP = { side: 1, pct: 78 }, B = { side: 1, pct: 67, up: 60_150, down: 59_700 }, S = { side: -1, pct: 73, up: 60_190, down: 59_850 }, SURE = { ...B, pct: 93 }, EVEN = { ...S, pct: 55 };
const model = (o = {}, live = true, list = LOWER, left = 150) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(list.slice(0, -1), list.at(-1), 'M5', [], left, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL', 'R500', 'S5'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, market: null, move: { p: 60_000, near: 60, far: 95, passed: false }, foot: null, absorb: null, ...o });
const draw = (m, aspect = 16 / 9, page = null) => { const f = page ? { width: page[0], height: page[1], base: page[1], view: { offset: 0 } } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, width: f.width }; };
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]], [1, [862, 470]], [1, [1200, 644]], [1, [1810, 980]]];
/** What a picture draws more than another, whose calls are all there in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };
const words = (L) => L.filter((k) => k[0] === 'fillText'), said = (L) => words(L).map((k) => k[1]).join(' ');
/** What the tile and its heads add to a picture that has the Close Odds: the calls of its own words, and the heads (three points each, in the margin). */
const xsOf = (own, name) => own.filter((k) => k[0] === name).map((k) => k[1]), heads = (own) => { const at = own.map((k, i) => (k[0] === 'beginPath' ? i : -1)).filter((i) => i >= 0 && own[i + 1]?.[0] === 'moveTo' && own[i + 2]?.[0] === 'lineTo' && own[i + 3]?.[0] === 'lineTo' && own[i + 4]?.[0] === 'closePath' && own[i + 5]?.[0] === 'stroke'); return at.map((i) => ({ x: own.slice(i + 1, i + 4).map((k) => k[1]), y: own.slice(i + 1, i + 4).map((k) => k[2]), fill: own[i + 6][1] })); };
const pair = (v, o = {}, a = 16 / 9, page = null, list = LOWER) => { const was = draw(model({ odds: UP, ...o }, true, list), a, page), r = draw(model({ odds: UP, liquidity: v, ...o }, true, list), a, page); return { was, r, own: more(r.calls, was.calls) }; };

test('without the key, not whole, without the Close Odds, or not live: the picture is what it was, call for call', () => {
  for (const [a, page] of ALL) { const was = draw(model({ odds: UP }), a, page).calls; for (const liquidity of [undefined, null, 5, 'BSL', {}, [], { side: 1, pct: 60 }, { ...B, side: 0 }, { ...B, pct: 49 }, { ...B, pct: 100 }, { ...B, pct: 66.5 }, { ...B, up: NaN }, { ...B, up: Infinity }, { ...B, down: 0 }, { ...B, down: B.up }]) assert.deepEqual(draw(model({ odds: UP, liquidity }), a, page).calls, was, JSON.stringify(liquidity)); assert.deepEqual(draw(model({ odds: UP, liquidity: B }, false), a, page).calls, draw(model({ odds: UP }, false), a, page).calls); assert.deepEqual(draw(model({ liquidity: B }), a, page).calls, draw(model(), a, page).calls); }
  assert.deepEqual(liquidityOf({ ...B, more: 1 }), B);
});

test('the tile: left of the Close Odds, as high, and the rest is as it was; at the same place whatever it says, also when the Close Odds say nothing', () => {
  for (const [a, page] of ALL) { let first = null; for (const v of [B, S, SURE, EVEN, { ...B, pct: 50 }, { ...S, pct: 99 }]) {
    const { was, r, own } = pair(v, {}, a, page), odds = more(was.calls, draw(model(), a, page).calls).filter((k) => k[0] === 'arcTo'), box = own.filter((k) => k[0] === 'arcTo'), line = r.L.line, X = box.map((k) => k[1]), Y = box.map((k) => k[2]), at = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], O = odds.map((k) => k[1]), H = odds.map((k) => k[2]), where = `${a} ${page} ${v.pct}`;
    assert.deepEqual(words(own).map((k) => k[1]).sort(), ['%', String(v.pct), v.side > 0 ? 'BSL' : 'SSL'].sort(), where); assert.ok(Math.abs(at[2] - Math.min(...H)) < 0.01 && Math.abs(at[3] - Math.max(...H)) < 0.01, `${where}: as high`); assert.ok(at[1] < Math.min(...O) && at[1] > Math.min(...O) - 0.12 * line, `${where}: beside it`);
    assert.ok(at[0] > 0.6 * r.width, `${where}: ${at[0] / r.width}`); first ??= at; assert.deepEqual(at, first, `${where}: its place`); for (const k of words(own)) assert.ok(k[2] >= at[0] && k[2] + k[1].length * 0.6 * k[5] <= at[1] + 0.5, `${where}: inside`); }
    const quiet = more(draw(model({ odds: null, liquidity: B }), a, page).calls, draw(model({ odds: null }), a, page).calls).filter((k) => k[0] === 'arcTo').map((k) => k[1]); assert.deepEqual([Math.min(...quiet), Math.max(...quiet)], first.slice(0, 2)); }
  const p = liquidityPlace(null, { odds: { x0: 900, x1: 1000, y0: 10, y1: 30 }, line: 40 }, (_, s, size) => s.length * 0.6 * size); assert.deepEqual([p.x1, p.y0, p.y1], [900 - LIQUIDITY_SIZE.apart * 40, 10, 30]);
});

test('its look: that of the Close Odds; BSL and SSL; grey as a coin, the surer the more of it filled, from 90 on all of it; a candle there: no ground, a rim', () => {
  const C = ODDS_COLORS, N = LIQUIDITY_COLORS;
  for (const [v, name, ink, tone, ground] of [[EVEN, C.even, C.even, C.even, C.plate], [{ ...B, pct: 59 }, C.even, C.even, C.even, C.plate], [{ ...B, pct: 60 }, N.up, C.white, C.up, C.plate], [B, N.up, C.white, C.up, C.plate], [S, N.down, C.white, C.down, C.plate], [{ ...S, pct: 89 }, N.down, C.white, C.down, C.plate], [{ ...B, pct: 90 }, C.white, C.white, C.up, C.upDeep], [{ ...S, pct: 97 }, C.white, C.white, C.down, C.downDeep]]) {
    const { own } = pair(v), w = words(own), bar = own.filter((k) => k[0] === 'fillRect'), X = xsOf(own, 'arcTo'), wide = Math.max(...X) - Math.min(...X); assert.equal(own.find((k) => k[0] === 'fill')[1], ground, `${v.pct}`); for (const k of w) assert.equal(k[4], /SL/.test(k[1]) ? name : ink, `${v.pct} ${k[1]}`);
    if (v.pct >= 90) assert.equal(bar.length, 0); else { assert.equal(bar.length, 1); assert.equal(bar[0][5], tone); assert.ok(Math.abs(bar[0][3] / wide - (v.pct - 50) / 50) < 0.03, `${v.pct}: ${bar[0][3] / wide}`); } }
  for (const v of [B, SURE, EVEN]) { const { own } = pair(v, {}, 16 / 9, null, HIGH); assert.equal(words(own).length, 3); assert.equal(own.filter((k) => ['arcTo', 'fillRect', 'clip'].includes(k[0])).length, 0, 'no ground'); assert.equal(own.filter((k) => k[0] === 'strokeText').length, 3, 'a rim'); }
});

test('the arrow heads: at the two prices, right of the candles, the likelier one bigger, in its colour and over the other; beyond the chart: at its end, pointing out', () => {
  for (const [a, page] of ALL) for (const v of [B, S, SURE, EVEN].map((q) => ({ ...q, up: 59_900, down: 59_802 }))) { const { r, own } = pair(v, {}, a, page), h = heads(own), box = r.L.chart, line = r.L.line, where = `${a} ${page} ${v.pct}`; assert.equal(h.length, 2, where); const [other, likely] = h, big = (q) => Math.max(...q.y) - Math.min(...q.y); assert.ok(big(likely) > 1.4 * big(other), where);
    assert.deepEqual([other.fill, likely.fill], [LIQUIDITY_COLORS.other, v.pct < 60 ? ODDS_COLORS.white : v.side > 0 ? ODDS_COLORS.up : ODDS_COLORS.down], where); const [up, down] = v.side > 0 ? [likely, other] : [other, likely]; assert.ok(up.y[0] < down.y[0], where); for (const q of h) { assert.ok(q.x[0] < q.x[1] && q.x[0] === Math.min(...q.x), `${where}: its tip to the candles`); assert.equal(q.y[0], (q.y[1] + q.y[2]) / 2); assert.ok(Math.max(...q.x) <= r.width, `${where}: in the picture`); assert.ok(q.y[0] >= box.y && q.y[0] <= box.y + box.h, where); }
    const far = heads(pair({ ...v, up: 66_000, down: 55_000 }, {}, a, page).own); for (const [q, up] of [[far[v.side > 0 ? 1 : 0], true], [far[v.side > 0 ? 0 : 1], false]]) { assert.equal(q.y[1], q.y[2], where); assert.ok(up ? q.y[0] < q.y[1] && q.y[0] - box.y < 0.05 * line && q.y[0] >= box.y : q.y[0] > q.y[1] && box.y + box.h - q.y[0] < 0.05 * line && q.y[0] <= box.y + box.h, where); assert.ok(Math.max(...q.x) <= r.width, `${where}: ${(Math.max(...q.x) - r.width) / line} lines past the picture`); } }
  // a big window has a narrow margin: the heads are narrower, never cut
  for (const radius of [0, 10, 26, 60]) for (const a of SHAPES) for (const v of [{ ...B, up: 59_900, down: 59_802 }, { ...B, up: 66_000, down: 55_000 }]) { const f = pictureFrame(baseAspect(a, 2), 2), c = recorder(), L = drawPip(c, model({ odds: UP, liquidity: v }), { ...f, zoom: PIP_ZOOM, radius }), h = heads(c.calls).filter((q) => [ODDS_COLORS.up, LIQUIDITY_COLORS.other].includes(q.fill) && Math.min(...q.x) > L.chart.x + L.chart.w); assert.equal(h.length, 2, `${radius} ${a}`); for (const q of h) assert.ok(Math.max(...q.x) <= f.width + 1e-9 && Math.max(...q.x) - Math.min(...q.x) > 0.1 * L.line, `${radius} ${a}`); }
  // the same scale as the candles: a head at the last close stands where the price line is
  const { r, own } = pair({ ...B, up: LOWER.at(-1).c, down: 59_700 }), price = r.calls.filter((k) => k[0] === 'fillRect' && k[3] > 0.5 * r.width && k[4] < 6).map((k) => k[2] + k[4] / 2); assert.ok(price.some((y) => Math.abs(y - heads(own)[1].y[0]) < 2), `${price} ${heads(own)[1].y[0]}`);
});

test('the plates at the top right stand no lower than they did under the Close Odds; the key level\'s label never lies on the tile', () => {
  const find = (r, s) => words(r.calls).find((k) => k[1] === s), V = { side: 1, kind: 'dip', strong: true, late: false };
  for (const [a, page] of ALL) { for (const [o, word] of [[{ five: { side: 1, grade: 2, late: false, dip: false } }, 'STRONG UP'], [{ dip: V }, 'STRONG DIP']]) { const { was, r } = pair(B, o, a, page); assert.deepEqual(find(r, word), find(was, word), `${a} ${page} ${word}`); }
    const base = model(), L = base.level; if (L) for (let price = 59_900; price <= 60_260; price += 10) { const { r, own } = pair(B, { level: { ...L, price } }, a, page), at = words(r.calls).filter((k) => k[1] === 'BSL')[0], tile = words(own).length ? at : at; for (const k of words(r.calls)) { if (k === tile || ['%', '67'].includes(k[1])) continue; const x1 = k[2] + k[1].length * 0.6 * k[5], over = k[2] < at[2] + at[5] * 3 && x1 > at[2] && Math.abs(k[3] - at[3]) < 0.4 * (k[5] + at[5]); assert.ok(!over, `${a} ${page} ${price}: ${k[1]}`); } } }
});

test('the words at the chart\'s top keep clear of the tile, also when it says nothing; a level\'s label that would end on it hangs under the rows', () => {
  const box = (a) => { const own = more(draw(model({ odds: UP, liquidity: B }), a).calls, draw(model({ odds: UP }), a).calls).filter((k) => k[0] === 'arcTo'), X = own.map((k) => k[1]), Y = own.map((k) => k[2]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; }, on = (k, b) => k && k[2] < b.x1 && k[2] + k[1].length * 0.6 * k[5] > b.x0 && Math.abs(k[3] - (b.y0 + b.y1) / 2) < k[5] / 2 + (b.y1 - b.y0) / 2 - 1; let was = 0;
  for (const a of SHAPES) { const tile = box(a); for (const back of [4, 7, 10]) for (let price = 60_000; price <= 60_230; price += 10) { const end = LOWER.length - back, structure = { chochBreak: { dir: -1, price, from: LOWER[end - 6].t, t: LOWER[end].t } }, look = (o) => words(draw({ ...model({ odds: UP, level: null, ...o }), chart: chartOf(LOWER.slice(0, -1), LOWER.at(-1), 'M5', [], 150, structure) }, a).calls).filter((k) => /^CHoCH/.test(k[1])).map((k) => Object.assign([...k], { 2: k[2] - k[1].length * 0.3 * k[5] }))[0]; if (on(look({}), tile)) was++; const now = look({ liquidity: B }), quiet = look({ liquidity: null }); assert.ok(!on(now, tile), `${a} ${back} ${price}`); assert.deepEqual(quiet, now, 'its place is kept'); } }
  assert.ok(was > 3, `without the tile a word would have stood there: ${was}`);
  for (const [a, tag] of [[9 / 16, 'SSS'], [1 / 2.39, 'SS']]) { const o = { level: { ...model().level, tags: [tag], st: 'FRESH', price: 60_200 } }, t = box(a), tile = { ...t, x0: t.x0 - 0.15 * draw(model(), a).L.line }, find = (x) => words(draw(model({ odds: UP, ...o, ...x }), a).calls); assert.ok(find({}).some((k) => on(k, tile)), `${a}: it would (its rim is 0.1 lines after its last letter)`); const now = find({ liquidity: B }), label = now.find((k) => k[1] === tag); assert.ok(label[3] > tile.y1, `${a}: under it`); assert.ok(now.filter((k) => !['BSL', '67', '%'].includes(k[1])).every((k) => !on(k, tile)), `${a}`); }
});

test('the app reads it out of what it has: no request, connection, timer or sound of its own; its files are in the offline shell', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'); assert.match(main, /liquidity: liquidityFeed\.value\(\{ live, ctx: fresh \? e\.ctx : null, running \}\)/); assert.match(main, /liquidity: null, event: null/); assert.match(main, /new LiquidityFeed\(\{ structures, now: \(\) => market\.now\(\) \}\)/);
  for (const f of ['src/analyzers/liquidity.js', 'src/data/liquidityFeed.js', 'src/ui/liquidityDraw.js']) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /fetch|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
});
