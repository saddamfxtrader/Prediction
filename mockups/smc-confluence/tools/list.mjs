/* What the list by touch has at a real moment: the engine's whole answer and every feature (src/analyzers/smcConfluence.js), from the candles closed by then. */
import { smcAt, featuresOf } from '../../../src/analyzers/smcConfluence.js'; import { MS } from '../../../src/analyzers/smcContext.js'; import { candles, windowAt, worldOf } from '../lib/data.mjs';
export const AT = { ten: '2026-03-24T13:11:25Z' };
export function listAt(when) { const now = Date.parse(when), T = Math.floor(now / MS.M5) * MS.M5, DAY = MS.D1, W = worldOf(windowAt(candles(Math.floor((now - 45 * DAY) / DAY) * DAY, Math.ceil(now / DAY) * DAY), T)), a = smcAt(W, T); return JSON.parse(JSON.stringify({ a, features: featuresOf(W, T, a) })); }
