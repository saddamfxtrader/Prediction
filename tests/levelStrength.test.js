import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STRENGTH, strengthOf, importanceOf, roleOf, tfOf, tfBonus, kindBonus, roundLevels, buildZones, dedupeSame,
  reactionsAt, reactionScore, volumeProfile, volumeRatio, volumeScore, scoreZones, shownFor,
} from '../src/session/levelStrength.js';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { LevelSession } from '../src/session/levelSession.js';
import { LEVEL_SOURCES } from '../src/config.js';
import { fixedFeed, plainZones } from './helpers/fixedMarket.js';

const H = 3_600_000, M = 60_000, FIVE = 300_000;
const T = Date.UTC(2026, 0, 6, 8); // Tuesday 08:00 UTC
const NOW = T + 20 * M;

test('strength categories: 85+ Very Strong, 70+ Strong, 50+ Medium, 30+ Weak, under 30 Very Weak', () => {
  const name = (x) => strengthOf(x)?.name;
  assert.deepEqual([100, 85, 84, 70, 69, 50, 49, 30, 29, 0].map(name),
    ['Very Strong', 'Very Strong', 'Strong', 'Strong', 'Medium', 'Medium', 'Weak', 'Weak', 'Very Weak', 'Very Weak']);
  assert.equal(strengthOf(null), null);
  assert.equal(strengthOf(NaN), null);
  assert.deepEqual(STRENGTH.map((c) => c.min), [85, 70, 50, 30, 0]);
});

test('importance: larger timeframes outweigh smaller, the week and month outweigh the day, round numbers least', () => {
  const prev = (tf) => importanceOf({ label: `Prev ${tf} High`, tf, role: 'prev' });
  assert.ok(prev('H8') > prev('H4') && prev('H4') > prev('H1') && prev('H1') > prev('M15'));
  assert.ok(importanceOf({ label: 'H8 VWAP', tf: 'H8', role: 'vwap' }) > importanceOf({ label: 'H8 VAH', tf: 'H8', role: 'va' }));
  assert.ok(importanceOf({ label: 'Equal Highs ×2 H4', tf: 'H4' }) > importanceOf({ label: 'Swing High H4', tf: 'H4' }));
  const week = importanceOf({ label: 'Prev Week High', role: 'prevWeek' });
  assert.ok(week >= importanceOf({ label: 'Yesterday High' }) && importanceOf({ label: 'Yesterday High' }) > importanceOf({ label: 'Today High' }));
  assert.ok(importanceOf({ label: 'Round number', role: 'round500' }) < importanceOf({ label: 'Round number', role: 'round1000' }));
  assert.ok(importanceOf({ label: 'Round number', role: 'round1000' }) < prev('M15') + 10);
  for (const l of [{ label: 'x' }, { label: 'Prev H8 High', tf: 'H8', role: 'prev' }, { label: 'Prev Week Low', role: 'prevWeek' }]) {
    assert.ok(importanceOf(l) >= 0 && importanceOf(l) <= 35);
  }
  // the day's levels are known by their labels; their timeframe is the day
  assert.equal(roleOf({ label: 'Yesterday VAH' }), 'yva');
  assert.equal(roleOf({ label: 'New York Low' }), 'session');
  assert.equal(tfOf({ label: 'Yesterday POC' }), 'D');
  assert.equal(tfOf({ label: 'London High' }), null);
  assert.equal(tfOf({ label: 'Weekly Open', role: 'weekOpen' }), 'W');
});

