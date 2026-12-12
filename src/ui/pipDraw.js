/*
 * Paints the phone's floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *  - The M5 live candle chart fills the picture: its label (top left), the highest and the
 *    lowest price of the candles shown (right), the candles (green up, red down, grey
 *    unchanged; the running one on the right moves with the price) and a faint line at the
 *    price now.
 *  - Under it two lines: the M5 E / I structure, "E CH▲ BOS▲ · I CH▼ BOS▲" (▲ green
 *    bullish, ▼ red bearish, – grey none yet; a BOS from before the latest CHoCH, against it,
 *    is grey), and the M15 section, "M15 07:42 ▲ 62% ▕bar▏ 38% ▼" (07:42, a little smaller:
 *    minutes and seconds until the M15 candle closes).
 *  - Phones round the window's corners: everything stays inside a margin the rounding cannot
 *    reach (cornerPad). Every text is measured and shrunk to its own box.
 *  - Data that is not live (offline, stale, syncing): the whole picture is dimmed.
 */
export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', line: '#263042',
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

/** The chart's box and the two lines under it, inside the corner margin; `line` = a line's height. */
export function pipLayout(width, height, radius = 0) {
  const pad = Math.max(cornerPad(radius), Math.round(Math.min(width, height) * 0.015));
  const line = Math.round(Math.min(height * 0.11, width * 0.075));
  const W = width - 2 * pad, bottom = height - pad, gap = Math.round(0.2 * line);
  return {
    pad, line,
    chart: { x: pad, y: pad, w: W, h: bottom - 2 * line - gap - pad },
    smc: { x: pad, y: bottom - 2 * line, w: W, h: line },
    section: { x: pad, y: bottom - line, w: W, h: line },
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

/**
 * A centred line of parts ({ text, color, size } or { bar, w }: the section's bar, `bar` = the
 * Up share 0–100 or null; `size` scales a text, default 1), shrunk together when wider than the box.
 */
function row(c, parts, r) {
  const s0 = 0.72 * r.h, gap0 = 0.3 * s0;
  const size = (p) => s0 * (p.size ?? 1);
  const w0 = parts.map((p) => (p.bar !== undefined ? p.w : measure(c, p.text, size(p))));
  const total = w0.reduce((a, b) => a + b, 0) + gap0 * (parts.length - 1);
  const k = Math.min(1, r.w / total), y = r.y + r.h / 2;
  let x = r.x + (r.w - total * k) / 2;
  parts.forEach((p, i) => {
    const w = w0[i] * k;
    if (p.bar !== undefined) {
      const h = 0.32 * s0 * k;
      c.fillStyle = p.bar == null ? COLORS.line : COLORS.bear;
      c.fillRect(x, y - h / 2, w, h);
      if (p.bar != null) { c.fillStyle = COLORS.bull; c.fillRect(x, y - h / 2, (w * p.bar) / 100, h); }
    } else text(c, p.text, x, y, size(p) * k, p.color, { maxW: w + 1 });
    x += w + gap0 * k;
  });
}

/** E / I rows of a snapshot's structure: the latest CHoCH and BOS of each, +1 / −1, 0 none yet. */
export function smcOf(structure) {
  const dir = (x) => (x === 1 || x === -1 ? x : 0);
  return [['E', structure?.external], ['I', structure?.internal]].map(([key, x]) => {
    const choch = dir(x?.choch), bos = dir(x?.bos);
    return { key, choch, bos, bosOld: choch !== 0 && bos !== 0 && bos !== choch };
  });
}

/** "E CH▲ BOS▲ · I CH▼ BOS▲" as coloured parts. */
function smcParts(rows) {
  const parts = [];
  rows.forEach((r, i) => {
    if (i) parts.push({ text: '·', color: COLORS.muted });
    const [ca, ct] = MARK[r.choch] ?? MARK[0], [ba, bt] = MARK[r.bos] ?? MARK[0];
    parts.push({ text: r.key, color: COLORS.muted }, { text: `CH${ca}`, color: COLORS[ct] },
      { text: `BOS${ba}`, color: COLORS[r.bosOld ? 'na' : bt] });
  });
  return parts;
}

/** Seconds as "07:42". */
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** "M15 07:42 ▲ 62% ▕bar▏ 38% ▼" as parts; "--%" without votes, no time without `left`. */
function sectionParts(pct, line, left) {
  const on = pct != null;
  return [
    { text: 'M15', color: COLORS.muted },
    ...(Number.isInteger(left) && left >= 0 ? [{ text: clock(left), color: COLORS.text, size: 0.8 }] : []),
    { text: `▲ ${on ? pct : '--'}%`, color: on ? COLORS.bull : COLORS.na },
    { bar: on ? pct : null, w: 4 * line },
    { text: `${on ? 100 - pct : '--'}% ▼`, color: on ? COLORS.bear : COLORS.na },
  ];
}

/** The chart: the finished candles of the context and the running one ({ t, o, h, l, c }), newest last. */
export function chartOf(recent, live, label = 'M5') {
  const ok = (b) => b && [b.o, b.h, b.l, b.c].every(Number.isFinite);
  const run = ok(live) ? live : null;
  const closed = (recent ?? []).filter((b) => ok(b) && (!run || b.t < run.t));
  return { label, candles: run ? [...closed, run] : closed, price: run?.c ?? null, running: Boolean(run) };
}

/** Whole-number price for the chart's scale: "97,512". */
const priceText = (x) => (Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : '');

/**
 * The candle chart in box r: as many of the newest candles as fit at `slot` px each. No
 * candles: "no data yet". ch: { label, candles: [{ t, o, h, l, c }], price, running }.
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
  if (!(hi > lo)) { hi += 1; lo -= 1; }
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  text(c, priceText(hi), r.x + r.w, r.y + ls * 0.6, ps, COLORS.muted, { align: 'right', maxW: Math.max(0, r.w - labelW - ls) });
  text(c, priceText(lo), r.x + r.w, area.y + area.h + ps * 0.6, ps, COLORS.muted, { align: 'right', maxW: r.w * 0.9 });
  // newest candle at the right edge; one path and one fill per colour
  const right = area.x + area.w;
  const body = Math.max(1, slot * 0.66), wick = Math.max(1, body / 4);
  const bars = { bull: [], bear: [], na: [] };
  list.forEach((b, i) => {
    const mid = right - (list.length - 1 - i) * slot - slot / 2;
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
 * Paints the whole floating window. model: { live, chart, smc (smcOf), section: { pct },
 * m15Left (whole seconds until the M15 candle closes) }.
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
  row(c, sectionParts(model.section?.pct ?? null, L.line, model.m15Left), L.section);
  c.globalAlpha = 1;
  return L;
}
