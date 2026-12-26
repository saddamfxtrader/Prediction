import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heatAt, overheat, HEAT } from '../src/analyzers/overheat.js';
import { OverheatFeed, HEAT_LATE_MS } from '../src/data/overheatFeed.js';
import { overheatOf, overheatPlace, fuseOf, HEAT_COLORS, HEAT_SIZE, HEAT_CANDLES } from '../src/ui/overheatDraw.js';
import { ODDS_COLORS } from '../src/ui/oddsDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * Overheat: the engine (src/analyzers/overheat.js), its data (src/data/overheatFeed.js) and the tile with the glow (src/ui/overheatDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that
 * records every call. Not hot, without the key, or while the data is not live, the picture is what it always was, call for call.
 * (That the engine says the same as the measured rule on real candles: mockups/overheat/tools/app.mjs.)
 */
const M1 = 60_000, M5 = 300_000;
/** A walk of M1 closes from a seed: the same each time. push: what is added to the last moves, the newest last. */
function walk(n, seed = 1, push = []) {
  let s = seed, c = 60_000; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, out = [];
  for (let i = 0; i < n; i++) { c *= Math.exp((rnd() + rnd() + rnd() - 1.5) * 4e-4 + (push[i - n + push.length] ?? 0)); out.push({ t: i * M1, c }); }
  return out;
}
/** The rule told once more, the long way: every one of the last 60 moves with its own weight. */
function slow(m1) {
  const n = m1.length, moves = m1.slice(1).map((b, i) => Math.log(b.c / m1[i].c)).slice(-960); if (n < 961) return null; const usual = moves.reduce((q, r) => q + Math.abs(r), 0) / 960, k = 2 ** (-1 / 3); let h = 0;
  for (let ago = 0; ago < 60; ago++) h += (1 - k) * k ** ago * moves[959 - ago]; return h / usual;
}
const UPRUN = [4e-4, 5e-4, 5e-4], DOWNRUN = UPRUN.map((x) => -x);

test('how hot: every minute\'s move warms its side, half of it gone in 3 minutes, counted in the usual move of 960 minutes', () => {
  assert.deepEqual({ ...HEAT }, { half: 3, warm: 60, usual: 960, bar: 1, run: 0.35, back: 35 }); let hot = 0; const sides = { 1: 0, '-1': 0 };
  for (let seed = 1; seed <= 60; seed++) for (const push of [[], UPRUN, DOWNRUN]) { const m1 = walk(999, seed, push), h = heatAt(m1), r = overheat(m1); assert.ok(Math.abs(h - slow(m1)) < 1e-9, `${seed}`); assert.equal(r !== null, Math.abs(h) >= 1); if (!r) continue; hot++; sides[r.side]++; assert.equal(r.side, h > 0 ? -1 : 1, 'against the run'); assert.equal(r.heat, Math.abs(h)); assert.equal(r.t, m1.at(-1).t + M1); }
  assert.ok(hot > 60 && sides[1] > 25 && sides[-1] > 25, JSON.stringify(sides));
  // by hand: a calm of moves as big as each other, up and down, then a move ten times as big
  const calm = [{ t: 0, c: 100 }]; for (let i = 1; i < 961; i++) calm.push({ t: i * M1, c: i % 2 ? 100 * Math.exp(1e-4) : 100 }); const last = [...calm.slice(1), { t: 961 * M1, c: 100 * Math.exp(1e-3) }], k = 2 ** (-1 / 3); assert.ok(Math.abs(heatAt(last) - slow(last)) < 1e-12); assert.ok(heatAt(last) > 10 * (1 - k) * 0.9 && overheat(last).side === -1);
  // the same moves the other way round: the same heat, the other side
  for (const seed of [3, 8, 21]) { const m1 = walk(999, seed, UPRUN), other = m1.map((b) => ({ t: b.t, c: 3.6e9 / b.c })), a = overheat(m1), b = overheat(other); assert.ok(a && b); assert.equal(b.side, -a.side); assert.ok(Math.abs(a.heat - b.heat) < 1e-9); assert.equal(a.from, b.from); }
});

