/*
 * Which way each of the four rows at the chart's top left leans (the trendlines and the ranges of M1 and M15), as a Bullish % whose
 * rest is Bearish. It says what the row says, in one number: how much of what stands in it points up. It is not a chance that price
 * goes that way, nor a win rate; nothing here was fitted to what price did afterwards.
 *
 * Pure: the row's own words in, a whole number out. As the Structure Score (src/analyzers/structureScore.js) has it:
 *
 *   Bullish % = (B + K) ÷ (B + R + 2K) × 100      B, R: what speaks for each side; K: what both start with, half of a full 1
 *
 *  - A trendline that stands speaks for its own side (a rising support: up, a falling resistance: down); one that broke for the other.
 *    How loud: a first sign is SIGN, a sure one 1, one that has proved itself PROVED (the Structure Score's own numbers of a CHoCH not
 *    yet confirmed, of a BOS, and of a retest that held). A line the running candle has pierced is a sign only; one it is breaking
 *    speaks for the other side, as a sign, until the candle closes.
 *  - A range speaks by where price stands in its box: at its high or above it 1 up, in its middle nothing, at its low or below it 1
 *    down. So a breakout that came back is no longer told as one. After its breakout it speaks ever more softly: half as loud every
 *    HALF candles of its timeframe (the Structure Score's external half-life: a range belongs to an external leg).
 */
export const LEAN = Object.freeze({ K: 0.5, SIGN: 0.6, PROVED: 1.25, HALF: 30 });

/** B and R as a whole Bullish %: the leading side is rounded, so both sides are read alike. */
function percent(B, R) {
  const lead = Math.round((100 * (Math.max(B, R) + LEAN.K)) / (B + R + 2 * LEAN.K));
  return B >= R ? lead : 100 - lead;
}

/** One line of a trendline row ({ d, st, sure, live }, src/data/trendlineRowFeed.js): how loud it speaks, + up, − down. */
export function lineVoice({ d, st, sure, live }) {
  if (st === 'retest') return -d * LEAN.PROVED;
  if (st === 'broken') return -d * (sure ? 1 : LEAN.SIGN);
  if (live === 'break') return -d * LEAN.SIGN;
  if (live === 'pierce') return d * LEAN.SIGN;
  return d * (st === 'strong' ? LEAN.PROVED : st === 'active' ? 1 : LEAN.SIGN);
}

/** A trendline row's Bullish %, or null: not known, or no line to speak. */
export function trendlineLean(row) {
  if (!row?.lines?.length) return null;
  let B = 0, R = 0;
  for (const L of row.lines) { const v = lineVoice(L); if (v > 0) B += v; else R -= v; }
  return percent(B, R);
}

/**
 * A range row's Bullish %, or null: not known, or no range yet. row: { run, out: { k }, live } (src/data/rangeRowFeed.js), box: { hi, lo }
 * of the range it tells of, price: the last close.
 */
export function rangeLean(row, box, price) {
  if (!row || !(box?.hi > box?.lo) || !Number.isFinite(price) || !(row.run || row.out)) return null;
  const place = row.run && row.live ? row.live : Math.max(-1, Math.min(1, (2 * (price - box.lo)) / (box.hi - box.lo) - 1));
  const v = place * (row.run ? 1 : 0.5 ** (row.out.k / LEAN.HALF));
  return percent(Math.max(0, v), Math.max(0, -v));
}
