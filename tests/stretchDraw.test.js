import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawPip, letterInset, CORNER_CSS, COLORS } from '../src/ui/pipDraw.js';
import { pipFrame, pictureFrame, PIP_ZOOM } from '../src/ui/videoPip.js';
import { boardHeight, boardBase } from '../src/ui/chartBoard.js';
import { stretchOf, stretchRoom, stretchHit, STRETCH_HUES, STRETCH_SIZE } from '../src/ui/stretchDraw.js';
import { LANES } from '../src/analyzers/stretch.js';
import { StretchFeed, recentStretch } from '../src/data/stretchFeed.js';

/*
 * The four Stretch Channels on the picture (src/ui/stretchDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that notes what is painted and where, at real moments of December 2026: the app's own model of each
 * (mockups/stretch-channels/data/moments.json) with what the app's own feed says of the same candles.
 */
const M1_MS = 60_000, M5 = 300_000, json = (f) => JSON.parse(readFileSync(new URL(`../mockups/${f}`, import.meta.url), 'utf8')), rows = (L) => L.map(([t, o, h, l, c, v, n, bv]) => ({ t, o, h, l, c, v, n, bv })), DATA = json('trendlines/data/candles.json'), M1 = rows(DATA.M1), CLOSED = rows(DATA.M5), MOMENTS = json('stretch-channels/data/moments.json');
/** What the feed says at a moment, the older candles there. */
async function told(now, price) {
  const done = M1.filter((b) => b.t + M1_MS <= now), bars = new Map(), last = done.at(-1); for (let k = 0; k < 60; k++) bars.set(last.t + k * 1000, { t: last.t + k * 1000, o: last.c, h: last.h, l: last.l, c: last.c, v: last.v / 60, bv: 0, n: 1 });
  const f = new StretchFeed({ structures: { state: { M1: { candles: done.slice(-1000, -1) } } }, seconds: { bars }, now: () => now, ask: async (a, b) => M1.filter((x) => x.t >= a && x.t < b) }), closed = CLOSED.filter((b) => b.t + M5 <= now).slice(-999), v = () => f.value({ closed, price, live: true }); v(); await new Promise((r) => setTimeout(r, 2)); return v();
}
const S = Object.fromEntries(await Promise.all(Object.entries(MOMENTS).map(async ([id, m]) => [id, await told(Date.parse(m.at), m.pip.chart.price)]))), IDS = Object.keys(MOMENTS);

