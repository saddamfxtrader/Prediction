/*
 * The line at the price now on the chart, called from src/ui/pipDraw.js: thin and pure white, from side to side of the chart, drawn after everything else there, the candles too: nothing ever hides it
 * (the owner's choice). What is written on the chart makes room for it instead (priceRoom, clearOfPrice): the key level's label and its tiles, the Break Watch's words, the CHoCH / BOS words.
 */

/** Its colour; in lines: its thickness (2 px in a 1280 × 720 picture; no edge round it, the owner's choice), the air between it and what makes room. */
export const PRICE_LINE = Object.freeze({ color: '#ffffff', width: 0.025, air: 0.05 });

/** Its thickness in whole pixels, 1 at least. */
export const priceWidth = (line) => Math.max(1, Math.round(PRICE_LINE.width * line));
/** Draws it at y, never out of the chart (area); on whole pixels (the picture's units are the canvas's pixels): between two of them so thin a line would be grey and blurred, more or less with every trade. */
export function priceLine(c, y, area, line) {
  const h = priceWidth(line), top = Math.round(y - h / 2), y0 = Math.max(area.y, top);
  c.fillStyle = PRICE_LINE.color; c.fillRect(area.x, y0, area.w, Math.min(area.y + area.h, top + h) - y0);
}

/**
 * Its room, for what is written on the chart to keep clear of, two boxes from side to side: { at: the line's own, at y; candle: that of every price of the running candle b }.
 * A label goes by the second where it can: then it moves when the price comes to it and stays so until the candle closes, and never to and fro with the trades.
 */
export function priceRoom(y, b, { py, area, line }) {
  const r = (PRICE_LINE.width / 2 + PRICE_LINE.air) * line, box = (y0, y1) => ({ x0: area.x, x1: area.x + area.w, y0: y0 - r, y1: y1 + r });
  return { at: box(y, y), candle: box(Math.min(y, py(b.h)), Math.max(y, py(b.l))) };
}

/** Of the places (boxes, the best first; none: null) the first that the line leaves free: at every price of the running candle, else at the price now; else the best. now: priceRoom's, or null: there is no line. */
export function clearOfPrice(places, now) {
  const free = (r) => places.find((b) => b.y1 <= r.y0 || b.y0 >= r.y1);
  return (now && (free(now.candle) ?? free(now.at))) ?? places[0] ?? null;
}
