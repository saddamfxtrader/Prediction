import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as SC from './patternScenes.js';
import { PATTERN_NAMES, NAME_SIZE, patternNameOf, patternNames } from '../src/ui/patternName.js';
import { doublesOf, doubleSpots, DB_COLORS } from '../src/ui/doubleDraw.js';
import { patternsOf, patternSpots } from '../src/ui/patternDraw.js';
import { engulfOf, frameSpots, EG_COLORS } from '../src/ui/engulfDraw.js';
import { drawPip, chartOf, smcOf, statusOf, volOf } from '../src/ui/pipDraw.js';
import { pictureSize } from '../src/ui/videoPip.js';
import { PatternFeed } from '../src/data/patternFeed.js';
import { doubleHistory, doubleReading } from '../src/analyzers/doubles.js';
import { hsHistory } from '../src/analyzers/headShoulders.js';
import { flagHistory } from '../src/analyzers/flags.js';
import { tripleHistory, tripleReading } from '../src/analyzers/triples.js';
import { triangleHistory, triangleReading } from '../src/analyzers/triangles.js';
import { pennantHistory, pennantReading } from '../src/analyzers/pennants.js';
import { engulfHistory } from '../src/analyzers/engulfing.js';
import { candleHistory, candleReading } from '../src/analyzers/candlePatterns.js';

/*
 * The patterns' names on the M5 chart (src/ui/patternName.js): what each is called, that a name stands right at its own pattern, never on another word and never
 * out of the candles' area, that no other word moves for it, and that it does not jump with the running candle.
 */

const ALL = Object.values(PATTERN_NAMES).flatMap((N) => Object.values(N)), NAMES = new Set(ALL);
/** A canvas that keeps what is written: { str, x0, x1, y0, y1, size, color }. */
function canvas() {
  const texts = [], own = {
    font: '10px x', textAlign: 'left', fillStyle: '', texts, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); },
    measureText(s) { return { width: String(s).length * 0.6 * this.size() }; },
    fillText(s, x, y) {
      const size = this.size(), w = String(s).length * 0.6 * size, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
      texts.push({ str: String(s), x0, x1: x0 + w, y0: y - size / 2, y1: y + size / 2, size, color: this.fillStyle });
    },
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(own, { get: (t, k) => (k in t ? t[k] : (t[k] = () => {})), set: (t, k, v) => { t[k] = v; return true; } });
}
const over = (a, b, m = 0) => a.x0 < b.x1 - m && a.x1 > b.x0 + m && a.y0 < b.y1 - m && a.y1 > b.y0 + m;
const measure = (c, str, size) => str.length * 0.6 * size;
const LINE = 60, AREA = { x: 0, y: 0, w: 1200, h: 600 };
/** The names written for pats: { word, x0, x1, y0, y1, color }. */
function write(pats, o = {}) {
  const out = [], G = { area: AREA, line: LINE, taken: [], text: (c, str, x, y, size, color) => out.push({ str, x, y, size, color }), measure, ...o };
  const boxes = patternNames(null, pats, G);
  assert.deepEqual(boxes.map((b) => b.word), out.map((t) => t.str));
  return boxes.map((b, i) => { assert.ok(Math.abs(b.x0 - out[i].x) < 1e-9 && Math.abs((b.y0 + b.y1) / 2 - out[i].y) < 1e-9); return { ...b, color: out[i].color, size: out[i].size }; });
}
const spot = (o = {}) => ({ x: 600, y: 300, h: 0, v: -1, cost: 0, ...o });
const pat = (spots, o = {}) => ({ kind: 'pin', s: 1, tone: '#dfe7f5', spots, ...o });

