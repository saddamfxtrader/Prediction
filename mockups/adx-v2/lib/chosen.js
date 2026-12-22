/* The line step 2 recommends: EMA slope in ordinary noises, two limits. One setting per depth for every timeframe. */
import * as E from './evidence.js';
import { sides } from './line.js';
export const CHOSEN = Object.freeze({ micro: { n: 4, on: 0.6, off: 0.2 }, middle: { n: 13, on: 0.6, off: 0 }, main: { n: 55, on: 0.6, off: 0 } });
/** { v (the number, ordinary noises), side } of a depth. */
export function chosen(S, d, set = CHOSEN[d]) { const v = S.unit((T) => E.ema(T, set.n)); return { v, side: sides(v, set.on, set.off) }; }
