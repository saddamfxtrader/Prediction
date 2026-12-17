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
 *  - Bottom right, under the chart, one small line in the place the lowest price used to be: the
 *    market's volatility (src/analyzers/volatility.js): "VOL", five rising bars (as many filled as
 *    the level has, QUIET 1 … WILD 5), the level's word (QUIET · SLOW · NORMAL · ACTIVE · VOLATILE ·
 *    WILD) and whether it is expanding (outward arrows) or contracting (inward arrows; a dot: neither).
 *    A small bolt before the word: a burst of the running candle is lifting the level now. It has no
 *    direction, so no green or red: cool slate and blue when slow, white at normal, then yellow,
 *    orange and magenta when restless (every pair told apart with every kind of colour vision).
 *    "--" when the data is not live or too short, never a guess.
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
 *  - On the chart, the latest E CHoCH and the latest E BOS (src/analyzers/structure.js): two thin
 *    lines at the swing each one broke, from that swing's candle to the candle that closed beyond
 *    it, with a small "CHoCH▲" / "BOS▼" over an up break (under a down one). Green up, red down; a
 *    BOS from before the latest CHoCH is old: grey, as in the E row. Shown while its breaking
 *    candle is on the chart; the swing may be off the left edge (the line starts there). No I.
 *  - At the very bottom one line: the E / I structure of M1, M5 and M15 (each from its own
 *    finished candles, src/analyzers/structure.js), "I 1▼ 5▼ 15▲ · E 1▲ 5▽ 15▲" (I, the small swings, on the left, E, the large ones, on the right): per timeframe one mark,
 *    the way of its latest break and whether that break is a BOS or a CHoCH. A filled ▲ / ▼ (green
 *    bullish, red bearish): the latest break is a BOS, the direction is confirmed. A hollow △ / ▽:
 *    the latest break is a CHoCH, the turn is not yet confirmed by a BOS in its new direction. A
 *    small amber ~ after a hollow one: a whipsaw, a CHoCH that came right after another CHoCH with
 *    no BOS between (the turn before it failed). – grey: no break yet, or no data. When all three
 *    timeframes of a row lean the same way a pill is drawn behind them (stronger when all are
 *    confirmed); when only M5 and M15 agree, a lighter pill behind those two (M1 against them is
 *    then most likely a pullback). Marks are paths, so they do not depend on the phone's fonts. It
 *    always stays one line: its text shrinks to fit. More lines (model.lines) go above it, never below.
 *  - Right above it, one line: the trend strength of M1, M5 and M15 (src/analyzers/trend.js), per
 *    timeframe one chip: its reading (Micro, Middle and Main weighted together, trendReading) as an
 *    arrow and a number, the chip as deep as the trend is strong, and under it three short bars,
 *    Micro · Middle · Main (longer: more weight), each in its own side's colour. An amber edge: Micro
 *    and Middle both against Main (a reversal may be starting). At the end how many of the three
 *    timeframes lean bullish ▲ / bearish ▼, filled when all three lean the same way.
 *  - Above those, the RSI engine of M1, M5 and M15 (src/analyzers/rsi.js; only with model.rsi): one
 *    line, the M5 reading: "M5", the state of its momentum (STRONG SELLERS, BUYERS WEAKENING, SELLERS
 *    EARLY EXH, SELLERS EXHAUSTED, BUYERS PULLBACK, BUYERS RECOVERING, BUYERS LEAD, SELLERS RESUMED,
 *    MIXED MOMENTUM, RSI UNKNOWN: green / red a side, amber a side running out, grey none), its stage
 *    (a word over three dots: DEVELOPING 1, STRENGTHENING / PENDING / FADING 2, CONFIRMED 3), the bounce
 *    it sets up (a U-turn: EXHAUSTION BOUNCE, a step: PULLBACK BOUNCE; a filled chip once confirmed, a
 *    dashed one while developing) and the remaining momentum of its side (FUEL: five bars and 0–99, a
 *    description, not a probability). Under it one line of three cards, M1 · M5 · M15 (M5 in the
 *    middle, outlined blue; tinted by the side of its RSI 14): RSI 3 · 7 · 14 as three cells (tinted
 *    by their side, an amber edge at their adaptive zone, a mark for the slope: filled strong, hollow
 *    weak, a bar flat), the divergence (R regular / H hidden, its way, dots for the periods that show
 *    it; filled confirmed, dashed developing, struck through when invalidated), the stochastic (STO
 *    and its turn, filled when it turns from its extreme zone), and M1's entry timing (READY · WAIT ·
 *    LATE) / M15's context (WITH · NEUTRAL · AGAINST). In a picture taller than wide one timeframe per
 *    line. Above it one empty line, kept for a volume engine. The lines of the engines touch (no gap);
 *    the picture is made taller for them (src/ui/videoPip.js), so the chart keeps its height.
 *  - Phones round the window's corners: everything stays inside a margin the rounding cannot
 *    reach (cornerPad). Every text is measured and shrunk to its own box.
 *  - Data that is not live (offline, stale, syncing): the whole picture is dimmed.
 */
