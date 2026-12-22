/*
 * The state machine of one depth (Micro, Middle or Main), candle by candle, from step 2's number: the EMA's slope in
 * "ordinary noises" (lib/chosen.js), + bullish. Each step uses only the state before it and this candle, so a state
 * never changes later. The limits are those data/states-*.json gave (tools/states.mjs), by the rules of data/plan-step3.json.
 *
 * level    0 sideways, ±1 Weak (under 0.6), ±2 plain, ±3 Strong (from 1.0). Main is never Strong with I CHoCH against it,
 *          and leaves a level only 0.15 under where it is entered.
 * phase    without a side:  flat      nothing coming
 *                           forming   0.3 or more and still growing (to: the side it would be); not said of Micro (true in a third)
 *                           end       the first candle without the side it had (was: that side)
 *          with a side:     start     its first candle
 *                           rising    its best since it started is new (made in the last 1 / 3 / 9 candles)
 *                           steady    between
 *                           weakening under half of its best, until it is back over 0.65 of it
 *                           ending    under 0.3, until it is back over 0.4; or a FAST CHANGE against it, until a new best
 * way      while ending, Middle only: 'other' when Micro is already on the other side (the next side is then the other one
 *          in 63 – 68 %, else in 40 – 49 %). For Main and Micro nothing told it beforehand.
 * fast     this candle: price went 3 ATRref (Middle) or 5 (Main) against the side within 3 candles, or the side turned straight
 *          into the other one. Not said of Micro: there it is ordinary.
 * age      candles since the side (or sideways) began; more: true when that was before the first candle measured
 * last     the side it has or had last: where its line stays while it is sideways
 * strength 0 – 99: the share of trendless candles that show less
 */
export const RULES = Object.freeze({
  micro: Object.freeze({ on: 0.6, off: 0.2, give: 0, fresh: 1, fast: null, forming: false }),
  middle: Object.freeze({ on: 0.6, off: 0, give: 0, fresh: 3, fast: 3, forming: true }),
  main: Object.freeze({ on: 0.6, off: 0, give: 0.15, fresh: 9, fast: 5, forming: true }),
});
export const PHASES = Object.freeze(['flat', 'forming', 'end', 'start', 'rising', 'steady', 'weakening', 'ending']);
const PLAIN = 0.6, STRONG = 1, FORM = 0.3, HALF = 0.5, BACK = 0.65, LOW = 0.3, LOW_BACK = 0.4;
/** The share (0 – 99) of trendless candles whose number is smaller: noise is close to a bell curve of spread 1 (data/chosen-*.json `cdf` 0.6 → 51 – 62, 1 → 73 – 81, 2 → 94 – 96; a bell curve's 45, 68, 95 would say too little of the middle, so the measured points are used). */
const CDF = [[0, 0], [0.3, 31], [0.6, 56], [1, 77], [1.5, 89], [2, 95], [2.5, 97], [3, 98], [4, 99]];
export function strength(a) {
  const i = CDF.findIndex(([x]) => x >= a); if (i < 0) return 99; if (!i) return 0;
  const [x0, y0] = CDF[i - 1], [x1, y1] = CDF[i]; return Math.round(y0 + ((a - x0) / (x1 - x0)) * (y1 - y0));
}

/**
 * One candle further. prev: the state before (null: none). x: { v, move (price against 3, 2 or 1 candles ago in ATRref:
 * [the largest rise, the largest fall], both ≥ 0), lower (the next smaller depth's side at this candle), inner (I CHoCH / BOS side) }.
 */
export function next(prev, x, d) {
  const R = RULES[d], { v } = x, was = prev?.side ?? 0;
  const side = v >= R.on ? 1 : v <= -R.on ? -1 : was && was * v >= R.off ? was : 0, a = Math.abs(v), m = side * v;
  const s = { v, side, was, to: 0, level: 0, phase: 'flat', way: null, fast: 0, last: side || (prev?.last ?? 0), age: 0, more: false, strength: strength(side ? Math.max(0, m) : a), peak: 0, since: 0 };
  const same = prev && side === was; s.age = same ? prev.age + 1 : 0; s.more = same ? prev.more : !prev;
  if (R.fast) { if (was && side === -was) s.fast = side; else if (was && (was > 0 ? x.move[1] : x.move[0]) >= R.fast && !(prev.fastAge <= 3)) s.fast = -was; }
  s.fastAge = s.fast ? 0 : (prev?.fastAge ?? 99) + 1;
  if (!side) {
    s.was = was;
    if (was) s.phase = 'end';
    else if (R.forming && a >= FORM && prev && (Math.sign(prev.v) !== Math.sign(v) || a > Math.abs(prev.v))) { s.phase = 'forming'; s.to = Math.sign(v); }
    return s;
  }
  // the level: entered at 0.6 and 1, left `give` under it
  const top = same ? Math.abs(prev.held) : 0, at = (limit, held) => m >= limit - (held ? R.give : 0);
  const held = at(STRONG, top === 3) ? 3 : at(PLAIN, top >= 2) ? 2 : 1;
  s.held = side * held; s.level = side * (held === 3 && d === 'main' && x.inner === -side ? 2 : held);
  if (!same) { s.peak = m; s.phase = 'start'; return s; }
  s.peak = Math.max(prev.peak, m); s.since = m >= prev.peak ? 0 : prev.since + 1;
  s.hit = s.fast === -side || (prev.hit && s.since > 0); // a FAST CHANGE against it holds until a new best
  const low = m < (prev.phase === 'ending' ? LOW_BACK : LOW), weak = m < (prev.phase === 'weakening' || prev.phase === 'ending' ? BACK : HALF) * s.peak;
  s.phase = low || s.hit ? 'ending' : weak ? 'weakening' : s.since <= R.fresh - 1 ? 'rising' : 'steady';
  if (s.phase === 'ending' && d === 'middle') s.way = x.lower === -side ? 'other' : null;
  return s;
}

/** The states of all three depths for candles a … b−1 of columns: v: { micro, middle, main }, c, ref, inner (I's side). */
export function states({ v, c, ref, inner }, a = 0, b = c.length) {
  const out = { micro: [], middle: [], main: [] }; let p = {};
  for (let i = a; i < b; i++) {
    const move = [0, 0]; for (let j = 1; j <= 3 && i - j >= a; j++) { const q = (c[i] - c[i - j]) / ref[i]; move[0] = Math.max(move[0], q); move[1] = Math.max(move[1], -q); }
    const n = {}; let lower = 0;
    for (const d of ['micro', 'middle', 'main']) { n[d] = next(p[d] ?? null, { v: v[d][i], move, lower, inner: inner[i] }, d); lower = n[d].side; out[d].push(n[d]); }
    p = n;
  }
  return out;
}
