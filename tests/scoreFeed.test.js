import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ScoreFeed } from '../src/data/scoreFeed.js';
import { SCORE_MS, scoreStructure, sideAhead, scoreHistory, strengthStep } from '../src/analyzers/structureScore.js';
import { aggregateBars } from '../src/data/barBuilder.js';
import { MarketDataManager } from '../src/data/marketData.js';
import { CandleSession } from '../src/session/candleSession.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * The structure score's data (src/data/scoreFeed.js): read from the candles other feeds keep, new once a candle has closed and come, never
 * inside a candle, with no request of its own; dashes while it is not known. Real BTCUSDT candles (mockups/trendlines/data/candles.json).
 */
const MIN = 60_000, DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const LIST = Object.fromEntries(['M1', 'M5', 'M15'].map((tf) => [tf, DATA[tf].map(([t, o, h, l, c, v, , bv]) => ({ t, o, h, l, c, v, bv }))]));
const closed = (tf, at, n = 999) => LIST[tf].filter((b) => b.t + SCORE_MS[tf] <= at).slice(-n);
const NOTHING = { bullPct: null, bearPct: null, step: 0, lit: 0 };
const T = LIST.M15[2400].t; // a close of all three
/** A feed over the kept candles of a structure feed as they are at `at`. */
function setup(at) {
  const state = { M1: { candles: closed('M1', at) }, M15: { candles: closed('M15', at) } }, structures = { state };
  return { state, feed: new ScoreFeed({ structures }), m5: closed('M5', at) };
}

test('the two cards: the engine\'s own percents, evidence and side ahead, nothing else', () => {
  const seen = new Set();
  for (let k = 0; k < 40; k++) {
    const at = T + k * 137 * MIN, { state, feed, m5 } = setup(at), C = { M1: state.M1.candles, M5: m5, M15: state.M15.candles }, s = scoreStructure({ candles: C, asOf: at });
    const x = feed.value({ now: at + 3_000, m5 });
    assert.deepEqual(x, { bullPct: s.bullPct, bearPct: s.bearPct, step: strengthStep(s.strength), lit: sideAhead(Object.fromEntries(Object.entries(C).map(([tf, l]) => [tf, scoreHistory(l, tf)])), at) });
    assert.equal(x.bullPct + x.bearPct, 100); seen.add(x.lit).add(`step ${x.step}`);
    assert.deepEqual(feed.explain(), s, 'and why: the whole ledger');
  }
  assert.ok(seen.has(1) && seen.has(-1) && seen.size >= 4, [...seen].join());
});

test('once per closed candle: inside a minute the very same object, without working anything out again', () => {
  const { state, feed, m5 } = setup(T), first = feed.value({ now: T + 2_000, m5 });
  for (const s of [5, 20, 40, 59.9]) assert.equal(feed.value({ now: T + s * 1000, m5 }), first);
  // the minute is over but its candle has not come yet: the time stays that of the candles
  assert.equal(feed.value({ now: T + 60_500, m5 }), first); assert.equal(feed.last.asOf, T);
  // it comes: only M1 is read again
  const kept = { ...feed.histories }; state.M1 = { candles: closed('M1', T + MIN) };
  feed.value({ now: T + 61_500, m5 });
  assert.equal(feed.last.asOf, T + MIN); assert.notEqual(feed.histories.M1, kept.M1); assert.equal(feed.histories.M5, kept.M5); assert.equal(feed.histories.M15, kept.M15);
});

test('a close of M5 and M15 with M1: each counts from the moment it has come, with no jump back', () => {
  const at = T + 15 * MIN, { state, feed, m5 } = setup(at - MIN); feed.value({ now: at - 30_000, m5 });
  const a = feed.value({ now: at + 1_000, m5 }); // nothing has come yet: as before
  assert.equal(feed.last.asOf, at - MIN); assert.ok(a.bullPct !== null);
  state.M1 = { candles: closed('M1', at) }; assert.ok(feed.value({ now: at + 2_000, m5 }).bullPct !== null, 'M5 and M15 a few seconds behind: still a percent'); assert.equal(feed.last.asOf, at);
  assert.ok(feed.explain().ledger.every((q) => !q.reasons.includes('#60')), 'and nothing is halved for it');
  state.M15 = { candles: closed('M15', at) }; const b = feed.value({ now: at + 3_000, m5: closed('M5', at) });
  assert.deepEqual([b.bullPct], [scoreStructure({ candles: { M1: closed('M1', at), M5: closed('M5', at), M15: closed('M15', at) }, asOf: at }).bullPct]);
});

