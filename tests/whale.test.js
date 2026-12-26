import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whaleOf, WHALE } from '../src/analyzers/whale.js';
import { FootFeed } from '../src/data/footFeed.js';
import { whaleRowOf, whalePlace, WHALE_COLORS, WHALE_SIZE } from '../src/ui/whaleDraw.js';
import { footStrip, footPlace, FOOT_END, FOOT_SIZE } from '../src/ui/footDraw.js';
import { trendOf } from '../src/ui/adxCard.js';
import { drawPip, chartOf, smcOf, COLORS } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * The Whale Tracker: the rule (src/analyzers/whale.js), its reading by the Footprint's feed (src/data/footFeed.js), and its row on the picture (src/ui/whaleDraw.js, called from src/ui/pipDraw.js), on a fake 2D
 * context that records every call. Without a big trader the picture is what it always was, call for call.
 */
const S = 1000, M5 = 300_000, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`), sec = (usd, bought = 0.5, c = 50_000, t = 0) => ({ t, o: c, h: c + 1, l: c - 1, c, v: usd / c, bv: (bought * usd) / c });

test('a big second: 250,000 dollars or more in it, at its own price; the smaller ones count only in what all traded', () => {
  assert.equal(WHALE.usd, 250_000); assert.equal(whaleOf([sec(249_000, 1), sec(249_000, 1)]), null, 'many small ones are not a big one'); assert.deepEqual(whaleOf([sec(250_000, 1)]), { side: 1, share: 100, buy: 1, sell: 0 });
  assert.equal(whaleOf([{ ...sec(0), v: 4, bv: 4, c: 60_000 }]), null, '4 BTC at 60,000'); assert.equal(whaleOf([{ ...sec(0), v: 4, bv: 4, c: 65_000 }]).side, 1, '4 BTC at 65,000');
  const w = whaleOf([sec(400_000, 0.75), sec(600_000, 0.9), sec(200_000, 0), sec(100_000, 1), sec(700_000, 0)]); // big: 300 + 540 bought, 100 + 60 + 700 sold of 2,000 thousand
  assert.equal(w.side, 0, '840 against 860: neither'); assert.equal(w.share, 51); near(w.buy, 0.42); near(w.sell, 0.43);
});

test('the side: ahead by a tenth of their dollars; the share is the leading side\'s, never under 50', () => {
  for (const [bought, side, share] of [[1, 1, 100], [0.86, 1, 86], [0.56, 1, 56], [0.54, 0, 54], [0.5, 0, 50], [0.46, 0, 54], [0.44, -1, 56], [0.33, -1, 67], [0, -1, 100]]) { const w = whaleOf([sec(1e6, bought), sec(1e6, 0.5)].slice(0, 1)); assert.deepEqual([w.side, w.share], [side, share], `${bought}`); assert.ok(whaleRowOf(w)); }
});

test('nothing is guessed: no seconds, no volume or a broken bar: nothing', () => {
  for (const x of [null, undefined, [], [sec(0)], [{ ...sec(1e6), c: NaN }], [sec(1e6), { ...sec(1e6), v: NaN }], [sec(1e6), { ...sec(1e6), bv: NaN }], [sec(1e6), { ...sec(10), v: Infinity }]]) assert.equal(whaleOf(x), null);
});

// ---- the feed
const Q = Math.floor(1_790_000_000_000 / (3 * M5)) * 3 * M5, SECS = Array.from({ length: 900 }, (_, i) => sec(i % 97 === 5 ? 300_000 + 1000 * i : 2000 + i, i % 2 ? 0.8 : 0.3, 60_000 + (i % 40), Q + i * S)), upTo = (t) => SECS.filter((b) => b.t < t);
/** The store of seconds as the feed uses it: what is there from `from` on without a hole. */
const store = (L, ask = async () => []) => ({ asked: 0, bars: new Map(L.map((b) => [b.t, b])), run(from, to) { const bars = []; let end = from; for (; end + S <= to && this.bars.has(end); end += S) bars.push(this.bars.get(end)); return { bars, end }; }, async fill(from, to) { this.asked++; for (const b of await ask(from, to)) this.bars.set(b.t, b); } });
const page = (s, now) => { const at = { now }, feed = new FootFeed({ seconds: s, now: () => at.now }); return { feed, read: (t, live = true) => { at.now = t; const foot = feed.value({ live, openTime: Math.floor(t / M5) * M5 }); return { foot, whale: feed.whales(foot) }; } }; };

test('the feed: the running M15 candle\'s own seconds, every second new, the same after a reload; from nothing at the next candle; it asks for nothing more than the Footprint', async () => {
  const s = store(SECS.filter((b) => b.t < Q + 2 * S)), p = page(s, Q); assert.equal(p.read(Q + 2 * S).whale, null, 'no big one yet');
  for (let i = 2; i < 899; i++) { s.bars.set(SECS[i].t, SECS[i]); const now = Q + (i + 1) * S, r = p.read(now); assert.ok(r.foot); if (i % 50 === 0 || i === 5 || i === 898) { assert.deepEqual(r.whale, whaleOf(upTo(now))); assert.equal(r.whale === null, i < 5); assert.deepEqual(page(store(upTo(now)), now).read(now), r, 'the same after a reload'); } } assert.equal(s.asked, 0);
  const next = [0, 1, 2, 3].map((i) => sec(5000, 0.5, 60_000 + i, Q + 3 * M5 + i * S)); for (const b of next) s.bars.set(b.t, b); assert.deepEqual([Boolean(p.read(Q + 3 * M5 + 4 * S).foot), p.read(Q + 3 * M5 + 4 * S).whale], [true, null], 'the candle before is gone');
});

test('the feed: while the Footprint is not known neither is this: not live, seconds missing, nothing new for long', async () => {
  const now = Q + M5 + 60 * S, s = store(upTo(now)), p = page(s, now); assert.ok(p.read(now).whale); assert.deepEqual(p.read(now, false), { foot: null, whale: null }); assert.ok(p.read(now).whale); assert.deepEqual(p.read(now + 20 * S), { foot: null, whale: null });
  const g = page(store(upTo(now).filter((b) => b.t >= Q + M5), async () => { throw new Error('no'); }), now); assert.deepEqual(g.read(now), { foot: null, whale: null }); await new Promise((k) => setTimeout(k)); const f = new FootFeed(); assert.equal(f.whales(null), null); assert.equal(f.whales(undefined), null); assert.equal(p.feed.whales({ lo: 1 }), null, 'only of the Footprint it was read with');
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
const FOOT = { step: 1, lo: 59_900, hi: 60_100, c: 60_000, buy: [1, 2, 3, 4, 5, 6, 7, 8], sell: [8, 7, 6, 5, 4, 3, 2, 1], poc: 3, word: 'EVEN', side: 0 }, BIG = { side: 1, share: 86, buy: 0.25, sell: 0.05 }, DOWN = { side: -1, share: 67, buy: 0.1, sell: 0.2 }, EVEN = { side: 0, share: 51, buy: 0.42, sell: 0.43 }, CPI = { name: 'CPI', strong: true, m: 25, hot: false, left: 0.5 };
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: { level: 2, trend: 0, spike: false }, trend: trendOf({ M1: null, M5: null, M15: null }), rsi: null, flow: null, level: { price: 60_150, role: 'RES', tags: ['PDL'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, midline: null, market: null, move: null, foot: FOOT, absorb: null, ...o });
/** The floating window's own picture in every shape it takes, and the page's chart: on a phone, a wide and a high computer screen. */
const draw = (m, aspect = 16 / 9, page = null) => { const f = page ? { width: page[0], height: page[1], base: page[1], view: { offset: 0 } } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: page ? 26 : 60 }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L }; };
const ALL = [...SHAPES.map((a) => [a, null]), [1, [1040, 1383]]];
/** The page's chart as low as on a wide screen : about four lines high. */
const LOW = [[862, 470], [1200, 644], [1600, 900], [1810, 980]];
/** What a picture draws more than another, whose calls are all there in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };
const words = (L) => L.filter((k) => k[0] === 'fillText'), said = (L) => words(L).map((k) => k[1]).join(' ');

test('no big trader, not known, not whole, no Footprint, or not live: the picture is what it was, call for call', () => {
  for (const [a, page] of [...ALL, ...LOW.map((p) => [1, p])]) { const was = draw(model(), a, page).calls, bare = draw(model({ foot: null }), a, page).calls;
    for (const whale of [null, 5, 'W', {}, [], { ...BIG, side: 2 }, { ...BIG, side: undefined }, { ...BIG, share: 49 }, { ...BIG, share: 101 }, { ...BIG, share: 86.5 }, { ...BIG, buy: NaN }, { ...BIG, sell: -0.1 }, { ...BIG, buy: 0, sell: 0 }, { ...BIG, buy: 0.9, sell: 0.2 }]) assert.deepEqual(draw(model({ whale }), a, page).calls, was, JSON.stringify(whale));
    for (const foot of [null, { ...FOOT, step: 7 }]) assert.deepEqual(draw(model({ foot, whale: BIG }), a, page).calls, bare); assert.deepEqual(draw(model({ whale: BIG }, false), a, page).calls, draw(model({}, false), a, page).calls); }
  assert.deepEqual(whaleRowOf({ ...BIG, more: 1 }), BIG);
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
  const line = 40, box = (lines, x = 40) => ({ area: { x, y: 0, w: 900, h: lines * line }, line }), all = FOOT_END + WHALE_SIZE.row, least = all - 8 * (FOOT_SIZE.cell - WHALE_SIZE.cell); assert.ok(Math.abs(whalePlace(box(all)) - FOOT_END * line) < 1e-9 && Math.abs(whalePlace(box(20)) - FOOT_END * line) < 1e-9);
  assert.ok(Math.abs(whalePlace(box(least + 0.01)) - (least + 0.01 - WHALE_SIZE.row) * line) < 1e-9, 'lower: at the end of a lower column'); assert.equal(whalePlace(box(least - 0.01)), null, 'cells too low to be read'); assert.equal(whalePlace(box(20, 10)), null, 'no strip'); assert.equal(footPlace(box(20, 10)), null); assert.equal(footPlace(box(1)), null);
});

test('a low chart (the page on a wide screen): the column\'s cells are a little lower while the row is there, everything stays in the box, and all but the strip is as it was', () => {
  for (const page of LOW) for (const whale of [BIG, DOWN, EVEN]) { const was = draw(model(), 1, page), r = draw(model({ whale }), 1, page), edge = footStrip(r.L.line), line = r.L.line, box = r.L.chart, where = `${page}`; assert.ok(box.h / line > 3.9 && box.h / line < 4.8, `${where}: ${box.h / line}`);
    const strip = (k) => (['fillRect', 'strokeRect', 'moveTo', 'lineTo'].includes(k[0]) ? k[1] < edge - 1 : k[0] === 'fillText' && k[2] < edge - 1), rest = (L) => L.filter((k) => !strip(k) && !['beginPath', 'closePath', 'fill'].includes(k[0])); assert.deepEqual(rest(r.calls), rest(was.calls), 'the chart itself: call for call');
    const cells = (L) => L.filter((k) => k[0] === 'fillRect' && Math.abs(k[3] - FOOT_SIZE.wide * line) < 1e-6 && k[4] > 0.2 * line && k[1] < edge), [A, B] = [cells(was.calls), cells(r.calls)]; assert.deepEqual([A.length, B.length], [8, 8]); assert.ok(B[0][4] < A[0][4] && B[0][4] > 0.8 * A[0][4], `${where}: ${A[0][4]} → ${B[0][4]}`); assert.ok(Math.abs(B[7][2] - A[7][2]) < 1e-6, 'the top one where it was');
    const own = words(r.calls).filter((k) => k[2] < edge - 1 && k[3] < box.y + box.h), last = own.slice(-3), up = own.at(-4); assert.equal(last.map((k) => k[1]).join(' '), `W ${whale.share} %`); assert.ok(last[1][3] - last[1][5] / 2 > up[3] + up[5] / 2, where); assert.ok(last[1][3] + last[1][5] / 2 <= box.y + box.h, `${where}: in the box`); }
});

test('its colours; the app reads it out of the Footprint\'s own feed, no feed, request, timer or sound of its own; its files are in the offline shell', () => {
  assert.equal(WHALE_COLORS.buy, COLORS.bull); assert.equal(WHALE_COLORS.sell, COLORS.bear); const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'); assert.equal(main.match(/new FootFeed\(/g).length, 1); assert.match(main, /whale: footFeed\.whales\(foot\)/);
  for (const f of ['src/analyzers/whale.js', 'src/ui/whaleDraw.js']) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /fetch|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random|Date/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
});
