import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MarketScoreFeed, marketFacts, hourGap, mainTrend } from '../src/data/marketScoreFeed.js';
import { marketScore } from '../src/analyzers/marketScore.js';
import { trendHistory } from '../src/analyzers/trend.js';
import { TrendFeed } from '../src/data/trendFeed.js';
import { ScoreFeed } from '../src/data/scoreFeed.js';
import { TrendlineRowFeed } from '../src/data/trendlineRowFeed.js';
import { RangeRowFeed } from '../src/data/rangeRowFeed.js';
import { LevelFeed } from '../src/data/levelFeed.js';
import { RsiFeed } from '../src/data/rsiFeed.js';
import { VolumeFeed, FLOW_FUTURES_MS } from '../src/data/volumeFeed.js';
import { FiveFeed } from '../src/data/fiveFeed.js';
import { DipFeed } from '../src/data/dipFeed.js';
import { buildContext } from '../src/session/context.js';
import { structureOf } from '../src/analyzers/structure.js';
import { volatilityHistory } from '../src/analyzers/volatility.js';
import { rsiHistory } from '../src/analyzers/rsi.js';
import { trendlineHistory } from '../src/analyzers/trendlines.js';
import { doubleHistory } from '../src/analyzers/doubles.js';
import { hsHistory } from '../src/analyzers/headShoulders.js';
import { flagHistory } from '../src/analyzers/flags.js';
import { engulfHistory } from '../src/analyzers/engulfing.js';

/*
 * The market score's data (src/data/marketScoreFeed.js) on six real hours of BTC/USDT (research/five/sample.json; the app never downloads it), with the page's own
 * feeds beside it, asked in the page's order (src/main.js).
 */
const MIN = 60_000, MS = { M1: MIN, M5: 5 * MIN, M15: 15 * MIN }, S = JSON.parse(readFileSync(new URL('../research/five/sample.json', import.meta.url), 'utf8'));
const ALL = Object.fromEntries(Object.keys(MS).map((tf) => [tf, S[tf].rows.map(([m, o, h, l, c, v, bv]) => ({ t: S[tf].from + m * MIN, o, h, l, c, v, bv }))]));
/** (The sample's M5 candles come without volumes: those of their M1 candles added up, before the first of these a third of their quarter hour's.) */
const M1_AT = new Map(ALL.M1.map((b) => [b.t, b])), M15_AT = new Map(ALL.M15.map((b) => [b.t, b]));
for (const b of ALL.M5) for (const k of ['v', 'bv']) { const five = [0, 1, 2, 3, 4].map((i) => M1_AT.get(b.t + i * MIN)); b[k] = five.every(Boolean) ? five.reduce((s, x) => s + x[k], 0) : M15_AT.get(b.t - (b.t % MS.M15))[k] / 3; }
const done = (tf, T) => ALL[tf].filter((b) => b.t + MS[tf] <= T).slice(-999), open = (t, ms) => Math.floor(t / ms) * ms;
/** The M5 engine's context of the candle opening at T5, as src/data/timeframeEngine.js makes it. */
const contexts = new Map();
function context(T5) {
  if (!contexts.has(T5)) {
    const list = done('M5', T5), history = list.map(({ t, o, h, l, c }) => ({ t, o, h, l, c }));
    contexts.set(T5, { openTime: T5, context: buildContext({ openTime: T5, candles: list }), history, closed: list, vol: volatilityHistory(list), rsi: rsiHistory(list, MS.M5), tl: trendlineHistory(list), dbl: doubleHistory(list), hs: hsHistory(list), flag: flagHistory(list), eng: engulfHistory(list) });
  }
  return contexts.get(T5);
}
/** The page at a time that goes on: go(now) brings the candles that have come by then (`late` ms after a close) and asks every feed as src/main.js does. */
function page({ futures = null, late = 1500 } = {}) {
  const structures = { state: { M1: { candles: [], last: null, structure: null }, M15: { candles: [], last: null, structure: null } } }, feeds = { trends: new TrendFeed({ structures }), scores: new ScoreFeed({ structures }), trendlineRows: new TrendlineRowFeed({ structures }),
    rangeRows: new RangeRowFeed({ structures }), levels: new LevelFeed({ structures }), rsi: new RsiFeed({ structures }), volume: new VolumeFeed({ structures, futures }), dips: new DipFeed({ structures }), fives: new FiveFeed({ structures }) }, score = new MarketScoreFeed({ structures, ...feeds });
  const others = (now, ctx, running) => { // (what the page asks before it, each half second)
    const m5 = { history: ctx.history, running }, dip = feeds.dips.value({ now, m5 }), rsi = feeds.rsi.value({ now, m5: { history: ctx.rsi, running } });
    return [feeds.trends.value({ now, m5 }).rows, feeds.scores.value({ now, m5: ctx.closed }), rsi, feeds.volume.value({ now, judged: rsi && feeds.rsi.last?.judged, rsi }), feeds.levels.value({ now, price: running?.c, running, ranges: ctx.context.range?.ranges ?? [] }), feeds.trendlineRows.value({ now }), feeds.rangeRows.value({ now }), dip, feeds.fives.value({ now, m5, dip })];
  };
  return { structures, feeds, score, others, go(now, { live = true, scored = true, running = null } = {}) {
    const by = now - late;
    for (const id of ['M1', 'M15']) { const s = structures.state[id], last = open(by, MS[id]) - MS[id]; if (s.last !== last) { const candles = done(id, by); Object.assign(s, { candles, last, structure: structureOf(candles, MS[id]) }); } }
    const ctx = context(open(now, MS.M5)); this.said = others(now, ctx, running);
    return scored ? score.value({ now, live, ctx }) : null;
  } };
}
const three = (x) => [x.bull, x.bear, x.neutral], none = { bull: null, bear: null, neutral: null, lit: null };
const from = S.start + 3 * MIN, facts = (T, o = {}) => marketFacts({ T, m1: done('M1', T), m15: done('M15', T), ctx: context(open(T, MS.M5)), ...o });

