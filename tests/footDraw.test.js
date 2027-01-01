import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, chartOf, smcOf, COLORS } from '../src/ui/pipDraw.js';
import { footOf, footPlace, footStrip, FOOT_COLORS, FOOT_END, FOOT_SIZE } from '../src/ui/footDraw.js';
import { absorbOf, ABSORB_COLORS, ABSORB_FULL, ABSORB_ROW } from '../src/ui/absorbDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';
import { FOOT } from './footScene.js';

/*
 * The Footprint's column (src/ui/footDraw.js) and the Level Absorption's wall (src/ui/absorbDraw.js), both called from src/ui/pipDraw.js, on a fake 2D context that records every call, at every
 * picture shape and on the dashboard. Without the model's `foot` and `absorb` keys the picture is what it always was, call for call; the column has a narrow strip of its own, the wall takes no room; the
 * level on M1 to H4 is a small row at the level's label.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill', 'fillText']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle, c.globalAlpha]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle, c.globalAlpha]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const M5 = 300_000, C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; }), NOW = C.at(-1).t;
const WALL = { t: NOW, price: 60_050, side: 1, force: 2, word: 'ABSORBED' }, only = (o = {}) => ({ M1: null, M5: { ...WALL, ...o }, M15: null });
const LEVEL = { price: 60_050, role: 'SUP', tags: ['PDL'], str: 2, st: 'TESTING', dev: true, d: 0.1, a: 60 }, SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: null, rsi: null, flow: null, level: LEVEL, midline: { buy: 11, sell: 9 }, move: null, ...o });
const draw = (m, aspect = 16 / 9, view) => { const { width, height } = view ? { width: 1040, height: 1383 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: view ? 26 : 60, base: height, view }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`); return { calls: c.calls, L, width, height }; };
const NAMES = ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4'], NOBODY = Object.fromEntries(NAMES.map((id) => [id, null]));
/** A picture's calls without the row of M1 to H4 (from its plate's first call to its last one), and the row. */
function cut(calls) {
  const said = calls.findIndex((x, i) => x[0] === 'fillText' && x[1] === 'M1' && calls.slice(i + 1, i + 14).filter((y) => y[0] === 'fillText').slice(0, 2).map((y) => y[1]).join() === 'M3,M5'); if (said < 0) return { rest: calls, row: [] };
  let from = said, to = said; while (calls[from][0] !== 'beginPath') from--; for (let i = said; ['fillRect', 'fillText'].includes(calls[i]?.[0]); i++) { to = i; if (calls[i][0] === 'fillText' && !NAMES.includes(calls[i][1])) { to = i - 1; break; } } return { rest: calls.toSpliced(from, to - from + 1), row: calls.slice(from, to + 1) };
}
/** What the new thing alone added (the row apart: `row`): its calls, in one piece; everything else is there call for call. */
function own(o, aspect, view, base = {}) {
  const all = draw(model({ ...base, ...o }), aspect, view), { rest, row } = o.absorb ? cut(all.calls) : { rest: all.calls, row: [] }, a = { ...all, calls: rest, row }, b = draw(model(base), aspect, view), more = a.calls.length - b.calls.length; let at = 0; while (at < b.calls.length && JSON.stringify(a.calls[at]) === JSON.stringify(b.calls[at])) at++;
  assert.deepEqual(a.calls.toSpliced(at, more), b.calls, 'the rest of the picture is the same, call for call'); return { ...a, at, added: a.calls.slice(at, at + more), was: b.calls };
}
const sumOf = (a) => a.reduce((p, q) => p + q, 0), rects = (list) => list.filter((x) => x[0] === 'fillRect').map(([, x, y, w, h, color, alpha]) => ({ x, y, w, h, color, alpha }));

