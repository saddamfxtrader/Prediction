import { TREND_DEPTHS } from '../analyzers/trend.js';
import { percent } from '../analyzers/trendSure.js';
import { adxBetween } from './adxDraw.js';

/*
 * How sure each trend line is, in percent: the engine's own chances of the newest finished candle (src/analyzers/trendSure.js `up`,
 * `down`), nothing worked out anew. On the M5 chart one number per line, in the line near its head (adxTrust); in the card one behind
 * each of the nine marks (src/ui/adxCard.js). Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - A line with a side: the chance that its trend really goes that way now. Under TRUST_LOW it is grey: the side is as likely wrong, or
 *    the market sideways, as right. White: CONFIRMED.
 *  - A line without a side: the likelier side's chance from TRUST_LEAN on, grey, on the chart with a small arrow; under it nothing.
 *  - The chance of sideways is never said: for Main it says too much (mockups/line-trust/README.md).
 * It says how sure the trend is NOW, not where price goes next.
 */

export const TRUST_LOW = 50;
export const TRUST_LEAN = 40;
/** The numbers' sizes on the chart (in lines): the deeper the line, the larger. */
export const TRUST_SIZE = Object.freeze({ micro: 0.16, middle: 0.2, main: 0.25 });
/** The % behind a number and the arrow before it (in the number's size). */
const SIGN = 0.68, ARROW = 0.66;
/** How far right beside the line a number's near edge stands when it is not free in it, and the gap to the head (in lines). */
const BESIDE = 0.13, GAP = 0.1;
/** The places looked at, half a candle each, from the head back. */
const STEPS = 20;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), css = (a) => `rgba(${a.map(Math.round).join()},1)`;

/** What a depth's state says: { side, p: 1 … 99, on: it has that side, sure: CONFIRMED, low: to be shown grey }, or null: nothing to say. */
export function trustOf(q) {
  if (!q || !Number.isFinite(q.up) || !Number.isFinite(q.down)) return null;
  const side = q.side || (q.up >= q.down ? 1 : -1), p = percent(side > 0 ? q.up : q.down), on = q.side !== 0;
  return on || p >= TRUST_LEAN ? { side, p, on, sure: on && q.confirmed === true, low: !on || p < TRUST_LOW } : null;
}

/** The heads of the lines at the newest finished candle: [{ d, says, lane, pts, last }]; none while that candle is not in the window. */
function headsOf(at, plan) {
  const { slot, right } = plan.G, last = plan.points.findIndex((p) => p.row?.t === plan.t);
  if (last < 0 || plan.points[last].x >= right + slot / 2) return [];
  const row = plan.points[last].row;
  return TREND_DEPTHS.flatMap((d) => {
    const says = trustOf(row[d]), lane = row[d].side || row[d].last || 1;
    return says ? [{ d, says, lane, last, pts: at.find((l) => l.d === d && l.lane === lane).pts }] : [];
  });
}

/** The line's y at x, between the candles as it is drawn; where it has no line, that of the next point that has one. */
function lineAt(pts, x, last) {
  let k = last;
  while (k > 0 && pts[k].x > x) k--;
  const a = pts[k], b = pts[k + 1];
  if (k < last && a.t && b.t && !b.cut) return adxBetween(pts, k, clamp((x - a.x) / (b.x - a.x), 0, 1)).y;
  while (k < last && !pts[k].t) k++;
  return pts[k].y;
}

const shared = (a, b, m = 0) => Math.max(0, Math.min(a.x1, b.x1 + m) - Math.max(a.x0, b.x0 - m)) * Math.max(0, Math.min(a.y1, b.y1 + m) - Math.max(a.y0, b.y0 - m));

/**
 * The numbers on the chart, over the lines at (adxPlace) of plan (adxPlan). Each stands in its line, as a height does in a map's contour,
 * as near to the head as it is free there, or right beside the line on its outer side (on the inner one it would read as the next line's):
 * not on a mark or on another line where that can be helped, never on `taken` (the words, tiles and plates that are there already: none of
 * them ever moves for a number; with no free place at all there is none: the card has every one).
 * kit: pipDraw's { text, measure, font }. Returns the numbers' boxes: [{ d, p, x0, x1, y0, y1 }].
 */
