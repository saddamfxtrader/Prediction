/*
 * Consolidation ranges of M5, shown in the floating window's chart (and their breakouts
 * counted in the E row). Read from the timeframe's OWN finished candles only, so a range is
 * confirmed, and broken, when a candle closes, and never changes inside the running candle.
 *
 * Volatility: every limit is measured in ATR (Wilder's average true range of RANGE_ATR candles,
 * taken just before the candles of the range), never in a fixed price, so a quiet market and a
 * wild one are read the same way. There is no smallest height: a range of any size is found.
 *
 * A range of n candles (RANGE_MIN..RANGE_MAX) ending at the newest finished candle, when all of:
 *  1. tight:     its height (highest high − lowest low) is at most RANGE_SIZE × √n ATR (a random
 *                walk of n candles spans about √n ATR, so this is tighter than chance);
 *  2. sideways:  at least RANGE_CROSS of its candles reach across its middle (a trend does not);
 *  3. respected: the newest candle stays inside (high and low) the box the earlier ones made.
 * The smallest is two candles: the second inside the first and across its middle. Ranges are
 * looked for at every candle that closes, so a small one is found as soon as it forms. When
 * several lengths qualify at once, the longest wins.
 *
 * A range never grows: once confirmed, its candles, high, low, profile and POC are fixed. It
 * runs until a candle CLOSES above its high (bullish breakout) or below its low (bearish); a
 * wick beyond it that closes back inside is no breakout, and candles inside it change nothing.
 * One range runs at a time: the next one is looked for from the candle after the breakout, so
 * ranges never overlap and a broken one is never taken into a bigger one.
 *
 * Every range since the latest external CHoCH is kept (all are drawn). At each external CHoCH
 * (E CH turns bullish / bearish) all of them, the running one too, are dropped and the count
 * starts again at 0/0; new ones are looked for from the candle after the CHoCH. A range that
 * breaks on the CHoCH candle itself still gives its breakout (for the sound) but is not counted.
 *
 * POC (point of control): the price where the range traded the most volume, its strongest
 * price. Each of its candles spreads its volume over POC_BINS price bins between the range's
 * low and high: half evenly over the candle's high-low, half over its body. The fullest bin's
 * middle is the POC (a tie goes to the bin nearest the middle).
 */

/** Fewest and most candles in a range. */
export const RANGE_MIN = 2;
export const RANGE_MAX = 14;
/** Candles of the ATR the limits are measured in. */
export const RANGE_ATR = 14;
/** Most height of a range of n candles, in ATR: RANGE_SIZE × √n. */
export const RANGE_SIZE = 0.8;
/** Least share of a range's candles that reach across its middle. */
export const RANGE_CROSS = 0.6;
/** Price bins of the volume profile. */
export const POC_BINS = 24;

const finite = (b) => [b?.o, b?.h, b?.l, b?.c].every(Number.isFinite) && Number.isFinite(b?.t);

/** Wilder's average true range at each candle ({ h, l, c }); NaN until `len` candles. */
export function atrSeries(candles, len = RANGE_ATR) {
  const out = new Array(candles.length).fill(NaN);
  let atr = NaN, sum = 0;
  candles.forEach((b, i) => {
    const p = candles[i - 1];
    const tr = p ? Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)) : b.h - b.l;
    if (i < len) {
      sum += tr;
      if (i === len - 1) atr = sum / len;
    } else atr = (atr * (len - 1) + tr) / len;
    out[i] = atr;
  });
  return out;
}

/**
 * The longest range ending at candle i whose first candle is not before `from`
 * ({ s, n, hi, lo }, s = the first candle's index), or null.
 */
