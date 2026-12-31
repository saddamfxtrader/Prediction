import { TREND_DEPTHS } from '../analyzers/trend.js';
import { TREND_PHASES, amberOf } from '../analyzers/trendLife.js';
import { trendWord, trendBias, HINT_ON } from '../analyzers/trendBias.js';
import { soonOf } from '../analyzers/trendSoon.js';
import { trustOf, TRUST_LOW } from './trendTrust.js';

/*
 * The trend line under the chart (right above the E / I line): one answer at its left, then M1 · M5 · M15. Only canvas
 * calls: no DOM, so tests can run it on a recording fake context.
 *  - The answer: BULL SIDE ONLY, BEAR SIDE ONLY or WAIT, and under it why (src/analyzers/trendBias.js). It says which way the
 *    trend is, or to wait; it is not a trade signal. At the box's right end: how sure the side is, in percent
 *    (src/analyzers/trendSure.js); WAIT has none. Three steps: a plain side; the hint (70 % and more): the percent's end of the
 *    box is filled; CONFIRMED: the whole box is, and "✓ CONFIRMED" stands in the place of
 *    the reason. All say how sure the side is now, not where price goes next.
 *  - Per timeframe one chip: Micro, Middle and Main as three marks, small to large, right behind each how sure it is, in percent
 *    (src/ui/trendTrust.js: white: CONFIRMED; grey: under 50, or a side it has not got yet), and
 *    under them the word for the three together (TREND, PULLBACK, DEEP PULLBACK, PAUSE, SWING, SIDEWAYS). The chip is tinted by
 *    Main's side, the deeper the stronger (Main's strength, 0 – 99); an amber edge: Main is ending. Unknown: a dashed edge and "––".
 *  - M5's chip alone: the next 30 minutes (src/analyzers/trendSoon.js soonOf) as a bar along its bottom edge and, under its label, in percent (grey
 *    under 50): how likely Main keeps its side or, without one, how likely it takes the one it leans to. The same bar as under Main's number on the chart.
 *  - A mark: ▲ ▼ the side is on, hollow: ending, hollow and dashed: forming, a bar: no side. Amber (its rim, and for Main the
 *    word too) has one meaning: Main is at risk (src/analyzers/trendLife.js amberOf; without a Main, Middle running out). A white rim: that depth's side is CONFIRMED. The same language as M5's lines on the chart (src/ui/adxDraw.js), from the same row.
 */

/** The three timeframes, in order. */
export const TREND_ROW = Object.freeze(['M1', 'M5', 'M15']);
/** The line's height (in lines): a whole one, as the RSI and FLOW lines above it. */
export const TREND_H = 1;
/** Widths in lines: the answer's box, the room for a label, the gaps, and the line all of it was sized for (narrower: all shrinks together). */
const W = Object.freeze({ answer: 5.45, label: 0.72, gap: 0.2, whole: 14.9 });
/** The three marks' sizes, their numbers' size, the gap from a mark to its number and from there to the next mark (in lines). */
const MARKS = Object.freeze({ size: [0.21, 0.25, 0.31], num: 0.31, near: 0.035, gap: 0.12 });
/** The percent's size (in lines). */
const SURE_SIZE = 0.52;
const SAYS = Object.freeze({ 1: 'BULL SIDE ONLY', [-1]: 'BEAR SIDE ONLY', 0: 'WAIT' });

/** A depth's state as the engine gives it (src/analyzers/trendLife.js), or not: a number out of place never reaches the picture. */
const known = (q) => Boolean(q) && [-1, 0, 1].includes(q.side) && Number.isInteger(q.strength) && q.strength >= 0 && q.strength <= 99 && TREND_PHASES.includes(q.phase);

/**
 * The line's model from the feed's rows ({ M1, M5, M15 }, each the newest finished candle's { t, micro, middle, main } or null;
 * src/data/trendFeed.js): each row with its word ({ …row, word, side }) or null, and bias: { side, why, confirmed, sure, hint }.
 * hint: whether the 70 % hint is on (the feed's card(), which knows the candles before; not given: from the percent alone).
 */
