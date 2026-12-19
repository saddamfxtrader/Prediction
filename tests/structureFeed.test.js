import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StructureFeed, STRUCTURE_TIMEFRAMES, STRUCTURE_CANDLES, STRUCTURE_KEPT, STRUCTURE_AFTER_CLOSE_MS, STRUCTURE_OVERLAP, STRUCTURE_RETRY_MS, STRUCTURE_LIMITED_MS,
  mergeCandles, candlesWanted,
} from '../src/data/structureFeed.js';
import { structureOf } from '../src/analyzers/structure.js';
import { TIMEFRAMES } from '../src/config.js';

/*
 * The E / I structure of M1 and M15 for the floating window (src/data/structureFeed.js): each is
 * read from its own finished candles with the M5 engine's rules. The first request asks for the
 * whole history, later ones only for the few new candles; the reading must always be the same as
 * reading the whole history again. A fake exchange serves a market whose every candle depends only
 * on its open time, so any window of it is a slice of the same series.
 */
const MS = { '1m': 60_000, '15m': 900_000 };
const MIN = 60_000;
/** A close of both timeframes, 2 s ago. */
const T0 = 15 * MIN * 2_000_000;

/** The candle of `interval` that opened at t: large and small waves, so both levels of structure break often. */
const candleAt = (interval, t) => {
  const ms = MS[interval], i = t / ms;
  const mid = (x) => 100_000 + 700 * Math.sin((2 * Math.PI * x) / 45) + 120 * Math.sin((2 * Math.PI * x) / 7) + 40 * Math.sin((2 * Math.PI * x) / 2.9);
  const o = mid(i - 1), c = mid(i);
  return { t, o, h: Math.max(o, c) + 15, l: Math.min(o, c) - 15, c, v: 10, bv: 5, n: 4 };
};
const openOf = (interval, now) => Math.floor(now / MS[interval]) * MS[interval];
/** The `n` newest finished candles at `now` (the running one is not among them). */
const finished = (interval, now, n = STRUCTURE_KEPT) => {
  const open = openOf(interval, now);
  return Array.from({ length: n }, (_, k) => candleAt(interval, open - (n - k) * MS[interval]));
};

/** A feed over a fake exchange; `ex` is the exchange's behaviour, `asked` every request. */
function setup(start = T0 + 2_000) {
  const env = { now: start, asked: [], changes: 0 };
  env.ex = { fail: null, lag: 0, short: false, hold: null };
  const exchange = {
    async klines(interval, { limit }) {
      env.asked.push({ interval, limit });
      if (env.ex.hold) await env.ex.hold;
      const fail = env.ex.fail?.(interval);
      if (fail) throw fail;
      const open = openOf(interval, env.now), ms = MS[interval];
      // the newest `limit` candles, the running one at the end, as Binance gives them; a lagging exchange lacks the newest finished ones
      const n = env.ex.short ? 2 : limit;
      const out = Array.from({ length: n }, (_, k) => candleAt(interval, open - (n - 1 - k) * ms));
      return env.ex.lag ? out.filter((b) => b.t < open - env.ex.lag * ms || b.t >= open) : out;
    },
  };
  env.feed = new StructureFeed({ now: () => env.now, exchange, onChange: () => { env.changes++; } });
  env.step = async (ms = 0) => { env.now += ms; env.feed.tick(); await new Promise((r) => setTimeout(r, 0)); };
  env.asks = (interval) => env.asked.filter((a) => a.interval === interval).map((a) => a.limit);
  return env;
}

test('constants: M1 and M15 (M5 is the engine\'s), the same history as M5, a short wait after a close', () => {
  assert.deepEqual(STRUCTURE_TIMEFRAMES.map((t) => [t.id, t.interval, t.ms]), [['M1', '1m', 60_000], ['M15', '15m', 900_000]]);
  assert.equal(STRUCTURE_CANDLES, TIMEFRAMES.M5.structureCandles);
  assert.equal(STRUCTURE_CANDLES, 1000);
  assert.equal(STRUCTURE_KEPT, 999, 'the newest 1000 asked for, the running one among them');
  assert.ok(STRUCTURE_AFTER_CLOSE_MS > 0 && STRUCTURE_AFTER_CLOSE_MS < 5000);
  assert.ok(STRUCTURE_OVERLAP >= 2);
  assert.ok(STRUCTURE_LIMITED_MS > STRUCTURE_RETRY_MS);
});