test('the run that heated it: back while it was warm to that side, never past what is known', () => {
  for (let seed = 1; seed <= 40; seed++) { const m1 = walk(999, seed, UPRUN), r = overheat(m1); if (!r) continue; const at = m1.findIndex((b) => b.t === r.from) + 1, n = m1.length; assert.ok(at > 0 && at < n); for (let end = at + 1; end <= n; end++) assert.ok(heatAt(m1, end) >= HEAT.run, `${seed} ${end}`); if (n - at < HEAT.back) assert.ok(heatAt(m1, at) < HEAT.run, `${seed}`); }
  const long = walk(999, 5, Array(60).fill(6e-4)), r = overheat(long); assert.equal(r.from, long[999 - HEAT.back].t - M1, 'a long one: its last minutes'); const few = long.slice(-961); assert.ok(overheat(few)); assert.equal(overheat(few).from, few.at(-1).t - M1, 'what is not known is not guessed');
});

test('nothing is guessed: fewer than 961 candles, a hole among them, no move at all, or nothing: nothing', () => {
  const m1 = walk(999, 3, UPRUN); assert.ok(overheat(m1)); assert.ok(overheat(m1.slice(-961))); assert.equal(overheat(m1.slice(-960)), null); assert.equal(overheat(m1.filter((_, i) => i !== 500)), null); assert.ok(overheat(m1.filter((_, i) => i !== 20)), 'a hole before them does not matter');
  for (const x of [null, undefined, [], [{ t: 0, c: 1 }]]) { assert.equal(overheat(x), null); assert.equal(heatAt(x ?? undefined), null); } assert.equal(overheat(m1.map((b) => ({ ...b, c: 60_000 }))), null); assert.equal(overheat(m1.map((b, i) => (i === 900 ? { ...b, c: NaN } : b))), null);
});