test('it says the same whether the other feeds have worked their part out already or not, all through the six hours; what they keep is read and not worked out again', () => {
  const a = page(), sides = new Set(), names = Object.keys(a.score.kept).filter((k) => !['five', 'dip'].includes(k)); let read = 0;
  for (let i = 0; i < 24; i++) {
    const T = from + i * 14 * MIN, now = T + 4000, x = a.go(now), alone = new MarketScoreFeed({ structures: a.structures }), ctx = context(open(T, MS.M5));
    assert.deepEqual(alone.value({ now, live: true, ctx }), x, new Date(T).toISOString()); assert.equal(x.bull + x.bear + x.neutral, 100); assert.deepEqual(three(marketScore(facts(T))), three(x), 'a page just opened says the same'); sides.add(x.lit);
    assert.deepEqual(a.score.explain().facts, alone.explain().facts); assert.equal(a.score.explain().T, T);
    const m1 = a.structures.state.M1.candles, m15 = a.structures.state.M15.candles, K = a.score.kept;
    for (const v of [K.trend('M1', m1), K.trend('M5', ctx.history), K.trend('M15', m15), K.score('M1', m1), K.score('M5', ctx.closed), K.score('M15', m15), K.structure('M1', m1), K.structure('M15', m15), K.range('M1', m1), K.range('M15', m15), K.lines('M1', m1), K.lines('M15', m15), K.level(open(T, MS.M5), m15), K.rsi(ctx.rsi, m15), K.structure('M5', ctx.closed), K.range('M5', ctx.closed), K.dip(open(T, MS.M5), m15, ctx.history), K.five(T, m1, m15, ctx.history)]) { assert.ok(v !== undefined); read++; }
    assert.equal(K.level(open(T, MS.M5), [{ t: 0 }]), undefined, 'nor of an M15 candle less');
    assert.equal(K.dip(open(T, MS.M5), [], ctx.history), undefined); assert.equal(K.five(T, m1, [], ctx.history), undefined); assert.equal(K.structure('M5', ctx.closed), K.structure('M5', ctx.closed), 'M5\'s own once a candle');
    for (const k of names) assert.equal(K[k](k === 'level' || k === 'rsi' ? {} : 'M1', [{ t: 0 }]), undefined, `${k}: never of other candles`);
  }
  assert.equal(read, 24 * 18); assert.ok(sides.size >= 2);
});

