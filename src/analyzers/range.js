/*
 * Consolidation ranges of M5, shown in the floating window's chart (and their breakouts
 * counted in the E and I rows). Read from the timeframe's OWN finished candles only, so a range
 * is confirmed, and broken, when a candle closes, and never changes inside the running candle.
 *
 * Bodies only: a range is drawn around candle BODIES (open–close), never their wicks. A wick is
 * a price that was refused, so it is no edge of the range; the box is where the candles CLOSED.
 *
 * Volatility: every limit is measured in ATR (Wilder's average true range of RANGE_ATR candles,
 * taken just before the candles of the range, wicks included), never in a fixed price, so a quiet
 * market and a wild one are read the same way.
 *
 * A range of n candles (RANGE_MIN..RANGE_MAX) ending at the newest finished candle, when all of:
 *  1. tight:     the height of its bodies (highest body top − lowest body bottom) is at most
 *                RANGE_SIZE × √n ATR (a random walk of n candles spans about √n ATR, so this is
 *                tighter than chance);
 *  2. real:      that height is at least RANGE_FLOOR ATR: a box thinner than the market's own
 *                noise (a few dojis in a row) is no range;
 *  3. sideways:  its bodies sit at its middle, so price went back and forth through it (a trend,
 *                or a V, does not): a body across the middle (from below it to above it) scores
 *                1, one that stays on a side scores less the farther it stays from the middle
 *                (0 at an edge); the average is at least RANGE_SIDEWAYS, with two bodies or more
 *                across (a smooth rule: a body a little short of the middle counts almost as
 *                much as one across it, not as nothing);
 *  4. two-sided: without its biggest body, the other bodies still span at least RANGE_SUPPORT of
 *                its height, so the box is held by several candles, not drawn by one big candle;
 *  5. respected: the newest body stays inside the box the earlier bodies made.
 * The smallest is two candles: both bodies across the middle, the second inside the first. Ranges
 * are looked for at every candle that closes, so a small one is found as soon as it forms. When
 * several lengths qualify at once, the longest wins.
 *
 * A range's box never grows: once confirmed, its candles (start .. end), high and low are fixed,
 * so a small range never turns into a bigger one. It runs until a real breakout, and while it
 * runs it lasts in time: every candle that closes inside it (up to `last`) adds its volume to its
 * profile, so its POC is always where it traded the most so far. A wick beyond it is nothing. A
 * close beyond it (above its high: bullish, below its low: bearish), measured in the ATR just
 * before that candle, is:
 *  - a touch, when it is less than BREAK_MARGIN ATR beyond: the range runs on (that candle is not
 *    added to it), no mark, no sound, no count;
 *  - a breakout, when it is BREAK_MARGIN ATR beyond or more (at once), or the BREAK_CLOSES-th close
 *    in a row beyond the same edge (price stayed out). Its profile and POC are final then (the
 *    breakout candle is not added), it is counted and its sound plays.
 * A breakout fails when, within FAIL_WINDOW candles after it, a candle closes back at or past the
 * broken edge (inside the box, or through it) before price went FAIL_RUN ATR beyond that edge
 * (wicks, the breakout candle's too). Then it is kept in the range's `failed` list (drawn as a
 * hollow grey mark), it leaves the counts (its sound has played), and the same range runs on,
 * its box unchanged: one place, one range. That candle is read as the range's again (inside:
 * its volume joins the profile; beyond the other edge: a touch or a breakout of that side). Once
 * price went FAIL_RUN ATR beyond, or FAIL_WINDOW candles closed without coming back, the breakout
 * is real. One range runs at a time: the next one is looked for once a breakout is real, from the
 * candle after it, so ranges never overlap and a broken one is never taken into a bigger one.
 *
 * Ranges are kept by the structure leg they belong to (all kept ones are drawn). An external
 * CHoCH (E CH turns bullish / bearish) ends the old large trend, but the move that made it began
 * at the latest internal CHoCH before it (I CH turned first, or on the same candle): the ranges
 * of that internal leg are the first ranges of the new trend. So at each external CHoCH:
 *   - every range that began at or before that internal CHoCH, the running one too, is dropped:
 *     it belongs to the old trend;
 *   - every range that began after it stays as it was, the running one too (it runs on);
 *   - new ones are looked for only after that internal CHoCH;
 *   - the E count starts again at 0/0.
 * When I CH turned on the E CHoCH candle itself (or never), all are dropped and new ones are
 * looked for from the candle after it. An internal CHoCH drops no range. A range that breaks on
 * a CHoCH candle itself still gives its breakout (for the sound) but is not counted in that row.
 * The I count is every breakout after the latest internal CHoCH: it starts again at 0/0 there.
 *
 * POC (point of control): the price where the range traded the most volume, its strongest
 * price. Each of its candles (its own and those that closed inside it later) spreads its volume
 * over POC_BINS price bins between the range's low and high: half evenly over the part of its
 * high–low inside the box, half over its body.
 * The fullest bin's middle is the POC (a tie goes to the bin nearest the middle).
 */