test('not known: dashes, never a made-up 50 / 50; and it comes back', () => {
  const { state, feed, m5 } = setup(T);
  for (const x of [new ScoreFeed().value({ now: T, m5 }), new ScoreFeed({ structures: {} }).value({ now: T, m5: null }), feed.value({ now: T }), feed.value(), feed.value({ now: NaN, m5 })]) assert.deepEqual(x, NOTHING);
  assert.equal(new ScoreFeed().explain(), null);
  assert.ok(feed.value({ now: T + 1000, m5 }).bullPct !== null);
  // the page slept: every candle is old
  assert.deepEqual(feed.value({ now: T + 3 * 3_600_000, m5 }), NOTHING);
  // without M1 for a while the other two still say it, by the clock's minute
  state.M1 = { candles: [] }; assert.ok(feed.value({ now: T + 5_000, m5 }).bullPct !== null); assert.equal(feed.last.asOf, T);
  assert.deepEqual(feed.value({ now: T + 30 * MIN, m5 }), NOTHING, 'M5 six candles behind');
  assert.ok(Object.isFrozen(feed.value({ now: T + 30 * MIN, m5 })));
});

test('the candles of the other feeds are only read', () => {
  const { state, feed, m5 } = setup(T), freeze = (l) => Object.freeze(l.map((b) => Object.freeze({ ...b })));
  state.M1 = Object.freeze({ candles: freeze(state.M1.candles) }); state.M15 = Object.freeze({ candles: freeze(state.M15.candles) });
  assert.ok(feed.value({ now: T + 1000, m5: freeze(m5) }).bullPct !== null);
  const src = readFileSync(new URL('../src/data/scoreFeed.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const bad of ['fetch', 'Date.', 'exchange', 'WebSocket', 'setTimeout', 'setInterval', 'localStorage', 'Math.random']) assert.ok(!src.includes(bad), bad);
});

test('the M5 engine\'s context has its finished candles whole, volumes too, with no request of its own', async () => {
  const calls = [], rec = (name) => async () => { calls.push(name); return []; };
  const feed = new MarketDataManager({ onChange: () => {}, exchange: { klines: rec('klines'), klineRange: rec('klineRange'), serverTime: async () => Date.now() } }), m5 = feed.engines.M5, ms = TIMEFRAMES.M5.ms;
  const open0 = Date.UTC(2026, 0, 5, 8, 5), next0 = open0 + ms, kept = [];
  m5.session = new CandleSession(open0, 100_000, null, 'M5'); m5.synced = true; m5.builder.reset(next0, 100_000); // the running session, about to end
  for (let t = open0, p = 100_000; t < next0; t += 1000) { const o = p; p += Math.sin(t / 7000) * 3; kept.push({ t, o, h: Math.max(o, p) + 1, l: Math.min(o, p) - 1, c: p, v: 0.5, bv: 0.3, n: 3 }); }
  for (const b of kept) feed.seconds.bars.set(b.t, b);
  const old = Array.from({ length: 450 }, (_, i) => ({ t: open0 - (450 - i) * ms, o: 100_000, h: 100_020, l: 99_980, c: 100_000, v: 30, bv: 15, n: 9 }));
  m5.pre = { openTime: next0, at: next0 - 30_000, bars: { candles: [...old, { t: open0, o: 100_000, h: 100_001, l: 99_999, c: 100_000, v: 1, bv: 1, n: 1 }] } };
  feed.now = () => next0 + 200; feed.socket.onMessage('aggTrade', { a: 1, p: '100123', q: '0.4', T: next0 + 100, E: next0 + 100, m: false, f: 1, l: 1 });
  for (const end = Date.now() + 2000; !(m5.synced && !m5.syncing);) { assert.ok(Date.now() < end, 'timed out'); await new Promise((r) => setTimeout(r, 5)); }
  assert.deepEqual(calls, [], 'no request');
  assert.deepEqual(m5.ctx.closed, [...old, aggregateBars(kept, ms)[0]], 'the candle just closed among them, from the live trades');
  assert.deepEqual(m5.ctx.closed.map(({ t, o, h, l, c }) => ({ t, o, h, l, c })), m5.ctx.history, 'the chart\'s own candles');
  assert.ok(m5.ctx.closed.every((b) => b.v > 0 && b.bv > 0) && m5.ctx.closed.at(-1).t < m5.ctx.openTime, 'the running one is not');
});
