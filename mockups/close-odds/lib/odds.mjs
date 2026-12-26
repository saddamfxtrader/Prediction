/*
 * Close Odds: the chance that the running M5 candle closes on the side it is on now (above or below its opening), read out of three things: how far price is from the opening, the time left, and the usual size of a
 * candle now (the Expected Move engine's, at the last M5 close: src/analyzers/expectedMove.js). Pure. The 14 numbers: learnt on 2025 (tools/measure.py learn → data/model.json). README.md says where they held and where not.
 * It speaks of the running candle alone: not of a trade that begins now.
 */
export const ODDS = Object.freeze({ span: 300, /* s left: learnt from 290 on; in the last 10 nothing is said */ most: 290, least: 10, curve: Object.freeze([0.7942250844113882, 0.5071603998168024, -0.2387991234432923, -0.044844003541273186, -0.6871569000189884, -0.33581153837950145, -0.39595580759641, -0.0788785839616999, -0.15742403012504602, -0.10865281974722588, -0.006983455247532114, -0.01611299248297857, -0.011354494792910988, -0.005787448073841612]) });
/** open, price: of the running candle; left: seconds; size: the usual size of a candle, a share of the price. → { side: 1 above, -1 below, pct: 50 … 99 } or null: not known, at the opening, or its last seconds. */
export function closeOdds({ open, price, left, size } = {}) {
  if (!(open > 0) || !(price > 0) || price === open || !(size > 0) || !(left >= ODDS.least) || left > ODDS.span) return null;
  const q = Math.log(Math.min(ODDS.most, left) / ODDS.span), L = Math.min(2.2, Math.max(-4, Math.log(Math.max(1e-7, Math.abs(Math.log(price / open)))) - Math.log(size) - 0.5 * q));
  const x = [1, L, L * L, L ** 3, q, q * q, q * L, q ** 3, q * q * L, q * L * L, q ** 4, q ** 3 * L, q * q * L * L, q * L ** 3], g = Math.exp(Math.min(3.2, Math.max(-20, x.reduce((s, v, i) => s + v * ODDS.curve[i], 0))));
  return { side: price > open ? 1 : -1, pct: Math.min(99, Math.max(50, Math.round(100 / (1 + Math.exp(-g))))) };
}