/** A 2D context that notes what is painted, in order: { op, color, x0, x1, y0, y1, s (a text's), size, dash }. */
function painter() {
  const out = [], stack = [], keys = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'textAlign', 'globalAlpha']; let pts = [], rects = true, dash = [], at = [0, 0], cut = [-Infinity, -Infinity, Infinity, Infinity];
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: 'left', globalAlpha: 1, out, stack }, size = () => parseFloat(/([\d.]+)px/.exec(c.font)[1]);
  const add = (op, color, P, more = {}) => { const X = P.map((p) => p[0] + at[0]), Y = P.map((p) => p[1] + at[1]); if (X.length) { for (const v of [...X, ...Y]) assert.ok(Number.isFinite(v), `${op} ${v}`); out.push({ op, color, alpha: c.globalAlpha, seen: Math.max(cut[0], Math.min(...X)), x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), ...more }); } }, box = (x, y, w, h) => [[x, y], [x + w, y + h]], point = (...p) => { rects = false; pts.push(...p); };
  const word = (op) => (s, x, y) => { const w = c.measureText(s).width, x0 = c.textAlign === 'right' ? x - w : c.textAlign === 'center' ? x - w / 2 : x; add(op, c.fillStyle, box(x0, y - size() / 2, w, size()), { s: String(s), size: size() }); };
  return Object.assign(c, { save() { stack.push([at, cut, ...keys.map((k) => c[k])]); }, restore() { const [a, b, ...was] = stack.pop(); at = a; cut = b; was.forEach((v, i) => { c[keys[i]] = v; }); }, translate(x, y) { at = [at[0] + x, at[1] + y]; }, rotate() {}, beginPath() { pts = []; rects = true; }, moveTo: (x, y) => point([x, y]), lineTo: (x, y) => point([x, y]), arcTo: (a, b, d, e) => point([a, b], [d, e]), quadraticCurveTo: (a, b, d, e) => point([a, b], [d, e]), bezierCurveTo: (a, b, d, e, f, g) => point([a, b], [d, e], [f, g]), arc: (x, y, r) => point([x - r, y - r], [x + r, y + r]),
    rect(x, y, w, h) { pts.push(...box(x, y, w, h)); }, fill() { add('fill', c.fillStyle, pts, { rects }); }, stroke() { add('stroke', c.strokeStyle, pts, { dash: dash.length > 0, rects, pts: pts.slice() }); }, fillRect(x, y, w, h) { add('fillRect', c.fillStyle, box(x, y, w, h)); }, strokeRect(x, y, w, h) { add('strokeRect', c.strokeStyle, box(x, y, w, h)); }, fillText: word('fillText'), strokeText: word('strokeText'),
    measureText: (s) => ({ width: String(s).length * 0.6 * size() }), createLinearGradient: () => ({ addColorStop() {} }), setLineDash(a) { dash = a; }, closePath() {}, clip() { const X = pts.map((p) => p[0] + at[0]); cut = [Math.max(cut[0], Math.min(...X)), cut[1], Math.min(cut[2], Math.max(...X)), cut[3]]; }, setTransform() {}, clearRect() {} });
}
const PHONE = pipFrame(), board = (w, fill, dpr) => { const W = Math.round(w * dpr), H = Math.round(boardHeight(w, fill, dpr) * dpr); return { width: W, height: H, base: boardBase(W, H), radius: 10 * dpr, view: { offset: 0 } }; };
const FRAMES = { window: { ...PHONE, radius: (CORNER_CSS * PHONE.width) / 300, zoom: PIP_ZOOM }, phone: board(396, 620, 2.625), small: board(344, 560, 3), tablet: board(784, 900, 2), desk: board(862, 580, 1) };
/** change: of the model; stretch: null, undefined (no key) or a value (default: the moment's). */
function draw(id, frame, { stretch = S[id], live = true, ...o } = {}) { const f = { ...FRAMES[frame], ...o }, m = { ...MOMENTS[id][frame === 'window' ? 'pip' : 'board'], live }; if (stretch !== undefined) m.stretch = frame === 'window' ? recentStretch(stretch, 61) : stretch; const c = painter(), L = drawPip(c, m, f); assert.equal(c.stack.length, 0); return { c, L, out: c.out, m, f }; }
const isHue = (q, id, k = 1) => q.color === `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(STRETCH_HUES[id].slice(i, i + 2), 16) * k + parseInt('#05070b'.slice(i, i + 2), 16) * (1 - k))).join(',')})`;
const words = (r) => r.out.filter((q) => q.op === 'fillText'), EVERY = IDS.flatMap((id) => Object.keys(FRAMES).map((f) => [id, f]));
/** The tubes: each lane's own ground. */
const tubes = (r) => LANES.map((l) => r.out.filter((q) => q.op === 'fillRect' && isHue(q, l.id, 0.13 / 2)).at(-1));

test('without the key the picture is what it was; a chart too low for the channels keeps its whole height', () => {
  assert.equal(stretchRoom(STRETCH_SIZE.least * 40 - 1, 40), 0); assert.ok(stretchRoom(STRETCH_SIZE.least * 40, 40) > 2.5 && stretchRoom(9999, 40) < 3);
  const low = { ...pictureFrame(2.39, 2) }, m = MOMENTS.main.pip, one = painter(), two = painter(); drawPip(one, m, low); drawPip(two, { ...m, stretch: recentStretch(S.main, 61) }, low); assert.deepEqual(two.out, one.out);
  for (const [id, f] of EVERY) { const a = draw(id, f, { stretch: undefined }), b = draw(id, f), meter = (r) => r.out.filter((q) => q.y0 > r.L.rows[0].y - 1 && q.y1 < 1e9).length; assert.deepEqual(b.L.rows, a.L.rows, 'the lines under the chart stand where they stood'); assert.ok(meter(b) === meter(a), `${id} ${f}`); }
});

