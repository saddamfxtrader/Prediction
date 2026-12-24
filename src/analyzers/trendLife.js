/*
 * The life of one trend depth (Micro, Middle or Main of one timeframe), candle by candle: about to form → started →
 * getting stronger → holds → weakening → ending → ended. Its number v comes from src/analyzers/trend.js: how steep the
 * depth's average is, in "ordinary noises" (+ bullish, − bearish; |v| 1 is what a market without any trend shows).
 *
 * Each step uses only the state before it and this candle: a finished candle's state never changes later, and the same
 * candles give the same states after a reload. All limits were found on BTCUSDT candles of January 2025 … November
 * 2025 and checked on December 2025 … May 2026 (mockups/adx-v2: every setting tried is kept there).
 *
 * A state:
 *   side      +1 bullish, −1 bearish, 0 none (sideways). On at |v| 0.6; off when v falls under 0.2 (Micro) or 0 (Middle, Main).
 *   level     0 none, ±1 Weak, ±2 plain (|v| 0.6 or more), ±3 Strong (1 or more); + bullish. Main leaves a level only 0.15 under
 *             where it entered it, and is never Strong while the small structure (I CHoCH / BOS) is against it.
 *   phase     without a side   flat       nothing coming
 *                              forming    0.3 or more and still growing (to: the side it would be). Not said of Micro: there it is ordinary.
 *                              end        the first candle without the side it had (was)
 *             with a side      start      its first candle
 *                              rising     its best number is new (made within the last 1 / 3 / 9 candles)
 *                              steady     it holds
 *                              weakening  under half of its best, until it is back over 0.65 of it
 *                              ending     under 0.3, until it is back over 0.4; or a FAST CHANGE against it, until a new best
 *   fast      a FAST CHANGE on this candle: +1 / −1 the way price went: 3 (Middle) or 5 (Main) usual candles (ATRref) against
 *             the side within 3 candles, or the side turned straight into the other one; 0 none. Not said of Micro: there it is ordinary.
 *   strength  0 – 99: how many of 100 candles of a market without a trend show less than this one
 *   age       candles since this side (or sideways) began, 0 = this one; more: it began before the first candle known, so it is older than age says
 *   last      the side it has or had last (0 none yet): the side of the candles its line stays on while it has none
 *   way       while Middle is ending: 'other' once Micro is on the other side (the next side is then the other one in 63 – 68 %,
 *             else in 40 – 49 %). For Main and Micro nothing tells it beforehand.
 *   up, down  the chance that the trend really goes that way (0 … 1), and confirmed: the side's second grade. Filled in by src/analyzers/trend.js from
 *             src/analyzers/trendSure.js for finished candles; on the running candle null and false
 *   risk      Main's alone: it is at risk (atRisk), the one thing the picture says in amber. Filled in by src/analyzers/trend.js
 * (peak, since, held, hit, fastAge: what the next step needs.)
 */
export const TREND_RULES = Object.freeze({
  micro: Object.freeze({ on: 0.6, off: 0.2, give: 0, fresh: 1, fast: null, forming: false }),
  middle: Object.freeze({ on: 0.6, off: 0, give: 0, fresh: 3, fast: 3, forming: true }),
  main: Object.freeze({ on: 0.6, off: 0, give: 0.15, fresh: 9, fast: 5, forming: true }),
});
export const TREND_PHASES = Object.freeze(['flat', 'forming', 'end', 'start', 'rising', 'steady', 'weakening', 'ending']);
const PLAIN = 0.6, STRONG = 1, FORM = 0.3, HALF = 0.5, BACK = 0.65, LOW = 0.3, LOW_BACK = 0.4;
/** Of 100 candles without a trend, how many show less than |v| (measured on real candles turned up or down at random). */
const SHARE = [[0, 0], [0.3, 31], [0.6, 56], [1, 77], [1.5, 89], [2, 95], [2.5, 97], [3, 98], [4, 99]];