export function adxTrust(c, at, plan, taken, { text, measure, font }) {
  const heads = headsOf(at, plan);
  if (!heads.length) return [];
  const { slot, line, area, right } = plan.G, C = at.inks, put = [], marks = [], bits = [], x0 = heads[0].pts[heads[0].last].x - (STEPS / 2 + 3) * slot - 2 * line;
  for (const l of at) l.pts.forEach((p, i) => {
    const next = l.pts[i + 1];
    if (!p.t || p.x < x0) return;
    if (p.t.dot || p.t.fast) { const r = (p.t.fast ? 0.2 : 0.09) * line; marks.push({ x0: p.x - r, x1: p.x + r, y0: p.y - r, y1: p.y + r }); }
    if (next?.t && next.t.kind !== 'none' && !next.cut) for (const s of [0, 0.5]) bits.push({ l, ...adxBetween(l.pts, i, s) });
  });
  c.save();
  c.lineJoin = 'round';
  for (const { d, says, lane, pts, last } of heads) {
    const size = TRUST_SIZE[d] * line, num = String(says.p), arrow = says.on ? 0 : ARROW * size, wn = measure(c, num, size), w = arrow + wn + measure(c, '%', SIGN * size), h = 0.5 * size, one = size * size;
    const from = Math.min(pts[last].x, right) - w / 2 - GAP * line;
    let best = null;
    for (let k = 0; k <= STEPS; k++) for (const off of [0, BESIDE + (0.4 * size) / line]) {
      let cost = (0.05 * k + (off ? 0.12 : 0)) * one;
      if (best && cost >= best.cost) continue;
      const x = from - (k * slot) / 2, y = lineAt(pts, x, last) + lane * off * line, b = { x0: x - w / 2, x1: x + w / 2, y0: y - h, y1: y + h };
      if (b.x0 < area.x || b.y0 < area.y || b.y1 > area.y + area.h || [...taken, ...put].some((t) => shared(b, t, 0.03 * line) > 0)) continue;
      for (const t of marks) cost += 2 * shared(b, t, 0.03 * line);
      for (const q of bits) if ((off || q.l.pts !== pts) && q.x > b.x0 && q.x < b.x1 && q.y > b.y0 - 0.04 * line && q.y < b.y1 + 0.04 * line) cost += 0.4 * one;
      if (!best || cost < best.cost) best = { ...b, y, off, cost };
    }
    if (!best) continue; // no room at all: the card has it
    const { y } = best, x = best.x0 + arrow, tone = says.sure ? C.sure : css(says.low ? mix(C.bg, C[0], 0.95) : mix(C[says.side], [255, 255, 255], 0.28)), sign = y + 0.1 * size;
    // a dark rim round all of it first: in the line it is the gap the number stands in
    c.strokeStyle = css(C.bg);
    c.lineWidth = (best.off ? 0.3 : 0.5) * size;
    const tip = () => { const r = 0.26 * size, m = best.x0 + r; c.beginPath(); c.moveTo(m, y - says.side * 0.95 * r); c.lineTo(m + r, y + says.side * 0.8 * r); c.lineTo(m - r, y + says.side * 0.8 * r); c.closePath(); };
    if (arrow) { tip(); c.stroke(); }
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.font = font(size); c.strokeText?.(num, x, y);
    c.font = font(SIGN * size); c.strokeText?.('%', x + wn, sign);
    if (arrow) { tip(); c.fillStyle = tone; c.fill(); }
    text(c, num, x, y, size, tone);
    text(c, '%', x + wn, sign, SIGN * size, tone);
    put.push({ d, p: says.p, x0: best.x0, x1: best.x1, y0: best.y0, y1: best.y1 });
  }
  c.restore();
  return put;
}
