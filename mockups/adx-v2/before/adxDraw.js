/* FROZEN COPY of src/ui/adxDraw.js as it was before the trend engine v2 (git 7a5dabc): for the measurements and pictures of steps 1 – 3 only, never used by the app. */
/*
 * Paints the trend-strength (ADX) engine's M5 card on the M5 chart as three lines that go along under the candles:
 * its depths Micro, Middle and Main (src/analyzers/trend.js), one point per candle, so it is seen step by step when
 * each of them is about to form, starts, is about to end and has ended. Only canvas calls: no DOM, so tests can run
 * it on a recording fake context.
 *  - The number at every candle is the engine's own (src/data/trendFeed.js depths), at the newest finished one the
 *    very reading of the M5 chip under the chart, in its colours (bullish teal, bearish coral, no side grey).
 *  - What a depth is doing (src/analyzers/trendLife.js) and how it looks:
 *      about to form   a dotted line, from grey to the coming side's colour
 *      started         a filled dot, then a solid line, the thicker the stronger the depth is
 *      about to end    the line gets thinner and turns amber little by little
 *      ended           a hollow ring, then a thin grey line
 *    On the candle that has not closed yet the line is dashed: it can still change. A small ring at its end: were the
 *    candle closed now, the side would start (its colour) or be gone (amber).
 *  - Micro is the nearest to the candles, then Middle, Main the furthest and the thickest. The three run parallel along
 *    a soft rail under the candles' lows, made from the candles so far only: what is drawn never moves later. At a
 *    candle they are always under its low; in a steep fall they pass behind the next one, never over it. Where the
 *    scale leaves too little room it is widened by just what is missing.
 *  - One row of names at the chart's top left, always at the same place: "ADX", then Micro, Middle and Main, each in
 *    the card's colour with its mark: ▲ ▼ on, a hollow △ ▽ about to form (its side's colour) or to end (amber).
 *  - A depth the card does not know is not drawn; no reading on the card ("––"), nothing at all.
 *  - Scrolled, zoomed or with its price scale dragged, the lines stay with their candles.
 */
import { TREND_DEPTHS } from './trend.js';

/** The depths' names, as the card's owner calls them. */
export const ADX_NAMES = Object.freeze({ micro: 'Micro', middle: 'Middle', main: 'Main' });
/**
 * Sizes in lines (the depths' own ones less when zoomed out). Of each depth: how far its line is under the rail (off),
 * its width from the weakest to the strongest (width), the radius of its dots (dot). The names (legend): their size,
 * the row's height, the stroke before each. form: a dotted line's width, none: a line without a side.
 */
export const ADX_STYLE = Object.freeze({
  off: Object.freeze({ micro: 0.2, middle: 0.42, main: 0.68 }),
  width: Object.freeze({ micro: [0.055, 0.13], middle: [0.06, 0.16], main: [0.07, 0.2] }),
  dot: Object.freeze({ micro: 0.065, middle: 0.085, main: 0.11 }),
  legend: Object.freeze({ micro: 0.07, middle: 0.09, main: 0.12, size: 0.3, row: 0.36, stroke: 0.2, gap: 0.2, near: 0.07 }),
  form: 0.065, none: 0.022, edge: 0.12,
});
const S = ADX_STYLE;
/** How fast the rail follows the lows back up (a share of the way per candle), the candles it needs before the first one drawn, and how far apart the lines may be pushed where it is steep. */
const SOFT = 0.36, WARM = 40, STEEP = 1.9;
/** The strength from which a line starts to get thicker, and that at which it is the thickest. */
const THIN = 8, THICK = 58;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const css = (a) => `rgb(${a.map(Math.round).join()})`;
const rgbIn = (str) => str.slice(4, -1).split(',').map(Number);

/**
 * What the chart shows of the M5 card: tf: its entry in trendOf's value ({ id, tiles, reading }), sides: its
 * depths' sides as the card colours them (pipDraw's depthSides), depths: the feed's candles ({ t, rows, ahead },
 * src/data/trendFeed.js). { depths: the known ones' keys, byTime: { t → { micro, middle, main, ahead } }, last: the
 * newest finished candle's } or null when the card has no reading or the candles are not those it was measured at.
 */