test('every pattern has a short name of its own: a top and a bottom, a bull and a bear, each form of a triangle', () => {
  assert.deepEqual(Object.keys(PATTERN_NAMES).sort(), ['dbl', 'eng', 'flag', 'hs', 'in', 'pen', 'pin', 'star', 'tpl', 'tri']);
  assert.equal(NAMES.size, ALL.length - 1, 'all different (an inside bar\'s is the same on both sides)');
  for (const N of ALL) assert.ok(N.length <= 15 && N === N.toUpperCase() && !/BUY|SELL|LONG|SHORT/.test(N), N);
  const of = (kind, s, form) => patternNameOf({ kind, s, form });
  assert.deepEqual([of('dbl', 1), of('dbl', -1), of('hs', 1), of('hs', -1), of('tpl', 1), of('tpl', -1)], ['DOUBLE TOP', 'DOUBLE BOTTOM', 'H&S', 'INV H&S', 'TRIPLE TOP', 'TRIPLE BOTTOM']);
  assert.deepEqual([of('flag', 1), of('flag', -1), of('pen', 1), of('pen', -1), of('eng', 1), of('eng', -1)], ['BULL FLAG', 'BEAR FLAG', 'BULL PENNANT', 'BEAR PENNANT', 'BULL ENGULF', 'BEAR ENGULF']);
  assert.deepEqual([of('pin', 1), of('pin', -1), of('star', 1), of('star', -1), of('in', 0), of('in', 1)], ['HAMMER', 'SHOOTING STAR', 'MORNING STAR', 'EVENING STAR', 'INSIDE BAR', 'INSIDE BAR']);
  assert.deepEqual(['asc', 'desc', 'sym', 'rise', 'fall'].map((f) => of('tri', 0, f)), ['ASC TRIANGLE', 'DESC TRIANGLE', 'SYM TRIANGLE', 'RISING WEDGE', 'FALLING WEDGE']);
  assert.deepEqual([of('cup', 1), of('tri', 1, 'odd'), of('tri', 1)], [null, null, null]);
});

test('where a name stands: over, under, left or right of its place, a hair away; very small letters in the pattern\'s own colour', () => {
  const size = NAME_SIZE * LINE, w = 6 * 0.6 * size, one = (s) => write([pat([spot(s)])])[0];
  const up = one({}), down = one({ v: 1 }), left = one({ h: -1, v: 1 }), right = one({ h: 1, v: 0 });
  assert.ok(NAME_SIZE <= 0.3, 'no larger than the smallest CHoCH / BOS word');
  assert.deepEqual([up.word, up.color, up.size], ['HAMMER', '#dfe7f5', size]);
  assert.ok(up.y1 < 300 && up.y1 > 300 - 0.15 * LINE && Math.abs(up.x0 + w / 2 - 600) < 1e-9);
  assert.ok(down.y0 > 300 && down.y0 < 300 + 0.15 * LINE);
  assert.ok(left.x1 < 600 && left.x1 > 600 - 0.15 * LINE && left.y0 === 300);
  assert.ok(right.x0 > 600 && right.x0 < 600 + 0.15 * LINE && Math.abs((right.y0 + right.y1) / 2 - 300) < 1e-9);
  // on a slanted edge: clear of it over the name's whole width
  const edge = (x) => 300 + 0.5 * (x - 600), slant = one({ edge });
  assert.ok(slant.y1 < edge(slant.x0), 'over a falling line it is over its higher end');
  assert.ok(write([pat([spot({ edge, v: 1 })])])[0].y0 > edge(one({ edge, v: 1 }).x1));
});

