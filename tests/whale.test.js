import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leadOf, whaleOf, WHALE } from '../src/analyzers/whale.js';
import { opens } from '../src/analyzers/footprint.js';
import { WhaleFeed, CHUNK_MS, RETRY_MS, RETRY_MOST_MS } from '../src/data/whaleFeed.js';
import { whaleRowOf, whalePlace, NOT_KNOWN, WHALE_COLORS, WHALE_SIZE } from '../src/ui/whaleDraw.js';
import { FOOT } from './footScene.js';
import { footStrip, footPlace, FOOT_END, FOOT_SIZE } from '../src/ui/footDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf, COLORS } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * The Whale Tracker: the rule (src/analyzers/whale.js), its feed (src/data/whaleFeed.js), and its row on the picture (src/ui/whaleDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call.
 * The row is never gone; without its key the picture is what it always was, call for call.
 */
const BIG = { side: 1, share: 86, buy: 0.25, sell: 0.05 }, S = 1000, M5 = 300_000, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`), sec = (usd, bought = 0.5, c = 50_000, t = 0) => ({ t, o: c, h: c + 1, l: c - 1, c, v: usd / c, bv: (bought * usd) / c });

/** Seconds into what whaleOf reads. */
const from = (L, end) => { const own = L.filter((b) => b.t < end), usd = (b) => b.v * b.c; return { bigs: own.filter((b) => usd(b) >= WHALE.usd).map((b) => ({ t: b.t, buy: b.bv * b.c, sell: usd(b) - b.bv * b.c })), traded: (T) => own.filter((b) => b.t >= T).reduce((s, b) => s + usd(b), 0), end }; };
const H4 = 4 * 3_600_000, DAY = Date.UTC(2026, 8, 1), NOW = DAY + H4 + 233 * 60_000 + 40 * S /* (each of the eight opened at another time) */, at = (ago, usd, bought) => sec(usd, bought, 50_000, NOW - ago * S);

test('a candle\'s lead: bought against sold, with a million dollars to begin with, half of each; the mean of the eight running candles, all alike', () => {
  assert.deepEqual({ ...WHALE }, { usd: 250_000, start: 1_000_000, even: 0.1, calm: 60_000, tick: 10_000 }); const starts = opens(NOW), only = (buy, sell, n) => (T) => (starts.indexOf(T) >= 8 - n ? [buy, sell] : [0, 0]);
  near(leadOf(() => [0, 0], NOW), 0); near(leadOf(() => [1e6, 0], NOW), 0.5); near(leadOf(() => [0, 9e6], NOW), -0.9); near(leadOf(() => [6e6, 3e6], NOW), 0.3); assert.equal(new Set(starts).size, 8); for (const n of [1, 3, 8]) near(leadOf(only(1e6, 0, n), NOW), (n / 8) * 0.5);
  for (let k = 0; k < 40; k++) { const b = 1e7 * Math.random(), a = 1e7 * Math.random(); near(leadOf(() => [b, a], NOW), -leadOf(() => [a, b], NOW)); }
});

test('one big order is not a crowd: it says little and never 100 %; many say what they did, whoever did it, and the newest ones weigh most', () => {
  const one = whaleOf(from([at(35, 400_000, 1)], NOW)), many = (n, bought) => whaleOf(from(Array.from({ length: n }, (_, i) => at(5 + 60 * (n - i), 2_000_000, bought)), NOW)); assert.ok(one.side === 1 && one.share < 65, `${one.share}`); const up = many(120, 0.9), down = many(120, 0.1); assert.deepEqual([up.side, down.side, up.share], [1, -1, down.share]); assert.ok(up.share >= 78 && up.share <= 90, `${up.share}`); assert.equal(many(120, 0.52).side, 0);
  const old = whaleOf(from([at(130 * 60, 5e6, 1), at(40, 5e6, 0)], NOW)), late = whaleOf(from([at(130 * 60, 5e6, 0), at(40, 5e6, 1)], NOW)); assert.deepEqual([old.side, late.side], [-1, 1], 'the same dollars: the side is that of the ones just now');
  for (let k = 0; k < 60; k++) { const w = whaleOf(from(Array.from({ length: 1 + Math.floor(30 * Math.random()) }, () => at(Math.floor(8000 * Math.random()), 250_000 + 3e6 * Math.random(), Math.random())).sort((a, b) => a.t - b.t), NOW)); assert.ok(w.share >= 50 && w.share < 100); assert.equal(w.side === 0, w.share < 55 || (w.share === 55 && w.side === 0)); if (w.side) assert.ok(w.side * (w.buy - w.sell) > 0, 'the bar is parted as the % says'); assert.deepEqual(whaleRowOf(w), w); }
});

test('the bar: how much of all that was traded the big ones did, a mean of the eight candles; a second under 250,000 dollars counts only in what all traded', () => {
  const w = whaleOf(from([...Array.from({ length: 8000 }, (_, i) => at(8000 - i, 10_000, 0.5)).filter((b) => b.t !== NOW - 5 * S), at(5, 1_000_000, 1)].sort((a, b) => a.t - b.t), NOW)), all = opens(NOW).map((T) => { const n = Math.min(8000, (NOW - T) / S) - 1; return 1e6 / (1e6 + 1e4 * n); }); near(w.buy + w.sell, all.reduce((s, x) => s + x, 0) / 8); assert.ok(w.buy > w.sell);
  const none = whaleOf(from([at(30, 249_000, 1), at(20, 249_000, 1)], NOW)); assert.deepEqual(none, { side: 0, share: 50, buy: 0, sell: 0 }, 'nobody big: neither, and an empty bar');
});

test('it is calm: a mean of the last minute, so a big order comes in by and by; at an H4 open all begins anew, and nothing of the candle before stays', () => {
  const big = at(0, 6e6, 1), seen = [1, 11, 31, 61].map((s) => whaleOf(from([big], NOW + s * S))); for (let i = 1; i < 4; i++) assert.ok(seen[i].share > seen[i - 1].share, seen.map((x) => x.share).join()); assert.equal(seen[0].side, 1);
  const open = DAY + 2 * H4, L = Array.from({ length: 60 }, (_, i) => sec(3e6, 0, 50_000, open - (60 - i) * S)); assert.equal(whaleOf(from(L, open)).side, -1, 'at the close itself: the candles that close'); const next = whaleOf(from([...L, sec(1000, 0.5, 50_000, open)], open + S)); assert.deepEqual([next.side, next.share, next.buy + next.sell], [0, 50, 0]);
  assert.equal(whaleOf(from([...L, sec(3e6, 1, 50_000, open + S)], open + 30 * S)).side, 1);
});

test('nothing is guessed: broken or missing numbers: nothing', () => {
  for (const x of [undefined, {}, { bigs: [], end: NOW }, { traded: () => 1, end: NOW }, { bigs: [], traded: () => 1, end: NaN }, { bigs: [{ t: NOW - S, buy: NaN, sell: 1 }], traded: () => 1, end: NOW }]) assert.equal(whaleOf(x), null);
  for (const x of [null, 5, 'W', {}, [], { ...BIG, side: 2 }, { ...BIG, side: undefined }, { ...BIG, share: 49 }, { ...BIG, share: 101 }, { ...BIG, share: 86.5 }, { ...BIG, buy: NaN }, { ...BIG, sell: -0.1 }, { ...BIG, buy: 0.9, sell: 0.2 }]) assert.equal(whaleRowOf(x), NOT_KNOWN, JSON.stringify(x)); assert.deepEqual(whaleRowOf({ ...BIG, more: 1 }), BIG);
});

// ---- the feed
const T0 = DAY + H4, TAPE = Array.from({ length: 2 * 14_400 }, (_, i) => { const r = (n) => ((i * 7919 + n * 104_729) % 1000) / 1000; return sec(r(1) > 0.97 ? 260_000 + 2_000_000 * r(2) : 500 + 9000 * r(3), r(4), 60_000 + (i % 50), T0 + i * S); }), tape = (a, b) => TAPE.slice(Math.max(0, (a - T0) / S), Math.max(0, (b - T0) / S));
/** The store of seconds as the feed uses it, with these; drawer: the browser's small store. */
const seconds = (L) => ({ bars: new Map(L.map((b) => [b.t, b])), add(M) { for (const b of M) this.bars.set(b.t, b); }, run(a, to) { const bars = []; let end = a; for (; end < to && this.bars.has(end); end += S) if (!this.bars.get(end).empty) bars.push(this.bars.get(end)); return { bars, end }; } });
const drawer = (x = null) => ({ x, n: 0, get() { return this.x && JSON.parse(this.x); }, set(v) { this.n++; this.x = JSON.stringify(v); } }), settle = async () => { for (let i = 0; i < 80; i++) await null; };
function visit(now, { store = drawer(), ask = null, bars = tape(Math.floor(now / M5) * M5, now) } = {}) { const asked = [], clock = { now }, s = seconds(bars), feed = new WhaleFeed({ seconds: s, store, now: () => clock.now, ask: ask ?? (async (a, b) => { asked.push([a, b]); return tape(a, b); }) }); return { feed, asked, s, clock, store, read: (t = clock.now, live = true) => { clock.now = t; return feed.value({ live }); } }; }
/** What it must say at `end`: whole dollars, as the feed keeps them. */
const should = (end) => { const T = Math.floor((end - 1) / H4) * H4, x = from(tape(T, end), end); return whaleOf({ ...x, bigs: x.bigs.map((b) => ({ t: b.t, buy: Math.round(b.buy), sell: Math.round(b.sell) })), traded: (t) => tape(t, end).reduce((s, b) => s + Math.round(b.v * b.c), 0) }); };

test('the feed: opened in the middle of an H4 candle, what was before the running M5 candle is asked for once, a quarter of an hour a request, the newest first; until all is there nothing is said', async () => {
  const now = T0 + 68 * 60_000 + 20 * S, v = visit(now); assert.equal(v.read(), null); await settle(); assert.deepEqual(v.asked, [[50, 65], [35, 50], [20, 35], [5, 20], [0, 5]].map((x) => x.map((m) => T0 + m * 60_000))); assert.ok(v.asked.every(([a, b]) => b - a <= CHUNK_MS)); assert.deepEqual(v.read(), should(now)); assert.ok(v.read().share > 50);
  for (let i = 1; i <= 400; i++) { v.s.add(tape(now + (i - 1) * S, now + i * S)); const w = v.read(now + i * S + 300); if (i % 40 === 0) assert.deepEqual(w, should(now + i * S)); assert.equal(v.read(now + i * S + 600), w, 'no second more: not worked out again'); } await settle(); assert.equal(v.asked.length, 5, 'and never again');
  const again = visit(now + 401 * S, { store: v.store, bars: tape(T0 + 70 * 60_000, now + 401 * S) }); assert.deepEqual(again.read(), should(now + 401 * S), 'a reload: the same at once'); await settle(); assert.equal(again.asked.length, 0, 'and nothing is asked'); assert.ok(v.store.x.length < 40_000, `${v.store.x.length} characters kept`);
  const later = T0 + 100 * 60_000 + 5 * S, back = visit(later, { store: v.store }); assert.equal(back.read(), null); await settle(); assert.deepEqual(back.asked, [[T0 + 85 * 60_000, T0 + 100 * 60_000], [T0 + 75 * 60_000, T0 + 85 * 60_000]], 'back after a while: only what was missed'); assert.deepEqual(back.read(), should(later));
});

test('the feed: over an H4 open: still the candles that close, then the new ones, without a request; the minutes before are dropped', async () => {
  const open = T0 + H4, v = visit(open - 100 * S); v.read(); await settle(); const n = v.asked.length; assert.equal(n, 16); for (let i = -99; i <= 130; i++) { v.s.add(tape(open + (i - 1) * S, open + i * S)); const w = v.read(open + i * S); if ([-99, -1, 0, 1, 7, 59, 61, 130].includes(i)) assert.deepEqual(w, should(open + i * S), `${i} s`); } await settle(); assert.equal(v.asked.length, n); assert.equal(v.feed.minutes.size, 2);
  const fresh = visit(open, { bars: [] }); assert.equal(fresh.read(), null); await settle(); assert.equal(fresh.asked.length, 0, 'opened at the very open: the candle that has just closed is not asked for');
});

test('the feed: not live, no store of seconds, nothing new for long: nothing; the page slept: only the minutes missed; a quiet second is known', async () => {
  const now = T0 + 12 * 60_000, v = visit(now); v.read(); await settle(); assert.ok(v.read()); assert.equal(v.read(now, false), null); assert.ok(v.read()); assert.ok(v.read(now + 14 * S), 'some seconds without a trade: as it was'); assert.equal(v.read(now + 16 * S), null); assert.equal(new WhaleFeed({ store: null }).value({ live: true }), null); assert.equal(v.feed.value(), null);
  const later = now + 31 * 60_000, n = v.asked.length; v.s.bars.clear(); v.s.add(tape(Math.floor(later / M5) * M5, later)); assert.equal(v.read(later), null); await settle(); assert.deepEqual(v.asked.slice(n).map((x) => x.map((t) => (t - T0) / 60_000)), [[25, 40], [12, 25]]); assert.deepEqual(v.read(), should(later));
  const q = visit(now, { bars: tape(T0 + 10 * 60_000, now).map((b, i) => (i === 30 ? { t: b.t, empty: true } : b)) }); q.read(); await settle(); assert.ok(q.read());
});

test('the feed: the exchange does not answer: what came stays, the rest is tried again after half a minute, then ever more seldom, one request at a time; broken or old things kept are not used', async () => {
  const start = T0 + 61 * 60_000, times = []; let fails = true, busy = 0; const v = visit(start, { ask: async (a, b) => { assert.equal(busy++, 0); times.push([(v.clock.now - start) / S, (a - T0) / 60_000]); await null; busy--; if (fails && a < T0 + 40 * 60_000) throw new Error('no'); return tape(a, b); } });
  for (let i = 0; i <= 220; i++) { v.s.add(tape(start + (i - 1) * S, start + i * S)); assert.equal(v.read(start + i * S), null); v.read(); await settle(); } assert.deepEqual(times, [[0, 45], [0, 30], [30, 30], [90, 30], [210, 30]]); assert.deepEqual([RETRY_MS, RETRY_MOST_MS], [30_000, 300_000]);
  fails = false; for (let i = 221; i <= 460; i++) { v.s.add(tape(start + (i - 1) * S, start + i * S)); v.read(start + i * S); await settle(); } assert.deepEqual(v.read(), should(start + 460 * S)); assert.equal(times.length, 8);
  const now = T0 + 3 * 60_000 + 30 * S, good = { form: 1, usd: 250_000, minutes: [] }; for (const x of [null, '5', '{}', '[]', JSON.stringify({ ...good, form: 0, minutes: [[T0, 5]] }), JSON.stringify({ ...good, usd: 1, minutes: [[T0, 5]] }), JSON.stringify({ ...good, minutes: [[T0, -5], [T0 + 60_000, 5, 1], [T0 + 1, 5], ['x', 5], [T0 + 120_000, 5, 1, 2, null]] })]) { const f = visit(now, { store: drawer(x) }); assert.equal(f.feed.minutes.size, 0, x); assert.deepEqual(f.read(), should(now)); }
  const none = visit(start, { ask: async () => [] }); none.read(); await settle(); assert.equal(none.read(), null); assert.equal(none.feed.minutes.size, 1, 'an empty answer is not taken for a quiet hour');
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
const DOWN = { side: -1, share: 67, buy: 0.1, sell: 0.2 }, EVEN = { side: 0, share: 51, buy: 0.42, sell: 0.43 }, CPI = { name: 'CPI', strong: true, m: 25, hot: false, left: 0.5 };
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, market: null, move: null, foot: FOOT, absorb: null, ...o });
/** The floating window's own picture in every shape it takes, and the page's chart: on a phone, a wide and a high computer screen. */
const draw = (m, aspect = 16 / 9, page = null) => { const f = page ? { width: page[0], height: page[1], base: page[1], view: { offset: 0 } } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L }; };
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]]];
/** The page's chart as low as on a wide screen : about four lines high. */
const LOW = [[862, 470], [1200, 644], [1600, 900], [1810, 980]];
/** What a picture draws more than another, whose calls are all there in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };
const words = (L) => L.filter((k) => k[0] === 'fillText'), said = (L) => words(L).map((k) => k[1]).join(' ');

test('never gone: not known, not whole, nobody big, no Footprint yet, or not live: W stands in its place with two dashes, or a dash and 50 %; only without its key, or without the strip, is there none', () => {
  const NONE = { side: 0, share: 50, buy: 0, sell: 0 };
  for (const [a, page] of [...ALL, ...LOW.map((p) => [1, p])]) for (const [o, live] of [[{}, true], [{ foot: null }, true], [{ foot: { word: 'WAIT' } }, true], [{ foot: null }, false], [{}, false]]) { const where = `${a} ${page} ${JSON.stringify(o)} ${live}`, was = draw(model(o, live), a, page), line = was.L.line, edge = footStrip(line), strip = (L) => L.filter((k) => (k[0] === 'fillRect' && k[1] < edge - 1) || (k[0] === 'fillText' && k[2] < edge - 1));
    for (const [whale, text, dashes] of [[null, 'W', 2], [{ ...BIG, share: 7 }, 'W', 2], [NONE, live ? 'W 50 %' : 'W', live ? 1 : 2], [BIG, live ? 'W 86 %' : 'W', live ? 0 : 2]]) {
      const r = draw(model({ ...o, whale }, live), a, page), own = strip(r.calls), W = own.findIndex((k) => k[1] === 'W'), row = own.slice(W, W + text.split(' ').length + dashes), bars = own.slice(0, W).filter((k) => k[0] === 'fillRect' && k[5] === WHALE_COLORS.rest); assert.ok(W > 0, where); assert.equal(words(own).filter((k) => k[1] === 'W').length, 1); assert.equal(words(row).map((k) => k[1]).join(' '), text, where); assert.equal(row.filter((k) => k[0] === 'fillRect' && k[5] === WHALE_COLORS.even).length, dashes, where); assert.equal(bars.length, 1, where);
      const top = bars[0][2], foot = Math.max(...words(row).map((k) => k[3] + k[5] / 2)); assert.ok(foot <= r.L.chart.y + r.L.chart.h + 0.5, `${where}: in the box`); if (o.foot === undefined && live) { const up = words(own.slice(0, W)).at(-1); assert.ok(top > up[3] + 0.4 * up[5], `${where}: under the shares`); }
      const other = (L) => words(L).filter((k) => k[2] >= edge - 1); assert.deepEqual(other(r.calls), other(was.calls), `${where}: every other word is where it was`); } }
  for (const [a, page] of ALL) { const none = draw(model({ foot: undefined }), a, page).calls; assert.deepEqual(draw(model({ foot: undefined, whale: BIG }), a, page).calls, none, 'no strip: no row'); assert.ok(!words(draw(model(), a, page).calls).some((k) => k[1] === 'W')); }
});

test('the row: the bar of all that was traded and the big ones\' part of it, W, the side and its %; in the strip left of the candles, right under the Footprint\'s shares; the rest is as it was', () => {
  const { buy, sell, even, name, rest } = WHALE_COLORS;
  for (const [a, page] of ALL) for (const [whale, text, ink] of [[BIG, 'W 86 %', buy], [DOWN, 'W 67 %', sell], [EVEN, 'W 51 %', even], [{ side: 1, share: 100, buy: 1, sell: 0 }, 'W 100 %', buy], [{ side: -1, share: 100, buy: 0, sell: 0.001 }, 'W 100 %', sell]]) {
    const was = draw(model(), a, page), r = draw(model({ whale }), a, page), own = more(r.calls, was.calls), line = r.L.line, w = words(own), where = `${a} ${page} ${text}`; assert.equal(said(own), text, where); assert.deepEqual(w.map((k) => k[4]), [name, ink, ink], where);
    const rects = own.filter((k) => k[0] === 'fillRect'), [all, ...parts] = rects.slice(0, whale.side ? undefined : -1), wide = all[3], big = Math.max(WHALE_SIZE.least, whale.buy + whale.sell); assert.equal(all[5], rest); for (const p of parts) { assert.deepEqual([p[2], p[4]], [all[2], all[4]]); const mine = whale[p[5] === buy ? 'buy' : 'sell'] / (whale.buy + whale.sell); assert.ok(Math.abs(p[3] - mine * big * wide) < 1e-6, where); } assert.deepEqual(parts.map((p) => p[5]), [whale.buy && buy, whale.sell && sell].filter(Boolean), where);
    const tri = own.filter((k) => k[0] === 'moveTo' || k[0] === 'lineTo'); assert.equal(tri.length, whale.side ? 3 : 0, where); if (whale.side) assert.equal(Math.sign(tri[0][2] - tri[2][2]), whale.side, 'its tip: up when they bought');
    const right = Math.max(all[1] + wide, ...w.map((k) => k[2] + k[1].length * 0.6 * k[5])), left = Math.min(all[1], ...w.map((k) => k[2])), top = all[2], foot = Math.max(...w.map((k) => k[3] + k[5] / 2)); assert.ok(left > 0 && right <= footStrip(line) + 0.5 /* (letters come in whole pixels) */, `${where}: ${left} … ${right} of ${footStrip(line)}`);
    const shares = words(was.calls).filter((k) => k[2] < footStrip(line) && k[3] < r.L.chart.y + r.L.chart.h).at(-1); assert.ok(top > shares[3] + 0.5 * shares[5], `${where}: under the shares`); assert.ok(foot <= r.L.chart.y + r.L.chart.h, `${where}: inside the chart's box`); }
});

