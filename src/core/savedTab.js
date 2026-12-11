import { TIMEFRAMES, DEFAULT_TIMEFRAME } from '../config.js';

/** localStorage key of the open tab. */
export const TAB_KEY = 'btc-candle-tab-v1';
/** Keys older versions saved in this browser (finished candles, Candle History): deleted. */
export const OLD_KEYS = Object.freeze(['btc-h8-history-v1', 'btc-h4-history-v1', 'btc-h1-history-v1', 'btc-m15-history-v1']);

/**
 * The tab to open: the saved one if it still exists, else M15. A saved tab of a removed
 * timeframe (H8, H4, H1) or anything unknown is replaced by M15 in storage too, and the
 * keys of older versions are deleted. storage: localStorage (or a stand-in in tests).
 */
export function savedTab(storage = globalThis.localStorage) {
  let id = null;
  try {
    for (const key of OLD_KEYS) storage?.removeItem(key);
    id = storage?.getItem(TAB_KEY) ?? null;
  } catch { /* storage unavailable */ }
  if (Object.hasOwn(TIMEFRAMES, id ?? '')) return id;
  try { storage?.setItem(TAB_KEY, DEFAULT_TIMEFRAME); } catch { /* optional */ }
  return DEFAULT_TIMEFRAME;
}
