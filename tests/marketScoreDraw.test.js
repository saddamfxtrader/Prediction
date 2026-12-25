import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, COLORS, STATUS, chartOf, smcOf, statusOf } from '../src/ui/pipDraw.js';
import { marketOf, MARKET_COLORS, NOT_KNOWN } from '../src/ui/marketScoreDraw.js';
import { litOf } from '../src/analyzers/marketScore.js';
import { pictureSize } from '../src/ui/videoPip.js';
import { DIP_COLORS } from '../src/ui/dipDraw.js';

/*
 * The three numbers on the chart's top line (src/ui/marketScoreDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call, at every
 * picture shape and on the dashboard. Without the model's `market` key the picture is what it always was, call for call.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
const SHADE = { addColorStop() {} };
function recorder(char = 0.62) {
  const calls = [], texts = [], fills = [], stack = []; let path = [], clip = null;
  let font = '10px sans-serif'; // (its name tells the letters' width too: pipDraw.js keeps the widths by font)
  const ctx = { get font() { return `${font} w${char}`; }, set font(f) { font = String(f).replace(/ w[\d.]+$/, ''); }, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts, fills, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(font)[1]); },
    // (narrow letters as a phone's: the colon and I are slim)
    measureText(str) { return { width: [...String(str)].reduce((s, ch) => s + (/[:.I]/.test(ch) ? 0.3 : char), 0) * this.size() }; },
    fillText(str, x, y) { const w = this.measureText(str).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ str: String(str), x0, x1: x0 + w, y, size: this.size(), color: this.fillStyle, alpha: this.globalAlpha }); calls.push(['fillText', String(str), x, y, font, this.fillStyle, this.textAlign, this.textBaseline, this.globalAlpha]); } };
  ctx.save = () => { stack.push([...STATE.map((k) => ctx[k]), clip]); calls.push(['save']); };
  ctx.restore = () => { const s = stack.pop(); STATE.forEach((k, i) => { ctx[k] = s[i]; }); clip = s.at(-1); calls.push(['restore']); };
  ctx.beginPath = () => { path = []; calls.push(['beginPath']); }; ctx.setLineDash = (...a) => { calls.push(['setLineDash', ...a]); };
  for (const n of ['moveTo', 'lineTo', 'arcTo', 'rect', 'arc', 'closePath']) ctx[n] = (...a) => { path.push([n, ...a]); calls.push([n, ...a]); };
  const box = () => { const p = path.flatMap(([n, x, y, a, b]) => (n === 'arc' ? [[x - a, y - a], [x + a, y + a]] : n === 'arcTo' ? [[x, y], [a, b]] : n === 'rect' ? [[x, y], [x + a, y + b]] : n === 'closePath' ? [] : [[x, y]])); return { x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])), kind: path[0]?.[0], n: path.length }; };
  ctx.clip = () => { clip = box(); calls.push(['clip']); };
  ctx.fill = () => { fills.push({ ...box(), color: ctx.fillStyle, alpha: ctx.globalAlpha }); calls.push(['fill', ctx.fillStyle, ctx.globalAlpha]); }; ctx.stroke = () => { calls.push(['stroke', ctx.strokeStyle, ctx.lineWidth, ctx.lineCap, ctx.lineJoin, ctx.globalAlpha]); };
  ctx.fillRect = (x, y, w, h) => { fills.push({ x0: x, x1: x + w, y0: y, y1: y + h, kind: 'fillRect', color: ctx.fillStyle, alpha: ctx.globalAlpha, clip }); calls.push(['fillRect', x, y, w, h, ctx.fillStyle, ctx.globalAlpha]); };
  ctx.createLinearGradient = (...a) => { calls.push(['gradient', ...a]); return SHADE; };
  for (const n of ['setTransform', 'strokeText', 'strokeRect']) ctx[n] = (...a) => { calls.push([n, ...a]); };
  return ctx;
}
const M5 = 300_000, C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; });
const V = (bull, bear, neutral) => ({ bull, bear, neutral, lit: litOf({ bull, bear, neutral }) }), UNKNOWN = { bull: null, bear: null, neutral: null, lit: null };
const FIVE = { t: 0, side: 1, grade: 1, fresh: true, late: false, dip: false };
const model = ({ market, state = 'live', left = 288, board = false, five = null } = {}) => ({ live: state === 'live', status: state, chart: chartOf(board ? C.slice(0, -1) : C.slice(-61, -1), C.at(-1), 'M5', [], left, null), smc: smcOf(null), rsi: null, flow: null, five, ...(market === undefined ? {} : { market }) });
const SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
function render(m, aspect = 16 / 9, { view, char } = {}) {
  const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), c = recorder(char), L = drawPip(c, m, { width, height, radius: 60, base: height, view });
  for (const t of c.texts) assert.doesNotMatch(t.str, /undefined|NaN|null|\[object/); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  assert.equal(c.stack.length, 0);
  const at = c.fills.findIndex((f) => f.color === MARKET_COLORS.panel), own = at < 0 ? [] : c.fills.slice(at + 1), badge = c.texts.find((t) => Object.values(STATUS).some((s) => s.word === t.str)), time = c.texts.find((t) => /^\d:\d\d$/.test(t.str));
  return { c, L, panel: c.fills[at], own, badge, time, says: at < 0 ? [] : c.texts.slice(c.texts.length - own.length).length && c.texts.filter((t) => t.y > L.head.y - 1 && t.y < L.head.y + L.head.h && t.x0 >= c.fills[at].x0 - 1e-6 && t.x1 <= c.fills[at].x1 + 1e-6) };
}
const numbers = (r) => r.says.filter((t) => t.str !== '%').map((t) => t.str);

test('without the key the picture is what it always was, call for call; with it the same calls, and the panel\'s alone in one piece', () => {
  for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }], [1, { offset: 30, slot: 14 }]]) for (const state of Object.keys(STATUS)) for (const o of [{}, { left: null }, { five: FIVE }]) {
    const base = render(model({ state, board: Boolean(view), ...o }), aspect, { view }).c.calls, now = render(model({ state, board: Boolean(view), ...o, market: state === 'live' ? V(17, 47, 36) : UNKNOWN }), aspect, { view }).c.calls, more = now.length - base.length;
    assert.ok(more > 40); const at = now.findLastIndex((x, i) => x[0] === 'beginPath' && now.slice(i).some((y) => y[1] === MARKET_COLORS.panel)); assert.deepEqual(now.toSpliced(at, more), base, `${aspect} ${state}`);
  }
});

test('its place: after the badge, before the time left, inside the top line; it touches neither, at any shape, in any state and with any phone\'s letters', () => {
  for (const char of [0.52, 0.58, 0.64]) for (const [aspect, view] of [...SHAPES.map((a) => [a]), [1, { offset: 0 }]]) for (const state of Object.keys(STATUS)) for (const left of [299, 71, 0]) {
    const r = render(model({ state, left, board: Boolean(view), market: state === 'live' ? V(9, 5, 86) : UNKNOWN }), aspect, { view, char }), ls = r.L.head.h; if (!r.panel) { assert.ok(char > 0.6 && ['loading', 'offline'].includes(state), `no room: ${aspect} ${state} ${char}`); continue; }
    if (r.badge) assert.ok(r.panel.x0 >= r.badge.x1 + 0.3 * ls, 'the badge'); assert.ok(r.panel.x1 <= r.time.x0 - 0.29 * ls, 'the time left'); assert.ok(r.panel.y0 >= r.L.head.y - 1e-6 && r.panel.y1 <= r.L.head.y + ls + 1e-6);
    for (const f of r.own.filter((x) => x.y1 < r.L.head.y + ls)) assert.ok(f.x0 >= r.panel.x0 - 1e-6 && f.x1 <= r.panel.x1 + 1e-6); assert.equal(numbers(r).length, 3);
  }
});

test('always Bull, Bear, Neutral, each with its own sign and colour; nothing moves when the numbers change, 2 or 97 or 100', () => {
  const of = (v, aspect) => { const r = render(model({ market: v }), aspect), signs = r.own.filter((f) => f.kind !== 'fillRect' && f.y1 - f.y0 < 0.26 * r.L.head.h && f.x1 - f.x0 < 0.26 * r.L.head.h).slice(0, 3); return { r, signs, rails: r.own.filter((f) => f.color === MARKET_COLORS.rail) }; };
  for (const aspect of SHAPES) {
    const base = of(V(31, 29, 40), aspect), rooms = base.rails.map((f, i) => [base.signs[i].x0, f.x1]); assert.equal(base.rails.length, 3); assert.deepEqual(numbers(base.r), ['31', '29', '40']);
    assert.deepEqual(base.signs.map((s) => [s.kind, s.n]), [['moveTo', 4], ['moveTo', 4], ['arc', 1]]); assert.deepEqual(base.signs.map((s) => s.color), [COLORS.bull, COLORS.bear, COLORS.muted]); assert.equal(new Set(base.rails.map((f) => (f.x1 - f.x0).toFixed(6))).size, 1);
    for (const v of [V(2, 0, 98), V(90, 1, 9), V(0, 0, 100), V(45, 45, 10), UNKNOWN]) {
      const x = of(v, aspect); assert.deepEqual([x.r.panel.x0, x.r.panel.x1], [base.r.panel.x0, base.r.panel.x1]); assert.deepEqual(x.rails.map((f) => [f.x0, f.x1]), base.rails.map((f) => [f.x0, f.x1]));
      numbers(x.r).forEach((str, i) => { const t = x.r.says.filter((q) => q.str !== '%')[i]; assert.ok(t.x0 >= rooms[i][0] - 0.12 * x.r.L.head.h && t.x1 <= rooms[i][1] + 0.12 * x.r.L.head.h, `${str} in its room`); });
    }
    const wide = of(V(17, 47, 36), aspect).r.says.filter((t) => t.str !== '%'); assert.equal(new Set(wide.map((t) => t.size)).size, 1, 'one size');
  }
});

test('the rail under a number is filled as far as the number says', () => {
  for (const v of [V(17, 47, 36), V(72, 0, 28), V(0, 0, 100)]) {
    const r = render(model({ market: v })), rails = r.own.filter((f) => f.color === MARKET_COLORS.rail), fills = r.own.filter((f) => f.kind === 'fillRect' && f.clip && rails.some((q) => Math.abs(q.x0 - f.x0) < 1e-6));
    assert.equal(fills.length, [v.bull, v.bear, v.neutral].filter((n) => n > 0).length); for (const f of fills) { const i = rails.findIndex((q) => Math.abs(q.x0 - f.x0) < 1e-6); assert.ok(Math.abs((100 * (f.x1 - f.x0)) / (rails[i].x1 - rails[i].x0) - [v.bull, v.bear, v.neutral][i]) < 1e-6); }
  }
});

test('the one that stands out has the lit room and white letters; in a fight none has; not known: dashes, empty rails and no %', () => {
  const rooms = (r) => r.own.filter((f) => f.y1 - f.y0 > 0.7 * r.L.head.h && f.y1 < r.L.head.y + r.L.head.h && f.x0 >= r.panel.x0 && f.x1 <= r.panel.x1), ink = (r) => r.says.filter((t) => t.str !== '%').map((t) => t.color);
  for (const [v, i] of [[V(72, 0, 28), 0], [V(17, 47, 36), 1], [V(9, 5, 86), 2]]) { const r = render(model({ market: v })), tone = [COLORS.bull, COLORS.bear, COLORS.muted]; assert.equal(rooms(r).length, 1); assert.deepEqual(ink(r), tone.map((c, k) => (k === i ? MARKET_COLORS.ink : c))); assert.equal(r.says.filter((t) => t.str === '%').length, 3); }
  const fight = render(model({ market: V(31, 29, 40) })); assert.equal(rooms(fight).length, 0); assert.deepEqual(ink(fight), [COLORS.bull, COLORS.bear, COLORS.muted]);
  const none = render(model({ market: UNKNOWN, state: 'sync' })); assert.deepEqual(none.says.map((t) => t.str), [NOT_KNOWN, NOT_KNOWN, NOT_KNOWN]); assert.equal(rooms(none).length, 0); assert.equal(none.own.filter((f) => f.kind === 'fillRect' && f.clip).length, 0); assert.equal(none.c.globalAlpha, 1);
  const waiting = render({ live: false, status: statusOf({ connection: 'connecting' }), rsi: null, flow: null, market: UNKNOWN }); assert.ok(waiting.panel, 'also before the first candle'); assert.ok(Math.abs(waiting.panel.x1 - none.panel.x1) < 1e-6, 'where it will stay');
});

test('less room: first the % goes, then the numbers get smaller; where there is really none, nothing is drawn', () => {
  const at = (char) => { const r = render(model({ market: V(17, 47, 36) }), 9 / 16, { char }); return r.panel ? { size: r.says[0].size / r.L.head.h, pct: r.says.some((t) => t.str === '%') } : null; }, seen = [0.5, 0.62, 0.7, 0.78, 0.86, 1.1].map(at);
  assert.deepEqual(seen.map((x) => x && [x.size > 0.73, x.pct]), [[true, true], [true, false], [true, false], [false, false], [false, false], null]); assert.ok(seen[3].size > seen[4].size && seen[4].size >= 0.32);
});

test('marketOf: whole numbers that make 100, or nothing at all', () => {
  assert.deepEqual(marketOf(V(17, 47, 36)), V(17, 47, 36)); for (const x of [null, undefined, {}, V(17, 47, 37), V(-1, 50, 51), { bull: 10.5, bear: 49.5, neutral: 40 }, { bull: '10', bear: 50, neutral: 40 }, V(NaN, 50, 50)]) assert.deepEqual(marketOf(x), UNKNOWN); assert.equal(marketOf({ ...V(50, 10, 40), lit: 'x' }).lit, null);
});

test('nothing on it tells to trade or promises anything', () => {
  for (const v of [V(90, 0, 10), V(0, 90, 10), V(4, 4, 92), UNKNOWN]) for (const t of render(model({ market: v })).says) assert.match(t.str, /^(\d{1,3}|%|--)$/);
});

/* The main trend's rim and a pullback's cut one: what is there now, never a call to enter. */
const W = (bull, bear, neutral, main, back = 0) => ({ ...V(bull, bear, neutral), main, back });
/** The panel's own calls: those that a picture without it does not have, after the panel itself. */
function after(r, m, aspect) { const { market, ...rest } = m, n = r.c.calls.length - render(rest, aspect).c.calls.length, at = r.c.calls.findIndex((x) => x[1] === MARKET_COLORS.panel); assert.ok(market); const from = r.c.calls.slice(0, at).findLastIndex(([k]) => k === 'beginPath'); return r.c.calls.slice(at + 1, from + n); }
/** The rims among them: { x0, x1, color, width, cut }. */
function rims(calls) {
  const out = []; let xs = [], cut = false;
  for (const [n, ...a] of calls) { if (n === 'beginPath') xs = []; else if (n === 'arcTo') xs.push(a[0], a[2]); else if (n === 'setLineDash') cut = a[0].length > 0; else if (n === 'stroke' && xs.length) out.push({ x0: Math.min(...xs), x1: Math.max(...xs), color: a[0], width: a[1], cut }); }
  assert.equal(cut, false, 'the next line is whole again'); return out.filter((q) => q.color !== MARKET_COLORS.edge);
}
const seen = (market, aspect, more = {}) => { const m = { ...model({ market }), ...more }, r = render(m, aspect), calls = after(r, m, aspect); return { r, calls, rims: rims(calls) }; };