test('of its places the clearest: not on candles, lines or another pattern\'s frame; never on what is taken; none when all are; never out of the area', () => {
  const two = [spot({ x: 300 }), spot({ x: 900, cost: 0.2 })], at = (o, pats = [pat(two)]) => { const b = write(pats, o)[0]; return b ? (b.x0 + b.x1) / 2 : null; };
  const near = (x) => ({ x0: x - 40, x1: x + 40, y0: 250, y1: 310 });
  assert.equal(at({}), 300);
  assert.equal(at({ candles: [near(300)] }), 900);
  assert.equal(at({ candles: [near(300), near(900)] }), 300, 'candles behind both: the better place');
  assert.equal(at({ lines: [{ x0: 200, y0: 290, x1: 400, y1: 290 }] }), 900);
  assert.equal(at({}, [pat(two), pat([], { box: near(300) })]), 900);
  assert.equal(at({}, [pat(two), pat([], { own: [{ x0: 200, y0: 290, x1: 400, y1: 290 }] })]), 900);
  assert.equal(at({}, [pat(two, { box: near(300) })]), 300, 'its own frame is no other pattern\'s');
  assert.equal(at({ taken: [near(300)] }), 900);
  assert.equal(at({ taken: [near(300), near(900)] }), null, 'no name rather than one on a word');
  assert.equal(at({ taken: [near(300)], candles: [near(900)] }), 900, 'a word is never covered, a candle may be');
  // two names keep clear of each other
  const both = write([pat(two), pat(two, { kind: 'star' })]);
  assert.deepEqual(both.map((b) => [b.word, (b.x0 + b.x1) / 2]), [['HAMMER', 300], ['MORNING STAR', 900]]);
  // the area's edges: one centred on its place is moved in, one beside its pattern a little up or down; else it is not written
  const [side] = write([pat([spot({ x: 5 })])]);
  assert.ok(side.x0 === 0);
  assert.equal(write([pat([spot({ y: 5 })])]).length, 0, 'no room over it');
  assert.ok(write([pat([spot({ y: -6, h: -1, v: 1 })])])[0].y0 === 0, 'at the top edge: moved in');
  assert.equal(write([pat([spot({ y: -40, h: -1, v: 1 })])]).length, 0, 'its pattern is not there');
  assert.equal(write([pat([spot({ x: 10, h: -1 })])]).length, 0);
  assert.equal(write([pat([spot({ x: -5 })])]).length, 0);
  assert.equal(write([pat([spot({ room: 20 })])]).length, 0, 'not in a gap narrower than itself');
  assert.equal(write([null, pat([spot({ x: NaN })]), pat(two, { kind: 'odd' })]).length, 0);
});

/** The chart of candles C (the running one last) as pipDraw gives it to the drawings. */
function chart(C, running, W = 1200, H = 600) {
  const list = [...C.slice(-59), running], slot = W / 60, hi = Math.max(...list.map((b) => b.h)) + 20, lo = Math.min(...list.map((b) => b.l)) - 20;
  return { list, running: true, midOf: (i) => W - (list.length - 1 - i) * slot - slot / 2, py: (p) => ((hi - p) / (hi - lo)) * H, area: { x: 0, y: 0, w: W, h: H }, right: W, slot, line: LINE, left: 100 };
}
const runOf = (C) => ({ t: C.at(-1).t + SC.M5, o: C.at(-1).c, h: C.at(-1).c + 2, l: C.at(-1).c - 2, c: C.at(-1).c + 1 });
/** px from a box to a segment (sampled). */
const away = (b, s) => { let d = Infinity; for (let k = 0; k <= 200; k++) { const x = s.x0 + ((s.x1 - s.x0) * k) / 200, y = s.y0 + ((s.y1 - s.y0) * k) / 200; d = Math.min(d, Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1))); } return d; };
const ring = (b) => [[b.x0, b.y0, b.x1, b.y0], [b.x1, b.y0, b.x1, b.y1], [b.x0, b.y1, b.x1, b.y1], [b.x0, b.y0, b.x0, b.y1]].map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1 }));