test('zones: levels within the zone width merge, with their timeframes in order and their kinds', () => {
  const zones = buildZones([
    { price: 100_000, label: 'H4 VWAP', tf: 'H4', role: 'vwap' },
    { price: 100_015, label: 'Prev M15 High', tf: 'M15', role: 'prev' },
    { price: 100_008, label: 'Yesterday High' },
    { price: 100_008, label: 'Yesterday High' }, // the same level twice counts once
    { price: 100_200, label: 'Swing Low H1', tf: 'H1' },
    { price: null, label: 'none' },
  ], 10);
  assert.equal(zones.length, 2);
  const [z] = zones;
  assert.equal(z.members.length, 3);
  assert.deepEqual(z.tfs, ['M15', 'H4', 'D']);
  assert.deepEqual([...z.kinds].sort(), ['range', 'vwap']);
  assert.equal(z.lo, 100_000);
  assert.equal(z.hi, 100_015);
  assert.ok(z.price > z.lo && z.price < z.hi);
  assert.equal(z.label.split(' · ')[0], z.members[0].label, 'the most important level first');
  // a zone is never wider than twice `half`: a chain of close levels splits
  const chain = buildZones(Array.from({ length: 10 }, (_, i) => ({ price: 100_000 + i * 8, label: `L${i}` })), 10);
  for (const c of chain) assert.ok(c.hi - c.lo <= 20);
});

test('one moment counts once: candles that opened together, the Weekly Open on a Monday', () => {
  const at = T;
  const list = dedupeSame([
    { price: 100_000, label: 'H8 Open', tf: 'H8', role: 'open', same: `open@${at}` },
    { price: 100_000, label: 'H1 Open', tf: 'H1', role: 'open', same: `open@${at}` },
    { price: 100_000, label: 'M15 Open', tf: 'M15', role: 'open', same: `open@${at}` },
    { price: 100_050, label: 'H1 VWAP', tf: 'H1', role: 'vwap', same: `vwap@${at + H}` },
    { price: 99_000, label: 'Daily Open', role: 'dayOpen', same: 'open@1' },
    { price: 99_000, label: 'Weekly Open', role: 'weekOpen', same: 'open@1' },
    { price: 98_000, label: 'Prev H1 Low', tf: 'H1', role: 'prev' },
  ]);
  assert.deepEqual(list.map((l) => l.label), ['H8 Open', 'H1 VWAP', 'Weekly Open', 'Prev H1 Low']);
  const [z] = buildZones(list.slice(0, 1), 10);
  assert.deepEqual(z.tfs, ['H8'], 'not M15 + H1 + H8 for one price');
});

test('multi-timeframe confluence: each more timeframe in the zone scores more, shown as M15 + H1 + H4 + H8', () => {
  const tfs = ['M15', 'H1', 'H4', 'H8'];
  const scores = [];
  for (let n = 1; n <= 4; n++) {
    // the strongest level is the same H8 one each time; the others add only their timeframe
    const levels = tfs.slice(4 - n).map((tf, i) => ({ price: 100_000 + i, label: `${tf} VWAP`, tf, role: 'vwap' }));
    const [z] = scoreZones(levels, { price: 100_500, half: 20, rejectDist: 80, now: NOW });
    assert.equal(z.mtf, n >= 2);
    assert.equal(z.tfs.length, n);
    assert.equal(z.parts.timeframes, tfBonus(n));
    scores.push(z.score);
  }
  for (let i = 1; i < scores.length; i++) assert.ok(scores[i] > scores[i - 1], `${scores}`);
  const [four] = scoreZones(tfs.map((tf) => ({ price: 100_000, label: `Prev ${tf} High`, tf, role: 'prev' })), { price: 99_000, half: 20, rejectDist: 80 });
  assert.equal(four.tfs.join(' + '), 'M15 + H1 + H4 + H8');
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(tfBonus), [0, 0, 8, 14, 18, 20, 20]);
  assert.deepEqual([1, 2, 3, 4, 9].map(kindBonus), [0, 3.5, 7, 10, 10]);
});

/** 5m bars from a path of closes, each bar spanning its open to close ± wick. */
const path = (closes, { start = NOW - closes.length * FIVE, wick = 5, v = () => 10 } = {}) => {
  let prev = closes[0];
  return closes.map((c, i) => {
    const b = { t: start + i * FIVE, o: prev, h: Math.max(prev, c) + wick, l: Math.min(prev, c) - wick, c, v: v(i, c) };
    prev = c;
    return b;
  });
};