/** Main at risk from |v| RISK down while it weakens, until it is back over RISK_BACK (so that it does not flicker about one number). */
export const RISK = 0.6, RISK_BACK = 0.9;
/** Whether Main is at risk at this candle: it is ending, Middle is against it, or it has weakened to an ordinary noise. was: Main's state before it. */
export function atRisk({ middle, main }, was) {
  if (!main.side) return false;
  if (main.phase === 'ending' || middle.side === -main.side) return true;
  return main.phase === 'weakening' && Math.abs(main.v) < (was?.risk && was.side === main.side ? RISK_BACK : RISK);
}
/** Whether depth d of a row is drawn amber: Main while it is at risk; Middle, running out, only while there is no Main (it leads then); Micro never. */
export function amberOf({ middle, main }, d) {
  if (main.side) return d === 'main' && main.risk === true;
  return d === 'middle' && (middle.phase === 'weakening' || middle.phase === 'ending');
}

/** The strength 0 – 99 of a number's size a ≥ 0. */
export function strengthOf(a) {
  const i = SHARE.findIndex(([x]) => x >= a);
  if (i < 0) return 99;
  if (!i) return 0;
  const [x0, y0] = SHARE[i - 1], [x1, y1] = SHARE[i];
  return Math.round(y0 + ((a - x0) / (x1 - x0)) * (y1 - y0));
}

/**
 * One candle further: the state of depth d ('micro', 'middle', 'main') after `prev` (null: the first candle).
 * x: { v, move: [the largest rise, the largest fall] of the close against those 1, 2 and 3 candles ago (≥ 0, in ATRref),
 * lower: the side of the next smaller depth at this candle, inner: the side of the small structure (I) }.
 */
export function nextState(prev, x, d) {
  const R = TREND_RULES[d], { v } = x, a = Math.abs(v), was = prev?.side ?? 0;
  const side = v >= R.on ? 1 : v <= -R.on ? -1 : was && was * v >= R.off ? was : 0, m = side * v, same = Boolean(prev) && side === was;
  const s = {
    v, side, was, to: 0, level: 0, phase: 'flat', way: null, fast: 0, last: side || (prev?.last ?? 0),
    age: same ? prev.age + 1 : 0, more: same ? prev.more : !prev, strength: strengthOf(side ? Math.max(0, m) : a), peak: 0, since: 0, held: 0, hit: false, fastAge: 0,
    up: null, down: null, confirmed: false,
  };
  if (R.fast) {
    if (was && side === -was) s.fast = side;
    else if (was && x.move[was > 0 ? 1 : 0] >= R.fast && !(prev.fastAge <= 3)) s.fast = -was; // (one push is one change)
  }
  s.fastAge = s.fast ? 0 : (prev?.fastAge ?? 99) + 1;
  if (!side) {
    if (was) s.phase = 'end';
    else if (R.forming && a >= FORM && prev && (Math.sign(prev.v) !== Math.sign(v) || a > Math.abs(prev.v))) Object.assign(s, { phase: 'forming', to: Math.sign(v) });
    return s;
  }
  const top = same ? Math.abs(prev.held) : 0, at = (limit, held) => m >= limit - (held ? R.give : 0);
  const held = at(STRONG, top === 3) ? 3 : at(PLAIN, top >= 2) ? 2 : 1;
  s.held = side * held;
  s.level = side * (held === 3 && d === 'main' && x.inner === -side ? 2 : held);
  if (!same) return Object.assign(s, { peak: m, phase: 'start' });
  s.peak = Math.max(prev.peak, m);
  s.since = m >= prev.peak ? 0 : prev.since + 1;
  s.hit = s.fast === -side || (prev.hit && s.since > 0); // a FAST CHANGE against it holds until a new best
  const low = m < (prev.phase === 'ending' ? LOW_BACK : LOW);
  const weak = m < (prev.phase === 'weakening' || prev.phase === 'ending' ? BACK : HALF) * s.peak;
  s.phase = low || s.hit ? 'ending' : weak ? 'weakening' : s.since <= R.fresh - 1 ? 'rising' : 'steady';
  if (s.phase === 'ending' && d === 'middle' && x.lower === -side) s.way = 'other';
  return s;
}