test('a triangle or wedge of every form, a pennant, a triple top and their mirrors: the name is there, touching distance from the pattern\'s own lines, champagne while alive, grey once void or failed', () => {
  const read = { tri: (C, r) => triangleReading(triangleHistory(C), r), pen: (C, r) => pennantReading(pennantHistory(C), r), tpl: (C, r) => tripleReading(tripleHistory(C), r) };
  const scenes = [...['asc', 'desc', 'sym', 'rise', 'fall'].map((f) => ['tri', SC.triangle(f, 1000)]), ['pen', SC.pennant(1000)], ['tpl', SC.triple(1000)]];
  const back = { asc: 'desc', desc: 'asc', sym: 'sym', rise: 'fall', fall: 'rise' };
  for (const [kind, C0] of scenes) {
    const names = [];
    for (const C of [C0, SC.flip(C0)]) {
      const r = runOf(C), R = patternsOf(read[kind](C, r)), G = chart(C, r), P = patternSpots(R, G);
      assert.ok(R.pat, kind);
      const [b] = write([P], { area: G.area, candles: G.list.map((x, i) => ({ x0: G.midOf(i) - 9, x1: G.midOf(i) + 9, y0: G.py(x.h), y1: G.py(x.l) })) });
      assert.ok(b, `${kind} ${R.pat.form}: named`);
      assert.equal(b.color, DB_COLORS.line);
      assert.ok(Math.min(...P.own.map((s) => away(b, s))) < 0.4 * LINE, `${b.word}: at its own line`);
      names.push([R.pat.form, b.word]);
      const grey = patternSpots({ ...R, pat: { ...R.pat, st: 'void', end: 0 } }, G);
      assert.equal(grey.tone, DB_COLORS.dim);
      assert.match(patternSpots({ ...R, pat: { ...R.pat, st: 'done', end: 0 } }, G).tone, /^rgba\(238,221,136,0\.75\)$/, 'faded once done');
    }
    if (kind === 'tri') assert.equal(names[1][0], back[names[0][0]]);
    assert.ok(kind === 'tri' && names[0][0] === 'sym' ? names[0][1] === names[1][1] : names[0][1] !== names[1][1], names.join());
  }
});

test('a name\'s place is of the candles drawn: none for the reading of other candles, or a frame whose candles are not all there', () => {
  const C = SC.triple(1000), r = runOf(C), G = chart(C, r), T = tripleReading(tripleHistory(C), r);
  assert.equal(patternSpots(patternsOf({ ...T, t: T.t - SC.M5 }), G), null);
  assert.equal(patternSpots(patternsOf({ ...T, pat: null }), G), null);
  const d = { t: C.at(-1).t, a: 20, pat: { id: 'D', s: 1, st: 'armed', why: null, f: 30, p1: 24, tr: 18, p2: 12, ci: null, end: null, p1p: 1080, trp: 1010, p2p: 1080, tp: null, live: null } };
  assert.equal(doubleSpots(doublesOf(d), G).kind, 'dbl');
  assert.equal(doubleSpots(doublesOf({ ...d, t: 5 }), G), null);
  const f = (at, k = 'star') => engulfOf({ t: C.at(-1).t, a: 20, pat: { kind: k, id: 'S', s: -1, st: 'fresh', at, end: null, hi: 1080, lo: 1020 } });
  assert.ok(frameSpots(f(56), G) && !frameSpots(f(57), G), 'three candles');
  assert.ok(frameSpots(f(58, 'pin'), G) && !frameSpots(f(59, 'pin'), G), 'one');
  assert.equal(frameSpots(f(3), G).tone, EG_COLORS.line);
  const raw = { t: C.at(-1).t, a: 20, pat: { id: 'E', s: 1, st: 'fresh', at: 3, end: null, hi: 1080, lo: 1020 } };
  assert.deepEqual(frameSpots(raw, G).box, frameSpots(engulfOf(raw), G).box, 'an engulfing\'s own reading: two candles');
  assert.equal(frameSpots(engulfOf({ ...f(3), pat: { ...f(3).pat, st: 'failed' } }), G).tone, EG_COLORS.dim);
});

const REAL = JSON.parse(readFileSync(new URL('../mockups/doubles/data/candles.json', import.meta.url), 'utf8')).M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
/** What the app reads at candle e of the real ones, the running one at close `c`. */
function moment(e, c = REAL[e].c) {
  const C = REAL.slice(e - 999, e), b = REAL[e], running = { t: b.t, o: b.o, h: Math.max(b.o, c, b.h), l: Math.min(b.o, c, b.l), c };
  const doubles = doubleReading(doubleHistory(C), running), feed = new PatternFeed();
  const patterns = feed.value({ hs: hsHistory(C), flag: flagHistory(C), triple: tripleHistory(C), triangle: triangleHistory(C), pennant: pennantHistory(C), running, doubles });
  const k = candleReading(candleHistory(C), engulfHistory(C)), n = 30;
  const br = (dir, from, t, price) => ({ dir, from: C.at(-from).t, t: C.at(-t).t, price });
  const structure = { bos: 1, choch: -1, bosT: C.at(-9).t, chochT: C.at(-3).t, bosBreak: br(1, n, 9, C.at(-n).h), chochBreak: br(-1, 14, 3, C.at(-14).l) };
  return { base: { live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(C.slice(-60), running, 'M5', [], 100, structure), smc: smcOf(null), vol: volOf(null), level: { price: C.at(-20).h, role: 'RES', tags: ['PDH'], str: 2, st: 'FRESH', dev: false, d: 0.8, a: 20 } },
    pats: { doubles: feed.over ? { ...doubles, pat: null } : doubles, patterns, engulfing: k.turn, inside: k.inside } };
}
const picture = (m, aspect) => { const s = pictureSize(aspect), c = canvas(), L = drawPip(c, m, { ...s, radius: 60, base: s.height }); return { texts: c.texts, L }; };