/** Fewest and most candles in a range. */
export const RANGE_MIN = 2;
export const RANGE_MAX = 14;
/** Candles of the ATR the limits are measured in. */
export const RANGE_ATR = 14;
/** Most height of a range of n candles, in ATR: RANGE_SIZE × √n. */
export const RANGE_SIZE = 0.8;
/** Least height of a range, in ATR: thinner is noise. */
export const RANGE_FLOOR = 0.2;
/**
 * Least average score of a range's bodies at its middle: 1 for a body across it, less the farther
 * a body stays from it (0 at an edge).
 */
export const RANGE_SIDEWAYS = 0.9;
/** Least share of a range's height its bodies span without the biggest one. */
export const RANGE_SUPPORT = 0.5;
/** Price bins of the volume profile. */
export const POC_BINS = 24;
/** A close at least this far beyond an edge (in ATR) breaks the range at once; nearer, it only touches it. */
export const BREAK_MARGIN = 0.5;
/** Closes in a row beyond the same edge that break the range, however near. */
export const BREAK_CLOSES = 3;
/** Candles after a breakout in which a close back at or past the broken edge makes it a failed one. */
export const FAIL_WINDOW = 3;
/** Once price went this far beyond the broken edge (in ATR), the breakout is real. */
export const FAIL_RUN = 1;

const finite = (b) => [b?.o, b?.h, b?.l, b?.c].every(Number.isFinite) && Number.isFinite(b?.t);
/** The top and the bottom of a candle's body. */
const top = (b) => Math.max(b.o, b.c);
const bottom = (b) => Math.min(b.o, b.c);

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
 * The bodies of candles s..i sit at the middle of hi..lo: two or more reach across it (below and
 * above it; a body that only touches it does not), and their average score is RANGE_SIDEWAYS or
 * more (1 across it; on one side 1 − its distance from the middle / half the height).
 */
function sideways(candles, s, i, hi, lo) {
  const mid = (hi + lo) / 2, half = (hi - lo) / 2;
  let across = 0, score = 0;
  for (let j = s; j <= i; j++) {
    const t = top(candles[j]), b = bottom(candles[j]);
    if (b < mid && t > mid) {
      across++;
      score += 1;
    } else score += Math.max(0, 1 - (b >= mid ? b - mid : mid - t) / half);
  }
  return across >= 2 && score >= RANGE_SIDEWAYS * (i - s + 1) - 1e-9;
}

/** Without the biggest body of candles s..i, the others still span RANGE_SUPPORT of hi..lo. */
function twoSided(candles, s, i, hi, lo) {
  let big = s;
  for (let j = s + 1; j <= i; j++) if (top(candles[j]) - bottom(candles[j]) > top(candles[big]) - bottom(candles[big])) big = j;
  let h = -Infinity, l = Infinity;
  for (let j = s; j <= i; j++) {
    if (j === big) continue;
    h = Math.max(h, top(candles[j]));
    l = Math.min(l, bottom(candles[j]));
  }
  return h - l >= RANGE_SUPPORT * (hi - lo);
}

/**
 * The longest range ending at candle i whose first candle is not before `from`
 * ({ s, n, hi, lo }: s = the first candle's index, hi / lo = the box of its bodies), or null.
 */
export function rangeAt(candles, atr, i, from = 0) {
  const last = candles[i];
  let hi = -Infinity, lo = Infinity, best = null;
  for (let n = RANGE_MIN; n <= RANGE_MAX; n++) {
    const s = i - n + 1;
    if (s < from || s < 1) break;
    // the box of the earlier bodies (s .. i-1): the newest body has to stay inside it
    hi = Math.max(hi, top(candles[s]));
    lo = Math.min(lo, bottom(candles[s]));
    if (top(last) > hi || bottom(last) < lo || !(hi > lo)) continue;
    const a = atr[s - 1], height = hi - lo;
    if (!(a > 0) || height > RANGE_SIZE * Math.sqrt(n) * a || height < RANGE_FLOOR * a) continue;
    if (!sideways(candles, s, i, hi, lo) || !twoSided(candles, s, i, hi, lo)) continue;
    best = { s, n, hi, lo };
  }
  return best;
}

/** Spreads volume v evenly over the bins between prices a and b (clipped to the box). */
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

/**
 * What the window draws of a range: its candles, box, the newest candle that closed inside it,
 * POC, profile (0..1, fullest = 1), breakout and failed breakouts.
 */
function shown(r) {
  const bin = pocBin(r.vol), max = r.vol[bin] || 1, step = (r.hi - r.lo) / POC_BINS;
  return {
    start: r.start, end: r.end, last: r.last, n: r.n, hi: r.hi, lo: r.lo,
    poc: r.lo + (bin + 0.5) * step, pocBin: bin,
    profile: Array.from(r.vol, (x) => Math.round((x / max) * 1000) / 1000),
    out: r.out ? { ...r.out } : null,
    failed: r.failed.map((f) => ({ ...f })),
  };
}

