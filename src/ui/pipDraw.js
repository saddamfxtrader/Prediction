/*
 * Paints the phone's floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - The M5 live candle chart fills the picture: its label (top left), the time left until the
 *    running candle closes (top right, "3:42"), the candles (green up, red down, grey unchanged;
 *    the running one on the right moves with the price) and a thin white line at the price now (src/ui/priceLine.js).
 *  - THE CANDLES ARE ALWAYS ON TOP, and over them only the line at the price now: they are drawn last (candles), over every line, mark, word, label, tile and plate of the chart, each on
 *    a thin dark edge. Nothing ever hides a candle, however small the window is; what stands where a candle is, is hidden by it. Where
 *    this file says that something is over something else, or behind the candles, it is under them all the same.
 *  - Top centre, between the label and the time left, a small status badge (statusOf): a shape and
 *    a word, LIVE (a green dot that lights and dims every second, from the market clock's second:
 *    a picture that stops makes the dot stop), LOADING / SYNC (an amber open ring that turns a
 *    quarter each second), STALE (an orange ring with a clock hand: connected, but no trade for a
 *    while), OFFLINE (a red cross). It is also there while there is no candle yet ("no data yet"),
 *    and it stays at full brightness when the rest of the picture is dimmed. Shapes are paths, not
 *    font glyphs. The word shrinks to fit between the label and the time; then only the shape stays.
 *  - Right before the badge the Midline engine's two cards (src/ui/midlineDraw.js; only with model.midline): how many of its indicators say BUY, how many SELL.
 *  - The top line (label, badge, time left) sits at the top edge (1.5% of the shorter side away),
 *    moved in from the sides just as far as the rounded corners need there (cornerInset): the label
 *    a little right, the time a little left. The candles start right under it.
 *  - At the chart's top left, in one row, the
 *    market's volatility (src/analyzers/volatility.js): "VOL", five rising bars (as many filled as
 *    the level has, QUIET 1 … WILD 5), the level's word (QUIET · SLOW · NORMAL · ACTIVE · VOLATILE ·
 *    WILD) and whether it is expanding (outward arrows) or contracting (inward arrows; a dot: neither).
 *    A small bolt before the word: a burst of the running candle is lifting the level now. It has no
 *    direction, so no green or red: cool slate and blue when slow, white at normal, then yellow,
 *    orange and magenta when restless (every pair told apart with every kind of colour vision).
 *    "--" when the data is not live or too short, never a guess. M1's and M15's trendline rows are right under it
 *    (src/ui/trendlineRow.js), and under those the rows of their ranges (src/ui/rangeRow.js).
 *    Nothing else stands at the chart's edges: the key level's one label is on its own line (levelTab), so the
 *    candles have the chart's whole height, and in the floating window its whole width.
 *  - Right under the time left the Close Odds (src/ui/oddsDraw.js; only with model.odds): a small tile, how often the running M5 candle closes on the side it is on now, in %.
 *  - Left of that tile Draw on Liquidity (src/ui/liquidityDraw.js; only with model.liquidity): which of the two nearest untouched M15 swings price reaches first, BSL (above) or SSL (below), in %; and an arrow head
 *    at each of their prices in the narrow margin right of the candles.
 *  - Left of those two Overheat (src/ui/overheatDraw.js; only with model.heat, and only while it is hot): a small tile with a flame and the way price is said to go back in the next five minutes, and a glow behind
 *    the candles of the run that heated it.
 *  - In the narrow black margin right of the candles the Expected Move (src/ui/moveDraw.js; only with model.move): one upright bar on the chart's prices, how far price is likely to go in 15 minutes.
 *  - In a strip of its own left of the candles the Footprint (src/ui/footDraw.js; only with model.foot): one column, who presses now, the buyers or the sellers, and how hard; under it the running candles of H4 to M1, each with its leading side's %.
 *  - On the key level's line, behind the last three closed candles, the Level Absorption's wall (src/ui/absorbDraw.js; only with model.absorb): how much came at the level, and whether it held; and at the
 *    level's label eight small tiles, the same on M1, M3, M5, M15, M30, H1, H2 and H4.
 *  - In the level's label, in the distance's place, the Touch Probability (src/ui/touchDraw.js; only with model.touch): the chance in % that price touches the level within 30 minutes, and a thin strip as long.
 *  - At the price of a key level that broke, the Break Watch (src/ui/breakDraw.js; only with model.breaks): of each timeframe from M1 to H4 a dotted line with a bead at every
 *    close of its own beyond it, BREAK while it is watched, then FAKE (price came back) or HELD, and the timeframes that say so.
 *  - Right under the Footprint's column, its third row, the Whale Tracker (src/ui/whaleDraw.js; only with the key whale, and then always): what part of the trade in the same candles was the big traders', and who of them was ahead, in %; -- while that is not known.
 *  - Under the Footprint's column, the Event Risk Clock (src/ui/eventDraw.js; only with model.event): a small tile while CPI, the jobs report, PPI, the FOMC or New York's opening is near.
 *  - In a strip of the chart's own under the candles the four Stretch Channels (src/ui/stretchDraw.js; only with model.stretch): how far price has run from its usual place by AVG, RSI, HEAT and FAIR, a column under each candle, and
 *    only their names beside them; on the candles only the line of the newest divergence.
 *  - On the chart, every consolidation range kept (src/analyzers/range.js: those of the trend now):
 *    a room (src/ui/rangeDraw.js) as high as the box of its candle bodies (it never grows), from its first candle on,
 *    with a thick outline, its small volume profile from the left edge while its own candles are shown, and
 *    its POC, a light dashed line (its strongest price). While it
 *    runs it is deep blue with an ice-blue outline and reaches the right edge (the running candle): every candle that closes inside
 *    adds its volume, so the POC moves to where it traded the most. Once a body closes beyond,
 *    it ends at the middle of that breakout candle, its outline a quiet grey blue, its fill a light green upwards and a light red
 *    downwards, and the POC stays where it was; a small ▲ / ▼ in green / red marks the breakout candle.
 *    The outline of the one that broke last turns green (red) and white, second by second, until another one breaks. A failed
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
 *  - On the chart, the M5 chip of the trend line (src/ui/adxDraw.js; only with model.adx): the trend engine's Micro,
 *    Middle and Main as three lines, one point per candle: a bullish side under the candles, a bearish one over them; small
 *    dots while a side forms, a dot where it starts, thicker the stronger it is, thinner and amber as it runs out, a
 *    ring where it ended, dashes on the running candle, and there a circle that fills up where a side comes or goes: how likely it stays
 *    so; near its head how sure each is, in percent (src/ui/trendTrust.js), as
 *    on the trend line's M5 chip, and under Main's a small bar: the next 30 minutes (src/analyzers/trendSoon.js). Unknown on the card: nothing. M1's and M15's trend is never on the chart.
 *  - On the chart, the micro trendlines (src/analyzers/trendlines.js, drawn by src/ui/trendDraw.js;
 *    only with model.trendlines): short aqua diagonal lines behind the candles along the swings of a
 *    small leg, their touches, breaks and retests as small marks. None: the chart as ever.
 *  - At the chart's top left, under the rows of M1's and M15's trendlines and ranges, the regular divergences of M1, M5 and M15 in three rows more (src/analyzers/divergence.js,
 *    drawn by src/ui/divergenceRow.js; only with model.divRows): which way, how clear, how many of its indicators agree, how long ago.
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
 *  - Right above it, one line: the trend of M1, M5 and M15 (src/ui/adxCard.js; the engine: src/analyzers/trend.js): at its left
 *    one answer, BULL SIDE ONLY, BEAR SIDE ONLY or WAIT, and why (or CONFIRMED, in a filled box); then per timeframe a chip with Micro, Middle and
 *    Main as three marks, how sure each is, in percent, and the word for the three together. A whole line high (TREND_H).
 *  - Above those, the RSI engine (src/analyzers/rsi.js; only with model.rsi): M5's pullback in one line, nothing under 0.3 of
 *    it high. At its left the state: NO COMMON SIDE, WAIT PULLBACK, PULLBACK RUNS, BUY SETUP / SELL SETUP, PULLBACK TURNED (the engine's
 *    entry), MOMENTUM ON, MOMENTUM WEAK, SETUP CANCELLED or RSI NO DATA (green / red its side, amber weak, grey none) with a sign of its own
 *    shape, and under it RSI 3 · 7 · 14, or for an entry JUST NOW and then its age, for a cancelled setup why. Then four questions,
 *    each with a tick, a ring (not yet) or a cross: SIDE, DIP, POWER (the score is enough or not, never its number), CANDLE.
 *    What only holds if the running candle closes so is dashed and hollow (IF IT CLOSES), a confirmed entry solid and filled.
 *  - Above the RSI line, right under the chart, the volume engine FLOW (src/analyzers/volume.js; only with model.flow), at the RSI
 *    line's sizes (both shrink by the same factor): who pushes how hard inside the RSI line's setup, never a call of its own. At its
 *    left, right over the RSI line's state and as wide, the word for the part the setup is in (BUYERS HEAVY, SELLERS WEAKER, SELLERS
 *    ABSORBED, BUYERS RETURN, QUIET BUYING, BUYERS EASE, QUIET MARKET, VOLUME WAITS, FLOW NO DATA …) with a sign of its own shape, and
 *    under it whose volume it is (SPOT, or SPOT+FUT: Binance futures added) and of when. Then the setup's four parts, right over the RSI
 *    line's four questions: PUSH, DIP, BACK, NOW, each with the force of its side in times of what is normal (×1.4), a gauge of it and a
 *    notch at the force it is held against. Your side in its colour, the other one plain grey; the part of now is lit. Only so far: dashed
 *    and hollow; closed: solid and filled.
 *  - Above all of those, right under the chart, the Pattern Engine's card (src/ui/patternScoreDraw.js; only with model.patternScore, and then always): the patterns of H4, H1, M30, M15, M5 and M1 in one line, a line high:
 *    the side, the score and how many timeframes agree, then a step per timeframe, M5's the wide one with its pattern's name, its trigger and the price that ends it.
 *  - The lines of the engines touch (no gap); the picture is made taller for them
 *    (src/ui/videoPip.js), so the chart keeps its height.
 *  - Phones round the window's corners: the chart stays inside a margin the rounding cannot reach
 *    (cornerPad); the top and bottom lines reach the edges and are moved in only as far as the
 *    rounding needs at their height (cornerInset). Every text is measured and shrunk to its own box.
 *  - Data that is not live (offline, stale, syncing): the whole picture is dimmed.
 */
import { VOL_LEVELS } from '../analyzers/volatility.js';
import { ROLES as LEVEL_ROLES, STATES as LEVEL_STATES } from '../analyzers/levels.js';
import { trendlinesOf, trendBack, trendFront, trendSegments } from './trendDraw.js';
import { trendlineRowsOf, trendlineRows, TL_ROW } from './trendlineRow.js';
import { rangeRowsOf, rangeRows } from './rangeRow.js';
import { rowLeanOf, rowLean, leanRoom } from './rowLeanDraw.js';
import { divergenceRowsOf, divergenceRows } from './divergenceRow.js';
import { doublesOf, doubleBack, doubleFront, doubleSpots } from './doubleDraw.js';
import { patternsOf, patternBack, patternFront, patternSpots } from './patternDraw.js';
import { engulfOf, engulfBack, frameSpots } from './engulfDraw.js';
import { patternNames } from './patternName.js';
import { lineSpan, structureLine, structureWords } from './structureDraw.js';
import { adxOf, adxPlan, adxScale, adxPlace, adxLines, adxNews, adxDots, adxSegments } from './adxDraw.js';
import { trendOf, trendRow, TREND_ROW, TREND_H } from './adxCard.js';
import { adxTrust } from './trendTrust.js';
import { scoreOf, scoreCards, SCORE_W, SCORE_GAP } from './scoreDraw.js';
import { rangeBack, rangeFront, rangeEdge, rangeEdges, rangeScale, profileWidth, lastBroken, lastEdge } from './rangeDraw.js';
import { fiveOf, fiveFront } from './fiveDraw.js';
import { tenCardsOf, tenPanel, CLOCK } from './tenDraw.js';
import { midlineOf, midlineCards } from './midlineDraw.js';
import { moveOf, moveBar, moveColumn } from './moveDraw.js';
import { footOf, footColumn, footStrip, FOOT_END } from './footDraw.js';
import { whaleRowOf, whalePlace, whaleRow, WHALE_SIZE } from './whaleDraw.js';
import { oddsOf, oddsPlace, oddsTile } from './oddsDraw.js';
import { liquidityOf, liquidityPlace, liquidityTile, liquidityHeads } from './liquidityDraw.js';
import { overheatOf, overheatPlace, overheatGlow, overheatTile, fuseOf } from './overheatDraw.js';
import { patternCardOf, patternCard, PATTERN_ROW } from './patternScoreDraw.js';
import { absorbOf, absorbWall, absorbPlace, absorbRow } from './absorbDraw.js';
import { touchOf, touchWidth, touchPart, touchStrip } from './touchDraw.js';
import { breaksOf, breakBeads, breakPlaces, breakWords } from './breakDraw.js';
import { eventOf, eventPlace, eventMark } from './eventDraw.js';
import { priceLine, priceRoom, clearOfPrice } from './priceLine.js';
import { smcSignalOf, smcPicture } from './smcDraw.js';
import { drawMeter, drawQuiet, METER, METER_H } from './meterDraw.js';
import { stretchOf, stretchRoom, stretchStrip, stretchTie } from './stretchDraw.js';