test('the event\'s tile stands under the row and never on it; without the row it stands where it was; in a low chart it is the plate after the volatility\'s row, as before', () => {
  for (const [a, page] of ALL) { const alone = draw(model({ event: CPI }), a, page), both = draw(model({ event: CPI, whale: BIG }), a, page), line = both.L.line, row = more(draw(model({ whale: BIG }), a, page).calls, draw(model(), a, page).calls), at = (r) => words(r.calls).find((k) => k[1] === 'CPI'), where = `${a} ${page}`;
    const p = at(alone), q = at(both), bottom = Math.max(...words(row).map((k) => k[3] + k[5] / 2)); assert.equal(said(both.calls).includes('W 86 %'), true, where); if (q[2] < footStrip(line)) { assert.ok(Math.abs(q[3] - p[3] - WHALE_SIZE.row * line) < 1e-6 && q[2] === p[2], where); assert.ok(q[3] - q[5] / 2 > bottom, where); } else assert.fail(`${where}: no tile`); }
  for (const page of LOW) { const r = draw(model({ event: CPI, whale: BIG }), 1, page), q = words(r.calls).find((k) => k[1] === 'CPI'); assert.ok(said(r.calls).includes('W 86 %')); assert.ok(q[2] > footStrip(r.L.line) && q[3] < r.L.chart.y + r.L.line, 'a low chart: the plate at the top, as before'); }
  const line = 40, box = (lines, x = 40) => ({ area: { x, y: 0, w: 900, h: lines * line }, line }), all = FOOT_END + WHALE_SIZE.row, small = WHALE_SIZE.small * WHALE_SIZE.row; for (const h of [all, 20]) { const p = whalePlace(box(h)); assert.ok(Math.abs(p.y - FOOT_END * line) < 1e-9 && p.k === 1 && p.row === WHALE_SIZE.row); }
  for (const h of [all - 0.05, 4, 3.04]) { const p = whalePlace(box(h)); assert.ok(p.k === WHALE_SIZE.small && p.row === small && Math.abs(p.y - Math.min(FOOT_END, h - small) * line) < 1e-9, `${h}: at the end of a lower column, itself smaller`); } assert.equal(whalePlace(box(20, 10)), null, 'no strip'); assert.equal(footPlace(box(20, 10)), null); assert.equal(footPlace(box(1)), null);
});

