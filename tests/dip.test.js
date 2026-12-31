import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dipReading, DIP } from '../src/analyzers/dip.js';
import { DipFeed, DIP_LATE_MS } from '../src/data/dipFeed.js';
import { dipOf, DIP_COLORS } from '../src/ui/dipDraw.js';
import { drawPip, chartOf, smcOf, statusOf, volOf, COLORS } from '../src/ui/pipDraw.js';
import { pictureFrame } from '../src/ui/videoPip.js';
import { DipSound, Speaker, DIP_TONES, BREAKOUT_TONES, CONFIRMED_TONES } from '../src/ui/sound.js';
import { moments, DIP as MEASURED } from '../research/dip/rule.mjs';

/*
 * DIP and DON'T CHASE: the reading (src/analyzers/dip.js), its feed, its place on the picture and its sound. The reading is held against the
 * rule that was measured (research/dip/rule.mjs) on real BTCUSDT candles (mockups/trendlines/data/candles.json).
 */
const M5 = 300_000, M15 = 900_000, DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const [FIVE, FIFTEEN] = ['M5', 'M15'].map((tf) => DATA[tf].map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })));
const done = (list, ms, T, n = 999) => list.filter((b) => b.t + ms <= T).slice(-n);
const START = Math.max(FIVE[999].t, FIFTEEN[999].t), END = Math.min(FIVE.at(-1).t, FIFTEEN.at(-1).t);
const RULE = new Map([...moments(FIVE, FIFTEEN)].filter(([T, x]) => T > START && T < END && x.card >= 0)); // every moment of the days there
const says = (x) => (x ? { t: x.t, side: x.side, kind: x.kind, strong: x.strong } : null), wanted = (T) => { const x = RULE.get(T); return x ? { t: T, side: x.side, kind: x.kind, strong: x.kind === 'dip' && x.quarter } : null; };
const find = (f) => [...RULE].find(([, x]) => f(x))[0];
const STRONG = find((x) => x.kind === 'dip' && x.quarter), PLAIN = find((x) => x.kind === 'dip' && !x.quarter), CHASE = find((x) => x.kind === 'chase');
const setup = (T) => { const state = { M15: { candles: done(FIFTEEN, M15, T) } }; return { state, feed: new DipFeed({ structures: { state } }), m5: { history: done(FIVE, M5, T) } }; };

test('the app reads what was measured: the same moments on the 999 candles it keeps, and nothing in between', () => {
  assert.deepEqual({ ...DIP }, { ...MEASURED });
  assert.ok(RULE.size > 20);
  const at = [...RULE.keys()], quiet = FIVE.map((b) => b.t).filter((T, i) => i % 23 === 0 && T > START && T < END && !RULE.has(T));
  for (const T of [...at, ...quiet]) assert.deepEqual(says(dipReading(done(FIVE, M5, T), done(FIFTEEN, M15, T), T)), wanted(T), new Date(T).toISOString());
});

test('mirrored prices give the mirrored reading; candles that do not end at the moment, or too few, give none', () => {
  const flip = (list) => list.map((b) => ({ ...b, o: 2e5 - b.o, h: 2e5 - b.l, l: 2e5 - b.h, c: 2e5 - b.c }));
  for (const T of [STRONG, PLAIN, CHASE]) {
    const m5 = done(FIVE, M5, T), m15 = done(FIFTEEN, M15, T), x = dipReading(m5, m15, T);
    assert.deepEqual({ ...dipReading(flip(m5), flip(m15), T) }, { ...x, side: -x.side });
    assert.equal(dipReading(m5.slice(0, -1), m15, T), null); assert.equal(dipReading(m5, m15.slice(0, -1), T), null);
    assert.equal(dipReading(m5.slice(-DIP.back), m15, T), null); assert.equal(dipReading(m5, m15.slice(-3), T), null);
  }
  assert.equal(dipReading(null, null, STRONG), null); assert.equal(dipReading([], [], STRONG), null);
});

test('the feed: for the running candle only, the same all through it but for LATE after the first minute, and after a reload', () => {
  for (const T of [STRONG, PLAIN, CHASE]) {
    const { feed, m5 } = setup(T), first = feed.value({ now: T + 2_000, m5 });
    assert.deepEqual(first, { ...wanted(T), late: false });
    assert.deepEqual(feed.value({ now: T + DIP_LATE_MS - 1, m5 }), first);
    assert.deepEqual(feed.value({ now: T + DIP_LATE_MS, m5 }), { ...first, late: true });
    assert.deepEqual(setup(T).feed.value({ now: T + 200_000, m5 }), { ...first, late: true }, 'a page opened later');
    assert.equal(feed.value({ now: T + M5, m5 }), null, 'its candle is over and the next one has not come');
    assert.equal(feed.value({ now: T + 3_000, m5: null }), null); assert.equal(new DipFeed().value({ now: T + 3_000, m5 }), null); assert.equal(feed.value(), null);
  }
});

