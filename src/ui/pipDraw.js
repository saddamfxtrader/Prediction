/*
 * Paints the phone's floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - The M5 live candle chart fills the picture: its label (top left), the highest and the
 *    lowest price of the candles shown (right), the candles (green up, red down, grey
 *    unchanged; the running one on the right moves with the price) and a faint line at the
 *    price now.
 *  - On the chart, only the latest consolidation range (src/analyzers/range.js): a thin line at
 *    its high and at its low from its first candle, a small volume profile from its left edge
 *    (grey bars, the fullest one amber) and its POC, an amber line. Blue edges while it runs (to
 *    the right edge); after a breakout it ends at the breakout candle, the broken edge turns green
 *    (above) or red (below), the other one grey, and a small ▲ / ▼ marks that candle. No table,
 *    no text.
 *  - Under it one line: the M5 E / I structure, "E CH▲ 3/1 BOS▲ · I CH▼ BOS▲" (▲ green
 *    bullish, ▼ red bearish, – grey none yet; a BOS from before the latest CHoCH, against it,
 *    is grey). "3/1" (E only): the bullish / bearish range breakouts since the latest E CHoCH.
 *  - Phones round the window's corners: everything stays inside a margin the rounding cannot
 *    reach (cornerPad). Every text is measured and shrunk to its own box.
 *  - Data that is not live (offline, stale, syncing): the whole picture is dimmed.
 */
export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', line: '#263042', poc: '#f5b83d',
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