test('new once a minute, with the closed candle; inside the minute nothing moves it, whatever the running candle does, and the other feeds are not asked by it', () => {
  const a = page(), T = from + 7 * MIN, before = a.go(T - 20_000), at = a.go(T + 500); assert.equal(at, before, 'the candle has not come yet: the last score stays');
  const x = a.go(T + 2000); assert.notEqual(x, before); const close = done('M1', T).at(-1).c;
  for (const [s, k] of [[10, 1], [25, 1.02], [40, 0.98], [59, 1.01]]) assert.equal(a.go(T + s * 1000, { running: { t: open(T, MS.M5), o: close, h: close * 1.02, l: close * 0.98, c: close * k } }), x, 'the very same object: nothing to paint again');
  const b = page(); b.go(T + 2000, { scored: false }); for (const f of Object.values(b.feeds)) { f.value = () => { throw new Error('asked'); }; if (f.card) f.card = f.value; }
  assert.deepEqual(b.score.value({ now: T + 2000, live: true, ctx: context(open(T, MS.M5)) }), x);
});

test('the other feeds say what they say without it, word for word', () => {
  const a = page(), b = page();
  for (let i = 0; i < 24; i++) {
    const now = from + i * MIN + 3000 + (i % 3) * 20_000, c = done('M1', now).at(-1).c, running = { t: open(now, MS.M5), o: c, h: c + 20, l: c - 20, c: c + (i % 5) * 8 - 16 };
    a.go(now, { running }); a.score.value({ now, live: true, ctx: context(open(now, MS.M5)) }); b.go(now, { running, scored: false }); assert.deepEqual(a.said, b.said);
  }
  assert.equal(b.score.explain(), null);
});

test('not live, no candle of M5, or a timeframe behind: dashes, never a number of old candles; it comes back by itself', () => {
  const a = page(), T = from + 12 * MIN, x = a.go(T + 3000); assert.ok(x.bull !== null);
  assert.deepEqual(a.go(T + 4000, { live: false }), none); assert.equal(a.go(T + 5000), x); assert.deepEqual(a.score.value({ live: true }), none);
  assert.equal(a.score.value({ now: T + MIN + 30_000, live: true, ctx: context(open(T, MS.M5)) }), x, 'one minute late: the last one'); assert.deepEqual(a.score.value({ now: T + 2 * MIN + 1000, live: true, ctx: context(open(T, MS.M5)) }), none, 'more: none');
  const b = page(); assert.deepEqual(b.score.value({ now: T, live: true, ctx: null }), none); assert.deepEqual(new MarketScoreFeed().value({ now: T, live: true }), none);
  const T15 = open(T, MS.M15) + MS.M15, m1 = done('M1', T15), ctx = context(T15); // the M15 candle that has just closed is not there; the M5 one; the M1 one
  assert.equal(marketFacts({ T: T15, m1, m15: done('M15', T15 - 1), ctx }), null); assert.equal(marketFacts({ T: T15, m1, m15: done('M15', T15), ctx: context(T15 - MS.M5) }), null); assert.equal(marketFacts({ T: T15, m1: done('M1', T15 - 1), m15: done('M15', T15), ctx }), null); assert.ok(marketFacts({ T: T15, m1, m15: done('M15', T15), ctx }));
});

test('the five-minute call and DIP in it are those the page shows, minute by minute; DON\'T CHASE and a DIP the other way go first', () => {
  const a = page(), calls = S.says.flatMap(([, side], i) => (side ? [i] : [])); let shown = 0, kept = 0; assert.equal(calls.length, 18);
  for (const i of calls) {
    a.go(S.start + i * MIN + 2000); const { facts: F } = a.score.explain(), [dip, five] = a.said.slice(-2);
    assert.deepEqual(F.five, five && { side: five.side, grade: five.grade }); assert.deepEqual(F.dip, dip && { side: dip.side, kind: dip.kind, strong: dip.strong }); if (five) shown++; else kept++;
  }
  assert.deepEqual([shown, kept], [16, 2]);
  const said = (i, side) => facts(S.start + i * MIN, { kept: { five: () => ({ out: { side, grade: 2 } }) } }).five?.side ?? 0; // (minute 45: DON'T CHASE up; 300: a DIP up; 100: neither)
  assert.deepEqual([45, 300, 100].map((i) => [said(i, 1), said(i, -1)]), [[0, 0], [1, 0], [1, -1]]);
});

