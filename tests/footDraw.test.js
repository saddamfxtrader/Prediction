import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { footOf, footStrip, FOOT_COLORS } from '../src/ui/footDraw.js';
import { absorbOf, ABSORB_COLORS, ABSORB_FULL, ABSORB_ROW } from '../src/ui/absorbDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The Footprint's column (src/ui/footDraw.js) and the Level Absorption's wall (src/ui/absorbDraw.js), both called from src/ui/pipDraw.js, on a fake 2D context that records every call, at every
 * picture shape and on the dashboard. Without the model's `foot` and `absorb` keys the picture is what it always was, call for call; the column has a narrow strip of its own, the wall takes no room; the
 * level on M1, M5 and M15 is a small row at the level's label.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill', 'fillText']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle, c.globalAlpha]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle, c.globalAlpha]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const M5 = 300_000, C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; }), NOW = C.at(-1).t;
const FOOT = { lo: 60_000, hi: 60_080, c: 60_020, buy: [1, 2, 3, 4, 5, 6, 7, 20], sell: [9, 8, 3, 4, 5, 1, 1, 1], poc: 7, word: 'TRAPPED', side: 1, step: 0 }, WALL = { t: NOW, price: 60_050, side: 1, force: 2, word: 'ABSORBED' }, only = (o = {}) => ({ M1: null, M5: { ...WALL, ...o }, M15: null });
const LEVEL = { price: 60_050, role: 'SUP', tags: ['PDL'], str: 2, st: 'TESTING', dev: true, d: 0.1, a: 60 }, SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: null, rsi: null, flow: null, level: LEVEL, midline: { buy: 11, sell: 9 }, move: null, ...o });
const draw = (m, aspect = 16 / 9, view) => { const { width, height } = view ? { width: 1040, height: 1383 } : pictureSize(aspect), c = recorder(), L = drawPip(c, m, { width, height, radius: view ? 26 : 60, base: height, view }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`); return { calls: c.calls, L, width, height }; };
/** A picture's calls without the row of M1, M5 and M15 (from its plate's first call to its last one), and the row. */
function cut(calls) {
  const said = calls.findIndex((x, i) => x[0] === 'fillText' && x[1] === 'M1' && calls.slice(i + 1, i + 12).filter((y) => y[0] === 'fillText').slice(0, 2).map((y) => y[1]).join() === 'M5,M15'); if (said < 0) return { rest: calls, row: [] };
  let from = said, to = said; while (calls[from][0] !== 'beginPath') from--; for (let i = said; ['fillRect', 'fillText'].includes(calls[i]?.[0]); i++) { to = i; if (calls[i][0] === 'fillText' && !['M1', 'M5', 'M15'].includes(calls[i][1])) { to = i - 1; break; } } return { rest: calls.toSpliced(from, to - from + 1), row: calls.slice(from, to + 1) };
}
/** What the new thing alone added (the row apart: `row`): its calls, in one piece; everything else is there call for call. */
function own(o, aspect, view, base = {}) {
  const all = draw(model({ ...base, ...o }), aspect, view), { rest, row } = o.absorb ? cut(all.calls) : { rest: all.calls, row: [] }, a = { ...all, calls: rest, row }, b = draw(model(base), aspect, view), more = a.calls.length - b.calls.length; let at = 0; while (at < b.calls.length && JSON.stringify(a.calls[at]) === JSON.stringify(b.calls[at])) at++;
  assert.deepEqual(a.calls.toSpliced(at, more), b.calls, 'the rest of the picture is the same, call for call'); return { ...a, at, added: a.calls.slice(at, at + more), was: b.calls };
}
const rects = (list) => list.filter((x) => x[0] === 'fillRect').map(([, x, y, w, h, color, alpha]) => ({ x, y, w, h, color, alpha }));

test('without the keys the picture is what it always was, call for call; not known, broken or not live: only the column\'s empty strip', () => {
  for (const a of SHAPES) { const was = draw(model(), a).calls, strip = draw(model({ foot: null }), a).calls; for (const x of [null, {}, 'x', 5]) { assert.deepEqual(draw(model({ absorb: x }), a).calls, was); assert.deepEqual(draw(model({ foot: x }), a).calls, strip); }
    for (const bad of [{ hi: 60_000 }, { c: NaN }, { buy: [1, 2] }, { sell: null }, { buy: FOOT.buy.with(2, -1) }, { buy: FOOT.buy.with(2, NaN) }, { poc: 8 }, { poc: 1.5 }, { word: 'BUY' }, { side: 2 }, { step: 3 }, { step: undefined }]) assert.deepEqual(draw(model({ foot: { ...FOOT, ...bad } }), a).calls, strip, JSON.stringify(bad));
    for (const bad of [{ t: null }, { price: 0 }, { side: 0 }, { force: 0 }, { force: NaN }, { word: 'BUYERS' }]) assert.deepEqual(draw(model({ absorb: only(bad) }), a).calls, was, JSON.stringify(bad)); }
  assert.deepEqual(draw(model({ foot: FOOT, absorb: only() }, false)).calls, draw(model({ foot: null }, false)).calls, 'not live'); assert.deepEqual(footOf({ ...FOOT, more: 1 }), FOOT); assert.deepEqual(absorbOf(only({ more: 1 })), only()); assert.deepEqual(absorbOf({ M1: WALL, M5: { ...WALL, t: null }, H1: WALL }), { M1: WALL, M5: null, M15: null });
  const c = recorder(); drawPip(c, { live: true, status: 'live', foot: FOOT, absorb: only() }, { width: 1280, height: 720 }); assert.ok(!c.calls.some((x) => x.includes(ABSORB_COLORS.held) || x.includes(FOOT_COLORS.even) || x[1] === 'M15'), 'no candles: neither');
});

const VIEWS = [...SHAPES.map((x) => [x]), [1, { offset: 0 }], [1, { offset: 40 }]], NONE = { foot: null };
/** The candles' bodies in a picture: [middle, width]. */
const bodies = (calls) => calls.filter((x) => x[0] === 'rect' && x[3] > 5 && x[3] < 60 && x[4] < 3000).map((x) => [+(x[1] + x[3] / 2).toFixed(3), +x[3].toFixed(3)]);

test('the strip: the candles stay as wide and where they were, at most two of the oldest make room; it does not change when the column comes', () => {
  for (const [a, view] of VIEWS) { const was = draw(model(), a, view), has = draw(model(NONE), a, view), A = bodies(was.calls), B = bodies(has.calls), mids = (L) => [...new Set(L.map((x) => x[0]))].sort((p, q) => q - p); assert.deepEqual([...new Set(B.map((x) => x[1]))], [...new Set(A.map((x) => x[1]))]);
    const [p, q] = [mids(A), mids(B)]; assert.ok(p.length - q.length >= 0 && p.length - q.length <= 2, `${a}: ${p.length} → ${q.length}`); assert.deepEqual(q, p.slice(0, q.length)); if (view) assert.equal(has.L.view.x1, was.L.view.x1); assert.ok(footStrip(has.L.line) < 0.09 * has.width, 'a narrow strip'); }
});

test('the column: in its strip left of the candles, inside the picture and clear of its round corners, at every shape and on the dashboard; the rest is drawn as before', () => {
  for (const [a, view] of VIEWS) for (const foot of [FOOT, { ...FOOT, side: -1 }, { ...FOOT, word: 'EVEN', side: 0, c: 60_080 }, { ...FOOT, word: 'BUYERS', c: 60_000 }, { ...FOOT, sell: FOOT.sell.map(() => 0) }]) {
    const { added, L, width } = own({ foot }, a, view, NONE), edge = footStrip(L.line), r = view ? 26 : 60, words = added.filter((x) => x[0] === 'fillText'); assert.ok(rects(added).length >= 8, `${a}`); assert.equal(words.length, 1 + 2 * 8 + 2 * 2); for (const w of words) assert.ok(w[3] > L.chart.y && w[3] < L.chart.y + L.chart.h, `${a}: ${w[1]}`); assert.ok(edge <= (view ? L.view.x0 : Math.max(L.chart.x, edge)) + 1e-6);
    const pts = [...rects(added).flatMap((q) => [[q.x, q.y], [q.x + q.w, q.y + q.h]]), ...added.filter((x) => x[0] === 'moveTo' || x[0] === 'lineTo').map((x) => [x[1], x[2]])];
    for (const [x, y] of pts) { assert.ok(x > 0 && x < edge && x < width, `${a}: ${x} left of ${edge}`); assert.ok(y >= L.chart.y && y <= L.chart.y + L.chart.h + 1e-6, `${a}: ${y}`); const cy = Math.max(y, r); assert.ok(x >= r || Math.hypot(r - x, cy - y) <= r, `${a}: cut by the round corner`); }
  }
});

test('the column\'s cells: high at the top, the colour and the share in % of who traded more, brighter where more was traded; the frame on the busiest, the arrow at the price, orange at the stuck side\'s end', () => {
  const { added, L } = own({ foot: FOOT }, 16 / 9, undefined, NONE), all = rects(added), cells = all.slice(0, 8), { buy, sell, even, stuck } = FOOT_COLORS; assert.deepEqual(cells.map((q) => q.color), [sell, sell, even, even, even, buy, buy, buy]); // (the first is the lowest price)
  for (let i = 1; i < 8; i++) { assert.ok(cells[i].y + cells[i].h < cells[i - 1].y + 0.01, 'one over the other'); assert.ok(Math.abs(cells[i].h - cells[0].h) < 1e-9 && cells[i].x === cells[0].x && cells[i].w === cells[0].w); }
  const words = added.filter((x) => x[0] === 'fillText'), numbers = words.filter((x) => /^\d+$/.test(x[1])).slice(0, 8); assert.equal(words[0][1], 'M15'); assert.ok(words[0][3] < cells[7].y, 'over the cells'); assert.deepEqual(numbers.map((x) => x[1]), ['90', '80', '50', '50', '50', '86', '88', '95']); // 9 of 10 sold, 8 of 10, …, 6 of 7, 7 of 8, 20 of 21 bought
  assert.equal(words.filter((x) => x[1] === '%').length, 10); numbers.forEach((x, i) => { assert.ok(x[2] >= cells[i].x && x[2] < cells[i].x + cells[i].w / 2, 'inside its cell'); assert.ok(Math.abs(x[3] - cells[i].y - cells[i].h / 2) < 1); assert.equal(x.at(-1), 1, 'as bright in every cell'); });
  const vol = FOOT.buy.map((v, i) => v + FOOT.sell[i]); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (vol[i] < vol[j]) assert.ok(cells[i].alpha < cells[j].alpha); assert.ok(Math.min(...cells.map((q) => q.alpha)) > 0.2 && cells[7].alpha < 0.75);
  const frame = added.find((x) => x[0] === 'strokeRect'); assert.deepEqual(frame.slice(1, 5), [cells[7].x, cells[7].y, cells[7].w, cells[7].h]); const top = cells[7].y - 1, bottom = cells[0].y + cells[0].h + 1, tip = added.find((x) => x[0] === 'moveTo'); assert.ok(Math.abs(tip[2] - (top + (bottom - top) * 0.75)) < 1e-6, 'a quarter up from the low');
  const line = (o) => rects(own({ foot: { ...FOOT, ...o } }, 16 / 9, undefined, NONE).added).slice(10); assert.equal(line({ word: 'EVEN', side: 0 }).length, 0); assert.equal(line({ word: 'BUYERS' }).length, 0); const [up] = line({}), [down] = line({ side: -1 }); assert.equal(up.color, stuck); assert.ok(up.x + up.w < cells[0].x); assert.ok(Math.abs(up.y - cells[7].y) < 0.01 && Math.abs(up.y + up.h - (cells[5].y + cells[5].h)) < 0.01); assert.ok(Math.abs(down.y - cells[2].y) < 0.01 && Math.abs(down.y + down.h - (cells[0].y + cells[0].h)) < 0.01);
  // a price nobody traded at: a dark cell without a number; one side alone: 100
  const gap = own({ foot: { ...FOOT, buy: FOOT.buy.with(3, 0), sell: FOOT.sell.with(3, 0).with(7, 0) } }, 16 / 9, undefined, NONE).added, said = gap.filter((x) => x[0] === 'fillText' && /^\d+$/.test(x[1])).map((x) => x[1]); assert.deepEqual(said.slice(0, 7), ['90', '80', '50', '50', '86', '88', '100']); assert.ok(rects(gap)[3].alpha < Math.min(...rects(gap).slice(0, 8).filter((q, i) => i !== 3).map((q) => q.alpha))); assert.ok(L.line > 0);
});

test('under the cells the whole candle: the buyers\' and the sellers\' shares of all that was traded, together 100, and a bar parted the same way', () => {
  const whole = (o, a = 16 / 9, view) => { const { added, L } = own({ foot: { ...FOOT, ...o } }, a, view, NONE), all = rects(added), low = all[0].y + all[0].h, words = added.filter((x) => x[0] === 'fillText' && x[3] > low), bar = all.slice(1).filter((q) => q.y > low); return { L, cell: all[0], words, bar }; };
  for (const [a, view] of VIEWS) { const { cell, words, bar, L } = whole({}, a, view); assert.deepEqual(words.map((x) => x[1]), ['60', '%', '40', '%']); assert.deepEqual([words[0], words[2]].map((x) => x.at(-2)), [FOOT_COLORS.buy, FOOT_COLORS.sell]); assert.ok(words[0][3] < words[2][3]); // 48 bought and 32 sold
    assert.deepEqual(bar.map((q) => q.color), [FOOT_COLORS.buy, FOOT_COLORS.sell]); assert.ok(Math.abs(bar[0].w - 0.6 * cell.w) < 1e-6 && Math.abs(bar[0].w + bar[1].w - cell.w) < 1e-6 && bar[0].x === cell.x && Math.abs(bar[1].x - bar[0].x - bar[0].w) < 1e-6); assert.ok(words[3][2] < footStrip(L.line)); }
  for (const [buy, sell, says] of [[[0, 0, 0, 0, 0, 0, 0, 5], FOOT.sell.map(() => 0), ['100', '0']], [FOOT.buy.map(() => 0), FOOT.sell, ['0', '100']], [[1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1.1], ['50', '50']], [FOOT.buy, FOOT.buy.map((v) => 2 * v), ['33', '67']]]) assert.deepEqual(whole({ buy, sell }).words.filter((x) => x[1] !== '%').map((x) => x[1]), says);
});

test('the wall: on the level\'s own line, as wide as the last three closed candles, behind them; under a level held from below, over one held from above; whole, in pieces or thin', () => {
  for (const [a, view] of [[16 / 9], [9 / 16], [1, { offset: 0 }], [1, { offset: 1.5 }]]) for (const side of [1, -1]) {
    const o = own({ absorb: only({ side }) }, a, view), [q, ...no] = rects(o.added), dash = o.was.findIndex((x, i) => x[0] === 'stroke' && x.at(-2).startsWith('rgba') && o.was[i - 1][0] === 'lineTo' && o.was[i - 2][0] === 'moveTo' && o.was[i - 1][2] === o.was[i - 2][2]), y = o.was[dash - 1][2]; assert.equal(no.length, 0); assert.equal(q.color, ABSORB_COLORS.held); assert.ok(Math.abs((side > 0 ? q.y : q.y + q.h) - y) < 0.01, `${q.y} … ${q.y + q.h} at ${y}`);
    const bodies = o.was.filter((x) => x[0] === 'rect' && x[3] > 5 && x[3] < 60), xs = [...new Set(bodies.map((x) => +(x[1] + x[3] / 2).toFixed(3)))].sort((p, r) => p - r), slot = xs.at(-1) - xs.at(-2); assert.ok(Math.abs(q.w - 3 * slot) < 0.01, `${q.w} of ${slot}`); assert.ok(Math.abs(q.x + q.w - ((view ? o.L.view.x1 : o.L.chart.x + o.L.chart.w) + (view?.offset ?? 0) * slot - slot)) < 0.01, 'up to the running candle');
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

test('the label over the column: blue in the M15 candle\'s first five minutes, yellow in the next five, deep orange in the last five; nothing else changes with it', () => {
  const seen = [0, 1, 2].map((step) => { const { added } = own({ foot: { ...FOOT, step } }, 16 / 9, undefined, NONE), i = added.findIndex((x) => x[1] === 'M15'); assert.equal(added[i][0], 'fillText'); return { color: added[i].at(-2), rest: added.toSpliced(i, 1) }; });
  assert.deepEqual(seen.map((x) => x.color), [...FOOT_COLORS.label]); assert.equal(new Set([...FOOT_COLORS.label, FOOT_COLORS.buy, FOOT_COLORS.sell, FOOT_COLORS.stuck]).size, 6, 'not to be taken for buyers, sellers or stuck'); assert.deepEqual(seen[1].rest, seen[0].rest); assert.deepEqual(seen[2].rest, seen[0].rest);
});

test('the row of M1, M5 and M15: small, at the level\'s label, inside the chart and clear of the rows and the label, at every shape, on the dashboard and wherever the level lies', () => {
  const lo = Math.min(...C.map((b) => b.l)), hi = Math.max(...C.map((b) => b.h)), all = { M1: { ...WALL, word: 'THROUGH' }, M5: WALL, M15: { ...WALL, side: -1, word: 'LIGHT' } };
  for (const [a, view] of VIEWS) for (const price of [60_050, lo, hi, lo - 30, hi + 30, lo - 5000, hi + 5000]) {
    const base = { level: { ...LEVEL, price } }, { row, L } = own({ absorb: all }, a, view, base); assert.deepEqual(row.filter((x) => x[0] === 'fillText').map((x) => x[1]), ['M1', 'M5', 'M15'], `${a} ${price}`);
    const plate = row.filter((x) => x[0] === 'arcTo').flatMap((x) => [[x[1], x[2]], [x[3], x[4]]]), X = plate.map((p) => p[0]), Y = plate.map((p) => p[1]), b = { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) };
    assert.ok(b.x0 >= L.chart.x - 1e-6 && b.x1 <= L.chart.x + L.chart.w + 1e-6 && b.y0 >= L.chart.y - 1e-6 && b.y1 <= L.chart.y + L.chart.h + 1e-6, `${a} ${price}`); assert.ok(Math.abs(b.y1 - b.y0 - ABSORB_ROW.height * L.line) < 1e-6 && b.x1 - b.x0 < 4 * L.line, 'small');
    for (const x of row.filter((y) => y[0] === 'fillRect')) assert.ok(x[1] >= b.x0 && x[1] + x[3] <= b.x1 && x[2] >= b.y0 && x[2] + x[4] <= b.y1, 'inside its plate');
    const state = draw(model({ ...base, absorb: all }), a, view).calls.filter((x) => x[0] === 'fillText' && ['PDL', 'TESTING'].includes(x[1])); assert.ok(state.length > 0); for (const w of state) assert.ok(w[3] < b.y0 || w[3] > b.y1 || w[2] < b.x0 || w[2] > b.x1, 'not on the label'); }
});

test('the row says of each timeframe what the wall says: whole, in pieces, thin, or a faint dash where nobody came; none on all three: no row', () => {
  const of = (o) => { const { row } = own({ absorb: { M1: null, M5: null, M15: null, ...o } }), at = ['M1', 'M5', 'M15'].map((id) => row.findIndex((x) => x[1] === id)); return at.map((i, k) => rects(row.slice(i, at[k + 1] ?? row.length))); };
  const [one, two, three] = of({ M1: { ...WALL, word: 'THROUGH' }, M15: { ...WALL, side: -1 } }); assert.deepEqual(one.slice(1).map((q) => q.color), new Array(4).fill(ABSORB_COLORS.through)); assert.equal(two.length, 1); assert.ok(two[0].alpha < 0.5); assert.deepEqual(three.slice(1).map((q) => q.color), [ABSORB_COLORS.held]);
  assert.ok(one[0].y < one[1].y && Math.abs(one[0].y + one[0].h - one[1].y) < 1e-6, 'held up from below: the level\'s line over the wall'); assert.ok(three[0].y > three[1].y && Math.abs(three[1].y + three[1].h - three[0].y) < 1e-6, 'held down from above: under it'); const thin = of({ M1: { ...WALL, word: 'LIGHT' }, M5: { ...WALL, force: 1 }, M15: { ...WALL, force: 9 } }).map((l) => l[1]); assert.equal(thin[0].color, ABSORB_COLORS.light); assert.ok(thin[0].h < thin[1].h && thin[1].h < thin[2].h);
  const m1 = own({ absorb: { M1: WALL, M5: null, M15: null } }); assert.equal(m1.added.length, 0, 'the wall on the chart is M5\'s alone'); assert.ok(m1.row.length > 0); assert.equal(own({ absorb: { M1: null, M5: null, M15: null } }).row.length, 0); assert.equal(cut(draw(model({ absorb: only(), level: null })).calls).row.length, 0, 'no level, no row');
});