export function adxOf(tf, sides, depths) {
  const last = depths?.rows?.at(-1);
  if (tf?.id !== 'M5' || !tf.reading || !last || last.t !== depths.t) return null;
  const keys = TREND_DEPTHS.filter((d) => sides[d] != null && last[d]);
  if (!keys.length) return null;
  const byTime = new Map(depths.rows.map((r) => [r.t, r]));
  for (const r of depths.ahead ?? []) byTime.set(r.t, { ...r, ahead: true });
  return { depths: keys, byTime, last: depths.ahead?.at(-1) ?? last };
}

/** A depth's side as the card has it: the newest finished candle's (on the running one: the side it came with). */
const cardSide = (q) => q.from ?? q.side;
/** What the row of names says of a depth in state q: { name, side (the card's: the name's colour), mark (▲ ▼ on, △ ▽ about to, '' none), to (the mark's side), ending (amber) }. */
export function adxWord(key, q) {
  const word = { name: ADX_NAMES[key], side: q ? cardSide(q) : 0, mark: '', to: 0, ending: false };
  if (!q) return word;
  const forming = q.phase === 'build' || q.phase === 'starting', ending = q.phase === 'fade' || q.phase === 'ending';
  const to = forming ? q.dir : cardSide(q);
  if (!to) return word;
  return { ...word, to, ending, mark: forming || ending ? (to > 0 ? '△' : '▽') : to > 0 ? '▲' : '▼' };
}

/**
 * The lines before the price scale is known. G: { all (the chart's candles, newest last), i0 (the index in it of the
 * first candle objects are placed on), midOf (the middle x of candle i0 + i), slot, slot0 (the default one), area, right (the
 * candles' right edge in the window), strip (the floating line's height), line, measure, tops: the times of
 * the candles with a mark over them, lines: the level lines on the chart, [{ price, x0 }] }.
 * { adx, points: [{ x, b, rail (price), row }] (the candles in the window and one more on each side), legend, unit
 * (what ADX_STYLE's lengths are times: a line, less when zoomed out, so the three stay apart), G } or
 * null when none of the candles in the window has a number.
 */
export function adxPlan(c, adx, G) {
  const { all, i0, midOf, slot, area, right, line } = G, points = [];
  let first = all.length, end = i0; // the candles in the window, and one more on each side: the lines go on to its edges
  for (let i = i0; i < all.length; i++) {
    const x = midOf(i - i0);
    if (x > area.x - 1.5 * slot && x < right + 1.5 * slot) { first = Math.min(first, i); end = i + 1; }
  }
  let rail = null;
  for (let i = Math.max(0, first - WARM); i < end; i++) {
    const low = all[i].l, near = i ? Math.min(low, all[i - 1].l) : low;
    rail = rail == null ? near : Math.min(near, rail + SOFT * (low - rail));
    if (i >= first) points.push({ x: midOf(i - i0), b: all[i], rail, row: adx.byTime.get(all[i].t) ?? null });
  }
  if (!points.some((p) => p.row)) return null;
  const L = S.legend, size = L.size * line, w = (str) => G.measure(c, str, size);
  const names = adx.depths.map((key) => ({ key, ...adxWord(key, adx.last[key]) }));
  const widths = names.map((n) => (L.stroke + L.near) * line + w(n.name) + (n.mark ? w(n.mark) : 0));
  const tag = w('ADX'), full = tag + widths.reduce((s, x) => s + x + L.gap * line, 0);
  const k = Math.min(1, (right - area.x) / full); // a narrow window: the whole row smaller
  // (as wide as it can get, so the scale does not change when a mark comes or goes)
  const widest = k * (tag + adx.depths.reduce((s, d) => s + (L.stroke + L.near + L.gap) * line + w(`${ADX_NAMES[d]}▲`), 0));
  const unit = line * clamp(Math.sqrt(slot / G.slot0), 0.4, 1);
  return { adx, points, legend: { names, widths, tag, k, size: size * k, widest }, unit, G };
}

