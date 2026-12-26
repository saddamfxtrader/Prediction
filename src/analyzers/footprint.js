/*
 * Footprint: at which prices of a candle (the app: the running M15 candle, src/data/footFeed.js) the aggressive buyers bought more, and at which the aggressive sellers sold more. Pure.
 *  - The candle from its low to its high is cut into ROWS equal steps. `buy`: what takers bought there (bv), `sell`: what takers sold there (v − bv).
 *  - It is made of the 1-second bars the app keeps (src/store/secondStore.js), not of every trade: a second's volume is spread evenly from its low to its high. Against the real trades of six days of
 *    2026 (2,304 readings of running M15 candles, mockups/footprint/tools/true15.py) the busiest step was the same one or the next 93 % of the times, who was ahead in a step was right for 91 % of the
 *    volume, and a step's % was off by 2.6 points in the middle (out of M1 candles it would be 6.5).
 *  - The word: 'BUYERS' / 'SELLERS' (one side is ahead by FOOT.side of all the volume), 'EVEN', or 'TRAPPED': one side was well ahead at its own end of the candle (buyers at the top, sellers at the
 *    bottom) and the candle's last price is far from there.
 * It says what has happened and nothing of what comes: after an M15 candle that closed TRAPPED the next one went against the stuck side 48.0 % of the times (1,751 candles; mockups/footprint/README.md).
 * Not a chance to win.
 */
export const ROWS = 8;
/** side: this share of the volume ahead is a side; top: so many steps are an end; stuck: a side's lead there, as a share of all the volume; back: the last price is within this share of the far end. Set by how often each word is said. */
export const FOOT = Object.freeze({ side: 0.12, top: 3, stuck: 0.06, back: 0.4 });

/** Adds one bar's ({ h, l, v, bv }) buys and sells to steps of height `step` from the price `lo` up; what lies outside them goes to none. */
export function spreadOver(b, lo, step, buy, sell) {
  if (!(b.v > 0)) return;
  const n = buy.length, sold = b.v - b.bv, high = b.h - b.l;
  if (high <= 0) { // all of it at one price
    let i = Math.floor((b.l - lo) / step);
    if (i === n && b.l <= lo + n * step * (1 + 1e-12)) i = n - 1; // the very top belongs to the last step
    if (i >= 0 && i < n) { buy[i] += b.bv; sell[i] += sold; }
    return;
  }
  for (let i = Math.max(0, Math.floor((b.l - lo) / step)); i < n && lo + i * step < b.h; i++) {
    const share = (Math.min(b.h, lo + (i + 1) * step) - Math.max(b.l, lo + i * step)) / high;
    if (share > 0) { buy[i] += share * b.bv; sell[i] += share * sold; }
  }
}

/**
 * bars: the candle's 1-second bars ({ o, h, l, c, v, bv }), the oldest first.
 * → { lo, hi, c, buy, sell (ROWS numbers each, the lowest price first), poc: the busiest step, word, side: 1 the buyers, −1 the sellers (TRAPPED: who is stuck), 0 }, or null: no volume or no height.
 */
export function footprint(bars) {
  let hi = -Infinity, lo = Infinity, bought = 0, all = 0;
  for (const b of bars ?? []) if (b.v > 0) { hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); bought += b.bv; all += b.v; }
  if (!(all > 0) || !(hi > lo) || !Number.isFinite(hi - lo + bought)) return null;
  const step = (hi - lo) / ROWS, buy = new Array(ROWS).fill(0), sell = new Array(ROWS).fill(0), c = bars.at(-1).c;
  for (const b of bars) spreadOver(b, lo, step, buy, sell);
  let poc = 0, top = 0, bottom = 0;
  for (let i = 1; i < ROWS; i++) if (buy[i] + sell[i] > buy[poc] + sell[poc]) poc = i;
  for (let i = 0; i < FOOT.top; i++) { top += buy[ROWS - 1 - i] - sell[ROWS - 1 - i]; bottom += sell[i] - buy[i]; }
  const lead = (2 * bought - all) / all, at = (c - lo) / (hi - lo);
  const above = top / all >= FOOT.stuck && at <= FOOT.back, below = bottom / all >= FOOT.stuck && at >= 1 - FOOT.back;
  const [word, side] = above !== below ? ['TRAPPED', above ? 1 : -1] : lead >= FOOT.side ? ['BUYERS', 1] : lead <= -FOOT.side ? ['SELLERS', -1] : ['EVEN', 0];
  return { lo, hi, c, buy, sell, poc, word, side };
}