test('price action: a zone price turned away from holds, one it closed through breaks, an untested one stays in the middle', () => {
  const zone = { lo: 100_000, hi: 100_010 };
  // from above, down into the zone, then up by more than rejectDist: held
  const held = reactionsAt(zone, path([100_200, 100_100, 100_030, 100_005, 100_060, 100_150]), { rejectDist: 100, now: NOW });
  assert.equal(held.heldN, 1);
  assert.equal(held.brokenN, 0);
  // from above, a close below the zone: broken
  const broken = reactionsAt(zone, path([100_200, 100_100, 100_030, 100_005, 99_950, 99_900]), { rejectDist: 100, now: NOW });
  assert.equal(broken.brokenN, 1);
  assert.equal(broken.heldN, 0);
  // never reached
  const none = reactionsAt(zone, path([100_400, 100_300, 100_350]), { rejectDist: 100, now: NOW });
  assert.equal(none.tests, 0);
  assert.equal(reactionScore(none), 12);
  assert.ok(reactionScore(held) > 12 && reactionScore(broken) < 12);
  // three holds score more than one, and old ones count less than new ones
  const three = reactionsAt(zone, path([100_200, 100_005, 100_150, 100_005, 100_150, 100_005, 100_150]), { rejectDist: 100, now: NOW });
  assert.equal(three.heldN, 3);
  assert.ok(reactionScore(three) > reactionScore(held));
  const old = reactionsAt(zone, path([100_200, 100_005, 100_150], { start: NOW - 48 * H }), { rejectDist: 100, now: NOW });
  assert.ok(old.held < held.held);
  assert.ok(reactionScore({ held: 10, broken: 0 }) === 25 && reactionScore({ held: 0, broken: 10 }) === 0);
});

test('volume: a high volume node scores high, a low volume node low, a heavy turn counts too', () => {
  // most of the volume traded around 100,000; little around 100,400
  const bars = [
    ...Array.from({ length: 30 }, (_, i) => ({ t: i, h: 100_020, l: 99_980, c: 100_000, v: 100 })),
    ...Array.from({ length: 5 }, (_, i) => ({ t: 30 + i, h: 100_420, l: 100_380, c: 100_400, v: 5 })),
  ];
  const profile = volumeProfile(bars, 5);
  const hvn = volumeRatio(profile, 99_990, 100_010);
  const lvn = volumeRatio(profile, 100_390, 100_410);
  assert.ok(hvn > 1.5 && lvn < 0.4, `${hvn} ${lvn}`);
  assert.equal(volumeRatio(profile, 120_000, 120_010), null, 'outside the profile: unknown');
  assert.equal(volumeProfile([]), null);
  assert.ok(volumeScore(hvn) > 5 && volumeScore(lvn) < 5);
  assert.deepEqual([null, 0, 0.4, 1, 2, 5].map(volumeScore), [5, 0, 0, 5, 10, 10]);
  // a turn on heavy bars: the volume of the bars that touched the zone counts as well
  const r = reactionsAt({ lo: 100_400, hi: 100_400 }, bars, { rejectDist: 50 });
  assert.ok(r.touchVol < 1);
  const spike = reactionsAt({ lo: 100_400, hi: 100_400 }, bars.map((b) => (b.c === 100_400 ? { ...b, v: 400 } : b)), { rejectDist: 50 });
  assert.ok(spike.touchVol > 2);
});

