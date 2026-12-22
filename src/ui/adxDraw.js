/*
 * Paints the trend-strength (ADX) engine's M5 card on the M5 chart: its three depths, Micro, Middle and Main
 * (src/analyzers/trend.js), each as one bar as long as the candles it is measured on. Only canvas calls: no DOM,
 * so tests can run it on a recording fake context.
 *  - It is the card's own reading, never another one: the very value the M5 chip under the chart is drawn from
 *    (pipDraw's trendOf and depthSides), in the card's colours (bullish teal, bearish coral, no side grey), so
 *    both change in the same drawing. The card's three little bars (short, middle, long) are these three.
 *  - Micro ends 4 candles back, Middle 9, Main 14 (the longest length of each depth, TREND_BANDS), all three at
 *    the newest finished candle the reading was measured at: a staircase right under those candles, or
 *    right above them when there is more room there. The running candle is not measured, so no bar is under it.
 *  - At the left end of each bar its name with its side, "Main▲" (no side: no arrow), and over them "ADX", so its
 *    Micro is never taken for the micro trendline (aqua, diagonal, without a word).
 *  - The card's amber edge (Micro and Middle both against Main: a reversal may be starting) is an amber
 *    edge on the bars here.
 *  - A depth the card does not know is not drawn; no reading on the card ("––"), nothing at all.
 *  - It lies beyond the lowest (or the highest) candle it is under, so it never touches a candle; where the
 *    scale leaves too little room it is widened by just what is missing (adxScale). It moves with the candles
 *    when the chart is scrolled, zoomed or its price scale dragged.
 */
import { TREND_BANDS, TREND_DEPTHS } from '../analyzers/trend.js';

/** The depths' names, as the card's owner calls them. */
export const ADX_NAMES = Object.freeze({ micro: 'Micro', middle: 'Middle', main: 'Main' });
/** Sizes in lines: a bar's thickness, the words' size (the picture's least), from bar to bar (a staircase; stacked: words over one another), the gap to the candles and between a word and its bar. */
const S = Object.freeze({ bar: 0.1, word: 0.3, step: 0.17, stacked: 0.34, gap: 0.16, side: 0.1, least: 0.35 });

/**
 * What the chart shows of the M5 card: tf: its entry in trendOf's value ({ id, tiles, reading }), sides: its
 * depths' sides as the card colours them (pipDraw's depthSides), t: the open time of the newest finished candle it
 * was measured at. { t, reversal, depths: [{ key, n (candles), side }] }, or null when the card has no reading.
 */
export function adxOf(tf, sides, t) {
  if (tf?.id !== 'M5' || !tf.reading || !Number.isFinite(t)) return null;
  const depths = TREND_DEPTHS.filter((d) => sides[d] != null).map((d) => ({ key: d, n: TREND_BANDS[d][1], side: sides[d] }));
  return depths.length ? { t, reversal: tf.reading.state === 'reversal', depths } : null;
}

/** A depth's word: "Main▲", "Micro▼", "Middle" (no side). */
export const adxWord = (d) => `${ADX_NAMES[d.key]}${d.side > 0 ? '▲' : d.side < 0 ? '▼' : ''}`;

/**
 * Where the staircase lies, before the price scale is known. G: { list (the candles, newest last), midOf, slot,
 * slot0, area, right (the candles' right edge in the window), strip (the floating line's height), line, measure }.
 * { rows: [{ d, x0, x1, word, wx0, wx1 }] (Micro first), step, h, x0, x1, hi, lo (the prices of the candles beside
 * it), below, tag } or null when its candle is not on the chart or all of it is off the window.
 */
export function adxPlan(c, adx, G) {
  let i = -1;
  for (let k = G.list.length - 1; k >= 0 && G.list[k].t >= adx.t; k--) if (G.list[k].t === adx.t) i = k;
  if (i < 0) return null;
  const { line, slot, area, right } = G, size = S.word * line, side = S.side * line;
  const end = G.midOf(i) + slot / 2, x1 = Math.min(end, right);
  const rows = [];
  for (const d of adx.depths) {
    let x0 = Math.max(area.x, end - d.n * slot);
    if (!(x1 - x0 > 1)) continue;
    const word = adxWord(d), w = G.measure(c, word, size);
    let wx1 = x0 - side;
    if (wx1 - w < area.x) { wx1 = area.x + w; x0 = Math.max(x0, wx1 + side); } // no room left of it: the word at the edge, the bar from it on
    if (x1 - x0 < S.least * line) { // too little of it is left beside its word: the bar alone
      x0 = Math.max(area.x, end - d.n * slot);
      rows.push({ d, x0, x1, word: null, wx0: x0, wx1: x0 });
    } else rows.push({ d, x0, x1, word, wx0: wx1 - w, wx1 });
  }
  if (!rows.length) return null;
  // a staircase while each word is left of the bar and the word over it; else the bars as far apart as the words are high
  const stairs = rows.every((r, k) => !k || !r.word || r.wx1 + side <= rows[k - 1].wx0);
  const step = (stairs ? S.step : S.stacked) * line;
  const last = rows.at(-1), h = size + (rows.length - 1) * step;
  // "ADX": over the longest bar's word, or left of it (of the shortest one's) when the words are stacked
  const tw = G.measure(c, 'ADX', size);
  let tag = null;
  if (last.word) {
    if (stairs && rows.length > 1 && (rows.length - 1) * step >= size && last.wx1 + side <= rows.at(-2).wx0) tag = { x1: last.wx1, up: 1, row: rows.length - 1 };
    else for (const r of [last, rows[0]]) if (!tag && r.word && r.wx0 - side - tw >= area.x) tag = { x1: r.wx0 - side, up: 0, row: rows.indexOf(r) };
  }
  const x0 = Math.min(...rows.map((r) => r.wx0), ...(tag ? [tag.x1 - tw] : []));
  // the candles beside it, from its left end on to the newest one (the running one too)
  let hi = -Infinity, lo = Infinity;
  for (let k = G.list.length - 1; k >= 0 && G.midOf(k) + slot / 2 > x0; k--) { hi = Math.max(hi, G.list[k].h); lo = Math.min(lo, G.list[k].l); }
  // under them, or above them where the newest candles (as many as the chart shows by default) leave more room:
  // from the candles only, so scrolling, zooming or dragging the scale does not make it jump
  const n = Math.max(1, Math.floor((right - area.x) / G.slot0)), ref = G.list.slice(-n);
  let rh = hi, rl = lo;
  for (const b of ref) { rh = Math.max(rh, b.h); rl = Math.min(rl, b.l); }
  const plan = { rows, step, h, x0, x1, hi, lo, size, tag: tag && { x0: tag.x1 - tw, ...tag }, below: true };
  if (rh > rl) {
    const span = (below) => { const f = adxScale({ ...plan, below }, { hi: rh, lo: rl }, G); return f.hi - f.lo; };
    plan.below = span(true) <= span(false) * (1 + 1e-9);
  }
  return plan;
}