export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', line: '#263042', poc: '#f5b83d',
};
/** Corner radius of a phone's floating window in CSS px (Android about 28): the margin is sized from it. */
export const CORNER_CSS = 28;
/** Opacity of the picture when its data is not live. */
const FROZEN = 0.55;
/** The timeframes of the E / I line, left to right: the order of the trend line above it (TREND_ROW). */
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

/**
 * How far from a side the top line's large letters may begin and still be whole inside the window's round corners: by where
 * the letters themselves are (their tops CAP of the line's height lower than the line's box, their sides BEARING further in), not by the box.
 */
const CAP = 0.14, BEARING = 0.06;
export function letterInset(radius, { y, h }) {
  const R = Math.max(0, radius), d = R - (y + CAP * h);
  return d > 0 ? Math.ceil(R - Math.sqrt(Math.max(0, R * R - d * d)) - BEARING * h) : 0;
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
 *  - chart: the candles, from under the head (never above pad,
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

/**
 * The E / I line shared by the score's cards (at its left end) and the six state cards (at its right end): a box for each, and u, the size
 * the score's cards are drawn at. Where the line is too narrow for all of them they are made smaller alike.
 */
function shareSmc(r, line) {
  const six = SMC_WIDTH * 0.72, k = Math.min(1, r.w / ((SCORE_W + SCORE_GAP + six) * line)), w = six * k * line;
  return { score: { ...r, w: SCORE_W * k * line }, six: { ...r, x: r.x + r.w - w, w }, u: k * line };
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
/** The volatility row's letters (in lines). */
const VOL_SIZE = 0.34;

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

/** How wide the badge with this word is on a line of text size ls. */
function badgeWide(c, word, ls) {
  const d = 0.4 * ls, padX = 0.34 * ls, gap = 0.26 * ls;
  return 2 * padX + d + gap + measure(c, word, 0.6 * ls);
}

/**
 * The badge in the free span [x0, x1] of the top row, centred on its middle, on the line cy of
 * text size ls: a tinted pill with the state's shape and word. Too narrow: the pill (shape and word)
 * shrinks to 0.66, then only the shape stays in a small pill, then nothing. Always at full
 * brightness, also when the picture is dimmed. beat: the dot is lit (the market clock's second is
 * even); spin: the second, for the turning ring. Returns the pill's right end (undefined: none drawn).
 */
function statusBadge(c, st, x0, x1, cy, ls, beat, spin) {
  const S = STATUS[st];
  if (!S || !(x1 > x0)) return;
  const hw = (x1 - x0) / 2, cx = (x0 + x1) / 2;
  const hp = 0.86 * ls, size = 0.6 * ls, d = 0.4 * ls, padX = 0.34 * ls, gap = 0.26 * ls;
  const fullW = badgeWide(c, S.word, ls);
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
  return left + w;
}

/** The badge of a chart whose label ended at labelW and whose time left took leftW (0: none), in its top line r with text size ls. Returns its right end (undefined: none). */
function statusAt(c, ch, r, ls, labelW, leftW, st) {
  if (!STATUS[st]) return;
  const cx = r.x + r.w / 2, gap = 0.5 * ls;
  const lim = Math.min(cx - (r.x + labelW + gap), r.x + r.w - leftW - gap - cx); // half the free span around the middle
  const left = Number.isFinite(ch.left) ? ch.left : null;
  return statusBadge(c, st, cx - lim, cx + lim, r.y + r.h / 2, ls, left == null || left % 2 === 0, left ?? 0);
}

/**
 * The ten snap-back engines (tenCardsOf's; undefined: none, the top line as ever) in what the badge (its right end, or undefined: the label's) and the smaller time left
 * leave free of the top line r. Room for the time left is kept also while there is none, and for its widest digits: they stay where they are.
 */
function tenAt(c, v, r, ls, labelW, leftW, badgeEnd) {
  if (v) tenPanel(c, v, { x0: badgeEnd ?? r.x + labelW, x1: r.x + r.w - CLOCK * Math.max(leftW, measure(c, '0:00', ls)), y: r.y + r.h / 2, ls }, { text, measure, roundRect, alpha, colors: COLORS });
}

/**
 * The Midline engine's two cards (midlineOf's; undefined: none, the top line as ever) right before the badge, whose right end is badgeEnd (undefined: none drawn), on
 * the top line r after its label. They are as wide as the widest badge lets them be, so their size stays when the badge's word changes.
 */
function midlineAt(c, v, r, ls, labelW, badgeEnd) {
  if (!v) return;
  const cx = r.x + r.w / 2, x0 = r.x + labelW, widest = cx - Math.max(...Object.values(STATUS).map((s) => badgeWide(c, s.word, ls))) / 2;
  midlineCards(c, v, { x0, x1: badgeEnd === undefined ? widest : 2 * cx - badgeEnd, room: widest - x0, y: r.y + r.h / 2, ls }, { text, measure, roundRect, alpha, colors: COLORS });
}

/**
 * Two small arrows of text size s from x on, a width of 2.6 s: outward ← → = expanding, inward → ← =
 * contracting, a dot at its left = neither (clearly not the ▲ / ▼ of the rows below). Open strokes, no font.
 */
function trendArrows(c, x, cy, s, trend, color) {
  const w = 2.6 * s;
  if (!trend) { c.beginPath(); c.arc(x + 0.14 * s, cy, 0.14 * s, 0, TAU); c.fillStyle = alpha(COLORS.muted, 0.8); c.fill(); return w; }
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
 * The volatility row: one line from `left` on the line cy, text size `size`, shrunk
 * together to fit maxW. "VOL", five rising bars, the level's word, a bolt on a burst, and the arrows.
 * vol: volOf's value, or null: "VOL --" in grey. text: the one with the dark rim (a candle may be behind it). Returns its width.
 */
function volLine(c, vol, left, cy, size, maxW, text) {
  const lab = 'VOL', labS = 0.9 * size, gap = 0.45 * size;
  const col = vol ? VOL_COLORS[vol.level] : COLORS.na, word = vol ? VOL_LEVELS[vol.level] : '--';
  const labW = measure(c, lab, labS), wordW = measure(c, word, size);
  const meterW = 5 * 0.2 * size + 4 * 0.1 * size, arrowW = 2.6 * size * 0.9, boltW = 1.2 * size;
  const parts = vol ? [labW, meterW, wordW, arrowW] : [labW, wordW];
  const total = parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + (vol?.spike ? boltW : 0);
  const k = Math.min(1, maxW / total), s = size * k, g = gap * k;
  let x = left;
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
  return total * k;
}

/**
 * The candle chart: its top line in box `head` (the label at the left, the time left at the right,
 * the badge between them), and in box r as many of the newest candles as fit at `slot` px each, the
 * ranges and the latest CHoCH / BOS lines among them, over the box's whole height; at its top left
 * the volatility's row, on the key level's line its label.
 * No candles: "no data yet".
 * ch: { label, candles: [{ t, o, h, l, c }], price, running, ranges, left, lines } (chartOf).
 * ex: { level (levelOf: the key level; null: none now; undefined: no level engine, the chart as ever), status (statusOf: the badge, none without it), vol (volOf's value or null: the volatility
 * row, "--" for null; none when undefined) }. The badge is also drawn without candles.
 * ex.adx (adxOf; undefined: none, the chart as ever): the M5 card's trend depths, three lines below and above the candles.
 * ex.trendlines (trendlinesOf; undefined: none, the chart as ever): the micro trendlines, on the candles'
 * price scale (which they never change), then their marks.
 * ex.doubles (doublesOf; undefined: none, the chart as ever): the double top / bottom, its M (W), then its marks.
 * ex.patterns (patternsOf; undefined: none, the chart as ever): the head & shoulders, flag, triple top / bottom, triangle, wedge or pennant, drawn as the double tops are.
 * ex.engulfing (engulfOf; undefined: none, the chart as ever): the frame of the newest engulfing candle, pin bar or star, behind the candles.
 * ex.inside (engulfOf; undefined: none, the chart as ever): the inside bar's frame, there too.
 * Each of these patterns has its name next to it, in very small letters, clear of everything else (patternName.js).
 * ex.zoom (undefined: none, the chart as ever): the candles' width as a share of the usual one (the floating window: more candles).
 * ex.view (chartView's input; undefined: none, the chart as ever): scrolled back and zoomed (the dashboard), with
 * a price scale of round numbers in the column right of the candles (kept with a view even without a level engine).
 * ex.move (moveOf's; null: not known; undefined: none, the chart as ever): the Expected Move's bar right of the candles; on the dashboard it stands in the scale's place, in a narrower column.
 * ex.foot (footOf's; null: not known, its strip is empty; undefined: none, the chart as ever): the Footprint's column left of the candles, whose box begins right of its strip.
 * ex.absorb (absorbOf's; null: nothing to draw; undefined: none, the chart as ever): the Level Absorption's wall on the key level's line, behind the candles, and its tiles of M1 to H4 at the level's label.
 * ex.touch (touchOf's; null or undefined: none, the label as ever): the Touch Probability in the key level's label.
 * ex.breaks (breaksOf's; null or undefined: none, the chart as ever): the Break Watch, a line with beads at a broken key level's price, its word and its timeframes.
 * ex.whale (whaleRowOf's; undefined: none, the chart as ever; not without the Footprint's strip): the Whale Tracker's row under that column, known or not; the event's tile begins that much lower.
 * ex.event (eventOf's; null or undefined: none, the chart as ever): the Event Risk Clock's tile in the Footprint's strip.
 * ex.odds (oddsOf's; null: nothing to say just now, its place is kept; undefined: none, the chart as ever): the Close Odds' tile under the time left.
 * ex.liquidity (liquidityOf's; null: nothing to say just now, its place is kept; undefined: none, the chart as ever; not without ex.odds): Draw on Liquidity's tile left of that one, and its arrow heads right of the candles.
 * ex.heat (overheatOf's; null or undefined: none, the chart as ever; not without ex.odds): Overheat's tile left of those two, and the glow behind the run's candles.
 * ex.smcSignal (smcSignalOf's; null or undefined: none, the chart as ever): SMC Confluence, words left of the candles and in the gap under them, on the chart its zone and a new signal's plate.
 * ex.stretch (stretchOf's; undefined: none, the chart as ever): the Stretch Channels; `r` is then already the chart without their strip, which lies right under it. ex.pick: the one tapped.
 * Returns the view as drawn (undefined without one).
 */
function candleChart(c, ch, r, head, line, ex = {}) {
  const ls = 0.7 * line, ps = 0.6 * line, slot0 = Math.max(5, 0.4 * line);
  const from = ex.meter ? r.x : 0; // where the strip left of the candles begins: with the meter at the cards' own left edge, nothing of it in the margin
  const strip = ex.foot === undefined && !ex.meter ? 0 : Math.max(0, from + footStrip(line) + (ex.meter ? 0.06 * line : 0) - r.x); // the Footprint's: what the margin lacks (with the meter: and a little air before the candles)
  const area = { x: r.x + strip, y: r.y, w: r.w - strip, h: r.h }, hy = head.y + head.h / 2;
  const labelW = text(c, ch.label, head.x, hy, ls, COLORS.info, { maxW: head.w * 0.4 });
  const LV = ex.level; // undefined: no level engine (the chart as ever); null: none now; else the key level (levelOf)
  // the narrow column at the right: only on the dashboard, for its price scale, and only as wide as a price needs; with the Expected Move's bar in its place narrower still
  const scaleW = ex.view ? scaleGutter(c, ch, LV, line, area.w) : 0, scaled = ex.move === undefined && !ex.meter;
  const gut = !ex.view || scaled ? scaleW : ex.meter ? 0 : Math.min(scaleW, moveColumn(line)); // (with the meter neither: all of it is the candles')
  const TL = ex.trendlines; // undefined or null: no trendlines (the chart as ever)
  const DB = ex.doubles; // undefined: no double tops / bottoms (the chart as ever)
  const CP = ex.patterns; // undefined: none of the other patterns (the chart as ever)
  const EG = ex.engulfing, IN = ex.inside; // undefined: no engulfing, pin bar or star; no inside bar (the chart as ever)
  const all = ch.candles ?? [];
  // the right edge of the candles (the price column is right of it)
  const right = area.x + area.w - gut;
  // a view (the dashboard's chart, scrolled and zoomed): its slot and offset, kept within their limits (chartView)
  const V = ex.view ? chartView(ex.view, all.length, right - area.x, slot0) : null;
  const slot = V ? V.slot : ex.zoom > 0 ? Math.min(slot0, Math.max(slot0 * ex.zoom, (right - area.x) / Math.max(1, all.length))) : slot0;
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
    list = all.slice(-Math.max(1, Math.floor((area.w - gut) / slot + 1e-9)));
    objs = list;
  }
  // (y0 .. y1: the candles' box; fit: the prices at its top and
  // bottom were the scale fitted to what is in the window, price: those of its own scale as drawn, null when it fits)
  // (grip: from here to the chart's right edge a finger stretches the price scale: as wide as the scale of round numbers, also when it is not drawn)
  const seenView = V ? { ...V, n: all.length, slot0, x0: area.x, x1: right, y0: area.y, y1: area.y + area.h, grip: area.x + area.w - scaleW, fit: null } : undefined;
  if (!list.length || !(area.h > 0)) {
    text(c, 'no data yet', r.x + r.w / 2, r.y + r.h / 2, ps, COLORS.na, { align: 'center', maxW: r.w * 0.9 });
    const badgeEnd = statusAt(c, ch, head, ls, labelW, 0, ex.status);
    tenAt(c, ex.ten, head, ls, labelW, 0, badgeEnd);
    midlineAt(c, ex.midline, head, ls, labelW, badgeEnd);
    return seenView;
  }
  // newest candle at the right edge (moved right by the view's offset: `edge` is then off the chart)
  const shift = V ? V.offset * slot : 0, edge = right + shift;
  const midOf = (i) => right - (objs.length - 1 - i) * slot - slot / 2 + shift;
  // the ranges seen: from their first candle shown (x0; own candles up to x1; began: that is where the range began) on to
  // the right edge while they run, to the breakout candle's middle once broken (xEnd)
  // (edge: the outline's own colour, of the one that broke last)
  const latest = lastBroken(ch.ranges);
  const drawn = (ch.ranges ?? []).map((r) => {
    const span = rangeSpan(objs, r);
    if (!span) return null;
    const x0 = Math.max(area.x, span.i0 < 0 ? area.x : midOf(span.i0) - slot / 2);
    const x1 = span.i1 < 0 ? area.x : midOf(span.i1) + slot / 2;
    const xEnd = span.iOut >= 0 ? midOf(span.iOut) : span.out ? x1 : edge;
    return xEnd > x0 ? { r, span, runs: !span.out, edge: span.out && r === latest ? lastEdge(r, ch.left) : null, x0, x1, xEnd, began: span.i0 >= 0 && midOf(span.i0) - slot / 2 >= area.x - 1e-6 } : null;
  }).filter(Boolean);
  // the latest CHoCH and BOS lines whose breaking candle is shown (of the M5 card's, also those further back: `early`, at the left edge)
  const marks = (ch.lines ?? []).map((b) => ({ b, span: lineSpan(objs, b, midOf, area) })).filter((m) => m.span);
  // with a view, only what is in the window sets the price scale and gets a word (the rest is clipped away)
  const inView = (x0, x1) => !V || (x1 >= area.x && x0 <= right);
  let hi = -Infinity, lo = Infinity;
  for (const b of list) { if (b.h > hi) hi = b.h; if (b.l < lo) lo = b.l; }
  for (const { r: rg, x0, xEnd } of drawn) if (inView(x0, xEnd)) { hi = Math.max(hi, rg.hi); lo = Math.min(lo, rg.lo); } // a box drawn is whole on the scale
  for (const { b, span } of marks) if (!span.early && inView(span.x0, span.x1)) { hi = Math.max(hi, b.price); lo = Math.min(lo, b.price); } // and a line drawn
  const lvP = LV ? levelPlan(LV, hi, lo) : null; // the key level: on the scale (within LEVEL_CAP_ATR of the candles), else only its label at the edge
  if (lvP?.scale) { hi = Math.max(hi, LV.price); lo = Math.min(lo, LV.price); }
  if (!(hi > lo)) { hi += 1; lo -= 1; }
  ({ hi, lo } = rangeScale(drawn.filter((d) => inView(d.x0, d.xEnd)), { hi, lo }, area.h, line)); // and the outlines of the boxes
  if (ex.meter && area.h > 2 * line) ({ hi, lo } = edgeRoom(marks, { hi, lo }, (EDGE_WORD * line) / area.h)); // and the words of breaks further back, at the edge their price is beyond
  // the M5 card's ADX depths (undefined: the chart as ever): their lines; room for them and for the row at the top left, only what is missing
  const AX = ex.adx ? adxPlan(c, ex.adx, { all, i0: all.length - objs.length, midOf, slot, slot0, area, right, line,
    tops: new Set(drawn.filter((d) => d.span.out).map((d) => d.span.out.t)),
    lines: [...(lvP?.scale ? [{ price: LV.price, x0: area.x }] : []), ...marks.filter(({ span }) => !span.early && inView(span.x0, span.x1)).map(({ b, span }) => ({ price: b.price, x0: span.x0 }))] }) : null;
  if (AX) ({ hi, lo } = adxScale(AX, { hi, lo }));
  // with a view, the chart may have a price scale of its own (priceView: stretched or squeezed on the price scale,
  // moved up or down with a finger on the chart): everything on the chart is drawn on it; the top line, the
  // rows at the top left and the lines under the chart stay where they are; what leaves the chart's box is clipped
  const fit = { hi, lo }, own = V ? priceView(V.price, fit) : null;
  if (own) ({ hi, lo } = own);
  if (V) Object.assign(seenView, { fit, price: own });
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  const onChart = (y) => !V || (y >= area.y && y <= area.y + area.h);
  // a break further back whose price is off the chart: no arrow at its price, only its word at that edge
  for (const { b, span } of marks) if (span.early) span.far = !(py(b.price) >= area.y && py(b.price) <= area.y + area.h);
  // top right: the time left until the running candle closes; between it and the label: the status badge
  // (beside the ten engines it is drawn CLOCK as big, and everything here still counts with its usual width: nothing else moves)
  const leftMost = Math.max(0, head.w - labelW - ls), leftAt = (k) => text(c, leftText(ch.left), head.x + head.w, hy, ls * k, COLORS.text, { align: 'right', maxW: leftMost * k });
  const leftW = !Number.isFinite(ch.left) ? 0 : !ex.ten ? leftAt(1) : (leftAt(CLOCK), Math.min(measure(c, leftText(ch.left), ls), leftMost));
  const badgeEnd = statusAt(c, ch, head, ls, labelW, leftW, ex.status);
  if (ex.meter) { // what has no side, between them
    const air = 0.4 * ls, cx = head.x + head.w / 2, end = badgeEnd ?? cx;
    drawQuiet(c, ex.meter, { left: { x0: head.x + labelW + 1.2 * air, x1: 2 * cx - end - air }, right: { x0: end + air, x1: head.x + head.w - Math.max(leftW, measure(c, '0:00', ls)) - air }, y: hy, size: 0.46 * ls }, { text, measure, vol: (v, x, y, size, maxW) => volLine(c, v, x, y, size, maxW, text) });
  }
  // with a view, what lies on the candles is clipped to the window (a candle or a box half scrolled off is cut at the edge)
  const clipOn = () => { if (!V) return; c.save(); c.beginPath(); c.rect(area.x, area.y, right - area.x, area.h); c.clip(); };
  const clipOff = () => { if (V) c.restore(); };
  clipOn();
  const rangeG = { py, line, slot, levelY: lvP?.scale ? py(LV.price) : null };
  for (const d of drawn) rangeBack(c, d, rangeG);
  clipOff();
  if (lvP?.scale) { // behind the candles (with a view, clipped to the chart's box: it may be moved off it)
    if (V) { c.save(); c.beginPath(); c.rect(area.x, area.y, area.w, area.h); c.clip(); }
    levelLine(c, LV, py(LV.price), area.x, area.x + area.w, line);
    if (V) c.restore();
  }
  // the lines on the chart (what a word keeps clear of): the ranges', the key level's, the trendlines', the structure's
  const level = (y, x0, x1, b = null) => ({ x0, x1, y0: y, y1: y, b });
  const rules = [
    ...drawn.flatMap(({ r: g, runs, x0, xEnd }) => { // (an edge is thick: both its sides)
      const { top, bottom } = rangeEdges(g, runs, rangeG), half = rangeEdge(line, runs) / 2;
      return [top - half, top + half, bottom - half, bottom + half, py(g.poc)].map((y) => level(y, x0, xEnd));
    }),
    ...(lvP?.scale ? [level(py(LV.price), area.x, area.x + area.w)] : []),
    ...marks.filter(({ span }) => !span.early).map(({ b, span }) => level(py(b.price), span.x0, span.x1, b)),
  ];
  const adx = AX && adxPlace(AX, py, ADX_COLORS);
  clipOn();
  const FV = ex.five && (!V || V.offset < 1) ? ex.five : null; // the five-minute call: of now, not over older candles the dashboard is scrolled back to
  if (adx) adxLines(c, adx, AX); // the depths' lines, behind everything that is drawn on the candles
  const egG = EG || IN ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line } : null;
  if (egG) for (const f of [IN, EG]) engulfBack(c, f, egG); // the candle patterns' frames, behind the patterns and the candles
  const dbG = DB ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line, left: ch.left } : null;
  if (dbG) doubleBack(c, DB, dbG); // the double top / bottom, behind the trendlines and the candles
  const cpG = CP ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line, left: ch.left } : null;
  if (cpG) patternBack(c, CP, cpG); // the head & shoulders or another pattern, behind the trendlines and the candles
  const tlG = TL ? { list: objs, running: ch.running, midOf, py, area, right: edge, slot, line, left: ch.left } : null;
  if (tlG) trendBack(c, TL, tlG); // the micro trendlines, behind the candles
  const HT = ex.heat && ex.odds !== undefined ? ex.heat : null;
  if (HT) overheatGlow(c, HT, { objs, midOf, slot, py, area, right, line, spill: !shift }); // Overheat: the run's candles glow, behind them
  const SM = ex.smcSignal ? smcPicture(ex.smcSignal, !V || V.offset < 1) : null, smG = SM ? { py, midOf, objs, list, area, from, right, slot, line, text, measure, roundRect, alpha } : null; // SMC Confluence (its chart parts are of now too)
  if (SM) SM.back(c, smG); // its zone, behind the candles
  if (ex.absorb && lvP?.scale) absorbWall(c, ex.absorb.M5, { y: py(LV.price), objs, midOf, slot, area, line }); // what came at the key level: a wall on its line, right behind the candles
  // each range's outline and its POC line (its strongest price), the hollow marks of its failed
  // breakouts and the mark on its breakout candle
  for (const d of drawn) {
    const { r: rg, span } = d;
    rangeFront(c, d, rangeG);
    for (const f of failedOf(rg)) {
      const k = objs.findIndex((b) => b.t === f.t);
      if (k >= 0) breakoutMark(c, objs[k], midOf(k), f.dir, py, area, line, true);
    }
    if (span.iOut >= 0) breakoutMark(c, objs[span.iOut], midOf(span.iOut), span.out.dir, py, area, line);
  }
  if (tlG) trendFront(c, TL, tlG); // their marks, under the structure lines and words
  if (dbG) doubleFront(c, DB, dbG); // its marks, under the structure lines and words
  if (cpG) patternFront(c, CP, cpG); // its marks, as the double tops'
  const news = adx ? adxNews(adx, AX, ch.left) : []; // what comes or goes in the running candle, and how likely it stays so
  if (adx) adxDots(c, adx, AX, COLORS.bg, news); // where the depths' sides started and ended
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
  // at the chart's top left the volatility's row, under it the M1 and M15 trendlines in two rows of words, under them their ranges in two (undefined: none, the chart as ever)
  const taken = [], vs = VOL_SIZE * line, vy = area.y + TL_ROW.y * line;
  if (ex.vol !== undefined) taken.push({ x0: area.x, x1: area.x + volLine(c, ex.vol, area.x, vy, vs, right - area.x, rimmed), y0: area.y, y1: vy + vs / 2 });
  // (right before their M1 / M15 which way each leans: the rows begin that much further right; undefined: at the edge, as ever)
  const beside = ex.rowLean ? { ...area, x: area.x + leanRoom(c, { line, measure }) } : area;
  const rowsEnd = ex.trendlineRows ? trendlineRows(c, ex.trendlineRows, { area: beside, right, line, measure, text: rimmed, colors: ADX_COLORS }) : null;
  if (rowsEnd) taken.push({ x0: area.x, x1: rowsEnd.x1, y0: area.y, y1: rowsEnd.y1 });
  const rangesEnd = ex.rangeRows ? rangeRows(c, ex.rangeRows, { area: beside, right, line, measure, text: rimmed, plain: text, colors: ADX_COLORS }) : null;
  if (rangesEnd) taken.push({ x0: area.x, x1: rangesEnd.x1, y0: area.y, y1: rangesEnd.y1 });
  if (ex.rowLean) rowLean(c, ex.rowLean, [rowsEnd && 'trendline', rangesEnd && 'range'], { area, line, measure, text: rimmed, colors: ADX_COLORS });
  // under them the regular divergences of M1, M5 and M15 in three rows more
  if (ex.divRows) taken.push(divergenceRows(c, ex.divRows, { area, beside, right, line, measure, text: rimmed, plain: text, colors: ADX_COLORS }));
  const whaleAt = ex.foot !== undefined && ex.whale ? whalePlace({ area, line }) : null, under = whaleAt?.row ?? 0; // the Whale Tracker: the row under the Footprint's column (also while that is not known), and the lines it takes there
  const eventAt = ex.event ? eventPlace(c, ex.event, { area, from, line, lower: under, vol: ex.vol !== undefined ? { x1: taken[0].x1, y: vy } : null }, measure) : null; // the Event Risk Clock: in the Footprint's strip, no room of the chart
  if (eventAt && !eventAt.tile) taken.push(eventAt); // (a chart too low for that: after the volatility's row, as one of the rows)
  // the key level's label: on its line, clear of those rows; every other word keeps clear of it
  // (on the chart's own price scale, a line that is off the chart: its label at that edge, as for a level beyond the scale)
  const lvAt = lvP?.scale && own && !onChart(py(LV.price)) ? { ...lvP, scale: false, side: py(LV.price) < area.y ? 1 : -1 } : lvP;
  const oddsAt = ex.odds !== undefined && leftW ? oddsPlace(c, { right: Math.min(head.x + head.w, right - 0.02 * line), clock: measure(c, '0:00', ls), top: area.y, line }, measure) : null;
  const poolAt = ex.liquidity !== undefined && oddsAt ? liquidityPlace(c, { odds: oddsAt, line }, measure) : null;
  const fireAt = HT && oddsAt ? overheatPlace({ beside: poolAt ?? oddsAt, line }) : null; // Overheat: only while it is hot
  // the price now: a line across the chart, drawn after all the rest (with a view, only while it is on the scale of the candles shown); what is written makes room for it
  const priceY = Number.isFinite(ch.price) ? py(ch.price) : NaN;
  const priced = Number.isFinite(ch.price) && ch.running && (!V || (priceY >= area.y && priceY <= area.y + area.h));
  const now = priced ? priceRoom(priceY, objs.at(-1), { py, area, line }) : null;
  const tab = LV ? levelTab(c, LV, lvAt, { now, y: py(LV.price), area: ex.meter && SM ? { ...area, h: area.h - 0.16 * line } : area, right, line, rows: taken, touch: ex.touch ?? null, clear: fireAt ? { ...fireAt, x1: (poolAt ?? fireAt).x1 } : poolAt }) : null;
  if (tab) tab.stemBy = beside.x - area.x; // (its stem stays in the gap after the rows' M1 and M15, which stand that much further right)
  // the Close Odds right under the time left, Draw on Liquidity left of it and Overheat left of both: every word and plate keeps clear of their places (that label never comes so far as the first, and turns under the rows before the others)
  if (oddsAt) taken.push(oddsAt);
  if (poolAt) taken.push(poolAt);
  if (fireAt) taken.push(fireAt);
  const absorbAt = ex.absorb ? absorbPlace(c, ex.absorb, { now, tab, area: ex.meter && SM ? { ...area, h: area.h - 0.06 * line } : area, right, line, rows: taken }) : null; // the level on M1 to H4: a small row at its label
  const topWords = tab && tab.y0 < area.y + 2 * line ? [...taken, tab] : [...taken]; // (what the five-minute call's plate at the top right keeps clear of; the CHoCH / BOS words are added to `taken` below)
  if (tab) taken.push(tab);
  if (absorbAt) { taken.push(absorbAt); if (absorbAt.y0 < area.y + 2 * line) topWords.push(absorbAt); }
  const solid = (e) => list.flatMap((b, i) => { // the candles' boxes, e more at every side
    const m = midOf(i0 + i), bx = Math.max(1, slot * CANDLE_BODY) / 2 + e, wx = Math.max(1, slot * WICK_BODY / 4) / 2 + e;
    return [{ x0: m - bx, x1: m + bx, y0: py(Math.max(b.o, b.c)) - e, y1: py(Math.min(b.o, b.c)) + e }, { x0: m - wx, x1: m + wx, y0: py(b.h) - e, y1: py(b.l) + e }];
  });
  if (SM) taken.push(...SM.place(c, Object.assign(smG, { now, solid: solid(CANDLE_EDGE * line), rimmed, taken: [...taken], topWords, tiles: [tab, absorbAt, oddsAt, poolAt, fireAt].filter(Boolean), foot: ex.foot || whaleAt, event: eventAt, lower: ex.meter ? smcOver(area.h / line) : under, five: FV, breaks: ex.breaks }))); // what SMC Confluence takes on the chart, clear of all of that: the CHoCH / BOS words keep clear of it
  const BW = ex.breaks ? { now, py, midOf, objs, area, right, slot, line } : null, breakClear = [tab, absorbAt, oddsAt, poolAt, fireAt].filter(Boolean); // the Break Watch: its beads under the key level's label, its words clear of it
  if (BW) taken.push(...breakPlaces(c, ex.breaks, BW, { taken: breakClear, measure })); // (and the CHoCH / BOS words clear of its)
  const wordArea = gut ? { ...area, w: area.w - gut } : area; // the words stay out of the price column
  // (with a view: a word only for a line in the window, centred on its part there)
  const worded = !V ? marks : marks.filter(({ b, span }) => span.early || (inView(span.x0, span.x1) && onChart(py(b.price))))
    .map(({ b, span }) => ({ b, span: { ...span, x0: Math.max(span.x0, area.x), x1: Math.min(span.x1, right) } }));
  const profiles = drawn.filter((d) => d.x1 > d.x0).map((d) => ({ x0: d.x0, x1: Math.min(d.x0 + profileWidth(d.x0, d.xEnd, slot), d.x1), y0: py(d.r.hi), y1: py(d.r.lo) }));
  const boxes = worded.some(({ b }) => b.level) ? solid(0).concat( // the candles (and the volume profiles), for the words to keep clear of
    profiles, now ? [now.candle] : []) : []; // (and the line at the price now)
  if (BW) { // (under those words; with the meter never in the strip left of the candles)
    const cut = ex.meter && !V; if (cut) { c.save(); c.beginPath(); c.rect(area.x, 0, ex.width - area.x, area.y + area.h + line); c.clip(); }
    clipOn(); breakBeads(c, ex.breaks, BW); clipOff(); if (cut) c.restore();
  }
  structureWords(c, worded, { py, area: wordArea, line, taken, candles: boxes, lines: [...rules, ...(tlG ? trendSegments(TL, tlG) : []), ...(adx ? adxSegments(adx) : [])], colors: COLORS, text: boxes.length ? rimmed : text, measure });
  if (tab) tabFront(c, LV, tab, line);
  if (absorbAt) absorbRow(c, ex.absorb, absorbAt, line, { text, roundRect, colors: { plate: LEVEL_COLORS.tab, rim: alpha(tab.tone, 0.45), name: COLORS.muted, line: LEVEL_COLORS.line } });
  // the dashboard's price scale: round numbers in the column, clear of the key level's line
  // (hi and lo: the prices at the box's top and bottom)
  if (V && scaled) priceScale(c, { py, pxPer: area.h / (hi - lo), hi, lo, area, gut, line, levelY: lvAt?.scale ? py(LV.price) : null, priceY: priced ? priceY : null });
  if (BW) breakWords(c, ex.breaks, BW, { taken: breakClear, text, measure, roundRect });
  const behind = (at) => list.some((b, i) => { const m = midOf(i0 + i); return m + slot / 2 > at.x0 && m - slot / 2 < at.x1 && py(b.h) < at.y1 && py(b.l) > at.y0; }); // a candle reaches up to a tile
  if (oddsAt && ex.odds) oddsTile(c, ex.odds, oddsAt, line, behind(oddsAt), { text, rimmed, measure, roundRect });
  if (poolAt && ex.liquidity) liquidityTile(c, ex.liquidity, poolAt, line, behind(poolAt), { text, rimmed, measure, roundRect });
  if (fireAt) overheatTile(c, HT, fireAt, line, behind(fireAt), fuseOf(HT, objs.at(-1), ch.left), { roundRect });
  if (SM) SM.front(c, smG); // its marks and its plate, its layers in the gap below the candles
  const plate = { area, right, line, words: topWords, text, measure, roundRect, alpha };
  const plateAt = FV ? fiveFront(c, FV, plate) : null; // the five-minute call: its plate
  // each pattern's name, right at its shape, clear of all of that (the running candle: its whole column, so that no name jumps with a trade)
  const named = [dbG && doubleSpots(DB, dbG), cpG && patternSpots(CP, cpG), egG && frameSpots(EG, egG), egG && frameSpots(IN, egG)].filter(Boolean);
  let names = [];
  if (named.length) {
    const column = (b, i) => { const m = midOf(i0 + i), bx = Math.max(1, slot * CANDLE_BODY) / 2, wx = Math.max(1, slot * WICK_BODY / 4) / 2; // (body and wick)
      return ch.running && i0 + i === objs.length - 1 ? [{ x0: m - bx, x1: m + bx, y0: area.y, y1: area.y + area.h }]
        : [{ x0: m - bx, x1: m + bx, y0: py(Math.max(b.o, b.c)), y1: py(Math.min(b.o, b.c)) }, { x0: m - wx, x1: m + wx, y0: py(b.h), y1: py(b.l) }]; };
    names = patternNames(c, named, { area: wordArea, line, taken: [...taken, ...(plateAt ? [plateAt] : [])], candles: [...list.flatMap(column), ...(now ? [now.candle] : [])],
      lines: [...rules, ...(tlG ? trendSegments(TL, tlG) : []), ...(adx ? adxSegments(adx) : [])], text: rimmed, measure });
  }
  // how sure each trend line is, in it near its head: clear of all of that (none of it moves for a number)
  if (adx) adxTrust(c, adx, AX, [...taken, ...(plateAt ? [plateAt] : []), ...names].filter(Boolean), { text, measure, font }, news);
  if (ex.move) moveBar(c, ex.move, { box: { x0: right, x1: ex.width, y0: area.y, y1: area.y + area.h }, py, line }, { roundRect }); // the Expected Move, right of the candles
  if (poolAt && ex.liquidity) liquidityHeads(c, ex.liquidity, { x: right, x1: ex.width, y0: area.y, y1: area.y + area.h, py, line }); // where the two pools are, there too
  if (ex.foot) footColumn(c, ex.foot, { area, line, more: under }, { text, measure, roundRect }); // the Footprint, left of the candles
  if (SM) SM.strip(c, smG); // SMC Confluence's count and %, left of the candles at the bottom
  if (whaleAt) whaleRow(c, ex.whale, whaleAt, line, { text, measure }); // the Whale Tracker, its third row
  if (eventAt) eventMark(c, ex.event, eventAt, line, { text, measure, roundRect }); // the Event Risk Clock, under it
  tenAt(c, ex.ten, head, ls, labelW, leftW, badgeEnd); // the ten snap-back engines, on the top line, over everything of the chart
  midlineAt(c, ex.midline, head, ls, labelW, badgeEnd); // the Midline's two cards, on the badge's other side
  if (ex.stretch) { // the Stretch Channels: on the candles only the line of the newest divergence, the rest in their strip under the chart
    const G = { py, midOf, objs, area, edge: r.x, right, slot, line, text, measure };
    clipOn(); stretchTie(c, ex.stretch, G); clipOff();
    const at = stretchStrip(c, ex.stretch, G, ex.pick); if (seenView) seenView.stretch = { ...at, mid: midOf(objs.length - 1), t: objs.at(-1).t };
  }
  // the candles over everything of the chart: no line, mark, word, tile or plate ever hides one, however small the picture is
  clipOn();
  candles(c, list, { midOf: (i) => midOf(i0 + i), py, slot, line, box: { x0: area.x, x1: right, y0: area.y, y1: area.y + area.h } });
  clipOff();
  if (priced) priceLine(c, priceY, area, line); // and the line at the price now over them: nothing hides it
  return seenView;
}

