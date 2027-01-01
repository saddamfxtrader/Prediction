import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dipReading, DIP } from '../src/analyzers/dip.js';
import { DipFeed, DIP_LATE_MS } from '../src/data/dipFeed.js';
import { moments, DIP as MEASURED } from '../research/dip/rule.mjs';

/*
 * DIP and DON'T CHASE: the reading (src/analyzers/dip.js) and its feed. The app shows neither any more; a paper test reads both files until 22 January 2027. The reading is held against the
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

test('the app has nothing of it: no plate, no field, no sound, and nothing waits for it', () => {
  for (const f of ['src/main.js', 'src/ui/pipDraw.js', 'src/ui/fiveDraw.js', 'src/ui/smcDraw.js', 'src/ui/sound.js']) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /dipDraw|DipFeed|dipFeed|DipSound|chaseNow|DON'T CHASE|STRONG DIP/, f);
});