test('without the keys the picture is what it always was, call for call; not known, broken or not live: only the column\'s empty strip', () => {
  for (const a of SHAPES) { const was = draw(model(), a).calls, strip = draw(model({ foot: null }), a).calls; for (const x of [null, {}, 'x', 5]) { assert.deepEqual(draw(model({ absorb: x }), a).calls, was); assert.deepEqual(draw(model({ foot: x }), a).calls, strip); }
    for (const bad of [{ word: 'BUY' }, { word: 'EVEN' }, { word: 'SELLERS' }, { side: 2 }, { side: 0 }, { side: -1 }, { level: 0 }, { level: 4 }, { level: 1.5 }, { small: 2 }, { big: null }, { buyers: 101 }, { buyers: 61.5 }, { buyers: undefined }, { cells: null }, { cells: FOOT.cells.slice(1) }, { cells: [...FOOT.cells].reverse() }, ...[{ share: 49 }, { share: 101 }, { share: NaN }, { side: 3 }, { z: NaN }, { z: -1 }, { same: undefined }, { stuck: 1 }].map((o) => ({ cells: FOOT.cells.with(3, { ...FOOT.cells[3], ...o }) }))]) assert.deepEqual(draw(model({ foot: { ...FOOT, ...bad } }), a).calls, strip, JSON.stringify(bad));
    for (const bad of [{ t: null }, { price: 0 }, { side: 0 }, { force: 0 }, { force: NaN }, { word: 'BUYERS' }]) assert.deepEqual(draw(model({ absorb: only(bad) }), a).calls, was, JSON.stringify(bad)); }
  assert.deepEqual(draw(model({ foot: FOOT, absorb: only() }, false)).calls, draw(model({ foot: null }, false)).calls, 'not live'); assert.deepEqual(footOf({ ...FOOT, more: 1, cells: FOOT.cells.map((m) => ({ ...m, more: 1 })) }), FOOT); assert.deepEqual(draw(model({ foot: { word: 'WAIT' } })).calls, draw(model({ foot: null })).calls, 'the minutes are still on their way'); assert.deepEqual(absorbOf(only({ more: 1 })), { ...NOBODY, ...only() }); assert.deepEqual(absorbOf({ M1: WALL, M5: { ...WALL, t: null }, H1: WALL, D1: WALL }), { ...NOBODY, M1: WALL, H1: WALL });
  const c = recorder(); drawPip(c, { live: true, status: 'live', foot: FOOT, absorb: only() }, { width: 1280, height: 720 }); assert.ok(!c.calls.some((x) => x.includes(ABSORB_COLORS.held) || x.includes(FOOT_COLORS.even) || x[1] === 'H4'), 'no candles: neither');
});

const VIEWS = [...SHAPES.map((x) => [x]), [1, { offset: 0 }], [1, { offset: 40 }]], NONE = { foot: null };
/** The candles' own rects in a picture (those of a path filled in a candle's colour: not their dark ground's). */
const candleRects = (calls) => calls.filter((x, i) => { if (x[0] !== 'rect') return false; let k = i; while (calls[k][0] === 'rect') k++; return calls[k][0] === 'fill' && [COLORS.bull, COLORS.bear, COLORS.na].includes(calls[k][1]); });
/** The candles' bodies in a picture: [middle, width]. */
const bodies = (calls) => candleRects(calls).filter((x) => x[3] > 5 && x[3] < 60 && x[4] < 3000).map((x) => [+(x[1] + x[3] / 2).toFixed(3), +x[3].toFixed(3)]);

test('the strip: the candles stay as wide and where they were, at most two of the oldest make room; it does not change when the column comes', () => {
  for (const [a, view] of VIEWS) { const was = draw(model(), a, view), has = draw(model(NONE), a, view), A = bodies(was.calls), B = bodies(has.calls), mids = (L) => [...new Set(L.map((x) => x[0]))].sort((p, q) => q - p); assert.deepEqual([...new Set(B.map((x) => x[1]))], [...new Set(A.map((x) => x[1]))]);
    const [p, q] = [mids(A), mids(B)]; assert.ok(p.length - q.length >= 0 && p.length - q.length <= 2, `${a}: ${p.length} → ${q.length}`); assert.deepEqual(q, p.slice(0, q.length)); if (view) assert.equal(has.L.view.x1, was.L.view.x1); assert.ok(footStrip(has.L.line) < 0.09 * has.width, 'a narrow strip'); }
});

