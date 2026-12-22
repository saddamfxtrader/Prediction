import { TREND_DEPTHS } from './trend.js';
import { percent } from './trendSure.js';

/*
 * What the three depths of a timeframe say together, and the one answer the trend of M5 and M15 gives.
 *
 * It says only which way the trend is, or to wait. It is not a trade signal: no entry, stop, target or size.
 */

/** A chance as the card says it, null when it is not known. */
const said = (p) => (Number.isFinite(p) ? percent(p) : null);

/** The three depths' word: { word, side (0 none) } for every one of their 27 combinations; null when they are not known. */
export function trendWord(row) {
  if (!row) return null;
  const micro = row.micro.side, middle = row.middle.side, main = row.main.side;
  if (!main) return middle ? { word: 'SWING', side: middle } : { word: 'SIDEWAYS', side: 0 };
  if (middle === -main) return { word: 'DEEP PULLBACK', side: main };
  if (micro === -main) return { word: 'PULLBACK', side: main };
  return { word: middle ? 'TREND' : 'PAUSE', side: main };
}

/**
 * The answer: { side: +1 bull side only, −1 bear side only, 0 wait; why: the reason in a few words; confirmed; sure }, from the newest
 * finished candle's row of M5 and M15 (null: not known). M5's Main leads; it is not followed while there is none, M15's Main is
 * against it, it is ending, or M5's Middle is against it. M1 is shown on the card only: with it the answer
 * changed more often and was not better.
 * sure: how sure that side is, in percent (1 – 99): the chance that M5's Main really goes that way; null with none. confirmed: the
 * side's second grade: M5's Main is confirmed too (both: src/analyzers/trendSure.js).
 */
export function trendBias({ M5, M15 } = {}) {
  const wait = (why) => ({ side: 0, why, confirmed: false, sure: null });
  if (!M5 || !M15) return wait('NO DATA');
  const side = M5.main.side, high = M15.main;
  if (!side) return wait('M5 SIDEWAYS');
  if (high.side === -side) return wait('M15 AGAINST');
  if (M5.main.phase === 'ending') return wait(M5.main.hit ? 'FAST CHANGE' : 'MAIN ENDING');
  if (M5.middle.side === -side) return wait('DEEP PULLBACK');
  const why = high.side !== side ? 'M5 · M15 FLAT' : high.phase === 'ending' ? 'M5 · M15 ENDING' : 'M5 + M15', p = side > 0 ? M5.main.up : M5.main.down;
  return { side, why, confirmed: M5.main.confirmed === true, sure: said(p) };
}

const BIAS = { 1: 'BULL', [-1]: 'BEAR', 0: 'WAIT' };
const shown = ({ side, strength, level, phase, age, more, to, confirmed, up, down }) => Object.freeze({ side, strength, level, phase, age, more, to, confirmed, up: said(up), down: said(down) });

/**
 * The engine's reading for other engines to read, frozen (nothing can change it): { M1, M5, M15: null (not known) or
 * { t, word, micro, middle, main }, bias: 'BULL' | 'BEAR' | 'WAIT', confirmed, sure, reason }. t: the open time of the finished candle it was read
 * from; each depth: { side, strength, level, phase, age, more, to, confirmed, up, down } (src/analyzers/trendLife.js; the chances in percent; README.md lists every value).
 */
export function trendOutput({ M1 = null, M5 = null, M15 = null } = {}) {
  const tf = (row) => row && Object.freeze({ t: row.t, word: trendWord(row).word, ...Object.fromEntries(TREND_DEPTHS.map((d) => [d, shown(row[d])])) });
  const { side, why, confirmed, sure } = trendBias({ M5, M15 });
  return Object.freeze({ M1: tf(M1), M5: tf(M5), M15: tf(M15), bias: BIAS[side], confirmed, sure, reason: why });
}