test('the score is always 0–100 with its category, whatever the levels and bars', () => {
  let x = 7;
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const tfs = [null, 'M15', 'H1', 'H4', 'H8'];
  const roles = [null, 'prev', 'vwap', 'swing', 'open', 'poc', 'va', 'extreme', 'equal', 'pdh', 'prevWeek', 'round500'];
  for (let k = 0; k < 60; k++) {
    const levels = Array.from({ length: 40 }, (_, i) => ({ price: 99_000 + rand() * 2000, label: `L${i}`, tf: tfs[Math.floor(rand() * 5)] ?? undefined, role: roles[Math.floor(rand() * 12)] ?? undefined }));
    const closes = Array.from({ length: 300 }, () => 99_000 + rand() * 2000);
    const bars = path(closes, { wick: 30, v: () => rand() * 50 });
    for (const z of scoreZones(levels, { price: 100_000, half: 15, bars, profile: volumeProfile(bars), rejectDist: 60, now: NOW })) {
      assert.ok(Number.isInteger(z.score) && z.score >= 0 && z.score <= 100, String(z.score));
      assert.equal(z.strength, strengthOf(z.score));
      const sum = Object.values(z.parts).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - z.score) <= 0.5);
    }
  }
});

test('the list: by price, within reach, nearest marked among the shown; each timeframe shows its own and the larger levels', () => {
  const levels = [
    { price: 100_300, label: 'Prev M15 High', tf: 'M15', role: 'prev' },
    { price: 100_100, label: 'Prev H8 High', tf: 'H8', role: 'prev' },
    { price: 99_950, label: 'M15 VWAP', tf: 'M15', role: 'vwap' },
    { price: 99_700, label: 'Weekly Open', role: 'weekOpen' },
    { price: 99_500, label: 'London Low' },
    { price: 105_000, label: 'Prev Week High', role: 'prevWeek' },
  ];
  const all = scoreZones(levels, { price: 100_000, half: 10, rejectDist: 80, reach: 1000 });
  assert.deepEqual(all.map((z) => z.price), [100_300, 100_100, 99_950, 99_700, 99_500], 'highest first, the far one left out');
  assert.equal(all.find((z) => z.nearest).price, 99_950);
  assert.deepEqual(all.map((z) => Math.sign(z.dist)), [1, 1, -1, -1, -1]);
  // H8: the M15-only zones (scoring under 50) are not shown, the nearest is then the H8 one
  const h8 = scoreZones(levels, { price: 100_000, half: 10, rejectDist: 80, reach: 1000, keep: (z) => shownFor(z, 'H8') });
  assert.deepEqual(h8.map((z) => z.label), ['Prev H8 High', 'Weekly Open', 'London Low']);
  assert.equal(h8.find((z) => z.nearest).label, 'Prev H8 High');
  // M15 sees everything; a strong zone shows everywhere
  assert.equal(all.filter((z) => shownFor(z, 'M15')).length, 5);
  assert.ok(shownFor({ score: 55, members: [{ label: 'M15 VWAP', tf: 'M15', role: 'vwap' }] }, 'H8'));
  // round numbers alone: from Weak (30) on
  const round = (score, role) => ({ score, members: [{ label: 'Round number', role }] });
  assert.ok(shownFor(round(33, 'round1000'), 'H1'));
  assert.ok(!shownFor(round(26, 'round500'), 'M15'));
  assert.deepEqual(roundLevels(100_050, 600).map((l) => [l.price, l.role]),
    [[99_500, 'round500'], [100_000, 'round1000'], [100_500, 'round500']]);
});