/** Another word, with all that goes with it. */
const word = (w, level = 0, o = {}) => { const side = w === 'BUYERS' ? 1 : w === 'SELLERS' ? -1 : 0; return { ...FOOT, word: w, side, level, ...o }; }, turned = { ...word('SELLERS', 2, { small: -1, big: -1, buyers: 38 }), cells: FOOT.cells.map((m) => ({ ...m, side: -m.side || 0 })) };
const EVERY = { up3: FOOT, up2: word('BUYERS', 2), up1: word('BUYERS', 1), down2: turned, down3: { ...turned, level: 3 }, split: word('SPLIT', 0, { big: -1 }), even: word('EVEN'), new: { ...word('NEW'), cells: FOOT.cells.map((m, i) => ({ ...m, share: 100, same: i > 0, stuck: false })) }, all: word('BUYERS', 3, { buyers: 100, cells: FOOT.cells.map((m) => ({ ...m, share: 100, side: 1, z: 9, stuck: true })) }) };
/** The eight cells of a column's calls, the highest first (M5's frame and the orange edges apart), and what is over and under them. */
function parts(added, L) { const all = rects(added), cells = all.filter((q) => q.w > 0.7 * L.line && q.h > 0.2 * L.line * Math.min(1, (L.chart.h / L.line - 0.76) / FOOT_END)), words = added.filter((x) => x[0] === 'fillText'), top = cells[0].y, low = cells.at(-1).y + cells.at(-1).h; return { cells, words, edges: all.filter((q) => q.color === FOOT_COLORS.stuck), names: words.filter((x) => /^[MH]\d+$/.test(x[1])), shares: words.filter((x) => /^\d+$/.test(x[1]) && x[3] > top && x[3] < low), under: words.filter((x) => x[3] > low), bar: all.filter((q) => q.y >= low), over: added.slice(0, added.findIndex((x) => x[0] === 'fillRect' && x[2] === top)), top, low }; }

test('the column: in its strip left of the candles, inside the picture and clear of its round corners, no higher than ever, at every shape and on the dashboard; the rest is drawn as before', () => {
  for (const [a, view] of VIEWS) for (const [name, foot] of Object.entries(EVERY)) {
    const { added, L, width } = own({ foot }, a, view, NONE), edge = footStrip(L.line), r = view ? 26 : 60, where = `${name} ${a}`, { cells, words, names, shares, under } = parts(added, L); assert.equal(cells.length, 8, where); assert.deepEqual([names.length, shares.length, under.length], [8, 8, 4], where); assert.equal(words.length, 20 + (name === 'new'), where); assert.ok(edge <= (view ? L.view.x0 : Math.max(L.chart.x, edge)) + 1e-6);
    const end = footPlace({ area: { ...L.chart, x: edge }, line: L.line }).end, pts = [...rects(added).flatMap((q) => [[q.x, q.y], [q.x + q.w, q.y + q.h]]), ...added.filter((x) => x[0] === 'moveTo' || x[0] === 'lineTo').map((x) => [x[1], x[2]]), ...added.filter((x) => x[0] === 'arcTo').flatMap((x) => [[x[1], x[2]], [x[3], x[4]]]), ...words.map((w) => [w[2], w[3]])]; assert.ok(end <= L.chart.y + FOOT_END * L.line + 1e-6);
    for (const [x, y] of pts) { assert.ok(x > 0 && x < edge && x < width, `${where}: ${x} left of ${edge}`); assert.ok(y >= L.chart.y && y <= end + 1e-6, `${where}: ${y}`); const cy = Math.max(y, r); assert.ok(x >= r || Math.hypot(r - x, cy - y) <= r, `${where}: cut by the round corner`); }
    assert.ok(added.filter((x) => x[0] === 'setLineDash').length % 2 === 0 && (added.findLast((x) => x[0] === 'setLineDash') ?? [0, []])[1].length === 0, 'no dashes left on');
  }
});