test('every candle\'s column stands right under it, in its channel, on the floor above the middle and from the ceiling under it, as high as it is far', () => {
  let seen = 0;
  for (const [id, f] of EVERY) {
    const r = draw(id, f), T = tubes(r), bodies = r.out.filter((q) => q.op === 'fill' && q.rects && [COLORS.bull, COLORS.bear, COLORS.na].includes(q.color)); assert.ok(bodies.length); const slot = f === 'window' ? null : r.L.view.slot, right = f === 'window' ? r.L.chart.x + r.L.chart.w : r.L.view.x1;
    LANES.forEach((lane, k) => {
      const t = T[k]; assert.ok(t && Math.abs(t.x1 - right) < 1, `${id} ${f}`); if (k) assert.ok(t.y0 > T[k - 1].y1); assert.ok(t.y0 > bodies[0].y1 - 1e-6, 'under the candles');
      const cols = r.out.filter((q) => q.op === 'fillRect' && (isHue(q, lane.id, 1) || isHue(q, lane.id, 0.5)) && q.y0 >= t.y0 - 0.01 && q.y1 <= t.y1 + 0.01 && q.x0 > t.x0 - r.L.line && q.x1 - q.x0 > 2 && (q.y0 - t.y0 < 0.01 || t.y1 - q.y1 < 0.01)), width = slot ?? cols.find((q) => q)?.x1 - cols.find((q) => q)?.x0, h = S[id].lanes[k].h;
      for (const q of cols) { const ago = Math.round((right - q.x1) / (slot ?? (r.L.chart.w ? Math.max(width, 1) : 1))), want = slot ? h[h.length - ago] : null; if (slot === null) continue; assert.ok(want, `${id} ${f} ${lane.id} ${ago}`); const up = t.y1 - q.y1 < 0.01; assert.equal(up, want > 0, `${id} ${f} ${lane.id} ${ago}: its side`); assert.ok(Math.abs((q.y1 - q.y0) / (t.y1 - t.y0) - Math.abs(want)) < 0.01); assert.equal(isHue(q, lane.id, 1), Math.abs(want) >= 0.6); seen++; }
      if (slot) { const shown = Math.ceil((right - t.x0) / slot); assert.equal(cols.length, h.slice(-shown + 1).filter((x) => x).length, `${id} ${f} ${lane.id}: one for each`); }
    });
  }
  assert.ok(seen > 900, `${seen}`);
});

test('beside the channels stand their names alone: no number, no level, no price; on the cards\' own left edge or right of it, clear of the tubes, which begin at the candles or right of them, in every size', () => {
  for (const [id, f] of EVERY) {
    const r = draw(id, f), T = tubes(r), u = r.L.line, own = words(r).filter((q) => q.y0 > T[0].y0 - 0.1 * u && q.y1 < T[3].y1 + 0.35 * u), at = `${id} ${f}`; for (const q of words(r)) assert.doesNotMatch(q.s, /undefined|NaN|null|\d{2},\d{3}|\d{5}/, `${at}: ${q.s}`);
    assert.deepEqual(own.map((q) => q.s).filter((s) => !/^\d\d:00$/.test(s)), LANES.map((l) => l.id), `${at}: the names and the hours, nothing else`);
    LANES.forEach((lane, k) => { const name = own.find((q) => q.s === lane.id); assert.equal(name.color, STRETCH_HUES[lane.id]); assert.ok(Math.abs((name.y0 + name.y1) / 2 - (T[k].y0 + T[k].y1) / 2) < 0.5); assert.ok(name.x0 >= r.L.pad && name.x0 > 0 && name.x1 < T[k].x0, `${at} ${lane.id}: ${name.x0}–${name.x1}, the tube from ${T[k].x0}`); });
    const first = r.L.view?.x0 ?? r.L.chart.x; assert.ok(T.every((t) => t.x0 === T[0].x0 && t.x0 >= first - 1e-6 && t.x0 < first + 1.5 * u), `${at}: ${T[0].x0}, the candles from ${first}`);
    for (const q of own.filter((w) => /^\d\d:00$/.test(w.s))) assert.ok(q.x0 > T[0].x0 - 0.5 * u && q.x1 <= r.f.width);
  }
});

