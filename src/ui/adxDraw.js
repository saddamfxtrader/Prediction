import { TREND_DEPTHS } from '../analyzers/trend.js';
import { amberOf } from '../analyzers/trendLife.js';

/*
 * Paints the M5 card of the trend line (src/ui/adxCard.js) on the M5 chart: the trend engine's Micro, Middle and Main as
 * three lines, one point per candle (src/data/trendFeed.js `adx`; src/analyzers/trendLife.js the states). Only canvas
 * calls: no DOM, so tests can run it on a recording fake context.
 *  - A bullish side runs UNDER the candles, a bearish one OVER them: Micro next to them, Middle further, Main the furthest.
 *    So the side is told by the place too, not by the colour alone.
 *  - The words of the drawing: small dots = a side is forming; a filled dot = it started; thicker = stronger; thinner = it is
 *    running out; amber = Main is at risk (src/analyzers/trendLife.js amberOf; without a Main, Middle running out); a white core in it = CONFIRMED on those candles (src/analyzers/trendSure.js); a hollow ring = it ended; a thin grey line = no side (it stays where the last side
 *    was); a double chevron on a dark disc = a FAST CHANGE, pointing the way price went; dashes = the running candle, as it
 *    stands: nothing there is final.
 *  - At the chart's top left the names, "ADX  Micro ▲77  Middle ▽31  Main ▲89", from the newest finished candle: the very row
 *    the card is made of. ▲ ▼ on, △ ▽ ending or forming, amber as its line, – none; the number: its strength.
 *  - A line follows the lowest lows (highest highs) of its last few candles, softly. A candle's place never depends on
 *    the candles after it, so what is drawn does not move later (only the price scale can). No line covers a
 *    candle's body: a tall step is done beside the candle, and where price jumps through a line that has just ended, the
 *    line stops at its last candle. The price scale gives the lines the room they miss, no more.
 */

const NAMES = Object.freeze({ micro: 'Micro', middle: 'Middle', main: 'Main' });
/** Per depth (in lines): how far its line is from the candles, its width from the weakest to the strongest, the radius of its dots. */
const OFF = Object.freeze({ micro: 0.2, middle: 0.45, main: 0.76 });
const WIDTH = Object.freeze({ micro: [0.05, 0.1], middle: [0.065, 0.15], main: [0.09, 0.22] });
const DOT = Object.freeze({ micro: 0.06, middle: 0.085, main: 0.115 });
/** The thin grey line without a side. */
const NONE = 0.024;
/** Per depth: the candles whose lows (highs) its line keeps clear of, and how fast it comes back to them (a share a candle). */
const PATH = Object.freeze({ micro: [2, 0.36], middle: [5, 0.24], main: [10, 0.15] });
/** Candles before the window its path is followed from; the most a line moves away on a steep stretch; the least room to the chart's edge. */
const WARM = 60, STEEP = 1.9, EDGE = 0.06;
/** The row of names (in lines): letters, the row's height, the gap between two depths, between a name and its mark, before its number. */
const ROW = Object.freeze({ size: 0.3, height: 0.36, gap: 0.22, mark: 0.06, num: 0.02 });
/** A side's place: 1 under the candles, −1 over them. */
const LANES = [1, -1];

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), css = (a) => `rgb(${a.map(Math.round).join()})`;

/**
 * What the chart draws: the card's M5 row (null: unknown) and the feed's `adx` ({ t, rows, ahead }). null (nothing drawn) when
 * the card knows nothing or the two are not of the same candle, so the chart never says anything else than the card.
 */
export function adxOf(row, adx) {
  if (!row || !adx?.rows?.length || adx.t !== row.t || adx.rows.at(-1).t !== row.t) return null;
  const byTime = new Map(adx.rows.map((r) => [r.t, r]));
  for (const r of adx.ahead ?? []) byTime.set(r.t, { ...r, ahead: true });
  return { byTime, last: row };
}

/** A depth's word in the row of names, from its state on the card (amber: amberOf of it): { name, side, to (the side its mark points to), amber, mark, num }. */
export function adxWord(d, q, amber = false) {
  const to = q.side || q.to, up = to > 0, hollow = !q.side || q.phase === 'ending';
  return {
    name: NAMES[d], side: q.side, to, amber,
    mark: !to ? '–' : hollow ? (up ? '△' : '▽') : up ? '▲' : '▼', num: q.side ? String(q.strength) : '',
  };
}