test('at a quarter of an hour it waits for the M15 candle that closed with it, then says it', () => {
  const { state, feed, m5 } = setup(STRONG), whole = state.M15.candles;
  state.M15.candles = whole.slice(0, -1);
  assert.equal(feed.value({ now: STRONG + 500, m5 }), null);
  state.M15.candles = whole;
  assert.deepEqual(feed.value({ now: STRONG + 2_500, m5 }), { ...wanted(STRONG), late: false });
});

/** A 2D context that records its calls, its texts and its plates. */
function recorder() {
  const calls = [], texts = [], stack = [], keys = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'globalAlpha'];
  const c = { font: '10px x', fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'middle', globalAlpha: 1, calls, texts, stack,
    size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; },
    fillText(s, x, y) { const w = this.measureText(s).width, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x, z = this.size(); texts.push({ str: String(s), x0, x1: x0 + w, y0: y - z / 2, y1: y + z / 2 }); calls.push(['fillText', s, x, y, this.fillStyle, this.font]); },
    createLinearGradient(...a) { calls.push(['gradient', ...a]); return { addColorStop() {} }; }, save() { stack.push(keys.map((k) => c[k])); }, restore() { stack.pop().forEach((v, i) => { c[keys[i]] = v; }); } };
  for (const n of ['beginPath', 'closePath', 'moveTo', 'lineTo', 'arcTo', 'rect', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'strokeText', 'fill', 'stroke', 'fillRect', 'strokeRect']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle, c.strokeStyle, c.lineWidth]); };
  return c;
}
const CANDLES = FIVE.slice(-61), SHAPES = [16 / 9, 2.39, 1.5, 1, 0.5625, 1 / 2.39];
const model = (dip) => ({ live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(CANDLES.slice(0, -1), CANDLES.at(-1), 'M5', [], 180, null), smc: smcOf(null), vol: volOf({ level: 2, trend: 0, burst: false }), level: null, trendlineRows: { M1: null, M15: null }, ...(dip === undefined ? {} : { dip }) });
const paint = (dip, aspect, more = {}) => { const f = pictureFrame(aspect, 2), c = recorder(), L = drawPip(c, model(dip), { ...f, radius: (28 * f.width) / 300, ...more }); assert.equal(c.stack.length, 0); return { c, L, f }; };
const WORDS = ['DIP', 'STRONG DIP', "DON'T CHASE", 'UP TREND', 'DOWN TREND', 'JUST RAN UP', 'JUST RAN DOWN', 'LOOK NOW', 'LATE'], X = (kind, side, strong = false, late = false) => ({ t: 0, kind, side, strong, late });
const words = (c) => c.texts.filter((t) => WORDS.includes(t.str)).map((t) => t.str), frames = (c) => c.calls.filter(([n]) => n === 'strokeRect');

test('with nothing to say the picture is what it always was, call for call; anything not whole is nothing', () => {
  for (const aspect of SHAPES) { const was = paint(undefined, aspect).c.calls; for (const none of [null, {}, X('dip', 0), X('other', 1)]) assert.deepEqual(paint(none, aspect).c.calls, was); }
  assert.equal(dipOf(undefined), null); assert.deepEqual(dipOf(X('chase', -1, true)), { side: -1, chase: true, strong: false, late: false });
});

test('its words at every shape, up and down, whole inside the candles\' area and clear of the words at the top left', () => {
  for (const aspect of SHAPES) for (const side of [1, -1]) {
    const trend = side > 0 ? 'UP TREND' : 'DOWN TREND', ran = side > 0 ? 'JUST RAN UP' : 'JUST RAN DOWN';
    for (const [x, want, lines] of [[X('dip', side), ['DIP', trend, 'LOOK NOW'], 1], [X('dip', side, true), ['STRONG DIP', trend, 'LOOK NOW'], 1], [X('dip', side, true, true), ['STRONG DIP', trend, 'LATE'], 0], [X('chase', side), ["DON'T CHASE", ran], 0]]) {
      const { c, L } = paint(x, aspect), mine = c.texts.filter((t) => WORDS.includes(t.str)), rest = c.texts.filter((t) => !WORDS.includes(t.str) && t.y0 < L.chart.y + L.chart.h), at = `${aspect.toFixed(2)} ${want} ${side}`;
      assert.deepEqual(words(c), want, at); assert.equal(frames(c).length, lines, at);
      for (const t of mine) {
        assert.ok(t.x0 > L.chart.x && t.x1 < L.chart.x + L.chart.w && t.y0 > L.chart.y && t.y1 < L.chart.y + L.chart.h, at);
        for (const o of rest) assert.ok(t.x1 <= o.x0 || o.x1 <= t.x0 || t.y1 <= o.y0 || o.y1 <= t.y0, `${at}: ${t.str} on ${o.str}`);
      }
      const mid = L.chart.y + L.chart.h / 2, top = x.kind === 'chase' ? side < 0 : side > 0; // away from the price
      if (aspect >= 1) assert.equal(mine[0].y0 < mid, top, at);
      assert.equal(c.calls.some(([n]) => n === 'gradient'), x.kind === 'chase', at);
    }
  }
});