/** The prices at the chart's top and bottom (fit: { hi, lo }) widened by just what the staircase lacks to fit between its candles and the chart's edge (the floating line). */
export function adxScale(plan, fit, { area, strip, line }) {
  const need = (S.gap + 0.04) * line + plan.h, r = (need + (plan.below ? strip : 0)) / area.h;
  if (!(r < 0.6)) return fit;
  if (plan.below) return { hi: fit.hi, lo: Math.min(fit.lo, (plan.lo - r * fit.hi) / (1 - r)) };
  return { hi: Math.max(fit.hi, (plan.hi - r * fit.lo) / (1 - r)), lo: fit.lo };
}

/**
 * Its place on the price scale (py): every row's bar { x0, x1, y0, y1 } and word box, and "ADX"'s; levels: the y of
 * the level lines there (the key level's, a structure's): it goes past one that would run through it
 * while it still fits above the floating line (tags: the chart's box down to it).
 */
export function adxPlace(plan, py, { line, tags }, levels = []) {
  const gap = S.gap * line, m = 0.07 * line, th = S.bar * line, { h, size, below } = plan;
  const free = (y) => y >= tags.y - 1e-6 && y + h <= tags.y + tags.h + 1e-6;
  const start = below ? py(plan.lo) + gap : py(plan.hi) - gap - h;
  let top = start;
  for (const y of [...levels].sort((a, b) => (below ? a - b : b - a))) if (y > top - m && y < top + h + m) top = below ? y + m : y - m - h;
  if (!free(top)) top = start;
  const words = free(top); // a word is never on the floating line or cut at the chart's edge
  const rows = plan.rows.map((r, k) => {
    const y1 = top + size + k * plan.step;
    return { ...r, y0: y1 - th, y1, box: r.word && words ? { x0: r.wx0, x1: r.wx1, y0: y1 - size + 0.06 * size, y1: y1 + 0.06 * size } : null };
  });
  const t = plan.tag, by = t && rows[t.row].box;
  const tag = by ? { x0: t.x0, x1: t.x1, y0: by.y0 - t.up * 1.04 * size, y1: by.y1 - t.up * 1.04 * size } : null;
  return { rows, tag, size, box: { x0: plan.x0, x1: plan.x1, y0: top, y1: top + h } };
}

/** A rounded bar's path. */
function pill(c, x0, y0, x1, y1) {
  const r = Math.min((y1 - y0) / 2, (x1 - x0) / 2);
  c.beginPath();
  c.moveTo(x0 + r, y0);
  c.arcTo(x1, y0, x1, y1, r);
  c.arcTo(x1, y1, x0, y1, r);
  c.arcTo(x0, y1, x0, y0, r);
  c.arcTo(x0, y0, x1, y0, r);
  c.closePath();
}

/** The three bars, behind the candles (clipped to the candles' area by the caller). colors: { side(dir), word(dir), warn, label }. */
export function adxBars(c, adx, at, line, colors) {
  for (const r of at.rows) {
    pill(c, r.x0, r.y0, r.x1, r.y1);
    c.fillStyle = colors.side(r.d.side);
    c.fill();
    if (!adx.reversal) continue;
    pill(c, r.x0, r.y0, r.x1, r.y1);
    c.strokeStyle = colors.warn;
    c.lineWidth = Math.max(1.5, 0.03 * line);
    c.stroke();
  }
}

/** Their names and "ADX"; returns the boxes they and the bars take (no other word goes there). text: pipDraw's. */
export function adxWords(c, at, colors, text) {
  const boxes = at.rows.map((r) => ({ x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }));
  for (const r of at.rows) {
    if (!r.box) continue;
    text(c, r.word, r.box.x1, (r.box.y0 + r.box.y1) / 2, at.size, colors.word(r.d.side), { align: 'right' });
    boxes.push(r.box);
  }
  if (at.tag) {
    text(c, 'ADX', at.tag.x1, (at.tag.y0 + at.tag.y1) / 2, at.size, colors.label, { align: 'right' });
    boxes.push(at.tag);
  }
  return boxes;
}
