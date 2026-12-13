/*
 * Two levels of market structure in the SMC sense (BOS / CHoCH), shown in the phone's
 * floating window (rows E and I, of M5). Both are read from the timeframe's OWN finished
 * candles (5m), as a chart shows them, on two swing sizes.
 *
 *  Internal (I)   the small swings: fractal swing highs / lows of INTERNAL_PIVOT candles on
 *                 each side (a 5-candle fractal: a high above the 2 candles before and after it).
 *  External (E)   the large swings: fractals of EXTERNAL_PIVOT candles on each side (a 21-candle
 *                 fractal), the swings the internal ones move inside.
 *
 * A candle CLOSE beyond the latest swing high / low breaks it, once (a wick beyond it that closes
 * back inside is a sweep: the swing stays). A swing is known once its candles on the right have
 * closed. Only finished candles count, so a new swing or break shows when the candle that makes
 * it closes (the next candle's context), as on the chart, and never changes inside a candle.
 *
 * The move's own extreme stands: while the trend is up and its swing high is not broken yet, a
 * LOWER swing high after it does not take its place (and going down, a higher swing low does not
 * replace the unbroken low). So a BOS is always a close beyond the real high (low) of the move,
 * never beyond a smaller swing inside its pullback. The other side is the latest swing as before,
 * so a CHoCH is unchanged: a close beyond the latest swing low of an up move (high of a down one).
 *
 * Every break is labelled as SMC does: a break AGAINST the trend of the previous break is a
 * CHoCH (Change of Character: the trend turns), a break WITH it, or the very first one, is a
 * BOS (Break of Structure: the trend goes on). So each break is either a BOS or a CHoCH, and
 * the window shows the direction of the latest of each (+1 bullish, −1 bearish, 0 none yet).
 * The time of the candle that made the latest BOS is kept (`bosT`: a BOS from before the latest
 * CHoCH is old, drawn grey), and the swing each of the two broke (`chochBreak`, `bosBreak`:
 * { dir, t, price, from }, the chart's two thin lines). The time of the candle that made the
 * latest CHoCH is kept too (`chochT`, and those of all of them, `chochs`): the M5 ranges (src/analyzers/range.js) all start again at every external
 * CHoCH, that is every time E CH turns from bullish to bearish or back, and so does the E row's
 * count of their breakouts; the I row's count starts again at every internal CHoCH.
 */

/** Candles on each side of an internal swing (a 5-candle fractal). */
export const INTERNAL_PIVOT = 2;
/** Candles on each side of an external swing (a 21-candle fractal). */
export const EXTERNAL_PIVOT = 10;

/**
 * Labels one structure break (dir +1 up, −1 down) by the candle at time t of the swing
 * ({ price, t }) as SMC does and updates `state` in place: a CHoCH keeps t (`chochT`, and adds
 * it to `chochs`), a BOS keeps t (`bosT`); each keeps what it broke (`chochBreak` / `bosBreak`:
 * { dir, t, price, from: the swing's candle }, null without the swing).
 */
export function structureBreak(state, dir, t = null, swing = null) {
  const broke = swing && Number.isFinite(swing.price) && Number.isFinite(swing.t) ? { dir, t, price: swing.price, from: swing.t } : null;
  if (state.trend === -dir) {
    state.choch = dir;
    state.chochT = t;
    state.chochBreak = broke;
    if (t != null) (state.chochs ??= []).push(t);
  } else {
    state.bos = dir;
    state.bosT = t;
    state.bosBreak = broke;
  }
  state.trend = dir;
  return state;
}

const finiteBar = (b) => Number.isFinite(b?.h) && Number.isFinite(b?.l) && Number.isFinite(b?.c);

/**
 * Adds one FINISHED candle ({ t, h, l, c }) to a fractal structure state (in place): the candle
 * `strength` back becomes the swing high / low when it is a fractal (but not a lower high while
 * the trend is up and the move's high stands unbroken, nor a higher low going down), then this
 * candle's close may break the swing (once). `st.recent` keeps the last 2·strength + 1 candles.
 */
export function addFractalCandle(st, bar, strength) {
  if (!finiteBar(bar)) return st;
  const k = Math.max(1, Math.round(strength));
  const r = st.recent;
  r.push({ t: bar.t, h: bar.h, l: bar.l, c: bar.c });
  if (r.length > 2 * k + 1) r.shift();
  if (r.length === 2 * k + 1) {
    const b = r[k];
    let high = true, low = true;
    for (let d = 1; d <= k; d++) {
      if (!(b.h > r[k - d].h && b.h >= r[k + d].h)) high = false;
      if (!(b.l < r[k - d].l && b.l <= r[k + d].l)) low = false;
    }
    // the move's own extreme stands until a close beyond it: its BOS
    const standsHigh = st.trend > 0 && st.high && !st.high.broken && b.h < st.high.price;
    const standsLow = st.trend < 0 && st.low && !st.low.broken && b.l > st.low.price;
    if (high && !standsHigh) st.high = { price: b.h, t: b.t, broken: false };
    if (low && !standsLow) st.low = { price: b.l, t: b.t, broken: false };
  }
  const close = bar.c;
  if (st.high && !st.high.broken && close > st.high.price) { st.high.broken = true; structureBreak(st, 1, bar.t, st.high); }
  if (st.low && !st.low.broken && close < st.low.price) { st.low.broken = true; structureBreak(st, -1, bar.t, st.low); }
  return st;
}

/**
 * Fractal structure of finished candles ({ t, h, l, c }, oldest first): the swing high and low
 * now ({ price, t, broken }), the SMC labels of the breaks so far ({ trend, bos, choch }:
 * +1 / −1, 0 = none yet; chochT / bosT = the time of the candle of the latest CHoCH / BOS, null
 * none yet; chochs = the times of all CHoCHs, oldest first; chochBreak / bosBreak = the swing the
 * latest CHoCH / BOS broke, { dir, t, price, from }, null none yet) and the last candles
 * (`recent`). A swing at candle j is known once `strength` candles closed after it; a later close
 * beyond it breaks it (once).
 */
export function fractalStructure(candles, { strength = INTERNAL_PIVOT } = {}) {
  const st = { high: null, low: null, trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: [], chochBreak: null, bosBreak: null, recent: [] };
  for (const b of candles ?? []) addFractalCandle(st, b, strength);
  return st;
}