test('closed is solid, the running one only striped, a cancelled Extreme a grey dashed box; divergences: whole when sure, dashed while they develop, grey with a cross when cancelled', () => {
  const r = draw('extreme', 'phone'), T = tubes(r), slot = r.L.view.slot, right = r.L.view.x1; LANES.forEach((lane, k) => { const box = r.out.filter((q) => q.op === 'stroke' && q.color === STRETCH_HUES[lane.id] && q.rects && q.y0 > T[k].y0 - 2 && q.y1 < T[k].y1 + 2); assert.equal(box.length, 1, lane.id); assert.ok(Math.abs(box[0].x0 - (right - slot)) < 3); assert.equal(r.out.filter((q) => q.op === 'fillRect' && isHue(q, lane.id, 1) && q.x0 > right - slot + 1 && q.y1 - q.y0 > 4 && q.y0 > T[k].y0 - 1 && q.y1 < T[k].y1 + 1).length, 0, 'never solid before its close'); });
  const gone = draw('gone', 'phone'), G = tubes(gone); assert.ok(gone.out.filter((q) => q.op === 'stroke' && q.dash && q.rects && q.color === '#8a96ab' && q.y0 > G[0].y0 - 2).length >= 3); S.gone.lanes.forEach((l) => l.gone.forEach((g) => assert.ok(S.gone.t - g.t <= 3 * M5)));
  const lines = (R, color, dash, k) => R.out.filter((q) => q.op === 'stroke' && !q.rects && q.color === color && q.dash === dash && q.pts.length === 2 && q.y0 > tubes(R)[k].y0 && q.y1 < tubes(R)[k].y1);
  const main = draw('main', 'phone'); for (const k of [0, 2]) { assert.ok(lines(main, '#ffffff', false, k).length >= 1, 'sure'); assert.ok(lines(main, '#ffffff', true, k).length === 1, 'developing'); } for (const q of lines(main, '#ffffff', true, 0)) assert.ok(q.pts[1][1] > q.pts[0][1], 'bearish: it falls'); const off = draw('cancelled', 'phone'); for (const k of [0, 1, 2]) for (const q of lines(off, '#8a96ab', true, k)) assert.ok(q.pts[1][1] < q.pts[0][1], 'bullish: it rises'); assert.ok(lines(off, '#8a96ab', true, 0).length >= 1);
});

test('the candles stay on top, under the price line alone; nothing of the channels is over them', () => {
  for (const [id, f] of EVERY) { const r = draw(id, f), T = tubes(r), i = r.out.findLastIndex((q) => q.op === 'fill' && q.rects && [COLORS.bull, COLORS.bear, COLORS.na].includes(q.color)), own = r.out.findLastIndex((q) => q.y0 > T[0].y0 - 1 && q.y1 < T[3].y1 + 1); assert.ok(own < i, `${id} ${f}`); for (const q of r.out.slice(i + 1).filter((k) => k.y1 < T[0].y0)) assert.ok(q.op === 'fillRect' && q.color === '#ffffff', `${id} ${f}: ${q.op} ${q.color}`); }
});

test('not known yet, not whole, or not live: the channels keep their place, and stay dark', () => {
  const at = (r) => tubes(r).map((q) => [q.x0, q.y0, q.x1, q.y1]), full = at(draw('main', 'phone'));
  for (const stretch of [null, {}, 5, { t: 1 }, { t: NaN, lanes: [] }]) { const r = draw('main', 'phone', { stretch }); assert.deepEqual(at(r), full, JSON.stringify(stretch)); assert.deepEqual(words(r).filter((q) => q.y0 > tubes(r)[0].y0 && q.y1 < tubes(r)[3].y1).map((q) => q.s), LANES.map((l) => l.id)); assert.equal(r.out.filter((q) => q.op === 'fillRect' && isHue(q, 'AVG', 1) && q.y1 - q.y0 > 4).length, 0); }
  const odd = stretchOf({ t: 1e12, lanes: [{ id: 'AVG', h: 'x', v: 'a', spells: [{}], divs: [null], gone: 7 }, null] }); assert.deepEqual(odd.lanes.map((l) => l.id), ['AVG', 'RSI', 'HEAT', 'FAIR']); assert.deepEqual([odd.lanes[0].h, odd.lanes[0].v, odd.lanes[0].spells, odd.lanes[0].divs, odd.lanes[0].gone], [[], null, [], [], []]);
  const off = { ...S.main, lanes: S.main.lanes.map((l) => ({ ...l, v: null, now: null, up: null, mid: null, down: null })) }, r = draw('main', 'phone', { stretch: off, live: false }); assert.ok(r.out.filter((q) => q.op === 'fillRect' && isHue(q, 'AVG', 1)).length > 3, 'what has closed stays true'); assert.equal(r.out.filter((q) => q.op === 'stroke' && q.color === STRETCH_HUES.AVG && q.rects).length, 0, 'no running candle');
});