test('a chart pattern speaks for the side it points to: a top and a falling flag down, a bottom and a rising engulfing up', () => {
  const of = (i, name) => facts(S.start + i * MIN).patterns.find((x) => x.name === name);
  assert.equal(of(170, 'Double').side, 1, 'a bottom'); assert.equal(of(195, 'Double').side, -1, 'a top'); assert.deepEqual([of(340, 'Flag').side, of(340, 'Flag').st, of(340, 'Flag').age], [-1, 'confirmed', 1]); assert.equal(of(0, 'Engulfing').side, 1);
  // a head & shoulders made up (a top: up to the shoulder, over it to the head, down to the neckline's break), and the same upside down
  const mid = [...Array(30).fill(0), ...[0, 1, 2, 3, 4, 5, 6].map((k) => (40 * k) / 6), 30, 20, 10, 0, 16, 32, 48, 64, 80, 64, 48, 32, 16, 0, 10, 20, 30, 40, 30, 15, 0, -20], T = open(from, MS.M5), base = facts(T), t = (i) => T - (mid.length - i) * MS.M5;
  for (const up of [1, -1]) { const list = mid.map((x, i) => { const c = 1000 + up * x, o = 1000 + up * (mid[i - 1] ?? x); return { t: t(i), o, c, h: Math.max(o, c) + 6, l: Math.min(o, c) - 6 }; }), F = facts(T, { ctx: { ...context(T), hs: hsHistory(list) } }), x = F.patterns.find((p) => p.name === 'Head & Shoulders'); assert.equal(x?.side, -up); assert.equal(x.st, 'confirmed'); }
  assert.equal(base.patterns.some((p) => p.name === 'Head & Shoulders'), false);
});

test('a list that goes past the minute is refused: nothing of a candle that came later is in a score', () => {
  const T = from + 5 * MIN, T5 = open(T, MS.M5), ok = { T, m1: done('M1', T), m15: done('M15', T), ctx: context(T5) }; assert.ok(marketFacts(ok));
  assert.equal(marketFacts({ ...ok, m1: done('M1', T + MIN) }), null); assert.equal(marketFacts({ ...ok, m15: done('M15', T + MS.M15) }), null); assert.equal(marketFacts({ ...ok, ctx: context(T5 + MS.M5) }), null); assert.equal(marketFacts({ ...ok, ctx: null }), null);
});

test('the futures\' volume: right after an M5 close it is waited for, not guessed; without it the spot\'s alone, and the number goes on', () => {
  const T5 = open(from, MS.M5) + 4 * MS.M5; // (made up: three times the spot's)
  const volumes = (tf, T) => new Map(done(tf, T).map((b) => [b.t, { v: b.v * 3, bv: b.bv * 3 }])), futures = { five: volumes('M5', T5 - MS.M5), high: volumes('M15', T5 - MS.M5), last: T5 - 2 * MS.M5, loading: false, running: null };
  const a = page({ futures }), x = a.go(T5 - 10_000); assert.ok(x.bull !== null); assert.equal(a.score.explain().facts.flow.src, 'both');
  assert.equal(a.go(T5 + 4000), x, 'on its way: the last score stays'); Object.assign(futures, { five: volumes('M5', T5), last: T5 - MS.M5 });
  a.go(T5 + 6000); assert.equal(a.score.explain().T, T5); assert.equal(a.score.explain().facts.flow.src, 'both'); assert.equal(a.score.explain().coverage, 1);
  const late = page({ futures: { ...futures, five: new Map([...futures.five].slice(0, -1)), last: T5 - 2 * MS.M5 } }); late.go(T5 - 10_000); late.go(T5 + 4000); assert.equal(late.score.explain().T, T5 - MIN); late.go(T5 + FLOW_FUTURES_MS + 1000); assert.equal(late.score.explain().T, T5); assert.equal(late.score.explain().facts.flow.src, 'spot'); assert.ok(late.go(T5 + FLOW_FUTURES_MS + 2000).bull !== null);
  const opening = page({ futures: { ...futures, five: new Map(), high: new Map(), last: null, loading: true } }); assert.deepEqual(opening.go(T5 + 3 * MIN + 30_000), none, 'the page has just opened: until the futures\' history is there');
});

test('H1\'s two averages: from whole hours alone, none from too few', () => {
  const list = (n, f) => Array.from({ length: n * 4 }, (_, i) => ({ t: i * MS.M15, o: f(i), h: f(i), l: f(i), c: f(i) }));
  const up = hourGap(list(80, (i) => 100 + i)); assert.ok(up > 1); assert.ok(Math.abs(hourGap(list(80, (i) => 1000 - i)) + up) < 1e-9); assert.equal(hourGap(list(59, (i) => 100 + i)), null); assert.equal(hourGap(list(80, () => 5)), null);
  const more = list(80, (i) => 100 + i); assert.equal(hourGap([...more, { t: 320 * MS.M15, o: 1, h: 1, l: 1, c: 1 }]), up, 'the hour that is not over is not read');
});