test('mergeCandles: by open time, a fresh candle replaces its old copy, oldest first, the newest `keep`', () => {
  const b = (t, c = 1) => ({ t, c });
  assert.deepEqual(mergeCandles([b(1), b(2), b(3)], [b(3, 9), b(4)]), [b(1), b(2), b(3, 9), b(4)]);
  assert.deepEqual(mergeCandles([], [b(5), b(2), b(3)]), [b(2), b(3), b(5)]);
  assert.deepEqual(mergeCandles([b(1), b(2), b(3), b(4)], [b(5)], 3), [b(3), b(4), b(5)]);
  assert.deepEqual(mergeCandles([b(1)], []), [b(1)]);
  assert.deepEqual(mergeCandles([], []), []);
  const kept = [b(1), b(2)];
  mergeCandles(kept, [b(3)]);
  assert.deepEqual(kept, [b(1), b(2)], 'the kept list is not changed');
});

test('candlesWanted: the whole history at first, then the missing ones, the overlap and the running candle', () => {
  const ms = 60_000, open = 10_000 * ms;
  assert.equal(candlesWanted(null, open, ms), STRUCTURE_CANDLES);
  // the newest finished one we have is the one just before the running candle: nothing missing
  assert.equal(candlesWanted(open - ms, open, ms), STRUCTURE_OVERLAP + 1);
  assert.equal(candlesWanted(open - 2 * ms, open, ms), 1 + STRUCTURE_OVERLAP + 1);
  assert.equal(candlesWanted(open - 11 * ms, open, ms), 10 + STRUCTURE_OVERLAP + 1);
  // most of the history missing: ask for all of it
  assert.equal(candlesWanted(open - (STRUCTURE_CANDLES - STRUCTURE_OVERLAP) * ms, open, ms), STRUCTURE_CANDLES);
  assert.equal(candlesWanted(open - 5 * STRUCTURE_CANDLES * ms, open, ms), STRUCTURE_CANDLES);
  assert.ok(candlesWanted(open - 3 * ms, open, ms) < STRUCTURE_CANDLES);
});

test('first load: the whole history of each timeframe, only finished candles, the same reading as structureOf', async () => {
  const e = setup();
  assert.deepEqual(e.feed.value(), { M1: null, M15: null }, 'nothing known yet');
  await e.step();
  assert.deepEqual(e.asked, [{ interval: '1m', limit: STRUCTURE_CANDLES }, { interval: '15m', limit: STRUCTURE_CANDLES }]);
  const v = e.feed.value();
  for (const id of ['M1', 'M15']) {
    const tf = STRUCTURE_TIMEFRAMES.find((t) => t.id === id);
    const own = finished(tf.interval, e.now);
    assert.deepEqual(v[id], structureOf(own, tf.ms), `${id}: its own finished candles`);
    assert.equal(e.feed.state[id].candles.length, STRUCTURE_KEPT);
    assert.equal(e.feed.state[id].candles.at(-1).t, openOf(tf.interval, e.now) - tf.ms, `${id}: the running candle is not counted`);
    assert.ok(v[id].internal && v[id].external);
    assert.ok(v[id].internal.bos !== 0 || v[id].internal.choch !== 0, `${id}: the market has breaks`);
  }
  assert.equal(e.changes, 2, 'one change a timeframe');
});

