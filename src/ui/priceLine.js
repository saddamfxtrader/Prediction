/*
 * The line at the price now on the chart, called from src/ui/pipDraw.js: pure white, from side to side of the chart, drawn after everything else there, the candles too: nothing ever hides it
 * (the owner's choice). What is written on the chart makes room for it instead (priceRoom, clearOfPrice): the key level's label and its tiles, the Break Watch's words, the CHoCH / BOS words.
 */

/** Its colour; in lines: its thickness (4 px in a 1280 × 720 picture), its dark edge at each side (it is told from whatever it crosses), the air between it and what makes room. */
export const PRICE_LINE = Object.freeze({ color: '#ffffff', width: 0.05, edge: 0.02, air: 0.03 });

/** Draws it at y, never out of the chart (area). ground: the dark edge's colour. In a dimmed picture (the data is not live) it is dimmed too, on an edge that is not. */
export function priceLine(c, y, area, line, ground) {
  const w = Math.max(1.5, PRICE_LINE.width * line), was = c.globalAlpha;
  const bar = (h, color) => { const y0 = Math.max(area.y, y - h / 2); c.fillStyle = color; c.fillRect(area.x, y0, area.w, Math.min(area.y + area.h, y + h / 2) - y0); };
  c.globalAlpha = 1;
  bar(w + 2 * PRICE_LINE.edge * line, ground);
  c.globalAlpha = was;
  bar(w, PRICE_LINE.color);
}

/**
 * Its room, for what is written on the chart to keep clear of, two boxes from side to side: { at: the line's own, at y; candle: that of every price of the running candle b }.
 * A label goes by the second where it can: then it moves when the price comes to it and stays so until the candle closes, and never to and fro with the trades.
 */
export function priceRoom(y, b, { py, area, line }) {
  const r = (PRICE_LINE.width / 2 + PRICE_LINE.edge + PRICE_LINE.air) * line, box = (y0, y1) => ({ x0: area.x, x1: area.x + area.w, y0: y0 - r, y1: y1 + r });
  return { at: box(y, y), candle: box(Math.min(y, py(b.h)), Math.max(y, py(b.l))) };
}

/** Of the places (boxes, the best first; none: null) the first that the line leaves free: at every price of the running candle, else at the price now; else the best. now: priceRoom's, or null: there is no line. */
export function clearOfPrice(places, now) {
  const free = (r) => places.find((b) => b.y1 <= r.y0 || b.y0 >= r.y1);
  return (now && (free(now.candle) ?? free(now.at))) ?? places[0] ?? null;
}
