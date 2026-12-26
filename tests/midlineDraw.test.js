import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPip, COLORS, STATUS, chartOf, smcOf } from '../src/ui/pipDraw.js';
import { midlineOf, MIDLINE_COLORS, NOT_KNOWN } from '../src/ui/midlineDraw.js';
import { VOTERS } from '../src/analyzers/midline.js';
import { pictureSize } from '../src/ui/videoPip.js';

/*
 * The Midline engine's two cards on the chart's top line (src/ui/midlineDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call, at
 * every picture shape and on the dashboard. Without the model's `midline` key the picture is what it always was, call for call.
 */
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
function recorder(char = 0.62) {
  const calls = [], texts = [], fills = [], stack = []; let path = [], clip = null, font = '10px sans-serif'; // (its name tells the letters' width too: pipDraw.js keeps the widths by font)
  const c = { get font() { return `${font} m${char}`; }, set font(f) { font = String(f).replace(/ m[\d.]+$/, ''); }, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, calls, texts, fills, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(font)[1]); }, measureText(s) { return { width: [...String(s)].reduce((q, ch) => q + (/[:.I]/.test(ch) ? 0.3 : char), 0) * this.size() }; },
    fillText(s, x, y) { const w = this.measureText(s).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; texts.push({ str: String(s), x0, x1: x0 + w, y, size: this.size(), color: this.fillStyle, alpha: this.globalAlpha }); calls.push(['fillText', String(s), x, y, font, this.fillStyle, this.textAlign, this.textBaseline, this.globalAlpha]); } };
  c.save = () => { stack.push([...STATE.map((k) => c[k]), clip]); calls.push(['save']); }; c.restore = () => { const s = stack.pop(); STATE.forEach((k, i) => { c[k] = s[i]; }); clip = s.at(-1); calls.push(['restore']); }; c.beginPath = () => { path = []; calls.push(['beginPath']); };
  for (const n of ['moveTo', 'lineTo', 'arcTo', 'rect', 'arc', 'closePath']) c[n] = (...a) => { path.push([n, ...a]); calls.push([n, ...a]); };
  const box = () => { const p = path.flatMap(([n, x, y, a, b]) => (n === 'arc' ? [[x - a, y - a], [x + a, y + a]] : n === 'arcTo' ? [[x, y], [a, b]] : n === 'rect' ? [[x, y], [x + a, y + b]] : n === 'closePath' ? [] : [[x, y]])); return { x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])), kind: path[0]?.[0] }; };
  c.clip = () => { clip = box(); calls.push(['clip']); }; c.fill = () => { fills.push({ ...box(), color: c.fillStyle, alpha: c.globalAlpha }); calls.push(['fill', c.fillStyle, c.globalAlpha]); }; c.stroke = () => { calls.push(['stroke', c.strokeStyle, c.lineWidth, c.globalAlpha]); };
  c.fillRect = (x, y, w, h) => { fills.push({ x0: x, x1: x + w, y0: y, y1: y + h, kind: 'fillRect', color: c.fillStyle, alpha: c.globalAlpha, clip }); calls.push(['fillRect', x, y, w, h, c.fillStyle, c.globalAlpha]); }; c.createLinearGradient = (...a) => { calls.push(['gradient', ...a]); return { addColorStop() {} }; };
  for (const n of ['setTransform', 'strokeText', 'strokeRect', 'setLineDash']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const M5 = 300_000, C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; });
