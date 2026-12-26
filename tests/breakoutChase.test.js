import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BreakoutSound, chaseNow, BREAKOUT_TONES } from '../src/ui/sound.js';
import { DipFeed } from '../src/data/dipFeed.js';
import { moments } from '../research/dip/rule.mjs';

/*
 * The breakout's sound and DON'T CHASE: silent while the chart says it, and silent until it is known whether it does. At a quarter of an hour
 * M15's candle comes a second or two after M5's, and DON'T CHASE is read from both. Real BTCUSDT candles (mockups/trendlines/data/candles.json),
 * the app's own DipFeed, and what src/main.js hands to the sound, half a second at a time.
 */
const M5 = 300_000, M15 = 900_000, DATA = JSON.parse(readFileSync(new URL('../mockups/trendlines/data/candles.json', import.meta.url), 'utf8'));
const [FIVE, FIFTEEN] = ['M5', 'M15'].map((tf) => DATA[tf].map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })));
const done = (list, ms, T) => list.filter((b) => b.t + ms <= T).slice(-999);
const START = Math.max(FIVE[999].t, FIFTEEN[999].t), END = Math.min(FIVE.at(-1).t, FIFTEEN.at(-1).t);
const RULE = [...moments(FIVE, FIFTEEN)].filter(([T, x]) => T > START && T < END && x.card >= 0), said = new Map(RULE);
const first = (f) => RULE.find(([T, x]) => f(T, x))[0], quarter = (T) => T % M15 === 0, plain = (q) => FIVE.map((b) => b.t).find((T) => T > START && !said.has(T) && quarter(T) === q);
const CHASE = first((T, x) => x.kind === 'chase' && !quarter(T)), CHASE_Q = first((T, x) => x.kind === 'chase' && quarter(T)), DIP = first((T, x) => x.kind === 'dip' && !quarter(T)), DIP_Q = first((T, x) => x.kind === 'dip' && quarter(T));
const NONE = plain(false), NONE_Q = plain(true);

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
/** The page in the M5 candle opening at T, whose last one broke the range to the side dir. m15At: when M15's candle of that close comes. */
function page(T, dir, { m15At = T, storage = memory(), speaker = { played: [], play(notes) { this.played.push(notes); } } } = {}) {
  const state = { M15: { candles: done(FIFTEEN, M15, T - 1) } }, feed = new DipFeed({ structures: { state } }), sound = new BreakoutSound({ speaker, storage }), m5 = { history: done(FIVE, M5, T) };
  const tick = (now, { live = true, candles = m5 } = {}) => { // as src/main.js does it
    if (now >= m15At && state.M15.candles.at(-1).t !== Math.floor(T / M15) * M15 - M15) state.M15.candles = done(FIFTEEN, M15, T);
    return sound.check({ openTime: T, breakout: { t: T - M5, dir } }, M5, chaseNow({ now, live, m5: candles, m15: state.M15.candles, dip: live ? feed.value({ now, m5: candles }) : null }));
  };
  const run = (from, to) => { const at = []; for (let now = T + from; now < T + to; now += 500) { const d = tick(now); if (d) at.push([now - T, d]); } return at; };
  return { tick, run, played: speaker.played, speaker, storage };
}

test('between quarters DON\'T CHASE is known at once: silent then, whichever side broke; a DIP or nothing: it sounds at once, as ever', () => {
  for (const dir of [1, -1]) {
    const chase = page(CHASE, dir); assert.deepEqual(chase.run(0, M5), []); assert.deepEqual(chase.played, []);
    for (const T of [DIP, NONE]) { const p = page(T, dir); assert.deepEqual(p.run(0, M5), [[0, dir]]); assert.deepEqual(p.played, [BREAKOUT_TONES[dir]]); }
  }
});