/** A call as it is seen (a rect: its place and its fill; the other settings are only what was drawn before it). */
const seen = (x) => String(x[0] === 'rect' ? x.slice(0, 6) : x);
test('it moves nothing: every candle, line and word of the chart is where it was', () => {
  for (const aspect of SHAPES) {
    const was = new Set(paint(null, aspect).c.calls.map(seen));
    for (const x of [X('dip', 1, true), X('dip', -1), X('chase', 1)]) { const now = new Set(paint(x, aspect).c.calls.map(seen)); assert.ok([...was].filter((s) => /fillText|rect,/.test(s)).every((s) => now.has(s))); }
  }
});

test('on the dashboard it is of now: not over older candles scrolled back to', () => {
  const f = pictureFrame(16 / 9, 2), draw = (offset) => words(paint(X('dip', 1), 16 / 9, { ...f, view: { offset, slot: 20, price: null } }).c);
  assert.deepEqual(draw(0), ['DIP', 'UP TREND', 'LOOK NOW']); assert.deepEqual(draw(20), []);
});

test('the colours: a frame of the trend\'s side for a DIP, none of a side for DON\'T CHASE, and none is the candles\' own', () => {
  for (const v of [DIP_COLORS.up, DIP_COLORS.down, DIP_COLORS.no]) assert.ok(![COLORS.bull, COLORS.bear].includes(v));
  const used = (x) => paint(x, 1.5).c.calls.flat().filter((v) => v === DIP_COLORS.up || v === DIP_COLORS.down).length;
  assert.ok(used(X('dip', 1, true)) > 0); assert.equal(used(X('chase', 1)), 0); assert.equal(used(X('dip', 1, true, true)), 0);
});

/** A speaker that writes down what it is asked to play. */
const heard = () => { const list = []; return { list, play: (notes, wave) => { list.push([notes, wave]); return true; }, unlock() {} }; };
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('the sound: a DIP once, in its first minute, also after a reload; none for DON\'T CHASE; notes of its own', () => {
  const speaker = heard(), storage = memory(), sound = new DipSound({ speaker, storage }), at = (t, ...x) => ({ ...X(...x), t });
  assert.equal(sound.check(null), 0); assert.equal(sound.check(at(1, 'chase', 1)), 0); assert.equal(sound.check(at(1, 'dip', 1, false, true)), 0, 'late');
  assert.equal(sound.check(at(2, 'dip', 1)), 1); assert.equal(sound.check(at(2, 'dip', 1)), 0);
  assert.equal(new DipSound({ speaker, storage }).check(at(2, 'dip', 1)), 0, 'a reload');
  assert.equal(sound.check(at(3, 'dip', -1)), -1); assert.equal(sound.check(at(4, 'dip', 1, true)), 2); assert.equal(sound.check(at(5, 'dip', -1, true)), -2);
  assert.deepEqual(speaker.list, [1, -1, 2, -2].map((d) => [DIP_TONES[d], 'triangle']));
  const last = (d) => DIP_TONES[d].at(-1)[0]; assert.ok(last(1) > DIP_TONES[1][0][0] && last(-1) < DIP_TONES[-1][0][0]);
  for (const d of [1, -1]) { assert.equal(DIP_TONES[2 * d].length, DIP_TONES[d].length + 1); for (const T of [BREAKOUT_TONES, CONFIRMED_TONES]) assert.notDeepEqual(DIP_TONES[d], T[d]); }
});

test('the other sounds keep their wave: a sine unless another is asked for', () => {
  const waves = [], node = { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, frequency: { setValueAtTime() {} }, start() {}, stop() {} };
  const speaker = new Speaker({ doc: null, audio: () => ({ state: 'running', currentTime: 0, destination: {}, createGain: () => ({ ...node }), createOscillator: () => ({ ...node, set type(v) { waves.push(v); } }) }) });
  speaker.unlock(); speaker.play([[440, 0, 0.1]]); speaker.play([[440, 0, 0.1]], 'triangle');
  assert.deepEqual(waves, ['sine', 'triangle']);
});