test('without a main trend the panel is what it was, call for call; with one a thin rim around its side\'s number, whatever the numbers say', () => {
  for (const aspect of SHAPES) {
    const was = seen(V(17, 47, 36), aspect); assert.equal(was.rims.length, 0); for (const main of [0, undefined, null, 2, '1']) assert.deepEqual(render(model({ market: { ...V(17, 47, 36), main, back: 20 } }), aspect).c.calls, was.r.c.calls);
    for (const [main, i] of [[1, 0], [-1, 1]]) { const { r, rims: [rim, ...more] } = seen(W(17, 47, 36, main), aspect), cell = (r.panel.x1 - r.panel.x0) / 3; assert.equal(more.length, 0); assert.equal(rim.cut, false); assert.equal(Math.floor(((rim.x0 + rim.x1) / 2 - r.panel.x0) / cell), i); assert.ok(rim.x0 > r.panel.x0 && rim.x1 < r.panel.x1); }
  }
});

test('a pullback: a cut rim around Neutral, a hollow sign the way the price goes, and that way\'s colour on the end of the rail, as long as its points', () => {
  for (const aspect of SHAPES) for (const main of [1, -1]) {
    const v = main > 0 ? W(20, 15, 65, 1, 20) : W(15, 20, 65, -1, 20), { r, calls, rims: [side, cut, ...more] } = seen(v, aspect), way = main > 0 ? COLORS.bear : COLORS.bull, cell = (r.panel.x1 - r.panel.x0) / 3; assert.equal(more.length, 0); assert.deepEqual([side.cut, cut.cut], [false, true]); assert.equal(Math.floor(((cut.x0 + cut.x1) / 2 - r.panel.x0) / cell), 2);
    const rail = r.own.filter((f) => f.color === MARKET_COLORS.rail)[2], w = rail.x1 - rail.x0, end = r.own.filter((f) => f.kind === 'fillRect' && f.color === way && f.x0 > rail.x0); assert.equal(end.length, 1); assert.ok(Math.abs(end[0].x1 - rail.x0 - 0.65 * w) < 1e-6); assert.ok(Math.abs((end[0].x1 - end[0].x0) / w - 0.2) < 0.06);
    assert.equal(r.own.filter((f) => f.kind === 'arc' && f.y1 < r.panel.y1).length, 0, 'no full dot'); const i = calls.findIndex(([n, color], k) => n === 'stroke' && color === way && calls.slice(k - 5, k).filter(([m]) => m === 'lineTo').length === 2); assert.ok(i > 0, 'the hollow sign'); const [tip, foot] = [calls.slice(0, i).findLast(([n]) => n === 'moveTo')[2], calls.slice(0, i).findLast(([n]) => n === 'lineTo')[2]]; assert.equal(tip > foot, main > 0, 'down in a rise, up in a fall');
  }
  const quiet = render(model({ market: W(9, 1, 90, 1, 0) })); assert.equal(quiet.own.filter((f) => f.kind === 'arc' && f.y1 < quiet.panel.y1).length, 1, 'a quiet market keeps its dot'); assert.deepEqual(marketOf(W(9, 1, 90, -1, 95)), W(9, 1, 90, -1, 90)); assert.deepEqual(marketOf({ ...W(9, 1, 90, 1), back: NaN }), W(9, 1, 90, 1, 0));
});