test('the answer at the top: full and bright with three bars, half with two, an edge with one; which way its arrow goes; SPLIT with both sides, the big timeframes left; a grey dash; NEW', () => {
  const of = (name, a = 16 / 9) => { const { added, L } = own({ foot: EVERY[name] }, a, undefined, NONE), { over } = parts(added, L), fills = over.filter((x) => x[0] === 'fill'), at = over.map((x, i) => (x[0] === 'moveTo' && over[i + 1][0] === 'lineTo' && over[i + 2][0] === 'lineTo' ? [x[1], x[2], over[i + 2][1], over[i + 2][2], over[i + 4].at(-2)] : null)).filter(Boolean); return { L, plate: fills[0], edge: over.filter((x) => x[0] === 'stroke'), heads: at.map(([x, y, tx, ty, color]) => ({ x: tx, up: Math.sign(y - ty), color, wide: 2 * (tx - x) })), bars: rects(over), words: over.filter((x) => x[0] === 'fillText').map((x) => x[1]), dashed: over.some((x) => x[0] === 'setLineDash' && x[1].length) }; }, { buy, sell, even, stuck, dark, mark } = FOOT_COLORS;
  for (const a of [16 / 9, 9 / 16]) { const [three, two, one] = ['up3', 'up2', 'up1'].map((n) => of(n, a)); assert.deepEqual([three, two, one].map((x) => [x.plate[1], x.plate[2], x.edge.map((e) => e[1])]), [[buy, 1, []], [buy, 0.42, [buy]], [buy, 0.14, [buy]]]); assert.deepEqual([three, two, one].map((x) => x.heads.map((h) => [h.up, h.color])), [[[1, dark]], [[1, mark]], [[1, buy]]]); assert.deepEqual([three, two, one].map((x) => x.bars.map((q) => q.alpha)), [[1, 1, 1], [1, 1, 0.28], [1, 0.28, 0.28]]); assert.ok(three.heads[0].wide > 0.45 * three.L.line, 'big'); }
  const down = of('down3'); assert.deepEqual([down.plate[1], down.heads.map((h) => h.up)], [sell, [-1]]); const split = of('split'); assert.deepEqual([split.plate[1], split.edge.map((e) => e[1]), split.bars.length], [stuck, [stuck], 0]); assert.deepEqual(split.heads.map((h) => [h.up, h.color]), [[-1, sell], [1, buy]]); assert.ok(split.heads[0].x < split.heads[1].x);
  const none = of('even'); assert.deepEqual([none.plate[1], none.edge.length, none.heads.length, none.bars.length, none.words], [even, 0, 0, 1, []]); const fresh = of('new'); assert.deepEqual([fresh.plate[1], fresh.dashed, fresh.heads.length, fresh.bars.length, fresh.words], [even, true, 0, 0, ['NEW']]); assert.ok(!of('up1').dashed);
});

test('the eight timeframes: H4 at the top, M1 at the bottom, M5 the biggest and framed; the leading side\'s share and colour, brighter the more unusual, grey when it is not; opened together: no gap; an orange edge: trapped; dim while NEW', () => {
  const { added, L } = own({ foot: FOOT }, 16 / 9, undefined, NONE), { cells, names, shares, edges } = parts(added, L), down = [...FOOT.cells].reverse(), { buy, sell, even } = FOOT_COLORS, line = L.line; assert.deepEqual(names.map((x) => x[1]), ['H4', 'H2', 'H1', 'M30', 'M15', 'M5', 'M3', 'M1']); assert.deepEqual(shares.map((x) => x[1]), down.map((m) => String(m.share))); assert.deepEqual(cells.map((q) => q.color), [buy, sell, even, buy, buy, buy, buy, buy]);
  cells.forEach((q, i) => { for (const w of [names[i], shares[i]]) assert.ok(w[3] > q.y && w[3] < q.y + q.h && w[2] >= q.x && w[2] < q.x + q.w && w.at(-1) === 1, 'inside its cell, as bright in every one'); assert.ok(names[i][2] < shares[i][2]); }); for (let i = 1; i < 8; i++) { const gap = cells[i].y - cells[i - 1].y - cells[i - 1].h; assert.ok(Math.abs(gap - (i === 7 ? 1 : 2)) < 1e-6 || (i === 7 && gap <= 1 + 1e-6), `${i}: ${gap}`); }
  for (const i of [0, 1, 2, 3, 4, 6, 7]) assert.ok(cells[5].h > cells[i].h + 0.1 * line); const frame = added.filter((x) => x[0] === 'strokeRect'); assert.equal(frame.length, 1); assert.deepEqual(frame[0].slice(1, 5), [cells[5].x, cells[5].y, cells[5].w, cells[5].h]);
  const lit = cells.map((q, i) => ({ a: q.alpha, z: down[i].z, side: down[i].side })).filter((x) => x.side); for (const p of lit) for (const q of lit) if (p.z < q.z && p.z < 1.7) assert.ok(p.a < q.a); assert.ok(Math.max(...cells.map((q) => q.alpha)) <= 0.8 + 1e-9, 'white is read on it'); assert.equal(edges.length, 1); assert.ok(edges[0].x + edges[0].w < cells[4].x && Math.abs(edges[0].y - cells[4].y) < 1e-6 && Math.abs(edges[0].h - cells[4].h) < 1e-6, 'left of M15 alone');
  const o = own({ foot: EVERY.new }, 16 / 9, undefined, NONE), dim = parts(o.added, o.L), full = parts(own({ foot: { ...EVERY.new, word: 'EVEN' } }, 16 / 9, undefined, NONE).added, o.L); dim.cells.forEach((q, i) => assert.ok(Math.abs(q.alpha - 0.42 * full.cells[i].alpha) < 1e-9)); for (let i = 1; i < 8; i++) assert.ok(dim.cells[i].y - dim.cells[i - 1].y - dim.cells[i - 1].h <= 1 + 1e-6, 'one block');
});