import { trendReading, TREND_LEAN } from '../analyzers/trend.js';
import { VOL_LEVELS } from '../analyzers/volatility.js';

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
/** Their short tags on the line. */
const SMC_TAG = Object.freeze({ M1: '1', M5: '5', M15: '15' });
/** Pill opacity behind a row's marks, [waiting for a BOS, confirmed]: all three timeframes lean one way, or only M5 and M15. */
const PILL_ALPHA = Object.freeze({ all: [0.15, 0.32], big: [0.09, 0.2] });

/** Margin that keeps a rectangle clear of a rounded corner of radius r (plus 2 px). */
export function cornerPad(radius) {
  return Math.ceil(Math.max(0, radius) * (1 - Math.SQRT1_2)) + 2;
}

/** A line's height and the gap under the chart, for a picture `width` wide whose chart and first lines are `base` high. */
export function lineOf(width, base) {
  const line = Math.round(Math.min(base * 0.11, width * 0.075));
  return { line, gap: Math.round(0.2 * line) };
}

/**
 * The chart's box and `rows` lines of text under it, inside the corner margin; `line` = a line's
 * height. rows: the boxes of the lines, the lowest first: `smc` (the E / I line) is always the
 * lowest, at the very bottom; more lines go above it. The lines touch each other (the engines have
 * no gap between them); a gap stays between the chart and the top line. base: the height the line
 * size and the margin are taken from (default the picture's): a picture made taller for more lines
 * (src/ui/videoPip.js) keeps the lines and the chart of its base.
 */
