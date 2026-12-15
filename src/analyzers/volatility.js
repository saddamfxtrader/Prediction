import { atrSeries, RANGE_ATR } from './range.js';

/*
 * Market volatility (src/analyzers/volatility.js): how restless the market is, in one of six words
 * (QUIET · SLOW · NORMAL · ACTIVE · VOLATILE · WILD) and whether it is waking up or falling asleep.
 * Shown at the bottom right of the floating window. It has no direction: bullish and bearish are
 * the same here.
 *
 * Everything is measured in ATR (Wilder's average true range, atrSeries of range.js: the yardstick
 * of the ranges and of the trend engine), never in a price, and ranked against the market's own
 * recent past, so a quiet week and a wild one are each read against themselves, at any BTC price.
 * Three parts:
 *  1. level   ATR14 / price (the height of the price drops out) and its percentile among the same
 *             values of the last VOL_HISTORY candles (as trend.js ranks its ADX). Shown: 0.6 × the
 *             newest candle's percentile + 0.4 × the one before's, so a level on a cut-off does not
 *             flicker. The six levels are the percentile bands VOL_CUTS (10 · 20 · 40 · 20 · 9 · 1 %).
 *  2. trend   fast ATR(5) against slow ATR(30): above 1.15 the market is expanding, under 0.78
 *             contracting, with a dead band that is left at a nearer edge than it was entered (a
 *             Schmitt trigger: it does not jump between two states on a candle). It is read from the
 *             finished candles alone, so a reload shows the same.
 *  3. now     the running candle: its range so far against the ATR, corrected for how much of the
 *             candle has gone. A candle's range grows like √time (BTC M5, 45 days of 1-minute data:
 *             the median partial range / ATR at 20 · 40 · 60 · 80 · 100 % of the candle is 0.35 · 0.54
 *             · 0.67 · 0.78 · 0.86, √ shape within 10 %; the 99th percentile of range / (ATR × √share)
 *             is 3.4 – 3.5 at every minute), so range / (ATR × √share) means the same in the first
 *             minute as at the close. A burst lifts the level at once to ACTIVE / VOLATILE / WILD
 *             (about 12 · 3.5 · 1.3 times a day) and shows the market as expanding; it never lowers
 *             it (a quiet start of a candle says nothing). The first VOL_MIN_FRAC of a candle count as
 *             that share, so the first seconds cannot invent a spike out of a few ticks.
 * Checked on BTCUSDT M5, 90 days: the mean true range of the next 6 candles grows with the level
 * (QUIET 11 · SLOW 15 · NORMAL 17 · ACTIVE 23 · VOLATILE 35 · WILD 46 bps) and, inside one level,
 * with the trend (NORMAL: expanding 20.4 · flat 16.6 · contracting 14.9). Tried and left out: the
 * candles' volume as a witness (it raised the rank correlation with the next 6 candles' range only
 * from 0.483 to 0.497, and it follows ATR with a correlation of 0.71: the same information).
 */

export const VOL_LEVELS = Object.freeze(['QUIET', 'SLOW', 'NORMAL', 'ACTIVE', 'VOLATILE', 'WILD']);
/** ATR lengths of the trend: fast and slow (the level uses RANGE_ATR, 14). */
export const VOL_FAST = 5;
export const VOL_SLOW = 30;
/** ATR14 / price values the newest is ranked among (the M5 context holds about 1000 candles). */
export const VOL_HISTORY = 1000;
/** Fewest past values to rank in (about 8 hours of M5): with fewer the level is not known (null). */
export const VOL_MIN_HISTORY = 100;
/** Percentile cut-offs between the six levels. */
export const VOL_CUTS = Object.freeze([0.10, 0.30, 0.70, 0.90, 0.99]);
/** Weight of the newest candle's percentile in the shown one (the rest: the candle before). */
export const VOL_SMOOTH = 0.6;
/** ATR(5) / ATR(30): where the expanding and the contracting state are entered (…In) and left (…Out). */
export const VOL_BAND = Object.freeze({ upIn: 1.15, upOut: 1.05, downIn: 0.78, downOut: 0.88 });
/** The running candle's range / (ATR × √share gone) that lifts the level to ACTIVE, VOLATILE, WILD. */
export const VOL_NOW = Object.freeze([2.8, 4.2, 6.0]);
/** The share of the candle gone is never taken below this (the first seconds say little). */
export const VOL_MIN_FRAC = 0.12;
/** The trend is read from this many of the newest candles (enough for the dead band to settle). */
const TREND_WARMUP = 60;

