import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../analyzers/structure.js';
import { rangeStructure } from '../analyzers/range.js';

/**
 * What a candle knows before it opens, from this timeframe's finished candles only (no old
 * candle data is ever added into the running candle):
 *   internal   the internal market structure: 5-candle fractal swings (INTERNAL_PIVOT), the
 *              direction of the latest BOS / CHoCH (src/analyzers/structure.js)
 *   external   the same with 21-candle fractal swings (EXTERNAL_PIVOT): the large swings
 *   range      the consolidation ranges kept (since the internal CHoCH that began the move of the
 *              latest external CHoCH), their breakouts since the latest external and internal
 *              CHoCH and the latest breakout
 *              ({ ranges, count: { external, internal }, breakout }, src/analyzers/range.js)
 * All null without finished candles.
 */
export function buildContext({ openTime, candles = [] }) {
  const done = candles.filter((b) => b.t < openTime);
  if (!done.length) return { internal: null, external: null, range: null };
  const external = fractalStructure(done, { strength: EXTERNAL_PIVOT });
  const internal = fractalStructure(done, { strength: INTERNAL_PIVOT });
  return {
    internal,
    external,
    range: rangeStructure(done, { external: external.chochs, internal: internal.chochs }),
  };
}