test('the page: one feed of what is there already, no request, no sound, nothing kept in the phone; the new files are in the offline shell', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), main = file('src/main.js'), sw = file('sw.js'), files = ['src/analyzers/marketScore.js', 'src/data/marketScoreFeed.js', 'src/ui/marketScoreDraw.js'];
  for (const f of files) { const code = file(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); assert.doesNotMatch(code, /fetch|WebSocket|XMLHttp|https?:|localStorage|indexedDB|Audio|Oscillator|sound|Speaker|Date\.now|Math\.random|setTimeout|setInterval/i, f); assert.doesNotMatch(code, /['"`][^'"`]*\b(BUY|SELL|WIN)\b/, f); assert.ok(sw.includes(`'./${f}'`)); }
  assert.equal(main.match(/new MarketScoreFeed\(/g).length, 1); assert.deepEqual(/new MarketScoreFeed\(\{ ([^}]*) \}\)/.exec(main)[1].split(', ').map((x) => x.split(':')[0]), ['structures', 'trends', 'scores', 'trendlineRows', 'rangeRows', 'levels', 'rsi', 'volume', 'dips', 'fives'], 'nothing worked out twice'); assert.equal(main.match(/market: marketNow\(e\)/g).length, 2, 'with a candle and without'); assert.doesNotMatch(main, /marketNow[^\n]*sound|Sound[^\n]*marketNow/i);
  assert.doesNotMatch(file('src/data/marketScoreFeed.js').replace(/\/\*[\s\S]*?\*\//g, ''), /(trends|scores|trendlineRows|rangeRows|levels|rsi|volume|dips|fives)\??\.value\(/, 'no other feed is asked');
});

test('the main trend is the one DIP has: H1\'s averages, when neither M15\'s Main nor the trend card is against them', () => {
  const rows = (side) => ({ M5: { main: { side: 1 } }, M15: { main: { side } } }), of = (hour, m15, card) => mainTrend(hour, rows(m15), { side: card }) || 0;
  for (const s of [1, -1]) { for (const [m15, card] of [[s, s], [0, 0], [s, 0], [0, s]]) assert.equal(of(0.3 * s, m15, card), s); for (const [m15, card] of [[-s, 0], [0, -s], [-s, -s]]) assert.equal(of(0.3 * s, m15, card), 0); }
  assert.equal(of(0, 1, 1), 0); assert.equal(of(null, 1, 1), 0); assert.equal(mainTrend(1, { M5: null, M15: { main: { side: 1 } } }, { side: 0 }), 0); assert.equal(mainTrend(1, { M5: { main: { side: 1 } }, M15: null }, { side: 0 }), 0);
  let dips = 0; for (let T = S.start + 5 * MIN; T < S.start + 360 * MIN; T += 5 * MIN) { const f = facts(T); if (f.dip) { dips++; assert.equal(f.main, f.dip.side); } } assert.equal(dips, 3);
  const T = [0, 1, 2, 3, 4, 5].map((h) => from + h * 60 * MIN).find((t) => facts(t).main), was = facts(T), s = was.main, turned = facts(T, { kept: { trend: (tf, list) => { const H = trendHistory(list, tf), row = structuredClone(H.rows.at(-1)); if (tf === 'M15') row.main.side = -s; return { rows: [row] }; } } }); assert.ok(s); assert.equal(turned.main, 0, 'M15\'s Main against it'); assert.equal(turned.hour, was.hour);
});

test('what the picture is given: the main trend\'s side and a pullback\'s points in whole numbers, 0 when none runs; the same after a reload', () => {
  const a = page(), seen = new Set();
  for (let i = 0; i < 48; i++) {
    const T = from + i * 7 * MIN, x = a.go(T + 4000), s = marketScore(facts(T)); assert.deepEqual(x, { bull: s.bull, bear: s.bear, neutral: s.neutral, lit: s.lit, main: s.main, back: s.pullback ? Math.round(s.back) : 0 }); assert.ok(Object.isFrozen(x));
    assert.ok(x.back === 0 || (x.main && x.back >= 5 && x.back <= x.neutral)); seen.add(x.main ? (x.back ? 'pullback' : 'main') : 'none');
  }
  assert.ok(seen.size >= 2, [...seen].join());
});
