/*
 * Footprint and Level Absorption, read at an M5 close from finished 1-second bars ({ t, o, h, l, c, v, bv }: what the app keeps anyway). Pure. bv: what the aggressive buyers bought, v − bv: what
 * the aggressive sellers sold. A second's volume is spread evenly from its low to its high (the app keeps seconds, not every trade).
 */
export const ROWS = 8, M5 = 300_000;
/** Adds a second's buys and sells to rows of height step from lo on (n of them); what lies outside goes to nobody. → the shares inside */
export function spreadOver(b, lo, step, buy, sell) {
  if (!(b.v > 0)) return; const n = buy.length, s = b.v - b.bv, w = b.h - b.l;
  if (w <= 0) { let i = Math.floor((b.l - lo) / step); if (i === n && b.l <= lo + n * step * (1 + 1e-12)) i = n - 1; if (i >= 0 && i < n) { buy[i] += b.bv; sell[i] += s; } return; }
  for (let i = Math.max(0, Math.floor((b.l - lo) / step)); i < n && lo + i * step < b.h; i++) { const q = (Math.min(b.h, lo + (i + 1) * step) - Math.max(b.l, lo + i * step)) / w; if (q > 0) { buy[i] += q * b.bv; sell[i] += q * s; } }
}
/** Where the words change (tools/words.mjs, set by how often each is said, never by what price did next). */
export const FOOT = Object.freeze({ side: 0.12, top: 3, stuck: 0.06, back: 0.4 });
/** bars: the candle's seconds. → { lo, hi, o, c, step, buy[8], sell[8] (the lowest first), poc, vol, delta (−1 … 1), word: 'BUYERS' | 'SELLERS' | 'EVEN' | 'TRAPPED', side: 1 | −1 | 0 (TRAPPED: who is stuck) } or null */
export function footprint(bars, K = FOOT) {
  let hi = -Infinity, lo = Infinity, B = 0, V = 0; for (const b of bars) if (b.v > 0) { hi = Math.max(hi, b.h); lo = Math.min(lo, b.l); B += b.bv; V += b.v; }
  if (!(V > 0) || !(hi > lo)) return null; const step = (hi - lo) / ROWS, buy = new Array(ROWS).fill(0), sell = new Array(ROWS).fill(0); for (const b of bars) spreadOver(b, lo, step, buy, sell);
  const o = bars[0].o, c = bars.at(-1).c; return { lo, hi, o, c, step, buy, sell, ...wordOf({ buy, sell, vol: V, delta: (2 * B - V) / V, at: (c - lo) / (hi - lo) }, K) };
}
export function wordOf({ buy, sell, vol, delta, at }, K = FOOT) {
  let poc = 0; for (let i = 1; i < ROWS; i++) if (buy[i] + sell[i] > buy[poc] + sell[poc]) poc = i;
  let up = 0, down = 0; for (let i = 0; i < K.top; i++) { up += buy[ROWS - 1 - i] - sell[ROWS - 1 - i]; down += sell[i] - buy[i]; }
  const stuckUp = up / vol >= K.stuck && at <= K.back, stuckDown = down / vol >= K.stuck && at >= 1 - K.back;
  const word = stuckUp !== stuckDown ? 'TRAPPED' : delta >= K.side ? 'BUYERS' : delta <= -K.side ? 'SELLERS' : 'EVEN';
  return { poc, vol, delta, word, side: word === 'TRAPPED' ? (stuckUp ? 1 : -1) : word === 'BUYERS' ? 1 : word === 'SELLERS' ? -1 : 0 };
}

/** band: half of the zone round the level, in ATR (the level engine's own TESTING); candles: how far back; hit, heavy: how many times a side's usual candle must have come at it; through: a close this far beyond (ATR; the level engine itself says BROKEN later, from 0.5 on). */
export const ABSORB = Object.freeze({ band: 0.25, candles: 3, hit: 1, heavy: 2, light: 0.15, through: 0.1 });
/**
 * What came at a level in the last three closed candles. list: their seconds; level: its price; a: the M5 ATR; side: 1 the price is held up from below (support), −1 held down (resistance): that of the
 * close before them; usual: a side's usual volume in a candle; closes: the three closes. → { force (times usual, against the level), back (times usual, for it), deep (how far beyond a wick went, ATR), word } or null: nobody came
 */
export function absorption({ list, level, a, side, usual, closes }, K = ABSORB) {
  const lo = level - K.band * a, buy = [0], sell = [0]; let far = -Infinity; for (const b of list) { spreadOver(b, lo, 2 * K.band * a, buy, sell); if (b.v > 0) far = Math.max(far, side > 0 ? level - b.l : b.h - level); }
  const force = (side > 0 ? sell[0] : buy[0]) / usual, back = (side > 0 ? buy[0] : sell[0]) / usual; if (!(force >= K.light)) return null;
  const beyond = (side * (level - closes.at(-1))) / a;
  return { force, back, side, deep: Math.max(0, far / a), beyond, word: beyond >= K.through ? 'THROUGH' : beyond > 0 ? 'UNSURE' : force >= K.hit ? 'ABSORBED' : 'LIGHT' };
}