test('under the cells all eight together: the buyers\' and the sellers\' shares, together 100, and a bar parted the same way', () => {
  for (const [a, view] of VIEWS) for (const [buyers, says] of [[62, ['62', '%', '38', '%']], [0, ['0', '%', '100', '%']], [100, ['100', '%', '0', '%']], [50, ['50', '%', '50', '%']]]) { const { added, L } = own({ foot: { ...FOOT, buyers } }, a, view, NONE), { under, bar } = parts(added, L), wide = FOOT_SIZE.wide * L.line; assert.deepEqual(under.map((x) => x[1]), says); assert.deepEqual([under[0], under[2]].map((x) => x.at(-2)), [FOOT_COLORS.buy, FOOT_COLORS.sell]); assert.ok(under[0][3] < under[2][3] && under[3][2] < footStrip(L.line));
    assert.deepEqual(bar.map((q) => q.color), [buyers && FOOT_COLORS.buy, buyers < 100 && FOOT_COLORS.sell].filter(Boolean)); assert.ok(Math.abs(sumOf(bar.map((q) => q.w)) - wide) < 1e-6); if (buyers) assert.ok(Math.abs(bar[0].w - (buyers / 100) * wide) < 1e-6 && Math.abs(bar[0].x - FOOT_SIZE.x * L.line) < 1e-9); }
});

test('what stands under and beside the column goes by its old measure: the strip, its height and its end are what they were', () => {
  assert.deepEqual(FOOT_SIZE, { strip: 0.88, label: 0.29, cell: 0.42, gap: 0.09, bar: 0.07, total: 0.3, left: 0.05, x: 0.12, wide: 0.62 }); assert.ok(Math.abs(FOOT_END - 4.41) < 1e-9); const at = footPlace({ area: { x: 40, y: 10, w: 900, h: 400 }, line: 40 }); assert.deepEqual([at.y, at.h, at.end].map((x) => +x.toFixed(6)), [21.6, 134.4, 186.4]);
});

