/*
 * Paints the phone's floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - The M5 live candle chart fills the picture: its label (top left), the time left until the
 *    running candle closes (top right, "3:42"), the lowest price shown (bottom right), the
 *    candles (green up, red down, grey unchanged; the running one on the right moves with the
 *    price) and a faint thin line at the price now.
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
 *  - At the very bottom one line: the M5 E / I structure, "E CH▲ 3/1 BOS▲ · I CH▼ 0/2 BOS▲"
 *    (▲ green bullish, ▼ red bearish, – grey none yet; a BOS from before the latest CHoCH is
 *    grey: only a BOS after it, its way, confirms the new trend). "3/1": the bullish / bearish
 *    range breakouts since the latest CHoCH of that row (E: since E CH turned, I: since I CH
 *    turned). It always stays one line: its text shrinks to fit. More lines (model.lines) go above it, never below.
 *  - Right above it, one line: the trend strength of M1, M5 and M15 (src/analyzers/trend.js), per
 *    timeframe one chip: its reading (Micro, Middle and Main weighted together, trendReading) as an
 *    arrow and a number, the chip as deep as the trend is strong, and under it three short bars,
 *    Micro · Middle · Main (longer: more weight), each in its own side's colour. An amber edge: Micro
 *    and Middle both against Main (a reversal may be starting). At the end how many of the three
 *    timeframes lean bullish ▲ / bearish ▼, filled when all three lean the same way.
 *  - Phones round the window's corners: everything stays inside a margin the rounding cannot
 *    reach (cornerPad). Every text is measured and shrunk to its own box.
 *  - Data that is not live (offline, stale, syncing): the whole picture is dimmed.
 */
import { trendReading, TREND_LEAN } from '../analyzers/trend.js';

export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', line: '#263042', poc: '#f5b83d', vol: '#ffffff',
};
/** Corner radius of a phone's floating window in CSS px (Android about 28): the margin is sized from it. */
export const CORNER_CSS = 28;
/** Opacity of the picture when its data is not live. */
const FROZEN = 0.55;
/** A structure direction as drawn: ▲ bullish, ▼ bearish, – none yet. */
const MARK = { 1: ['▲', 'bull'], '-1': ['▼', 'bear'], 0: ['–', 'na'] };

/** Margin that keeps a rectangle clear of a rounded corner of radius r (plus 2 px). */
export function cornerPad(radius) {
  return Math.ceil(Math.max(0, radius) * (1 - Math.SQRT1_2)) + 2;
}

/**
 * The chart's box and `rows` lines of text under it, inside the corner margin; `line` = a line's
 * height. rows: the boxes of the lines, the lowest first: `smc` (the E / I line) is always the
 * lowest, at the very bottom; more lines go above it.
 */
