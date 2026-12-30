import { TEN, TEN_KEYS } from '../analyzers/ten.js';

/*
 * The ten snap-back engines on the chart's top line (src/analyzers/ten.js), between the status badge and the time left, called from src/ui/pipDraw.js: the owner's design R.
 *  - First the answer: ▲ or ▼ and how many more of the ten say that side. From TEN.lit on it is filled; before that only its rim has the colour. A dash: as many up as down, or none; two dashes: not known.
 *  - Then the ten in two rows of five, each in its own place for good: the trap and what belongs to it, under them the five that stand alone. An engine that speaks has its cell filled in its side's colour, and the rail
 *    under its name filled to that side. One that does not has the rail as far as it is on its way (right: up, left: down), so that a quiet market is not empty.
 *    The rail is thick and the name above it small: on a phone's floating window the rail is what is read first (the owner's wish).
 *  - Not known (its data does not come): the name dim and two dashes in the rail's place.
 *  - No higher and no lower than the top line's letters. As the badge, it keeps its brightness when the picture is dimmed. Its letters are as big as the ten names let them be; nothing moves when a number changes.
 *  - The time left beside it is drawn CLOCK as big as the line's letters; everything else on the picture still counts with its usual width (src/ui/pipDraw.js).
 * It says "back" against a run, and how many say it: not a chance to win, and no call to enter.
 */
/** The time left's letters, in the top line's. */
export const CLOCK = 0.7;
export const TEN_COLORS = Object.freeze({ panel: 'rgba(22,40,76,0.9)', edge: 'rgba(134,208,255,0.36)', quiet: '#8f9ab0', name: '#b9c3d6', dark: '#05130d', rail: 'rgba(255,255,255,0.13)', middle: '#c9d2e2' });
export const NOT_KNOWN = '--';
/** In the top line's letters: the air at both sides, the height, the answer's plate, the gaps, the corners, the names at their biggest, the rail and its air, a dash's height; `least`: under this width nothing is drawn. */
const G = Object.freeze({ gap: 0.28, h: 0.9, plate: 0.98, after: 0.07, between: 0.045, r: 0.14, cell: 0.08, name: 0.25, side: 0.05, rail: 0.145, foot: 0.03, dash: 0.055, least: 3 });
const NAMES = TEN_KEYS, COLS = 5;

/** The feed's value (src/data/tenFeed.js) as it can be drawn: { net, cells: ten of { on, lean } or null }; net null: not known at all. */
export function tenCardsOf(x) {
  const cells = NAMES.map((k) => { const e = x?.engines?.[k]; return e && [-1, 0, 1].includes(e.on) && Number.isFinite(e.lean) ? { on: e.on, lean: Math.max(-1, Math.min(1, e.lean)) } : null; });
  return { net: Number.isInteger(x?.net) && Math.abs(x.net) <= NAMES.length ? x.net : null, cells };
}

function triangle(c, x, y, s, d, color) { c.beginPath(); c.moveTo(x, y - 0.46 * d * s); c.lineTo(x + 0.52 * s, y + 0.42 * d * s); c.lineTo(x - 0.52 * s, y + 0.42 * d * s); c.closePath(); c.fillStyle = color; c.fill(); }

/**
 * Draws them. v: tenCardsOf's; at: { x0 (the badge's right end), x1 (the time left's left end), y (the line's middle), ls (its letters) }; kit: pipDraw.js's own drawing
 * ({ text, measure, roundRect, alpha, colors }). → its { x0, x1, y0, y1, size (the names' letters) }, or null: no room.
 */
export function tenPanel(c, v, { x0, x1, y, ls }, { text, measure, roundRect, alpha, colors }) {
  const left = x0 + G.gap * ls, right = x1 - G.gap * ls, h = G.h * ls, top = y - h / 2, was = c.globalAlpha;
  if (!(right - left >= G.least * ls)) return null;
  const tone = (d) => (d > 0 ? colors.bull : d < 0 ? colors.bear : TEN_COLORS.quiet);
  const box = (x, w, y0, hh, r, fill, edge) => { roundRect(c, x, y0, w, hh, r * ls); c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = 1.3; c.stroke(); } };
  /** Letters with the capitals' own middle on my: every phone's font puts them a little otherwise. */
  const word = (str, x, my, size, color) => { measure(c, str, size); c.textBaseline = 'middle'; const m = c.measureText('H'), d = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; text(c, str, x, my + (Number.isFinite(d) ? d : 0), size, color, { align: 'center' }); };
  c.globalAlpha = 1;

  // the answer
  const n = v.net, d = Math.sign(n ?? 0), lit = Math.abs(n ?? 0) >= TEN.lit, wide = G.plate * ls, ink = lit ? TEN_COLORS.dark : tone(d);
  box(left, wide, top, h, G.r, lit ? tone(d) : TEN_COLORS.panel, lit ? null : d ? alpha(tone(d), 0.8) : TEN_COLORS.edge);
  if (n === null) word(NOT_KNOWN, left + wide / 2, y, 0.5 * ls, TEN_COLORS.quiet);
  else if (!d) { c.fillStyle = TEN_COLORS.quiet; c.fillRect(left + 0.3 * ls, y - 0.045 * ls, wide - 0.6 * ls, 0.09 * ls); }
  else { const many = String(Math.abs(n)), two = many.length > 1; triangle(c, left + (two ? 0.2 : 0.29) * ls, y, (two ? 0.28 : 0.36) * ls, d, ink); word(many, left + (two ? 0.67 : 0.71) * ls, y, (two ? 0.44 : 0.6) * ls, ink); }

  // the ten
  const from = left + wide + G.after * ls, gap = G.between * ls, w = (right - from - gap * (COLS - 1)) / COLS, hh = (h - gap) / 2, rail = G.rail * ls, foot = G.foot * ls, in_ = G.side * ls;
  const size = Math.min(G.name * ls, ...NAMES.map((k) => ((w - 2 * in_) / measure(c, k, 100)) * 100));
  NAMES.forEach((name, i) => {
    const e = v.cells[i], x = from + (i % COLS) * (w + gap), y0 = top + Math.floor(i / COLS) * (hh + gap), my = y0 + (hh - rail - foot) / 2, ry = y0 + hh - rail - foot, rw = w - 2 * in_, mid = x + w / 2;
    box(x, w, y0, hh, G.cell, e?.on ? tone(e.on) : TEN_COLORS.panel);
    c.globalAlpha = e ? 1 : 0.5;
    word(name, mid, my, size, e?.on ? TEN_COLORS.dark : TEN_COLORS.name);
    if (!e) { c.fillStyle = TEN_COLORS.name; for (const s of [-1, 1]) c.fillRect(mid + s * 0.11 * ls - 0.07 * ls, ry + (rail - G.dash * ls) / 2, 0.14 * ls, G.dash * ls); }
    else if (e.on) { c.fillStyle = TEN_COLORS.dark; c.fillRect(e.on > 0 ? mid : x + in_, ry, rw / 2, rail); }
    else {
      c.fillStyle = TEN_COLORS.rail; c.fillRect(x + in_, ry, rw, rail);
      if (e.lean) { const far = (Math.abs(e.lean) * rw) / 2; c.fillStyle = alpha(tone(e.lean), 0.95); c.fillRect(e.lean > 0 ? mid : mid - far, ry, far, rail); }
      c.fillStyle = TEN_COLORS.middle; c.fillRect(mid - 0.6, ry, 1.2, rail);
    }
    c.globalAlpha = 1;
  });
  c.globalAlpha = was;
  return { x0: left, x1: right, y0: top, y1: top + h, size };
}
