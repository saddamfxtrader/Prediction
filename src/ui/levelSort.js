/** localStorage key of the Levels list's order ('price' or 'strength'), the same on every timeframe. */
export const LEVEL_SORT_KEY = 'btc-levels-sort-v1';

let mode = null;

/** The Levels list's order: 'price' (default) or 'strength'. */
export function levelSortMode() {
  if (mode == null) {
    try { mode = globalThis.localStorage?.getItem(LEVEL_SORT_KEY) === 'strength' ? 'strength' : 'price'; } catch { mode = 'price'; }
  }
  return mode;
}

/** Sets the order and keeps it for the next visit (this visit only where storage is blocked). */
export function setLevelSortMode(next) {
  mode = next === 'strength' ? 'strength' : 'price';
  try { globalThis.localStorage?.setItem(LEVEL_SORT_KEY, mode); } catch { /* private mode */ }
}