test('at a quarter of an hour: not a sound before M15\'s candle is there; then none in DON\'T CHASE, once without it', () => {
  for (const dir of [1, -1]) for (const wait of [500, 2_000, 41_000]) {
    const chase = page(CHASE_Q, dir, { m15At: CHASE_Q + wait }); assert.deepEqual(chase.run(0, M5), []); assert.deepEqual(chase.played, []);
    for (const T of [DIP_Q, NONE_Q]) { const p = page(T, dir, { m15At: T + wait }); assert.deepEqual(p.run(0, wait), [], 'not known yet'); assert.deepEqual(p.run(wait, M5), [[wait, dir]]); assert.equal(p.played.length, 1); }
  }
  // M15's candle never comes: silent all through this candle, and no late sound in the next
  const p = page(NONE_Q, 1, { m15At: Infinity }); assert.deepEqual(p.run(0, M5), []);
  assert.equal(new BreakoutSound(p).check({ openTime: NONE_Q + M5, breakout: { t: NONE_Q - M5, dir: 1 } }, M5, false), 0);
});

test('the one kept silent stays so: also after a reload, and also should DON\'T CHASE no longer be said', () => {
  const p = page(CHASE_Q, 1, { m15At: CHASE_Q + 1_500 }); assert.deepEqual(p.run(0, 3_000), []);
  const again = page(CHASE_Q, 1, p); assert.deepEqual(again.run(3_000, M5), []);
  assert.equal(new BreakoutSound(p).check({ openTime: CHASE_Q, breakout: { t: CHASE_Q - M5, dir: 1 } }, M5, false), 0);
  assert.equal(new BreakoutSound(p).check({ openTime: CHASE_Q + M5, breakout: { t: CHASE_Q, dir: 1 } }, M5, false), 1, 'the next breakout is another one');
  assert.equal(p.played.length, 1);
  // one that only waited is not lost by a reload
  const q = page(NONE_Q, -1, { m15At: NONE_Q + 2_000 }); assert.deepEqual(q.run(0, 1_000), []);
  const later = page(NONE_Q, -1, q); assert.deepEqual(later.run(2_000, M5), [[2_000, -1]]);
});

test('while the data is not live, or M5\'s own candles are not there, it is not known: the sound waits', () => {
  for (const no of [{ live: false }, { candles: null }, { candles: { history: done(FIVE, M5, NONE - M5) } }]) {
    const p = page(NONE, 1); assert.equal(p.tick(NONE + 500, no), 0); assert.equal(p.played.length, 0); assert.equal(p.tick(NONE + 1_000), 1);
  }
});

test('known or not: exactly when the feed has all it reads DON\'T CHASE from', () => {
  const T = CHASE_Q, all = { now: T + 2_000, live: true, m5: { history: done(FIVE, M5, T) }, m15: done(FIFTEEN, M15, T), dip: { kind: 'chase' } };
  assert.equal(chaseNow(all), true); assert.equal(chaseNow({ ...all, dip: { kind: 'chase', late: true } }), true, 'the whole candle long');
  assert.equal(chaseNow({ ...all, dip: null }), false); assert.equal(chaseNow({ ...all, dip: { kind: 'dip' } }), false);
  for (const no of [{ live: false }, { m5: null }, { m5: { history: [] } }, { m5: { history: done(FIVE, M5, T - M5) } }, { m15: null }, { m15: [] }, { m15: done(FIFTEEN, M15, T - 1) }, { now: T - 1 }, { now: T + M5 }, { now: NaN }]) assert.equal(chaseNow({ ...all, ...no }), null, JSON.stringify(Object.keys(no)));
  assert.equal(chaseNow(), null);
});

test('src/main.js hands it the feed\'s own word and the candles it is read from, before the other sounds', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('  breakoutSound.check(m5.session, m5.tf.ms, chaseNow({ now: market.now(), live: isLive(m5), m5: m5Candles(m5), m15: structures.state.M15?.candles, dip: dipNow(m5) }));\n'));
  assert.equal(main.split('breakoutSound.check(').length, 2);
  const at = ['breakoutSound.check(', 'confirmedSound.check(', 'dipSound.check(', 'fiveSound.check('].map((s) => main.indexOf(s)); assert.deepEqual(at, [...at].sort((a, b) => a - b));
});
