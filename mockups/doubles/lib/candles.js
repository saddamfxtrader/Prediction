/*
 * Candles for the mockup's tools: the kept M1 candles ([t, o, h, l, c, v], oldest first) grouped into
 * whole M5 / M15 candles, as Binance makes them (checked: tools/fetch-archive.mjs). A group with a
 * minute missing is left out (no candle is invented).
 */
export function group(m1, ms) {
  const out = [];
  let g = null, count = 0;
  const per = ms / 60_000;
  const close = () => { if (g && count === per) out.push(g); };
  for (const r of m1) {
    const t = Math.floor(r[0] / ms) * ms;
    if (!g || g.t !== t) { close(); g = { t, o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }; count = 1; continue; }
    g.h = Math.max(g.h, r[2]); g.l = Math.min(g.l, r[3]); g.c = r[4]; g.v += r[5]; count++;
  }
  close();
  return out;
}
export const bars = (m1) => m1.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }));