test('each close asks only for the few new candles; the reading is always the whole history\'s', async () => {
  const e = setup();
  await e.step();
  e.asked.length = 0;
  // the next 400 minutes, a minute at a time: 26 closes of M15
  const before = {};
  for (let i = 0; i < 400; i++) {
    await e.step(MIN);
    // ages are counted in the timeframe's own candles: a break that stands is one candle older at each close (a minute for M1, a quarter hour for M15)
    for (const id of ['M1', 'M15']) {
      const x = e.feed.value()[id].internal, old = before[id];
      if (old && x.bosT === old.bosT) assert.equal(x.bosAge, old.bosAge + (e.feed.state[id].last === old.last ? 0 : 1), `${id} after ${i + 1} min: one candle older per close`);
      before[id] = { bosT: x.bosT, bosAge: x.bosAge, last: e.feed.state[id].last };
    }
    for (const [id, interval, ms] of [['M1', '1m', 60_000], ['M15', '15m', 900_000]]) {
      assert.deepEqual(e.feed.value()[id], structureOf(finished(interval, e.now), ms), `${id} after ${i + 1} min`);
    }
  }
  assert.equal(e.asks('1m').length, 400, 'M1: once a minute');
  assert.equal(e.asks('15m').length, 26, 'M15: once a close');
  assert.ok(e.asks('1m').every((n) => n === STRUCTURE_OVERLAP + 2), `M1 asks ${[...new Set(e.asks('1m'))]}`);
  assert.ok(e.asks('15m').every((n) => n === STRUCTURE_OVERLAP + 2), `M15 asks ${[...new Set(e.asks('15m'))]}`);
  assert.equal(e.feed.state.M1.candles.length, STRUCTURE_KEPT, 'the history stays as long as it was');
});

test('nothing is asked inside a candle, nor twice for one close', async () => {
  const e = setup();
  await e.step();
  e.asked.length = 0;
  for (let i = 0; i < 50; i++) await e.step(1000); // 50 s: no close of either
  assert.deepEqual(e.asked, []);
  await e.step(10_000); // the next minute, 2 s in
  assert.deepEqual(e.asked.map((a) => a.interval), ['1m']);
  await e.step(5000);
  await e.step(5000);
  assert.deepEqual(e.asked.map((a) => a.interval), ['1m'], 'asked once for that close');
});

test('a candle is asked for only after it has closed (not at the close itself)', async () => {
  const e = setup(T0 + MIN - 100); // 0.1 s before the next close of M1
  await e.step();
  assert.deepEqual(e.asks('1m'), [STRUCTURE_CANDLES], 'the first load, whenever it is');
  e.asked.length = 0;
  e.now = T0 + MIN + 100; // just closed: the exchange may not have it yet
  await e.step();
  assert.deepEqual(e.asked, [], 'the candle closed 0.1 s ago');
  await e.step(STRUCTURE_AFTER_CLOSE_MS);
  assert.deepEqual(e.asks('1m'), [STRUCTURE_OVERLAP + 2]);
});

test('a candle the exchange does not have yet: the old reading stays, asked again after the retry time', async () => {
  const e = setup();
  await e.step();
  const before = e.feed.value().M1;
  e.asked.length = 0;
  e.ex.lag = 1; // the newest finished candle is missing
  await e.step(MIN);
  assert.deepEqual(e.asks('1m'), [STRUCTURE_OVERLAP + 2]);
  assert.deepEqual(e.feed.value().M1, before, 'one candle old: still shown, unchanged');
  await e.step(STRUCTURE_RETRY_MS - 1000);
  assert.equal(e.asks('1m').length, 1, 'not before the retry time');
  e.ex.lag = 0;
  await e.step(1000);
  assert.equal(e.asks('1m').length, 2, 'asked again');
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000));
});

test('a failed request is asked again after STRUCTURE_RETRY_MS; a rate limit waits a minute; one timeframe failing does not stop the other', async () => {
  const e = setup();
  await e.step();
  e.asked.length = 0;
  e.ex.fail = (interval) => (interval === '1m' ? new Error('down') : null);
  await e.step(MIN);
  assert.deepEqual(e.asked.map((a) => a.interval), ['1m'], 'M1 asked, failed');
  await e.step(STRUCTURE_RETRY_MS - 1);
  assert.equal(e.asks('1m').length, 1, 'not yet');
  await e.step(1);
  assert.equal(e.asks('1m').length, 2, 'at the retry time');
  // M15 closes meanwhile and is read although M1 is failing
  e.now = T0 + 15 * MIN + 2_000;
  await e.step();
  assert.deepEqual(e.feed.value().M15, structureOf(finished('15m', e.now), 900_000));
  // a rate limit: a minute
  const limited = new Error('429');
  limited.rateLimited = true;
  e.ex.fail = (interval) => (interval === '1m' ? limited : null);
  e.now += 16 * MIN;
  await e.step();
  const n = e.asks('1m').length;
  await e.step(STRUCTURE_LIMITED_MS - 1000);
  assert.equal(e.asks('1m').length, n, 'still waiting');
  e.ex.fail = null;
  await e.step(1000);
  assert.equal(e.asks('1m').length, n + 1, 'a minute later');
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000), 'and read');
});