/**
 * The lines before there is a price scale. G: the chart's { all: its candles, i0: the first one placed, midOf(i): a
 * candle's middle x, slot, slot0: a candle's width now and by default, area, right: the candles' right edge, line, strip: the floating line's height,
 * measure, tops: the times of candles with a mark over them, lines: [{ price, x0 }] the lines drawn across the chart }.
 * null when no candle in the window has a row.
 */
export function adxPlan(c, adx, G) {
  const { all, i0, midOf, slot, area, right, line } = G, points = [], rail = {};
  let first = all.length, end = i0;
  for (let i = i0; i < all.length; i++) {
    const x = midOf(i - i0);
    if (x > area.x - 1.5 * slot && x < right + 1.5 * slot) { first = Math.min(first, i); end = i + 1; }
  }
  for (let i = Math.max(0, first - WARM); i < end; i++) {
    const b = all[i], p = { x: midOf(i - i0), b, row: adx.byTime.get(b.t) ?? null, rail: {} };
    for (const d of TREND_DEPTHS) {
      const [n, soft] = PATH[d], r = rail[d];
      let lo = b.l, hi = b.h;
      for (let j = Math.max(0, i - n + 1); j < i; j++) { lo = Math.min(lo, all[j].l); hi = Math.max(hi, all[j].h); }
      rail[d] = r ? { lo: Math.min(lo, r.lo + soft * (lo - r.lo)), hi: Math.max(hi, r.hi + soft * (hi - r.hi)) } : { lo, hi };
      p.rail[d] = rail[d];
    }
    if (i >= first) points.push(p);
  }
  if (!points.some((p) => p.row)) return null;
  // the row of names: as wide as it is now, and as wide as it can get (the room kept for it does not change with its words)
  const size = ROW.size * line, w = (s) => (s ? G.measure(c, s, size) : 0), names = TREND_DEPTHS.map((d) => adxWord(d, adx.last[d], amberOf(adx.last, d)));
  const widths = names.map((n) => w(n.name) + ROW.mark * line + w(n.mark) + (n.num ? ROW.num * line + w(n.num) : 0)), tag = w('ADX');
  const k = Math.min(1, (right - area.x) / (tag + widths.reduce((s, x) => s + x + ROW.gap * line, 0)));
  const widest = k * (tag + TREND_DEPTHS.reduce((s, d) => s + w(`${NAMES[d]}▲`) + w('99') + (ROW.mark + ROW.gap) * line, 0));
  return { points, tracks: tracksOf(points), G, unit: line * clamp(Math.sqrt(slot / G.slot0), 0.4, 1), legend: { names, widths, tag, k, size: size * k, widest } };
}

/**
 * Per depth and lane, what is drawn at every point: null, or { kind: 'line', 'dash' (the running candle), 'none' (no side) or 'dots'
 * (forming), w: its width, side, run: 1 amber, else 0, dot: 'full' (started), 'ring' (ended) or null, was: the ring's side,
 * fast: ±1 a FAST CHANGE's way, sure: CONFIRMED at that candle, soon: it would start on the running candle, near: 0 … 1 how close a forming one is }.
 */
function tracksOf(points) {
  const out = {};
  for (const d of TREND_DEPTHS) {
    const T = (out[d] = { 1: [], [-1]: [] }), [thin, thick] = WIDTH[d];
    points.forEach((p, i) => {
      const q = p.row?.[d], ahead = Boolean(p.row?.ahead);
      T[1][i] = T[-1][i] = null;
      if (!q) return;
      if (q.side) {
        const run = amberOf(p.row, d) ? 1 : 0, full = Math.sqrt(clamp((q.side * q.v) / 2, 0, 1));
        T[q.side][i] = {
          kind: ahead ? 'dash' : 'line', w: (thin + (thick - thin) * full) * (q.phase === 'ending' ? 0.75 : 1), side: q.side, run,
          dot: q.phase === 'start' ? 'full' : null, soon: ahead && q.phase === 'start', fast: q.fast === -q.side ? q.fast : 0,
          sure: q.confirmed && !ahead,
        };
        // straight from the other side: that one's line ends here with a ring
        if (q.was === -q.side && q.age === 0) T[-q.side][i] = { kind: ahead ? 'dash' : 'line', w: thin * 0.8, side: -q.side, run: d === 'main' ? 1 : 0, dot: 'ring', was: -q.side, fast: q.fast };
        return;
      }
      const lane = q.last || 1, dot = q.phase === 'end' ? 'ring' : null;
      T[lane][i] = { kind: 'none', w: NONE, side: 0, run: 0, dot, was: lane, fast: dot ? q.fast : 0, dash: ahead };
      if (q.to) T[q.to][i] = { kind: 'dots', w: thin + 0.5 * (thick - thin) * clamp((Math.abs(q.v) - 0.3) / 0.3, 0, 1), side: q.to, run: 0, near: clamp((Math.abs(q.v) - 0.2) / 0.4, 0.3, 1), dot: null, fast: 0 };
    });
  }
  return out;
}