test('engines: the levels of every timeframe meet in one list, and none goes into the candle\'s own levels', () => {
  const ex = { klines: async () => [], klineRange: async () => [], aggTrades: async () => [], serverTime: async () => Date.now() };
  const feed = new MarketDataManager({ onChange: () => {}, exchange: ex, futures: { prune() {}, checkAlive() {}, wake() {} } });
  const ctx = { atr: 400, sigma1s: 0.00006, sigmaBlock: 0.001, avgRange: 100, medianMinuteVol: 10, priorDayDelta: 50 };
  const h1 = feed.engines.H1, m15 = feed.engines.M15, m5 = feed.engines.M5;
  assert.ok(h1.tf.levelsOnly);
  // H1, M15 and M5 opened together at 08:00: one open, H1's
  h1.session = new LevelSession(T, 100_000, { atr: 400, prevHigh: 100_400, prevLow: 99_600,
    levels: [{ price: 99_805, label: 'Swing Low H1', kind: 'swing' }] }, LEVEL_SOURCES.H1);
  m15.session = new CandleSession(T, 100_000, { ...ctx, prevHigh: 100_120, prevLow: 99_800, levels: [] }, () => null, 'M15');
  m5.session = new CandleSession(T, 100_000, { ...ctx, atr: 150, prevHigh: 100_045, prevLow: 99_960, levels: [] }, () => null, 'M5');
  h1.synced = m15.synced = m5.synced = true;
  const before = m15.session.levels.map((l) => l.label);
  feed.day.days = [{ t: Date.UTC(2026, 0, 1), o: 97_000, h: 98_000, l: 96_000, c: 97_500, v: 1 }, { t: Date.UTC(2026, 0, 5), o: 98_000, h: 101_000, l: 97_000, c: 100_000, v: 1 },
    { t: Date.UTC(2026, 0, 6), o: 99_000, h: 100_500, l: 98_500, c: 100_000, v: 1 }];
  feed.day.fives = path([100_300, 100_200, 99_900, 99_810, 99_950, 100_050, 100_000], { start: NOW - 7 * FIVE });
  feed.day.fetchedAt = NOW;
  feed.now = () => NOW;
  const labels = feed.levelMembers(NOW).map((l) => l.label);
  for (const want of ['H1 Open', 'M15 Open', 'M5 Open', 'Prev H1 High', 'Prev M15 Low', 'Prev M5 High', 'Swing Low H1', 'Daily Open', 'Weekly Open', 'Monthly Open']) assert.ok(labels.includes(want), want);
  // a list holds its own timeframe and the larger ones only: M15 never sees an M5 level
  const m15Members = feed.levelMembers(NOW, m15.tf.ms).map((l) => l.label);
  assert.ok(m15Members.includes('M15 Open') && !m15Members.some((l) => /\bM5\b|\bM1\b/.test(l)));
  const list = m15.levels({ current: 100_000 });
  assert.ok(list.length > 0);
  for (const z of list) {
    assert.ok(z.score >= 0 && z.score <= 100 && z.strength);
    assert.ok(Math.abs(z.dist) <= 4 * 400);
    assert.ok(!z.tfs.includes('M5') && !z.tfs.includes('M1'));
  }
  // Prev M15 Low (99,800) and the H1 swing low (99,805) are one zone: M15 + H1 confluence
  const low = list.find((z) => z.label.includes('Prev M15 Low'));
  assert.ok(low.label.includes('Swing Low H1'));
  assert.deepEqual(low.tfs, ['M15', 'H1']);
  assert.ok(low.mtf);
  assert.ok(low.reactions.heldN >= 1, 'price turned up from it');
  // the open: H1's only (the M15 and M5 candles opened at the same moment)
  const open = list.find((z) => z.label.includes('H1 Open'));
  assert.ok(!open.label.includes('M15 Open'));
  // M5: its own levels and every larger one, by the same rules, within its own reach
  const m5List = m5.levels({ current: 100_000 });
  assert.ok(m5List.some((z) => z.members.some((m) => m.label === 'Prev M5 High')));
  assert.ok(m5List.some((z) => z.tfs.includes('H1')) && m5List.some((z) => z.tfs.includes('M15')));
  assert.ok(!m5List.some((z) => z.tfs.includes('M1')));
  for (const z of m5List) assert.ok(Math.abs(z.dist) <= 4 * 150 && shownFor(z, 'M5'));
  // the candle's own levels (the meter's) did not change
  assert.deepEqual(m15.session.levels.map((l) => l.label), before);
  assert.ok(!m15.session.levels.some((l) => /Round|Weekly|Monthly/.test(l.label)));
});

