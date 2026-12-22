/* FROZEN COPY of src/ui/pipDraw.js as it was before the trend engine v2 (git 7a5dabc): for the measurements and pictures of steps 1 – 3 only, never used by the app. */
/*
 * Paints the phone's floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - The M5 live candle chart fills the picture: its label (top left), the time left until the
 *    running candle closes (top right, "3:42"), the candles (green up, red down, grey unchanged;
 *    the running one on the right moves with the price) and a faint thin line at the price now.
 *  - Top centre, between the label and the time left, a small status badge (statusOf): a shape and
 *    a word, LIVE (a green dot that lights and dims every second, from the market clock's second:
 *    a picture that stops makes the dot stop), LOADING / SYNC (an amber open ring that turns a
 *    quarter each second), STALE (an orange ring with a clock hand: connected, but no trade for a
 *    while), OFFLINE (a red cross). It is also there while there is no candle yet ("no data yet"),
 *    and it stays at full brightness when the rest of the picture is dimmed. Shapes are paths, not
 *    font glyphs. The word shrinks to fit between the label and the time; then only the shape stays.
 *  - The top line (label, badge, time left) sits at the top edge (1.5% of the shorter side away),
 *    moved in from the sides just as far as the rounded corners need there (cornerInset): the label
 *    a little right, the time a little left. The candles start right under it.
 *  - Bottom right, on the floating line at the chart's bottom: the
 *    market's volatility (src/analyzers/volatility.js): "VOL", five rising bars (as many filled as
 *    the level has, QUIET 1 … WILD 5), the level's word (QUIET · SLOW · NORMAL · ACTIVE · VOLATILE ·
 *    WILD) and whether it is expanding (outward arrows) or contracting (inward arrows; a dot: neither).
 *    A small bolt before the word: a burst of the running candle is lifting the level now. It has no
 *    direction, so no green or red: cool slate and blue when slow, white at normal, then yellow,
 *    orange and magenta when restless (every pair told apart with every kind of colour vision).
 *    "--" when the data is not live or too short, never a guess. The floating line is 0.72 of a line
 *    high and takes no room of its own: the candles and everything on the chart go down behind it to
 *    the chart's bottom, whole (nothing cut or hidden, no backdrop: they show between its texts), and
 *    it is drawn last, over them. At its left the key level's reading (with the level engine). The
 *    chart's own words (the key level's column, the CHoCH / BOS words) stay above it.
 *  - On the chart, every consolidation range kept (src/analyzers/range.js: those of the trend now):
 *    a thin line at its high and at its low (the box of its candle bodies: it never grows) and
 *    its POC, a stronger amber line (its strongest price), from its first candle on. While it
 *    runs the three reach the right edge (the running candle): every candle that closes inside
 *    adds its volume, so the POC moves to where it traded the most. Once a body closes beyond,
 *    they end at the middle of that breakout candle and the POC stays where it was. A small
 *    volume profile from its left edge (white bars, the fullest one amber) while its own candles
 *    are shown. Blue edges while it runs; after a breakout the broken edge turns green (above)
 *    or red (below), the other one grey, and a small ▲ / ▼ marks the breakout candle. A failed
 *    breakout (price closed back before it went far) is a hollow grey △ / ▽ on its candle, the
 *    same range running on (one place, one range: no second box). When E CH
 *    turns, those of the old trend are gone (the ones since the I CHoCH that began the new
 *    trend's move stay). No table.
 *  - On the chart, the M5 card of the E / I line at the very bottom (cardLines, drawn by src/ui/structureDraw.js):
 *    the latest CHoCH and the latest BOS of I and of E, each a line at the swing it broke, from that swing's
 *    candle to the candle that closed beyond it, with a small "E CHoCH▲" / "I BOS▼" beside it. E a solid line
 *    and a larger word, I a thin dashed one with a smaller word. Green up, red down for the card's lit half,
 *    grey for its grey one. A break further back than the candles shown: only its word, at the left, after an
 *    arrow. M1's and M15's structure is never on the chart.
 *  - On the chart, the M5 card of the trend-strength line (src/ui/adxDraw.js; only with model.adx): the ADX
 *    engine's Micro, Middle and Main as three lines under the candles, one point per candle, in the card's own
 *    colours: dotted while a side forms, a dot where it starts, thicker the stronger it is, thinner and amber as it
 *    runs out, a ring where it ended; their names at the chart's top left. Unknown on the card: nothing.
 *    M1's and M15's trend strength is never on the chart.
 *  - On the chart, the micro trendlines (src/analyzers/trendlines.js, drawn by src/ui/trendDraw.js;
 *    only with model.trendlines): short aqua diagonal lines behind the candles along the swings of a
 *    small leg, their touches, breaks and retests as small marks over the candles. None: the chart as ever.
 *  - At the very bottom one line: the structure of M1, M5 and M15 (each from its own finished candles,
 *    src/analyzers/structure.js), I (the small swings) on the left, E (the large ones) on the right, a thin
 *    divider between; inside each, M1 · M5 · M15 left to right (no letters, no numbers: the order is the
 *    legend). Per timeframe one STATE CARD, two halves: CHoCH on the left (a hollow △ / ▽), BOS on the right
 *    (a filled ▲ / ▼), green bullish, red bearish, a grey bar for none yet or no data. The half that is the
 *    current state is big and lit: the latest break is a BOS = the direction is confirmed (the right half);
 *    it is a CHoCH = the turn is not yet confirmed by a BOS in its new direction (the left half); the other
 *    half is a small grey reminder of the latest break of its kind. Beside the lit mark, in the room between
 *    the card's two halves, a number: how many candles ago that break happened (0 = the newest finished
 *    candle, "99+" beyond), level with the mark and written from it outwards (after a CHoCH, before a BOS);
 *    not over it, so the line needs no head room and is SMC_H (0.76) of a line high: the chart and the
 *    lines above get the room, while the marks and the numbers keep the size they had in a whole line
 *    (0.72 of it). Under the card one bar
 *    ("health"): how far the close is from the swing whose break would be the next CHoCH, the card's trend
 *    turning: long = far, short = near, amber when within half an ATR (I; one ATR for E, whose bar is twice as
 *    long, 8 ATRs against 4). It is measured, not a forecast. A small amber ~ inside a hollow lit mark: a
 *    whipsaw, a CHoCH that came right after another CHoCH with no BOS between (the turn before it failed).
 *    When all three timeframes of a group lean the same way a pill is drawn behind their cards (stronger when
 *    all are confirmed); when only M5 and M15 agree, a lighter pill behind those two (M1 against them is then
 *    most likely a pullback). Marks are paths, so they do not depend on the phone's fonts. The line is as
 *    wide in every state and always stays one line: it shrinks to fit. More lines (model.lines) go above it,
 *    never below. It sits at the bottom edge (1.5% of the shorter side away), its box moved in from the sides
 *    as far as the rounded corners need at its height (cornerInset); the lines above it touch it.
 *  - Right above it, one line: the trend strength of M1, M5 and M15 (src/analyzers/trend.js), per
 *    timeframe one chip: its reading (Micro, Middle and Main weighted together, trendReading) as an
 *    arrow and a number, the chip as deep as the trend is strong, and under it three short bars,
 *    Micro · Middle · Main (longer: more weight), each in its own side's colour. An amber edge: Micro
 *    and Middle both against Main (a reversal may be starting). At the end how many of the three
 *    timeframes lean bullish ▲ / bearish ▼, filled when all three lean the same way. The line is
 *    TREND_H (0.84) of a line high and its chips 1.45 lines wide: little room around the text,
 *    which keeps its size.
 *  - Above those, the RSI engine of M1, M5 and M15 (src/analyzers/rsi.js; only with model.rsi), its
 *    text as big as the trend line's (labels 0.32 of the line, numbers and state 0.4, nothing under
 *    0.3), in one line. At its left the M5 reading: the state of its
 *    momentum (STRONG SELLERS, BUYERS WEAKENING, SELLERS EARLY EXH, SELLERS EXHAUSTED, BUYERS
 *    PULLBACK, BUYERS RECOVERING, BUYERS LEAD, SELLERS RESUMED, MIXED MOMENTUM, RSI UNKNOWN: green /
 *    red a side, amber a side running out, grey none), under it "M5", three dots and its stage
 *    (DEVELOPING 1, STRENGTHENING / PENDING / FADING 2, CONFIRMED 3), and the bounce it sets up as a
 *    sign (a U-turn: exhaustion, a step: pullback) and the chip's edge (solid confirmed, dashed
 *    developing). Then, centred in the room at its right, M1 · M5 · M15: a label and a chip (tinted
 *    by the side of its RSI 14) of RSI 3 · 7 · 14 (amber at their adaptive zone) over their slopes
 *    (filled strong, hollow weak, a bar flat), edged by a divergence of that timeframe (solid
 *    confirmed, dashed developing). When the whole line does not fit at full size the labels go
 *    (the chips stay, in the same order); when it still does not fit, all of it shrinks. The stochastic, M1's timing, M15's context, FUEL and the divergence's kind are
 *    computed, not drawn: the picture is too small to show them at a size that reads.
 *  - Above the RSI line, right under the chart, the volume engine FLOW (src/analyzers/volume.js; only
 *    with model.flow), at the RSI line's sizes (both shrink by the same factor). At the left, right
 *    over the RSI reading and as wide, the M5 flow state (HEAVY BUYING, SELLING FADES, BUYING CLIMAX, SELLERS ABSORBED, LIGHT
 *    PULLBACK, HEAVY PULLBACK, BUYING RESUMES, THIN MARKET, MIXED FLOW, FLOW UNKNOWN: green / red a
 *    side, amber a push running out, grey none) with its sign (chevrons, a climax bar, a lid, a step,
 *    low bars), under it "M5 SPOT" (Binance Spot only), three dots and its stage, the chip edged by
 *    the bounce the volume backs (solid confirmed, dashed developing). Then participation: "×1.4"
 *    (the volume against what is normal for this hour of the day, UTC) over five circles (0.5, 0.8,
 *    1.5 and 2.5 times light one more), one neutral colour (it has no side), the chip edged dashed
 *    while it is the running candle's pace. Then the push: taker buying against selling of the last
 *    finished M5 candle as a bar from the middle (green right, red left, full at ±0.5), a chevron at
 *    its tip pointing out when it grew, in when it shrank, the chip edged by a delta divergence. At
 *    the right M1 and M15's push as a mark (filled strong, hollow weak, a bar none), a pill behind
 *    them when M1, M5 and M15 push the same way. "––" and NO DATA when unknown. RVOL of M1 and M15,
 *    their divergence and the trade size are computed, not drawn.
 *  - The lines of the engines touch (no gap); the picture is made taller for them
 *    (src/ui/videoPip.js), so the chart keeps its height.
 *  - Phones round the window's corners: the chart stays inside a margin the rounding cannot reach
 *    (cornerPad); the top and bottom lines reach the edges and are moved in only as far as the
 *    rounding needs at their height (cornerInset). Every text is measured and shrunk to its own box.
 *  - Data that is not live (offline, stale, syncing): the whole picture is dimmed.
 */
import { trendReading, TREND_LEAN } from './trend.js';
import { VOL_LEVELS } from '../../../src/analyzers/volatility.js';
import { ROLES as LEVEL_ROLES, STATES as LEVEL_STATES } from '../../../src/analyzers/levels.js';
import { trendlinesOf, trendBack, trendFront, trendSegments } from '../../../src/ui/trendDraw.js';
import { doublesOf, doubleBack, doubleFront } from '../../../src/ui/doubleDraw.js';
import { patternsOf, patternBack, patternFront } from '../../../src/ui/patternDraw.js';
import { engulfOf, engulfBack } from '../../../src/ui/engulfDraw.js';
import { lineSpan, structureLine, structureWords } from '../../../src/ui/structureDraw.js';
import { adxOf, adxPlan, adxScale, adxPlace, adxLines, adxDots, adxNames, adxBoxes } from './adxDraw.js';

export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', line: '#263042', poc: '#f5b83d', vol: '#ffffff',
};
/** Corner radius of a phone's floating window in CSS px (Android about 28): the margin is sized from it. */
export const CORNER_CSS = 28;
/** Opacity of the picture when its data is not live. */
const FROZEN = 0.55;
/** The timeframes of the E / I line, left to right: the order of the trend-strength row above it (TREND_ROW). */
const SMC_ROW = Object.freeze(['M1', 'M5', 'M15']);
/** Pill opacity behind a row's marks, [waiting for a BOS, confirmed]: all three timeframes lean one way, or only M5 and M15. */
const PILL_ALPHA = Object.freeze({ all: [0.15, 0.32], big: [0.09, 0.2] });

/** Margin that keeps a rectangle clear of a rounded corner of radius r (plus 2 px). */
export function cornerPad(radius) {
  return Math.ceil(Math.max(0, radius) * (1 - Math.SQRT1_2)) + 2;
}

/**
 * How far from a side a point `d` px from the top (or the bottom) must be to stay inside a rounded
 * corner of radius r, with the 2 px cornerPad keeps: 0 where the edge is straight (d ≥ r). Near
 * the top and the bottom a thing moved in from the side can go closer to the edge.
 */
export function cornerInset(radius, d) {
  const R = Math.max(0, radius);
  if (!(d < R)) return 0;
  const s = (R - 2) ** 2 - (R - d) ** 2;
  return s > 0 ? Math.ceil(R - Math.sqrt(s)) : Math.ceil(R);
}

/** A line's height and the gap under the chart, for a picture `width` wide whose chart and first lines are `base` high. */
export function lineOf(width, base) {
  const line = Math.round(Math.min(base * 0.11, width * 0.075));
  return { line, gap: Math.round(0.2 * line) };
}

/**
 * The picture's boxes; `line` = a line's height.
 *  - pad: the side margin, clear of the rounded corners (cornerPad); edge: the small margin at the
 *    top and the bottom, where the window's edge is straight.
 *  - head: the chart's top line (its label, the badge, the time left), up at the top edge, moved in
 *    from the sides as far as the corners need (cornerInset), the same on both sides.
 *  - chart: the candles and the floating line over their bottom, from under the head (never above pad,
 *    so its corners are clear of the rounded ones) down to a gap above the top line.
 *  - rows: `rows` lines of text, the lowest first, down at the bottom edge, touching each other;
 *    `smc` (the E / I line) is always the lowest. heights: each line's height × line (default 1,
 *    the E / I line's SMC_H).
 *    A line near the bottom is moved in from the sides as far as the corners need at its bottom.
 * base: the height the line size and the margins are taken from (default the picture's): a picture
 * made taller for more lines (src/ui/videoPip.js) keeps the lines and the chart of its base.
 */
export function pipLayout(width, height, radius = 0, rows = 1, base = height, heights = []) {
  const b = Number.isFinite(base) && base > 0 ? Math.min(base, height) : height;
  const edge = Math.max(2, Math.round(Math.min(width, b) * 0.015));
  const pad = Math.max(cornerPad(radius), edge);
  const { line, gap } = lineOf(width, b);
  const n = Math.max(1, Math.floor(rows) || 1);
  const lines = [];
  let y = height - edge;
  for (let k = 0; k < n; k++) {
    const f = heights?.[k] ?? (k === 0 ? SMC_H : 1), h = Number.isFinite(f) && f > 0 ? Math.round(f * line) : line;
    const x = Math.max(pad, cornerInset(radius, height - y));
    lines.push({ x, y: y - h, w: width - 2 * x, h });
    y -= h;
  }
  const ls = 0.7 * line, hx = Math.max(pad, cornerInset(radius, edge));
  const top = Math.max(pad, edge + 1.1 * ls);
  return {
    pad, edge, line,
    head: { x: hx, y: edge, w: width - 2 * hx, h: ls },
    chart: { x: pad, y: top, w: width - 2 * pad, h: y - gap - top },
    smc: lines[0],
    rows: lines,
  };
}