/** How far from the candles the outermost line reaches at point i in a lane (in units; 0: none there). */
const reach = (plan, i, lane) => Math.max(0, ...TREND_DEPTHS.filter((d) => plan.tracks[d][lane][i]).map((d) => OFF[d] + WIDTH[d][1] / 2));

/** The price scale { hi, lo } with room for the lines and the row of names: `fit` stretched by what is missing, no more. */
export function adxScale(plan, fit) {
  const { points, legend, unit, G } = plan, { area, right, strip, line, slot } = G, over = [], under = [];
  points.forEach((p, i) => {
    if (p.x <= area.x - slot / 2 || p.x >= right + slot / 2) return;
    const row = p.x < area.x + legend.widest + slot ? ROW.height * line : 0, up = reach(plan, i, -1), down = reach(plan, i, 1);
    if (up) over.push({ p: p.b.h, px: (up + EDGE) * unit * 1.1 + row });
    else if (row) over.push({ p: p.b.h, px: row + (G.tops?.has(p.b.t) ? 0.32 : 0.04) * line });
    under.push({ p: p.b.l, px: (down ? (down + EDGE) * unit * 1.1 : 0.1 * line) + strip });
  });
  for (const l of G.lines ?? []) if (l.x0 < area.x + legend.widest) over.push({ p: l.price, px: (ROW.height + 0.06) * line });
  let top = fit.hi, bottom = fit.lo;
  for (let k = 0; k < 24; k++) { // each side's room depends on the other's
    for (const n of under) { const r = n.px / area.h; if (r < 0.6) bottom = Math.min(bottom, top - (top - n.p) / (1 - r)); }
    for (const n of over) { const r = n.px / area.h; if (r < 0.6) top = Math.max(top, bottom + (n.p - bottom) / (1 - r)); }
  }
  return { hi: top, lo: bottom };
}

/** The lines on the price scale py: [{ d, lane, pts: [{ x, y, t (tracksOf's, with its ink rgb), lane, cut: no line comes to this point }] }], with `.inks`. */
export function adxPlace(plan, py, colors) {
  const { points, unit, legend, tracks, G } = plan, { area, slot, line, strip } = G, out = [];
  const C = { 1: rgbOf(colors.bull), [-1]: rgbOf(colors.bear), 0: rgbOf(colors.na), warn: rgbOf(colors.warn), bg: rgbOf(colors.bg), sure: colors.sure };
  const floor = area.y + area.h - strip - EDGE * unit;
  const roof = (x) => area.y + (x < area.x + legend.widest + slot ? ROW.height * line : 0) + EDGE * unit; // (a candle further: its line begins under the names)
  const near = points.map((p) => ({ 1: py(p.rail.micro.lo), [-1]: py(p.rail.micro.hi) }));
  // on a steep stretch the lines keep the same distance from each other across, so they move further away up or down
  // (from the last two steps, never the next one: a closed candle's place stays)
  const steep = (i, lane) => {
    const y = (j) => near[Math.max(0, j)][lane], m = Math.min(Math.abs(y(i) - y(i - 1)), Math.abs(y(i - 1) - y(i - 2))) / slot;
    return Math.min(STEEP, Math.sqrt(1 + m * m));
  };
  const away = Object.fromEntries(LANES.map((lane) => [lane, points.map((p, i) => steep(i, lane))]));
  for (const d of TREND_DEPTHS) for (const lane of LANES) {
    const pts = points.map((p, i) => {
      const t = tracks[d][lane][i], edge = (reach(plan, i, lane) - OFF[d]) * unit;
      const y = py(p.rail[d][lane > 0 ? 'lo' : 'hi']) + lane * OFF[d] * away[lane][i] * unit;
      return { x: p.x, y: lane > 0 ? Math.min(y, floor - edge) : Math.max(y, roof(p.x) + edge), t: t && { ...t, rgb: ink(t, C) }, lane, cut: false };
    });
    pts.forEach((p, i) => { p.cut = i > 0 && p.t?.dot === 'ring' && lane * (p.y - pts[i - 1].y) > 1.2 * slot; });
    out.push({ d, lane, pts });
  }
  out.inks = C;
  return out;
}
function ink(t, C) {
  if (t.kind === 'none') return mix(C.bg, C[0], 0.5);
  if (t.kind === 'dots') return mix(C.bg, C[t.side], 0.35 + 0.6 * t.near);
  return mix(C[t.side], C.warn, t.run);
}

