/*
 * Whale Tracker: whether the big traders bought or sold more in the running M15 candle, and how much of all its trade was theirs. Pure.
 *  - Out of the 1-second bars the Footprint is made of (src/data/footFeed.js), nothing else: the app does not keep single orders, and after a reload it could not know them. So "big" is a whole second in
 *    which WHALE.usd dollars or more changed hands. On every trade of 559 days (2025 and 2026 until 13 July) the side of such seconds was that of the real orders of 250,000 dollars or more in 93.5 and 92.8
 *    of 100 windows of 5 minutes, and in 92.5 and 90.9 of 15 minutes (mockups/whale-tracker/README.md).
 *  - The side: who is ahead in those seconds by WHALE.even of their dollars or more; by less it is neither.
 * It says what has happened and nothing of what comes: when the big ones and the small ones were on opposite sides, price was on the big ones' side 15 minutes later 48.6 % (2025) and 45.8 % (2026) of
 * the times. Not a chance to win.
 */
export const WHALE = Object.freeze({ usd: 250_000, even: 0.1 });

/**
 * bars: the candle's 1-second bars ({ c, v, bv }).
 * → { side: 1 they bought more, −1 they sold more, 0 neither; share: the leading side's part of their dollars, whole %; buy, sell: their parts of all the candle's dollars, 0 … 1 }, or null: no such second, or not known.
 */
export function whaleOf(bars) {
  let all = 0, buy = 0, sell = 0;
  for (const b of bars ?? []) {
    const usd = b.v * b.c;
    all += usd;
    if (usd >= WHALE.usd) { buy += b.bv * b.c; sell += (b.v - b.bv) * b.c; }
  }
  const big = buy + sell;
  if (!(big > 0) || !Number.isFinite(all)) return null;
  const lead = (buy - sell) / big;
  return { side: Math.abs(lead) < WHALE.even ? 0 : Math.sign(lead), share: Math.round((100 * Math.max(buy, sell)) / big), buy: buy / all, sell: sell / all };
}