test('the feed: once a minute out of what the app has; the same after a reload; the minute before stays 5 seconds, then nothing; not live: nothing', () => {
  const all = walk(1100, 9, [9e-4, 9e-4, 9e-4, 0, 0, 0, 0, 0, 0]), state = { M1: { candles: [], last: null } }; let now = 0; const feed = () => new OverheatFeed({ structures: { state }, now: () => now }), have = (n) => { const c = all.slice(Math.max(0, n - 999), n); state.M1 = { candles: c, last: c.at(-1).t }; }, f = feed(); let hot = 0;
  for (let n = 1090; n <= 1100; n++) { have(n); now = all[n - 1].t + M1 + 2000; const r = f.value({ live: true }); assert.deepEqual(r, overheat(all.slice(n - 999, n))); assert.deepEqual(feed().value({ live: true }), r, 'after a reload'); assert.equal(f.value({ live: true }), r, 'the very same one within the minute'); if (r) hot++; } assert.ok(hot > 2 && hot < 11, `${hot}`);
  const n = Array.from({ length: 11 }, (_, i) => 1090 + i).find((k) => overheat(all.slice(k - 999, k))); have(n); const T = all[n - 1].t + M1; now = T + M1 + HEAT_LATE_MS - 1; assert.ok(feed().value({ live: true }), 'the next candle is on its way'); now++; assert.equal(feed().value({ live: true }), null); assert.equal(HEAT_LATE_MS, 5000);
  now = T + 2000; assert.ok(feed().value({ live: true })); assert.equal(feed().value({ live: false }), null); assert.equal(feed().value(), null); assert.equal(new OverheatFeed().value({ live: true }), null); state.M1 = { candles: [], last: null }; assert.equal(feed().value({ live: true }), null);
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
const OPEN = LOWER.at(-1).t, LEFT = 160, T = OPEN + 120_000, UP = { side: 1, from: T - 7 * M1, t: T }, DOWN = { ...UP, side: -1 }, ODDS = { side: 1, pct: 78 }, POOLS = { side: 1, pct: 67, up: 60_150, down: 59_700 }; // (160 seconds left: 20 after the close at T)
const model = (o = {}, live = true, list = LOWER, left = LEFT) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(list.slice(0, -1), list.at(-1), 'M5', [], left, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL', 'R500', 'S5'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, market: null, move: { p: 60_000, near: 60, far: 95, passed: false }, foot: null, absorb: null, odds: ODDS, liquidity: POOLS, ...o });
const draw = (m, aspect = 16 / 9, page = null, view = { offset: 0 }) => { const f = page ? { width: page[0], height: page[1], base: page[1], view } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); assert.equal(c.globalAlpha, 1); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, width: f.width }; };
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]], [1, [862, 470]], [1, [1200, 644]], [1, [1810, 980]]];
/** What a picture draws more than another, whose calls are all there in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };
const words = (L) => L.filter((k) => k[0] === 'fillText');
/** The glow (up to its own restore) and the tile, out of what was added. */
const parts = (own) => { const end = own.findIndex((k) => k[0] === 'restore'); return { glow: own.slice(0, end + 1), tile: own.slice(end + 1) }; };
const pair = (heat, o = {}, a = 16 / 9, page = null, list = LOWER, view) => { const was = draw(model(o, true, list), a, page, view), r = draw(model({ heat, ...o }, true, list), a, page, view), own = more(r.calls, was.calls); return { was, r, own, ...parts(own) }; };
const boxOf = (own) => { const k = own.filter((q) => q[0] === 'arcTo'), X = k.map((q) => q[1]), Y = k.map((q) => q[2]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; };
const tileOf = (a, page, o) => boxOf(more(draw(model(o), a, page).calls, draw(model({ ...o, liquidity: undefined }), a, page).calls).filter((k) => k[0] === 'arcTo')); // Draw on Liquidity's

test('not hot, without the key, not whole, without the Close Odds, or not live: the picture is what it was, call for call', () => {
  for (const [a, page] of ALL) { const was = draw(model(), a, page).calls; for (const heat of [undefined, null, 5, 'hot', {}, [], { side: 1 }, { ...UP, side: 0 }, { ...UP, side: 2 }, { ...UP, from: NaN }, { ...UP, t: undefined }, { ...UP, from: UP.t }]) assert.deepEqual(draw(model({ heat }), a, page).calls, was, JSON.stringify(heat)); assert.deepEqual(draw(model({ heat: UP }, false), a, page).calls, draw(model({}, false), a, page).calls); const bare = { odds: undefined, liquidity: undefined }; assert.deepEqual(draw(model({ ...bare, heat: UP }), a, page).calls, draw(model(bare), a, page).calls); }
  assert.deepEqual(overheatOf({ ...UP, heat: 1.4 }), UP);
});

test('the tile: left of Draw on Liquidity, as high, no words; the flame, the arrow the way back; the rest of the picture is as it was', () => {
  for (const [a, page] of ALL) for (const v of [UP, DOWN]) {
    const { r, own, tile } = pair(v, {}, a, page), at = boxOf(tile), L = tileOf(a, page), line = r.L.line, where = `${a} ${page} ${v.side}`; assert.equal(words(own).length, 0, where); assert.ok(Math.abs(at.y0 - L.y0) < 0.01 && Math.abs(at.y1 - L.y1) < 0.01, `${where}: as high`); assert.ok(at.x1 < L.x0 && at.x1 > L.x0 - 0.12 * line, `${where}: beside it`); assert.ok(Math.abs(at.x1 - at.x0 - 0.68 * line) < 0.01 * line, `${where}: narrow`); assert.ok(at.x0 > 0.55 * r.width, where);
    const tri = tile.findIndex((k, i) => k[0] === 'moveTo' && tile[i + 1][0] === 'lineTo' && tile[i + 2][0] === 'lineTo' && tile[i + 3][0] === 'closePath'), [, , foot] = tile[tri], [, , tip] = tile[tri + 2]; assert.ok(v.side > 0 ? tip < foot : tip > foot, `${where}: its way`); assert.equal(tile[tri + 4][1], ODDS_COLORS.white);
    const fills = tile.filter((k) => k[0] === 'fill').map((k) => k[1]); assert.deepEqual(fills, [ODDS_COLORS.plate, HEAT_COLORS.fire, HEAT_COLORS.core, ODDS_COLORS.white], where); assert.equal(tile.find((k) => k[0] === 'fillRect')[5], v.side > 0 ? ODDS_COLORS.upDeep : ODDS_COLORS.downDeep); for (const k of tile.filter((q) => q[0] === 'bezierCurveTo')) for (const i of [1, 3, 5]) assert.ok(k[i] > at.x0 && k[i] < (at.x0 + at.x1) / 2, `${where}: the flame in its cell`);
  }
  const p = overheatPlace({ beside: { x0: 900, x1: 1000, y0: 10, y1: 30 }, line: 40 }); assert.deepEqual([p.x1, p.y0, p.y1], [900 - HEAT_SIZE.apart * 40, 10, 30]);
  const alone = boxOf(parts(more(draw(model({ liquidity: undefined, heat: UP })).calls, draw(model({ liquidity: undefined })).calls)).tile), odds = boxOf(more(draw(model({ liquidity: undefined })).calls, draw(model({ liquidity: undefined, odds: undefined })).calls)); assert.ok(alone.x1 < odds.x0 && alone.x1 > odds.x0 - 0.12 * draw(model()).L.line, 'without that tile: left of the Close Odds');
});

test('the fuse: burns down with the seconds since the close it was read at; the next minute, its candle not there yet: burnt down', () => {
  const run = { t: OPEN }, at = (left) => fuseOf(UP, run, left); assert.equal(at(180), 1); assert.equal(at(150), 0.5); assert.ok(Math.abs(at(LEFT) - 2 / 3) < 1e-9); assert.equal(at(120), 0); assert.equal(at(117), 0); assert.equal(at(181), 1); assert.equal(at(null), 0); assert.equal(at(NaN), 0);
  for (const [left, share] of [[180, 1], [160, 2 / 3], [135, 0.25], [120, 0], [116, 0]]) { const m = (heat) => draw(model({ heat }, true, LOWER, left)).calls, { tile } = parts(more(m(DOWN), m(undefined))), w = boxOf(tile), line = tile.filter((k) => k[0] === 'fillRect' && k[5] === HEAT_COLORS.fire); assert.equal(line.length, share ? 1 : 0, `${left}`); if (share) { assert.ok(Math.abs(line[0][3] / (w.x1 - w.x0) - share) < 0.01, `${left}`); assert.equal(line[0][1], w.x0); assert.ok(Math.abs(line[0][2] + line[0][4] - w.y1) < 0.01, 'along its foot'); } }
  // read at the close of the M5 candle: the new one has just opened
  assert.equal(fuseOf({ ...UP, t: OPEN }, run, 300), 1); assert.equal(fuseOf({ ...UP, t: OPEN }, run, 285), 0.75);
});

test('a candle up there: the flame and the arrow alone, with a dark rim, the arrow in its colour', () => {
  for (const v of [UP, DOWN]) { const { tile } = pair(v, {}, 16 / 9, null, HIGH); assert.equal(tile.filter((k) => ['arcTo', 'fillRect', 'clip'].includes(k[0])).length, 0, 'no ground'); assert.deepEqual(tile.filter((k) => k[0] === 'stroke').map((k) => k[1]), [ODDS_COLORS.dark, ODDS_COLORS.dark]); assert.deepEqual(tile.filter((k) => k[0] === 'fill').map((k) => k[1]), [HEAT_COLORS.fire, HEAT_COLORS.core, v.side > 0 ? ODDS_COLORS.up : ODDS_COLORS.down]); }
});

test('the glow: behind the candles, round those of the run and no others, brightest at the run\'s end, never outside the chart', () => {
  for (const [a, page] of ALL) for (const [v, n] of [[UP, 2], [DOWN, 2], [{ ...UP, from: T - 2 * M1 }, 1], [{ ...UP, from: T - 3 * M1 }, 2], [{ ...UP, from: T - 35 * M1 }, HEAT_CANDLES]]) {
    const { r, glow } = pair(v, {}, a, page), fills = glow.filter((k) => k[0] === 'fill'), where = `${a} ${page} ${v.side} ${n}`, box = r.L.chart, tone = fills[0][1], edges = glow.filter((k) => k[0] === 'moveTo'); assert.equal(fills.length, HEAT_SIZE.steps, where); assert.equal(edges.length, n * HEAT_SIZE.steps, `${where}: the candles of the run`); assert.equal(glow[0][0], 'save'); const clip = glow.find((k) => k[0] === 'rect'); assert.ok(clip[2] === box.y && Math.abs(clip[4] - box.h) < 1e-9 && clip[1] + clip[3] <= r.width, `${where}: in the chart`);
    const [, y0, , y1] = tone.at; assert.ok(v.side < 0 ? y0 < y1 : y0 > y1, `${where}: from the run's end`); const candles = r.calls.findIndex((k, i) => k[0] === 'fill' && r.calls[i - 1][0] === 'rect' && r.calls[i - 20]?.[0] === 'rect' && r.calls[i - 10][0] === 'rect'), last = r.calls.findLastIndex((k) => k[0] === 'fill' && k[1] === tone); assert.ok(candles > 0 && last < candles, `${where}: behind them`);
  }
  // scrolled back on the dashboard: it stays at its candles, and nothing of it is right of the chart's edge
  for (const offset of [1, 2.5, 20]) { const { r, glow } = pair(UP, {}, 1, [1040, 1383], LOWER, { offset }), clip = glow.find((k) => k[0] === 'rect'), now = pair(UP, {}, 1, [1040, 1383]).glow.find((k) => k[0] === 'rect'); assert.ok(clip[1] + clip[3] < now[1] + now[3], `${offset}`); assert.ok(Math.abs(clip[1] + clip[3] - r.L.view.x1) < 1e-6); const x = (q) => Math.max(...q.filter((k) => k[0] === 'arcTo').map((k) => k[1])); assert.ok(x(glow) > x(pair(UP, {}, 1, [1040, 1383]).glow)); }
  assert.ok(pair(UP, {}, 16 / 9, null, LOWER.slice(-1)).glow.length > 10, 'a chart of one candle');
});

test('the plates at the top right stand where they did; the level\'s label and the words at the chart\'s top never lie on the tile', () => {
  const find = (r, s) => words(r.calls).find((k) => k[1] === s), on = (k, b, mid = 0) => { const w = k[1].length * 0.6 * k[5], x = k[2] - mid * w; return x < b.x1 && x + w > b.x0 && Math.abs(k[3] - (b.y0 + b.y1) / 2) < k[5] / 2 + (b.y1 - b.y0) / 2 - 1; };
  for (const [a, page] of ALL) { for (const [o, word] of [[{ five: { side: 1, grade: 2, late: false, dip: false } }, 'STRONG UP'], [{ dip: { side: 1, kind: 'dip', strong: true, late: false } }, 'STRONG DIP']]) { const { was, r } = pair(DOWN, o, a, page); assert.deepEqual(find(r, word), find(was, word), `${a} ${page} ${word}`); }
    const L = tileOf(a, page), line = draw(model(), a, page).L.line, at = overheatPlace({ beside: L, line }); for (let price = 59_900; price <= 60_260; price += 10) for (const heat of [UP]) for (const k of words(draw(model({ heat, level: { ...model().level, price } }), a, page).calls)) assert.ok(!on(k, at), `${a} ${page} ${price}: ${k[1]}`); }
  let was = 0; for (const a of SHAPES) { const line = draw(model(), a).L.line, at = overheatPlace({ beside: tileOf(a, null), line }); for (const back of [6, 9, 12, 15]) for (let price = 60_000; price <= 60_230; price += 10) { const end = LOWER.length - back, structure = { chochBreak: { dir: -1, price, from: LOWER[end - 6].t, t: LOWER[end].t } }, look = (o) => words(draw({ ...model({ level: null, ...o }), chart: chartOf(LOWER.slice(0, -1), LOWER.at(-1), 'M5', [], LEFT, structure) }, a).calls).find((k) => /^CHoCH/.test(k[1])); const cold = look({}), hot = look({ heat: UP }); if (!cold) continue; if (on(cold, at, 0.5)) was++; else if (hot) assert.deepEqual(hot, cold, 'one that was not in its way stays'); assert.ok(!hot || !on(hot, at, 0.5), `${a} ${back} ${price}`); } } assert.ok(was > 0, `without it a word would have stood there: ${was}`);
});

test('the app reads it out of what it has: no request, connection, timer or sound of its own; its files are in the offline shell', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'); assert.match(main, /heat: overheatFeed\.value\(\{ live \}\)/); assert.match(main, /breaks: null, heat: null, liquidity: null/); assert.match(main, /new OverheatFeed\(\{ structures, now: \(\) => market\.now\(\) \}\)/);
  for (const f of ['src/analyzers/overheat.js', 'src/data/overheatFeed.js', 'src/ui/overheatDraw.js']) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /fetch|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
});
