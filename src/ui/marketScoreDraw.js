/*
 * The market score's three numbers on the chart's top line, between the status badge and the time left, called from src/ui/pipDraw.js:
 * Bull % ▲ green, Bear % ▼ red, Neutral % ● grey, always in this order, in one navy panel.
 *  - Under each number its sign and a rail as long for all three, filled as far as the number: the balance is seen without reading.
 *  - The one that stands out has a lit room, white; none does while two are too close or Bull and Bear fight (litOf of src/analyzers/marketScore.js).
 *  - Every number has one size and one place, whatever it says: nothing moves when they change.
 *  - Not known: two dashes in each room and empty rails, never a made-up number. As the badge, the panel keeps its brightness when the picture is dimmed.
 *  - It takes what the badge and the time left leave free and never touches either: where there is less room the % goes first, then the numbers get smaller.
 *  - The signs are paths, never glyphs of the phone's font.
 * The numbers are the weight of what the engines say now, not a chance to win.
 */
const KEYS = Object.freeze(['bull', 'bear', 'neutral']);
const NONE = Object.freeze({ bull: null, bear: null, neutral: null, lit: null });
export const MARKET_COLORS = Object.freeze({ panel: 'rgba(22,40,76,0.9)', edge: 'rgba(134,208,255,0.36)', rail: 'rgba(255,255,255,0.2)', ink: '#ffffff' });
export const NOT_KNOWN = '--';
/** In the top line's letters: the panel, the numbers at their biggest and smallest, the air beside them, the sign and its rail. `pct` and `pctSize`: the % sign's room and size, in the number's. */
const G = Object.freeze({ gap: 0.3, h: 0.9, pad: 0.05, r: 0.2, most: 0.74, least: 0.32, air: 0.24, up: 0.115, sign: 0.23, foot: 0.3, rail: 0.1, pct: 0.52, pctSize: 0.54 });

/** The feed's value (src/data/marketScoreFeed.js) as it can be drawn; anything that is not whole is not known: { bull, bear, neutral (100 together, or all null), lit }. */
export function marketOf(x) {
  const v = KEYS.map((k) => x?.[k]);
  if (!v.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) || v[0] + v[1] + v[2] !== 100) return NONE;
  return { bull: v[0], bear: v[1], neutral: v[2], lit: KEYS.includes(x.lit) ? x.lit : null };
}

/** A number's sign, d across: ▲, ▼ or ●. */
function sign(c, key, x, y, d, color) {
  c.beginPath();
  if (key === 'neutral') c.arc(x, y, 0.4 * d, 0, 2 * Math.PI);
  else { const s = key === 'bull' ? 1 : -1; c.moveTo(x, y - 0.46 * s * d); c.lineTo(x + 0.52 * d, y + 0.42 * s * d); c.lineTo(x - 0.52 * d, y + 0.42 * s * d); c.closePath(); }
  c.fillStyle = color; c.fill();
}

/** How far under the line's middle letters of size s must stand for the digits to have their own middle on it: every phone's font puts them a little otherwise. */
function drop(c, measure, s) {
  measure(c, '0', s);
  c.textBaseline = 'middle';
  const m = c.measureText('0'), d = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  return Number.isFinite(d) ? d : 0;
}

/**
 * Draws them. v: marketOf's; at: { x0 (the badge's right end), x1 (the time left's left end), y (the line's middle), ls (its letters) }; kit: pipDraw.js's own
 * drawing ({ text, measure, roundRect, alpha, colors }). → the panel's { x0, x1, y0, y1, size (the numbers' letters), pct }, or null: no room.
 */
export function marketPanel(c, v, { x0, x1, y, ls }, { text, measure, roundRect, alpha, colors }) {
  const end = x1 - G.gap * ls, free = end - (x0 + G.gap * ls) - 2 * G.pad * ls, two = measure(c, '00', 100) / 100;
  const pct = free >= 3 * ((two + G.pct) * G.most + G.air) * ls, each = two + (pct ? G.pct : 0), size = Math.min(G.most * ls, (free / 3 - G.air * ls) / each);
  if (!(size >= G.least * ls)) return null;
  const cell = Math.min(free / 3, each * size + (pct ? 1.3 : 1.7) * G.air * ls), w = 3 * cell + 2 * G.pad * ls, left = end - w, h = G.h * ls, top = y - h / 2, was = c.globalAlpha;
  c.globalAlpha = 1;
  roundRect(c, left, top, w, h, G.r * ls);
  c.fillStyle = MARKET_COLORS.panel; c.fill();
  c.strokeStyle = MARKET_COLORS.edge; c.lineWidth = Math.max(1.2, 0.035 * ls); c.stroke();
  KEYS.forEach((key, i) => {
    const x = left + G.pad * ls + i * cell, n = v[key], lit = v.lit === key, tone = n == null ? colors.muted : colors[key] ?? colors.muted, ink = lit ? MARKET_COLORS.ink : tone, word = n == null ? NOT_KNOWN : String(n);
    if (lit) { roundRect(c, x, top + G.pad * ls, cell, h - 2 * G.pad * ls, (G.r - G.pad) * ls); c.fillStyle = alpha(tone, key === 'neutral' ? 0.26 : 0.42); c.fill(); }
    c.globalAlpha = n == null ? 0.75 : 1;
    // the number (100: a little smaller, in the same room) and its small %
    const more = pct && n != null ? G.pct : 0, long = measure(c, word, 100) / 100 + more, s = Math.min(size, (cell - 0.1 * ls) / long), nw = measure(c, word, s), at = x + (cell - nw - more * s) / 2, ny = y - G.up * ls;
    text(c, word, at, ny + drop(c, measure, s), s, ink);
    if (more) text(c, '%', at + nw + 0.05 * s, ny + 0.075 * s + drop(c, measure, G.pctSize * s), G.pctSize * s, ink);
    // its sign and its rail
    const d = G.sign * ls, ry = y + G.foot * ls, rx = x + 0.13 * ls + d, rw = cell - d - 0.24 * ls, rh = G.rail * ls;
    sign(c, key, x + 0.1 * ls + d / 2, ry, d, ink);
    roundRect(c, rx, ry - rh / 2, rw, rh, rh / 2); c.fillStyle = MARKET_COLORS.rail; c.fill();
    if (n > 0) { roundRect(c, rx, ry - rh / 2, rw, rh, rh / 2); c.save(); c.clip(); c.fillStyle = ink; c.fillRect(rx, ry - rh / 2, (rw * n) / 100, rh); c.restore(); }
  });
  c.globalAlpha = was;
  return { x0: left, x1: end, y0: top, y1: top + h, size, pct };
}
