import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIMES, TIMES_ASKED, TREND_LIKE, MOST } from '../src/data/timesFeed.js';
import { trendHistory } from '../src/analyzers/trend.js';
import { structureOf } from '../src/analyzers/structure.js';
import { frameScore } from '../src/analyzers/structureScore.js';
import { readFrame } from '../src/analyzers/patternScore.js';
import { rangeLean, trendlineLean } from '../src/analyzers/rowLean.js';
import { rangeNews } from '../src/data/rangeRowFeed.js';
import { rangeBox } from '../src/data/rowLeanFeed.js';
import { TrendlineRowFeed } from '../src/data/trendlineRowFeed.js';
import { scene, done, LISTS, REAL, MIN } from './meterScene.js';

/* What each timeframe from M1 to H4 says for the meter (src/data/timesFeed.js), on real candles. */
const NOW = Date.UTC(2026, 11, 19, 16, 0, 2), IDS = TIMES.map((t) => t.id), MS = Object.fromEntries(TIMES.map((t) => [t.id, t.ms]));

test('eight timeframes from M1 to H4; only the five the app did not have are asked for, once, and then only the new candles after a close', async () => {
  assert.deepEqual(IDS, ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4']); assert.deepEqual(Object.keys(TIMES_ASKED), ['M3', 'M30', 'H1', 'H2', 'H4']);
  const e = scene(NOW); await e.ask(); assert.deepEqual(e.asked, [['3m', 1000], ['30m', 1000], ['1h', 1000], ['2h', 1000], ['4h', 1000]]); assert.ok(e.changes >= 1);
  e.asked.length = 0; await e.ask(); assert.deepEqual(e.asked, []); e.now += 3 * MIN; await e.ask(); assert.equal(e.asked.length, 1); assert.equal(e.asked[0][0], '3m'); assert.ok(e.asked[0][1] < 10);
});

test('every timeframe says what the app\'s own engines say of its own finished candles', async () => {
  const e = scene(NOW); await e.ask(); const got = e.whole(); assert.deepEqual(Object.keys(got), IDS);
  for (const id of IDS) {
    const list = done(id, NOW), x = got[id], row = trendHistory(list, TREND_LIKE[id])?.rows.at(-1) ?? null; assert.ok(x, id);
    assert.deepEqual(x.trend, row, id); if (id !== 'M5') assert.deepEqual(x.structure, structureOf(list, MS[id]), id); assert.equal(x.score, frameScore(list, MS[id]), id);
    for (const p of [x.score, x.line, x.range]) assert.ok(p === null || (p >= 0 && p <= 100), id);
    assert.equal(x.range, rangeLean({ ...rangeNews(list, MS[id]), live: 0 }, rangeBox(list, rangeNews(list, MS[id]).cuts), done('M1', NOW).at(-1).c), id);
    assert.deepEqual(x.pattern, ['M3', 'H2'].includes(id) ? readFrame(list, MS[id]) : null, id);
  }
  assert.equal(got.M5.structure, e.smc, 'M5\'s is the very one on the chart'); assert.ok(got.M1.score !== null && got.M15.score !== null); assert.equal(got.H4.score, null, 'fewer than 400 candles: not known');
  const alone = new TrendlineRowFeed({ structures: { state: { M1: { candles: done('M1', NOW) }, M15: { candles: done('M15', NOW) } } } }).value({ now: NOW }); for (const id of ['M1', 'M15']) assert.equal(got[id].line, trendlineLean(alone[id]), `${id}: as the row at the chart's left had it`);
});

test('the trend feed\'s own rows are taken as they are; its M5 is the chart\'s running reading', async () => {
  const e = scene(NOW); await e.ask(); e.whole(); const own = { micro: 1, middle: 2, main: 3 }, v = e.value({ trend: { M1: null, M5: own, M15: null } }); assert.equal(v.M5.trend, own); assert.ok(v.M1.trend && v.M1.trend !== own);
});

test('at most two timeframes are read in one drawing, the smallest first, and none twice; a new candle is read again', async () => {
  const e = scene(NOW); await e.ask(); const known = () => Object.values(e.value()).filter(Boolean).length; assert.equal(MOST, 2); assert.deepEqual([known(), known(), known(), known(), known()], [2, 4, 6, 8, 8]);
  const kept = { ...e.feed.reads }; e.value(); for (const id of IDS) assert.equal(e.feed.reads[id], kept[id]);
  e.now += MIN; e.state.M1.candles = done('M1', e.now); e.value(); for (const id of IDS) assert.equal(e.feed.reads[id] === kept[id], id !== 'M1', id);
});

test('not there yet, or its newest candle more than two old: that timeframe says nothing, the others go on', async () => {
  const e = scene(NOW), early = e.whole(); for (const id of IDS) assert.equal(early[id] === null, Boolean(TIMES_ASKED[id]), id); await e.ask(); assert.ok(Object.values(e.whole()).every(Boolean));
  e.now += 10 * MIN; const late = e.value(); for (const id of ['M1', 'M3']) assert.equal(late[id], null, id); for (const id of ['M15', 'M30', 'H1', 'H2', 'H4']) assert.ok(late[id], id);
  const none = scene(NOW); none.m5 = null; assert.equal(none.value({ m5: null }).M5, null); assert.equal(none.value({ m5: [] }).M5, null);
});

test('M5\'s last candles stay while the new ones are being fetched', async () => { const e = scene(NOW); await e.ask(); const was = e.whole().M5; assert.deepEqual(e.value({ m5: null }).M5, was); });

test('a timeframe\'s score: 0 … 100, turned over with the prices, and nothing with fewer than 400 candles', () => {
  const flip = (list) => list.map((b) => ({ ...b, o: 2e5 - b.o, h: 2e5 - b.l, l: 2e5 - b.h, c: 2e5 - b.c })); let known = 0;
  for (const id of ['M1', 'M3', 'M15', 'M30', 'H1']) { const list = LISTS[id].slice(-999), p = frameScore(list, MS[id]); if (p === null) continue; known++; assert.ok(p >= 0 && p <= 100); assert.ok(Math.abs(frameScore(flip(list), MS[id]) - (100 - p)) <= 1, `${id} ${p}`); }
  assert.ok(known >= 4); assert.equal(frameScore(REAL.M15.slice(-399), MS.M15), null); assert.equal(frameScore([], MS.M15), null); assert.equal(frameScore(null, MS.M15), null);
});

test('the file asks for nothing itself, knows no clock and no timer, and works offline', () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = file('src/data/timesFeed.js').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''); assert.doesNotMatch(bare, /fetch|WebSocket|Date\.now\(|setTimeout|setInterval|XMLHttp|localStorage|Sound/); assert.ok(file('sw.js').includes("'./src/data/timesFeed.js'"));
});