const UNKNOWN = { buy: null, sell: null }, MARKET = { bull: 17, bear: 47, neutral: 36, lit: 'bear' }, SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39], VIEWS = [...SHAPES.map((a) => [a]), [1, { offset: 0 }], [1, { offset: 30, slot: 14 }]];
const model = ({ midline, state = 'live', left = 288, board = false, empty = false, market = MARKET } = {}) => ({ live: state === 'live', status: state, ...(empty ? {} : { chart: chartOf(board ? C.slice(0, -1) : C.slice(-61, -1), C.at(-1), 'M5', [], left, null) }), smc: smcOf(null), rsi: null, flow: null, ...(market ? { market } : {}), ...(midline === undefined ? {} : { midline }) });
/** The picture, and what the cards alone added to it: own (their calls, one piece), cards (the two plates), words, rails … */
function render(m, aspect = 16 / 9, { view, char } = {}) {
  const { width, height } = view ? { width: 1040, height: 1654 } : pictureSize(aspect), opts = { width, height, radius: 60, base: height, view }, c = recorder(char), L = drawPip(c, m, opts), plain = recorder(char), { midline, ...rest } = m; drawPip(plain, rest, opts);
  assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), `${n} got ${x}`);
  let at = 0; while (at < plain.calls.length && JSON.stringify(plain.calls[at]) === JSON.stringify(c.calls[at])) at++; const more = c.calls.length - plain.calls.length; assert.deepEqual(c.calls.toSpliced(at, more), plain.calls, 'every other call is the same, in the same order');
  const fresh = (list, was, key) => { const seen = new Map(); for (const x of was) { const k = JSON.stringify(x); seen.set(k, (seen.get(k) ?? 0) + 1); } return list.filter((x) => { const k = JSON.stringify(x), n = seen.get(k) ?? 0; if (n) seen.set(k, n - 1); return !n; }); };
  const fills = fresh(c.fills, plain.fills), texts = fresh(c.texts, plain.texts), cards = fills.filter((f) => f.kind !== 'fillRect' && f.y1 - f.y0 > 0.8 * L.head.h), badge = c.texts.find((t) => Object.values(STATUS).some((s) => s.word === t.str)), label = c.texts.find((t) => t.str === 'M5');
  return { c, L, more, fills, texts, cards, badge, label, ls: L.head.h, pill: badge && plain.fills.find((f) => f.kind !== 'fillRect' && f.x0 < badge.x0 && f.x1 > badge.x1 && f.y1 - f.y0 < L.head.h && f.x1 - f.x0 < 7 * L.head.h && f.y0 < L.head.y + L.head.h), numbers: texts.filter((t) => /^(\d+|--)$/.test(t.str)), words: texts.filter((t) => /^(BUY|SELL)$/.test(t.str)), notches: fills.filter((f) => f.color === MIDLINE_COLORS.notch), dots: fills.filter((f) => f.color === MIDLINE_COLORS.dots), rails: fills.filter((f) => f.kind === 'fillRect' && f.clip) };
}

test('without the key the picture is what it always was; with it the same calls and the cards\' alone in one piece: every shape, state, with and without candles', () => {
  for (const [aspect, view] of VIEWS) for (const state of Object.keys(STATUS)) for (const o of [{}, { left: null }, { empty: true }, { market: null }]) { const m = { state, board: Boolean(view), ...o, midline: state === 'live' ? { buy: 11, sell: 14 } : UNKNOWN }; render(model(m), aspect, { view }); render(model({ ...m, midline: undefined }), aspect, { view }); }
  assert.ok(render(model({ midline: { buy: 11, sell: 14 } })).more > 40); assert.equal(render(model()).more, 0);
});