/** With the meter: the room (in lines) a word at the chart's top or bottom edge takes, so that no candle stands on it. */
const EDGE_WORD = 0.52;
/** The price scale { hi, lo } with room at the top or the bottom, a share k of the chart's height, for the breaks further back (`early`) whose price is beyond it there. */
function edgeRoom(marks, { hi, lo }, k) {
  const out = marks.filter(({ span }) => span.early).map(({ b }) => b.price), top = out.some((p) => p > hi) ? k : 0, low = out.some((p) => p < lo) ? k : 0, per = (hi - lo) / (1 - top - low);
  return { hi: hi + top * per, lo: lo - low * per };
}
/** With the meter: how far under the chart's top (in lines) SMC Confluence's column may begin in a chart h lines high: it stands low down, as large and in the same form as under the Footprint's column, which stood over it: in a high chart all of it, else the arrows and the bar alone. */
const smcOver = (h) => (h >= 7.1 ? FOOT_END + WHALE_SIZE.row : Math.max(0, h - 1.62));

/** The candles' dark edge: this share of a line's height at each side (2 px in a 1280 × 720 picture). */
export const CANDLE_EDGE = 0.025;

/**
 * The candles (list, newest last; midOf(k): the middle of list[k]; box: the candles' box, which the ground never leaves): first the ground of all of them, dark and a thin edge wider,
 * then one path and one fill per colour. The ground keeps a candle apart from a plate or a line of its own colour behind it, and
 * in a dimmed picture (the data is not live: the candles are see-through) nothing shines through one.
 */