export function pipLayout(width, height, radius = 0, rows = 1, base = height) {
  const b = Number.isFinite(base) && base > 0 ? Math.min(base, height) : height;
  const pad = Math.max(cornerPad(radius), Math.round(Math.min(width, b) * 0.015));
  const { line, gap } = lineOf(width, b);
  const W = width - 2 * pad, bottom = height - pad;
  const n = Math.max(1, Math.floor(rows) || 1);
  const lines = Array.from({ length: n }, (_, k) => ({ x: pad, y: bottom - (k + 1) * line, w: W, h: line }));
  return {
    pad, line,
    chart: { x: pad, y: pad, w: W, h: lines.at(-1).y - gap - pad },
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
  const k = Math.min(1, r.w / total), s = s0 * k, y = r.y + r.h / 2;
  let x = r.x + (r.w - total * k) / 2 + edge * k;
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
 * with no BOS), or null when that timeframe's data is not known. Returns the rows in the
 * order the line shows them, left to right: I (internal), then E (external), each
 * { key, cells: [M1, M5, M15], pill }:
 *   cell  { tf, dir (+1 / −1, 0 none), state, whipsaw }. state: 'bos' the latest break is a BOS, so
 *         the direction is confirmed (also a trend whose first break was a BOS and has had no CHoCH);
 *         'choch' the latest break is a CHoCH and no BOS has followed it its way yet (a BOS from
 *         before the CHoCH, against it or its way but older, does not confirm it); 'none' no break yet;
 *         'na' unknown. whipsaw: a 'choch' that followed another CHoCH with no BOS between (run ≥ 2).
 *   pill  { from, to, dir, sure } or null: all three timeframes lean one way (from 0 to 2), else only
 *         M5 and M15 do (from 1 to 2: M1 against them is most likely a pullback). sure: every
 *         timeframe under it is confirmed. An unknown timeframe leans no way.
 */
export function smcOf(byTf = null) {
  const dir = (x) => (x === 1 || x === -1 ? x : 0);
  const cellOf = (tf, level) => {
    const x = byTf?.[tf]?.[level];
    if (!x) return { tf, dir: 0, state: 'na', whipsaw: false };
    const choch = dir(x.choch), bos = dir(x.bos);
    if (!choch && !bos) return { tf, dir: 0, state: 'none', whipsaw: false };
    if (!choch) return { tf, dir: bos, state: 'bos', whipsaw: false };
    const older = Number.isFinite(x.bosT) && Number.isFinite(x.chochT) && x.bosT < x.chochT;
    const confirmed = bos === choch && !older;
    return { tf, dir: choch, state: confirmed ? 'bos' : 'choch', whipsaw: !confirmed && Number.isInteger(x.run) && x.run >= 2 };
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

/** The E / I line's colour of a side: bullish green, bearish red, none grey. */
const smcColor = (dir) => COLORS[dir > 0 ? 'bull' : dir < 0 ? 'bear' : 'na'];

/** "I 1▼ 5▼ 15▲ · E 1▲ 5▽~ 15▲" as parts: a row's tag, its three cells, and the pill behind some of them. */
function smcParts(rows) {
  const parts = [];
  rows.forEach((r, i) => {
    if (i) parts.push({ text: '·', color: COLORS.muted });
    parts.push({ text: r.key, color: COLORS.muted });
    const segs = [], span = [];
    r.cells.forEach((cell, k) => {
      if (k) segs.push({ text: ' ', color: COLORS.muted, scale: 0.8 });
      const from = segs.length;
      segs.push({ text: SMC_TAG[cell.tf], color: COLORS.muted, scale: 0.72, dy: -0.18 });
      if (cell.state === 'bos' || cell.state === 'choch') segs.push({ tri: { up: cell.dir > 0, hollow: cell.state === 'choch' }, color: smcColor(cell.dir) });
      else segs.push({ bar: true, color: COLORS.na });
      if (cell.whipsaw) segs.push({ text: '~', color: COLORS.poc, scale: 0.85 });
      span.push([from, segs.length - 1]);
    });
    const pill = r.pill ? [{ from: span[r.pill.from][0], to: span[r.pill.to][1], color: smcColor(r.pill.dir),
      a: PILL_ALPHA[r.pill.from === 0 ? 'all' : 'big'][r.pill.sure ? 1 : 0] }] : [];
    parts.push({ segs, pills: pill });
  });
  return parts;
}

/** A range as the chart can draw it (src/analyzers/range.js), or null. */
function rangeOk(r) {
  return r && [r.start, r.end, r.hi, r.lo, r.poc].every(Number.isFinite) && r.hi > r.lo && r.end >= r.start ? r : null;
}

/**
 * The chart: the finished candles of the context and the running one ({ t, o, h, l, c }), newest
 * last, the ranges kept (src/analyzers/range.js `ranges`), the whole seconds left until the
 * running candle closes (left; null without a running candle or a time) and the lines of the
 * latest CHoCH and BOS of `structure` (the E one, src/analyzers/structure.js; structureLines).
 */
export function chartOf(recent, live, label = 'M5', ranges = [], left = null, structure = null) {
  const ok = (b) => b && [b.o, b.h, b.l, b.c].every(Number.isFinite);
  const run = ok(live) ? live : null;
  const closed = (recent ?? []).filter((b) => ok(b) && (!run || b.t < run.t));
  const boxes = (Array.isArray(ranges) ? ranges : []).map(rangeOk).filter(Boolean);
  const secs = run && Number.isFinite(left) ? Math.max(0, Math.ceil(left)) : null;
  return { label, candles: run ? [...closed, run] : closed, price: run?.c ?? null, running: Boolean(run), ranges: boxes, left: secs,
    lines: structureLines(structure) };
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
    const maxW = Math.min(0.45 * (xEnd - x0), 5 * slot);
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

/**
 * A structure line's width and its word's size: 3 px and 28 px in a 1280 × 720 picture (thinner
 * than a range's POC is strong, its word smaller than the E / I line's text).
 */
const structureStyle = (line) => ({ width: Math.max(1.5, 0.04 * line), size: 0.36 * line, gap: 0.08 * line });

/**
 * Where a structure line lies among the candles shown (list, newest last): x0 at its swing's
 * candle (the left edge when that is off the chart), x1 at the candle that broke it. null when
 * the breaking candle is not shown.
 */
function lineSpan(list, b, midOf, area) {
  const i1 = list.findIndex((x) => x.t === b.t);
  if (i1 < 0) return null;
  const i0 = b.from < list[0].t ? -1 : list.findIndex((x) => x.t >= b.from);
  return { x0: i0 < 0 ? area.x : midOf(Math.min(i0, i1)), x1: midOf(i1) };
}

/** A structure line over the candles: a thin line at the swing's price from x0 to x1. */
function structureLine(c, b, { x0, x1 }, py, line) {
  const { width } = structureStyle(line);
  c.fillStyle = b.old ? COLORS.na : COLORS[b.dir > 0 ? 'bull' : 'bear'];
  c.fillRect(x0, py(b.price) - width / 2, Math.max(width, x1 - x0), width);
}

/**
 * A structure line's word ("CHoCH▲", "BOS▼") centred on it, over an up break and under a down
 * one, inside the area: on the other side when that would cover a word already placed (taken),
 * none when both would. Adds its box to taken.
 */
function structureWord(c, b, { x0, x1 }, py, area, line, taken) {
  const { size, gap } = structureStyle(line);
  const word = `${b.kind}${b.dir > 0 ? '▲' : '▼'}`, w = measure(c, word, size), y = py(b.price);
  const x = Math.min(Math.max((x0 + x1) / 2, area.x + w / 2), area.x + area.w - w / 2);
  for (const side of b.dir > 0 ? [-1, 1] : [1, -1]) {
    const ty = Math.min(Math.max(y + side * (gap + size / 2), area.y + size / 2), area.y + area.h - size / 2);
    const box = { x0: x - w / 2, x1: x + w / 2, y0: ty - size / 2, y1: ty + size / 2 };
    if (taken.some((o) => Math.min(o.x1, box.x1) > Math.max(o.x0, box.x0) && Math.min(o.y1, box.y1) > Math.max(o.y0, box.y0))) continue;
    text(c, word, x, ty, size, b.old ? COLORS.na : COLORS[b.dir > 0 ? 'bull' : 'bear'], { align: 'center' });
    taken.push(box);
    return;
  }
}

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

/** The badge of a chart whose label ended at labelW and whose time left took leftW (0: none), in its box r with text size ls. */
function statusAt(c, ch, r, ls, labelW, leftW, st) {
  if (!STATUS[st]) return;
  const cx = r.x + r.w / 2, gap = 0.5 * ls;
  const lim = Math.min(cx - (r.x + labelW + gap), r.x + r.w - leftW - gap - cx); // half the free span around the middle
  const left = Number.isFinite(ch.left) ? ch.left : null;
  statusBadge(c, st, cx - lim, cx + lim, r.y + ls * 0.6, ls, left == null || left % 2 === 0, left ?? 0);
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
 * The candle chart in box r: as many of the newest candles as fit at `slot` px each, and the
 * ranges and the latest E CHoCH / BOS lines among them. No candles: "no data yet".
 * ch: { label, candles: [{ t, o, h, l, c }], price, running, ranges, left, lines } (chartOf).
 * ex: { status (statusOf: the badge, none without it), vol (volOf's value or null: the volatility
 * line, "--" for null; none when undefined) }. The badge is also drawn without candles.
 */
function candleChart(c, ch, r, line, ex = {}) {
  const ls = 0.7 * line, ps = 0.6 * line, slot = Math.max(5, 0.4 * line);
  const area = { x: r.x, y: r.y + ls * 1.2, w: r.w, h: r.h - ls * 1.2 - ps * 1.2 };
  const labelW = text(c, ch.label, r.x, r.y + ls * 0.6, ls, COLORS.info, { maxW: r.w * 0.4 });
  const list = (ch.candles ?? []).slice(-Math.max(1, Math.floor(area.w / slot)));
  if (!list.length || !(area.h > 0)) {
    text(c, 'no data yet', r.x + r.w / 2, r.y + r.h / 2, ps, COLORS.na, { align: 'center', maxW: r.w * 0.9 });
    statusAt(c, ch, r, ls, labelW, 0, ex.status);
    return;
  }
  // newest candle at the right edge
  const right = area.x + area.w;
  const midOf = (i) => right - (list.length - 1 - i) * slot - slot / 2;
  // the ranges seen: from their first candle shown (x0; own candles up to x1) on to the right
  // edge while they run, to the breakout candle's middle once broken (xEnd)
  const drawn = (ch.ranges ?? []).map((r) => {
    const span = rangeSpan(list, r);
    if (!span) return null;
    const x0 = Math.max(area.x, span.i0 < 0 ? area.x : midOf(span.i0) - slot / 2);
    const x1 = span.i1 < 0 ? area.x : midOf(span.i1) + slot / 2;
    const xEnd = span.iOut >= 0 ? midOf(span.iOut) : span.out ? x1 : right;
    return xEnd > x0 ? { r, span, x0, x1, xEnd } : null;
  }).filter(Boolean);
  // the latest E CHoCH and BOS whose breaking candle is shown
  const marks = (ch.lines ?? []).map((b) => ({ b, span: lineSpan(list, b, midOf, area) })).filter((m) => m.span);
  let hi = -Infinity, lo = Infinity;
  for (const b of list) { if (b.h > hi) hi = b.h; if (b.l < lo) lo = b.l; }
  for (const { r: rg } of drawn) { hi = Math.max(hi, rg.hi); lo = Math.min(lo, rg.lo); } // a box drawn is whole on the scale
  for (const { b } of marks) { hi = Math.max(hi, b.price); lo = Math.min(lo, b.price); } // and a line drawn
  if (!(hi > lo)) { hi += 1; lo -= 1; }
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  // top right: the time left until the running candle closes; between it and the label: the status badge
  const leftW = Number.isFinite(ch.left) ? text(c, leftText(ch.left), r.x + r.w, r.y + ls * 0.6, ls, COLORS.text, { align: 'right', maxW: Math.max(0, r.w - labelW - ls) }) : 0;
  statusAt(c, ch, r, ls, labelW, leftW, ex.status);
  // bottom right, in the strip under the candles: the market's volatility, one small line
  if (ex.vol !== undefined) volLine(c, ex.vol, r.x + r.w, area.y + area.h + ps * 0.6, 0.38 * line, r.w * 0.9);
  for (const d of drawn) rangeBack(c, d.r, d.x0, d.x1, d.xEnd, py, line, slot);
  // the candles: one path and one fill per colour
  const body = Math.max(1, slot * 0.66), wick = Math.max(1, body / 4);
  const bars = { bull: [], bear: [], na: [] };
  list.forEach((b, i) => {
    const mid = midOf(i);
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
      const k = list.findIndex((b) => b.t === f.t);
      if (k >= 0) breakoutMark(c, list[k], midOf(k), f.dir, py, area, line, true);
    }
    if (span.iOut >= 0) breakoutMark(c, list[span.iOut], midOf(span.iOut), span.out.dir, py, area, line);
  }
  // the latest E BOS and CHoCH lines (the CHoCH on top), then their words (the CHoCH's first)
  for (const { b, span } of marks) structureLine(c, b, span, py, line);
  const taken = [];
  for (const { b, span } of [...marks].reverse()) structureWord(c, b, span, py, area, line, taken);
  // the price now: a faint thin line across the chart
  if (Number.isFinite(ch.price) && ch.running) {
    const was = c.globalAlpha, { price } = rangeLines(line);
    c.globalAlpha = was * 0.35;
    c.fillStyle = COLORS.text;
    c.fillRect(area.x, py(ch.price) - price / 2, area.w, price);
    c.globalAlpha = was;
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
 * Micro · Middle · Main as three short bars centred on (cx, y), longer the more weight the depth
 * has, each in its own side's colour (slate: no side; an outline: unknown). u: the row's height × k.
 */
function depthBars(c, tf, cx, y, u, h) {
  const T = TREND_COLORS, len = [0.2, 0.3, 0.42].map((f) => f * u), gap = 0.07 * u, th = 0.13 * h;
  let x = cx - (len[0] + len[1] + len[2] + 2 * gap) / 2;
  DEPTHS.forEach((d, i) => {
    roundRect(c, x, y - th / 2, len[i], th, th / 2);
    const lean = tf.reading?.lean?.[d] ?? null;
    if (!tf.tiles[i]) {
      c.strokeStyle = alpha(T.na, 0.7); c.lineWidth = Math.max(1, 0.02 * h); c.stroke();
    } else {
      c.fillStyle = lean ? sideColor(lean) : alpha(T.na, 0.6); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = Math.max(1, 0.02 * h); c.stroke(); // stays apart from a chip of its colour
    }
    x += len[i] + gap;
  });
}

/**
 * The trend-strength row in box r, one line (trendOf): per timeframe its label and one chip, the
 * reading over three depth bars; the chip tinted by the reading's side, the deeper the stronger
 * (slate: sideways), an amber edge when a reversal may be starting (Micro and Middle both against
 * Main), a dashed edge and "––" when unknown. At the end how many timeframes lean bullish ▲ and
 * bearish ▼, on a filled pill when all three lean the same way. Shrunk together to fit, as the
 * E / I line.
 */
function trendRow(c, t, r) {
  const T = TREND_COLORS, h = r.h;
  const lab0 = 0.32 * h, num0 = 0.42 * h, bad0 = 0.4 * h;
  const lw = measure(c, 'M15', lab0) + 0.14 * h, chip = 1.8 * h, gap = 0.24 * h;
  const badge = [[String(t.up), t.up || t.aligned ? T.text : T.label], ['▲', T.bull], ['  ', T.text], [String(t.down), t.down || t.aligned ? T.text : T.label], ['▼', T.bear]];
  const bw = badge.reduce((a, [s]) => a + measure(c, s, bad0), 0), pad = 0.25 * bad0;
  const total = 3 * (lw + chip) + 3 * gap + 2 * pad + bw;
  const k = Math.min(1, r.w / total);
  const mid = r.y + h / 2, cy = r.y + 0.06 * h, ch = 0.88 * h, rad = 0.2 * h;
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
    readingText(c, rd, x + w / 2, r.y + 0.35 * h, num0 * k);
    depthBars(c, tf, x + w / 2, r.y + 0.75 * h, h * k, h);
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
/** The timeframes of the cards, left to right (M5, the one the reading is about, in the middle). */
export const RSI_ROW = Object.freeze(['M1', 'M5', 'M15']);
/** One timeframe per line in a picture taller than wide: M5 first. */
const RSI_COLUMN = Object.freeze(['M5', 'M1', 'M15']);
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
const TIMING = Object.freeze({ ready: ['READY', 'bull', false], wait: ['WAIT', 'warn', true], late: ['LATE', 'na', true] });
const CONTEXT = Object.freeze({ with: ['WITH', 'bull'], neutral: ['NEUTRAL', 'na'], against: ['AGAINST', 'bear'] });

/** Lines the RSI engine takes in a picture `width` wide with a chart and first lines `base` high: its own and one kept for a volume engine. */
export function rsiLines(width, base) {
  return width < base ? RSI_COLUMN.length + 2 : 3;
}

/** How much taller a picture of base height `base` is made for the RSI engine, so its chart keeps its height (the engines' lines touch: one gap less). */
export function rsiExtra(width, base) {
  const { line, gap } = lineOf(width, base);
  return rsiLines(width, base) * line - gap;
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
      timing: TIMING[m.timing] ? m.timing : null, context: CONTEXT[m.context] ? m.context : null,
    };
  }
  return { M1: tf(x?.M1), M5: tf(x?.M5), M15: tf(x?.M15), m5 };
}

/** The width of items at size s0 with gap × s0 between them. */
const itemsW = (items, s0, gap) => items.reduce((a, it) => a + it.w(s0), 0) + gap * s0 * (items.length - 1);

/**
 * Items on one line in box r: [{ w (its width at size s), draw(x, cy, s) }], centred, shrunk
 * together when wider than the box (as the E / I line). s0: their size; gap × s0 between them.
 */
function fitItems(c, r, items, s0, gap) {
  const total = itemsW(items, s0, gap);
  const k = Math.min(1, r.w / total), s = s0 * k, cy = r.y + r.h / 2;
  let x = r.x + (r.w - total * k) / 2;
  for (const it of items) { it.draw(x, cy, s); x += it.w(s0) * k + gap * s; }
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

/** The M5 reading's line items (state, stage, bounce, fuel). short: the shorter words. */
function rsiBannerItems(c, m, short) {
  const T = RSI_COLORS, items = [];
  const label = (str, k, color) => ({ w: (s) => measure(c, str, k * s), draw: (x, cy, s) => text(c, str, x, cy, k * s, color) });
  items.push(label('M5', 0.82, T.info));
  if (!m) {
    items.push(label('RSI UNKNOWN', 1, T.na));
    items.push(stageItem(c, 'NO DATA', 0, T.na));
    items.push(label(short ? 'NO SETUP' : 'NO BOUNCE SETUP', 0.7, T.na));
    return items;
  }
  const S = RSI_STATES[m.state], col = S.color(m.side), [word, lit] = RSI_STAGES[m.stage];
  items.push(label(S.word(m.side), 1, col));
  items.push(stageItem(c, word, lit, m.stage === 'void' ? T.na : col));
  const b = m.bounce;
  if (b) {
    const name = b.type === 'exh' ? (short ? 'EXH BOUNCE' : 'EXHAUSTION BOUNCE') : (short ? 'PB BOUNCE' : 'PULLBACK BOUNCE');
    const bc = rsiSide(b.dir), done = b.stage === 'conf' || b.stage === 'weak';
    items.push({
      w: (s) => 1.4 * s + measure(c, name, 0.78 * s) + 0.3 * s,
      draw: (x, cy, s) => {
        roundRect(c, x, cy - 0.6 * s, 1.4 * s + measure(c, name, 0.78 * s) + 0.3 * s, 1.2 * s, 0.3 * s);
        if (done) { c.fillStyle = alpha(bc, 0.2); c.fill(); c.strokeStyle = bc; c.lineWidth = Math.max(1.5, 0.06 * s); c.stroke(); } else dashed(c, s, bc);
        (b.type === 'exh' ? uturn : stepArrow)(c, x + 0.3 * s, cy, 0.85 * s, b.dir, bc);
        text(c, name, x + 1.4 * s, cy, 0.78 * s, bc);
      },
    });
  } else items.push(label(short ? 'NO SETUP' : 'NO BOUNCE SETUP', 0.7, T.na));
  if (m.fuel != null && m.side) {
    const lab = m.side > 0 ? 'BUY FUEL' : 'SELL FUEL', fc = rsiSide(m.side), num = String(m.fuel).padStart(2, '0');
    const head = (s) => Math.max(measure(c, lab, 0.48 * s), 2.1 * s);
    items.push({
      w: (s) => head(s) + 0.2 * s + measure(c, num, 0.82 * s),
      draw: (x, cy, s) => {
        text(c, lab, x, cy - 0.4 * s, 0.48 * s, T.label);
        const lit = Math.ceil(m.fuel / 20), bw = 0.34 * s, g = 0.1 * s, h = 0.5 * s;
        for (let i = 0; i < 5; i++) {
          roundRect(c, x + i * (bw + g), cy + 0.32 * s - h / 2, bw, h, 0.08 * s);
          c.fillStyle = i < lit ? fc : T.dim;
          c.fill();
        }
        text(c, num, x + head(s) + 0.2 * s, cy, 0.82 * s, T.text);
      },
    });
  }
  return items;
}

/** A stage: its word over three dots (lit of them lit). */
function stageItem(c, word, lit, color) {
  return {
    w: (s) => Math.max(measure(c, word, 0.48 * s), 1.9 * s),
    draw: (x, cy, s) => {
      text(c, word, x, cy - 0.36 * s, 0.48 * s, RSI_COLORS.muted);
      for (let i = 0; i < 3; i++) dot(c, x + 0.26 * s + i * 0.66 * s, cy + 0.3 * s, 0.21 * s, i < lit ? color : RSI_COLORS.dim);
    },
  };
}

/** The M5 reading's line in box r (the shorter words when the long ones would shrink much). */
function rsiBanner(c, m, r) {
  const s0 = 0.42 * r.h, gap = 0.45;
  const items = rsiBannerItems(c, m, false);
  fitItems(c, r, itemsW(items, s0, gap) > r.w / 0.85 ? rsiBannerItems(c, m, true) : items, s0, gap);
}

/** RSI 3 · 7 · 14 as three cells of size s from x: tinted by side, amber edge at the zone, the slope's mark; unknown: dashed "––". */
function rsiCells(c, x, cy, s, t) {
  const T = RSI_COLORS, cw = 1.62 * s, g = 0.14 * s, h = 1.24 * s;
  for (let i = 0; i < 3; i++) {
    const x0 = x + i * (cw + g);
    roundRect(c, x0, cy - h / 2, cw, h, 0.2 * s);
    if (!t) {
      dashed(c, s, alpha(T.na, 0.6));
      text(c, '––', x0 + cw / 2, cy, 0.7 * s, T.na, { align: 'center' });
      continue;
    }
    const v = t.r[i], sl = t.slope[i];
    c.fillStyle = alpha(v >= 50 ? T.bull : T.bear, 0.1 + 0.45 * Math.min(1, Math.abs(v - 50) / 30));
    c.fill();
    if (t.zone[i]) { c.strokeStyle = T.warn; c.lineWidth = Math.max(1.5, 0.08 * s); c.stroke(); }
    // the period under its number, where it is big enough to read (their text boxes apart)
    const tag = 0.32 * s, ny = tag >= 9 ? cy - 0.16 * s : cy;
    text(c, String(v).padStart(2, '0'), x0 + 0.1 * s, ny, tag >= 9 ? 0.76 * s : 0.8 * s, T.text);
    const mx = x0 + cw - 0.27 * s;
    if (sl) mark(c, mx, ny, 0.42 * s, sl > 0, Math.abs(sl) < 2, sl > 0 ? T.bull : T.bear);
    else bar(c, mx, ny, 0.42 * s, T.na);
    if (tag >= 9) text(c, String(RSI_PERIODS_SHOWN[i]), x0 + cw / 2, cy + 0.42 * s, tag, alpha(T.label, 0.9), { align: 'center' });
  }
}
const RSI_PERIODS_SHOWN = Object.freeze([3, 7, 14]);
const cellsW = (s) => 3 * 1.62 * s + 2 * 0.14 * s;

/** The divergence chip of size s from x: R / H, its way, dots for the periods; filled confirmed, dashed developing, struck through void. */
function divChip(c, x, cy, s, d) {
  const T = RSI_COLORS, w = 2.35 * s, h = s;
  if (!d) { bar(c, x + w / 2, cy, s, T.na); return; }
  const gone = d.stage === 'void', col = gone ? T.na : rsiSide(d.dir), done = d.stage === 'conf' || d.stage === 'weak';
  roundRect(c, x, cy - h / 2, w, h, 0.25 * s);
  if (done) { c.fillStyle = alpha(col, 0.28); c.fill(); c.strokeStyle = col; c.lineWidth = Math.max(1.5, 0.07 * s); c.stroke(); } else dashed(c, s, col);
  text(c, d.kind, x + 0.18 * s, cy - 0.1 * s, 0.62 * s, done ? T.text : col);
  mark(c, x + 1.0 * s, cy - 0.1 * s, 0.72 * s, d.dir > 0, !done, col);
  RSI_PERIODS_SHOWN.forEach((n, i) => dot(c, x + 1.6 * s + i * 0.27 * s, cy + 0.24 * s, 0.09 * s, d.layers.includes(n) ? col : T.dim));
  if (gone) {
    c.strokeStyle = T.na; c.lineWidth = Math.max(1.5, 0.08 * s);
    c.beginPath(); c.moveTo(x + 0.1 * s, cy + 0.4 * s); c.lineTo(x + w - 0.1 * s, cy - 0.4 * s); c.stroke();
  }
}

/** The stochastic of size s from x: "STO" and its turn (filled from its extreme zone, hollow otherwise; a bar: none / unknown). */
function stoChip(c, x, cy, s, st) {
  const w0 = measure(c, 'STO', 0.62 * s);
  text(c, 'STO', x, cy, 0.62 * s, RSI_COLORS.label);
  if (st?.dir) mark(c, x + w0 + 0.42 * s, cy, 0.8 * s, st.dir > 0, !st.extreme, rsiSide(st.dir));
  else bar(c, x + w0 + 0.42 * s, cy, 0.8 * s, RSI_COLORS.na);
}
const stoW = (c, s) => measure(c, 'STO', 0.62 * s) + 0.85 * s;

/**
 * One timeframe's card in box r: its label, cells, divergence, stochastic and its word for the M5
 * move (M1 timing, M15 context). Draws its background; returns its items and the box they go in.
 */
function rsiCard(c, id, t, m, r) {
  const T = RSI_COLORS, main = id === 'M5', h = r.h;
  roundRect(c, r.x, r.y + 0.07 * h, r.w, 0.86 * h, 0.2 * h);
  if (t) { c.fillStyle = t.side ? alpha(rsiSide(t.side), main ? 0.16 : 0.1) : alpha('#ffffff', 0.05); c.fill(); }
  if (main) { c.strokeStyle = alpha(T.info, 0.85); c.lineWidth = Math.max(1.5, 0.03 * h); c.stroke(); }
  else if (!t) dashed(c, h, alpha(T.na, 0.5));
  const items = [
    { w: (s) => measure(c, id, 0.8 * s), draw: (x, cy, s) => text(c, id, x, cy, 0.8 * s, main ? T.info : T.label) },
    { w: (s) => cellsW(0.95 * s), draw: (x, cy, s) => rsiCells(c, x, cy, 0.95 * s, t) },
    { w: (s) => 2.35 * 0.85 * s, draw: (x, cy, s) => divChip(c, x, cy, 0.85 * s, t?.div ?? null) },
    { w: (s) => stoW(c, 0.85 * s), draw: (x, cy, s) => stoChip(c, x, cy, 0.85 * s, t?.sto ?? null) },
  ];
  const timing = id === 'M1' && m?.timing ? TIMING[m.timing] : null, context = id === 'M15' && m?.context ? CONTEXT[m.context] : null;
  if (timing) {
    const [word, tone, hollow] = timing;
    items.push({ w: (s) => 0.5 * s + measure(c, word, 0.62 * s), draw: (x, cy, s) => { dot(c, x + 0.18 * s, cy, 0.17 * s, T[tone], hollow); text(c, word, x + 0.45 * s, cy, 0.62 * s, T[tone]); } });
  }
  if (context) {
    const [word, tone] = context, way = t?.side || (m.bounce?.dir ?? m.side);
    items.push({ w: (s) => 0.5 * s + measure(c, word, 0.62 * s), draw: (x, cy, s) => {
      if (way) mark(c, x + 0.18 * s, cy, 0.5 * s, way > 0, true, T[tone]); else bar(c, x + 0.18 * s, cy, 0.5 * s, T[tone]);
      text(c, word, x + 0.45 * s, cy, 0.62 * s, T[tone]);
    } });
  }
  return { items, box: { x: r.x + 0.1 * h, y: r.y, w: r.w - 0.2 * h, h }, s0: 0.4 * h };
}

/** Cards' items, each card's shrunk only as much as it needs (the M5 card keeps its size when M15 has more to say). */
function rsiCards(c, cards) {
  for (const d of cards) fitItems(c, d.box, d.items, d.s0, 0.24);
}

/**
 * The RSI engine in its lines (the lowest first, from pipLayout): landscape the cards, then the M5
 * line; portrait (more lines) one card per timeframe, then the M5 line. The top line is kept empty
 * for a volume engine.
 */
function rsiRows(c, rsi, lines) {
  const m = rsi.m5;
  if (lines.length > 3) {
    rsiCards(c, RSI_COLUMN.map((id, i) => rsiCard(c, id, rsi[id], m, lines[RSI_COLUMN.length - 1 - i])));
    rsiBanner(c, m, lines[RSI_COLUMN.length]);
    return;
  }
  const r = lines[0], g = 0.012 * r.w, w = (r.w - 2 * g) / 3;
  rsiCards(c, RSI_ROW.map((id, i) => rsiCard(c, id, rsi[id], m, { x: r.x + i * (w + g), y: r.y, w, h: r.h })));
  rsiBanner(c, m, lines[1]);
}

/**
 * Paints the whole floating window. model: { live, status, chart (chartOf), smc (smcOf), trend, vol, lines, rsi }.
 * status (optional, statusOf): the badge at the top; also drawn without a chart ("no data yet").
 * vol (optional, volOf's value, or null): the volatility line under the chart, "--" for null and
 * whenever the data is not live; none when the key is missing.
 * trend (optional, trendOf): the trend-strength row, right above the E / I line.
 * lines (optional): more lines of text above those, the lowest first, each a list of
 * parts ({ text, color } or { segs: [{ text, color }] }); the E / I line stays at the very bottom.
 * rsi (optional, src/analyzers/rsi.js rsiModel; null: unknown): the RSI engine above those, and
 * above it the empty line kept for a volume engine; none when the key is missing.
 * opts: width, height (picture px), radius (the window's corner radius in picture px), base (the
 * height the lines and the chart are sized for: a picture made taller for the RSI engine keeps them).
 * Returns the layout used.
 */
export function drawPip(c, model, { width, height, radius = 0, base = height } = {}) {
  const extra = (Array.isArray(model.lines) ? model.lines : []).filter((p) => Array.isArray(p) && p.length);
  const trend = model.trend && Array.isArray(model.trend.tfs) ? model.trend : null;
  const rsi = model.rsi === undefined ? null : rsiOf(model.rsi);
  const b = Number.isFinite(base) && base > 0 ? Math.min(base, height) : height;
  const below = 1 + (trend ? 1 : 0) + extra.length;
  const L = pipLayout(width, height, radius, below + (rsi ? rsiLines(width, b) : 0), b);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = model.live ? 1 : FROZEN;
  candleChart(c, model.chart ?? { label: 'M5', candles: [] }, L.chart, L.line, {
    status: model.status,
    vol: model.vol === undefined ? undefined : model.live ? volOf(model.vol) : null,
  });
  row(c, smcParts(model.smc ?? smcOf(null)), L.smc);
  if (trend) trendRow(c, trend, L.rows[1]);
  extra.forEach((parts, k) => row(c, parts, L.rows[k + 1 + (trend ? 1 : 0)]));
  if (rsi) rsiRows(c, rsi, L.rows.slice(below));
  c.globalAlpha = 1;
  return L;
}