test('their place: right before the badge, BUY then SELL, inside the top line; they touch neither the label nor the badge, with any phone\'s letters', () => {
  let drawn = 0, all = 0;
  for (const char of [0.52, 0.58, 0.64]) for (const [aspect, view] of VIEWS) for (const state of Object.keys(STATUS)) for (const empty of [false, true]) {
    const r = render(model({ state, empty, board: Boolean(view), midline: state === 'live' ? { buy: 22, sell: 4 } : UNKNOWN }), aspect, { view, char }); all++; if (!r.cards.length) { assert.equal(r.more, 0); continue; } drawn++; const [a, b] = r.cards; assert.equal(r.cards.length, 2);
    assert.ok(a.x0 >= r.label.x1 + 0.27 * r.ls, `the label: ${aspect} ${state} ${char}`); assert.ok(r.pill, 'the badge'); assert.ok(b.x1 <= r.pill.x0 - 0.27 * r.ls && b.x1 >= r.pill.x0 - 0.29 * r.ls, 'right before the badge'); assert.ok(a.x1 < b.x0); assert.ok(Math.abs((a.x1 - a.x0) - (b.x1 - b.x0)) < 1e-6);
    for (const f of [...r.fills, ...r.texts.map((t) => ({ ...t, y0: t.y, y1: t.y }))]) { assert.ok(f.y0 >= r.L.head.y - 1e-6 && f.y1 <= r.L.head.y + r.ls + 1e-6); assert.ok((f.x0 >= a.x0 - 1e-6 && f.x1 <= a.x1 + 1e-6) || (f.x0 >= b.x0 - 1e-6 && f.x1 <= b.x1 + 1e-6), 'inside its own card'); }
    for (const w of r.words) for (const n of r.numbers) assert.ok(w.x1 < n.x0 || w.x0 > n.x1, 'the word and the number apart');
  }
  assert.ok(drawn > 0.85 * all, `${drawn} of ${all}`); for (const char of [0.52, 0.58]) for (const aspect of [16 / 9, 1.2, 9 / 16]) assert.equal(render(model({ midline: { buy: 1, sell: 2 } }), aspect, { char }).cards.length, 2);
});

test('nothing moves: the same cards and numbers in the same places whatever they say; the same size whatever the badge says', () => {
  for (const [aspect, view] of VIEWS) {
    const of = (midline, state = 'live') => render(model({ midline, state, board: Boolean(view) }), aspect, { view }), base = of({ buy: 12, sell: 18 }); if (!base.cards.length) continue;
    for (const v of [{ buy: 24, sell: 2 }, { buy: 11, sell: 11 }, { buy: 0, sell: 26 }, { buy: 1, sell: 0 }]) { const r = of(v); assert.deepEqual(r.cards.map((f) => [f.x0, f.x1]), base.cards.map((f) => [f.x0, f.x1])); assert.deepEqual(r.numbers.map((t) => t.str), [String(v.buy), String(v.sell)]); r.numbers.forEach((t, i) => { assert.equal(t.size, base.numbers[i].size); assert.ok(Math.abs(t.x1 - base.numbers[i].x1) < 1e-6); assert.equal(t.y, base.numbers[i].y); }); }
    for (const state of Object.keys(STATUS)) { const r = of(UNKNOWN, state); assert.ok(Math.abs((r.cards[0].x1 - r.cards[0].x0) - (base.cards[0].x1 - base.cards[0].x0)) < 1e-6); assert.equal(r.numbers[0].size, base.numbers[0].size); }
  }
});

test('the bigger number\'s card is lit, by one vote as by twenty; equal: neither', () => {
  for (const [v, lit] of [[{ buy: 17, sell: 6 }, 0], [{ buy: 12, sell: 13 }, 1], [{ buy: 1, sell: 25 }, 1], [{ buy: 11, sell: 11 }, -1]]) {
    const r = render(model({ midline: v })); assert.deepEqual(r.cards.map((f) => f.color !== MIDLINE_COLORS.plate), [0, 1].map((i) => i === lit)); assert.deepEqual(r.numbers.map((t) => t.color), [0, 1].map((i) => (i === lit ? MIDLINE_COLORS.ink : MIDLINE_COLORS.quiet))); assert.deepEqual(r.words.map((t) => [t.str, t.color]), [['BUY', lit === 0 ? MIDLINE_COLORS.ink : COLORS.bull], ['SELL', lit === 1 ? MIDLINE_COLORS.ink : COLORS.bear]]);
  }
});

