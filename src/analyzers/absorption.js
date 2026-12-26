import { spreadOver } from './footprint.js';
import { M1_MS, M5_MS, M15_MS, TEST_ATR } from './levels.js';
import { flowNormalAt } from './volume.js';

/*
 * Level Absorption: how much came at the key level (src/analyzers/levels.js, only read) in the last three finished M5 candles, and whether price still closed on the level's own side. Pure.
 *  - What comes at it: the takers' volume against the level within TEST_ATR of it: the sellers' at a level that holds price up, the buyers' at one that holds it down.
 *  - `force`: that volume in times of what one side usually trades in a whole M5 candle at that hour (the volume engine's own normal).
 *  - The word, from the last close alone: 'THROUGH' (at least ABSORB.through beyond the level: sooner than the level engine calls it BROKEN), 'UNSURE' (beyond it by less), else 'ABSORBED' (at least ABSORB.hit came and it
 *    held) or 'LIGHT' (less came).
 *  - It is read from the finished M1 candles the page keeps anyway, a minute's volume spread evenly from its low to its high: from the seconds the word is the same 92.4 % of the times.
 * It says what has happened, not that a level will hold: within half an hour after ABSORBED the level was broken 48.6 % of the times (1,690 closes; mockups/footprint/README.md). Not a chance to win.
 */
/** candles: the timeframe's candles read; light: less than this is nobody; hit: from here on it is ABSORBED; through: a close this far (ATR) beyond the level. */
export const ABSORB = Object.freeze({ candles: 3, light: 0.15, hit: 1, through: 0.1 });

/**
 * m1, m15: finished candles ({ t, o, h, l, c, v, bv }, the oldest first); ms: the timeframe's candle (M5; M1 and M15 by the very same rule); T: the close of that timeframe it is read at;
 * level: { price, a: the timeframe's ATR }.
 * → { t: T, price, side: 1 held up from below, −1 held down from above, force, word }, or null: nobody came near, or not known (a candle missing, no normal volume yet).
 */
export function absorption({ m1, m15, T, level, ms = M5_MS }) {
  const { price, a } = level ?? {};
  if (!(price > 0) || !(a > 0) || !Number.isFinite(T)) return null;
  const NEED = (ABSORB.candles * ms) / M1_MS + 1; // M1 candles: the three candles' and the one before them
  let end = m1?.length ?? 0;
  while (end > 0 && m1[end - 1].t >= T) end--;
  const list = m1?.slice(Math.max(0, end - NEED), end) ?? [];
  if (list.length < NEED || list.some((b, i) => b.t !== T - (NEED - i) * M1_MS || !(b.h >= b.l) || !(b.v >= 0) || !(b.bv >= 0))) return null;
  const normal = (flowNormalAt(m15 ?? [], Math.floor((T - 1) / M15_MS) * M15_MS) * ms) / M5_MS; // (it is an M5 candle's)
  if (!(normal > 0)) return null;
  const side = list[0].c >= price ? 1 : -1, reach = TEST_ATR * a, buy = [0], sell = [0];
  for (const b of list.slice(1)) spreadOver(b, price - reach, 2 * reach, buy, sell);
  const force = (side > 0 ? sell[0] : buy[0]) / (normal / 2);
  if (!(force >= ABSORB.light)) return null;
  const beyond = (side * (price - list.at(-1).c)) / a;
  return { t: T, price, side, force, word: beyond >= ABSORB.through ? 'THROUGH' : beyond > 0 ? 'UNSURE' : force >= ABSORB.hit ? 'ABSORBED' : 'LIGHT' };
}