/** The rail in px on the price scale py, and how much further apart the lines stand where it is steep. */
function railOf({ points, G }, py) {
  const y = points.map((p) => py(p.rail));
  return y.map((v, i) => {
    const m = Math.min(Math.abs(v - (y[i - 1] ?? v)), Math.abs((y[i + 1] ?? v) - v)) / G.slot;
    return { y: v, k: Math.min(STEEP, Math.sqrt(1 + m * m)) };
  });
}

/** The prices at the chart's top and bottom (fit: { hi, lo }) widened by just what the lines lack under their candles (above the floating line) and the row of names over the candles beneath it. */
export function adxScale(plan, fit) {
  const { points, legend, unit, G } = plan, { area, right, strip, line, slot } = G;
  const inside = points.map((p, i) => ({ p, i })).filter(({ p }) => p.x > area.x - slot / 2 && p.x < right + slot / 2);
  const over = inside.filter(({ p }) => p.x < area.x + legend.widest + slot / 2)
    .map(({ p }) => ({ p: p.b.h, px: (S.legend.row + (G.tops?.has(p.b.t) ? 0.32 : 0) + 0.06) * line }));
  for (const l of G.lines ?? []) if (l.x0 < area.x + legend.widest) over.push({ p: l.price, px: (S.legend.row + 0.06) * line });
  let { hi, lo } = fit;
  for (let pass = 0; pass < 4; pass++) { // (how far apart the lines stand depends on the scale itself)
    const rail = railOf(plan, (p) => area.y + ((hi - p) / (hi - lo)) * area.h);
    const under = inside.filter(({ p }) => p.row).map(({ p, i }) => ({ p: p.rail, px: (S.off.main * rail[i].k + S.edge) * unit + 0.06 * line + strip }));
    let top = fit.hi, bottom = fit.lo;
    for (let k = 0; k < 6; k++) {
      for (const n of under) { const r = n.px / area.h; if (r < 0.7) bottom = Math.min(bottom, top - (top - n.p) / (1 - r)); }
      for (const n of over) { const r = n.px / area.h; if (r < 0.7) top = Math.max(top, bottom + (n.p - bottom) / (1 - r)); }
    }
    hi = top; lo = bottom;
  }
  return { hi, lo };
}

/** A state's colour: grey → the side's as it forms, the side's → amber as it runs out. C: the colours as numbers. */
function hueOf(q, C) {
  if (q.phase === 'ending') return C.warn;
  if (q.phase === 'fade') return mix(C[q.side], C.warn, 0.9 * q.k);
  if (q.phase === 'build') return mix(C[0], C[q.dir], 0.45 + 0.55 * q.k);
  return C[q.side];
}

/**
 * The lines on the price scale py: [{ key, points: [{ x, y, w (px), color, kind, dot }] }], Micro first. kind: '' a
 * solid line, 'dots' (forming), 'dash' (a candle not closed yet), null no line; dot: null, or { hollow, color }.
 * colors: { bull, bear, na, warn, label, bg } (hex).
 */
