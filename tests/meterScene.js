import { readFileSync } from 'node:fs';
import { TimesFeed, TIMES, TIMES_ASKED } from '../src/data/timesFeed.js';
import { structureOf } from '../src/analyzers/structure.js';

/*
 * What the meter's tests share: real BTCUSDT candles (mockups/trendlines/data/candles.json), an exchange that gives them, and what the app's feeds said at eight real moments (mockups/lean-meter/data/moments.json).
 */
const read = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')), DATA = read('mockups/trendlines/data/candles.json');
export const MIN = 60_000, REAL = Object.fromEntries(['M1', 'M5', 'M15'].map((id) => [id, DATA[id].map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }))]));
export const MOMENTS = read('mockups/lean-meter/data/moments.json');
/** Candles of ms made of smaller ones; a first one that is not whole is left out. */
export function joined(list, ms) {
  const out = new Map();
  for (const b of list) { const t = b.t - (b.t % ms), x = out.get(t); if (!x) out.set(t, { t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, first: b.t }); else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; } }
  return [...out.values()].filter((b) => b.first === b.t).map(({ first, ...b }) => b);
}
const MS = Object.fromEntries(TIMES.map((tf) => [tf.id, tf.ms]));
export const LISTS = { ...REAL, M3: joined(REAL.M1, MS.M3), ...Object.fromEntries(['M30', 'H1', 'H2', 'H4'].map((id) => [id, joined(REAL.M15, MS[id])])) };
/** The newest finished candles of a timeframe at the time `now`. */
export const done = (id, now, n = 999) => LISTS[id].filter((b) => b.t + MS[id] <= now).slice(-n);

/** The meter's feed at the time env.now, with everything it reads: env.asked keeps what was asked of the exchange. */
export function scene(now) {
  const env = { now, asked: [], changes: 0 }, name = Object.fromEntries(Object.entries(TIMES_ASKED).map(([id, i]) => [i, id]));
  const exchange = { klines: async (interval, { limit }) => { env.asked.push([interval, limit]); const id = name[interval]; return LISTS[id].filter((b) => b.t <= env.now).slice(-limit); } };
  env.state = Object.fromEntries(['M1', 'M15'].map((id) => [id, { candles: done(id, now) }]));
  const structures = { state: env.state, value: () => Object.fromEntries(['M1', 'M15'].map((id) => [id, structureOf(env.state[id].candles, MS[id])])) };
  env.feed = new TimesFeed({ structures, now: () => env.now, onChange: () => { env.changes++; }, exchange }); env.m5 = done('M5', now); env.smc = structureOf(env.m5, MS.M5);
  env.ask = async () => { env.feed.asked.tick(); await new Promise((r) => setImmediate(r)); };
  env.value = (more = {}) => env.feed.value({ m5: env.m5, smc: env.smc, ...more });
  /** Drawn as often as it takes until every timeframe has been read. */
  env.whole = () => { let v; for (let i = 0; i < 8; i++) v = env.value(); return v; };
  return env;
}
