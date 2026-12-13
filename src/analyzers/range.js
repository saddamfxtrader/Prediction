/*
 * Consolidation ranges of M5, shown in the floating window's chart (and their breakouts
 * counted in the E row). Read from the timeframe's OWN finished candles only, so a range is
 * confirmed, and broken, when a candle closes, and never changes inside the running candle.
 *
 * Volatility: every limit is measured in ATR (Wilder's average true range of RANGE_ATR candles,
 * taken just before the candles of the range), never in a fixed price, so a quiet market and a
 * wild one are read the same way.
 *
 * A range of n candles (RANGE_MIN..RANGE_MAX) ending at the newest finished candle, when all of:
 *  1. tight:     its height (highest high − lowest low) is at most RANGE_SIZE × √n ATR (a random
 *                walk of n candles spans about √n ATR, so this is tighter than chance);
 *  2. sideways:  at least RANGE_CROSS of its candles reach across its middle (a trend does not);
 *  3. respected: the newest candle stays inside (high and low) the box the earlier ones made.
 * When several lengths qualify, the longest wins.
 *
 * Life of a range: only the latest one is kept. It runs until a candle CLOSES above its high
 * (bullish breakout) or below its low (bearish); a wick beyond it that closes back inside is no
 * breakout. After a breakout it stays as it is until a new range is confirmed, which then
 * replaces it (the old one and its data are dropped). A new range is looked for only after the
 * breakout; it may enclose the broken one and its failed breakout (a small range that grew into a
 * bigger one) but never reaches back before the broken one's first candle.
 *
 * POC (point of control): the price where the range traded the most volume. Each of its
 * finished candles spreads its volume over POC_BINS price bins between the range's low and high:
 * half evenly over the candle's high-low, half over its body. The fullest bin's middle is the POC
 * (a tie goes to the bin nearest the middle). It follows each candle that closes inside the range
 * and stays as it is from the breakout on.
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

/** What the window draws of a range: its box, POC, profile (0..1, fullest = 1) and breakout. */
function shown(r) {
  const bin = pocBin(r.vol), max = r.vol[bin] || 1, step = (r.hi - r.lo) / POC_BINS;
  return {
    start: r.start, n: r.n, hi: r.hi, lo: r.lo,
    poc: r.lo + (bin + 0.5) * step, pocBin: bin,
    profile: Array.from(r.vol, (x) => Math.round((x / max) * 1000) / 1000),
    out: r.out ? { ...r.out } : null,
  };
}

/**
 * Ranges of finished candles ({ t, o, h, l, c, v }, oldest first): the latest range
 * (`latest`: { start, n, hi, lo, poc, pocBin, profile, out: null | { t, dir } }, or null) and
 * the breakouts from `since` on (`count`: { up, down }; null without `since`). A breakout
 * counts when its candle's time is at or after `since` (the latest external CHoCH).
 */
export function rangeStructure(candles, { since = null } = {}) {
  const list = (candles ?? []).filter(finite);
  const atr = atrSeries(list);
  let range = null, from = 0, up = 0, down = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (range && !range.out) {
      if (b.c > range.hi || b.c < range.lo) {
        const dir = b.c > range.hi ? 1 : -1;
        range.out = { t: b.t, dir };
        if (since != null && b.t >= since) { if (dir > 0) up++; else down++; }
        from = range.s;
      } else addVolume(range, b);
      continue;
    }
    const w = rangeAt(list, atr, i, from);
    if (!w) continue;
    // a new range: the previous one (and its profile) is dropped
    range = { ...w, start: list[w.s].t, vol: new Float64Array(POC_BINS), out: null };
    for (let j = w.s; j <= i; j++) addVolume(range, list[j]);
  }
  return { latest: range && shown(range), count: since == null ? null : { up, down } };
}