function candles(c, list, { midOf, py, slot, line, box }) {
  const body = Math.max(1, slot * CANDLE_BODY), wick = Math.max(1, Math.max(1, slot * WICK_BODY) / 4);
  const bars = { bull: [], bear: [], na: [] };
  list.forEach((b, i) => {
    const mid = midOf(i);
    const top = py(Math.max(b.o, b.c)), bot = py(Math.min(b.o, b.c));
    bars[b.c > b.o ? 'bull' : b.c < b.o ? 'bear' : 'na'].push(
      [mid - wick / 2, py(b.h), wick, Math.max(1, py(b.l) - py(b.h))],
      [mid - body / 2, top, body, Math.max(1, bot - top)],
    );
  });
  const fill = (rects, color) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y, w, h] of rects) c.rect(x, y, w, h);
    c.fill();
  };
  const was = c.globalAlpha, e = CANDLE_EDGE * line;
  c.globalAlpha = 1;
  fill(Object.values(bars).flat().map(([x, y, w, h]) => {
    const x0 = Math.max(box.x0, x - e), x1 = Math.min(box.x1, x + w + e), y0 = Math.max(box.y0, y - e), y1 = Math.min(box.y1, y + h + e);
    return [x0, y0, x1 - x0, y1 - y0];
  }).filter(([, , w, h]) => w > 0 && h > 0), COLORS.bg);
  c.globalAlpha = was;
  for (const [tone, rects] of Object.entries(bars)) if (rects.length) fill(rects, COLORS[tone]);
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
 * and on it one label with all there is to say, in one row.
 *  - The line is violet and dashed (a dash pattern and a width per state, so it is told from the
 *    ranges' blue outlines, their POC and the green / red structure lines without the colour: with
 *    some kinds of colour vision violet and blue look alike). Behind the candles: it never hides one.
 *  - The label (levelTab) stands on the line at the chart's left, where the oldest candles are (they are drawn over it): the names the level is made of,
 *    three dots for its importance (as many filled as it has), its state, its price and its distance in ATR (or, when it is known, the chance to touch it: src/ui/touchDraw.js). Its
 *    letters are the smallest of the picture (0.3 line); too wide, the names after the first go, then the distance.
 *    It never lies on the rows at the top left: a line right under them has it at their edge, a line among them
 *    further right, or, with no room there, under them on a short stem. The newest quarter of the chart stays free of it.
 *  - The level is on the price scale when it is within the candles or LEVEL_CAP_ATR of them; farther
 *    out there is no line, only the label at the chart's top (or bottom) edge with an arrow,
 *    so one far level never flattens the candles.
 */
