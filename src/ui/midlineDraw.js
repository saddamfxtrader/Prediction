import { VOTERS } from '../analyzers/midline.js';

/*
 * The Midline engine's two cards on the chart's top line, right before the status badge, called from src/ui/pipDraw.js: how many indicators say
 * BUY ▲ (green) and how many SELL ▼ (red). A count, never a percent.
 *  - Two cards of one size that never move, whatever the numbers and the badge say: a sign, the word, the number.
 *  - Under the number a rail as long as the indicators that can vote (VOTERS): solid as far as they are known, dots for those without data. The yellow notch is the middle of the known ones: the side
 *    whose fill has passed it has more than half of them, and its card is lit. Equal: none is.
 *  - Not known (no count yet, or the data is not live): two dashes and dots alone. As the badge, the cards keep their brightness when the picture is dimmed.
 *  - They stand in what the label and the badge leave free and never touch either: with less room everything gets a little smaller, then the words go and the
 *    signs stay, then the numbers get smaller; where there is really none, nothing is drawn.
 *  - The signs are paths, never glyphs of the phone's font.
 * The numbers say on which side the indicators stand now, not a chance to win.
 */
export const MIDLINE_COLORS = Object.freeze({ plate: '#12161f', edge: 'rgba(255,255,255,0.16)', rail: 'rgba(255,255,255,0.17)', litRail: 'rgba(0,0,0,0.5)', dots: 'rgba(255,255,255,0.4)', ink: '#ffffff', quiet: '#dfe4ee', notch: '#ffd54a', rim: '#05070b' });
export const NOT_KNOWN = '--';
const SIDES = Object.freeze([{ key: 'buy', s: 1, word: 'BUY', tone: 'bull' }, { key: 'sell', s: -1, word: 'SELL', tone: 'bear' }]);
/** In the top line's letters: both cards at their widest, the air beside them, between them and inside them; the number at its biggest and smallest, the word, the sign; the rail. `words`: how small the words may get before they go. */
const G = Object.freeze({ most: 6.4, air: 0.28, gap: 0.14, h: 0.92, r: 0.2, pad: 0.15, size: 0.7, least: 0.36, word: 0.4, words: 0.86, sign: 0.36, by: 0.1, up: 0.385, side: 0.17, rail: 0.13, foot: 0.23, dots: 12, dot: 0.028 });

/** The feed's value (src/data/midlineFeed.js) as it can be drawn: { buy, sell }; anything that is not a count of them, or none at all, is not known (both null). */
export function midlineOf(x) {
  const ok = [x?.buy, x?.sell].every((n) => Number.isInteger(n) && n >= 0) && x.buy + x.sell > 0 && x.buy + x.sell <= VOTERS;
  return ok ? { buy: x.buy, sell: x.sell } : { buy: null, sell: null };
}

/** ▲ (s 1) or ▼ (−1), d across. */
function sign(c, s, x, y, d, color) {
  c.beginPath(); c.moveTo(x, y - 0.44 * s * d); c.lineTo(x + 0.5 * d, y + 0.42 * s * d); c.lineTo(x - 0.5 * d, y + 0.42 * s * d); c.closePath();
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
 * Draws them. v: midlineOf's; at: { x0 (the label's right end), x1 (the badge's left end), room (between the label and the widest badge there is), y (the line's
 * middle), ls (its letters) }; kit: pipDraw.js's own drawing ({ text, measure, roundRect, alpha, colors }). → { x0, x1, y0, y1, size (the numbers' letters), words }, or null: no room.
 */
export function midlineCards(c, v, { x1, room, y, ls }, { text, measure, roundRect, alpha, colors }) {
  const all = Math.min(G.most * ls, room - 2 * G.air * ls), w = (all - G.gap * ls) / 2, h = G.h * ls, left = x1 - G.air * ls - all, top = y - h / 2;
  // what a card holds: with less room all of it smaller, and with much less no word
  const free = w - 2 * G.pad * ls, number = measure(c, '36', G.size * ls), word = measure(c, 'SELL', G.word * ls), k = Math.min(1, free / ((G.sign + 2 * G.by) * ls + word + number)), words = k >= G.words;
  const size = words ? G.size * ls * k : Math.min(G.size * ls, ((free - (G.sign + G.by) * ls) / number) * G.size * ls), d = G.sign * ls * (words ? k : 1);
  if (!(size >= G.least * ls)) return null;
  const known = v.buy === null ? 0 : v.buy + v.sell, lead = Math.sign(v.buy - v.sell), was = c.globalAlpha, ny = top + G.up * h;
  c.globalAlpha = 1;
  SIDES.forEach((S, i) => {
    const x = left + i * (w + G.gap * ls), n = v[S.key], lit = known > 0 && lead === S.s, tone = colors[S.tone], ink = lit ? MIDLINE_COLORS.ink : known ? tone : colors.muted;
    roundRect(c, x, top, w, h, G.r * ls);
    c.fillStyle = lit ? alpha(tone, 0.42) : MIDLINE_COLORS.plate; c.fill();
    c.strokeStyle = lit ? tone : MIDLINE_COLORS.edge; c.lineWidth = Math.max(1.2, (lit ? 0.055 : 0.035) * ls); c.stroke();
    sign(c, S.s, x + G.pad * ls + d / 2, ny, d, ink);
    if (words) text(c, S.word, x + G.pad * ls + d + G.by * ls * k, ny + drop(c, measure, G.word * ls * k), G.word * ls * k, ink);
    text(c, known ? String(n) : NOT_KNOWN, x + w - G.pad * ls, ny + drop(c, measure, size), size, lit ? MIDLINE_COLORS.ink : known ? MIDLINE_COLORS.quiet : colors.muted, { align: 'right' });
    // the rail: a dot for every three without data, the known ones solid, and their middle
    const rx = x + G.side * ls, rw = w - 2 * G.side * ls, rh = G.rail * ls, ry = top + h - G.foot * ls, solid = (rw * known) / VOTERS, step = rw / G.dots;
    for (let j = 0; j < G.dots; j++) if ((j + 0.5) * step > solid + 0.05 * ls) { c.beginPath(); c.arc(rx + (j + 0.5) * step, ry + rh / 2, G.dot * ls, 0, 2 * Math.PI); c.fillStyle = MIDLINE_COLORS.dots; c.fill(); }
    if (!known) return;
    c.save(); roundRect(c, rx, ry, solid, rh, Math.min(rh, solid) / 2); c.clip();
    c.fillStyle = lit ? MIDLINE_COLORS.litRail : MIDLINE_COLORS.rail; c.fillRect(rx, ry, solid, rh);
    if (n > 0) { c.fillStyle = lit ? MIDLINE_COLORS.ink : tone; c.fillRect(rx, ry, (rw * n) / VOTERS, rh); }
    c.restore();
    const middle = rx + solid / 2, over = 0.06 * ls;
    c.fillStyle = MIDLINE_COLORS.rim; c.fillRect(middle - 0.065 * ls, ry - over, 0.13 * ls, rh + 2 * over);
    c.fillStyle = MIDLINE_COLORS.notch; c.fillRect(middle - 0.032 * ls, ry - over, 0.064 * ls, rh + 2 * over);
  });
  c.globalAlpha = was;
  return { x0: left, x1: left + all, y0: top, y1: top + h, size, words };
}