/**
 * Ranges of finished candles ({ t, o, h, l, c, v }, oldest first).
 *   external  the times of the external CHoCH candles (all of them)
 *   internal  the times of the internal CHoCH candles (all of them)
 * Returns
 *   ranges    every range kept (see above: since the internal CHoCH that began the latest E CHoCH's
 *             move; since the first candle without an E CHoCH), oldest first:
 *             { start, end (its first and last own candle), last (the newest candle that closed
 *             inside it, end or later), n, hi, lo, poc, pocBin, profile, out: null | { t, dir },
 *             failed: [{ t, dir, back }] (its failed breakouts, oldest first: the breakout candle,
 *             its direction and the candle that closed back) }
 *   count     { external, internal }: the bullish / bearish breakouts ({ up, down }) since the
 *             latest external CHoCH (null: none yet) and since the latest internal one (null: none),
 *             failed ones not counted
 *   breakout  the latest breakout ({ t, dir }), one on a CHoCH candle too, or a failed one: for
 *             its sound, played when it closed; or null
 */
export function rangeStructure(candles, { external: eTimes = [], internal: iTimes = [] } = {}) {
  const list = (candles ?? []).filter(finite);
  const atr = atrSeries(list);
  const legs = (iTimes ?? []).filter(Number.isFinite).sort((a, b) => a - b);
  // each external CHoCH candle → the internal CHoCH that began its move (the latest at or before
  // it; the CHoCH candle itself without one): the ranges kept there begin after it
  const cuts = new Map();
  for (const e of (eTimes ?? []).filter(Number.isFinite)) {
    let cut = e;
    for (const t of legs) if (t <= e) cut = t;
    cuts.set(e, cut);
  }
  const since = legs.length ? legs.at(-1) : null, inner = since != null;
  const external = { up: 0, down: 0 }, internal = { up: 0, down: 0 };
  // active: the range running; watch: its breakout while it can still fail
  // ({ r, i, atr, run: how far price went beyond the edge, era: of the E count, inner: in the I count })
  let ranges = [], active = null, watch = null, from = 0, breakout = null, era = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (watch) {
      const r = watch.r, dir = r.out.dir, side = dir > 0 ? 'up' : 'down';
      watch.run = Math.max(watch.run, dir > 0 ? b.h - r.hi : r.lo - b.l);
      const real = watch.run >= FAIL_RUN * watch.atr;
      if (!real && (dir > 0 ? b.c <= r.hi : b.c >= r.lo)) { // back before it went far: a failed breakout
        if (watch.era === era) external[side]--;
        if (watch.inner) internal[side]--;
        r.failed.push({ t: r.out.t, dir, back: b.t });
        r.out = null;
        active = r; // the same range runs on; this candle is read as its own below
        watch = null;
      } else if (real || i - watch.i >= FAIL_WINDOW) watch = null; // it held: a real breakout
    }
    if (active) {
      const r = active, dir = b.c > r.hi ? 1 : b.c < r.lo ? -1 : 0;
      if (!dir) { // it closed inside: the range lasts, its volume joins the profile
        r.streak = null;
        addVolume(r, b);
        r.last = b.t;
      } else {
        const a = atr[i - 1], beyond = dir > 0 ? b.c - r.hi : r.lo - b.c;
        const streak = r.streak?.dir === dir ? r.streak.n + 1 : 1;
        if (beyond >= BREAK_MARGIN * a || streak >= BREAK_CLOSES) { // a breakout
          const side = dir > 0 ? 'up' : 'down', counted = inner && b.t > since;
          r.out = { t: b.t, dir };
          r.streak = null;
          breakout = { t: b.t, dir };
          external[side]++;
          if (counted) internal[side]++;
          const run = dir > 0 ? b.h - r.hi : r.lo - b.l;
          watch = run < FAIL_RUN * a ? { r, i, atr: a, run, era, inner: counted } : null;
          active = null;
          from = i + 1;
        } else r.streak = { dir, n: streak }; // only a touch: it runs on
      }
    }
    if (cuts.has(b.t)) { // an external CHoCH: the ranges of the old trend go, those of its move stay
      const cut = cuts.get(b.t);
      ranges = ranges.filter((r) => r.start > cut);
      if (active && active.start <= cut) active = null;
      if (watch && watch.r.start <= cut) watch = null;
      while (from < list.length && list[from].t <= cut) from++;
      external.up = 0;
      external.down = 0;
      era++;
    }
    if (active || watch || i < from) continue;
    const w = rangeAt(list, atr, i, from);
    if (!w) continue;
    // a new range, its box fixed from now on
    active = { ...w, start: list[w.s].t, end: b.t, last: b.t, vol: new Float64Array(POC_BINS), out: null, failed: [], streak: null };
    for (let j = w.s; j <= i; j++) addVolume(active, list[j]);
    ranges.push(active);
  }
  return {
    ranges: ranges.map(shown),
    count: { external: cuts.size ? external : null, internal: inner ? internal : null },
    breakout,
  };
}