export function adxPlace(plan, py, colors) {
  const { adx, points, unit } = plan, rail = railOf(plan, py);
  const C = { 1: rgbOf(colors.bull), [-1]: rgbOf(colors.bear), 0: rgbOf(colors.na), warn: rgbOf(colors.warn), bg: rgbOf(colors.bg) };
  const ink = (rgb, a = 1) => css(mix(C.bg, rgb, a));
  return adx.depths.map((key) => {
    const [thin, thick] = S.width[key];
    return { key, points: points.map((p, i) => {
      const q = p.row?.[key], at = { x: p.x, y: rail[i].y + S.off[key] * rail[i].k * unit, w: S.none * unit, color: ink(C[0], 0.45), kind: null, dot: null };
      if (!q) return at;
      const w = (thin + (thick - thin) * clamp((Math.abs(q.v) - THIN) / (THICK - THIN), 0, 1)) * unit, hue = hueOf(q, C);
      if (p.row.ahead) {
        const soon = q.phase === 'starting' || q.phase === 'ending';
        return { ...at, w: Math.max(0.05 * unit, 0.85 * w), color: ink(hue, q.side || q.phase === 'ending' ? 1 : 0.75), kind: 'dash', dot: soon ? { hollow: true, color: ink(hue) } : null };
      }
      const dot = q.phase === 'start' ? { hollow: false, color: ink(C[q.side]) } : q.phase === 'end' ? { hollow: true, color: ink(C[q.dir]) } : null;
      if (q.side) return { ...at, w, color: ink(hue), kind: '', dot };
      if (q.phase === 'build') return { ...at, w: S.form * unit, color: ink(hue), kind: 'dots', dot };
      return { ...at, kind: '', dot };
    }) };
  });
}

/** The point t (0 … 1) of the way from pts[k] to pts[k + 1] on a smooth line through all of them that never goes beyond the two. */
function between(pts, k, t) {
  const b = pts[k], d = pts[k + 1], a = pts[k - 1] ?? b, e = pts[k + 2] ?? d;
  const y = 0.5 * (2 * b.y + (d.y - a.y) * t + (2 * a.y - 5 * b.y + 4 * d.y - e.y) * t * t + (3 * b.y - a.y - 3 * d.y + e.y) * t * t * t);
  return { x: b.x + (d.x - b.x) * t, y: clamp(y, Math.min(b.y, d.y), Math.max(b.y, d.y)) };
}

/** The smooth line's points from pts[i] to pts[j] (steps a candle), each with its width: from the look of the step's start to its end's (a start that looked otherwise: as its end). */
function course(pts, i, j, steps) {
  const out = [];
  for (let k = i; k < j; k++) {
    const w0 = pts[k].kind === pts[k + 1].kind ? pts[k].w : pts[k + 1].w;
    for (let s = k === i ? 0 : 1; s <= steps; s++) out.push({ ...between(pts, k, s / steps), w: w0 + ((pts[k + 1].w - w0) * s) / steps });
  }
  return out;
}

/**
 * A solid ribbon through pts[i] … pts[j], as wide and in the colour each point has, both changing little by little
 * (a first point that looks otherwise: as the next one): one shape for as long as the colour stays, else one a candle
 * (narrow candles, zoomed out: in the colour halfway, a blend that small is not seen and costs time).
 */
function ribbon(c, pts, i, j, steps) {
  const colorAt = (k) => (k === i && pts[k].kind !== pts[k + 1].kind ? pts[k + 1].color : pts[k].color);
  for (let a = i; a < j;) {
    const from = colorAt(a), to = colorAt(a + 1);
    let b = a + 1;
    if (from === to) while (b < j && colorAt(b + 1) === from) b++;
    const P = course(pts, a, b, steps), last = P.length - 1, down = [];
    if (from === to) c.fillStyle = from;
    else if (steps < 5) c.fillStyle = css(mix(rgbIn(from), rgbIn(to), 0.5));
    else {
      c.fillStyle = c.createLinearGradient(pts[a].x, 0, pts[b].x, 0);
      c.fillStyle.addColorStop(0, from);
      c.fillStyle.addColorStop(1, to);
    }
    c.beginPath();
    P.forEach((p, k) => {
      const q = P[Math.max(0, k - 1)], r = P[Math.min(last, k + 1)], dx = r.x - q.x, dy = r.y - q.y, f = p.w / 2 / (Math.hypot(dx, dy) || 1);
      if (k) c.lineTo(p.x + dy * f, p.y - dx * f); else c.moveTo(p.x + dy * f, p.y - dx * f);
      down.push([p.x - dy * f, p.y + dx * f]);
    });
    for (let k = last; k >= 0; k--) c.lineTo(...down[k]);
    c.closePath();
    for (const p of [P[0], P[last]]) { c.moveTo(p.x + p.w / 2, p.y); c.arc(p.x, p.y, p.w / 2, 0, 2 * Math.PI); } // round ends
    c.fill();
    a = b;
  }
}