test('on the whole picture, real candles, every shape: nearly every pattern is named; no name on another word, on another name or out of the chart; no other word changes', () => {
  let want = 0, got = 0; const seen = new Set();
  for (let e = REAL.length - 900; e < REAL.length; e += 9) {
    const { base, pats } = moment(e), n = Object.values(pats).filter((r) => r?.pat).length;
    for (const aspect of [16 / 9, 1, 0.5625]) {
      const a = picture(base, aspect), b = picture({ ...base, ...pats }, aspect), names = b.texts.filter((t) => NAMES.has(t.str)), rest = b.texts.filter((t) => !NAMES.has(t.str));
      assert.deepEqual(rest, a.texts, `${e}: every other word as it was`);
      assert.deepEqual(b.L, a.L);
      if (aspect > 1.5) { want += n; got += names.length; }
      assert.ok(names.length <= n);
      for (const t of names) {
        seen.add(t.str);
        for (const o of b.texts) if (o !== t) assert.ok(!over(t, o, 0.1), `${e}: ${t.str} on ${o.str}`);
        const A = b.L.chart; // (a font's size is rounded to a tenth of a pixel)
        assert.ok(t.x0 >= A.x - 0.2 && t.x1 <= A.x + A.w + 0.2 && t.y0 >= A.y - 0.2 && t.y1 <= A.y + A.h + 0.2, `${e}: ${t.str} in the candles' area`);
      }
    }
  }
  assert.ok(want >= 60 && got >= 0.97 * want, `${got} of ${want} named`);
  assert.ok(seen.size >= 10, [...seen].join());
});

test('a name does not jump with the running candle: the same place at every price of it (inside the chart\'s scale)', () => {
  let looked = 0;
  for (let e = REAL.length - 900; e < REAL.length; e += 31) {
    const { base, pats } = moment(e), run = base.chart.candles.at(-1), at = new Set();
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const c = run.l + f * (run.h - run.l), candles = [...base.chart.candles.slice(0, -1), { ...run, c }];
      const { texts } = picture({ ...base, ...pats, chart: { ...base.chart, candles, price: c } }, 16 / 9);
      at.add(JSON.stringify(texts.filter((t) => NAMES.has(t.str))));
    }
    assert.equal(at.size, 1, `${e}`);
    if (at.values().next().value !== '[]') looked++;
  }
  assert.ok(looked >= 10, `${looked}`);
});

test('boundaries: the names\' file draws nothing but text, asks for nothing, keeps nothing; the patterns\' drawings write no text themselves', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8'), src = read('../src/ui/patternName.js');
  for (const word of ['fetch(', 'localStorage', 'setTimeout', 'Date.now', 'Math.random', 'globalAlpha', 'stroke(', 'fillRect', 'beginPath', 'document']) assert.ok(!src.includes(word), `no ${word}`);
  for (const f of ['doubleDraw', 'patternDraw', 'engulfDraw']) assert.ok(!read(`../src/ui/${f}.js`).includes('fillText'), f);
  assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]), ['./structureDraw.js']);
  const sw = read('../sw.js');
  for (const f of ['./src/ui/patternName.js', './src/analyzers/candlePatterns.js']) assert.ok(sw.includes(`'${f}'`), f);
});
