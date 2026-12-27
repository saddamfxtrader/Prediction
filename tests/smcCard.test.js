import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SmcCard, smcList, standing, LAYER_WORDS } from '../src/ui/smcCard.js';
import { CONDITIONS, LAYERS, FEATURES, featuresOf, smcAt } from '../src/analyzers/smcConfluence.js';
import { shownOf } from '../src/data/smcFeed.js';
import { MS } from '../src/analyzers/smcContext.js';
import { WAY_A, REVERSAL, market, windowOf, worldOf } from './smcMoves.js';

/* The whole list on the page (src/ui/smcCard.js; instructions, section 12): opened by a touch on SMC Confluence's part of the dashboard's chart, every layer with its why, every condition with its way, reason, weight and side, every feature. On a fake page. */
class Node {
  constructor(tag) { Object.assign(this, { tag, className: '', kids: [], events: {}, attrs: {}, style: {}, dataset: {}, hidden: false, scrollTop: 0, text: '' }); }
  append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; } addEventListener(type, fn) { (this.events[type] ??= []).push(fn); } setAttribute(k, v) { this.attrs[k] = v; } focus() { page.focused = this; }
  fire(type, e = {}) { for (const fn of this.events[type] ?? []) fn(e); }
  getBoundingClientRect() { return { left: 10, top: 100 }; }
  get textContent() { return this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); } set textContent(v) { this.kids = [String(v)]; }
  all(cls) { return [...(this.className.split(' ').includes(cls) ? [this] : []), ...this.kids.flatMap((k) => (typeof k === 'string' ? [] : k.all(cls)))]; }
}
const page = { focused: null }; let clock = 0; globalThis.document = { head: new Node('head'), createElement: (tag) => new Node(tag) }; Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
const answerOf = (L, T) => { const W = worldOf(L.eth ? windowOf(L, T) : L), a = smcAt(W, T); return { a, f: featuresOf(W, a.t - (a.t % MS.M5), a) }; }, HAND = [WAY_A(), REVERSAL()].map((L) => answerOf(L, L.m5.at(-1).t + MS.M5)), S = market(3), MADE = [40, 170].map((k) => answerOf(S, S.m5.at(-k).t));
/** The dashboard's chart round the list. L, view: a chart 800 x 600 whose candles begin at 100 and end at 500 (picture px, 2 a CSS px). */
const L = { line: 40, chart: { x: 0, y: 80, w: 800, h: 420 } }, V = { x0: 100, x1: 740, y0: 80, y1: 500 };
function board({ a, f }) { const el = new Node('section'), touch = new Node('div'), b = { el, touch, model: { smcSignal: a && shownOf(a) } }, asked = { answer: 0, features: 0 }, card = new SmcCard(b, { answer: () => { asked.answer++; return b.now?.a ?? a; }, features: () => { asked.features++; return b.now?.f ?? f; } }); b.smc = card; card.place(L, V, 0.5, b.model.smcSignal); return { b, card, el, touch, asked }; }