export function trendOf(rows, hint = null) {
  const read = Object.fromEntries(TREND_ROW.map((id) => {
    const r = rows?.[id];
    return [id, r && TREND_DEPTHS.every((d) => known(r[d])) ? { ...r, ...trendWord(r) } : null];
  }));
  const b = trendBias(read);
  return { ...read, bias: { ...b, hint: b.side !== 0 && !b.confirmed && (hint ?? b.sure >= HINT_ON) } };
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
  /** A depth's mark of size s centred on (x, my); ink: a solid one's colour; amber: amberOf of its depth. */
  const mark = (x, my, s, q, ink = tone(q.side), amber = false) => {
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
      path(1); c.fillStyle = ink; c.fill();
      if (q.confirmed) { path(1); c.strokeStyle = T.sure; c.stroke(); } else if (amber) { path(0.92); c.strokeStyle = T.warn; c.stroke(); }
      return;
    }
    path(0.85);
    c.strokeStyle = q.side && amber ? T.warn : tone(side);
    if (!q.side) c.setLineDash?.([0.16 * s, 0.13 * s]);
    c.stroke();
    c.setLineDash?.([]);
  };
  c.save();
  // the answer
  const { side, why, confirmed, sure, hint } = t.bias, ink = side ? tone(side) : T.warn, aw = W.answer * u;
  const said = Number.isFinite(sure) ? `${sure}%` : '', end = said ? measure(c, said, SURE_SIZE * u) + 0.26 * u : 0; // how sure, and its end of the box
  chip(r.x, aw, confirmed ? ink : alpha(side ? ink : T.na, side ? 0.3 : 0.14), side ? ink : null);
  if (hint && said) {
    c.save();
    roundRect(c, r.x, y, aw, h, rad); c.clip();
    c.fillStyle = ink; c.fillRect(r.x + aw - end, y, end, h);
    c.restore();
  }
  const sx = r.x + (said ? 0.34 : 0.37) * u;
  if (side) mark(sx, mid, 0.34 * u, { side, phase: 'steady' }, confirmed ? T.onSide : tone(side));
  else { c.fillStyle = ink; for (const q of [-1, 1]) c.fillRect(sx + q * 0.085 * u - 0.04 * u, mid - 0.16 * u, 0.08 * u, 0.32 * u); } // a pause sign
  const tx = r.x + (said ? 0.64 : 0.72) * u, room = { maxW: said ? aw - 0.72 * u - end : aw - 0.82 * u };
  text(c, SAYS[side], tx, y + 0.35 * h, 0.42 * u, confirmed ? T.onSide : side ? T.text : ink, room);
  if (said) text(c, said, r.x + aw - 0.13 * u, mid, SURE_SIZE * u, confirmed || hint ? T.onSide : T.text, { align: 'right' });
  if (confirmed) { // a tick (a path: no font has to know it) and the word, on the filled box
    const kx = tx + 0.13 * u, ky = y + 0.74 * h, s = 0.24 * u;
    c.strokeStyle = T.onSide; c.lineWidth = 0.06 * u; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(kx - 0.42 * s, ky + 0.02 * s); c.lineTo(kx - 0.1 * s, ky + 0.32 * s); c.lineTo(kx + 0.44 * s, ky - 0.34 * s); c.stroke();
    text(c, 'CONFIRMED', tx + 0.36 * u, ky, 0.3 * u, T.onSide, { maxW: room.maxW - 0.36 * u });
  } else text(c, why, tx, y + 0.74 * h, 0.3 * u, side ? T.label : T.text, room);
  // M1 · M5 · M15
  const x0 = r.x + aw + W.gap * line, gap = W.gap * u, cell = (r.x + r.w - x0 - 2 * gap) / TREND_ROW.length;
  TREND_ROW.forEach((id, i) => {
    const q = t[id], x = x0 + i * (cell + gap), cx = x + W.label * u, cw = cell - W.label * u, main = q?.main;
    const soon = id === 'M5' && q ? soonOf(main) : null; // (only M5's was learnt)
    text(c, id, cx - 0.1 * u, soon ? y + 0.34 * h : mid, 0.32 * u, T.label, { align: 'right' });
    if (soon) text(c, `${soon.p}%`, cx - 0.08 * u, y + 0.76 * h, 0.26 * u, soon.p < TRUST_LOW ? T.na : tone(soon.side), { align: 'right' });
    if (!q) {
      chip(cx, cw, null, alpha(T.na, 0.6), [0.076 * line, 0.063 * line]);
      text(c, '––', cx + cw / 2, mid, 0.4 * u, T.na, { align: 'center' });
      return;
    }
    chip(cx, cw, main.side ? alpha(tone(main.side), 0.1 + 0.34 * Math.min(1, main.strength / 95)) : alpha(T.na, 0.12));
    if (soon) {
      const high = 0.08 * u;
      c.save();
      roundRect(c, cx, y, cw, h, rad); c.clip();
      c.fillStyle = alpha(tone(soon.side), 0.28); c.fillRect(cx, y + h - high, cw, high);
      c.fillStyle = tone(soon.side); c.fillRect(cx, y + h - high, (cw * soon.p) / 100, high);
      c.restore();
    }
    if (main.phase === 'ending') chip(cx, cw, null, T.warn);
    // the three marks, each with its number right behind it, in one row in the chip's middle (shrunk together when it is too narrow)
    const says = TREND_DEPTHS.map((d) => trustOf(q[d])), wide = says.map((s, j) => 1.2 * MARKS.size[j] * u + (s ? MARKS.near * u + measure(c, String(s.p), MARKS.num * u) : 0));
    const all = wide[0] + wide[1] + wide[2] + 2 * MARKS.gap * u, f = Math.min(1, (cw - 0.12 * u) / all);
    let at = cx + (cw - f * all) / 2;
    TREND_DEPTHS.forEach((d, j) => {
      const s = says[j], m = 1.2 * MARKS.size[j] * u * f;
      mark(at + m / 2, y + 0.34 * h, MARKS.size[j] * u * f, q[d], undefined, amberOf(q, d));
      if (s) text(c, String(s.p), at + m + MARKS.near * u * f, y + 0.36 * h, MARKS.num * u * f, s.sure ? T.sure : s.low ? T.na : T.text);
      at += f * (wide[j] + MARKS.gap * u);
    });
    const out = main.risk === true;
    text(c, q.word, cx + cw / 2, y + 0.78 * h, 0.3 * u, out ? T.warn : q.side ? T.text : T.na, { align: 'center', maxW: cw - 0.16 * u });
  });
  c.restore();
}