export const LEVEL_COLORS = Object.freeze({ line: '#b48cff', ink: '#f3edff', dim: '#8d7bb8', name: '#c7b3f2', tab: 'rgba(22,17,38,0.88)' });
/** The dashboard's price column is never wider than this share of the chart. */
export const LEVEL_GUTTER = 0.135;
/** A level this far (ATR) beyond the candles still widens the price scale to its true place; farther it gets only its label at the edge. */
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
/** Where a level is against the candles' price span: on the scale, or (farther than LEVEL_CAP_ATR beyond) only its label; side +1 above, −1 below. */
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

/** The label (in lines): its letters, its height, the room at its ends, the gap between two parts. */
const TAB = Object.freeze({ size: 0.3, height: 0.44, pad: 0.1, gap: 0.16 });
/** The part of the chart's width it stays in when it stands further right, and the widest it gets. */
const TAB_REACH = 0.75, TAB_WIDEST = 0.62;

/**
 * Where the key level's label stands and what it says: { x0, x1, y0, y1, parts, arrow, stem }.
 * P: levelPlan's; y: the line's height; rows: the boxes of the rows at the chart's top left, which it never lies on.
 * touch: the chance to touch the level, whole % (src/ui/touchDraw.js): it stands in the distance's place; null: the distance as ever.
 * clear: a tile's box (src/ui/liquidityDraw.js), or null: beside the rows the label would lie on it: it hangs under them instead.
 * now: the line at the price now (priceRoom's), or null: where it would cross the label, this stands right under its level's line (a support; over it at a resistance) or on the other side.
 * arrow: ±1 off the scale (there is no line: the label stands at that edge); stem: the line's height when the label hangs under the rows.
 */
function levelTab(c, lv, P, { y, area, right, line, rows, touch, clear = null, now = null }) {
  const size = TAB.size * line, h = TAB.height * line, pad = TAB.pad * line, gap = TAB.gap * line;
  const state = lv.st === 'REJECT' && lv.dev ? 'REJECT?' : lv.st, tone = lv.st === 'BROKEN' ? LEVEL_COLORS.dim : LEVEL_COLORS.line;
  const arrow = P.scale ? 0 : P.side, lead = arrow ? size + 0.5 * gap : 0;
  let parts, w;
  for (const [n, far] of [[3, true], [2, true], [1, true], [1, false]]) {
    parts = [[lv.tags.slice(0, n).join('·'), LEVEL_COLORS.name], [null], [state, tone], [levelPrice(lv.price), LEVEL_COLORS.ink], ...(touch !== null ? [[touch]] : far ? [[`${Math.abs(lv.d).toFixed(1)} ATR`, COLORS.muted]] : [])]
      .map(([s, color]) => ({ s, color, w: s === null ? 1.38 * size : s === touch ? touchWidth(c, s, size, measure) : measure(c, s, size) })); // (null: the dots)
    w = 2 * pad + lead + parts.reduce((sum, q) => sum + q.w, 0) + gap * (parts.length - 1);
    if (w <= TAB_WIDEST * (right - area.x)) break;
  }
  const lowest = area.y + area.h - h, under = Math.max(area.y, ...rows.map((o) => o.y1)) + 0.04 * line; // right under the rows
  let x0 = area.x, y0 = Math.min(Math.max(y - h / 2, area.y), lowest), stem = null;
  if (arrow) y0 = arrow > 0 ? under : lowest;
  else if (y0 < under && y >= under) y0 = under; // the line still runs through it
  else if (y0 < under && rows.length) {
    const end = Math.max(...rows.filter((o) => o.y1 > y0).map((o) => o.x1), area.x) + 0.25 * line;
    x0 = area.x + Math.ceil((end - area.x) / line) * line; // (a whole line at a time: it does not creep with the rows' digits)
    if (x0 + w > area.x + TAB_REACH * (right - area.x) || (clear && x0 + w > clear.x0 - 0.04 * line && x0 < clear.x1 && y0 < clear.y1 + 0.04 * line && y0 + h > clear.y0)) { x0 = area.x; y0 = under; stem = y; }
  }
  y0 = Math.min(y0, lowest);
  if (now) { // (a step that leaves every price at the label's first place free)
    const step = (h + now.at.y1 - now.at.y0) * (['RES', 'BSL'].includes(lv.role) ? -1 : 1), at = (top) => ({ x0, x1: x0 + w, y0: top, y1: top + h });
    y0 = clearOfPrice([at(y0), ...[y0 + step, y0 - step].filter((top) => top >= area.y && top <= lowest).map(at).filter((b) => ![...rows, ...(clear ? [clear] : [])].some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0))], now).y0;
  }
  return { x0, x1: x0 + w, y0, y1: y0 + h, parts, arrow, stem, size, tone, lead, touch };
}

/** Draws the label over its line: a dark tab with a violet rim, so what is behind it does not disturb its letters. */
function tabFront(c, lv, tab, line) {
  const { x0, x1, y0, y1, size, tone } = tab, cy = (y0 + y1) / 2, rim = Math.max(1.5, 0.024 * line);
  if (tab.stem !== null) { c.fillStyle = tone; c.fillRect(x0 + tab.stemBy + measure(c, 'M15', TL_ROW.size * line) + 0.2 * TL_ROW.size * line - rim / 2, tab.stem, rim, y0 - tab.stem); } // (in the gap after the rows' M1 and M15)
  roundRect(c, x0, y0, x1 - x0, y1 - y0, 0.1 * line);
  c.fillStyle = LEVEL_COLORS.tab; c.fill();
  if (tab.touch !== null) { touchStrip(c, tab, line, tab.touch, { roundRect }); roundRect(c, x0, y0, x1 - x0, y1 - y0, 0.1 * line); }
  c.strokeStyle = alpha(tone, 0.9); c.lineWidth = rim; c.stroke();
  let x = x0 + TAB.pad * line;
  if (tab.arrow) levelArrow(c, x + 0.5 * size, cy, 0.72 * size, tab.arrow > 0);
  x += tab.lead;
  for (const q of tab.parts) {
    if (q.s === null) levelDots(c, x, cy, size, lv.str);
    else if (q.s === tab.touch) touchPart(c, x, cy, size, q.s, { text });
    else text(c, q.s, x, cy, size, q.color);
    x += q.w + TAB.gap * line;
  }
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
 * of the picture), never wider than LEVEL_GUTTER of the chart. The widest price: the highest of the candles, the price now and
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
 * (scaleStep) between lo and hi, right-aligned, in the muted grey, at its price's
 * height. Only labels wholly inside the area, clear of the key level's line (levelY) and of the
 * price line (priceY, as a trading chart hides the labels by the price now).
 */
function priceScale(c, { py, pxPer, hi, lo, area, gut, line, levelY, priceY }) {
  const size = SCALE_SIZE * line, step = scaleStep(pxPer, SCALE_GAP * size);
  if (!step || !(gut > 8)) return;
  const d = scaleDecimals(step), xr = area.x + area.w - 3, half = 0.5 * size, clear = 0.3 * size;
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * step; k++) {
    const p = k * step, y = py(p);
    if (y - half < area.y || y + half > area.y + area.h) continue;
    if ([levelY, priceY].some((q) => q != null && Math.abs(y - q) < half + clear)) continue; // a line would cross it
    text(c, p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), xr, y, size, COLORS.muted, { align: 'right', maxW: gut - 8 });
  }
}

/** The trend line's model, its timeframes and its height in lines (src/ui/adxCard.js). */
export { trendOf, TREND_ROW, TREND_H };
/**
 * The trend engine's own colours, on its line and on the chart: bullish teal and bearish coral (told apart with every kind
 * of colour vision, unlike green / red; ▲ / ▼ say it too), slate for no side, amber for a side running out.
 * Numbers in the text ink, the labels quiet: a colour always means a side. sure: the rim and the core of a CONFIRMED one; onSide:
 * the ink on a box filled with a side's colour.
 */
export const TREND_COLORS = Object.freeze({
  bull: '#12b5a0', bear: '#ff5c5c', na: '#8a93a6', warn: '#f5b83d', text: '#f2f5fa', label: '#7f8aa3',
  sure: '#ffffff', onSide: '#04120f',
});
/** The same for the lines on the chart (src/ui/adxDraw.js), with the ground they fade into. */
const ADX_COLORS = Object.freeze({ ...TREND_COLORS, bg: COLORS.bg });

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

/* ---------- the RSI engine (src/analyzers/rsi.js) ---------- */

/** The RSI lines' colours: green / red a side (as the E / I line), amber a side running out, slate none; labels quiet. */
export const RSI_COLORS = Object.freeze({
  bull: COLORS.bull, bear: COLORS.bear, warn: COLORS.poc, na: COLORS.na, text: COLORS.text, muted: COLORS.muted,
  label: TREND_COLORS.label, info: COLORS.info, dim: 'rgba(255,255,255,0.16)',
});
const rsiSide = (d) => RSI_COLORS[d > 0 ? 'bull' : d < 0 ? 'bear' : 'na'];
const who = (s) => (s > 0 ? 'BUYERS' : 'SELLERS');
/**
 * The states' words and colour (dir: the side the setup is about): green / red a side, amber a momentum gone weak, slate none.
 * An entry says what happened, not what to do: in the five-minute bet it was right less than half the time (research/rsi/README.md).
 */
export const RSI_STATES = Object.freeze({
  none: { word: () => 'NO COMMON SIDE', color: () => RSI_COLORS.na },
  waiting: { word: () => 'WAIT PULLBACK', color: (d) => rsiSide(d) },
  pullback: { word: () => 'PULLBACK RUNS', color: (d) => rsiSide(d) },
  entry: { word: () => 'PULLBACK TURNED', color: (d) => rsiSide(d) },
  setup: { word: (d) => `${d > 0 ? 'BUY' : 'SELL'} SETUP`, color: (d) => rsiSide(d) },
  running: { word: () => 'MOMENTUM ON', color: (d) => rsiSide(d) },
  weak: { word: () => 'MOMENTUM WEAK', color: () => RSI_COLORS.warn },
  cancelled: { word: () => 'SETUP CANCELLED', color: () => RSI_COLORS.na },
});
/** Why a setup was cancelled. */
export const RSI_REASONS = Object.freeze({ deep: 'TOO DEEP', long: 'TOO LONG', structure: 'E TURNED', trend: 'TREND TURNED' });
/**
 * What the state chip's width is measured from: the words the line had before its pullback states. The volume line's chip
 * is as wide and both lines shrink together, so these stay as they are whatever the line says; its words are fitted in.
 */
const RSI_WIDEST = Object.freeze({
  words: Object.freeze([1, -1].flatMap((s) => [`STRONG ${who(s)}`, ...['LEAD', 'WEAKENING', 'EARLY EXH', 'EXHAUSTED', 'PULLBACK', 'RECOVERING', 'RESUMED'].map((w) => `${who(s)} ${w}`)]).concat('MIXED MOMENTUM', 'RSI UNKNOWN')),
  stages: Object.freeze(['DEVELOPING', 'STRENGTHENING', 'PENDING', 'CONFIRMED', 'FADING', 'INVALIDATED', 'TREND', 'WATCH', 'NO SIDE', 'NO DATA']),
});

/**
 * How much taller a picture of base height `base` is made for `lines` engine lines (RSI, volume; a part of a line too, for the meter: METER_LINES)
 * above the trend line, so its chart keeps its height: a line each, one gap less (the engines'
 * lines touch each other and the line under them, so the first one takes the place of a gap).
 */
export function engineExtra(width, base, lines = 1) {
  const n = Math.max(0, Number(lines) || 0);
  if (!n) return 0;
  const { line, gap } = lineOf(width, base);
  return Math.round(n * line) - gap;
}

/** So many lines a picture is made taller for the meter: what it has more than the two lines it takes the place of, less MORE_CHART, which the chart gives (its price scale no longer keeps room for the trend's lines). */
const MORE_CHART = 0.7;
export const METER_LINES = METER_H - SMC_H - TREND_H - MORE_CHART;

