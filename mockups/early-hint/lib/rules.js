/*
 * The two rules of the mockup, over the card's answers of the finished M5 candles, oldest first ({ t, side, sure, confirmed }):
 *  level 0 a plain side (or WAIT), 1 the hint: 70 % or more, kept until under 65 % (so it does not flicker about 70), 2 CONFIRMED.
 *  sound +1 / −1 at the candle whose close makes the card CONFIRMED; not again for the same side within an hour of the last CONFIRMED's end.
 */
export const HINT_ON = 70, HINT_OFF = 65, QUIET = 12;
export function steps(list) {
  let level = 0, side = 0, last = 0, end = -Infinity;
  return list.map((x, i) => {
    const kept = level > 0 && side === x.side;
    const now = !x.side ? 0 : x.confirmed ? 2 : x.sure >= HINT_ON || (kept && x.sure >= HINT_OFF) ? 1 : 0;
    const sound = now === 2 && !(level === 2 && side === x.side) && (last !== x.side || i - end > QUIET) ? x.side : 0;
    if (now === 2) { last = x.side; end = i + 1; }
    level = now; side = x.side;
    return { ...x, level, sound };
  });
}
