/*
 * The Touch Probability on the chart (src/analyzers/touch.js), called from src/ui/pipDraw.js: in the key level's own label, in the place of the distance in ATR, a dot in a ring and the chance in whole %,
 * and along the label's lower edge a thin strip as long as the chance. The brighter the number, the likelier; no green or red and no arrow: it has no side.
 * It takes no room: the label is about as wide as with the distance. Not known, price at the level, or the data not live: the label as it was, with the distance.
 */
export const TOUCH_COLORS = Object.freeze({ line: '#b48cff', high: '#ffffff', mid: '#c7b3f2', low: '#8d7bb8', bed: 'rgba(180,140,255,0.2)' });
/** From these % on the number is white, or light violet; below, dim. */
export const TOUCH_INKS = Object.freeze({ high: 60, mid: 30 });
/** In sizes of the label's letters: the ring's room and radius, the number, its % and the gap before it; in lines: the strip's height. */
const PART = Object.freeze({ lead: 0.82, ring: 0.3, big: 1.08, unit: 0.68, gap: 0.02, strip: 0.065 });

/** The picture's chance from the feed's value: a whole % from 1 to 99, or null. */
export const touchOf = (v) => (Number.isInteger(v) && v >= 1 && v <= 99 ? v : null);
export const touchInk = (p) => (p >= TOUCH_INKS.high ? TOUCH_COLORS.high : p >= TOUCH_INKS.mid ? TOUCH_COLORS.mid : TOUCH_COLORS.low);

/** How wide the ring and the number are: the same for every number of as many digits. */
export const touchWidth = (c, p, size, measure) => (PART.lead + PART.gap) * size + measure(c, String(p).replace(/\d/g, '0'), PART.big * size) + measure(c, '%', PART.unit * size);

/** The ring and the number, from x on, in the middle of cy. */
export function touchPart(c, x, cy, size, p, { text }) {
  const r = PART.ring * size, mid = x + r + 0.05 * size, ink = touchInk(p);
  c.beginPath(); c.arc(mid, cy, r, 0, 7); c.lineWidth = 0.13 * size; c.strokeStyle = TOUCH_COLORS.line; c.stroke();
  c.beginPath(); c.arc(mid, cy, 0.12 * size, 0, 7); c.fillStyle = TOUCH_COLORS.line; c.fill();
  const at = x + PART.lead * size, w = text(c, String(p), at, cy, PART.big * size, ink);
  text(c, '%', at + w + PART.gap * size, cy + 0.1 * size, PART.unit * size, ink);
}

/** The strip inside the label's lower edge, over its ground and under its rim. */
export function touchStrip(c, { x0, x1, y0, y1 }, line, p, { roundRect }) {
  const w = x1 - x0, h = PART.strip * line;
  c.save(); roundRect(c, x0, y0, w, y1 - y0, 0.1 * line); c.clip();
  c.fillStyle = TOUCH_COLORS.bed; c.fillRect(x0, y1 - h, w, h);
  c.fillStyle = TOUCH_COLORS.line; c.fillRect(x0, y1 - h, (w * p) / 100, h); c.restore();
}