/** How much taller a picture is made for the RSI engine's line alone (engineExtra of one line). */
export function rsiExtra(width, base) {
  return engineExtra(width, base, 1);
}

/**
 * The RSI engine's value as it can be drawn (src/analyzers/rsi.js rsiModel), anything else unknown (null): { state, dir, dev,
 * wait, ago, reason, depth (tenths of an ATR, 0 – 99), power (0, 1, 2 or null), candle, side, E, r: [RSI 3, 7, 14] 0 – 99 }.
 */
export function rsiOf(x) {
  const dir = (v) => (v === 1 || v === -1 ? v : 0), whole = (v) => Math.max(0, Math.min(99, Math.round(v)));
  if (!x || !Object.hasOwn(RSI_STATES, x.state) || (x.state !== 'none' && !dir(x.dir))) return null;
  if (!Array.isArray(x.r) || x.r.length !== 3 || !x.r.every(Number.isFinite)) return null;
  const dev = x.dev === true;
  return {
    state: x.state, dir: x.state === 'none' ? 0 : x.dir, dev, wait: dev && x.wait === true, ago: Number.isInteger(x.ago) && x.ago > 0 ? Math.min(99, x.ago) : 0,
    reason: Object.hasOwn(RSI_REASONS, x.reason ?? '') ? x.reason : null, depth: Number.isFinite(x.depth) ? whole(x.depth) : 0,
    power: [0, 1, 2].includes(x.power) ? x.power : null, candle: x.candle === true, side: dir(x.side), E: dir(x.E), r: x.r.map(whole),
  };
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

/** A pullback: a step of size s from x (a small dip, then on the way of dir). */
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
 * Widths at line height h, unshrunk: the state chip (RSI_WIDEST) and the three timeframes' chips of numbers that stood right
 * of it before (lw a label, chip its numbers, tf both). Those are not drawn any more, but the line and the volume line above
 * it shrink by what they needed (rsiFit), so nothing of the picture moved when they went.
 */
function rsiWidths(c, h) {
  const lw = measure(c, 'M15', RSI_SIZE.label * h) + 0.14 * h;
  const nw = measure(c, '00', RSI_SIZE.num * h);
  const chip = 2 * 0.14 * h + 3 * nw + 2 * 0.2 * h;
  const top = Math.max(...RSI_WIDEST.words.map((w) => measure(c, w, RSI_SIZE.word * h)));
  const low = measure(c, 'M5', RSI_SIZE.small * h) + 0.24 * h + dotsW(h) + Math.max(...RSI_WIDEST.stages.map((w) => measure(c, w, RSI_SIZE.small * h)));
  return { lw, nw, chip, tf: lw + chip, state: 0.78 * h + Math.max(top, low) + 0.2 * h, gap: 0.24 * h };
}

/**
 * How the RSI line r is laid out: its widths, the state chip as wide as the volume line's above it, and by how much both lines
 * shrink (k) so that the state and three timeframes would fit, with their labels when there is room (rsiWidths).
 */
function rsiFit(c, r) {
  const W = { ...rsiWidths(c, r.h), state: flowWidths(c, r.h).state };
  const tfs = (label) => 3 * (label ? W.tf : W.chip) + 2 * W.gap;
  const label = W.state + W.gap + tfs(true) <= r.w;
  return { W, k: Math.min(1, r.w / (W.state + W.gap + tfs(label))) };
}

/** A box of the RSI line r from x, w wide: its fill and its edge (solid, or dashed: not confirmed). */
function rsiBox(c, x, r, w, { fill, edge = null, dash = false }) {
  const h = r.h;
  roundRect(c, x, r.y + 0.06 * h, w, 0.88 * h, 0.2 * h);
  c.fillStyle = fill;
  c.fill();
  if (!edge) return;
  roundRect(c, x, r.y + 0.06 * h, w, 0.88 * h, 0.2 * h);
  if (dash) dashed(c, h, edge);
  else { c.strokeStyle = edge; c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke(); }
}
/** A cross and a tick of size s centred at (x, y). */
function cross(c, x, y, s, color) {
  const d = 0.28 * s;
  c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.13 * s); c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); c.stroke();
}
function tick(c, x, y, s, color) {
  c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.14 * s); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 0.32 * s, y + 0.02 * s); c.lineTo(x - 0.08 * s, y + 0.27 * s); c.lineTo(x + 0.34 * s, y - 0.27 * s); c.stroke();
}
/**
 * A state's sign of size s centred at (x, y), told by its shape alone: an entry a triangle (hollow until its candle closed), a
 * running momentum two chevrons, a weak one one, a pullback a step, a setup an eye, a cancelled one a cross, waiting a small hollow
 * triangle, else a bar.
 */
function rsiSign(c, m, x, y, s, color) {
  const d = m?.dir || 1, state = m?.state;
  if (state === 'entry') mark(c, x, y, 1.25 * s, d > 0, m.dev, color);
  else if (state === 'running' || state === 'weak') chevrons(c, x, y, 0.95 * s, d, color, state === 'running' ? 2 : 1);
  else if (state === 'pullback') stepArrow(c, x - 0.42 * s, y, 0.85 * s, d, color);
  else if (state === 'setup') eye(c, x, y, 1.15 * s, color, m.dev);
  else if (state === 'cancelled') cross(c, x, y, s, color);
  else if (state === 'waiting') mark(c, x, y, 0.8 * s, d > 0, true, color);
  else bar(c, x, y, 0.9 * s, color);
}
/** An eye of size s centred at (x, y), "look for yourself": its pupil filled, or a ring until its candle closed. */
function eye(c, x, y, s, color, hollow = false) {
  const w = 0.44 * s, h = 0.42 * s;
  c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.12 * s); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - 1.35 * h, x + w, y); c.quadraticCurveTo(x, y + 1.35 * h, x - w, y); c.closePath(); c.stroke();
  dot(c, x, y, (hollow ? 0.12 : 0.17) * s, color, hollow);
}
/** The questions a running pullback still has open: their names. */
const rsiNeeds = (m) => (m?.state === 'pullback' ? rsiCells(m).filter((q) => !q.ok).map((q) => q.name) : []);
/** The small words under the state: whether an entry or a setup is there and since when, what a pullback still needs, why a setup was cancelled, else RSI 3 · 7 · 14. */
function rsiUnder(m) {
  if (m.dev) return m.wait ? 'WAITS FOR M15' : 'IF IT CLOSES';
  if (m.state === 'entry' || m.state === 'setup') return m.ago ? `${5 * m.ago} MIN AGO` : m.state === 'setup' ? 'CHECK CHART' : 'JUST NOW';
  const need = rsiNeeds(m);
  if (need.length) return `NEEDS ${need.length > 2 ? '3 MORE' : need.join(' + ')}`;
  return (m.state === 'cancelled' && RSI_REASONS[m.reason]) || `RSI ${m.r.map((v) => String(v).padStart(2, '0')).join(' · ')}`;
}

/** POWER's three steps: under a setup's, a setup's, an entry's. */
const POWER = Object.freeze(['LOW', 'HALF', 'ENOUGH']);
/** The four questions right of the state: { name, value, ok: 1 yes, 0.5 only if the candle closes so, 0 not yet, −1 this ended the setup; side: its colour's; power: POWER's step }. m null: unknown. */
function rsiCells(m) {
  if (!m) return ['SIDE', 'DIP', 'POWER', 'CANDLE'].map((name) => ({ name, value: '––', ok: 0, side: 0 }));
  const { state, dir, dev } = m, dead = state === 'cancelled', turned = dead && (m.reason === 'structure' || m.reason === 'trend');
  const entered = state === 'entry' || state === 'running' || state === 'weak', made = entered || state === 'setup', side = m.side && m.side === m.E ? m.side : 0;
  const dip = made || dead || state === 'pullback', power = dead ? null : entered ? 2 : m.power, good = state === 'pullback' && m.candle;
  return [
    { name: 'SIDE', side, ...(turned ? { value: 'TURNED', ok: -1 } : side ? { value: side > 0 ? 'UP' : 'DOWN', ok: 1 } : { value: m.side ? 'DIFFER' : 'WAITS', ok: 0 }) },
    { name: 'DIP', side: dir, value: dip ? `${(m.depth / 10).toFixed(1)} ATR` : 'NOT YET', ok: dead ? (turned ? 0 : -1) : dip ? 1 : 0 },
    { name: 'POWER', side: dir, power, value: power == null ? '––' : POWER[power], ok: power ? 1 : 0 },
    { name: 'CANDLE', side: dir, value: made && dev ? (m.wait ? 'WAITS' : 'ON CLOSE') : made || good ? 'YES' : 'NOT YET', ok: made && dev ? 0.5 : made || good ? 1 : 0 },
  ];
}

/**
 * The RSI line r, shrunk by k: the state chip at the left (right under the volume line's, as wide: its sign, its word, the small
 * words under it), then the four questions of a setup in the room left, each a name with a tick, a ring (not yet) or a cross
 * and its answer: SIDE (the trend card and M5's E agree), DIP (how deep the pullback is), POWER (the score in three steps, as a
 * phone's signal bars; the number itself is never shown), CANDLE (one closed on that side). While a pullback runs, what it still
 * needs is named under the state and those cards have a white edge. After an entry or a setup DIP, POWER and CANDLE say what it
 * was made on. Only if the running candle closes so: dashed and hollow. Confirmed: solid; only an entry's chip is filled.
 * m null: "RSI NO DATA" and "––".
 */
function rsiRow(c, m, r, { W }, k) {
  const T = RSI_COLORS, h = r.h, w = W.state * k, S = m && RSI_STATES[m.state], ink = S ? S.color(m.dir) : T.na;
  c.save(); // the volume line is drawn after this one: no line cap or join of ours may be left behind
  const sure = m?.state === 'entry' && !m.dev;
  rsiBox(c, r.x, r, w, { fill: alpha(ink, sure ? 0.34 : 0.13), edge: !m || m.dev || sure || m.state === 'weak' ? ink : m.state === 'setup' ? alpha(ink, 0.6) : null, dash: !m || m.dev });
  rsiSign(c, m, r.x + 0.42 * h * k, r.y + h / 2, 0.5 * h * k, ink);
  const tx = r.x + 0.78 * h * k, room = w - 0.9 * h * k;
  text(c, S ? S.word(m.dir) : 'RSI NO DATA', tx, r.y + (m ? 0.36 : 0.5) * h, RSI_SIZE.word * h * k, ink, { maxW: room });
  if (m) text(c, rsiUnder(m), tx, r.y + 0.72 * h, RSI_SIZE.small * h, m.dev ? ink : T.muted, { maxW: room });
  const x0 = r.x + w + W.gap * k, gap = 0.12 * h * k, cw = (r.x + r.w - x0 - 3 * gap) / 4;
  const open = rsiNeeds(m);
  rsiCells(m).forEach((cell, i) => rsiCell(c, { ...cell, need: open.includes(cell.name) }, x0 + i * (cw + gap), r, cw, k));
  c.restore();
}
/** Three rising bars of size s centred at (x, y), the first `lit` of them lit: POWER's step, as a phone shows its signal. */
function signal(c, x, y, s, lit, color) {
  for (const q of [0, 1, 2]) {
    const h = (0.42 + 0.29 * q) * s, w = 0.24 * s;
    roundRect(c, x + (q - 1) * 0.35 * s - w / 2, y + 0.5 * s - h, w, h, 0.06 * s);
    c.fillStyle = q < lit ? color : 'rgba(255,255,255,0.20)'; c.fill();
  }
}
/** One question from x, w wide (rsiCells). */
function rsiCell(c, { name, value, ok, side, power, need }, x, r, w, k) {
  const T = RSI_COLORS, h = r.h, s = RSI_SIZE.small * h, y = r.y + 0.31 * h, ink = ok < 0 ? T.warn : ok ? rsiSide(side) : T.na;
  rsiBox(c, x, r, w, { fill: alpha(ink, ok ? (power === 1 ? 0.13 : 0.2) : 0.08), edge: ok === 0.5 ? ink : need ? 'rgba(255,255,255,0.5)' : null, dash: ok === 0.5 });
  const sign = 0.36 * h * k, nw = measure(c, name, s), x0 = x + (w - Math.min(w, nw + sign)) / 2;
  text(c, name, x0, y, s, ok || need ? T.text : T.muted, { maxW: w - sign });
  if (ok < 0) cross(c, x0 + nw + 0.26 * h * k, y, 0.3 * h * k, ink);
  else if (power != null) signal(c, x0 + nw + 0.26 * h * k, y, 0.34 * h * k, power + 1, ink);
  else if (ok === 1) tick(c, x0 + nw + 0.26 * h * k, y, 0.32 * h * k, ink);
  else dot(c, x0 + nw + 0.24 * h * k, y, 0.08 * h * k, ink, true);
  text(c, value, x + w / 2, r.y + 0.7 * h, 0.32 * h * k, ink, { align: 'center', maxW: w - 0.08 * h * k });
}

/* ---------- the volume engine, FLOW (src/analyzers/volume.js) ---------- */

/**
 * What the line's widths are measured from: the words it had before it read the setup's four parts. The RSI line's state chip is as wide
 * and both lines shrink together (rsiFit), so these stay as they are whatever the line says; everything on it is drawn inside them.
 */
