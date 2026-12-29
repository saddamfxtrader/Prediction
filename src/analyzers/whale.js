import { FRAMES, opens } from './footprint.js';

/*
 * Whale Tracker: whether the big traders bought or sold more in the eight RUNNING candles from M1 to H4, and how much of all their trade was theirs. Pure.
 *  - "Big" is a whole second in which WHALE.usd dollars or more changed hands: the app does not keep single orders, and after a reload it could not know them. On every trade of 559 days (2025 and 2026 until 13 July)
 *    the side of such seconds was that of the real orders of 250,000 dollars or more in 93.5 and 92.8 of 100 windows of 5 minutes, and in 92.5 and 90.9 of 15 minutes (mockups/whale-tracker/README.md).
 *  - Each candle has its own lead, bought against sold; all eight count the same, so what was traded just now, in all eight, weighs most and what only H4 holds the least.
 *  - One order is not a crowd: each candle begins with WHALE.start dollars, half of them bought, half sold. A candle with one big second says little, one with twenty says what they did, one with none says nothing.
 *  - The mean of these eight, over the last minute: calm, and the same after a reload.
 *  - The side: who is ahead by WHALE.even or more; by less it is neither.
 * It says what has happened, and hardly anything of what comes (mockups/whale-mtf/README.md): price goes no more often to their side than to the other. Not a chance to win.
 */
export const WHALE = Object.freeze({ usd: 250_000, start: 1_000_000, even: 0.1, calm: 60_000, tick: 10_000 });
const COUNT = Object.keys(FRAMES).length;

/** big(T): what the big ones [bought, sold] from T until `now`, in dollars. → how far the buyers are ahead, −1 … 1: the mean of the eight candles that run then. */
export const leadOf = (big, now) => opens(now).reduce((s, T) => { const [b, a] = big(T); return s + (b - a) / (b + a + WHALE.start); }, 0) / COUNT;

/**
 * bigs: the big seconds from the running H4 candle's open on, the oldest first ({ t, buy, sell }, dollars); traded(T): all dollars from T until `end` (ms), where what is known ends.
 * → { side: 1 they bought more, −1 they sold more, 0 neither; share: the leading side's part, whole %, 50 … 100; buy, sell: their parts of all the dollars, 0 … 1, a mean of the eight candles' too, parted as `share` says }, or null: not known.
 */
export function whaleOf({ bigs, traded, end } = {}) {
  if (!bigs || !traded || !Number.isFinite(end)) return null;
  const until = (now) => (T) => { let buy = 0, sell = 0; for (let i = bigs.length - 1; i >= 0 && bigs[i].t >= T; i--) if (bigs[i].t < now) { buy += bigs[i].buy; sell += bigs[i].sell; } return [buy, sell]; };
  const starts = opens(end); let sum = 0, n = 0, part = 0;
  for (let now = end; now > starts.at(-1) && now >= end - WHALE.calm; now -= WHALE.tick) { sum += leadOf(until(now), now); n++; } // (nothing of the H4 candle before)
  for (const T of starts) { const all = traded(T), [b, a] = until(end)(T); if (all > 0) part += Math.min(1, (b + a) / all) / COUNT; }
  const lead = sum / n;
  if (!Number.isFinite(lead + part)) return null;
  return { side: Math.abs(lead) < WHALE.even ? 0 : Math.sign(lead), share: Math.round(50 * (1 + Math.abs(lead))), buy: (part * (1 + lead)) / 2, sell: (part * (1 - lead)) / 2 };
}