export function pipLayout(width, height, radius = 0, rows = 1) {
  const pad = Math.max(cornerPad(radius), Math.round(Math.min(width, height) * 0.015));
  const line = Math.round(Math.min(height * 0.11, width * 0.075));
  const W = width - 2 * pad, bottom = height - pad, gap = Math.round(0.2 * line);
  const n = Math.max(1, Math.floor(rows) || 1);
  const lines = Array.from({ length: n }, (_, k) => ({ x: pad, y: bottom - (k + 1) * line - k * gap, w: W, h: line }));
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

/**
 * A centred line of parts, shrunk together when wider than the box. A part is { text, color },
 * or { segs: [{ text, color }] }: texts of their own colours drawn touching ("3/1").
 */
function row(c, parts, r) {
  const s0 = 0.72 * r.h, gap0 = 0.3 * s0;
  const width = (p, s) => (p.segs ? p.segs.reduce((a, g) => a + measure(c, g.text, s), 0) : measure(c, p.text, s));
  const w0 = parts.map((p) => width(p, s0));
  const total = w0.reduce((a, b) => a + b, 0) + gap0 * (parts.length - 1);
  const k = Math.min(1, r.w / total), y = r.y + r.h / 2;
  let x = r.x + (r.w - total * k) / 2;
  parts.forEach((p, i) => {
    const w = w0[i] * k;
    if (p.segs) {
      let xs = x;
      for (const g of p.segs) xs += text(c, g.text, xs, y, s0 * k, g.color);
    } else text(c, p.text, x, y, s0 * k, p.color, { maxW: w + 1 });
    x += w + gap0 * k;
  });
}

/**
 * E / I rows of a snapshot's structure: the latest CHoCH and BOS of each, +1 / −1, 0 none yet
 * (bosT / chochT: the times of their candles). The BOS is old (grey) when it came before the
 * latest CHoCH: against it, or its way but older (times known); only a BOS after the CHoCH
 * confirms the new trend. breakouts ({ external, internal }, each { up, down }): the range
 * breakouts since the latest E CHoCH and since the latest I CHoCH, shown on that row after its
 * CH (`count`; null when unknown, or before any CHoCH of that row).
 */
export function smcOf(structure, breakouts = null) {
  const dir = (x) => (x === 1 || x === -1 ? x : 0);
  const whole = (x) => Number.isInteger(x) && x >= 0;
  const count = (b) => (whole(b?.up) && whole(b?.down) ? { up: b.up, down: b.down } : null);
  return [['E', structure?.external, breakouts?.external], ['I', structure?.internal, breakouts?.internal]].map(([key, x, b]) => {
    const choch = dir(x?.choch), bos = dir(x?.bos);
    const older = Number.isFinite(x?.bosT) && Number.isFinite(x?.chochT) && x.bosT < x.chochT;
    return { key, choch, bos, bosOld: choch !== 0 && bos !== 0 && (bos !== choch || older), count: choch !== 0 ? count(b) : null };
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

/** "E CH▲ 3/1 BOS▲ · I CH▼ 0/2 BOS▲" as coloured parts. */
function smcParts(rows) {
  const parts = [];
  rows.forEach((r, i) => {
    if (i) parts.push({ text: '·', color: COLORS.muted });
    const [ca, ct] = MARK[r.choch] ?? MARK[0], [ba, bt] = MARK[r.bos] ?? MARK[0];
    parts.push({ text: r.key, color: COLORS.muted }, { text: `CH${ca}`, color: COLORS[ct] });
    if (r.count) {
      parts.push({ segs: [{ text: String(r.count.up), color: COLORS.bull }, { text: '/', color: COLORS.muted },
        { text: String(r.count.down), color: COLORS.bear }] });
    }
    parts.push({ text: `BOS${ba}`, color: COLORS[r.bosOld ? 'na' : bt] });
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

/** Whole-number price for the chart's scale: "97,512". */
const priceText = (x) => (Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : '');

/** Seconds left as minutes and seconds: 222 → "3:42", 300 → "5:00". */
export const leftText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * The candle chart in box r: as many of the newest candles as fit at `slot` px each, and the
 * ranges and the latest E CHoCH / BOS lines among them. No candles: "no data yet".
 * ch: { label, candles: [{ t, o, h, l, c }], price, running, ranges, left, lines } (chartOf).
 */
function candleChart(c, ch, r, line) {
  const ls = 0.7 * line, ps = 0.6 * line, slot = Math.max(5, 0.4 * line);
  const area = { x: r.x, y: r.y + ls * 1.2, w: r.w, h: r.h - ls * 1.2 - ps * 1.2 };
  const labelW = text(c, ch.label, r.x, r.y + ls * 0.6, ls, COLORS.info, { maxW: r.w * 0.4 });
  const list = (ch.candles ?? []).slice(-Math.max(1, Math.floor(area.w / slot)));
  if (!list.length || !(area.h > 0)) {
    text(c, 'no data yet', r.x + r.w / 2, r.y + r.h / 2, ps, COLORS.na, { align: 'center', maxW: r.w * 0.9 });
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
  // top right: the time left until the running candle closes
  if (Number.isFinite(ch.left)) text(c, leftText(ch.left), r.x + r.w, r.y + ls * 0.6, ls, COLORS.text, { align: 'right', maxW: Math.max(0, r.w - labelW - ls) });
  text(c, priceText(lo), r.x + r.w, area.y + area.h + ps * 0.6, ps, COLORS.muted, { align: 'right', maxW: r.w * 0.9 });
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

/**
 * Paints the whole floating window. model: { live, chart (chartOf), smc (smcOf), trend, lines }.
 * trend (optional, trendOf): the trend-strength row, right above the E / I line.
 * lines (optional): more lines of text above those, the lowest first, each a list of
 * parts ({ text, color } or { segs: [{ text, color }] }); the E / I line stays at the very bottom.
 * opts: width, height (picture px), radius (the window's corner radius in picture px).
 * Returns the layout used.
 */
export function drawPip(c, model, { width, height, radius = 0 } = {}) {
  const extra = (Array.isArray(model.lines) ? model.lines : []).filter((p) => Array.isArray(p) && p.length);
  const trend = model.trend && Array.isArray(model.trend.tfs) ? model.trend : null;
  const L = pipLayout(width, height, radius, 1 + (trend ? 1 : 0) + extra.length);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = model.live ? 1 : FROZEN;
  candleChart(c, model.chart ?? { label: 'M5', candles: [] }, L.chart, L.line);
  row(c, smcParts(model.smc ?? smcOf(null)), L.smc);
  if (trend) trendRow(c, trend, L.rows[1]);
  extra.forEach((parts, k) => row(c, parts, L.rows[k + 1 + (trend ? 1 : 0)]));
  c.globalAlpha = 1;
  return L;
}
