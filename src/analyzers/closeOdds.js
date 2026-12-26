/*
 * Close Odds: the chance that the running M5 candle closes on the side it is on now, above or below its opening. Pure.
 *  - Out of three things: how far price is from the candle's opening, the seconds left, and the usual size of a candle now, the one the Expected Move engine measures at the last M5 close
 *    (src/analyzers/expectedMove.js). The farther price, the less time or the calmer the market, the surer. The same above as below.
 *    (But for the first dollar or two in the last half minute: a price that has hardly left the opening held a little more often than one a little farther off, in 2025, and so it is said.)
 *  - The 14 numbers were learnt once, on every M5 candle of BTCUSDT in 2025, and then looked at once on 1 January to 13 July 2026 (55,766 candles; mockups/close-odds/README.md). There they did NOT pass the
 *    conditions written before: until 11 February it came as often as said (0.6 points off on the average); from 12 February on it was too sure, by 3.3 points on the average and by up to 10 near the
 *    end, for the last seconds of the M5 candles had changed. Whether that is so today is not known. The owner took it as one mark among many, knowing this.
 *  - It speaks of the running candle alone, not of a trade that begins now: five minutes begun when it said 80 or more went on to that side 48.3 % of the times. Not a chance to win.
 */
import { MOVE } from './expectedMove.js';

export const ODDS = Object.freeze({
  /** Seconds: the candle's; read as at most `most` left (it was learnt from there on); with `least` or fewer left nothing is said. */
  span: 300, most: 290, least: 10,
  /** The chance is 1 / (1 + e^-e^P); P: these times 1, L, L², L³, q, q², qL, q³, q²L, qL², q⁴, q³L, q²L², qL³. q = ln(the time left / span), L = ln(the distance / (size √(time left / span))). */
  curve: Object.freeze([0.7942250844, 0.50716039982, -0.23879912344, -0.044844003541, -0.68715687002, -0.33581153838, -0.3959557876, -0.078878583962, -0.15742403013, -0.10865281975, -0.0069834552475, -0.016112992483, -0.011354494793, -0.0057874480738]),
  /** L is not read beyond these. */
  low: -4, high: 2.2,
});

/** The L where the curve is highest at q. So far out there were hardly any candles to learn from (1 of 1,000 or fewer), and past it the curve would bend back: farther is read as this far, so that it is never less sure. */
function top(q) {
  const [, b, c, d, , , bq, , bqq, cq, , bqqq, cqq, dq] = ODDS.curve, B = b + q * (bq + q * (bqq + q * bqqq)), C = c + q * (cq + q * cqq), D = d + q * dq, root = C * C - 3 * D * B;
  return D < 0 && root >= 0 ? (-C - Math.sqrt(root)) / (3 * D) : ODDS.high;
}

/** open, price: the running candle's; left: the whole seconds until it closes; size: the usual size of a candle now, a share of the price. → { side: 1 above its opening, −1 below, pct: whole %, 50 … 99 }, or null: price is at the opening, its last seconds, or not known. */
export function closeOdds({ open, price, left, size } = {}) {
  if (!(open > 0) || !(price > 0) || price === open || !(size > 0) || !(left > ODDS.least) || !(left <= ODDS.span)) return null;
  const q = Math.log(Math.min(ODDS.most, left) / ODDS.span), L = Math.min(ODDS.high, top(q), Math.max(ODDS.low, Math.log(Math.abs(Math.log(price / open)) / size) - q / 2));
  const P = [1, L, L ** 2, L ** 3, q, q ** 2, q * L, q ** 3, q ** 2 * L, q * L ** 2, q ** 4, q ** 3 * L, q ** 2 * L ** 2, q * L ** 3].reduce((sum, x, i) => sum + ODDS.curve[i] * x, 0), pct = 100 / (1 + Math.exp(-Math.exp(P)));
  return Number.isFinite(pct) ? { side: price > open ? 1 : -1, pct: Math.min(99, Math.max(50, Math.round(pct))) } : null;
}

/** The same as the app has it. live: the data is live; move: the Expected Move feed's value (src/data/moveFeed.js), or null; running: the running candle { o, c }; left: seconds until it closes, read as the clock shows them. */
export function oddsNow({ live = false, move = null, running = null, left = NaN } = {}) {
  return live && move && running ? closeOdds({ open: running.o, price: running.c, left: Math.ceil(left), size: move.near / MOVE.near / move.p }) : null;
}