test('a low chart (the page on a wide screen): the column\'s cells are a little lower while the row is there, everything stays in the box, and all but the strip is as it was', () => {
  for (const page of LOW) for (const whale of [BIG, DOWN, EVEN]) { const was = draw(model(), 1, page), r = draw(model({ whale }), 1, page), edge = footStrip(r.L.line), line = r.L.line, box = r.L.chart, where = `${page}`; assert.ok(box.h / line > 3.9 && box.h / line < 4.8, `${where}: ${box.h / line}`);
    const strip = (k) => (['fillRect', 'strokeRect', 'moveTo', 'lineTo', 'arcTo'].includes(k[0]) ? k[1] < edge - 1 : k[0] === 'fillText' && k[2] < edge - 1), rest = (L) => L.filter((k) => !strip(k) && !['beginPath', 'closePath', 'fill'].includes(k[0])); assert.deepEqual(rest(r.calls), rest(was.calls), 'the chart itself: call for call');
    const cells = (L) => L.filter((k) => k[0] === 'fillRect' && k[3] > 0.7 * line && k[3] < line && k[4] > 0.2 * line && k[1] < edge), [A, B] = [cells(was.calls), cells(r.calls)]; assert.deepEqual([A.length, B.length], [8, 8]); for (let i = 0; i < 8; i++) assert.ok(B[i][4] < A[i][4] && B[i][4] > 0.8 * A[i][4], `${where}: ${A[i][4]} → ${B[i][4]}`); assert.ok(B[0][2] < A[0][2] && B[0][2] > A[0][2] - 0.2 * line, 'and the plate over them');
    const own = words(r.calls).filter((k) => k[2] < edge - 1 && k[3] < box.y + box.h), last = own.slice(-3), up = own.at(-4); assert.equal(last.map((k) => k[1]).join(' '), `W ${whale.share} %`); assert.ok(last[1][3] - last[1][5] / 2 > up[3] + up[5] / 2, where); assert.ok(last[1][3] + last[1][5] / 2 <= box.y + box.h, `${where}: in the box`); }
});

test('its colours; one feed in the app, with the exchange\'s own 1-second candles and nothing else asked; no connection, timer or sound; its files are in the offline shell', () => {
  assert.equal(WHALE_COLORS.buy, COLORS.bull); assert.equal(WHALE_COLORS.sell, COLORS.bear); const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js');
  assert.equal(main.match(/new WhaleFeed\(/g).length, 1); assert.match(main, /new WhaleFeed\(\{ seconds: market\.seconds, ask: \(from, to\) => market\.rest\.klineRange\('1s', 1000, from, to\), now: \(\) => market\.now\(\) \}\)/); assert.match(main, /whale: whaleFeed\.value\(\{ live \}\)/);
  for (const f of ['src/analyzers/whale.js', 'src/data/whaleFeed.js', 'src/ui/whaleDraw.js']) { assert.ok(sw.includes(`'./${f}'`), f); assert.doesNotMatch(bare(f), /(?<!#)fetch\(|https?:|WebSocket|XMLHttp|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random|new Date/, f); for (const [, x] of file(f).matchAll(/from '([^']+)'/g)) assert.match(x, /^\.\.?\//); }
});