test('two candles old, a reading is not shown any more; a new one shows again', async () => {
  const e = setup();
  await e.step();
  e.ex.fail = () => new Error('down');
  for (const [k, shown] of [[0, true], [1, true], [2, false], [3, false]]) {
    e.now = T0 + 2_000 + k * MIN;
    assert.equal(e.feed.value().M1 !== null, shown, `${k} min on: ${shown ? 'shown' : 'not shown'}`);
  }
  assert.ok(e.feed.value().M15, 'M15 is a quarter hour candle: still fresh');
  e.now = T0 + 2_000 + 3 * 15 * MIN;
  assert.equal(e.feed.value().M15, null, 'more than two M15 candles old');
  e.ex.fail = null;
  await e.step();
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000), 'back: the missed candles read, the whole history\'s reading');
  assert.deepEqual(e.feed.value().M15, structureOf(finished('15m', e.now), 900_000));
});

test('a long time away: only the missing candles and the overlap are asked for, and the reading is still the whole history\'s', async () => {
  const e = setup();
  await e.step();
  e.asked.length = 0;
  await e.step(90 * MIN); // away for an hour and a half
  assert.deepEqual(e.asks('1m'), [90 + STRUCTURE_OVERLAP + 1], 'the 90 closes it missed, the overlap and the running candle');
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000));
  assert.deepEqual(e.feed.value().M15, structureOf(finished('15m', e.now), 900_000));
  e.asked.length = 0;
  await e.step(7 * 24 * 60 * MIN); // away for a week: most of the history is missing, so all of it again
  assert.deepEqual(e.asks('1m'), [STRUCTURE_CANDLES]);
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000));
});

test('new candles that do not join the history: it is dropped and read whole', async () => {
  const e = setup();
  await e.step();
  e.asked.length = 0;
  e.ex.short = true; // the exchange answers with its newest two only, however many were asked for
  await e.step(10 * MIN);
  assert.equal(e.asks('1m').length, 1);
  assert.equal(e.feed.state.M1.last, null, 'the history is dropped');
  assert.equal(e.feed.value().M1, null, 'nothing shown that cannot be trusted');
  e.ex.short = false;
  await e.step();
  assert.deepEqual(e.asks('1m'), [10 + STRUCTURE_OVERLAP + 1, STRUCTURE_CANDLES], 'then asked for the whole history');
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000));
  assert.equal(e.feed.state.M1.candles.length, STRUCTURE_KEPT);
});

test('a request in flight is not asked again; the run goes on after it ends', async () => {
  const e = setup();
  let release;
  e.ex.hold = new Promise((r) => { release = r; });
  e.feed.tick();
  e.feed.tick();
  e.now += 1000;
  e.feed.tick();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(e.asked.map((a) => a.interval), ['1m', '15m'], 'one request each');
  release();
  e.ex.hold = null;
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(e.feed.value().M1 && e.feed.value().M15);
  assert.equal(e.feed.state.M1.busy, false);
});

test('a garbage answer does not stop the feed or show a wrong reading', async () => {
  const e = setup();
  e.ex.fail = null;
  const real = e.feed.rest.klines;
  e.feed.rest = { klines: async (i, o) => { e.asked.push({ interval: i, limit: o.limit }); return []; } };
  await e.step();
  assert.deepEqual(e.feed.value(), { M1: null, M15: null }, 'no candles: nothing shown');
  assert.equal(e.changes, 0);
  e.feed.rest = { klines: real };
  await e.step(STRUCTURE_RETRY_MS);
  assert.deepEqual(e.feed.value().M1, structureOf(finished('1m', e.now), 60_000));
});

test('start(): ticks at once and every second after that; the timer can be stopped', async () => {
  const e = setup();
  const timers = [];
  const { setInterval: realSet } = globalThis;
  globalThis.setInterval = (fn, ms) => { timers.push(ms); return realSet(fn, 1e9); };
  try {
    e.feed.start();
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(timers, [1000]);
    assert.equal(e.asked.length, 2, 'the first tick is at once');
  } finally {
    globalThis.setInterval = realSet;
    clearInterval(e.feed.timer);
  }
});