test('the rail: as long as the 26 that can vote, filled with that side\'s votes, solid as far as they are known; the notch is their middle and the lit side alone is past it', () => {
  for (const v of [{ buy: 17, sell: 6 }, { buy: 10, sell: 14 }, { buy: 4, sell: 7 }, { buy: 13, sell: 13 }, { buy: 20, sell: 0 }]) {
    const r = render(model({ midline: v })), known = v.buy + v.sell; assert.equal(r.notches.length, 2);
    r.cards.forEach((card, i) => { const n = [v.buy, v.sell][i], own = r.rails.filter((f) => f.x0 >= card.x0 && f.x1 <= card.x1), long = card.x1 - card.x0 - 2 * 0.17 * r.ls, [solid, fill] = own, notch = r.notches[i], middle = (notch.x0 + notch.x1) / 2; assert.equal(own.length, n ? 2 : 1); assert.ok(Math.abs((solid.x1 - solid.x0) / long - known / VOTERS) < 1e-6); assert.ok(Math.abs(middle - (solid.x0 + solid.x1) / 2) < 1e-6);
      if (n) { assert.ok(Math.abs((fill.x1 - fill.x0) / long - n / VOTERS) < 1e-6); assert.equal(fill.x1 > middle + 1e-6, n > known - n); } });
    assert.equal(r.dots.length > 0, known < VOTERS); for (const d of r.dots) for (const f of r.rails) assert.ok(d.x0 > f.x1 || d.x1 < f.x0, 'a dot is never on the solid part');
  }
});

test('not known: two dashes and dots alone, at full brightness; anything that is not a count of the 26 is not known', () => {
  for (const state of Object.keys(STATUS)) { const r = render(model({ state, midline: UNKNOWN })); assert.deepEqual(r.numbers.map((t) => t.str), [NOT_KNOWN, NOT_KNOWN]); assert.ok(r.cards.every((f) => f.color === MIDLINE_COLORS.plate)); assert.equal(r.rails.length + r.notches.length, 0); assert.equal(r.dots.length, 24); for (const x of [...r.fills, ...r.texts]) assert.equal(x.alpha, 1); assert.equal(r.c.globalAlpha, 1); }
  assert.equal(VOTERS, 26); assert.deepEqual(midlineOf({ buy: 13, sell: 13, more: 1 }), { buy: 13, sell: 13 }); assert.deepEqual(midlineOf({ buy: 0, sell: 1 }), { buy: 0, sell: 1 }); for (const x of [null, undefined, {}, { buy: 0, sell: 0 }, { buy: 14, sell: 13 }, { buy: -1, sell: 3 }, { buy: 1.5, sell: 3 }, { buy: '4', sell: 3 }, { buy: NaN, sell: 3 }, { buy: 4 }]) assert.deepEqual(midlineOf(x), UNKNOWN);
});

test('less room: everything a little smaller, then the words go and the signs stay, then the numbers get smaller; where there is really none, nothing', () => {
  const at = (char) => { const r = render(model({ midline: { buy: 11, sell: 14 } }), 9 / 16, { char }); return r.cards.length ? [r.words.length, r.numbers[0].size / r.ls] : null; }, seen = [0.5, 0.62, 0.7, 0.95, 1.1, 1.4].map(at);
  assert.deepEqual(seen.map((x) => x && x[0]), [2, 2, 0, 0, 0, null]); assert.ok(seen[1][1] < seen[0][1]); const sizes = seen.filter(Boolean).filter((x) => !x[0]).map((x) => x[1]); assert.deepEqual(sizes, sizes.toSorted((a, b) => b - a)); assert.ok(sizes.every((s) => s >= 0.355 && s <= 0.71));
  const r = render(model({ midline: { buy: 11, sell: 14 } }), 9 / 16, { char: 0.7 }), signs = r.fills.filter((f) => f.kind === 'moveTo' && f.y1 - f.y0 < 0.4 * r.ls); assert.deepEqual(signs.map((f) => f.color), [COLORS.bull, MIDLINE_COLORS.ink]);
});

test('a count, never a percent or a promise: nothing on them but BUY, SELL, the numbers or the dashes', () => {
  for (const [aspect, view] of VIEWS) for (const v of [{ buy: 23, sell: 2 }, { buy: 9, sell: 15 }, UNKNOWN]) for (const t of render(model({ midline: v, board: Boolean(view) }), aspect, { view }).texts) assert.match(t.str, /^(BUY|SELL|\d{1,2}|--)$/);
});