/** The three lines, behind the candles (clipped to the candles' area by the caller; plan: adxPlan's): each step from candle to candle looks as the later one. */
export function adxLines(c, at, { unit, G: { slot, line } }) {
  const steps = clamp(Math.round(slot / (0.05 * line)), 1, 8);
  c.save();
  c.lineJoin = 'round';
  for (const { points: pts } of at) {
    let k = 0;
    while (k + 1 < pts.length) {
      const { kind, color, w } = pts[k + 1];
      if (kind == null || pts[k].kind == null) { k++; continue; }
      let j = k + 1; // as far as the kind stays the same (a dotted or dashed one: also its colour and width)
      while (j + 1 < pts.length && pts[j + 1].kind === kind && (!kind || (pts[j + 1].color === color && pts[j + 1].w === w))) j++;
      if (!kind) ribbon(c, pts, k, j, steps);
      else {
        c.beginPath();
        course(pts, k, j, steps).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        c.strokeStyle = color;
        c.lineWidth = w;
        c.lineCap = kind === 'dots' ? 'round' : 'butt';
        c.setLineDash(kind === 'dots' ? [0.01, 2.1 * w + 0.03 * unit] : [0.07 * unit, 0.055 * unit]);
        c.stroke();
        c.setLineDash([]);
      }
      k = j;
    }
  }
  c.restore();
}

/** The dots over the candles' lines: filled where a side starts, hollow where it ended; smaller when the candles are narrow (zoomed out), none when they are too narrow for them. */
export function adxDots(c, at, { unit, G: { slot } }, bg) {
  c.save();
  for (const { key, points } of at) {
    const r = Math.min(S.dot[key] * unit, 0.6 * slot);
    if (r < 0.03 * unit) continue;
    for (const { x, y, dot } of points) {
      if (!dot) continue;
      c.beginPath(); c.arc(x, y, r + 0.035 * unit, 0, 2 * Math.PI); c.fillStyle = bg; c.fill(); // a dark rim: it stands out on anything
      c.beginPath(); c.arc(x, y, dot.hollow ? r - 0.015 * unit : r, 0, 2 * Math.PI);
      if (dot.hollow) { c.strokeStyle = dot.color; c.lineWidth = Math.max(1.5, 0.045 * unit); c.stroke(); } else { c.fillStyle = dot.color; c.fill(); }
    }
  }
  c.restore();
}

/** The row of names at the chart's top left; returns the box it takes (no other word goes there). text: pipDraw's. */
export function adxNames(c, plan, colors, text) {
  const { legend: { names, widths, tag, k, size }, G: { area, line } } = plan, L = S.legend, y = area.y + 0.17 * line;
  const side = (d) => (d > 0 ? colors.bull : d < 0 ? colors.bear : colors.na);
  text(c, 'ADX', area.x, y, size, colors.label);
  let x = area.x + k * (tag + L.gap * line);
  names.forEach((n, i) => {
    const w = k * L[n.key] * line, x1 = x + k * L.stroke * line, tx = x1 + k * L.near * line;
    c.save();
    c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = side(n.side || n.to);
    c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x1 - w / 2, y); c.stroke();
    c.restore();
    text(c, n.name, tx, y, size, side(n.side));
    if (n.mark) text(c, n.mark, x + k * widths[i], y, size, n.ending ? colors.warn : side(n.to), { align: 'right' });
    x += k * (widths[i] + L.gap * line);
  });
  return [{ x0: area.x, x1: x - k * L.gap * line, y0: y - size / 2, y1: y + size / 2 }];
}

/** Where the lines are, candle by candle: what the chart's other words keep clear of where they can. */
export function adxBoxes(at, slot) {
  return at.flatMap(({ points }) => points.filter((p) => p.kind != null).map((p) => ({ x0: p.x - slot / 2, x1: p.x + slot / 2, y0: p.y - p.w / 2 - 2, y1: p.y + p.w / 2 + 2 })));
}
