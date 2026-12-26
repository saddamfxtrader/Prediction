/*
 * The break of the key level as a plain fact, nothing foretold. Pure. A break: an M5 candle closes beyond the level that stood on the chart when it opened, on the side the level guarded. Then the next AHEAD closes are watched:
 *   n = 0 … 5, word null : so many closes since the break, all still beyond · word 'FAKE': close no. n came back · word 'HELD': all six stayed beyond. The word stands for SHOWN candles more.
 */
export const AHEAD = 6, SHOWN = 6, MOST = 2, M5 = 300_000;
/**
 * holds: [{ T (a candle's opening), price, side (1: above price, -1: below) or null }, …] oldest first; closeOf(t): the close of the M5 candle opened at t; now: the running candle's opening.
 * → the breaks still shown, the newest first, at most MOST: { t: the breaking candle's opening, price, side, n, word, end }. While a break is watched, and at the close that judges it, the same level has no second one.
 */
export function watchesOf(holds, closeOf, now) {
  const all = []; for (const h of holds) { if (!h || h.price === null || h.T >= now || !(h.side * (closeOf(h.T) - h.price) > 0)) continue; if (all.some((w) => Math.abs(w.price - h.price) < 1e-9 && h.T < w.end)) continue; all.push(follow({ t: h.T, price: h.price, side: h.side }, closeOf, now)); }
  return all.filter((w) => w.word === null || now - w.end < SHOWN * M5).reverse().slice(0, MOST);
}
export function follow(b, closeOf, now) {
  for (let n = 1; n <= AHEAD; n++) { const t = b.t + n * M5; if (t >= now) return { ...b, n: n - 1, word: null, end: now }; if (b.side * (closeOf(t) - b.price) <= 0) return { ...b, n, word: 'FAKE', end: t + M5 }; }
  return { ...b, n: AHEAD, word: 'HELD', end: b.t + (AHEAD + 1) * M5 };
}
