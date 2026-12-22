import { TREND_DEPTHS } from '/src/analyzers/trend.js';
import { TREND_PHASES } from '/src/analyzers/trendLife.js';
import { trendWord } from '/src/analyzers/trendBias.js';
import { grade } from '/mockups/adx-v2/lib/confirmed.js';

/*
 * A mockup (step 6): the app's trend line (src/ui/adxCard.js, copied) with the second grade CONFIRMED (lib/confirmed.js) in three looks,
 * globalThis.confirmLook: 1 the same words and "✓ CONFIRMED" for the reason, 2 the words become "BULL CONFIRMED", 3 a round ✓ at the end.
 * In all three: the box is filled whole, and a confirmed depth's ▲ ▼ has a white rim.
 */

/** The three timeframes, in order. */
export const TREND_ROW = Object.freeze(['M1', 'M5', 'M15']);
/** The line's height (in lines): a whole one, as the RSI and FLOW lines above it. */
export const TREND_H = 1;
/** Widths in lines: the answer's box, the room for a label, the gaps, and the line all of it was sized for (narrower: all shrinks together). */
const W = Object.freeze({ answer: 5.45, label: 0.72, gap: 0.2, whole: 14.9 });
/** The three marks' middles from the group's left, their sizes, and the group's width (in lines). */
const MARKS = Object.freeze({ at: [0.16, 0.56, 1.1], size: [0.25, 0.32, 0.42], w: 1.42 });
const SAYS = Object.freeze({ 1: 'BULL SIDE ONLY', [-1]: 'BEAR SIDE ONLY', 0: 'WAIT' });

/** A depth's state as the engine gives it (src/analyzers/trendLife.js), or not: a number out of place never reaches the picture. */
const known = (q) => Boolean(q) && [-1, 0, 1].includes(q.side) && Number.isInteger(q.strength) && q.strength >= 0 && q.strength <= 99 && TREND_PHASES.includes(q.phase);

/**
 * The line's model from the feed's rows ({ M1, M5, M15 }, each the newest finished candle's { t, micro, middle, main } or null;
 * src/data/trendFeed.js): each row with its word ({ …row, word, side }) or null, and bias: { side, why }.
 */
export function trendOf(rows) {
  const read = Object.fromEntries(TREND_ROW.map((id) => {
    const r = rows?.[id];
    return [id, r && TREND_DEPTHS.every((d) => known(r[d])) ? { ...r, ...trendWord(r) } : null];
  }));
  return { ...read, bias: grade(read) };
}