const ease = (s, out) => { const q = clamp(out ? s / 0.6 : (s - 0.4) / 0.6, 0, 1); return q * q * (3 - 2 * q); };
/**
 * The line between points k and k + 1, s = 0 … 1: straight (a curve would need the point after the next, and so change once that
 * one is there); a tall step is done beside the candle, not over its corner.
 */
export function adxBetween(pts, k, s) {
  const b = pts[k], d = pts[k + 1], w = d.x - b.x, dy = d.y - b.y, tall = clamp(Math.abs(dy) / w - 0.8, 0, 1);
  return { x: b.x + w * s, y: b.y + dy * ((1 - tall) * s + tall * ease(s, b.lane * dy > 0)) };
}
/** True when a line is drawn from point k to the next one. */
const joined = (pts, k) => Boolean(pts[k].t && pts[k + 1]?.t && pts[k + 1].t.kind !== 'dots' && !pts[k + 1].cut);

export function adxLines(c, at, plan) {
  const { unit, G: { slot, line } } = plan, steps = clamp(Math.round(slot / (0.05 * line)), 1, 8);
  c.save();
  c.lineJoin = 'round';
  for (const { pts } of at) {
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k], b = pts[k + 1];
      if (a.t?.kind === 'dots') { // two dots a candle (level where nothing is drawn before it: a place without a line has no room kept for it)
        c.fillStyle = css(a.t.rgb);
        for (const p of [a, { x: a.x - slot / 2, y: pts[k - 1]?.t ? adxBetween(pts, k - 1, 0.5).y : a.y }]) {
          c.beginPath(); c.arc(p.x, p.y, Math.max(0.03, a.t.w * 0.55) * unit, 0, 7); c.fill();
        }
      }
      if (!joined(pts, k)) continue;
      const like = a.t.kind === b.t.kind, w1 = b.t.w * unit, w0 = like ? a.t.w * unit : w1, from = like && a.t.side === b.t.side ? a.t.rgb : b.t.rgb;
      const way = Array.from({ length: steps + 1 }, (_, s) => adxBetween(pts, k, s / steps));
      if (b.t.kind === 'dash' || b.t.dash) {
        c.setLineDash([0.075 * unit, 0.06 * unit]);
        c.lineCap = 'butt';
        c.strokeStyle = css(b.t.rgb);
        c.lineWidth = Math.max((b.t.dash ? NONE : 0.05) * unit, w1);
        c.beginPath();
        way.forEach((p, s) => (s ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        c.stroke();
        c.setLineDash([]);
        continue;
      }
      c.lineCap = 'round';
      // its colour and width change along the way, in as few strokes as show no step (a phone draws this twice a second)
      const n = from.every((x, i) => Math.abs(x - b.t.rgb[i]) < 1) ? clamp(Math.ceil(Math.abs(w1 - w0) / 0.7), 1, steps) : steps;
      for (let j = 0, s = 0; j < n; j++) {
        const f = (j + 0.5) / n, to = Math.round(((j + 1) * steps) / n);
        c.strokeStyle = css(mix(from, b.t.rgb, f));
        c.lineWidth = w0 + (w1 - w0) * f;
        c.beginPath(); c.moveTo(way[s].x, way[s].y);
        while (s < to) { s++; c.lineTo(way[s].x, way[s].y); }
        c.stroke();
      }
    }
  }
  // the white core of the confirmed candles, over all lines: the piece that comes to each
  c.lineCap = 'round';
  c.strokeStyle = at.inks.sure;
  for (const { pts } of at) for (let k = 0; k + 1 < pts.length; k++) {
    const { t } = pts[k + 1];
    if (!t?.sure || !joined(pts, k)) continue;
    c.lineWidth = Math.max(1.6, 0.34 * t.w * unit);
    c.beginPath();
    for (let s = 0; s <= steps; s++) { const p = adxBetween(pts, k, s / steps); if (s) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
    c.stroke();
  }
  c.restore();
}

/** Over the candles: where a side started (filled) and ended (hollow), and the FAST CHANGE marks. */
export function adxDots(c, at, plan, bg) {
  const { unit, G: { slot } } = plan, C = at.inks;
  const disc = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); };
  c.save();
  for (const { d, pts } of at) {
    const r = Math.min(DOT[d] * unit, 0.6 * slot);
    if (r < 0.03 * unit) continue;
    for (const { x, y, t } of pts) {
      if (t?.dot) {
        const ring = t.dot === 'ring', hollow = ring || t.soon, rgb = css(ring ? mix(C[t.was], C[0], 0.25) : C[t.side]);
        disc(x, y, r + 0.035 * unit); c.fillStyle = bg; c.fill();
        disc(x, y, hollow ? r - 0.015 * unit : r);
        if (hollow) { c.strokeStyle = rgb; c.lineWidth = Math.max(1.5, 0.045 * unit); c.stroke(); } else { c.fillStyle = rgb; c.fill(); }
      }
      if (t?.fast) {
        const R = Math.min((d === 'main' ? 0.17 : 0.13) * unit, 0.8 * slot), up = t.fast;
        disc(x, y, R * 1.25); c.fillStyle = bg; c.fill();
        c.strokeStyle = css(C[up]); c.lineWidth = Math.max(1.5, 0.03 * unit); c.stroke();
        c.lineWidth = Math.max(2, 0.05 * unit); c.lineCap = 'round'; c.lineJoin = 'round';
        for (const o of [-0.38, 0.32]) {
          c.beginPath(); c.moveTo(x - 0.55 * R, y + up * (o + 0.32) * R); c.lineTo(x, y + up * (o - 0.22) * R); c.lineTo(x + 0.55 * R, y + up * (o + 0.32) * R); c.stroke();
        }
      }
    }
  }
  c.restore();
}