test('the wall: on the level\'s own line, as wide as the last three closed candles, behind them; under a level held from below, over one held from above; whole, in pieces or thin', () => {
  for (const [a, view] of [[16 / 9], [9 / 16], [1, { offset: 0 }], [1, { offset: 1.5 }]]) for (const side of [1, -1]) {
    const o = own({ absorb: only({ side }) }, a, view), [q, ...no] = rects(o.added), dash = o.was.findIndex((x, i) => x[0] === 'stroke' && x.at(-2).startsWith('rgba') && o.was[i - 1][0] === 'lineTo' && o.was[i - 2][0] === 'moveTo' && o.was[i - 1][2] === o.was[i - 2][2]), y = o.was[dash - 1][2]; assert.equal(no.length, 0); assert.equal(q.color, ABSORB_COLORS.held); assert.ok(Math.abs((side > 0 ? q.y : q.y + q.h) - y) < 0.01, `${q.y} … ${q.y + q.h} at ${y}`);
    const bodies = candleRects(o.was).filter((x) => x[3] > 5 && x[3] < 60), xs = [...new Set(bodies.map((x) => +(x[1] + x[3] / 2).toFixed(3)))].sort((p, r) => p - r), slot = xs.at(-1) - xs.at(-2); assert.ok(Math.abs(q.w - 3 * slot) < 0.01, `${q.w} of ${slot}`); assert.ok(Math.abs(q.x + q.w - ((view ? o.L.view.x1 : o.L.chart.x + o.L.chart.w) + (view?.offset ?? 0) * slot - slot)) < 0.01, 'up to the running candle');
    assert.ok(o.at < o.was.findIndex((x) => x[0] === 'rect' && x === bodies[0]), 'behind the candles'); }
  const h = (o) => rects(own({ absorb: only(o) }).added); assert.ok(h({ force: 1 })[0].h < h({ force: 3 })[0].h); assert.equal(h({ force: ABSORB_FULL })[0].h, h({ force: 50 })[0].h);
  const broken = h({ word: 'THROUGH' }), [whole] = h({}); assert.equal(broken.length, 4); assert.ok(broken.every((q) => q.color === ABSORB_COLORS.through && q.h === whole.h)); assert.ok(Math.abs(broken.at(-1).x + broken.at(-1).w - whole.x - whole.w) < 1e-6);
  for (const word of ['LIGHT', 'UNSURE']) for (const side of [1, -1]) { const [q] = h({ word, side }), [w] = h({ side }); assert.equal(q.color, ABSORB_COLORS.light); assert.ok(q.h < h({ force: 0.2 })[0].h && q.alpha < 1); assert.ok(Math.abs((side > 0 ? q.y - w.y : q.y + q.h - w.y - w.h)) < 0.01, 'on the line, not off it'); }
});

test('the wall never leaves the chart\'s box or the three candles it is of, and goes with the level', () => {
  const box = (o, a, view, base) => { const r = own(o, a, view, base); for (const q of rects(r.added)) assert.ok(q.y >= r.L.chart.y - 1e-6 && q.y + q.h <= r.L.chart.y + r.L.chart.h + 1e-6, `${a}: ${q.y} … ${q.y + q.h}`); return rects(r.added); };
  const lo = Math.min(...C.map((b) => b.l)), hi = Math.max(...C.map((b) => b.h)); for (const a of SHAPES) for (const [price, side] of [[lo - 40, 1], [hi + 40, -1], [lo, 1], [hi, -1]]) assert.equal(box({ absorb: only({ price, side, force: 9 }) }, a, undefined, { level: { ...LEVEL, price } }).length, 1, `${a} ${price}`);
  const off = { level: { ...LEVEL, price: hi + 5000 } }; assert.equal(own({ absorb: only({ price: hi + 5000 }) }, 16 / 9, undefined, off).added.length, 0, 'the level is off the chart'); assert.equal(own({ absorb: only() }, 16 / 9, undefined, { level: null }).added.length, 0, 'no level');
  const [now] = box({ absorb: only() }), [late] = box({ absorb: only({ t: NOW - M5 }) }), slot = now.w / 3; assert.ok(Math.abs(late.x - (now.x - slot)) < 0.01 && Math.abs(late.w - now.w) < 0.01, 'of the close it was read at, also just after the next one'); assert.equal(own({ absorb: only({ t: -M5 }) }).added.length, 0, 'none of its candles is there');
  assert.equal(box({ absorb: only() }, 1, { offset: 0, price: { hi: 90_000, lo: 80_000 } }).length, 0, 'the dashboard moved off the level');
});

