/* FROZEN COPY of src/analyzers/trendLife.js as it was before the trend engine v2 (git 7a5dabc): for the measurements and pictures of steps 1 – 3 only, never used by the app. */
import { TREND_LEAN } from './trend.js';

/*
 * The life of one depth of the trend-strength engine (Micro, Middle or Main), candle by candle: when a side is about
 * to form, starts, is about to end, ends. It measures nothing itself: it only reads the engine's own number at every
 * finished candle (trend.js trendNets: bullish − bearish, −99 … 99), whose side is the card's (TREND_LEAN).
 *
 * A finished candle's phase:
 *   off    no side, and none coming
 *   build  no side yet, but |v| is LIFE.build or more and growing the same way: about to form (k: how far, 0 … 1)
 *   start  the first candle with the side (also when it turns straight from the other one)
 *   run    the side holds
 *   fade   the side holds, but its strength fell under LIFE.fade × its best since it started, until it is back over
 *          LIFE.back × that: about to end (k: how far, 0.45 … 1)
 *   end    the first candle without the side it had (dir: the side that ended)
 * A phase uses only the candles up to its own, so it never changes later. "About to" is a warning, not a forecast: on
 * 3,904 real BTC M5 candles a side did start within 3 candles of `build` 56 – 63 % of the time, and did end within 3
 * candles of `fade` 55 – 84 % of the time (Main … Micro).
 */
export const LIFE = Object.freeze({ build: 7, fade: 0.65, back: 0.85 });

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const sideOf = (v) => (v >= TREND_LEAN ? 1 : v <= -TREND_LEAN ? -1 : 0);
/** How far a side has come while forming (1: just under the card's limit) and how far it has run out while fading (1: at it). */
const formed = (a) => clamp((a - LIFE.build) / (TREND_LEAN - 1 - LIFE.build), 0, 1);
const spent = (a, peak) => clamp((LIFE.fade * peak - a) / Math.max(1, LIFE.fade * peak - TREND_LEAN - 2), 0.45, 1);

/**
 * The state at a finished candle whose number is v, after the candle before it (prev: its state; null: unknown, so
 * a side found there has no start): { v, side, dir, phase, k, peak }. dir: the side it has, had or is forming;
 * peak: the best strength since the side started (0 without one). null when v is not known.
 */
export function lifeAt(prev, v) {
  if (v == null) return null;
  const side = sideOf(v), a = Math.abs(v), way = Math.sign(v);
  if (side) {
    if (prev?.side !== side) return { v, side, dir: side, phase: prev ? 'start' : 'run', k: 0, peak: a };
    const peak = Math.max(prev.peak, a), fade = prev.phase === 'fade' ? a < LIFE.back * peak : a < LIFE.fade * peak;
    return { v, side, dir: side, phase: fade ? 'fade' : 'run', k: fade ? spent(a, peak) : 0, peak };
  }
  if (prev?.side) return { v, side, dir: prev.side, phase: 'end', k: 0, peak: 0 };
  const build = a >= LIFE.build && prev && (Math.sign(prev.v) !== way || a > Math.abs(prev.v));
  return { v, side, dir: way, phase: build ? 'build' : 'off', k: build ? formed(a) : 0, peak: 0 };
}

/**
 * The state of a candle that has not closed (v: the number were it closed now), after the newest finished one
 * (last): as lifeAt, but nothing has started or ended yet: 'starting' (it would start; dir: that side) and 'ending'
 * (the side `from` would be gone).
 */
export function lifeAhead(last, v) {
  if (v == null || !last) return null;
  const side = sideOf(v), a = Math.abs(v), from = last.side, holds = from !== 0 && side === from, fade = holds && last.phase === 'fade';
  const phase = from ? (holds ? (fade ? 'fade' : 'run') : 'ending') : side ? 'starting' : last.phase === 'build' ? 'build' : 'off';
  return { v, side, dir: side || from || Math.sign(v), from, phase, k: fade ? spent(a, last.peak) : phase === 'build' ? formed(a) : 0, peak: Math.max(last.peak, a) };
}