/** The row of names at the chart's top left. text(c, str, x, y, size, color): pipDraw's. → its box, for the words to keep clear of. */
export function adxNames(c, plan, colors, text) {
  const { legend: { names, widths, tag, k, size }, G: { area, line } } = plan, y = area.y + 0.17 * line;
  const tone = (side) => (side > 0 ? colors.bull : side < 0 ? colors.bear : colors.na);
  text(c, 'ADX', area.x, y, size, colors.label);
  let x = area.x + k * (tag + ROW.gap * line);
  names.forEach((n, i) => {
    let at = x + text(c, n.name, x, y, size, tone(n.side)) + k * ROW.mark * line;
    at += text(c, n.mark, at, y, size, n.amber ? colors.warn : tone(n.to));
    if (n.num) text(c, n.num, at + ROW.num * line * k, y, size, colors.text);
    x += k * (widths[i] + ROW.gap * line);
  });
  return [{ x0: area.x, x1: x, y0: y - size / 2, y1: y + size / 2 }];
}

/**
 * The lines as pieces { x0, y0, x1, y1 } (x0 ≤ x1), for the CHoCH / BOS words to keep clear of (src/ui/structureDraw.js): three a candle,
 * as a line is steepest between two candles; the thin grey ones without a side are left out.
 */
export function adxSegments(at) {
  const out = [], cuts = [0, 0.33, 0.67, 1];
  for (const { pts } of at) for (let k = 0; k + 1 < pts.length; k++) {
    if (!joined(pts, k) || pts[k + 1].t.kind === 'none') continue;
    const way = cuts.map((s) => adxBetween(pts, k, s));
    for (let i = 1; i < way.length; i++) out.push({ x0: way[i - 1].x, y0: way[i - 1].y, x1: way[i].x, y1: way[i].y });
  }
  return out;
}