const FLOW_WIDEST = Object.freeze({
  words: Object.freeze([1, -1].flatMap((s) => ['HEAVY *', '* FADES', '* CLIMAX', '* RESUMES'].map((w) => w.replace('*', s > 0 ? 'BUYING' : 'SELLING')).concat(`${who(s)} ABSORBED`))
    .concat('LIGHT PULLBACK', 'HEAVY PULLBACK', 'THIN MARKET', 'MIXED FLOW', 'FLOW UNKNOWN')),
  stages: Object.freeze(['DEVELOPING', 'PENDING', 'CONFIRMED', 'FADING', 'INVALIDATED', 'NO SIDE', 'NO DATA']),
});
/** The other side's ink: a plain light grey, never its own colour, so nothing on the line can be read as a call the other way. */
export const FLOW_OTHER = '#c3c9d6';
/** The words by the part the line speaks of (kind) and what was seen there; dir: the setup's side. */
export const FLOW_WORDS = Object.freeze({
  none: { null: () => 'FLOW NO DATA' },
  wait: { null: () => 'VOLUME WAITS' },
  market: { quiet: () => 'QUIET MARKET', normal: () => 'NORMAL MARKET', busy: () => 'BUSY MARKET' },
  push: { light: (d) => `${who(d)} LIGHT`, normal: (d) => `${who(d)} PUSH`, heavy: (d) => `${who(d)} HEAVY` },
  dip: {
    weak: (d) => `${who(-d)} WEAKER`, even: (d) => `${who(-d)} EVEN`, strong: (d) => `${who(-d)} STRONGER`, held: (d) => `${who(-d)} ABSORBED`,
    asleep: () => 'BOTH ASLEEP',
  },
  back: { strong: (d) => `${who(d)} RETURN`, quiet: (d) => (d > 0 ? 'QUIET BUYING' : 'QUIET SELLING'), light: () => 'WEAKER RETURN', soon: () => 'RETURN ··' },
  now: { on: (d) => `${who(d)} STAY`, less: (d) => `${who(d)} EASE` },
});
/** Whose volume was read: Binance spot alone, or spot and futures added up. */
export const FLOW_SOURCES = Object.freeze({ spot: 'SPOT', both: 'SPOT+FUT' });
const FLOW_PARTS = Object.freeze({ market: 'NO SIDE', push: 'IN THE PUSH', dip: 'IN THE DIP', back: 'ON THE CLOSE', now: 'LAST 15 MIN' });
const FLOW_WAITS = new Set(['M1', 'M15', 'FUT']);

/**
 * The volume engine's value as it can be drawn (src/analyzers/volume.js flowModel), anything else no data: { kind, word, src, dir, dev, ago,
 * wait, push, dip, back, now: [your side's, the other's] force in tenths of normal (0 … 999), or null }.
 */
export function flowOf(x) {
  const empty = { word: null, dir: 0, dev: false, ago: 0, wait: null, push: null, dip: null, back: null, now: null };
  const src = Object.hasOwn(FLOW_SOURCES, x?.src ?? '') ? x.src : 'spot', none = { kind: 'none', src, ...empty }, dir = x?.dir === 1 || x?.dir === -1 ? x.dir : 0;
  if (!x || !Object.hasOwn(FLOW_WORDS, x.kind ?? '') || !Object.hasOwn(FLOW_WORDS[x.kind], String(x.word ?? null)) || x.kind === 'none') return none;
  if (x.kind === 'wait') return FLOW_WAITS.has(x.wait) ? { ...none, kind: 'wait', dir, wait: x.wait } : none;
  if (x.kind === 'market') return { ...none, kind: 'market', word: x.word };
  if (!dir) return none;
  const whole = (v) => Number.isInteger(v) && v >= 0, pair = (p) => (Array.isArray(p) && p.length === 2 && p.every(whole) ? p.map((v) => Math.min(999, v)) : null);
  return {
    kind: x.kind, word: x.word, src, dir, dev: x.kind === 'back' && (x.dev === true || x.word === 'soon'), ago: x.kind === 'back' && whole(x.ago) ? Math.min(99, x.ago) : 0, wait: null,
    push: pair(x.push), dip: pair(x.dip), back: pair(x.back), now: pair(x.now),
  };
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

/** The line's widths at line height h, unshrunk, as they were (FLOW_WIDEST): the state chip, and what stood right of it before. */
function flowWidths(c, h) {
  const top = Math.max(...FLOW_WIDEST.words.map((w) => measure(c, w, RSI_SIZE.word * h)));
  const low = measure(c, 'M5', RSI_SIZE.small * h) + 0.12 * h + measure(c, 'SPOT', RSI_SIZE.small * h) + 0.24 * h + dotsW(h)
    + Math.max(...FLOW_WIDEST.stages.map((w) => measure(c, w, RSI_SIZE.small * h)));
  const state = Math.max(rsiWidths(c, h).state, 0.78 * h + Math.max(top, low) + 0.2 * h);
  return { state, part: 1.25 * h, tf: measure(c, 'M15', RSI_SIZE.label * h) + 0.6 * h, gap: 0.24 * h, push: 2 * h };
}
/** The widths of the volume line r and by how much it shrinks (k) for what it had before; the RSI line under it shrinks with it. */
function flowFit(c, r) {
  const W = flowWidths(c, r.h), rest = W.state + W.part + 2 * W.tf + 4 * W.gap;
  return { W, k: Math.min(1, r.w / (rest + Math.max(W.push, r.w - rest))) };
}

/** Nothing to say yet: no data, or a candle's volume is on its way. */
const flowIdle = (m) => m.kind === 'none' || m.kind === 'wait';
/** A return that is there, on a closed candle (its chip is filled and has an edge). */
const flowBacked = (m) => m.kind === 'back' && !m.dev && m.word !== 'light';
const flowInk = (m) => (!m.dir || m.kind === 'wait' || m.word === 'asleep' ? RSI_COLORS.na : m.kind === 'dip' ? FLOW_OTHER : rsiSide(m.dir));
/** The small words under the state: whose volume it is, and of which part of the setup, or since when. */
function flowUnder(m) {
  const part = m.kind === 'none' ? '––' : m.kind === 'wait' ? `NO ${m.wait} YET` : m.dev ? 'SO FAR' : m.ago ? `${5 * m.ago} MIN AGO` : FLOW_PARTS[m.kind];
  return `${FLOW_SOURCES[m.src]} · ${part}`;
}

/**
 * The part's sign of size s centred at (x, y), told by its shape alone: a push two chevrons (a light one one), a dip a step, a return a
 * triangle (hollow until its candle closed, small when weaker), a side that stays two chevrons, one that eases one, waiting three rings, else a bar.
 */
function flowSign(c, m, x, y, s, color) {
  const d = m.dir || 1;
  if (m.kind === 'push') chevrons(c, x, y, 0.95 * s, d, color, m.word === 'light' ? 1 : 2);
  else if (m.kind === 'dip' && m.word !== 'asleep') stepArrow(c, x - 0.42 * s, y, 0.85 * s, d, color);
  else if (m.kind === 'back') mark(c, x, y, (m.word === 'light' ? 0.85 : 1.25) * s, d > 0, m.dev, color);
  else if (m.kind === 'now') chevrons(c, x, y, 0.95 * s, d, color, m.word === 'on' ? 2 : 1);
  else if (m.kind === 'wait') for (const q of [-1, 0, 1]) dot(c, x + 0.38 * q * s, y, 0.11 * s, color, true);
  else bar(c, x, y, 0.9 * s, color);
}

/** Tenths as a number: "1.4", from ten times normal on a whole one, "12". */
const ratioText = (v) => (v >= 100 ? String(Math.round(v / 10)) : (v / 10).toFixed(1));
/** Where a force (tenths of normal) stands on a gauge, 0 … 1: by its square root, full at six times normal, so a sleepy market and a storm both can be told on it. */
const flowPlace = (v) => Math.sqrt(Math.min(60, v) / 60);
/** A gauge from x, w wide: force v filled, or hollow and dashed when only so far; a white notch at the force it is held against. */
function flowGauge(c, x, y, w, th, v, color, { dev = false, at = null } = {}) {
  roundRect(c, x, y - th / 2, w, th, th / 2);
  c.fillStyle = 'rgba(255,255,255,0.10)';
  c.fill();
  if (v > 0) {
    roundRect(c, x, y - th / 2, Math.max(th, flowPlace(v) * w), th, th / 2);
    if (dev) {
      c.setLineDash?.([0.5 * th, 0.4 * th]);
      c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.22 * th); c.stroke();
      c.setLineDash?.([]);
    } else { c.fillStyle = color; c.fill(); }
  }
  if (at == null) return;
  const nx = x + flowPlace(at) * w;
  c.fillStyle = '#0c0e13';
  c.fillRect(nx - 2.6, y - th * 0.95, 5.2, th * 1.9);
  c.fillStyle = '#ffffff';
  c.fillRect(nx - 1.2, y - th * 0.95, 2.4, th * 1.9);
}

/**
 * The volume line r, shrunk by k with the RSI line under it (flowFit): the state chip at the left, right over the RSI line's and as wide
 * (its sign, its word, whose volume and of which part), then the setup's four parts, each right over one of the RSI line's questions:
 * PUSH → DIP → BACK → NOW. A part has the force of the side it belongs to (yours, in the DIP the other one) in times of normal, as a number
 * and a gauge, and a notch at the force it is held against (PUSH: normal; DIP: your push; BACK: their dip; NOW: your push). The part the word
 * speaks of is lit, one that is not there yet is a ring. Only the running candle so far: dashed and hollow. m: flowOf.
 */
function flowRow(c, m, r, { W }, k) {
  const T = RSI_COLORS, h = r.h, w = W.state * k, ink = flowInk(m), idle = flowIdle(m), backed = flowBacked(m);
  c.save(); // the next picture is drawn on the same canvas: no line cap or join of ours may be left behind
  c.lineCap = 'round'; c.lineJoin = 'round'; // our own, not what the line drawn before left
  rsiBox(c, r.x, r, w, { fill: alpha(ink, backed ? 0.34 : 0.13), edge: idle || m.dev || backed ? ink : null, dash: idle || m.dev });
  c.save();
  flowSign(c, m, r.x + 0.42 * h * k, r.y + h / 2, 0.5 * h * k, ink);
  c.restore();
  const tx = r.x + 0.78 * h * k, room = w - 0.9 * h * k;
  text(c, FLOW_WORDS[m.kind][m.word](m.dir), tx, r.y + 0.36 * h, RSI_SIZE.word * h * k, ink, { maxW: room });
  text(c, flowUnder(m), tx, r.y + 0.72 * h, RSI_SIZE.small * h, m.dev ? ink : T.muted, { maxW: room });
  const x0 = r.x + w + W.gap * k, gap = 0.12 * h * k, cw = (r.x + r.w - x0 - 3 * gap) / 4, side = m.dir ? rsiSide(m.dir) : T.na;
  const cells = [
    { name: 'PUSH', v: m.push?.[0], at: 10, ink: side }, { name: 'DIP', v: m.dip?.[1], at: m.push?.[0], ink: FLOW_OTHER },
    { name: 'BACK', v: m.back?.[0], at: m.dip?.[1], ink: side, dev: m.dev }, { name: 'NOW', v: m.now?.[0], at: m.push?.[0], ink: side },
  ];
  // the numbers with their × where there is room, without it where there is not, in every cell alike
  const s = RSI_SIZE.small * h, space = cw - 0.22 * h * k, need = Math.max(...cells.map(({ name }) => measure(c, name, s))) + 0.05 * h + measure(c, '0.0', s);
  const how = { s, space, number: need <= space, sign: need + 0.52 * s <= space, idle };
  cells.forEach((cell, i) => flowCell(c, { ...cell, on: cell.name.toLowerCase() === m.kind }, x0 + i * (cw + gap), r, cw, k, how));
  c.restore();
}
/** One part of the setup from x, w wide (flowRow). */
function flowCell(c, { name, v, at, ink, on, dev = false }, x, r, w, k, { s, space, number, sign, idle }) {
  const T = RSI_COLORS, h = r.h, known = !idle && v != null, color = known ? ink : T.na, y = r.y + 0.32 * h, x0 = x + 0.11 * h * k, x1 = x + w - 0.11 * h * k;
  rsiBox(c, x, r, w, { fill: alpha(color, on ? 0.24 : 0.08), edge: idle ? T.na : dev ? ink : on ? alpha(ink, 0.75) : null, dash: idle || dev });
  text(c, name, x0, y, s, on ? T.text : T.muted, { maxW: space });
  if (known && number) {
    const str = ratioText(v), nw = measure(c, str, s);
    if (sign) times(c, x1 - nw - 0.28 * s, y, s, color);
    text(c, str, x1 - nw, y, s, color);
  } else if (!known) dot(c, x1 - 0.08 * h * k, y, 0.08 * h * k, T.na, true);
  flowGauge(c, x0, r.y + 0.7 * h, space, 0.17 * h, known ? v : null, color, { dev, at: known ? at : null });
}