/** The line t (trendOf) in box r; line: a whole line's height. kit: pipDraw's { text, measure, roundRect, alpha, colors (TREND_COLORS) }. */
export function trendRow(c, t, r, line, { text, measure, roundRect, alpha, colors: T }) {
  const tone = (side) => T[side > 0 ? 'bull' : side < 0 ? 'bear' : 'na'];
  const k = Math.min(1, r.w / (W.whole * line)), u = line * k; // u: a line's height, shrunk when the line is too narrow
  const y = r.y + 0.04 * line, h = r.h - 0.08 * line, mid = y + h / 2, rad = 0.2 * line;
  const chip = (x, w, fill, edge = null, dash = null) => {
    roundRect(c, x, y, w, h, rad);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (!edge) return;
    c.setLineDash?.(dash ?? []);
    c.strokeStyle = edge; c.lineWidth = Math.max(1.5, 0.035 * u); c.stroke();
    c.setLineDash?.([]);
  };
  /** A depth's mark of size s centred on (x, my). */
  const mark = (x, my, s, q) => {
    const side = q.side || q.to;
    if (!side) {
      roundRect(c, x - 0.42 * s, my - 0.09 * s, 0.84 * s, 0.18 * s, 0.09 * s);
      c.fillStyle = alpha(T.na, 0.75); c.fill();
      return;
    }
    const path = (f) => {
      const w = 0.6 * s * f, tip = (side > 0 ? -0.52 : 0.52) * s * f;
      c.beginPath(); c.moveTo(x, my + tip); c.lineTo(x + w, my - tip); c.lineTo(x - w, my - tip); c.closePath();
    };
    c.lineJoin = 'round';
    c.lineWidth = Math.max(2, 0.14 * s);
    if (q.side && q.phase !== 'ending') {
      path(1); c.fillStyle = tone(side); c.fill();
      if (q.phase === 'weakening' || q.sure) { path(q.sure ? 1 : 0.92); c.strokeStyle = q.sure ? '#ffffff' : T.warn; c.stroke(); }
      return;
    }
    path(0.85);
    c.strokeStyle = q.side ? T.warn : tone(side);
    if (!q.side) c.setLineDash?.([0.16 * s, 0.13 * s]);
    c.stroke();
    c.setLineDash?.([]);
  };
  c.save();
  // the answer
  const { side, why, sure } = t.bias, look = globalThis.confirmLook ?? 2, ink = side ? tone(side) : T.warn, aw = W.answer * u, dark = '#04120f';
  chip(r.x, aw, sure ? ink : alpha(side ? ink : T.na, side ? 0.3 : 0.14), side ? ink : null);
  const sx = r.x + 0.37 * u, tick = (x, my, s, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 0.42 * s, my + 0.02 * s); c.lineTo(x - 0.1 * s, my + 0.32 * s); c.lineTo(x + 0.44 * s, my - 0.34 * s); c.stroke(); };
  if (sure && look === 2) for (const o of [-0.1, 0.1]) tick(sx + o * u, mid, 0.3 * u, dark, 0.07 * u);
  else if (sure) { const w = 0.6 * 0.34 * u, tip = side * -0.52 * 0.34 * u; c.beginPath(); c.moveTo(sx, mid + tip); c.lineTo(sx + w, mid - tip); c.lineTo(sx - w, mid - tip); c.closePath(); c.fillStyle = dark; c.fill(); }
  else if (side) mark(sx, mid, 0.34 * u, { side, phase: 'steady' });
  else { c.fillStyle = ink; for (const q of [-1, 1]) c.fillRect(sx + q * 0.085 * u - 0.04 * u, mid - 0.16 * u, 0.08 * u, 0.32 * u); } // a pause sign
  const tx = r.x + 0.72 * u, room = { maxW: aw - (sure && look === 3 ? 1.55 : 0.82) * u };
  text(c, sure && look === 2 ? (side > 0 ? 'BULL CONFIRMED' : 'BEAR CONFIRMED') : SAYS[side], tx, y + 0.35 * h, 0.42 * u, sure ? dark : side ? T.text : ink, room);
  text(c, sure && look === 1 ? 'CONFIRMED' : why, tx + (sure && look === 1 ? 0.36 * u : 0), y + 0.74 * h, 0.3 * u, sure ? dark : side ? T.label : T.text, room);
  if (sure && look === 1) tick(tx + 0.13 * u, y + 0.74 * h, 0.24 * u, dark, 0.06 * u);
  if (sure && look === 3) { const q = r.x + aw - 0.45 * u; c.beginPath(); c.arc(q, mid, 0.29 * u, 0, 7); c.fillStyle = dark; c.fill(); tick(q, mid, 0.32 * u, '#ffffff', 0.075 * u); }
  // M1 · M5 · M15
  const x0 = r.x + aw + W.gap * line, gap = W.gap * u, cell = (r.x + r.w - x0 - 2 * gap) / TREND_ROW.length;
  TREND_ROW.forEach((id, i) => {
    const q = t[id], x = x0 + i * (cell + gap), cx = x + W.label * u, cw = cell - W.label * u, main = q?.main;
    text(c, id, cx - 0.1 * u, mid, 0.32 * u, T.label, { align: 'right' });
    if (!q) {
      chip(cx, cw, null, alpha(T.na, 0.6), [0.076 * line, 0.063 * line]);
      text(c, '––', cx + cw / 2, mid, 0.4 * u, T.na, { align: 'center' });
      return;
    }
    chip(cx, cw, main.side ? alpha(tone(main.side), 0.1 + 0.34 * Math.min(1, main.strength / 95)) : alpha(T.na, 0.12), main.phase === 'ending' ? T.warn : null);
    const num = main.side ? String(main.strength) : '', nw = num ? 0.1 * u + measure(c, num, 0.42 * u) : 0, a = cx + (cw - MARKS.w * u - nw) / 2;
    TREND_DEPTHS.forEach((d, j) => mark(a + MARKS.at[j] * u, y + 0.34 * h, MARKS.size[j] * u, q[d]));
    if (num) text(c, num, a + (MARKS.w + 0.1) * u, y + 0.36 * h, 0.42 * u, T.text);
    const out = main.phase === 'ending' || main.phase === 'weakening';
    text(c, q.word, cx + cw / 2, y + 0.78 * h, 0.3 * u, out ? T.warn : q.side ? T.text : T.na, { align: 'center', maxW: cw - 0.16 * u });
  });
  c.restore();
}