test('M5 and M1 levels follow the M15 rules, one importance step (0.15) down each', () => {
  const prev = (tf) => importanceOf({ label: `Prev ${tf} High`, tf, role: 'prev' });
  // H8 30 → H4 25.5 → H1 21 → M15 16.5 → M5 12 → M1 7.5: the same 0.15 step of H8's importance
  const ladder = ['H8', 'H4', 'H1', 'M15', 'M5', 'M1'].map(prev);
  ladder.forEach((x, i) => assert.ok(Math.abs(x - 30 * (1 - 0.15 * i)) < 1e-9, String(x)));
  assert.ok(importanceOf({ label: 'M5 VWAP', tf: 'M5', role: 'vwap' }) > importanceOf({ label: 'M1 VWAP', tf: 'M1', role: 'vwap' }));
  // the list rule: a zone with only smaller timeframes is hidden unless it scores 50 or more
  const only = (tf, score) => ({ score, members: [{ label: `${tf} VWAP`, tf, role: 'vwap' }] });
  assert.ok(!shownFor(only('M1', 49), 'M5') && shownFor(only('M1', 50), 'M5'));
  assert.ok(!shownFor(only('M5', 40), 'M15') && shownFor(only('M5', 40), 'M5') && shownFor(only('M5', 40), 'M1'));
  assert.ok(shownFor(only('H8', 5), 'M1'));
  // confluence shows the timeframes from the smallest up
  const zones = buildZones([
    { price: 100_000, label: 'H1 VWAP', tf: 'H1', role: 'vwap' },
    { price: 100_003, label: 'M1 VWAP', tf: 'M1', role: 'vwap' },
    { price: 100_002, label: 'M5 POC', tf: 'M5', role: 'poc' },
  ], 10);
  assert.deepEqual(zones[0].tfs, ['M1', 'M5', 'H1']);
});

test('M15 Levels unchanged: the same list as the code before M5 and M1, with or without them', { timeout: 120_000 }, async () => {
  const { readFile } = await import('node:fs/promises');
  const want = JSON.parse(await readFile(new URL('./fixtures/m15-levels.json', import.meta.url), 'utf8'));
  const listOf = async (options) => {
    const feed = await fixedFeed(MarketDataManager, options);
    try {
      const m15 = feed.engines.M15;
      return { current: m15.session.current, zones: plainZones(m15.levels({ current: m15.session.current })), feed };
    } finally { feed.stop(); }
  };
  const all = await listOf({});
  assert.deepEqual(Object.keys(all.feed.engines), ['H8', 'H4', 'H1', 'M15', 'M5', 'M1']);
  assert.equal(all.current, want.current);
  assert.ok(want.zones.length >= 10);
  assert.deepEqual(all.zones, want.zones);
  // M5 and M1 running or not: M15's list is the same
  const alone = await listOf({ timeframes: ['M15'] });
  assert.deepEqual(Object.keys(alone.feed.engines), ['H8', 'H4', 'H1', 'M15']);
  assert.deepEqual(alone.zones, want.zones);
  // M5 and M1 have lists of their own, built the same way
  for (const id of ['M5', 'M1']) {
    const e = all.feed.engines[id];
    const list = e.levels({ current: e.session.current });
    assert.ok(list.length > 0, id);
    for (const z of list) assert.ok(z.score >= 0 && z.score <= 100 && z.strength && shownFor(z, id), id);
  }
});

test('M15 meter unchanged: the same score, rows and context as the code before M5 and M1', { timeout: 120_000 }, async () => {
  const { readFile } = await import('node:fs/promises');
  const { masterBias } = await import('../src/engine/masterBias.js');
  const want = JSON.parse(await readFile(new URL('./fixtures/m15-meter.json', import.meta.url), 'utf8'));
  const feed = await fixedFeed(MarketDataManager);
  try {
    const m15 = feed.engines.M15;
    const m = masterBias(m15.session.snapshot(), null, 'M15');
    const c = m15.session.context;
    const got = JSON.parse(JSON.stringify({ net: m.net, side: m.side, pointer: m.pointer, agree: m.agree, fast: m.fast, rows: m.rows,
      context: { atr: c.atr, prevHigh: c.prevHigh, levels: c.levels } }));
    const { note, ...rest } = want;
    assert.deepEqual(got, rest);
  } finally { feed.stop(); }
});