test('neither looks like a call to enter: the same words in the same places, nothing filled for them, thinner and paler than a plate\'s own rim; a DIP and a DON\'T CHASE plate are drawn as ever', () => {
  const plates = [[{ side: 1, kind: 'dip', strong: false }, 'DIP', DIP_COLORS.up], [{ side: -1, kind: 'dip', strong: true }, 'STRONG DIP', DIP_COLORS.white], [{ side: 1, kind: 'chase', strong: false }, "DON'T CHASE", DIP_COLORS.no]];
  for (const aspect of SHAPES) for (const [x, title, edge] of plates) {
    const dip = { t: 0, late: false, ...x }, plain = seen(V(20, 15, 65), aspect, { dip }), now = seen(W(20, 15, 65, dip.side, 20), aspect, { dip }), rest = (q) => q.r.c.calls.slice(0, q.r.c.calls.findIndex((y) => y[1] === MARKET_COLORS.panel)), word = now.r.c.texts.find((t) => t.str === title);
    const letters = (q) => q.r.c.texts.map((t) => ({ ...t })); assert.deepEqual(letters(now), letters(plain)); assert.deepEqual(rest(now), rest(plain)); assert.ok(word, title);
    const rim = rest(now).filter(([n, color]) => n === 'stroke' && color === edge); assert.ok(rim.length > 0); assert.equal(now.rims.length, 2);
    for (const q of now.rims) { assert.match(q.color, /^rgba\(.*,0\.7\)$/); assert.ok(rim.some((s) => s[2] >= q.width), `${title} ${aspect}`); }
    assert.ok(word.size > 0.9 * now.r.says[0].size, `the plate's word is no smaller than the numbers: ${title} ${aspect}`);
  }
  for (const v of [W(90, 0, 10, 1), W(0, 30, 70, -1, 25), W(4, 4, 92, 1, 0)]) for (const t of render(model({ market: v })).says) assert.match(t.str, /^(\d{1,3}|%)$/);
});