test('the list has every layer with its state and why, every condition once under its layer, and every feature', () => {
  for (const { a, f } of [...HAND, ...MADE]) {
    const root = new Node('div'); root.append(...smcList(a, f)); const text = root.textContent, boxes = root.all('smc-box'), lines = root.all('smc-line').map((n) => n.textContent);
    assert.equal(boxes.length, LAYERS.length); boxes.forEach((n, i) => { const l = a.layers[i]; assert.ok(n.textContent.includes(`${l.id} ${l.name}`) && n.textContent.includes(l.why) && n.textContent.includes(LAYER_WORDS[l.name]), l.name); assert.equal(n.all('smc-mark')[0].dataset.s, l.state); });
    for (const x of a.conditions) { const own = lines.filter((t) => new RegExp(`^[▲▼–]${x.id}\\. `).test(t)); assert.equal(own.length, 1, x.name); assert.ok(own[0].includes(x.name) && own[0].includes(x.why) && own[0].endsWith(standing(x, a.side)), own[0]); assert.ok(boxes[LAYERS.findIndex((l) => l.name === x.layer)].textContent.includes(own[0])); if (x.state === 'BULL') assert.ok(own[0].startsWith('▲')); if (x.state === 'BEAR') assert.ok(own[0].startsWith('▼')); }
    assert.equal(lines.length, CONDITIONS.length + FEATURES.length); for (const k of f) assert.ok(lines.some((t) => t.includes(k.name + k.why)), k.name);
    assert.ok(text.includes(`${a.passed}/${LAYERS.length} স্তর`) && text.includes(`${a.matched}/${a.total} শর্ত`), 'both counts'); assert.ok(text.includes(`SMC ${a.signal}`) && text.includes(`▲ ${a.bull}%`) && text.includes(`▼ ${a.bear}%`)); assert.match(text, /জেতার সম্ভাবনা নয়/); assert.doesNotMatch(text, /undefined|null|NaN|\[object/);
    if (a.signal !== 'NO TRADE') for (const p of [a.price, a.invalid, a.target]) assert.ok(text.includes(p.toLocaleString('en-US', { maximumFractionDigits: 0 })));
  }
  assert.ok(HAND.some(({ a }) => a.stage === 'NEW')); assert.deepEqual(Object.keys(LAYER_WORDS), LAYERS.map((l) => l.name));
});

test('for or against, half, shared, neutral, not known', () => {
  const x = { w: 8, d: 1, u: 1, state: 'BULL' }; assert.equal(standing(x, 1), 'পক্ষে · 8'); assert.equal(standing(x, -1), 'বিপক্ষে · 8'); assert.equal(standing({ ...x, u: 0.5 }, 1), 'পক্ষে · 8×½'); assert.equal(standing({ ...x, u: 0, state: 'SHARED' }, -1), 'বিপক্ষে, একই ঘটনা · 0'); assert.equal(standing({ ...x, state: 'NEUTRAL' }, 1), '– · 8'); assert.equal(standing({ ...x, state: 'MISSING' }, 1), 'জানা নেই');
});

test('nothing is worked out while the list is closed; a touch opens it, the cross and Escape close it, and it is new when the answer is', () => {
  const { b, card, el, asked } = board(HAND[0]), [strip, gap, panel] = el.kids; assert.equal(panel.hidden, true); assert.deepEqual([strip.hidden, gap.hidden], [false, false]); for (let k = 0; k < 20; k++) card.place(L, V, 0.5, b.model.smcSignal); assert.deepEqual(asked, { answer: 0, features: 0 });
  strip.fire('click'); assert.equal(panel.hidden, false); assert.deepEqual(asked, { answer: 1, features: 1 }); assert.equal(strip.attrs['aria-expanded'], 'true'); assert.equal(panel.all('smc-box').length, LAYERS.length); assert.equal(page.focused, panel);
  panel.scrollTop = 70; for (let k = 0; k < 20; k++) card.place(L, V, 0.5, b.model.smcSignal); assert.equal(asked.answer, 1, 'the same answer: the list stays as it is');
  b.now = MADE[0]; b.model.smcSignal = shownOf(MADE[0].a); card.place(L, V, 0.5, b.model.smcSignal); assert.equal(asked.answer, 2); assert.equal(panel.scrollTop, 70, 'and stays where it was scrolled to');
  card.place(L, V, 0.5, null); assert.match(panel.textContent, /জানা নেই/); assert.equal(panel.all('smc-box').length, 0); assert.deepEqual([strip.hidden, gap.hidden], [true, true], 'not live: nothing to touch, the open list says so');
  panel.kids[0].kids.at(-1).fire('click'); assert.equal(panel.hidden, true); assert.equal(panel.kids.length, 0); gap.fire('click'); assert.equal(panel.hidden, false); panel.fire('keydown', { key: 'a' }); assert.equal(panel.hidden, false); panel.fire('keydown', { key: 'Escape' }); assert.equal(panel.hidden, true);
});

test('where it is touched: left of the candles down at their end, the gap under them; high enough for a finger; nothing over the candles but a still, short tap at the plate', () => {
  const { b, card, el, touch } = board(HAND[0]), [strip, gap, panel] = el.kids, px = (n) => ['left', 'top', 'width', 'height'].map((k) => parseFloat(n.style[k])); assert.equal(b.model.smcSignal.stage, 'NEW');
  assert.deepEqual([px(strip)[0], px(strip)[2]], [0, 50]); assert.ok(px(strip)[3] >= 44 && px(strip)[1] < 250 && px(strip)[1] + px(strip)[3] > 250); assert.deepEqual(px(gap).slice(0, 3), [50, 250, 350]); assert.ok(px(gap)[3] >= 20);
  const tap = (x, y, { dx = 0, ms = 90 } = {}) => { touch.fire('pointerdown', { clientX: x, clientY: y }); clock += ms; touch.fire('click', { clientX: x + dx, clientY: y }); const was = !panel.hidden; card.toggle(false); return was; };
  assert.equal(tap(10 + 60, 100 + 245), true, 'on the plate'); assert.equal(tap(10 + 60, 100 + 245, { dx: 30 }), false, 'dragged'); assert.equal(tap(10 + 60, 100 + 245, { ms: 700 }), false, 'held'); assert.equal(tap(10 + 60, 100 + 120), false, 'higher up'); assert.equal(tap(10 + 300, 100 + 245), false, 'right of it');
});

test('without a page part (the floating window, a test) nothing happens; the chart board only tells where it was drawn', () => {
  const card = new SmcCard(null); card.place(L, V, 0.5, null); card.toggle(true); assert.equal(card.open, false);
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), main = file('src/main.js'); assert.equal((file('src/ui/chartBoard.js').match(/smc\?\.place/g) ?? []).length, 1); assert.match(main, /board\.smc = new SmcCard\(board, \{ answer: \(\) => smcFeed\.explain\(\), features: \(\) => smcFeed\.features\(\) \}\)/); assert.doesNotMatch(file('src/ui/floatingWindow.js') + file('src/ui/videoPip.js') + file('src/ui/pipDraw.js'), /new SmcCard|from '.*smcCard/);
});
