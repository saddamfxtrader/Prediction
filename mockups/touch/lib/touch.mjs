/*
 * Touch Probability: the chance that price touches the key level at least once in the next 15, 30 and 60 minutes, read at an M1 close. Pure.
 * z = how far the level is from the last M1 close, in times of the size the Expected Move engine measures at the last M5 close; the chance falls with z as it did at every distance in 2025 (tools/learn.py →
 * data/model.json). It says nothing of what price does at the level.
 */
export const HORIZONS = Object.freeze([15, 30, 60]);
export function chanceOf(z, c) { const l = Math.log(Math.min(8, Math.max(0.05, z))); return Math.exp(-Math.exp(c[0] + l * (c[1] + l * (c[2] + l * c[3])))); }
/** bar: the last closed M1 candle { h, l, c }; level: a price; size: the Expected Move engine's, a share of the price. → { 15, 30, 60: whole %, 1 … 99 }, or null: the candle touches it, or not known. */
export function touchOf({ bar, level, size, model }) {
  if (!bar || !(level > 0) || !(size > 0) || (bar.l <= level && bar.h >= level)) return null;
  const z = Math.abs(Math.log(level / bar.c)) / size; return Object.fromEntries(HORIZONS.map((h) => [h, Math.min(99, Math.max(1, Math.round(100 * chanceOf(z, model.move[h]))))]));
}