/**
 * Paints the whole floating window. model: { live, status, chart (chartOf), smc (smcOf), trend, vol, lines, rsi, flow }.
 * status (optional, statusOf): the badge at the top; also drawn without a chart ("no data yet").
 * vol (optional, volOf's value, or null): the volatility line under the chart, "--" for null and
 * whenever the data is not live; none when the key is missing.
 * trend (optional, trendOf): the trend line, right above the E / I line, TREND_H of a line high.
 * adx (optional; src/data/trendFeed.js value().adx; null: not known): M5's trend candle by candle up to the very row trend.M5
 * is, and the running candle's so far: three lines on the chart (src/ui/adxDraw.js); with the key missing or null, or no
 * trend.M5, none.
 * lines (optional): more lines of text above those, the lowest first, each a list of
 * parts ({ text, color } or { segs: [{ text, color }] }); the E / I line stays at the very bottom.
 * rsi (optional, src/analyzers/rsi.js rsiModel; null: unknown): a line above those, M5's
 * pullback: its state at the left, then its four questions; none when the key is missing.
 * flow (optional, src/analyzers/volume.js flowModel; null: unknown): the volume line above the RSI
 * line (above the lines under it without RSI); none when the key is missing.
 * level (optional, src/analyzers/levels.js readLevel; null: no level now): the key level, one line across
 * the chart with one label on it (levelTab); with
 * the key missing the chart is drawn exactly as before (levelOf).
 * trendlines (optional, src/analyzers/trendlines.js trendlineReading; null: none now): the micro
 * trendlines on the chart (src/ui/trendDraw.js); with the key missing or null the chart is drawn exactly as before.
 * doubles (optional, src/analyzers/doubles.js doubleReading; null: none now): the double top / bottom on the chart (src/ui/doubleDraw.js); with the key missing or null the chart is drawn exactly as before.
 * patterns (optional, src/data/patternFeed.js; null: none now): the head & shoulders, flag, triple top / bottom, triangle, wedge or pennant (src/ui/patternDraw.js); engulfing and inside (optional, src/analyzers/candlePatterns.js candleReading's turn and inside; null: none now): the frame of the newest engulfing candle, pin bar or star, and the inside bar's (src/ui/engulfDraw.js); each with its name in very small letters (src/ui/patternName.js); with the keys missing or null the chart is drawn exactly as before.
 * five (optional, src/data/fiveFeed.js; null: nothing now): the five-minute call on the chart (src/ui/fiveDraw.js); with the key missing or null the chart is drawn exactly as before.
 * score (optional, src/data/scoreFeed.js; not known: dashes): the structure score's two cards, Bearish % and Bullish %, at the left of the
 * E / I line with its six cards moved to the right, all of them a little smaller where the line is narrow (shareSmc, src/ui/scoreDraw.js);
 * with the key missing the line is drawn exactly as before.
 * ten (optional, src/data/tenFeed.js; null: not known, dashes): the ten snap-back engines on the chart's top line, between the badge and the time left, which is
 * then drawn smaller (src/ui/tenDraw.js); with the key missing the picture is drawn exactly as before.
 * midline (optional, src/data/midlineFeed.js; not known: dashes): how many of its indicators say BUY and how many SELL, two cards on the chart's top line, right
 * before the badge (src/ui/midlineDraw.js); with the key missing the picture is drawn exactly as before.
 * move (optional, src/data/moveFeed.js; null: not known): how far price is likely to go in the next 15 minutes, one upright bar right of the candles (src/ui/moveDraw.js; nothing while the data is
 * not live); on the dashboard the scale of round numbers makes room for it. With the key missing the picture is drawn exactly as before.
 * foot (optional, src/data/footFeed.js; null: not known): who presses in the running candles of M1 to H4, the buyers or the sellers, how hard, and each one's %, one column left of the candles (src/ui/footDraw.js); absorb
 * (optional, src/data/absorbFeed.js; null: nothing): how much came at the key level and whether it held, on M1 to H4, a wall on its line (M5's) and eight small tiles at its label (src/ui/absorbDraw.js). Both only while the data is live; with the keys
 * missing the picture is drawn exactly as before.
 * touch (optional, src/data/touchFeed.js; null: not known, or price is at the level): the chance in whole % that price touches the key level within 30 minutes, in the level's label where the distance stood
 * (src/ui/touchDraw.js); null, with the key missing or while the data is not live the label is drawn exactly as before.
 * breaks (optional, src/data/breakFeed.js; null: none, or not known): what became of the last breaks of the key level on M1 to H4, beads and a word at the broken price (src/ui/breakDraw.js); null, with the key missing or
 * while the data is not live the picture is drawn exactly as before.
 * whale (optional, src/data/whaleFeed.js; null: not known): whether the big traders bought or sold more in the running candles from M1 to H4, a row under the Footprint's column (src/ui/whaleDraw.js) that always stands there, with -- while it is not known or the data is not live;
 * null, with the key missing or while the data is not live the picture is drawn exactly as before.
 * odds (optional, src/analyzers/closeOdds.js; null: nothing to say just now, its place is kept): how often the running M5 candle closes on the side it is on now, a small tile under the time left
 * (src/ui/oddsDraw.js); with the key missing or while the data is not live the picture is drawn exactly as before.
 * liquidity (optional, src/data/liquidityFeed.js; null: nothing to say just now, its place is kept): which of the two nearest pools price reaches first and where they are, a tile left of that one and two arrow heads
 * right of the candles (src/ui/liquidityDraw.js); with the key missing, without odds or while the data is not live the picture is drawn exactly as before.
 * heat (optional, src/data/overheatFeed.js; null: not hot, or not known): the way price is said to go back after a run on M1 that made it hot, a tile with a flame left of those two and a glow behind the run's candles
 * (src/ui/overheatDraw.js); null, with the key missing, without odds or while the data is not live the picture is drawn exactly as before.
 * patternScore (optional, src/data/patternScoreFeed.js): the Pattern Engine's card, a line of its own right under the chart (src/ui/patternScoreDraw.js), whatever else is in the model and also while the data is not live;
 * null: not known, the card says that it waits. Only with the key missing the picture is drawn exactly as before.
 * event (optional, src/analyzers/eventClock.js; null: none is near): the event of known time that is near, a small tile under the Footprint's column (src/ui/eventDraw.js); null, with the key missing or while the
 * data is not live the picture is drawn exactly as before.
 * stretch (optional, src/data/stretchFeed.js; null: not known yet, the channels are empty): the four Stretch Channels in the chart's lowest part (src/ui/stretchDraw.js), the candles above them; while the data is not live without the running
 * candle's column. With the key missing, or in a chart too low for them, the picture is drawn exactly as before. pick (an option; the dashboard's): the channel and the candle a finger tapped, told in one line under them.
 * smcSignal (optional, src/data/smcFeed.js; null: not known): SMC Confluence's answer, its layers and its zone (src/ui/smcDraw.js); null, with the key missing or while the data is not live the picture is drawn
 * exactly as before. (smc above is the E / I line.)
 * opts: width, height (picture px), radius (the window's corner radius in picture px), base (the
 * height the lines and the chart are sized for: a picture made taller for the engines keeps them).
 * view (optional; only the dashboard's chart, src/ui/chartBoard.js, has one: the floating window is drawn
 * without it, exactly as ever): { offset, slot, price } (chartView), the chart scrolled back by `offset` candles
 * and zoomed to `slot` px per candle, on its own price scale `price` (null: the scale fits what is in the
 * window). Everything on the chart moves and scales with the candles. The rest of the picture is the same.
 * zoom (optional; the floating window's, src/ui/videoPip.js): the candles' width as a share of their usual one, so more of them are seen;
 * never so narrow that the candles there are leave a part of the chart empty. Left out: the usual width.
 * Returns the layout used; with a view also L.view: the view as drawn (chartView's, with n the candles, slot0
 * the default slot, x0 / x1 the left and right edge of the candles, grip where the price scale's touch begins, fit the prices at the chart's top and bottom
 * on the scale that fits, price those on its own scale as drawn (priceView) or null).
 */
export function drawPip(c, model, { width, height, radius = 0, base = height, view, zoom, pick = null } = {}) {
  const extra = (Array.isArray(model.lines) ? model.lines : []).filter((p) => Array.isArray(p) && p.length);
  const trend = model.trend?.bias ? model.trend : null;
  const rsi = model.rsi === undefined ? null : { now: rsiOf(model.rsi) }; // now null: unknown, the line says so
  const flow = model.flow === undefined ? null : flowOf(model.flow);
  const b = Number.isFinite(base) && base > 0 ? Math.min(base, height) : height;
  const score = model.score === undefined ? null : scoreOf(model.score);
  const patterns = model.patternScore === undefined ? null : patternCardOf(model.patternScore); // the Pattern Engine's card: always there, whatever it knows
  const meter = model.meter ?? null; // the meter takes the place of every line under the chart
  const heights = meter ? [METER_H] : [SMC_H, ...(trend ? [TREND_H] : []), ...extra.map(() => 1), ...(rsi ? [1] : []), ...(flow ? [1] : []), ...(patterns ? [PATTERN_ROW] : [])];
  const below = 1 + (trend ? 1 : 0) + extra.length;
  const L = pipLayout(width, height, radius, heights.length, b, heights);
  // with the meter one left and one right edge for all of the picture, its cards': the chart with the strip left of it, the channels, the top line (that one further in only where its own letters would reach into the window's round corners)
  const side = meter ? Math.max(L.pad, cornerInset(radius, height - L.rows[0].y - (METER_H - METER.end) * L.line)) : 0;
  if (meter) { L.chart.x = side; L.chart.w = width - 2 * side; L.head.x = Math.max(side, letterInset(radius, L.head)); L.head.w = width - 2 * L.head.x; }
  // the RSI and volume lines: their state chips one over the other, as wide (the same k)
  const rsiAt = rsi ? L.rows[below] : null, flowAt = flow ? L.rows[below + (rsi ? 1 : 0)] : null;
  const rf = rsi ? rsiFit(c, rsiAt) : null, ff = flow ? flowFit(c, flowAt) : null;
  const k = Math.min(rf?.k ?? 1, ff?.k ?? 1);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = model.live ? 1 : FROZEN;
  const room = model.stretch === undefined ? 0 : stretchRoom(L.chart.h, L.line) * L.line; // the Stretch Channels' strip, the chart's lowest part
  const seen = candleChart(c, model.chart ?? { label: 'M5', candles: [] }, room ? { ...L.chart, h: L.chart.h - room } : L.chart, L.head, L.line, {
    view, zoom, width, pick, stretch: room ? stretchOf(model.stretch) : undefined,
    adx: adxOf(trend?.M5, model.adx) ?? undefined,
    status: model.status,
    vol: model.vol === undefined ? undefined : model.live ? volOf(model.vol) : null,
    level: model.level === undefined ? undefined : levelOf(model.level),
    trendlines: model.trendlines == null ? undefined : trendlinesOf(model.trendlines),
    trendlineRows: model.trendlineRows == null ? undefined : trendlineRowsOf(model.trendlineRows),
    rangeRows: model.rangeRows == null ? undefined : rangeRowsOf(model.rangeRows),
    divRows: model.divRows == null ? undefined : divergenceRowsOf(model.divRows) ?? undefined,
    rowLean: model.rowLean == null ? undefined : rowLeanOf(model.rowLean) ?? undefined,
    doubles: model.doubles == null ? undefined : doublesOf(model.doubles),
    patterns: model.patterns == null ? undefined : patternsOf(model.patterns),
    engulfing: model.engulfing == null ? undefined : engulfOf(model.engulfing),
    inside: model.inside == null ? undefined : engulfOf(model.inside),
    five: model.five == null ? undefined : fiveOf(model.five),
    ten: model.ten === undefined ? undefined : tenCardsOf(model.ten),
    midline: model.midline === undefined ? undefined : midlineOf(model.midline),
    move: model.move === undefined ? undefined : model.live ? moveOf(model.move) : null,
    foot: model.foot === undefined ? undefined : model.live ? footOf(model.foot) : null,
    whale: model.whale === undefined ? undefined : whaleRowOf(model.live ? model.whale : null),
    absorb: model.absorb === undefined ? undefined : model.live ? absorbOf(model.absorb) : null,
    touch: model.live ? touchOf(model.touch) : null,
    breaks: model.live ? breaksOf(model.breaks) : null,
    odds: model.odds === undefined || !model.live ? undefined : oddsOf(model.odds),
    liquidity: model.liquidity === undefined || !model.live ? undefined : liquidityOf(model.liquidity),
    heat: model.live ? overheatOf(model.heat) : null,
    event: model.live ? eventOf(model.event) : null,
    smcSignal: model.live ? smcSignalOf(model.smcSignal) : null,
    meter,
  });
  if (meter) {
    drawMeter(c, meter, { x: side, y: L.rows[0].y, w: width - 2 * side, line: L.line }, { text, measure, roundRect, alpha });
    c.globalAlpha = 1;
    if (view) L.view = seen;
    return L;
  }
  const share = score ? shareSmc(L.smc, L.line) : null;
  smcLine(c, model.smc ?? smcOf(null), share?.six ?? L.smc, L.line);
  if (score) scoreCards(c, score, share.score, share.u, { text, measure, roundRect, mark, alpha, colors: COLORS, card: SMC_CARD });
  if (trend) trendRow(c, trend, L.rows[1], L.line, { text, measure, roundRect, alpha, colors: TREND_COLORS });
  extra.forEach((parts, i) => row(c, parts, L.rows[i + 1 + (trend ? 1 : 0)]));
  if (rsi) rsiRow(c, rsi.now, rsiAt, rf, k);
  if (flow) flowRow(c, flow, flowAt, ff, k);
  if (patterns) patternCard(c, patterns, L.rows.at(-1), L.line, { text, measure, roundRect, alpha });
  c.globalAlpha = 1;
  if (view) L.view = seen; // the view as drawn (within its limits), for the dashboard's gestures
  return L;
}