const ok = (b) => b && [b.o, b.h, b.l, b.c].every(Number.isFinite) && b.h >= b.l;

/** Share of `xs` below x (ties count half), 0–1; NaN without values. */
function rank(xs, x) {
  let below = 0, same = 0;
  for (const v of xs) { if (v < x) below++; else if (v === x) same++; }
  return xs.length ? (below + same / 2) / xs.length : NaN;
}

/** The level (0–5) of a percentile. */
export const levelOfPct = (p) => VOL_CUTS.filter((c) => p >= c).length;

/**
 * The trend after a list of ATR(5) / ATR(30) ratios, oldest first: +1 expanding, −1 contracting,
 * 0 neither. Entered at upIn / downIn, left only back inside upOut / downOut.
 */
export function bandTrend(ratios) {
  let t = 0;
  for (const r of ratios) {
    if (!Number.isFinite(r)) continue;
    if (r >= VOL_BAND.upIn) t = 1;
    else if (r <= VOL_BAND.downIn) t = -1;
    else if (t > 0 && r < VOL_BAND.upOut) t = 0;
    else if (t < 0 && r > VOL_BAND.downOut) t = 0;
  }
  return t;
}

/**
 * What the finished candles say ({ t, o, h, l, c }, oldest first), once per candle: null when there
 * are too few (RANGE_ATR + VOL_MIN_HISTORY).
 *   atr    ATR14 in price units (the yardstick of the running candle)
 *   natr   ATR14 / price
 *   pct    its percentile in its own history, 0–1 (smoothed)
 *   level  0–5, the index in VOL_LEVELS
 *   trend  +1 expanding, −1 contracting, 0
 *   ratio  ATR(5) / ATR(30)
 */
export function volatilityHistory(candles) {
  const list = (Array.isArray(candles) ? candles : []).filter(ok);
  if (list.length < RANGE_ATR + VOL_MIN_HISTORY) return null;
  const atr = atrSeries(list, RANGE_ATR);
  const natr = atr.map((a, i) => a / list[i].c);
  const e = list.length - 1;
  const past = (i) => natr.slice(Math.max(RANGE_ATR - 1, i - VOL_HISTORY), i).filter(Number.isFinite);
  const now = rank(past(e), natr[e]), before = rank(past(e - 1), natr[e - 1]);
  if (!Number.isFinite(now)) return null;
  const pct = Number.isFinite(before) ? VOL_SMOOTH * now + (1 - VOL_SMOOTH) * before : now;
  const fast = atrSeries(list, VOL_FAST), slow = atrSeries(list, VOL_SLOW);
  const ratios = [];
  for (let i = Math.max(VOL_SLOW, e - TREND_WARMUP); i <= e; i++) ratios.push(fast[i] / slow[i]);
  return { atr: atr[e], natr: natr[e], pct, level: levelOfPct(pct), trend: bandTrend(ratios), ratio: ratios.at(-1) };
}

/** The share (0–1) of a candle gone, from the time left (ms) of its length ms; 1 when the time is unknown. */
export function elapsedShare(leftMs, ms) {
  return Number.isFinite(leftMs) && ms > 0 ? Math.min(1, Math.max(0, 1 - leftMs / ms)) : 1;
}

/** How hot the running candle is: its range so far / (ATR × √(share of the candle gone)). */
export function intensity(hist, running, share) {
  const f = Math.min(1, Math.max(VOL_MIN_FRAC, Number.isFinite(share) ? share : 1));
  return (running.h - running.l) / (hist.atr * Math.sqrt(f));
}

/**
 * The market now: the history's level, lifted by a burst of the running candle ({ h, l }; share:
 * how much of it has gone, 0–1). null without a history or a candle.
 *   level  0–5, never below the history's
 *   trend  +1 when a burst lifts the level or is a spike (the market is waking up), else the history's
 *   spike  the burst is VOLATILE or WILD: shown with a small bolt
 *   pct    the history's percentile
 */
export function volatilityNow(hist, running, share = 1) {
  if (!hist || !(hist.atr > 0) || !Number.isFinite(running?.h) || !Number.isFinite(running?.l) || running.h < running.l) return null;
  const burst = VOL_NOW.filter((t) => intensity(hist, running, share) >= t).length; // 0–3: none, ACTIVE, VOLATILE, WILD
  const lift = burst ? burst + 2 : 0;
  return { level: Math.max(hist.level, lift), trend: lift > hist.level || lift >= 4 ? 1 : hist.trend, spike: lift >= 4, pct: hist.pct };
}
