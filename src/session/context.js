import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../analyzers/structure.js';

/**
 * What a candle knows before it opens, from this timeframe's finished candles only (no old
 * candle data is ever added into the running candle):
 *   internal   the internal market structure: 5-candle fractal swings (INTERNAL_PIVOT), the
 *              direction of the latest BOS / CHoCH (src/analyzers/structure.js)
 *   external   the same with 21-candle fractal swings (EXTERNAL_PIVOT): the large swings
 * Both null without finished candles.
 */
export function buildContext({ openTime, candles = [] }) {
  const done = candles.filter((b) => b.t < openTime);
  return {
    internal: done.length ? fractalStructure(done, { strength: INTERNAL_PIVOT }) : null,
    external: done.length ? fractalStructure(done, { strength: EXTERNAL_PIVOT }) : null,
  };
}