test('a touch: which channel and candle it is on; a spell in one line, else the levels; the candles and the channels stay where they were', () => {
  const plain = draw('main', 'phone'), B = plain.L.view.stretch, slot = plain.L.view.slot, hit = (x, y) => stretchHit(B, x, y, { mid: B.mid, slot, t: B.t }), y = (k) => B.lanes[k].mid; assert.deepEqual(hit(B.mid - 10 * slot, y(0)), { id: 'AVG', t: B.t - 10 * M5 }); assert.deepEqual(hit(B.mid + 0.4 * slot, y(3)), { id: 'FAIR', t: B.t }); assert.deepEqual(hit(B.x0 - 20, y(1)), { id: 'RSI', t: null }); assert.equal(hit(B.mid, B.lanes[0].y0 - B.lanes[0].h), null); assert.equal(stretchHit(null, 1, 1, {}), null);
  const line = (r) => words(r).filter((q) => Math.abs((q.y0 + q.y1) / 2 - B.foot) < 1).map((q) => q.s), spell = S.main.lanes[0].spells.findLast((s) => s.x), one = draw('main', 'phone', { pick: { id: 'AVG', t: spell.peak } }), L = line(one); assert.equal(L[0], 'AVG'); assert.match(L[1], /^\d\d:\d\d–\d\d:\d\d$/); assert.deepEqual(L.slice(2), [`${(spell.t1 - spell.t0) / M1_MS + 5}m`, 'PEAK', `${spell.times.toFixed(1)}×`, 'THEN', `${spell.after.pct.toFixed(2)}% BACK IN ${spell.after.n * 5}m`]);
  const levels = line(draw('main', 'phone', { pick: { id: 'RSI', t: null } })); assert.equal(levels.length, 8); assert.deepEqual([levels[0], levels[2], levels[4], levels[6]], ['RSI', '89', '50', '11']); assert.deepEqual(tubes(one).map((q) => q.y0), tubes(plain).map((q) => q.y0)); assert.ok(words(one).every((q) => q.x1 <= one.f.width)); assert.ok(words(one).filter((q) => Math.abs((q.y0 + q.y1) / 2 - B.foot) < 1).every((q) => q.x0 >= one.L.pad), 'from the same margin');
  assert.ok(line(draw('main', 'phone', { pick: { id: 'no', t: 1 } })).some((s) => /:00$/.test(s)), 'not a channel: the hours');
});

test('one left and one right edge for all of the picture, the cards\' own: the M5, SMC Confluence, the event\'s tile, the channels\' names, every line on the chart; nothing stands in the margin beside them', () => {
  const event = { name: 'CPI', m: 25, left: 0.5, hot: false }, P = MOMENTS.main.pip.chart.price, sig = MOMENTS.main.pip.smcSignal; assert.ok(sig?.passed >= 0);
  const fresh = { ...sig, signal: 'STRONG BUY', stage: 'NEW', side: 1, full: true, price: P, invalid: P - 200, target: P + 400, born: MOMENTS.main.pip.chart.candles.at(-3).t }; let tiles = 0;
  for (const [id, f] of EVERY) for (const change of [{}, { event }, { smcSignal: fresh }, { smcSignal: null }]) {
    const c = painter(), F = FRAMES[f], m = { ...MOMENTS[id][f === 'window' ? 'pip' : 'board'], ...change, live: true, stretch: f === 'window' ? recentStretch(S[id], 61) : S[id] }, L = drawPip(c, m, F), at = `${id} ${f} ${Object.keys(change)}`, side = L.chart.x;
    assert.ok(Math.abs(L.chart.x + L.chart.w + side - F.width) < 1e-6 && L.head.x === side, `${at}: the same margin at both sides`);
    for (const q of c.out.slice(1)) assert.ok(q.seen >= side - 1e-6, `${at}: ${q.op} "${q.s ?? q.color}" from ${q.seen}, the cards from ${side}`);
    assert.equal(c.out.find((q) => q.s === 'M5').x0, side, at); for (const l of LANES) assert.equal(c.out.find((q) => q.s === l.id && q.y0 > L.chart.y + 0.5 * L.chart.h && q.color === STRETCH_HUES[l.id]).x0, side);
    const first = L.view?.x0 ?? tubes({ out: c.out })[0].x0; assert.ok(first > side + 0.88 * L.line, `${at}: the candles right of the strip`); if (change.event) { const t = c.out.find((q) => q.s === 'CPI'); if (t && t.x1 < first) tiles++; }
  }
  assert.ok(tiles > 0, 'the tile too');
});

test('the top line at the cards\' edge: its letters are still whole inside the window\'s round corners; where they would not be (a very small window), further in', () => {
  const head = { y: 14, h: 47.6 }, top = 14 + 0.14 * 47.6, inside = (R, x) => Math.hypot(Math.max(0, R - x), Math.max(0, R - top)) <= R + 1e-6; assert.equal(letterInset(0, head), 0); assert.ok(letterInset(CORNER_CSS * PHONE.width / 300, head) <= 29);
  for (let R = 10; R < 200; R += 5) assert.ok(inside(R, letterInset(R, head) + 0.06 * head.h), `${R}`); assert.ok(letterInset(150, head) > 60);
});