/** The chart's box and the line under it, inside the corner margin; `line` = the line's height. */
export function pipLayout(width, height, radius = 0) {
  const pad = Math.max(cornerPad(radius), Math.round(Math.min(width, height) * 0.015));
  const line = Math.round(Math.min(height * 0.11, width * 0.075));
  const W = width - 2 * pad, bottom = height - pad, gap = Math.round(0.2 * line);
  return {
    pad, line,
    chart: { x: pad, y: pad, w: W, h: bottom - line - gap - pad },
    smc: { x: pad, y: bottom - line, w: W, h: line },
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
 * E / I rows of a snapshot's structure: the latest CHoCH and BOS of each, +1 / −1, 0 none yet.
 * breakouts ({ up, down }): the range breakouts since the latest E CHoCH, shown on the E row
 * only (`count`; null when unknown, or before any E CHoCH).
 */
export function smcOf(structure, breakouts = null) {
  const dir = (x) => (x === 1 || x === -1 ? x : 0);
  const whole = (x) => Number.isInteger(x) && x >= 0;
  const count = whole(breakouts?.up) && whole(breakouts?.down) ? { up: breakouts.up, down: breakouts.down } : null;
  return [['E', structure?.external], ['I', structure?.internal]].map(([key, x]) => {
    const choch = dir(x?.choch), bos = dir(x?.bos);
    return { key, choch, bos, bosOld: choch !== 0 && bos !== 0 && bos !== choch, count: key === 'E' && choch !== 0 ? count : null };
  });
}

/** "E CH▲ 3/1 BOS▲ · I CH▼ BOS▲" as coloured parts. */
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

/**
 * The chart: the finished candles of the context and the running one ({ t, o, h, l, c }), newest
 * last, and the latest range (src/analyzers/range.js `latest`, or null).
 */
export function chartOf(recent, live, label = 'M5', range = null) {
  const ok = (b) => b && [b.o, b.h, b.l, b.c].every(Number.isFinite);
  const run = ok(live) ? live : null;
  const closed = (recent ?? []).filter((b) => ok(b) && (!run || b.t < run.t));
  const box = range && [range.start, range.hi, range.lo, range.poc].every(Number.isFinite) && range.hi > range.lo ? range : null;
  return { label, candles: run ? [...closed, run] : closed, price: run?.c ?? null, running: Boolean(run), range: box };
}

/**
 * Where the range lies among the candles shown (list, newest last): from its first candle (the
 * first shown one when it began earlier) to the newest one while it runs, or to its breakout
 * candle. null when none of it is shown.
 */
function rangeSpan(list, range) {
  if (!range || !list.length) return null;
  const i0 = list.findIndex((b) => b.t >= range.start);
  let i1 = list.length - 1;
  if (range.out) while (i1 >= 0 && list[i1].t > range.out.t) i1--;
  return i0 < 0 || i1 < i0 ? null : { i0, i1 };
}

/**
 * The range, behind the candles: a thin line at its high and at its low, and its volume profile
 * (grey bars from its left edge, the fullest one, the POC's, amber). Returns what is drawn over
 * the candles: the POC line and the breakout marker.
 */
function rangeBack(c, range, x0, x1, py, line, slot) {
  const thin = Math.max(2, Math.round(0.035 * line));
  const yT = py(range.hi), yB = py(range.lo), dir = range.out?.dir ?? 0;
  const grey = alpha(COLORS.na, 0.55);
  const top = dir < 0 ? grey : dir > 0 ? COLORS.bull : COLORS.info;
  const bottom = dir > 0 ? grey : dir < 0 ? COLORS.bear : COLORS.info;
  c.fillStyle = top;
  c.fillRect(x0, yT - thin / 2, x1 - x0, thin);
  c.fillStyle = bottom;
  c.fillRect(x0, yB - thin / 2, x1 - x0, thin);
  const bins = Array.isArray(range.profile) ? range.profile : [];
  const binH = (yB - yT) / Math.max(1, bins.length), gap = Math.min(2, binH * 0.25);
  const maxW = Math.min(0.45 * (x1 - x0), 5 * slot);
  bins.forEach((v, k) => {
    const w = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) * maxW : 0;
    if (w < 0.5) return;
    c.fillStyle = k === range.pocBin ? alpha(COLORS.poc, 0.55) : alpha(COLORS.muted, 0.22);
    c.fillRect(x0 + thin, yB - (k + 1) * binH + gap / 2, w, Math.max(1, binH - gap));
  });
  return { thin, yP: py(range.poc) };
}

/** A small ▲ (up) or ▼ (down) beyond the breakout candle, inside the area: the other side when no room. */
function breakoutMark(c, b, mid, dir, py, area, line) {
  const s = 0.3 * line, w = 0.62 * s, gap = 0.12 * line;
  const above = py(b.h) - gap - s, below = py(b.l) + gap;
  let y = dir > 0 ? (above >= area.y ? above : below) : (below + s <= area.y + area.h ? below : above);
  y = Math.min(Math.max(y, area.y), area.y + area.h - s); // y = the triangle's top
  c.fillStyle = COLORS[dir > 0 ? 'bull' : 'bear'];
  c.beginPath();
  if (dir > 0) { c.moveTo(mid, y); c.lineTo(mid + w, y + s); c.lineTo(mid - w, y + s); }
  else { c.moveTo(mid, y + s); c.lineTo(mid + w, y); c.lineTo(mid - w, y); }
  c.closePath();
  c.fill();
}

/** Whole-number price for the chart's scale: "97,512". */
const priceText = (x) => (Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : '');

/**
 * The candle chart in box r: as many of the newest candles as fit at `slot` px each, and the
 * latest range among them. No candles: "no data yet".
 * ch: { label, candles: [{ t, o, h, l, c }], price, running, range }.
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
  let hi = -Infinity, lo = Infinity;
  for (const b of list) { if (b.h > hi) hi = b.h; if (b.l < lo) lo = b.l; }
  // a range shown on the chart is always whole on the scale (it may have begun off the left edge)
  const span = rangeSpan(list, ch.range);
  if (span) { hi = Math.max(hi, ch.range.hi); lo = Math.min(lo, ch.range.lo); }
  if (!(hi > lo)) { hi += 1; lo -= 1; }
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  text(c, priceText(hi), r.x + r.w, r.y + ls * 0.6, ps, COLORS.muted, { align: 'right', maxW: Math.max(0, r.w - labelW - ls) });
  text(c, priceText(lo), r.x + r.w, area.y + area.h + ps * 0.6, ps, COLORS.muted, { align: 'right', maxW: r.w * 0.9 });
  // newest candle at the right edge; one path and one fill per colour
  const right = area.x + area.w;
  const midOf = (i) => right - (list.length - 1 - i) * slot - slot / 2;
  let front = null;
  if (span) {
    const x0 = Math.max(area.x, midOf(span.i0) - slot / 2), x1 = ch.range.out ? midOf(span.i1) + slot / 2 : right;
    front = { ...rangeBack(c, ch.range, x0, x1, py, line, slot), x0, x1 };
  }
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
  // over the candles: the range's POC line and the mark on its breakout candle
  if (front) {
    c.fillStyle = COLORS.poc;
    c.fillRect(front.x0, front.yP - front.thin / 2, front.x1 - front.x0, front.thin);
    const out = ch.range.out, b = list[span.i1];
    if (out && b.t === out.t && (out.dir === 1 || out.dir === -1)) breakoutMark(c, b, midOf(span.i1), out.dir, py, area, line);
  }
  // the price now: a faint line across the chart
  if (Number.isFinite(ch.price) && ch.running) {
    const was = c.globalAlpha;
    c.globalAlpha = was * 0.35;
    c.fillStyle = COLORS.text;
    c.fillRect(area.x, py(ch.price) - 0.5, area.w, 1);
    c.globalAlpha = was;
  }
}

/**
 * Paints the whole floating window. model: { live, chart (chartOf), smc (smcOf) }.
 * opts: width, height (picture px), radius (the window's corner radius in picture px).
 * Returns the layout used.
 */
export function drawPip(c, model, { width, height, radius = 0 } = {}) {
  const L = pipLayout(width, height, radius);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  c.globalAlpha = model.live ? 1 : FROZEN;
  candleChart(c, model.chart ?? { label: 'M5', candles: [] }, L.chart, L.line);
  row(c, smcParts(model.smc ?? smcOf(null)), L.smc);
  c.globalAlpha = 1;
  return L;
}