export function rangeAt(candles, atr, i, from = 0) {
  const last = candles[i];
  let hi = -Infinity, lo = Infinity, best = null;
  for (let n = RANGE_MIN; n <= RANGE_MAX; n++) {
    const s = i - n + 1;
    if (s < from || s < 1) break;
    // the box of the earlier candles (s .. i-1): the newest one has to stay inside it
    hi = Math.max(hi, candles[s].h);
    lo = Math.min(lo, candles[s].l);
    if (last.h > hi || last.l < lo || !(hi > lo)) continue;
    const a = atr[s - 1];
    if (!(a > 0) || hi - lo > RANGE_SIZE * Math.sqrt(n) * a) continue;
    const mid = (hi + lo) / 2;
    let across = 0;
    for (let j = s; j <= i; j++) if (candles[j].l <= mid && candles[j].h >= mid) across++;
    if (across < Math.max(2, Math.ceil(RANGE_CROSS * n))) continue;
    best = { s, n, hi, lo };
  }
  return best;
}

/** Spreads volume v evenly over the bins between prices a and b (clipped to the range). */
function spread(r, a, b, v) {
  const step = (r.hi - r.lo) / POC_BINS;
  const bin = (p) => Math.min(POC_BINS - 1, Math.max(0, Math.floor((p - r.lo) / step)));
  const i0 = bin(Math.min(a, b)), i1 = bin(Math.max(a, b));
  for (let k = i0; k <= i1; k++) r.vol[k] += v / (i1 - i0 + 1);
}

/** Adds one finished candle of the range to its volume profile. */
function addVolume(r, b) {
  const v = Number.isFinite(b.v) && b.v >= 0 ? b.v : 1; // no volume known: each candle counts once
  spread(r, b.l, b.h, v / 2);
  spread(r, b.o, b.c, v / 2);
}

/** The fullest bin (a tie: the one nearest the middle). */
function pocBin(vol) {
  const mid = (vol.length - 1) / 2;
  let best = 0;
  vol.forEach((x, k) => {
    if (x > vol[best] || (x === vol[best] && Math.abs(k - mid) < Math.abs(best - mid))) best = k;
  });
  return best;
}

/** What the window draws of a range: its candles, box, POC, profile (0..1, fullest = 1) and breakout. */
function shown(r) {
  const bin = pocBin(r.vol), max = r.vol[bin] || 1, step = (r.hi - r.lo) / POC_BINS;
  return {
    start: r.start, end: r.end, n: r.n, hi: r.hi, lo: r.lo,
    poc: r.lo + (bin + 0.5) * step, pocBin: bin,
    profile: Array.from(r.vol, (x) => Math.round((x / max) * 1000) / 1000),
    out: r.out ? { ...r.out } : null,
  };
}

/**
 * Ranges of finished candles ({ t, o, h, l, c, v }, oldest first). resets: the times of the
 * external CHoCH candles (the latest two are enough), where everything starts again.
 * Returns
 *   ranges    every range since the latest reset (or since the first candle without one), oldest
 *             first: { start, end (its first and last candle), n, hi, lo, poc, pocBin, profile,
 *             out: null | { t, dir } }
 *   count     their breakouts ({ up, down }); null without a reset (no CHoCH yet)
 *   breakout  the latest breakout ({ t, dir }), one on a reset candle too, or null
 */
export function rangeStructure(candles, { resets = [] } = {}) {
  const list = (candles ?? []).filter(finite);
  const atr = atrSeries(list);
  const cut = new Set((resets ?? []).filter(Number.isFinite));
  let ranges = [], active = null, from = 0, up = 0, down = 0, breakout = null;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (active && (b.c > active.hi || b.c < active.lo)) {
      const dir = b.c > active.hi ? 1 : -1;
      active.out = { t: b.t, dir };
      breakout = { t: b.t, dir };
      if (dir > 0) up++; else down++;
      active = null;
      from = i + 1;
    }
    if (cut.has(b.t)) { // an external CHoCH: everything starts again after this candle
      ranges = [];
      active = null;
      up = 0;
      down = 0;
      from = i + 1;
      continue;
    }
    if (active || i < from) continue;
    const w = rangeAt(list, atr, i, from);
    if (!w) continue;
    // a new range, fixed from now on: its own candles only
    active = { ...w, start: list[w.s].t, end: b.t, vol: new Float64Array(POC_BINS), out: null };
    for (let j = w.s; j <= i; j++) addVolume(active, list[j]);
    ranges.push(active);
  }
  return { ranges: ranges.map(shown), count: cut.size ? { up, down } : null, breakout };
}
