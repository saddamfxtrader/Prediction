/*
 * CONFIRMED: the second grade of a side of the trend engine (src/analyzers/trend.js). It is said rarely, and right far more often
 * than the side alone. A depth's side is confirmed at a finished candle when all of these hold:
 *   its own (`firm`)  it is Strong, and neither weakening nor ending;
 *                     the swing of the depth's own size goes the same way: the last turn of TURN usual candles (ATRref) was to it;
 *                     price is less than BACK of that size back from the swing's best;
 *                     that best is fresh: made within the last FRESH candles;
 *   and               the next larger depth is not against it (for Main: Main of the next timeframe; M15 has none here).
 * One rule for every timeframe and depth, chosen on BTCUSDT candles of January … November 2025 out of 589 and checked on December
 * 2025 … May 2026 (mockups/adx-v2/CONFIRMED.md: all of them, and what is not known yet).
 *
 * It says how sure the side is NOW. It comes late and is no forecast: price went on that way an hour later in less than half
 * of the times it lit up. Nothing looks ahead: a finished candle's grade is made of it and the candles before it.
 */

/** How many usual candles (ATRref) back turn a swing of each depth's size: the size whose middle swing is as long as the depth. */
export const SURE_TURN = Object.freeze({
  M1: Object.freeze({ micro: 2.83, middle: 6.85, main: 14.4 }),
  M5: Object.freeze({ micro: 2.81, middle: 6.1, main: 10.97 }),
  M15: Object.freeze({ micro: 2.76, middle: 5.54, main: 11.09 }),
});
/** The most price is back from the swing's best (a share of SURE_TURN), and the most candles since that best (a fifth of the depth's length). */
export const SURE_BACK = 0.3;
export const SURE_FRESH = Object.freeze({ micro: 1, middle: 5, main: 22 });
/** The timeframe whose Main must not be against this one's, and the candles' lengths. */
const HIGHER = Object.freeze({ M1: 'M5', M5: 'M15' }), MS = Object.freeze({ M1: 60_000, M5: 300_000, M15: 900_000 });

/**
 * One candle further: the swing after w (null: the first candle) at candle b ({ h, l }), the i-th; turn: how far back from its best
 * price turns it (not a number: not known yet, nothing turns). → { dir: +1 up, −1 down, 0 none yet, hi, hiAt, lo, loAt: the best
 * high and low since the last turn and the candles that made them }.
 */
export function nextSwing(w, b, i, turn) {
  if (!w) return { dir: 0, hi: b.h, hiAt: i, lo: b.l, loAt: i };
  const { dir, hi, hiAt, lo, loAt } = w, high = { hi: b.h, hiAt: i }, low = { lo: b.l, loAt: i };
  if (dir >= 0 && b.h >= hi) return { ...w, ...high, ...(!dir && b.l <= lo ? low : {}) };
  if (dir <= 0 && b.l <= lo) return { ...w, ...low };
  if (dir >= 0 && hi - b.l > turn) return { dir: -1, hi, hiAt, ...low };
  if (dir <= 0 && b.h - lo > turn) return { dir: 1, lo, loAt, ...high };
  return w;
}

/** A depth's own part of the grade: s its state (src/analyzers/trendLife.js), w its swing, c the close of the i-th candle, turn: as for nextSwing. */
export function firmAt(s, w, c, i, turn, d) {
  if (!s.side || s.level !== 3 * s.side || s.phase === 'weakening' || s.phase === 'ending' || w.dir !== s.side) return false;
  const back = s.side > 0 ? w.hi - c : c - w.lo, age = i - (s.side > 0 ? w.hiAt : w.loAt);
  return back < SURE_BACK * turn && age <= SURE_FRESH[d];
}

/**
 * The history H of a timeframe (trendHistory) with every state's `confirmed` filled in; H itself is not changed. higher: the
 * history of the next larger timeframe (M5's for M1, M15's for M5), null: not known, and then Main is not confirmed. Its candle that closed
 * last by a row's own close counts. In the seconds until the page has that one, the one before it does, as for the card's answer.
 */
export function trendConfirm(H, higher = null) {
  if (!H) return null;
  const up = HIGHER[H.id], known = up && higher?.id === up ? higher : null;
  const mains = known && new Map(known.rows.slice(-Math.ceil((H.rows.length * MS[H.id]) / MS[up]) - 2).map((r) => [r.t, r.main.side]));
  /** Main's side one timeframe up when the candle opened at t closed; undefined: not known. */
  const above = (t) => {
    const open = Math.floor((t + MS[H.id]) / MS[up]) * MS[up] - MS[up];
    return mains?.get(open) ?? mains?.get(open - MS[up]);
  };
  const rows = H.rows.map((r) => {
    const over = { micro: r.middle.side, middle: r.main.side };
    const sure = Object.keys(SURE_FRESH).filter((d) => {
      if (!r[d].firm) return false;
      const side = d in over ? over[d] : up ? above(r.t) : 0;
      return side !== undefined && side !== -r[d].side;
    });
    return sure.length ? { ...r, ...Object.fromEntries(sure.map((d) => [d, { ...r[d], confirmed: true }])) } : r;
  });
  return { ...H, rows };
}