test('the row of M1 to H4: as wide as the level\'s label and at it, inside the chart and clear of the rows and the label, at every shape, on the dashboard and wherever the level lies', () => {
  const lo = Math.min(...C.map((b) => b.l)), hi = Math.max(...C.map((b) => b.h)), all = { M1: { ...WALL, word: 'THROUGH' }, M5: WALL, M15: { ...WALL, side: -1, word: 'LIGHT' }, H4: { ...WALL, word: 'THROUGH', side: -1 } };
  for (const [a, view] of VIEWS) for (const price of [60_050, lo, hi, lo - 30, hi + 30, lo - 5000, hi + 5000]) {
    const base = { level: { ...LEVEL, price } }, { row, L } = own({ absorb: all }, a, view, base); assert.deepEqual(row.filter((x) => x[0] === 'fillText').map((x) => x[1]), NAMES, `${a} ${price}`);
    const plate = row.filter((x) => x[0] === 'arcTo').flatMap((x) => [[x[1], x[2]], [x[3], x[4]]]), X = plate.map((p) => p[0]), Y = plate.map((p) => p[1]), b = { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) };
    assert.ok(b.x0 >= L.chart.x - 1e-6 && b.x1 <= L.chart.x + L.chart.w + 1e-6 && b.y0 >= L.chart.y - 1e-6 && b.y1 <= L.chart.y + L.chart.h + 1e-6, `${a} ${price}`); assert.ok(Math.abs(b.y1 - b.y0 - ABSORB_ROW.height * L.line) < 1e-6 && b.x1 - b.x0 < 6 * L.line, 'small');
    for (const x of row.filter((y) => y[0] === 'fillRect')) assert.ok(x[1] >= b.x0 && x[1] + x[3] <= b.x1 && x[2] >= b.y0 && x[2] + x[4] <= b.y1, 'inside its plate');
    const state = draw(model({ ...base, absorb: all }), a, view).calls.filter((x) => x[0] === 'fillText' && ['PDL', 'TESTING'].includes(x[1])); assert.ok(state.length > 0); for (const w of state) assert.ok(w[3] < b.y0 || w[3] > b.y1 || w[2] < b.x0 || w[2] > b.x1, 'not on the label'); }
});

test('the row says of each timeframe what the wall says: whole, in pieces, thin, or a faint dash where nobody came; none on any of them: no row', () => {
  const every = (o) => { const { row } = own({ absorb: { ...NOBODY, ...o } }), at = NAMES.map((id) => row.findIndex((x) => x[1] === id)); return Object.fromEntries(at.map((i, k) => [NAMES[k], rects(row.slice(i, at[k + 1] ?? row.length))])); }, of = (o) => { const e = every(o); return [e.M1, e.M5, e.M15]; };
  for (const id of NAMES) { const e = every({ [id]: { ...WALL, word: 'THROUGH' } }), { row } = own({ absorb: { [id]: WALL } }); for (const k of NAMES) assert.equal(e[k].length, k === id ? 5 : 1, `${id} ${k}`); for (const x of row.filter((y) => y[0] === 'fillText')) assert.equal(x.at(-2), x[1] === id ? '#ffffff' : COLORS.muted, 'a name where somebody came is white'); }
  const [one, two, three] = of({ M1: { ...WALL, word: 'THROUGH' }, M15: { ...WALL, side: -1 } }); assert.deepEqual(one.slice(1).map((q) => q.color), new Array(4).fill(ABSORB_COLORS.through)); assert.equal(two.length, 1); assert.ok(two[0].alpha < 0.5); assert.deepEqual(three.slice(1).map((q) => q.color), [ABSORB_COLORS.held]);
  assert.ok(one[0].y < one[1].y && Math.abs(one[0].y + one[0].h - one[1].y) < 1e-6, 'held up from below: the level\'s line over the wall'); assert.ok(three[0].y > three[1].y && Math.abs(three[1].y + three[1].h - three[0].y) < 1e-6, 'held down from above: under it'); const thin = of({ M1: { ...WALL, word: 'LIGHT' }, M5: { ...WALL, force: 1 }, M15: { ...WALL, force: 9 } }).map((l) => l[1]); assert.equal(thin[0].color, ABSORB_COLORS.light); assert.ok(thin[0].h < thin[1].h && thin[1].h < thin[2].h);
  const m1 = own({ absorb: { M1: WALL, M5: null, M15: null } }); assert.equal(m1.added.length, 0, 'the wall on the chart is M5\'s alone'); assert.ok(m1.row.length > 0); assert.equal(own({ absorb: NOBODY }).row.length, 0); assert.equal(cut(draw(model({ absorb: only(), level: null })).calls).row.length, 0, 'no level, no row');
});