const font = (size) => `800 ${Math.max(1, size).toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
/** Measured text widths by font and text: the same texts are measured every half second. */
const widths = new Map();
function measure(c, str, size) {
  c.font = font(size);
  const key = `${c.font}|${str}`;
  if (!widths.has(key)) {
    if (widths.size >= 2000) widths.clear();
    widths.set(key, c.measureText(str).width);
  }
  return widths.get(key);
}

/** One line of text (middle baseline), shrunk to maxW; returns the width drawn. */
function text(c, str, x, y, size, color, { align = 'left', maxW = Infinity } = {}) {
  let s = size, w = measure(c, str, s);
  if (w > maxW && maxW > 0) { s = Math.floor(((size * maxW) / w) * 10) / 10; w = measure(c, str, s); }
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
  return Math.min(w, maxW);
}

/** "#rrggbb" at opacity a. */
const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/** A mark's cell: its width in text-size units (the path itself is 0.78 × 0.62, with room at the sides). */
const TRI = Object.freeze({ advance: 0.95, w: 0.78, h: 0.62 });

/** A short bar of text size s centred on (cx, y): no break yet, or no data (drawn level with the triangles, not as a font's dash). */
function bar(c, cx, y, s, color) {
  const w = 0.5 * s, h = Math.max(1.5, 0.11 * s);
  c.fillStyle = color;
  c.fillRect(cx - w / 2, y - h / 2, w, h);
}

/**
 * A triangle of text size s centred on (cx, y): solid (a confirmed direction) or hollow (a CHoCH
 * not confirmed yet; its outline kept inside the solid one's size). Drawn as a path, so it looks the
 * same on every phone, whatever its fonts hold.
 */
function mark(c, cx, y, s, up, hollow, color) {
  const line = Math.max(1.5, 0.09 * s), inset = hollow ? line / 2 : 0;
  const hw = (TRI.w * s) / 2 - inset * 1.3, hh = (TRI.h * s) / 2 - inset;
  c.beginPath();
  if (up) { c.moveTo(cx, y - hh); c.lineTo(cx + hw, y + hh); c.lineTo(cx - hw, y + hh); }
  else { c.moveTo(cx, y + hh); c.lineTo(cx + hw, y - hh); c.lineTo(cx - hw, y - hh); }
  c.closePath();
  if (hollow) {
    c.strokeStyle = color;
    c.lineWidth = line;
    c.lineJoin = 'round';
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

/**
 * A centred line of parts, shrunk together when wider than the box. A part is { text, color }, or
 * { segs: [seg] }: segs drawn touching, each { text, color, scale (its size, × the line's), dy (its
 * height shift, × its size) }, a { tri: { up, hollow }, color } mark or a { bar: true, color }
 * short bar (no break yet / no data): "5" then a mark. A part may
 * carry pills: [{ from, to, color, a }], a rounded fill behind its segs from index `from` to `to`.
 */
function row(c, parts, r) {
  const s0 = 0.72 * r.h, gap0 = 0.3 * s0;
  const segsOf = (p) => p.segs ?? [p];
  const segW = (g, s) => (g.tri || g.bar ? TRI.advance * s : measure(c, g.text, s * (g.scale ?? 1)));
  const w0 = parts.map((p) => segsOf(p).reduce((a, g) => a + segW(g, s0), 0));
  // a pill reaches 0.12 s beyond its first and last mark: a line that may carry pills keeps that room at both ends, so a pill stays in the box and the size does not jump when one comes
  const edge = parts.some((p) => p.pills) ? 0.12 * s0 : 0;
  const total = w0.reduce((a, b) => a + b, 0) + gap0 * (parts.length - 1) + 2 * edge;
  // shrunk: measured again at the smaller size (a font's size is rounded), so it still fits
  const wide = (kk) => parts.reduce((a, p) => a + segsOf(p).reduce((b, g) => b + segW(g, s0 * kk), 0), 0) + (gap0 * (parts.length - 1) + 2 * edge) * kk;
  let k = Math.min(1, r.w / total);
  for (let i = 0; i < 3 && k < 1 && wide(k) > r.w; i++) k *= r.w / wide(k);
  const s = s0 * k, y = r.y + r.h / 2;
  let x = r.x + (r.w - (k < 1 ? wide(k) : total)) / 2 + edge * k;
  parts.forEach((p) => {
    const segs = segsOf(p), at = [];
    let xs = x;
    for (const g of segs) { at.push(xs); xs += segW(g, s); }
    for (const pl of p.pills ?? []) {
      const pad = 0.12 * s, x0 = at[pl.from] - pad, x1 = at[pl.to] + segW(segs[pl.to], s) + pad;
      roundRect(c, x0, r.y + 0.07 * r.h, x1 - x0, 0.86 * r.h, 0.22 * r.h);
      c.fillStyle = alpha(pl.color, pl.a);
      c.fill();
    }
    segs.forEach((g, j) => {
      const gy = y + (g.dy ?? 0) * s;
      if (g.tri) mark(c, at[j] + segW(g, s) / 2, gy, s * (g.scale ?? 1), g.tri.up, g.tri.hollow, g.color);
      else if (g.bar) bar(c, at[j] + segW(g, s) / 2, gy, s * (g.scale ?? 1), g.color);
      else if (g.text.trim()) text(c, g.text, at[j], gy, s * (g.scale ?? 1), g.color); // a blank only takes room
    });
    x = xs + gap0 * k;
  });
}

/**
 * The E / I line's rows from the structure of each timeframe: byTf = { M1, M5, M15 }, each
 * { internal, external } (src/analyzers/structure.js shownStructure: the latest CHoCH and BOS of
 * each, +1 / −1, 0 none yet, bosT / chochT the times of their candles, run the CHoCHs in a row
 * with no BOS, chochAge / bosAge the candles since them, flip the ATRs to the next CHoCH swing), or
 * null when that timeframe's data is not known. Returns the rows in the order the line shows them,
 * left to right: I (internal), then E (external), each { key, cells: [M1, M5, M15], pill }:
 *   cell  { tf, dir (+1 / −1, 0 none), state, whipsaw, choch, bos, age, flip }. state: 'bos' the latest
 *         break is a BOS, so the direction is confirmed (also a trend whose first break was a BOS and has
 *         had no CHoCH); 'choch' the latest break is a CHoCH and no BOS has followed it its way yet (a BOS
 *         from before the CHoCH, against it or its way but older, does not confirm it); 'none' no break
 *         yet; 'na' unknown. whipsaw: a 'choch' that followed another CHoCH with no BOS between (run ≥ 2).
 *         choch / bos: the way of the latest CHoCH / BOS (+1 / −1, 0 none yet), the two halves of the card.
 *         age: candles since the break of the state (the BOS for 'bos', the CHoCH for 'choch'; 0 = the
 *         newest finished candle), null for 'none' / 'na' or when not known. flip: ATRs from the close to
 *         the swing whose break would be the next CHoCH, null when not known.
 *   pill  { from, to, dir, sure } or null: all three timeframes lean one way (from 0 to 2), else only
 *         M5 and M15 do (from 1 to 2: M1 against them is most likely a pullback). sure: every
 *         timeframe under it is confirmed. An unknown timeframe leans no way.
 */
export function smcOf(byTf = null) {
  const dir = (x) => (x === 1 || x === -1 ? x : 0);
  const count = (n) => (Number.isFinite(n) && n >= 0 ? Math.round(n) : null);
  const cellOf = (tf, level) => {
    const x = byTf?.[tf]?.[level];
    const blank = { tf, dir: 0, state: 'na', whipsaw: false, choch: 0, bos: 0, age: null, flip: null };
    if (!x) return blank;
    const choch = dir(x.choch), bos = dir(x.bos);
    if (!choch && !bos) return { ...blank, state: 'none' };
    const flip = Number.isFinite(x.flip) && x.flip >= 0 ? x.flip : null;
    if (!choch) return { tf, dir: bos, state: 'bos', whipsaw: false, choch, bos, age: count(x.bosAge), flip };
    const older = Number.isFinite(x.bosT) && Number.isFinite(x.chochT) && x.bosT < x.chochT;
    const confirmed = bos === choch && !older;
    return { tf, dir: choch, state: confirmed ? 'bos' : 'choch', whipsaw: !confirmed && Number.isInteger(x.run) && x.run >= 2, choch, bos,
      age: count(confirmed ? x.bosAge : x.chochAge), flip };
  };
  const leans = (xs) => xs[0].dir !== 0 && xs.every((x) => x.dir === xs[0].dir);
  const sure = (xs) => xs.every((x) => x.state === 'bos');
  const pillOf = (cells) => {
    if (leans(cells)) return { from: 0, to: 2, dir: cells[0].dir, sure: sure(cells) };
    if (leans(cells.slice(1))) return { from: 1, to: 2, dir: cells[1].dir, sure: sure(cells.slice(1)) };
    return null;
  };
  return [['I', 'internal'], ['E', 'external']].map(([key, level]) => {
    const cells = SMC_ROW.map((tf) => cellOf(tf, level));
    return { key, cells, pill: pillOf(cells) };
  });
}

/**
 * The chart's lines of a structure (the E one): its latest BOS and CHoCH as { kind, dir, price,
 * from, t, old }: the swing broken (price, its candle `from`) and the candle that closed beyond it
 * (t). The BOS is old (grey) when it came before the CHoCH, as in its row. Nothing unknown.
 */
export function structureLines(x) {
  const ok = (b) => b && (b.dir === 1 || b.dir === -1) && [b.price, b.from, b.t].every(Number.isFinite) && b.from <= b.t ? b : null;
  const ch = ok(x?.chochBreak), bos = ok(x?.bosBreak);
  const line = (kind, b, old) => ({ kind, dir: b.dir, price: b.price, from: b.from, t: b.t, old });
  return [
    ...(bos ? [line('BOS', bos, Boolean(ch) && (bos.t < ch.t || bos.dir !== ch.dir))] : []),
    ...(ch ? [line('CHoCH', ch, false)] : []),
  ];
}

/**
 * The chart's lines of the E / I line's M5 card: the latest CHoCH and BOS of I and of E, from the very value the
 * card is drawn from (smc: M5's { internal, external }), each as structureLines gives it with its level ('I' |
 * 'E') and old: the card's grey half (false: its lit half, the current state of that level, smcOf). E last (on top).
 */
export function cardLines(smc) {
  return smcOf({ M5: smc }).flatMap(({ key, cells }) => {
    const { state } = cells[SMC_ROW.indexOf('M5')];
    return structureLines(smc[key === 'I' ? 'internal' : 'external']).map((b) => ({ ...b, level: key, old: b.kind !== (state === 'bos' ? 'BOS' : 'CHoCH') }))
      .sort((a, b) => Number(b.old) - Number(a.old));
  });
}

/** The E / I line's colour of a side: bullish green, bearish red, none grey. */
const smcColor = (dir) => COLORS[dir > 0 ? 'bull' : dir < 0 ? 'bear' : 'na'];

/**
 * The E / I line's height in lines (SMC_H of `line`). The age is written beside the lit mark, not over it, so
 * the line needs no head room: it is lower than a line and the chart above it (and every engine line, which
 * keeps its own height) gets the room. The marks and the numbers keep their size: it is taken from the whole
 * line (smcLine), not from this lower height.
 */
export const SMC_H = 0.76;

/** The state cards of the E / I line, in text-size units (s = 0.72 × a whole line, the size of the marks). */
const SMC_CARD = Object.freeze({
  room: 0.76, // a half's room: the lit mark is 0.70 wide
  num: 0.74, // the room between the two halves, where the age is written next to the lit mark
  air: 0.07, // between the age and the marks beside it
  gap: 0.14, // between the cards of a group
  group: 0.44, // between I and E, with a thin divider in it
  edge: 0.12, // room a pill may reach beyond its first and last card: always kept, so the size never jumps when one comes
  lit: 0.9, // the mark of the half that is the current state
  small: 0.62, // the mark of the other half (grey)
  markY: -0.09, // the lit mark's centre above the line's middle (the small one is 0.04 lower, a dash 0.06 higher)
  barY: 0.27, // the top of the health bar under it
  bg: 'rgba(255,255,255,0.055)',
  divider: 'rgba(255,255,255,0.22)',
  track: 'rgba(255,255,255,0.13)',
});
/** What a full health bar stands for, in ATRs of the timeframe: E's swings are about twice I's. Within 1/8 of it the bar is amber. */
const SMC_FLIP_FULL = Object.freeze({ I: 4, E: 8 });
/** An age above this is written "99+". */
const SMC_AGE_MAX = 99;
/** A card's width in text-size units. */
const SMC_CARD_W = 2 * SMC_CARD.room + SMC_CARD.num;
/** The line's width in text-size units: six cards, the gaps in each group, the one between the groups, the pills' room: the same in every state. */
const SMC_WIDTH = 6 * SMC_CARD_W + 4 * SMC_CARD.gap + SMC_CARD.group + 2 * SMC_CARD.edge;

/**
 * The contents of one state card: its two halves, CHoCH (hollow mark) on the left and BOS (solid) on the
 * right, drawn from `x0` (its left edge) at the line's middle `y`, text size s. The half that is the current state is big, lit
 * and has the age written beside it, in the room between the halves, next to the lit mark; the other is a small grey
 * reminder; a grey bar where there is no break yet / no data. Under the card the health bar (the distance to the
 * next CHoCH swing, `full` ATRs = a full bar).
 */
function smcCard(c, cell, x0, y, s, full) {
  const { room, num, air, lit, small, markY } = SMC_CARD;
  [['choch', true], ['bos', false]].forEach(([kind, hollow], i) => {
    const dir = cell[kind], on = cell.state === kind, cx = x0 + (i ? room + num + room / 2 : room / 2) * s;
    if (!dir) { bar(c, cx, y + (markY - 0.06) * s, 0.92 * s, COLORS.na); return; }
    const my = y + (markY + (on ? 0 : 0.04)) * s;
    mark(c, cx, my, (on ? lit : small) * s, dir > 0, hollow, on ? smcColor(dir) : COLORS.na);
    if (!on) return;
    if (cell.age != null) {
      // written from the lit mark towards the other half, as far as that half's small mark lets it
      const long = cell.age > SMC_AGE_MAX, near = TRI.w * lit / 2 + air, reach = room + num - TRI.w * (lit + small) / 2 - 2 * air;
      text(c, long ? `${SMC_AGE_MAX}+` : String(cell.age), cx + (i ? -near : near) * s, my + 0.02 * s, (long ? 0.38 : 0.46) * s, COLORS.text, { align: i ? 'right' : 'left', maxW: reach * s });
    }
    if (kind === 'choch' && cell.whipsaw) text(c, '~', cx, my + (dir > 0 ? 0.085 : -0.085) * lit * s, 0.5 * lit * s, COLORS.poc, { align: 'center' });
  });
  if (cell.flip != null && cell.dir) {
    const w = 1.76 * s, h = 0.12 * s, bx = x0 + (SMC_CARD_W * s - w) / 2, by = y + SMC_CARD.barY * s;
    const f = Math.max(0.1, Math.min(1, cell.flip / full));
    roundRect(c, bx, by, w, h, h / 2);
    c.fillStyle = SMC_CARD.track;
    c.fill();
    roundRect(c, bx, by, w * f, h, h / 2);
    c.fillStyle = cell.flip <= full / 8 ? COLORS.poc : smcColor(cell.dir);
    c.fill();
  }
}

/**
 * The E / I line: I's three state cards, a divider, E's three (M1 · M5 · M15 each), centred in the box and
 * shrunk together when it is wider (one line, always). A pill (all three timeframes lean one way, or only
 * M5 and M15) lies behind its cards' marks: the backgrounds and pills are drawn first, then the marks.
 * `line`: the whole line's height the size is taken from (the box r is SMC_H of it): the marks and the numbers
 * are as big as they were when the box was a whole line high.
 */
function smcLine(c, rows, r, line = r.h) {
  const { gap, group, edge } = SMC_CARD, cardW = SMC_CARD_W;
  const s0 = 0.72 * line, k = Math.min(1, r.w / (SMC_WIDTH * s0)), s = s0 * k, y = r.y + r.h / 2;
  let x = r.x + (r.w - SMC_WIDTH * s) / 2 + edge * s;
  const groups = rows.map((row, ri) => {
    if (ri) x += group * s;
    const at = row.cells.map((_, i) => x + i * (cardW + gap) * s);
    x += (3 * cardW + 2 * gap) * s;
    return { row, at, full: SMC_FLIP_FULL[row.key] };
  });
  for (const { at } of groups) {
    for (const x0 of at) {
      roundRect(c, x0 - 0.02 * s, r.y + 0.04 * r.h, cardW * s + 0.04 * s, 0.92 * r.h, 0.2 * r.h);
      c.fillStyle = SMC_CARD.bg;
      c.fill();
    }
  }
  if (groups.length > 1) {
    const gx = groups[0].at[2] + cardW * s + ((groups[1].at[0] - groups[0].at[2] - cardW * s) / 2);
    c.fillStyle = SMC_CARD.divider;
    c.fillRect(gx - 0.02 * s, r.y + 0.2 * r.h, 0.04 * s, 0.6 * r.h);
  }
  for (const { row, at } of groups) {
    if (!row.pill) continue;
    const pad = 0.08 * s, x0 = at[row.pill.from] - pad, x1 = at[row.pill.to] + cardW * s + pad;
    roundRect(c, x0, r.y + 0.02 * r.h, x1 - x0, 0.96 * r.h, 0.22 * r.h);
    c.fillStyle = alpha(smcColor(row.pill.dir), PILL_ALPHA[row.pill.from === 0 ? 'all' : 'big'][row.pill.sure ? 1 : 0]);
    c.fill();
  }
  for (const { row, at, full } of groups) row.cells.forEach((cell, i) => smcCard(c, cell, at[i], y, s, full));
}

/** A range as the chart can draw it (src/analyzers/range.js), or null. */
function rangeOk(r) {
  return r && [r.start, r.end, r.hi, r.lo, r.poc].every(Number.isFinite) && r.hi > r.lo && r.end >= r.start ? r : null;
}

/**
 * The chart: the finished candles of the context and the running one ({ t, o, h, l, c }), newest
 * last, the ranges kept (src/analyzers/range.js `ranges`), the whole seconds left until the
 * running candle closes (left; null without a running candle or a time) and the lines of the
 * latest CHoCH and BOS of `structure`: M5's { internal, external } (what the E / I line's M5 card is drawn
 * from: cardLines), or one structure alone (src/analyzers/structure.js; structureLines).
 */
export function chartOf(recent, live, label = 'M5', ranges = [], left = null, structure = null) {
  const ok = (b) => b && [b.o, b.h, b.l, b.c].every(Number.isFinite);
  const run = ok(live) ? live : null;
  const closed = (recent ?? []).filter((b) => ok(b) && (!run || b.t < run.t));
  const boxes = (Array.isArray(ranges) ? ranges : []).map(rangeOk).filter(Boolean);
  const secs = run && Number.isFinite(left) ? Math.max(0, Math.ceil(left)) : null;
  return { label, candles: run ? [...closed, run] : closed, price: run?.c ?? null, running: Boolean(run), ranges: boxes, left: secs,
    lines: structure && ('internal' in structure || 'external' in structure) ? cardLines(structure) : structureLines(structure) };
}

/**
 * Where a range lies among the candles shown (list, newest last), as candle indices: its own
 * candles i0 .. i1 (i0 < 0: it began before the first one shown; i1 < 0: all of it is off the
 * left edge) and its breakout candle (iOut, −1 none or not shown). A running range lasts up to
 * the candle now, so it is shown however long ago it began; a broken one only when its
 * breakout candle is not off the left edge. null when nothing of it is shown.
 */
function rangeSpan(list, r) {
  if (!list.length) return null;
  const first = list[0].t;
  const out = r.out && (r.out.dir === 1 || r.out.dir === -1) && Number.isFinite(r.out.t) ? r.out : null;
  if (out && out.t < first) return null;
  const i0 = r.start < first ? -1 : list.findIndex((b) => b.t >= r.start);
  if (r.start >= first && i0 < 0) return null;
  let i1 = -1;
  for (let i = list.length - 1; i >= 0; i--) if (list[i].t <= r.end) { i1 = i; break; }
  if (i0 > i1 && i1 >= 0) return null;
  const iOut = out ? list.findIndex((b) => b.t === out.t) : -1;
  return { i0, i1, iOut, out };
}

/**
 * Line widths: a range's edges thin, its POC stronger, the price now as thin as the edges
 * (2, 3 and 2 px in a 1280 × 720 picture).
 */
const rangeLines = (line) => ({ edge: Math.max(1, 0.025 * line), poc: Math.max(1.5, 0.038 * line), price: Math.max(1, 0.025 * line) });

/** The width of a range's volume profile (its fullest bar): from x0, the range drawn to xEnd. */
const profileWidth = (x0, xEnd, slot) => Math.min(0.45 * (xEnd - x0), 5 * slot);

/**
 * A range, behind the candles: while its own candles (x0 .. x1) are shown, its volume profile
 * (white bars from its left edge, plain to see; the fullest one, the POC's, amber), and over it a
 * thin line at its high and at its low from its first candle shown (x0) to xEnd (the right edge
 * while it runs, the breakout candle's middle once broken).
 */
function rangeBack(c, r, x0, x1, xEnd, py, line, slot) {
  const { edge } = rangeLines(line);
  const yT = py(r.hi), yB = py(r.lo), dir = r.out?.dir ?? 0;
  if (x1 > x0) { // its own candles are shown (none: no profile)
    const bins = Array.isArray(r.profile) ? r.profile : [];
    const binH = (yB - yT) / Math.max(1, bins.length), gap = Math.min(2, binH * 0.25);
    const maxW = profileWidth(x0, xEnd, slot);
    bins.forEach((v, k) => {
      const w = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) * maxW : 0;
      if (w < 0.5) return;
      c.fillStyle = k === r.pocBin ? COLORS.poc : COLORS.vol;
      c.fillRect(x0 + edge, yB - (k + 1) * binH + gap / 2, w, Math.max(1, binH - gap));
    });
  }
  const grey = alpha(COLORS.na, 0.55);
  c.fillStyle = dir < 0 ? grey : dir > 0 ? COLORS.bull : COLORS.info;
  c.fillRect(x0, yT - edge / 2, xEnd - x0, edge);
  c.fillStyle = dir > 0 ? grey : dir < 0 ? COLORS.bear : COLORS.info;
  c.fillRect(x0, yB - edge / 2, xEnd - x0, edge);
}

/**
 * A small ▲ (up) or ▼ (down) beyond the breakout candle, inside the area: the other side when no
 * room. A failed breakout (failed): the same triangle hollow and grey, △ / ▽ ("it did not hold",
 * as grey is old or void in the E / I row).
 */
function breakoutMark(c, b, mid, dir, py, area, line, failed = false) {
  const s = 0.3 * line, w = 0.62 * s, gap = 0.12 * line;
  const above = py(b.h) - gap - s, below = py(b.l) + gap;
  let y = dir > 0 ? (above >= area.y ? above : below) : (below + s <= area.y + area.h ? below : above);
  y = Math.min(Math.max(y, area.y), area.y + area.h - s); // y = the triangle's top
  c.beginPath();
  if (dir > 0) { c.moveTo(mid, y); c.lineTo(mid + w, y + s); c.lineTo(mid - w, y + s); }
  else { c.moveTo(mid, y + s); c.lineTo(mid + w, y); c.lineTo(mid - w, y); }
  c.closePath();
  if (failed) {
    c.strokeStyle = alpha(COLORS.na, 0.95);
    c.lineWidth = failedLine(line);
    c.lineJoin = 'round';
    c.stroke();
  } else {
    c.fillStyle = COLORS[dir > 0 ? 'bull' : 'bear'];
    c.fill();
  }
}

/** The outline of a failed breakout's mark: 2.8 px in a 1280 × 720 picture. */
const failedLine = (line) => Math.max(1.5, 0.035 * line);

/** A range's failed breakouts that can be drawn ({ t, dir }). */
const failedOf = (r) => (Array.isArray(r.failed) ? r.failed : []).filter((f) => f && (f.dir === 1 || f.dir === -1) && Number.isFinite(f.t));

/** Seconds left as minutes and seconds: 222 → "3:42", 300 → "5:00". */
export const leftText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The data's state for the badge: its word and colour (statusOf). */
export const STATUS = Object.freeze({
  live: { word: 'LIVE', color: COLORS.bull },
  loading: { word: 'LOADING', color: COLORS.poc },
  sync: { word: 'SYNC', color: COLORS.poc },
  stale: { word: 'STALE', color: '#ffa04d' },
  offline: { word: 'OFFLINE', color: COLORS.bear },
});

/**
 * The state of the data, for the badge, from what the feed knows: { connection ('connecting' |
 * 'live' | 'offline'), session (a running candle exists), synced, stale (no trade for CONFIG.staleMs) }.
 *   offline  the socket is closed
 *   loading  not connected yet, or connected and no candle yet
 *   sync     a candle exists but is being rebuilt (the first seconds after a (re)connect, a gap)
 *   stale    connected and synced, but no trade came for a while
 *   live     connected, synced, trades coming: exactly when the picture is not dimmed (`live`)
 * A failed sync that is retried (engine.error) is still loading / sync: it is not given up.
 */
export function statusOf({ connection, session, synced, stale } = {}) {
  if (connection === 'offline') return 'offline';
  if (connection !== 'live' || !session) return 'loading';
  if (!synced) return 'sync';
  return stale ? 'stale' : 'live';
}

/**
 * The volatility's colours by level (QUIET … WILD): slate, blue, white, yellow, orange, magenta. No
 * green or red: they mean bullish and bearish in this picture, and volatility has no side. Cool for
 * a slow market, warm for a restless one; calm levels are nearly neutral on purpose (nothing to see),
 * and each level's name and its filled bars say the same without the colour.
 */
export const VOL_COLORS = Object.freeze(['#7184a6', '#4fb0ff', '#e4e9f2', '#ffd54a', '#ff7a1a', '#e65cff']);
/** Tall bars of the level meter, as a share of its height, and the empty ones' colour. */
const VOL_BARS = Object.freeze([0.4, 0.55, 0.7, 0.85, 1]);
const VOL_DIM = 'rgba(255,255,255,0.16)';

/**
 * The volatility line's value as it can be drawn, or null (unknown: "--"): { level (0–5, an index of
 * VOL_LEVELS), trend (+1 expanding, −1 contracting, 0), spike (a burst of the running candle) }.
 */
export function volOf(v) {
  if (!(Number.isInteger(v?.level) && v.level >= 0 && v.level < VOL_LEVELS.length)) return null;
  return { level: v.level, trend: v.trend > 0 ? 1 : v.trend < 0 ? -1 : 0, spike: v.spike === true };
}

const TAU = Math.PI * 2;

/**
 * The state's shape of diameter d centred on (x, y), drawn as paths: LIVE a solid dot, with a soft halo
 * while it is lit (beat) and smaller and dimmer while it is not; LOADING / SYNC an open ring whose gap
 * turns a quarter each second (spin = the second); STALE a ring with a clock hand; OFFLINE a cross.
 */
function statusShape(c, kind, x, y, d, color, beat, spin) {
  const r = d / 2, lw = Math.max(1.6, 0.17 * d);
  c.lineCap = 'round';
  if (kind === 'live') {
    if (beat) { c.beginPath(); c.arc(x, y, r * 1.6, 0, TAU); c.fillStyle = alpha(color, 0.3); c.fill(); }
    c.beginPath(); c.arc(x, y, beat ? r : r * 0.7, 0, TAU); c.fillStyle = beat ? color : alpha(color, 0.5); c.fill();
  } else if (kind === 'loading' || kind === 'sync') {
    const a0 = (spin % 4) * (Math.PI / 2);
    c.beginPath(); c.arc(x, y, r * 0.88, a0, a0 + 1.5 * Math.PI); c.strokeStyle = color; c.lineWidth = lw; c.stroke();
  } else if (kind === 'stale') {
    c.beginPath(); c.arc(x, y, r * 0.85, 0, TAU); c.strokeStyle = color; c.lineWidth = lw; c.stroke();
    c.beginPath(); c.moveTo(x, y - r * 0.5); c.lineTo(x, y); c.lineTo(x + r * 0.36, y + r * 0.22); c.strokeStyle = color; c.lineWidth = lw * 0.8; c.stroke();
  } else {
    const q = r * 0.62;
    c.beginPath(); c.moveTo(x - q, y - q); c.lineTo(x + q, y + q); c.moveTo(x + q, y - q); c.lineTo(x - q, y + q);
    c.strokeStyle = color; c.lineWidth = lw * 1.15; c.stroke();
  }
}

/**
 * The badge in the free span [x0, x1] of the top row, centred on its middle, on the line cy of
 * text size ls: a tinted pill with the state's shape and word. Too narrow: the pill (shape and word)
 * shrinks to 0.66, then only the shape stays in a small pill, then nothing. Always at full
 * brightness, also when the picture is dimmed. beat: the dot is lit (the market clock's second is
 * even); spin: the second, for the turning ring.
 */
function statusBadge(c, st, x0, x1, cy, ls, beat, spin) {
  const S = STATUS[st];
  if (!S || !(x1 > x0)) return;
  const hw = (x1 - x0) / 2, cx = (x0 + x1) / 2;
  const hp = 0.86 * ls, size = 0.6 * ls, d = 0.4 * ls, padX = 0.34 * ls, gap = 0.26 * ls;
  const fullW = 2 * padX + d + gap + measure(c, S.word, size);
  let k = Math.min(1, (2 * hw) / fullW), word = true;
  if (k < 0.66) { // the word does not fit: the shape alone
    word = false;
    k = Math.min(1, (2 * hw) / (2 * padX + d));
    if (k < 0.7) return;
  }
  const was = c.globalAlpha;
  c.globalAlpha = 1;
  const w = (word ? fullW : 2 * padX + d) * k, h = hp * k, left = cx - w / 2;
  roundRect(c, left, cy - h / 2, w, h, h / 2);
  c.fillStyle = alpha(S.color, 0.17);
  c.fill();
  c.strokeStyle = alpha(S.color, 0.65);
  c.lineWidth = Math.max(1.5, 0.05 * ls);
  c.stroke();
  statusShape(c, st, left + (padX + d / 2) * k, cy, d * k, S.color, beat, spin);
  if (word) text(c, S.word, left + (padX + d + gap) * k, cy, size * k, S.color);
  c.globalAlpha = was;
}

/** The badge of a chart whose label ended at labelW and whose time left took leftW (0: none), in its top line r with text size ls. */
function statusAt(c, ch, r, ls, labelW, leftW, st) {
  if (!STATUS[st]) return;
  const cx = r.x + r.w / 2, gap = 0.5 * ls;
  const lim = Math.min(cx - (r.x + labelW + gap), r.x + r.w - leftW - gap - cx); // half the free span around the middle
  const left = Number.isFinite(ch.left) ? ch.left : null;
  statusBadge(c, st, cx - lim, cx + lim, r.y + r.h / 2, ls, left == null || left % 2 === 0, left ?? 0);
}

/**
 * Two small arrows of text size s from x on, a width of 2.6 s: outward ← → = expanding, inward → ← =
 * contracting, a dot = neither (clearly not the ▲ / ▼ of the rows below). Open strokes, no font.
 */
function trendArrows(c, x, cy, s, trend, color) {
  const w = 2.6 * s;
  if (!trend) { c.beginPath(); c.arc(x + w / 2, cy, 0.14 * s, 0, TAU); c.fillStyle = alpha(COLORS.muted, 0.8); c.fill(); return w; }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const arrow = (x1, x2, headLeft) => { // a shaft x1 → x2 with its head at the left or the right end
    const hx = headLeft ? x1 : x2, dir = headLeft ? 1 : -1;
    c.beginPath();
    c.moveTo(x1, cy); c.lineTo(x2, cy);
    c.moveTo(hx + dir * 0.34 * s, cy - 0.34 * s); c.lineTo(hx, cy); c.lineTo(hx + dir * 0.34 * s, cy + 0.34 * s);
    c.strokeStyle = color; c.lineWidth = Math.max(1.6, 0.17 * s); c.stroke();
  };
  arrow(x + 0.1 * s, x + 1.15 * s, trend > 0);
  arrow(x + 1.45 * s, x + 2.5 * s, trend < 0);
  return w;
}

/** A small lightning bolt of height 1.3 s from x on, centred on cy: a burst now. */
function bolt(c, x, cy, s, color) {
  c.beginPath();
  c.moveTo(x + 0.62 * s, cy - 0.62 * s); c.lineTo(x + 0.1 * s, cy + 0.08 * s); c.lineTo(x + 0.42 * s, cy + 0.08 * s);
  c.lineTo(x + 0.2 * s, cy + 0.66 * s); c.lineTo(x + 0.8 * s, cy - 0.1 * s); c.lineTo(x + 0.46 * s, cy - 0.1 * s);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

/**
 * The volatility line: one line, right-aligned at `right` on the line cy, text size `size`, shrunk
 * together to fit maxW. "VOL", five rising bars, the level's word, a bolt on a burst, and the arrows.
 * vol: volOf's value, or null: "VOL --" in grey.
 */
function volLine(c, vol, right, cy, size, maxW) {
  const lab = 'VOL', labS = 0.8 * size, gap = 0.45 * size;
  const col = vol ? VOL_COLORS[vol.level] : COLORS.na, word = vol ? VOL_LEVELS[vol.level] : '--';
  const labW = measure(c, lab, labS), wordW = measure(c, word, size);
  const meterW = 5 * 0.2 * size + 4 * 0.1 * size, arrowW = 2.6 * size * 0.9, boltW = 1.2 * size;
  const parts = vol ? [labW, meterW, wordW, arrowW] : [labW, wordW];
  const total = parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + (vol?.spike ? boltW : 0);
  const k = Math.min(1, maxW / total), s = size * k, g = gap * k;
  let x = right - total * k;
  text(c, lab, x, cy, labS * k, COLORS.muted);
  x += labW * k + g;
  if (vol) {
    const fill = Math.min(5, vol.level + 1);
    VOL_BARS.forEach((h, i) => {
      const bw = 0.2 * s, bh = 0.92 * s * h;
      roundRect(c, x + i * 0.3 * s, cy + 0.46 * s - bh, bw, bh, bw * 0.3);
      c.fillStyle = i < fill ? col : VOL_DIM;
      c.fill();
    });
    x += meterW * k + g;
    if (vol.spike) { bolt(c, x - 0.1 * s, cy, 0.9 * s, col); x += boltW * k; }
  }
  x += text(c, word, x, cy, s, col) + g;
  if (vol) trendArrows(c, x, cy, s * 0.9, vol.trend, vol.trend > 0 ? COLORS.text : COLORS.muted);
}

/**
 * The candle chart: its top line in box `head` (the label at the left, the time left at the right,
 * the badge between them), and in box r as many of the newest candles as fit at `slot` px each, the
 * ranges and the latest CHoCH / BOS lines among them, down to the box's bottom, and over them a
 * floating line 0.72 line high at that bottom (the volatility, the key level's reading), drawn last.
 * No candles: "no data yet".
 * ch: { label, candles: [{ t, o, h, l, c }], price, running, ranges, left, lines } (chartOf).
 * ex: { level (levelOf: the key level; null: none now; undefined: no level engine, the chart as ever), status (statusOf: the badge, none without it), vol (volOf's value or null: the volatility
 * line, "--" for null; none when undefined) }. The badge is also drawn without candles.
 * ex.adx (adxOf; undefined: none, the chart as ever): the M5 card's ADX depths, three lines under the candles.
 * ex.trendlines (trendlinesOf; undefined: none, the chart as ever): the micro trendlines, on the candles'
 * price scale (which they never change), behind the candles, their marks over them.
 * ex.doubles (doublesOf; undefined: none, the chart as ever): the double top / bottom, its M (W) behind the candles, its marks over them.
 * ex.patterns (patternsOf; undefined: none, the chart as ever): the head & shoulders or flag, drawn as the double tops are.
 * ex.engulfing (engulfOf; undefined: none, the chart as ever): the engulfing candle's frame, behind the candles.
 * ex.view (chartView's input; undefined: none, the chart as ever): scrolled back and zoomed (the dashboard), with
 * a price scale of round numbers in the column right of the candles (kept with a view even without a level engine).
 * Returns the view as drawn (undefined without one).
 */
function candleChart(c, ch, r, head, line, ex = {}) {
  const ls = 0.7 * line, ps = 0.6 * line, slot0 = Math.max(5, 0.4 * line), strip = ps * 1.2;
  // the candles and everything on them fill the whole box, down behind the floating line at its bottom (the
  // volatility and the key level's reading, drawn last, over them); the chart's words (the key level's column,
  // the CHoCH / BOS words) stay above that line (tags), so no text lies under its text
  const area = { x: r.x, y: r.y, w: r.w, h: r.h }, tags = { ...area, h: r.h - strip }, hy = head.y + head.h / 2;
  const labelW = text(c, ch.label, head.x, hy, ls, COLORS.info, { maxW: head.w * 0.4 });
  const LV = ex.level; // undefined: no level engine (the chart as ever); null: none now; else the key level (levelOf)
  // the narrow price column at the right, kept while the engine runs; on the dashboard always (its price scale),
  // and only as wide as a price needs there
  const gut = ex.view ? scaleGutter(c, ch, LV, line, area.w) : LV === undefined ? 0 : Math.round(LEVEL_GUTTER * area.w);
  const TL = ex.trendlines; // undefined or null: no trendlines (the chart as ever)
  const DB = ex.doubles; // undefined: no double tops / bottoms (the chart as ever)
  const CP = ex.patterns; // undefined: no head & shoulders / flag (the chart as ever)
  const EG = ex.engulfing; // undefined: no engulfing (the chart as ever)
  const all = ch.candles ?? [];
  // the right edge of the candles (the price column is right of it)
  const right = area.x + area.w - gut;
  // a view (the dashboard's chart, scrolled and zoomed): its slot and offset, kept within their limits (chartView)
  const V = ex.view ? chartView(ex.view, all.length, right - area.x, slot0) : null;
  const slot = V ? V.slot : slot0;
  // list: the candles shown; objs: the candles the chart's objects are placed on, list[k] = objs[i0 + k]. Without a
  // view both are the newest candles that fit, the newest at the right edge; with one the objects keep the whole
  // timeline (a pattern, a line or a range whose candles are partly scrolled off is still drawn, clipped at the edges)
  let list, objs, i0 = 0;
  if (V) {
    const n = all.length;
    i0 = Math.max(0, Math.floor(n - 1 - V.offset - (right - area.x) / slot) + 1);
    list = all.slice(i0, Math.min(n, Math.ceil(n - V.offset)));
    objs = all;
  } else {
    list = all.slice(-Math.max(1, Math.floor((area.w - gut) / slot)));
    objs = list;
  }
  // (y0 .. y1: the candles' box; yf: the top of the floating line at its bottom; fit: the prices at its top and
  // bottom were the scale fitted to what is in the window, price: those of its own scale as drawn, null when it fits)
  const seenView = V ? { ...V, n: all.length, slot0, x0: area.x, x1: right, y0: area.y, y1: area.y + area.h, yf: area.y + tags.h, fit: null } : undefined;
  if (!list.length || !(tags.h > 0)) {
    text(c, 'no data yet', r.x + r.w / 2, r.y + r.h / 2, ps, COLORS.na, { align: 'center', maxW: r.w * 0.9 });
    statusAt(c, ch, head, ls, labelW, 0, ex.status);
    return seenView;
  }
  // newest candle at the right edge (moved right by the view's offset: `edge` is then off the chart)
  const shift = V ? V.offset * slot : 0, edge = right + shift;
  const midOf = (i) => right - (objs.length - 1 - i) * slot - slot / 2 + shift;
  // the ranges seen: from their first candle shown (x0; own candles up to x1) on to the right
  // edge while they run, to the breakout candle's middle once broken (xEnd)
  const drawn = (ch.ranges ?? []).map((r) => {
    const span = rangeSpan(objs, r);
    if (!span) return null;
    const x0 = Math.max(area.x, span.i0 < 0 ? area.x : midOf(span.i0) - slot / 2);
    const x1 = span.i1 < 0 ? area.x : midOf(span.i1) + slot / 2;
    const xEnd = span.iOut >= 0 ? midOf(span.iOut) : span.out ? x1 : edge;
    return xEnd > x0 ? { r, span, x0, x1, xEnd } : null;
  }).filter(Boolean);
  // the latest CHoCH and BOS lines whose breaking candle is shown (of the M5 card's, also those further back: `early`, at the left edge)
  const marks = (ch.lines ?? []).map((b) => ({ b, span: lineSpan(objs, b, midOf, area) })).filter((m) => m.span);
  // with a view, only what is in the window sets the price scale and gets a word (the rest is clipped away)
  const inView = (x0, x1) => !V || (x1 >= area.x && x0 <= right);
  let hi = -Infinity, lo = Infinity;
  for (const b of list) { if (b.h > hi) hi = b.h; if (b.l < lo) lo = b.l; }
  for (const { r: rg, x0, xEnd } of drawn) if (inView(x0, xEnd)) { hi = Math.max(hi, rg.hi); lo = Math.min(lo, rg.lo); } // a box drawn is whole on the scale
  for (const { b, span } of marks) if (!span.early && inView(span.x0, span.x1)) { hi = Math.max(hi, b.price); lo = Math.min(lo, b.price); } // and a line drawn
  const lvP = LV ? levelPlan(LV, hi, lo) : null; // the key level: on the scale (within LEVEL_CAP_ATR of the candles), else only a tag at the edge
  if (lvP?.scale) { hi = Math.max(hi, LV.price); lo = Math.min(lo, LV.price); }
  if (!(hi > lo)) { hi += 1; lo -= 1; }
  // the M5 card's ADX depths (undefined: the chart as ever): lines under the candles, their names at the top left; room for them, only what is missing
  const AX = ex.adx ? adxPlan(c, ex.adx, { all, i0: all.length - objs.length, midOf, slot, slot0, area, right, strip, line, measure,
    tops: new Set(drawn.filter((d) => d.span.out).map((d) => d.span.out.t)),
    lines: [...(lvP?.scale ? [{ price: LV.price, x0: area.x }] : []), ...marks.filter(({ span }) => !span.early && inView(span.x0, span.x1)).map(({ b, span }) => ({ price: b.price, x0: span.x0 }))] }) : null;
  if (AX) ({ hi, lo } = adxScale(AX, { hi, lo }));
  // with a view, the chart may have a price scale of its own (priceView: stretched or squeezed on the price scale,
  // moved up or down with a finger on the chart): everything on the chart is drawn on it; the top line, the
  // floating line and the lines under the chart stay where they are; what leaves the chart's box is clipped
  const fit = { hi, lo }, own = V ? priceView(V.price, fit) : null;
  if (own) ({ hi, lo } = own);
  if (V) Object.assign(seenView, { fit, price: own });
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  const onChart = (y) => !V || (y >= area.y && y <= area.y + area.h);
  // a break further back whose price is off the chart (or behind the floating line): no arrow at its price, only its word at that edge
  for (const { b, span } of marks) if (span.early) span.far = !(py(b.price) >= tags.y && py(b.price) <= tags.y + tags.h);
  // top right: the time left until the running candle closes; between it and the label: the status badge
  const leftW = Number.isFinite(ch.left) ? text(c, leftText(ch.left), head.x + head.w, hy, ls, COLORS.text, { align: 'right', maxW: Math.max(0, head.w - labelW - ls) }) : 0;
  statusAt(c, ch, head, ls, labelW, leftW, ex.status);
  // with a view, what lies on the candles is clipped to the window (a candle or a box half scrolled off is cut at the edge)
  const clipOn = () => { if (!V) return; c.save(); c.beginPath(); c.rect(area.x, area.y, right - area.x, area.h); c.clip(); };
  const clipOff = () => { if (V) c.restore(); };
  clipOn();
  for (const d of drawn) rangeBack(c, d.r, d.x0, d.x1, d.xEnd, py, line, slot);
  clipOff();
  if (lvP?.scale) { // behind the candles (with a view, clipped to the chart's box: it may be moved off it)
    if (V) { c.save(); c.beginPath(); c.rect(area.x, area.y, area.w, area.h); c.clip(); }
    levelLine(c, LV, py(LV.price), area.x, area.x + area.w, line);
    if (V) c.restore();
  }
  // the lines on the chart (what a word keeps clear of): the ranges', the key level's, the trendlines', the structure's
  const level = (y, x0, x1, b = null) => ({ x0, x1, y0: y, y1: y, b });
  const rules = [
    ...drawn.flatMap(({ r: g, x0, xEnd }) => [g.hi, g.lo, g.poc].map((p) => level(py(p), x0, xEnd))),
    ...(lvP?.scale ? [level(py(LV.price), area.x, area.x + area.w)] : []),
    ...marks.filter(({ span }) => !span.early).map(({ b, span }) => level(py(b.price), span.x0, span.x1, b)),
  ];
  const adx = AX && adxPlace(AX, py, ADX_COLORS);
  clipOn();
  if (adx) adxLines(c, adx, AX); // the depths' lines, behind everything that is drawn on the candles
  const egG = EG ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line } : null;
  if (egG) engulfBack(c, EG, egG); // the engulfing frame, behind the patterns and the candles
  const dbG = DB ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line, left: ch.left } : null;
  if (dbG) doubleBack(c, DB, dbG); // the double top / bottom, behind the trendlines and the candles
  const cpG = CP ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line, left: ch.left } : null;
  if (cpG) patternBack(c, CP, cpG); // the head & shoulders or flag, behind the trendlines and the candles
  const tlG = TL ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line, left: ch.left } : null;
  if (tlG) trendBack(c, TL, tlG); // the micro trendlines, behind the candles
  // the candles: one path and one fill per colour
  const body = Math.max(1, slot * CANDLE_BODY), wick = Math.max(1, Math.max(1, slot * WICK_BODY) / 4);
  const bars = { bull: [], bear: [], na: [] };
  list.forEach((b, i) => {
    const mid = midOf(i0 + i);
    const top = py(Math.max(b.o, b.c)), bot = py(Math.min(b.o, b.c));
    bars[b.c > b.o ? 'bull' : b.c < b.o ? 'bear' : 'na'].push(
      [mid - wick / 2, py(b.h), wick, Math.max(1, py(b.l) - py(b.h))],
      [mid - body / 2, top, body, Math.max(1, bot - top)],
    );
  });
  for (const [tone, rects] of Object.entries(bars)) {
    if (!rects.length) continue;
    c.fillStyle = COLORS[tone];
    c.beginPath();
    for (const [x, y, w, h] of rects) c.rect(x, y, w, h);
    c.fill();
  }
  // over the candles: each range's POC line (its strongest price), the hollow marks of its failed
  // breakouts and the mark on its breakout candle
  const { poc } = rangeLines(line);
  for (const { r: rg, span, x0, xEnd } of drawn) {
    c.fillStyle = COLORS.poc;
    c.fillRect(x0, py(rg.poc) - poc / 2, xEnd - x0, poc);
    for (const f of failedOf(rg)) {
      const k = objs.findIndex((b) => b.t === f.t);
      if (k >= 0) breakoutMark(c, objs[k], midOf(k), f.dir, py, area, line, true);
    }
    if (span.iOut >= 0) breakoutMark(c, objs[span.iOut], midOf(span.iOut), span.out.dir, py, area, line);
  }
  if (tlG) trendFront(c, TL, tlG); // their marks over the candles, under the structure lines and words
  if (dbG) doubleFront(c, DB, dbG); // its marks over the candles, under the structure lines and words
  if (cpG) patternFront(c, CP, cpG); // the head & shoulders' or flag's marks, as the double tops'
  if (adx) adxDots(c, adx, AX, COLORS.bg); // where the depths' sides started and ended
  // the latest BOS and CHoCH lines (E's on top of I's, the lit half on top), then their words (those first)
  for (const { b, span } of marks) structureLine(c, b, span, py, line, COLORS);
  clipOff();
  // (a thin dark rim round the letters: they stay readable where a line or a candle is behind them)
  const rimmed = (cc, str, x, y, size, color, opts = {}) => {
    cc.font = font(size); cc.textAlign = opts.align ?? 'left'; cc.textBaseline = 'middle';
    cc.lineJoin = 'round'; cc.lineWidth = 0.2 * size; cc.strokeStyle = COLORS.bg;
    cc.strokeText?.(str, x, y);
    return text(cc, str, x, y, size, color, opts);
  };
  const taken = AX ? adxNames(c, AX, ADX_COLORS, rimmed) : [];
  const wordArea = gut ? { ...tags, w: tags.w - gut } : tags; // the words stay out of the price column and the floating line
  // (with a view: a word only for a line in the window, centred on its part there)
  const worded = !V ? marks : marks.filter(({ b, span }) => span.early || (inView(span.x0, span.x1) && onChart(py(b.price))))
    .map(({ b, span }) => ({ b, span: { ...span, x0: Math.max(span.x0, area.x), x1: Math.min(span.x1, right) } }));
  const profiles = drawn.filter((d) => d.x1 > d.x0).map((d) => ({ x0: d.x0, x1: Math.min(d.x0 + profileWidth(d.x0, d.xEnd, slot), d.x1), y0: py(d.r.hi), y1: py(d.r.lo) }));
  const boxes = worded.some(({ b }) => b.level) ? list.flatMap((b, i) => { // the candles (and the volume profiles), for the words to keep clear of
    const m = midOf(i0 + i), bx = Math.max(1, slot * CANDLE_BODY) / 2, wx = Math.max(1, slot * WICK_BODY / 4) / 2;
    return [{ x0: m - bx, x1: m + bx, y0: py(Math.max(b.o, b.c)), y1: py(Math.min(b.o, b.c)) }, { x0: m - wx, x1: m + wx, y0: py(b.h), y1: py(b.l) }];
  }).concat(profiles) : [];
  structureWords(c, worded, { py, area: wordArea, line, taken, candles: adx && boxes.length ? boxes.concat(adxBoxes(adx, slot)) : boxes, lines: tlG ? [...rules, ...trendSegments(TL, tlG)] : rules, colors: COLORS, text: boxes.length ? rimmed : text, measure });
  // the price now: a faint thin line across the chart (with a view, only while it is on the scale of the candles shown)
  const priceY = Number.isFinite(ch.price) ? py(ch.price) : NaN;
  const priceLine = Number.isFinite(ch.price) && ch.running && (!V || (priceY >= area.y && priceY <= area.y + area.h));
  if (priceLine) {
    const was = c.globalAlpha, { price } = rangeLines(line);
    c.globalAlpha = was * 0.35;
    c.fillStyle = COLORS.text;
    c.fillRect(area.x, py(ch.price) - price / 2, area.w, price);
    c.globalAlpha = was;
  }
  // (on the chart's own price scale, the level's line off the chart: its tag at that edge, as for a level beyond
  // the scale, not its price at the edge as if it were there)
  const lvAt = lvP?.scale && own && !onChart(py(LV.price)) ? { ...lvP, scale: false, side: py(LV.price) < area.y ? 1 : -1 } : lvP;
  const lvBand = LV ? levelColumn(c, LV, lvAt, { py, area: tags, gut, line }) : null;
  // the dashboard's price scale: round numbers in the column, clear of the key level's texts and the floating line
  // (hi and lo: the prices at the box's top and bottom)
  if (V) priceScale(c, { py, pxPer: area.h / (hi - lo), hi, lo, area: tags, gut, line, band: lvBand, priceY: priceLine ? priceY : null });
  // the floating line at the bottom of the chart, over everything on it (it takes no room of its own: what
  // lies behind it is drawn whole and shows between its texts): the key level's reading at its left, the
  // market's volatility at its right
  const fy = r.y + r.h - strip / 2;
  if (LV) levelStrip(c, LV, r.x, fy, line, r.w * 0.5);
  if (ex.vol !== undefined) volLine(c, ex.vol, r.x + r.w, fy, 0.38 * line, r.w * 0.9);
  return seenView;
}

/**
 * The candles' bodies: this share of their slot, so the gap between two candles is 0.034 of a slot (a tenth of
 * the 0.34 it was: the candles stand close together). Their wicks as thin as ever: a quarter of the body they
 * had (WICK_BODY of the slot).
 */
export const CANDLE_BODY = 0.966;
const WICK_BODY = 0.66;
/** A view's narrowest candle slot (picture px) and how many times the default slot it may be at the most. */
export const VIEW_MIN_SLOT = 2;
export const VIEW_MAX_ZOOM = 5;
/** The dashboard's own price scale: its span at most this many times the span that fits the candles, at least its this-th part. */
export const VIEW_MAX_STRETCH = 10;
/** The dashboard's own price scale moved up or down: this share of its span (of the candles' span, when that is less) still shows the candles. */
export const VIEW_KEEP = 0.2;

/**
 * The prices at the top and the bottom of the dashboard's chart on its own price scale (price: { hi, lo }; once
 * the scale is stretched or squeezed, or the chart moved up or down, the chart keeps them while it scrolls), kept
 * within their limits for the prices of what is in the window (fit: { hi, lo }, the scale that fits them): the
 * span at most VIEW_MAX_STRETCH times the fitted one and at least its VIEW_MAX_STRETCH-th part (around its middle),
 * moved up or down at most until VIEW_KEEP of the smaller of the two spans is left where they overlap (the
 * candles are never lost). Unchanged within the limits. null for none (a missing or bad price: the scale fits).
 */
export function priceView(price, fit) {
  if (!price || !(Number.isFinite(price.hi) && Number.isFinite(price.lo) && price.hi > price.lo)) return null;
  if (!fit || !(Number.isFinite(fit.hi) && Number.isFinite(fit.lo) && fit.hi > fit.lo)) return { hi: price.hi, lo: price.lo };
  const F = fit.hi - fit.lo, want = price.hi - price.lo;
  const span = Math.min(F * VIEW_MAX_STRETCH, Math.max(F / VIEW_MAX_STRETCH, want));
  const q = VIEW_KEEP * Math.min(F, span), mid0 = (price.hi + price.lo) / 2;
  const mid = Math.min(fit.hi - q + span / 2, Math.max(fit.lo + q - span / 2, mid0));
  if (span === want && mid === mid0) return { hi: price.hi, lo: price.lo };
  return { hi: mid + span / 2, lo: mid - span / 2 };
}

/**
 * A scrolled and zoomed chart's view (the dashboard's chart; the floating window has none) resolved for n
 * candles on a span `width` px wide whose default slot is slot0: { slot (px per candle), offset (how many
 * candles the newest one is moved right, past the right edge: 0 = the newest at the edge, as without a view;
 * fractional), minSlot, maxSlot, maxOffset, price (the chart's own price scale, { hi, lo }: the prices at its
 * top and bottom; null: the scale fits what is in the window, as without a view; priceView keeps it within its
 * limits as the chart is drawn) }. view: { slot, offset, price }, any missing for the default. Zoomed out at
 * most until all the candles fill the span (never below VIEW_MIN_SLOT, never in from the default for that), in
 * at most VIEW_MAX_ZOOM times the default; scrolled back at most until the oldest candle is at the left edge,
 * forward at most to the newest at the right edge.
 */
export function chartView(view, n, width, slot0) {
  const minSlot = Math.max(VIEW_MIN_SLOT, Math.min(slot0, width / Math.max(1, n)));
  const maxSlot = Math.max(minSlot, slot0 * VIEW_MAX_ZOOM);
  const want = Number.isFinite(view?.slot) && view.slot > 0 ? view.slot : slot0;
  const slot = Math.min(maxSlot, Math.max(minSlot, want));
  const maxOffset = Math.max(0, n - width / slot);
  const offset = Math.min(maxOffset, Math.max(0, Number.isFinite(view?.offset) ? view.offset : 0));
  return { slot, offset, minSlot, maxSlot, maxOffset, price: priceView(view?.price, null) };
}

/*
 * The key level (src/analyzers/levels.js): ONE horizontal line across the chart, behind the candles,
 * its price and role in a narrow column at the right, the rest on the floating line at the chart's bottom.
 *  - The line is violet and dashed (a dash pattern and a width per state, so it is told from the
 *    blue range lines, the amber POC and the green / red structure lines without the colour: with
 *    some kinds of colour vision violet and blue look alike). Behind the candles: it never hides one.
 *  - The column (LEVEL_GUTTER of the chart's width, at the right, kept while the engine runs so
 *    the candles do not change width when a level comes and goes) holds the price and the role with
 *    its three importance dots, on the side of the line away from the price now, above the floating
 *    line. No candle, price line, range, structure line or word or top line is ever there.
 *  - The floating line's free left side holds the names it is made of, the importance, the state and the
 *    distance in ATR; shortened (the distance first, then the names), never smaller than 0.3 line.
 *  - The level is on the price scale when it is within the candles or LEVEL_CAP_ATR of them; farther
 *    out only a tag at the top (or bottom) of the column with an arrow and its distance in ATR,
 *    so one far level never flattens the candles.
 */
export const LEVEL_COLORS = Object.freeze({ line: '#b48cff', ink: '#f3edff', dim: '#8d7bb8' });
/** The price column's share of the chart's width. */
export const LEVEL_GUTTER = 0.135;
/** A level this far (ATR) beyond the candles still widens the price scale to its true place; farther it gets only a tag. */
export const LEVEL_CAP_ATR = 1;
/** The line per state: width (in lines), dash pattern (at 79 px a line), opacity. */
const LEVEL_STYLE = Object.freeze({
  FRESH: { w: 0.030, dash: [14, 9], a: 0.85 }, TESTED: { w: 0.030, dash: [14, 9], a: 0.85 }, APPROACH: { w: 0.032, dash: [14, 9], a: 0.95 },
  TESTING: { w: 0.048, dash: [16, 6], a: 1 }, REJECT: { w: 0.048, dash: [16, 6], a: 1 }, SWEPT: { w: 0.040, dash: [14, 5, 3, 5], a: 1 },
  RETEST: { w: 0.040, dash: [16, 6], a: 1 }, BROKEN: { w: 0.030, dash: [3, 8], a: 0.6 },
});

/** The picture's key level from the engine's value ({ price, role, tags, str, st, dev, d, a }), or null when it is not whole. */
export function levelOf(m) {
  if (!m || typeof m !== 'object') return null;
  const tags = Array.isArray(m.tags) ? m.tags.filter((t) => typeof t === 'string' && t).slice(0, 3) : [];
  const ok = Number.isFinite(m.price) && m.price > 0 && Number.isFinite(m.a) && m.a > 0 && Number.isFinite(m.d)
    && LEVEL_ROLES.includes(m.role) && LEVEL_STATES.includes(m.st) && tags.length > 0 && Number.isInteger(m.str) && m.str >= 1 && m.str <= 3;
  return ok ? { price: m.price, role: m.role, tags, str: m.str, st: m.st, dev: m.dev === true, d: m.d, a: m.a } : null;
}

const levelPrice = (p) => Math.round(p).toLocaleString('en-US');
/** Where a level is against the candles' price span: on the scale, or (farther than LEVEL_CAP_ATR beyond) only a tag; side +1 above, −1 below. */
function levelPlan(lv, hi, lo) {
  const side = lv.price > hi ? 1 : lv.price < lo ? -1 : 0;
  const out = side > 0 ? (lv.price - hi) / lv.a : side < 0 ? (lo - lv.price) / lv.a : 0;
  return { side, out, scale: side === 0 || out <= LEVEL_CAP_ATR };
}

/** The level's line across x0 .. x1 at y. */
function levelLine(c, lv, y, x0, x1, line) {
  const S = LEVEL_STYLE[lv.st] ?? LEVEL_STYLE.FRESH, u = line / 79;
  c.save();
  c.setLineDash(S.dash.map((d) => d * u));
  c.lineCap = 'butt';
  c.lineWidth = Math.max(1.5, S.w * line);
  c.strokeStyle = alpha(lv.st === 'BROKEN' ? LEVEL_COLORS.dim : LEVEL_COLORS.line, S.a);
  c.beginPath();
  c.moveTo(x0, y);
  c.lineTo(x1, y);
  c.stroke();
  c.restore();
}

/** Three importance dots of text size s from x (cy: their middle), n of them filled; the width is 1.38 s. */
function levelDots(c, x, cy, s, n) {
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(x + (0.23 + 0.46 * i) * s, cy, 0.15 * s, 0, TAU);
    if (i < n) { c.fillStyle = LEVEL_COLORS.line; c.fill(); } else { c.strokeStyle = LEVEL_COLORS.dim; c.lineWidth = Math.max(1.2, 0.07 * s); c.stroke(); }
  }
}

/** A small triangle (pointing up or down) of height s centred on (x, y). */
function levelArrow(c, x, y, s, up) {
  c.beginPath();
  c.moveTo(x, y + (up ? -s / 2 : s / 2));
  c.lineTo(x + 0.62 * s, y + (up ? s / 2 : -s / 2));
  c.lineTo(x - 0.62 * s, y + (up ? s / 2 : -s / 2));
  c.closePath();
  c.fillStyle = LEVEL_COLORS.line;
  c.fill();
}

/**
 * The column: the price over / under the line and the role with its dots (right-aligned at xr, inside
 * gw), or, for a level off the scale, the tag at the edge. Every text is at least 0.3 line: what does
 * not fit at that size is left out (the arrow, then "ATR" after the distance) or moves to a row of its own.
 * Returns the band its texts (and the level's line) take in the column: { y0, y1 } (the price scale keeps out of it).
 */
function levelColumn(c, lv, P, { py, area, gut, line }) {
  const fs = 0.34 * line, fmin = 0.3 * line, gw = gut - 8, xr = area.x + area.w - 3;
  const word = levelPrice(lv.price), ww = measure(c, word, 1) || 1;
  const s1 = Math.min(1.12 * fs, (0.98 * gw) / ww), s2 = Math.min(s1, Math.max(0.8 * s1, fmin));
  /** The role (and its tail or the dots) in one row at y: its width at s2, and the size it is drawn in (never shrunk below fmin: null when it does not fit). */
  const fit = (str, tail) => {
    const rw = measure(c, str, s2), dw = tail ? measure(c, tail, s2) : 1.38 * s2, gap = 0.3 * s2;
    const k = Math.min(1, gw / (rw + gap + dw));
    return k * s2 >= fmin - 1e-6 ? { k, rw, dw, gap } : null;
  };
  const role = (y, tail) => {
    const f = fit(lv.role, tail);
    if (!f) { // the column is too narrow even for the role and the dots at 0.3 line: the role alone, as big as the column lets it
      text(c, lv.role, xr, y, s2, LEVEL_COLORS.line, { align: 'right', maxW: gw });
      return;
    }
    text(c, lv.role, xr - (f.rw + f.gap + f.dw) * f.k, y, s2 * f.k, LEVEL_COLORS.line);
    if (tail) text(c, tail, xr, y, s2 * f.k, LEVEL_COLORS.line, { align: 'right' });
    else levelDots(c, xr - f.dw * f.k, y, s2 * f.k, lv.str);
  };
  if (P.scale) {
    const dir = lv.role === 'RES' || lv.role === 'BSL' ? -1 : 1; // away from the price now
    const cy = Math.min(Math.max(py(lv.price), area.y + 2.3 * s1), area.y + area.h - 2.3 * s1);
    text(c, word, xr, cy + dir * 0.85 * s1, s1, LEVEL_COLORS.ink, { align: 'right', maxW: gw });
    role(cy + dir * 1.95 * s1);
    const ys = [py(lv.price), cy + dir * 0.35 * s1, cy + dir * 2.45 * s1];
    return { y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  // off the scale: a tag at the top (or the bottom) edge: the price (with an arrow if it fits at 0.3 line), then
  // the role with the distance in ATR; when they do not fit side by side, the role with its dots and the distance each in a row
  const up = P.side > 0, sign = up ? '+' : '−', dist = Math.abs(lv.d).toFixed(1);
  const tail = [`${sign}${dist}ATR`, `${sign}${dist}`].find((t) => fit(lv.role, t));
  const rows = tail ? 2 : 3, row = (i) => (up ? area.y + (1.1 + 1.15 * i) * s1 : area.y + area.h - (1.1 + 1.15 * (rows - 1 - i)) * s1);
  const arrow = (0.98 * (gw - 1.2 * s1)) / ww >= fmin; // room for the arrow beside the price at 0.3 line or more
  if (arrow) levelArrow(c, area.x + area.w - gut + 5 + 0.45 * s1, row(0), 0.8 * s1, up);
  text(c, word, xr, row(0), arrow ? Math.min(s1, (0.98 * (gw - 1.2 * s1)) / ww) : s1, LEVEL_COLORS.ink, { align: 'right' });
  if (tail) role(row(1), tail);
  else {
    role(row(1));
    const size = (t) => Math.min(s2, (0.98 * gw) / (measure(c, t, 1) || 1));
    const t3 = [`${sign}${dist} ATR`, `${sign}${dist}`].find((t) => size(t) >= fmin - 1e-6) ?? `${sign}${dist}`;
    text(c, t3, xr, row(2), size(t3), LEVEL_COLORS.line, { align: 'right' });
  }
  const ys = [row(0) - 0.5 * s1, row(rows - 1) + 0.5 * s1];
  return { y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** The price scale's steps: a round number is one of these times a power of ten. */
export const SCALE_STEPS = Object.freeze([1, 2, 2.5, 5]);
/** The price scale's labels: their size (in lines; the least text size of the picture) and their least distance apart (in sizes). */
export const SCALE_SIZE = 0.3, SCALE_GAP = 4;

/**
 * The price scale's step: the least round number (SCALE_STEPS times a power of ten) whose labels lie at
 * least `gap` px apart at `pxPer` px a price unit; null when there is no scale.
 */
export function scaleStep(pxPer, gap) {
  const raw = gap / pxPer;
  if (!(raw > 0) || !Number.isFinite(raw)) return null;
  for (let p = 10 ** Math.floor(Math.log10(raw)); ; p *= 10) {
    for (const k of SCALE_STEPS) if (k * p >= raw * (1 - 1e-9)) return k * p;
  }
}

/**
 * The dashboard's price column: as wide as its widest price needs at the price scale's size (the least text size
 * of the picture: the key level's price there is drawn at it too, the floating window's column holds it larger),
 * never wider than the floating window's column. The widest price: the highest of the candles, the price now and
 * the key level, its digits measured as zeros (the column keeps its width while the price moves, so the candles
 * do not shift; a label wider still, on the chart's own scale far up, is drawn a little smaller).
 */
function scaleGutter(c, ch, LV, line, w) {
  const most = Math.round(LEVEL_GUTTER * w);
  let top = -Infinity;
  for (const p of [LV?.price, ch.price]) if (Number.isFinite(p)) top = Math.max(top, p);
  for (const b of ch.candles ?? []) if (Number.isFinite(b?.h)) top = Math.max(top, b.h);
  if (!Number.isFinite(top)) return most;
  const word = levelPrice(top).replace(/\d/g, '0');
  return Math.min(most, Math.ceil(measure(c, word, SCALE_SIZE * line) / 0.98) + 8);
}

/** The decimals a step's labels need (0 for BTC: its steps are whole dollars or more). */
function scaleDecimals(step) {
  for (let d = 0; d < 8; d++) if (Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) < 1e-6) return d;
  return 8;
}

/**
 * The dashboard's price scale in the column right of the candles: a label at every multiple of a round step
 * (scaleStep) between lo and hi, right-aligned as the key level's texts, in the muted grey, at its price's
 * height. Only labels wholly inside the area (above the floating line), clear of the key level's band and of the
 * price line (priceY, as a trading chart hides the labels by the price now).
 */
function priceScale(c, { py, pxPer, hi, lo, area, gut, line, band, priceY }) {
  const size = SCALE_SIZE * line, step = scaleStep(pxPer, SCALE_GAP * size);
  if (!step || !(gut > 8)) return;
  const d = scaleDecimals(step), xr = area.x + area.w - 3, half = 0.5 * size, clear = 0.3 * size;
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * step; k++) {
    const p = k * step, y = py(p);
    if (y - half < area.y || y + half > area.y + area.h) continue;
    if (band && y + half > band.y0 - clear && y - half < band.y1 + clear) continue;
    if (priceY != null && Math.abs(y - priceY) < half + clear) continue; // the price line would cross it
    text(c, p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), xr, y, size, COLORS.muted, { align: 'right', maxW: gut - 8 });
  }
}

/** The floating line's reading at its left: the names, the dots, the state and the distance, shortened to maxW (never below 0.3 line). */
function levelStrip(c, lv, x, y, line, maxW) {
  const fs = 0.38 * line, gap = 0.6 * fs, floor = (0.3 * line) / fs;
  const state = lv.st === 'REJECT' && lv.dev ? 'REJECT?' : lv.st;
  const dist = `${Math.abs(lv.d).toFixed(1)} ATR`;
  const stateColor = lv.st === 'BROKEN' ? LEVEL_COLORS.dim : LEVEL_COLORS.line;
  for (const [names, far] of [[lv.tags, true], [lv.tags, false], [lv.tags.slice(0, 2), false], [lv.tags.slice(0, 1), false]]) {
    const parts = [{ s: names.join('·'), col: LEVEL_COLORS.dim }, { dots: true }, { s: state, col: stateColor }, ...(far ? [{ s: dist, col: COLORS.muted }] : [])];
    const ws = parts.map((p) => (p.dots ? 1.38 * fs : measure(c, p.s, fs)));
    const total = ws.reduce((a, b) => a + b, 0) + gap * (parts.length - 1), k = Math.min(1, maxW / total);
    if (k < floor) continue;
    let px = x;
    parts.forEach((p, i) => {
      if (p.dots) levelDots(c, px, y, fs * k, lv.str);
      else text(c, p.s, px, y, fs * k, p.col);
      px += (ws[i] + gap) * k;
    });
    return;
  }
}

/** The trend-strength row's timeframes, in order (src/data/trendFeed.js). */
export const TREND_ROW = Object.freeze(['M1', 'M5', 'M15']);
/** A depth or a reading whose bullish − bearish is this many points or more leans that way (src/analyzers/trend.js). */
export { TREND_LEAN };
/**
 * The trend-strength row's own colours: bullish teal and bearish coral (told apart with every kind
 * of colour vision, unlike green / red; ▲ / ▼ say it too), slate for no side, amber for a reversal
 * starting. Numbers in the text ink, the labels quiet: a colour always means a side.
 */
export const TREND_COLORS = Object.freeze({
  bull: '#12b5a0', bear: '#ff5c5c', na: '#8a93a6', warn: '#f5b83d', text: '#f2f5fa', label: '#7f8aa3',
});
const DEPTHS = ['micro', 'middle', 'main'];

/**
 * The trend-strength row of the engine's value ({ M1, M5, M15 }, each { micro, middle, main } of
 * { bull, bear, agree } or null; src/analyzers/trend.js): per timeframe its three depths (tiles:
 * { bull, bear } whole 0–99, with agree 0–1 when known, or null) and its reading (trendReading:
 * { bull, bear, net, dir, state, lean, weight }, or null with fewer than two depths known); up /
 * down: how many timeframes lean bullish / bearish, known: how many have a reading, aligned: all
 * three have one and lean the same way.
 */
export function trendOf(value) {
  const pct = (x) => (Number.isInteger(x) && x >= 0 && x <= 99 ? x : null);
  const tile = (d) => {
    if (!(d && pct(d.bull) != null && pct(d.bear) != null)) return null;
    const t = { bull: d.bull, bear: d.bear };
    if (Number.isFinite(d.agree) && d.agree >= 0 && d.agree <= 1) t.agree = d.agree;
    return t;
  };
  const tfs = TREND_ROW.map((id) => {
    const tiles = DEPTHS.map((k) => tile(value?.[id]?.[k]));
    return { id, tiles, reading: trendReading({ micro: tiles[0], middle: tiles[1], main: tiles[2] }) };
  });
  const read = tfs.map((t) => t.reading).filter(Boolean);
  const up = read.filter((x) => x.dir > 0).length, down = read.filter((x) => x.dir < 0).length;
  return { tfs, up, down, known: read.length, aligned: read.length === TREND_ROW.length && (up === read.length || down === read.length) };
}

/** A rounded rectangle's path. */
function roundRect(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** The side's colour: bullish, bearish, none. */
const sideColor = (dir) => TREND_COLORS[dir > 0 ? 'bull' : dir < 0 ? 'bear' : 'na'];

/** A solid ▲ (up) or ▼ of height s centred on (x, y). */
function triangle(c, x, y, s, up, color) {
  const w = 0.62 * s;
  c.beginPath();
  if (up) { c.moveTo(x, y - s / 2); c.lineTo(x + w, y + s / 2); c.lineTo(x - w, y + s / 2); }
  else { c.moveTo(x, y + s / 2); c.lineTo(x + w, y - s / 2); c.lineTo(x - w, y - s / 2); }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

/**
 * A reading centred on (cx, y): ▲ / ▼ in its side's colour and |net| in the text ink ("▲ 52");
 * sideways: "≈" and the number, both slate ("≈ 08"); unknown: "––".
 */
function readingText(c, rd, cx, y, size) {
  const T = TREND_COLORS;
  if (!rd) { text(c, '––', cx, y, size, T.na, { align: 'center' }); return; }
  const n = String(Math.abs(rd.net)).padStart(2, '0');
  const aw = 0.75 * size, gap = 0.18 * size, x0 = cx - (aw + gap + measure(c, n, size)) / 2;
  if (rd.dir) triangle(c, x0 + aw / 2, y, 0.62 * size, rd.dir > 0, sideColor(rd.dir));
  else text(c, '≈', x0 + aw / 2, y, size, T.na, { align: 'center', maxW: aw });
  text(c, n, x0 + aw + gap, y, size, rd.dir ? T.text : T.na);
}

/**
 * The side of each depth of a timeframe as its card shows it (trendOf's entry): +1 bullish, −1 bearish, 0 no side,
 * null unknown. The card's bars are coloured from it; the chart's lines (src/ui/adxDraw.js) are the same reading.
 */
export function depthSides(tf) {
  return Object.fromEntries(DEPTHS.map((d, i) => [d, tf.tiles[i] ? tf.reading?.lean?.[d] ?? 0 : null]));
}
/** A known depth's colour: its side's; no side: slate. */
const depthColor = (side) => (side ? sideColor(side) : alpha(TREND_COLORS.na, 0.6));
/** The colours of the depths on the chart: the card's own. */
const ADX_COLORS = Object.freeze({ ...TREND_COLORS, bg: COLORS.bg });

/**
 * Micro · Middle · Main as three short bars centred on (cx, y), longer the more weight the depth
 * has, each in its own side's colour (slate: no side; an outline: unknown). u: the row's height × k.
 */
function depthBars(c, tf, cx, y, u, h) {
  const T = TREND_COLORS, len = [0.2, 0.3, 0.42].map((f) => f * u), gap = 0.07 * u, th = 0.13 * h;
  let x = cx - (len[0] + len[1] + len[2] + 2 * gap) / 2;
  const sides = depthSides(tf);
  DEPTHS.forEach((d, i) => {
    roundRect(c, x, y - th / 2, len[i], th, th / 2);
    if (sides[d] == null) {
      c.strokeStyle = alpha(T.na, 0.7); c.lineWidth = Math.max(1, 0.02 * h); c.stroke();
    } else {
      c.fillStyle = depthColor(sides[d]); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = Math.max(1, 0.02 * h); c.stroke(); // stays apart from a chip of its colour
    }
    x += len[i] + gap;
  });
}

/** The trend-strength line's height and its chips' width, × a line's height: snug around the reading and its three bars. */
export const TREND_H = 0.84;
const TREND_CHIP = 1.45;

/**
 * The trend-strength row in box r, TREND_H of a line high (trendOf): per timeframe its label and
 * one chip, the reading over three depth bars; the chip tinted by the reading's side, the deeper the
 * stronger (slate: sideways), an amber edge when a reversal may be starting (Micro and Middle both
 * against Main), a dashed edge and "––" when unknown. At the end how many timeframes lean bullish ▲
 * and bearish ▼, on a filled pill when all three lean the same way. Its texts at the sizes of a full
 * line (`line` high); shrunk together to fit, as the E / I line.
 */
function trendRow(c, t, r, line = r.h) {
  const T = TREND_COLORS, h = line;
  const lab0 = 0.32 * h, num0 = 0.42 * h, bad0 = 0.4 * h;
  const lw = measure(c, 'M15', lab0) + 0.14 * h, chip = TREND_CHIP * h, gap = 0.24 * h;
  const badge = [[String(t.up), t.up || t.aligned ? T.text : T.label], ['▲', T.bull], ['  ', T.text], [String(t.down), t.down || t.aligned ? T.text : T.label], ['▼', T.bear]];
  const bw = badge.reduce((a, [s]) => a + measure(c, s, bad0), 0), pad = 0.25 * bad0;
  const total = 3 * (lw + chip) + 3 * gap + 2 * pad + bw;
  const k = Math.min(1, r.w / total);
  const mid = r.y + r.h / 2, cy = r.y + 0.04 * h, ch = r.h - 0.08 * h, rad = 0.2 * h;
  let x = r.x + (r.w - total * k) / 2;
  for (const tf of t.tfs) {
    text(c, tf.id, x, mid, lab0 * k, T.label, { maxW: lw * k });
    x += lw * k;
    const w = chip * k, rd = tf.reading;
    roundRect(c, x, cy, w, ch, rad);
    if (rd) {
      c.fillStyle = alpha(sideColor(rd.dir), rd.dir ? 0.16 + 0.5 * Math.min(1, Math.abs(rd.net) / 80) : 0.14);
      c.fill();
    } else {
      c.setLineDash?.([0.06 * h, 0.05 * h]);
      c.strokeStyle = alpha(T.na, 0.6); c.lineWidth = Math.max(1, 0.025 * h); c.stroke();
      c.setLineDash?.([]);
    }
    if (rd?.state === 'reversal') {
      roundRect(c, x, cy, w, ch, rad);
      c.strokeStyle = T.warn; c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke();
    }
    readingText(c, rd, x + w / 2, mid - 0.12 * h, num0 * k);
    depthBars(c, tf, x + w / 2, mid + 0.21 * h, h * k, h);
    x += w + gap * k;
  }
  if (t.aligned) {
    roundRect(c, x, cy, (bw + 2 * pad) * k, ch, rad);
    c.fillStyle = alpha(T[t.up ? 'bull' : 'bear'], 0.32);
    c.fill();
  }
  x += pad * k;
  for (const [str, col] of badge) x += text(c, str, x, mid, bad0 * k, col);
}

/* ---------- the RSI engine (src/analyzers/rsi.js) ---------- */

/** The RSI lines' colours: green / red a side (as the E / I line), amber a side running out, slate none; labels quiet. */
export const RSI_COLORS = Object.freeze({
  bull: COLORS.bull, bear: COLORS.bear, warn: COLORS.poc, na: COLORS.na, text: COLORS.text, muted: COLORS.muted,
  label: TREND_COLORS.label, info: COLORS.info, dim: 'rgba(255,255,255,0.16)',
});
const rsiSide = (d) => RSI_COLORS[d > 0 ? 'bull' : d < 0 ? 'bear' : 'na'];
/** The timeframes, left to right, as on the lines below. */
export const RSI_ROW = Object.freeze(['M1', 'M5', 'M15']);
const who = (s) => (s > 0 ? 'BUYERS' : 'SELLERS');
/** The M5 state's words and colour (side: the side it is about). */
export const RSI_STATES = Object.freeze({
  strong: { word: (s) => `STRONG ${who(s)}`, color: (s) => rsiSide(s) },
  lead: { word: (s) => `${who(s)} LEAD`, color: (s) => rsiSide(s) },
  weakening: { word: (s) => `${who(s)} WEAKENING`, color: () => RSI_COLORS.warn },
  early: { word: (s) => `${who(s)} EARLY EXH`, color: () => RSI_COLORS.warn },
  exhausted: { word: (s) => `${who(s)} EXHAUSTED`, color: () => RSI_COLORS.warn },
  pullback: { word: (s) => `${who(s)} PULLBACK`, color: (s) => rsiSide(s) },
  recovering: { word: (s) => `${who(s)} RECOVERING`, color: (s) => rsiSide(s) },
  resumed: { word: (s) => `${who(s)} RESUMED`, color: () => RSI_COLORS.na },
  mixed: { word: () => 'MIXED MOMENTUM', color: () => RSI_COLORS.na },
});
/** A stage's word and how many of the three dots are lit. */
export const RSI_STAGES = Object.freeze({
  dev: ['DEVELOPING', 1], str: ['STRENGTHENING', 2], pend: ['PENDING', 2], conf: ['CONFIRMED', 3], weak: ['FADING', 2],
  void: ['INVALIDATED', 0], trend: ['TREND', 0], watch: ['WATCH', 0], none: ['NO SIDE', 0],
});
const SIDED = new Set(['strong', 'lead', 'weakening', 'early', 'exhausted', 'pullback', 'recovering', 'resumed']);
const DIV_STAGES = new Set(['dev', 'pend', 'conf', 'weak', 'void']);
const TIMINGS = new Set(['ready', 'wait', 'late']), CONTEXTS = new Set(['with', 'neutral', 'against']);

/**
 * How much taller a picture of base height `base` is made for `lines` engine lines (RSI, volume)
 * above the trend line, so its chart keeps its height: a line each, one gap less (the engines'
 * lines touch each other and the line under them, so the first one takes the place of a gap).
 */
export function engineExtra(width, base, lines = 1) {
  const n = Math.max(0, Math.floor(lines) || 0);
  if (!n) return 0;
  const { line, gap } = lineOf(width, base);
  return n * line - gap;
}

/** How much taller a picture is made for the RSI engine's line alone (engineExtra of one line). */
export function rsiExtra(width, base) {
  return engineExtra(width, base, 1);
}

/**
 * The RSI engine's value as it can be drawn (src/analyzers/rsi.js rsiModel), anything else unknown:
 * { M1, M5, M15 } each { r: [RSI 3, 7, 14] 0–99, slope: [−2..2] ×3, zone: [−1..1] ×3, side, div:
 * { kind 'R' | 'H', dir, layers, stage } or null, sto: { dir, extreme } or null } or null, and m5:
 * { state, side, stage, bounce: { type, dir, stage } or null, fuel 0–99 or null, timing, context } or null.
 */
export function rsiOf(x) {
  const dir = (v) => (v === 1 || v === -1 ? v : 0);
  const three = (a, lim) => (Array.isArray(a) && a.length === 3 ? a.map((v) => (Number.isInteger(v) ? Math.max(-lim, Math.min(lim, v)) : 0)) : [0, 0, 0]);
  const tf = (t) => {
    if (!(t && Array.isArray(t.r) && t.r.length === 3 && t.r.every(Number.isFinite))) return null;
    const d = t.div;
    const div = d && (d.kind === 'R' || d.kind === 'H') && dir(d.dir) && DIV_STAGES.has(d.stage)
      ? { kind: d.kind, dir: d.dir, layers: (Array.isArray(d.layers) ? d.layers : []).filter((n) => n === 3 || n === 7 || n === 14), stage: d.stage } : null;
    return {
      r: t.r.map((v) => Math.max(0, Math.min(99, Math.round(v)))), slope: three(t.slope, 2), zone: three(t.zone, 1), side: dir(t.side), div,
      sto: t.sto ? { dir: dir(t.sto.dir), extreme: t.sto.extreme === true } : null,
    };
  };
  const m = x?.m5;
  let m5 = null;
  if (m && RSI_STATES[m.state] && RSI_STAGES[m.stage] && (!SIDED.has(m.state) || dir(m.side))) {
    const b = m.bounce;
    m5 = {
      state: m.state, side: SIDED.has(m.state) ? m.side : 0, stage: m.stage,
      bounce: b && (b.type === 'exh' || b.type === 'pb') && dir(b.dir) && RSI_STAGES[b.stage] ? { type: b.type, dir: b.dir, stage: b.stage } : null,
      fuel: Number.isInteger(m.fuel) && m.fuel >= 0 && m.fuel <= 99 ? m.fuel : null,
      timing: TIMINGS.has(m.timing) ? m.timing : null, context: CONTEXTS.has(m.context) ? m.context : null,
    };
  }
  return { M1: tf(x?.M1), M5: tf(x?.M5), M15: tf(x?.M15), m5 };
}

/** A dot of radius rad at (x, y): filled, or a ring. */
function dot(c, x, y, rad, color, hollow = false) {
  c.beginPath();
  c.arc(x, y, rad, 0, TAU);
  if (hollow) { c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.35 * rad); c.stroke(); } else { c.fillStyle = color; c.fill(); }
}

/** A dashed outline (or a solid one where the canvas has no dashes) of the current path. */
function dashed(c, s, color) {
  c.setLineDash?.([0.16 * s, 0.11 * s]);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, 0.06 * s);
  c.stroke();
  c.setLineDash?.([]);
}

/** Exhaustion bounce: a U-turn of size s from x (down then up for dir > 0, up then down for dir < 0). */
function uturn(c, x, y, s, dir, color) {
  const w = 0.7 * s, h = 0.8 * s, rad = w / 2, top = y - h / 2, bot = y + h / 2, a = 0.22 * s;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, 0.12 * s);
  c.beginPath();
  if (dir > 0) { c.moveTo(x, top); c.arc(x + rad, bot - rad, rad, Math.PI, 0, true); c.lineTo(x + w, top + 0.1 * s); }
  else { c.moveTo(x, bot); c.arc(x + rad, top + rad, rad, Math.PI, 2 * Math.PI, false); c.lineTo(x + w, bot - 0.1 * s); }
  c.stroke();
  const hy = dir > 0 ? top : bot;
  c.beginPath();
  c.moveTo(x + w - a, hy + dir * a); c.lineTo(x + w, hy); c.lineTo(x + w + a, hy + dir * a);
  c.stroke();
}

/** Pullback bounce: a step of size s from x (a small dip, then on the way of dir). */
function stepArrow(c, x, y, s, dir, color) {
  const w = 0.95 * s, h = 0.7 * s, y0 = y + (dir * h) / 2, y1 = y - (dir * h) / 2, a = 0.26 * s;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, 0.12 * s);
  c.beginPath();
  c.moveTo(x, y0 - dir * 0.15 * s); c.lineTo(x + 0.3 * w, y0 - dir * 0.45 * s); c.lineTo(x + 0.5 * w, y0 - dir * 0.25 * s); c.lineTo(x + w, y1);
  c.stroke();
  c.beginPath();
  c.moveTo(x + w - a, y1); c.lineTo(x + w, y1); c.lineTo(x + w, y1 + dir * a);
  c.stroke();
}

/**
 * The RSI line's sizes, × the line's height: the same as the trend line's (its labels 0.32, its
 * numbers 0.42), nothing smaller than 0.3, so the RSI reads as easily as the lines under it.
 */
const RSI_SIZE = Object.freeze({ label: 0.32, num: 0.4, word: 0.4, small: 0.3 });
/** The three stage dots' width at line height h (radius 0.07 h, 0.16 h apart). */
const dotsW = (h) => 2 * 0.16 * h + 2 * 0.07 * h;

/**
 * Widths at line height h, unshrunk: one timeframe (its label and its chip of three numbers) and
 * the M5 reading's chip, as wide as its longest words (so the line does not move when they change).
 */
function rsiWidths(c, h) {
  const lw = measure(c, 'M15', RSI_SIZE.label * h) + 0.14 * h;
  const nw = measure(c, '00', RSI_SIZE.num * h);
  const chip = 2 * 0.14 * h + 3 * nw + 2 * 0.2 * h;
  const words = Object.values(RSI_STATES).flatMap((S) => [S.word(1), S.word(-1)]).concat('RSI UNKNOWN');
  const top = Math.max(...words.map((w) => measure(c, w, RSI_SIZE.word * h)));
  const stages = Object.values(RSI_STAGES).map(([w]) => w).concat('NO DATA');
  const low = measure(c, 'M5', RSI_SIZE.small * h) + 0.24 * h + dotsW(h) + Math.max(...stages.map((w) => measure(c, w, RSI_SIZE.small * h)));
  return { lw, nw, chip, tf: lw + chip, state: 0.78 * h + Math.max(top, low) + 0.2 * h, gap: 0.24 * h };
}

/**
 * One timeframe from x in line r, shrunk by k: its label, then a chip (as the trend line's) with
 * RSI 3 · 7 · 14 (amber at its own zone) over each one's slope (solid ▲ / ▼ fast, hollow slow, a
 * bar flat). The chip is tinted by RSI 14's side, deeper the farther from 50; edged in the colour of
 * a divergence of that timeframe, solid once confirmed, dashed while it is being made. Unknown:
 * a dashed edge and "––".
 */
function rsiTf(c, id, t, x, r, k, W, label = true) {
  const T = RSI_COLORS, h = r.h, mid = r.y + h / 2;
  if (label) {
    text(c, id, x, mid, RSI_SIZE.label * h * k, T.label, { maxW: W.lw * k });
    x += W.lw * k;
  }
  const w = W.chip * k, y0 = r.y + 0.06 * h, ch = 0.88 * h, rad = 0.2 * h;
  roundRect(c, x, y0, w, ch, rad);
  if (t) {
    c.fillStyle = t.side ? alpha(rsiSide(t.side), 0.16 + 0.4 * Math.min(1, Math.abs(t.r[2] - 50) / 25)) : alpha(T.na, 0.14);
    c.fill();
    const d = t.div;
    if (d && d.stage !== 'void') {
      roundRect(c, x, y0, w, ch, rad);
      if (d.stage === 'conf' || d.stage === 'weak') { c.strokeStyle = rsiSide(d.dir); c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke(); } else dashed(c, h, rsiSide(d.dir));
    }
  } else dashed(c, h, alpha(T.na, 0.6));
  const ns = RSI_SIZE.num * h * k, nw = W.nw * k;
  for (let i = 0; i < 3; i++) {
    const cx = x + (0.14 * h + i * (W.nw + 0.2 * h)) * k + nw / 2;
    if (!t) { text(c, '––', cx, mid, ns, T.na, { align: 'center' }); continue; }
    text(c, String(t.r[i]).padStart(2, '0'), cx, r.y + 0.37 * h, ns, t.zone[i] ? T.warn : T.text, { align: 'center' });
    const sl = t.slope[i], my = r.y + 0.76 * h, ms = 0.3 * h * k;
    if (sl) mark(c, cx, my, ms, sl > 0, Math.abs(sl) < 2, rsiSide(sl));
    else bar(c, cx, my, ms, alpha(T.na, 0.8));
  }
}

/**
 * The M5 reading's chip from x in line r, shrunk by k: its state (as big as the numbers), and under
 * it "M5", three stage dots and the stage. A bounce setup: its sign at the left (a U-turn:
 * exhaustion bounce, a step: pullback bounce, the way it points) and the chip edged in its colour,
 * solid once confirmed, dashed while it is being made. Unknown: "RSI UNKNOWN", "NO DATA".
 */
function rsiState(c, m, x, r, k, W) {
  const T = RSI_COLORS, h = r.h, y0 = r.y + 0.06 * h, ch = 0.88 * h, rad = 0.2 * h, w = W.state * k;
  const S = m ? RSI_STATES[m.state] : null, col = S ? S.color(m.side) : T.na;
  const [stage, lit] = m ? RSI_STAGES[m.stage] : ['NO DATA', 0];
  roundRect(c, x, y0, w, ch, rad);
  c.fillStyle = alpha(col, 0.14);
  c.fill();
  const b = m?.bounce;
  if (b) {
    const bc = rsiSide(b.dir);
    roundRect(c, x, y0, w, ch, rad);
    if (b.stage === 'conf' || b.stage === 'weak') { c.strokeStyle = bc; c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke(); } else dashed(c, h, bc);
    (b.type === 'exh' ? uturn : stepArrow)(c, x + 0.16 * h * k, r.y + h / 2, 0.5 * h * k, b.dir, bc);
  } else if (!m) dashed(c, h, alpha(T.na, 0.6));
  const tx = x + 0.78 * h * k, sy = r.y + 0.72 * h, ss = RSI_SIZE.small * h * k;
  text(c, S ? S.word(m.side) : 'RSI UNKNOWN', tx, r.y + 0.36 * h, RSI_SIZE.word * h * k, col);
  let sx = tx + text(c, 'M5', tx, sy, ss, T.info) + 0.12 * h * k;
  for (let i = 0; i < 3; i++) dot(c, sx + (0.07 + 0.16 * i) * h * k, sy, 0.07 * h * k, i < lit && m.stage !== 'void' ? col : T.dim);
  sx += (dotsW(h) + 0.12 * h) * k;
  text(c, stage, sx, sy, ss, T.muted);
}

/**
 * How the RSI line r is laid out: the M5 reading's chip (as wide as the volume line's state chip
 * above it) and M1 · M5 · M15 with their labels while all of it fits at full size, else the three
 * chips alone (in the order of the lines under it), shrunk by k only when even that is too wide.
 */
function rsiFit(c, r) {
  const W = { ...rsiWidths(c, r.h), state: flowWidths(c, r.h).state };
  const tfs = (label) => 3 * (label ? W.tf : W.chip) + 2 * W.gap;
  const label = W.state + W.gap + tfs(true) <= r.w;
  return { W, label, tfs: tfs(label), k: Math.min(1, r.w / (W.state + W.gap + tfs(label))) };
}

/**
 * The RSI line r, one line: the M5 reading's chip at the left (right under the volume line's state),
 * then M1 · M5 · M15 centred in the room left (rsiFit), all shrunk by k.
 */
function rsiRow(c, rsi, r, fit, k = fit.k) {
  const { W, label } = fit;
  rsiState(c, rsi.m5, r.x, r, k, W);
  const x0 = r.x + (W.state + W.gap) * k, x = x0 + (r.x + r.w - x0 - fit.tfs * k) / 2;
  RSI_ROW.forEach((id, i) => rsiTf(c, id, rsi[id], x + i * ((label ? W.tf : W.chip) + W.gap) * k, r, k, W, label));
}

/* ---------- the volume engine, FLOW (src/analyzers/volume.js) ---------- */

/** Participation has no side: one neutral ink (no green or red, not the volatility's cool-to-warm colours). */
export const FLOW_NEUTRAL = COLORS.text;
const flowSide = rsiSide;
const buyOrSell = (s) => (s > 0 ? 'BUYING' : 'SELLING');
/** The M5 states' words, colour and sign: green / red a side, amber a push running out, slate none. */
export const FLOW_STATES = Object.freeze({
  heavy: { word: (s) => `HEAVY ${buyOrSell(s)}`, color: (s) => flowSide(s), icon: 'chev2' },
  fades: { word: (s) => `${buyOrSell(s)} FADES`, color: () => RSI_COLORS.warn, icon: 'chev1' },
  climax: { word: (s) => `${buyOrSell(s)} CLIMAX`, color: () => RSI_COLORS.warn, icon: 'spike' },
  absorbed: { word: (s) => `${who(s)} ABSORBED`, color: () => RSI_COLORS.warn, icon: 'lid' },
  light: { word: () => 'LIGHT PULLBACK', color: (s) => flowSide(s), icon: 'step' },
  heavyPull: { word: () => 'HEAVY PULLBACK', color: () => RSI_COLORS.warn, icon: 'step' },
  resumes: { word: (s) => `${buyOrSell(s)} RESUMES`, color: (s) => flowSide(s), icon: 'chev2' },
  thin: { word: () => 'THIN MARKET', color: () => RSI_COLORS.na, icon: 'thin' },
  mixed: { word: () => 'MIXED FLOW', color: () => RSI_COLORS.na, icon: null },
});
/** A stage's word and how many of the three dots are lit (as the RSI reading's). */
export const FLOW_STAGES = Object.freeze({
  dev: ['DEVELOPING', 1], pend: ['PENDING', 2], conf: ['CONFIRMED', 3], fade: ['FADING', 2], void: ['INVALIDATED', 0], none: ['NO SIDE', 0],
});
const FLOW_SIDED = new Set(['heavy', 'fades', 'climax', 'absorbed', 'light', 'heavyPull', 'resumes']);
/** RVOL (tenths) where one more of the five circles lights: 0.5, 0.8, 1.5 and 2.5 times normal. */
export const FLOW_CIRCLES = Object.freeze([5, 8, 15, 25]);

/**
 * The volume engine's value as it can be drawn (src/analyzers/volume.js flowModel), anything else
 * unknown: { m5: { state, side, stage, bounce: { dir, stage } or null } or null, M5: { r (RVOL in
 * tenths), live, d (delta in 0.05 steps, −20 … 20), trend (−1 … 1), div: { dir, stage } or null } or
 * null, M1: { d } or null, M15: { d } or null }.
 */
export function flowOf(x) {
  const dir = (v) => (v === 1 || v === -1 ? v : 0);
  const steps = (v) => (Number.isInteger(v) ? Math.max(-20, Math.min(20, v)) : null);
  const edge = (e) => (e && dir(e.dir) && FLOW_STAGES[e.stage] && e.stage !== 'void' && e.stage !== 'none' ? { dir: e.dir, stage: e.stage } : null);
  const m = x?.m5;
  const m5 = m && FLOW_STATES[m.state] && FLOW_STAGES[m.stage] && (!FLOW_SIDED.has(m.state) || dir(m.side))
    ? { state: m.state, side: FLOW_SIDED.has(m.state) ? m.side : 0, stage: m.stage, bounce: edge(m.bounce) } : null;
  const f = x?.M5;
  const M5 = f ? {
    r: Number.isInteger(f.r) && f.r >= 0 ? Math.min(999, f.r) : null, live: f.live === true, d: steps(f.d),
    trend: dir(f.trend), div: edge(f.div),
  } : null;
  const tf = (t) => (t && steps(t.d) != null ? { d: steps(t.d) } : null);
  return { m5, M5, M1: tf(x?.M1), M15: tf(x?.M15) };
}

/** "×" before a ratio, drawn (not a font's sign). */
function times(c, x, cy, s, color) {
  const d = 0.22 * s;
  c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.11 * s); c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - d, cy - d); c.lineTo(x + d, cy + d); c.moveTo(x + d, cy - d); c.lineTo(x - d, cy + d); c.stroke();
}
/** n chevrons of size s centred at (x, cy), pointing up (dir > 0) or down. */
function chevrons(c, x, cy, s, dir, color, n) {
  c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.13 * s); c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const y = cy + dir * (i - (n - 1) / 2) * 0.32 * s;
    c.beginPath(); c.moveTo(x - 0.32 * s, y + dir * 0.17 * s); c.lineTo(x, y - dir * 0.17 * s); c.lineTo(x + 0.32 * s, y + dir * 0.17 * s); c.stroke();
  }
}
/**
 * A state's sign from x (its left), size s: two chevrons (a push), one (fading), a tall bar among
 * short ones with a burst (a climax), bars under a lid on the side the push went (absorbed), a step
 * (a pullback), three low bars (thin).
 */
function flowSign(c, kind, x, cy, s, dir, color) {
  if (kind === 'chev2' || kind === 'chev1') { chevrons(c, x + 0.35 * s, cy, s, dir || 1, color, kind === 'chev2' ? 2 : 1); return; }
  if (kind === 'step') { stepArrow(c, x, cy, 0.75 * s, dir || 1, color); return; }
  c.fillStyle = color;
  if (kind === 'spike') {
    const bw = 0.14 * s, base = cy + 0.42 * s;
    for (const [dx, hh] of [[0, 0.3], [0.22, 0.82], [0.44, 0.38]]) c.fillRect(x + dx * s, base - hh * s, bw, hh * s);
    c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.08 * s); c.lineCap = 'round';
    const tx = x + 0.29 * s, ty = base - 0.95 * s;
    c.beginPath(); c.moveTo(tx - 0.2 * s, ty + 0.02 * s); c.lineTo(tx - 0.32 * s, ty - 0.06 * s); c.moveTo(tx + 0.2 * s, ty + 0.02 * s); c.lineTo(tx + 0.32 * s, ty - 0.06 * s); c.stroke();
  } else if (kind === 'lid') {
    const bw = 0.16 * s, top = cy - 0.36 * s, bot = cy + 0.42 * s, up = dir >= 0;
    const y0 = up ? top + 0.14 * s : top, y1 = up ? bot : bot - 0.14 * s;
    for (const dx of [0.1, 0.32, 0.54]) c.fillRect(x + dx * s, y0, bw, y1 - y0);
    c.fillRect(x, up ? top - 0.04 * s : bot - 0.04 * s, 0.8 * s, 0.1 * s);
  } else if (kind === 'thin') {
    for (const dx of [0, 0.24, 0.48]) c.fillRect(x + dx * s, cy + 0.2 * s, 0.14 * s, 0.2 * s);
  }
}
/** A chip of the line r from x, w wide (as the RSI line's): fill, an edge (solid, or dashed while developing), or a dashed grey edge when unknown. */
function flowChip(c, x, r, w, { fill = null, edge = null, unknown = false } = {}) {
  const h = r.h, y0 = r.y + 0.06 * h, ch = 0.88 * h, rad = 0.2 * h;
  roundRect(c, x, y0, w, ch, rad);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) {
    roundRect(c, x, y0, w, ch, rad);
    if (edge.dashed) dashed(c, h, edge.color);
    else { c.strokeStyle = edge.color; c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke(); }
  } else if (unknown) { roundRect(c, x, y0, w, ch, rad); dashed(c, h, alpha(RSI_COLORS.na, 0.6)); }
}
/** The edge of a bounce or a divergence ({ dir, stage }): its side's colour, dashed until confirmed. */
const flowEdge = (e) => (e ? { color: flowSide(e.dir), dashed: !(e.stage === 'conf' || e.stage === 'fade') } : null);
const ratioText = (r) => (r == null ? '––' : r >= 100 ? String(Math.round(r / 10)) : (r / 10).toFixed(1));
const circlesLit = (r) => (r == null ? 0 : 1 + FLOW_CIRCLES.filter((x) => r >= x).length);

/** The line's widths at line height h, unshrunk: the state chip (as wide as the RSI reading's, at least), the participation chip, M1 / M15. */
function flowWidths(c, h) {
  const words = Object.values(FLOW_STATES).flatMap((S) => [S.word(1), S.word(-1)]).concat('FLOW UNKNOWN');
  const top = Math.max(...words.map((w) => measure(c, w, RSI_SIZE.word * h)));
  const stages = Object.values(FLOW_STAGES).map(([w]) => w).concat('NO DATA');
  const low = measure(c, 'M5', RSI_SIZE.small * h) + 0.12 * h + measure(c, 'SPOT', RSI_SIZE.small * h) + 0.24 * h + dotsW(h)
    + Math.max(...stages.map((w) => measure(c, w, RSI_SIZE.small * h)));
  const state = Math.max(rsiWidths(c, h).state, 0.78 * h + Math.max(top, low) + 0.2 * h);
  return { state, part: 1.25 * h, tf: measure(c, 'M15', RSI_SIZE.label * h) + 0.6 * h, gap: 0.24 * h, push: 2 * h };
}

/** The M5 state chip from x: sign, state, and "M5 SPOT", three stage dots and the stage; edged by the bounce the volume backs. */
function flowState(c, m, x, r, k, w) {
  const T = RSI_COLORS, h = r.h, S = m ? FLOW_STATES[m.state] : null, col = S ? S.color(m.side) : T.na;
  const [stage, lit] = m ? FLOW_STAGES[m.stage] : ['NO DATA', 0];
  flowChip(c, x, r, w, { fill: alpha(col, 0.14), edge: flowEdge(m?.bounce), unknown: !m });
  if (S) flowSign(c, S.icon, x + 0.14 * h * k, r.y + h / 2, 0.55 * h * k, m.side, col);
  const tx = x + 0.78 * h * k, sy = r.y + 0.72 * h, ss = RSI_SIZE.small * h * k;
  text(c, S ? S.word(m.side) : 'FLOW UNKNOWN', tx, r.y + 0.36 * h, RSI_SIZE.word * h * k, col);
  let sx = tx + text(c, 'M5', tx, sy, ss, T.info) + 0.12 * h * k;
  sx += text(c, 'SPOT', sx, sy, ss, T.label) + 0.12 * h * k;
  for (let i = 0; i < 3; i++) dot(c, sx + (0.07 + 0.16 * i) * h * k, sy, 0.07 * h * k, i < lit ? col : T.dim);
  text(c, stage, sx + (dotsW(h) + 0.12 * h) * k, sy, ss, T.muted);
}

/** Participation: "×1.4" over five circles, neutral; the chip's edge dashed while it is the running candle's pace. */
function flowPart(c, f, x, r, k, w) {
  const h = r.h, r10 = f?.r ?? null, cx = x + w / 2, s = RSI_SIZE.num * h * k, y = r.y + 0.37 * h;
  flowChip(c, x, r, w, { fill: alpha(RSI_COLORS.na, 0.12), edge: f?.live ? { color: alpha(FLOW_NEUTRAL, 0.55), dashed: true } : null, unknown: r10 == null });
  const str = ratioText(r10), tw = measure(c, str, s), cw = r10 == null ? 0 : 0.52 * s, x0 = cx - (tw + cw) / 2;
  if (r10 != null) times(c, x0 + 0.24 * s, y, s, FLOW_NEUTRAL);
  text(c, str, x0 + cw, y, s, r10 == null ? RSI_COLORS.na : FLOW_NEUTRAL);
  const lit = circlesLit(r10), u = h * k;
  for (let i = 0; i < 5; i++) dot(c, cx - 0.45 * u + (0.07 + 0.19 * i) * u, r.y + 0.74 * h, 0.07 * u, i < lit ? FLOW_NEUTRAL : RSI_COLORS.dim, i >= lit);
}

/**
 * The push: the last finished M5 candle's taker buying against selling as a bar from the middle
 * (green right: buyers, red left: sellers; full at ±0.5), and at its tip a chevron, pointing out
 * when the push grew against the candles before, in when it shrank. The chip is edged by a delta
 * divergence (solid confirmed, dashed developing, in its side's colour).
 */
function flowPush(c, f, x, r, k, w) {
  const h = r.h, cx = x + w / 2, cy = r.y + h / 2, half = Math.max(0, w / 2 - 0.45 * h * k), th = 0.2 * h * k;
  flowChip(c, x, r, w, { fill: alpha(RSI_COLORS.na, 0.12), edge: flowEdge(f?.div), unknown: f?.d == null });
  c.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(c, cx - half, cy - th / 2, 2 * half, th, th / 2);
  c.fill();
  const d = f?.d;
  if (d != null && d !== 0) {
    const sg = Math.sign(d), len = (Math.min(10, Math.abs(d)) / 10) * half;
    c.fillStyle = flowSide(sg);
    c.fillRect(sg > 0 ? cx : cx - len, cy - th / 2, len, th);
    if (f.trend) {
      const tip = cx + sg * (len + 0.9 * th), a = 0.75 * th, out = f.trend > 0 ? sg : -sg;
      c.strokeStyle = flowSide(sg); c.lineWidth = Math.max(1.5, 0.32 * th); c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(tip - out * a * 0.6, cy - a); c.lineTo(tip + out * a * 0.6, cy); c.lineTo(tip - out * a * 0.6, cy + a); c.stroke();
    }
  }
  c.fillStyle = FLOW_NEUTRAL;
  c.fillRect(cx - 0.75, cy - th * 0.9, 1.5, th * 1.8);
}

/** One timeframe's push (M1, M15): its label and a mark, solid strong (0.15+), hollow weak, a bar none, "––" unknown. */
function flowTf(c, id, f, x, r, k) {
  const h = r.h, mid = r.y + h / 2, ms = 0.36 * h * k;
  const lw = text(c, id, x, mid, RSI_SIZE.label * h * k, RSI_COLORS.label) + 0.08 * h * k;
  if (f == null) { text(c, '––', x + lw, mid, RSI_SIZE.num * h * k, RSI_COLORS.na); return; }
  const a = Math.abs(f.d);
  if (a < 1) bar(c, x + lw + ms / 2, mid, ms, alpha(RSI_COLORS.na, 0.8));
  else mark(c, x + lw + ms / 2, mid, ms, f.d > 0, a < 3, flowSide(Math.sign(f.d)));
}

/** The way all three timeframes push (each at least 0.05 the same way), or 0. */
function flowAligned(f) {
  const ways = [f.M1?.d, f.M5?.d, f.M15?.d].map((d) => (d != null && Math.abs(d) >= 1 ? Math.sign(d) : 0));
  return ways[0] && ways.every((w) => w === ways[0]) ? ways[0] : 0;
}

/**
 * The volume line r: the M5 state chip at the left (right over the RSI reading, as wide), then
 * participation, the push (it takes the room left), and M1 · M15 at the right, a pill behind them
 * when all three timeframes push the same way. Shrunk together only when wider than the line, or
 * by the RSI line's k under it (k), so the two state chips stay one over the other.
 */
function flowFit(c, r) {
  const W = flowWidths(c, r.h);
  const push = Math.max(W.push, r.w - W.state - W.part - 2 * W.tf - 4 * W.gap);
  return { W, push, k: Math.min(1, r.w / (W.state + W.part + push + 2 * W.tf + 4 * W.gap)) };
}
function flowRow(c, f, r, fit = flowFit(c, r), k = fit.k) {
  const h = r.h, { W } = fit;
  // shrunk more than it needs (to stay as wide as the RSI line under it): the push takes the room
  const push = k < fit.k ? (r.w / k) - W.state - W.part - 2 * W.tf - 4 * W.gap : fit.push;
  let x = r.x;
  flowState(c, f.m5, x, r, k, W.state * k);
  x += (W.state + W.gap) * k;
  flowPart(c, f.M5, x, r, k, W.part * k);
  x += (W.part + W.gap) * k;
  flowPush(c, f.M5, x, r, k, push * k);
  x = r.x + r.w - (2 * W.tf + W.gap) * k;
  const way = flowAligned(f);
  if (way) {
    roundRect(c, x - 0.12 * h * k, r.y + 0.14 * h, (2 * W.tf + W.gap + 0.12 * h) * k, 0.72 * h, 0.36 * h);
    c.fillStyle = alpha(flowSide(way), 0.25);
    c.fill();
  }
  flowTf(c, 'M1', f.M1, x, r, k);
  flowTf(c, 'M15', f.M15, x + (W.tf + W.gap) * k, r, k);
}

/**
 * Paints the whole floating window. model: { live, status, chart (chartOf), smc (smcOf), trend, vol, lines, rsi, flow }.
 * status (optional, statusOf): the badge at the top; also drawn without a chart ("no data yet").
 * vol (optional, volOf's value, or null): the volatility line under the chart, "--" for null and
 * whenever the data is not live; none when the key is missing.
 * trend (optional, trendOf): the trend-strength row, right above the E / I line, TREND_H of a line high.
 * adx (optional; src/data/trendFeed.js depths(); null: not known): the M5 depths candle by candle up to the one
 * trend's M5 reading was measured at, and the running one so far: three lines under the chart's candles
 * (src/ui/adxDraw.js); with the key missing or null, or no M5 reading, none.
 * lines (optional): more lines of text above those, the lowest first, each a list of
 * parts ({ text, color } or { segs: [{ text, color }] }); the E / I line stays at the very bottom.
 * rsi (optional, src/analyzers/rsi.js rsiModel; null: unknown): a line above those, the M5
 * reading at its left, then M1 · M5 · M15; none when the key is missing.
 * flow (optional, src/analyzers/volume.js flowModel; null: unknown): the volume line above the RSI
 * line (above the lines under it without RSI); none when the key is missing.
 * level (optional, src/analyzers/levels.js readLevel; null: no level now): the key level, one line across
 * the chart with its price and role in a narrow column at the right and its reading on the floating line; with
 * the key missing the chart is drawn exactly as before (levelOf).
 * trendlines (optional, src/analyzers/trendlines.js trendlineReading; null: none now): the micro
 * trendlines on the chart (src/ui/trendDraw.js); with the key missing or null the chart is drawn exactly as before.
 * doubles (optional, src/analyzers/doubles.js doubleReading; null: none now): the double top / bottom on the chart (src/ui/doubleDraw.js); with the key missing or null the chart is drawn exactly as before.
 * patterns (optional, src/data/patternFeed.js: hsReading or flagReading; null: none now): the head & shoulders or flag (src/ui/patternDraw.js); engulfing (optional, src/analyzers/engulfing.js engulfReading; null: none now): the engulfing frame (src/ui/engulfDraw.js); with the keys missing or null the chart is drawn exactly as before.
 * opts: width, height (picture px), radius (the window's corner radius in picture px), base (the
 * height the lines and the chart are sized for: a picture made taller for the engines keeps them).
 * view (optional; only the dashboard's chart, src/ui/chartBoard.js, has one: the floating window is drawn
 * without it, exactly as ever): { offset, slot, price } (chartView), the chart scrolled back by `offset` candles
 * and zoomed to `slot` px per candle, on its own price scale `price` (null: the scale fits what is in the
 * window). Everything on the chart moves and scales with the candles. The rest of the picture is the same.
 * Returns the layout used; with a view also L.view: the view as drawn (chartView's, with n the candles, slot0
 * the default slot, x0 / x1 the left and right edge of the candles, fit the prices at the chart's top and bottom
 * on the scale that fits, price those on its own scale as drawn (priceView) or null).
 */
export function drawPip(c, model, { width, height, radius = 0, base = height, view } = {}) {
  const extra = (Array.isArray(model.lines) ? model.lines : []).filter((p) => Array.isArray(p) && p.length);
  const trend = model.trend && Array.isArray(model.trend.tfs) ? model.trend : null;
  const rsi = model.rsi === undefined ? null : rsiOf(model.rsi);
  const flow = model.flow === undefined ? null : flowOf(model.flow);
  const b = Number.isFinite(base) && base > 0 ? Math.min(base, height) : height;
  const heights = [SMC_H, ...(trend ? [TREND_H] : []), ...extra.map(() => 1), ...(rsi ? [1] : []), ...(flow ? [1] : [])];
  const below = 1 + (trend ? 1 : 0) + extra.length;
  const L = pipLayout(width, height, radius, heights.length, b, heights);
  // the RSI and volume lines: their state chips one over the other, as wide (the same k)
  const rsiAt = rsi ? L.rows[below] : null, flowAt = flow ? L.rows[below + (rsi ? 1 : 0)] : null;
  const rf = rsi ? rsiFit(c, rsiAt) : null, ff = flow ? flowFit(c, flowAt) : null;
  const k = Math.min(rf?.k ?? 1, ff?.k ?? 1);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = model.live ? 1 : FROZEN;
  const m5 = trend?.tfs.find((t) => t.id === 'M5');
  const seen = candleChart(c, model.chart ?? { label: 'M5', candles: [] }, L.chart, L.head, L.line, {
    view,
    adx: model.adx == null || !m5 ? undefined : adxOf(m5, depthSides(m5), model.adx) ?? undefined,
    status: model.status,
    vol: model.vol === undefined ? undefined : model.live ? volOf(model.vol) : null,
    level: model.level === undefined ? undefined : levelOf(model.level),
    trendlines: model.trendlines == null ? undefined : trendlinesOf(model.trendlines),
    doubles: model.doubles == null ? undefined : doublesOf(model.doubles),
    patterns: model.patterns == null ? undefined : patternsOf(model.patterns),
    engulfing: model.engulfing == null ? undefined : engulfOf(model.engulfing),
  });
  smcLine(c, model.smc ?? smcOf(null), L.smc, L.line);
  if (trend) trendRow(c, trend, L.rows[1], L.line);
  extra.forEach((parts, i) => row(c, parts, L.rows[i + 1 + (trend ? 1 : 0)]));
  if (rsi) rsiRow(c, rsi, rsiAt, rf, k);
  if (flow) flowRow(c, flow, flowAt, ff, k);
  c.globalAlpha = 1;
  if (view) L.view = seen; // the view as drawn (within its limits), for the dashboard's gestures
  return L;
}
