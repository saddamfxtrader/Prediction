/*
 * Paints the mobile floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *
 * Layout rules
 * - The picture is filled edge to edge at whatever shape the phone gives the window: four
 *   cells, the chart cell first, then M15, M5, M1. 2 × 2 (charts M15 / M5 M1) when that
 *   leaves the cells wide enough (16:9), else 4 rows (charts on top, then M15, M5, M1).
 *   Every cell has the size a timeframe cell had before, so no text got smaller.
 *   Font sizes follow the cell size (`unit`), so a bigger window means bigger text.
 * - The header: BTC price · the M5 signal (direction, the M5 candle it is for, seconds since
 *   it sounded or its result; a thick outline for a few seconds after the sound) · connection
 *   state and sound.
 * - The chart cell (chartCell): three small live candle charts side by side over its whole
 *   height, M15, M5, M1 from the left, each with its own price scale (highest and lowest price
 *   above and below it) and a faint line at the price now.
 * - Phones round the window's corners. Every text and meter stays inside a margin that
 *   the rounding cannot reach: for a corner of radius r, a margin of r·(1 − 1/√2) keeps
 *   the content rectangle's own corner on the arc, so nothing is cut.
 * - Every text is measured and shrunk to its own box, so nothing overlaps or runs off.
 *
 * One 2 × 2 timeframe cell (unit u = cell height, about 2.1 u wide; a wider cell, i.e. one
 * of four full-width rows, spreads the same texts over its width and draws them larger):
 *   ┌ progress of the candle ─────────────────────────────────┐
 *   │ M15        BULLISH                          E C▲ B▲ │
 *   │  ╭─────╮                                    I C▼ B▲ │
 *   │ │  ╲   │   72% agree                             ▼-20 │
 *   │ [64] [58]  +$123 ±$310                        [TURN?] │
 *   │    +42     DN 21% ▕█████▏▕██████████████████▏ UP 79%     │
 *   │ ▪▪▪ ▪▪▪▪▪▪▪ (the ten sections: position | participation) │
 *   └─────────────────────────────────────────────────────────┘
 * Top right, where the time left used to be: the latest CHoCH (C / CH) and BOS (B / BOS) of the
 * external (E, large swings) and internal (I, small swings) market structure of the timeframe's
 * own candles, ▲ green bullish, ▼ red bearish, a grey arrow = a BOS from before the latest
 * CHoCH (against it: the CHoCH is the state now), – grey
 * none yet ("CH" / "BOS" where they fit, else "C" / "B"). Under the gauge's red end: the score
 * of the nearest resistance of the Levels list, under its green end: the nearest support, in
 * the Levels list's strength colours ("—" when there is none on that side), just under the arc
 * ends (a badge steps down exactly as far as a triangle reaches into its corner). On the arc
 * from inside, the cyan level triangle (the white one's mirror image, the same size and
 * outline): the price nearer the support (toward the green end) or the resistance (toward
 * the red end).
 * Each value is drawn once: the speed arrow and the caution sit in the text column, where
 * there is room for them at every window shape, and the ten squares always stay.
 * In the last 10% of a candle its progress bar turns yellow and the Close Estimate is drawn
 * larger (pipModel LATE).
 * Text widths are measured once per font and text (a small cache), and VideoPip skips a
 * drawing whose picture would not change.
 */
import { lowestIn } from './triangles.js';

export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', warn: '#f5b942', flat: '#f5b942', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', panel: '#0f141d', line: '#263042', ink: '#05070b',
  level: '#22d3ee', // the level triangle (as .mm-lv-tri in styles.css): never white, not a zone colour
};
const toneColor = (tone) => COLORS[tone] ?? COLORS.text;

/**
 * The strength categories of the Levels list (styles.css .lv-score): fill and text of a score
 * badge; Weak is an outline. `none`: no level on that side ("—").
 */
export const LEVEL_COLORS = {
  vstrong: { fill: '#c084fc', ink: '#1a0b2e' },
  strong: { fill: '#9333ea', ink: '#ffffff' },
  medium: { fill: '#5b2a86', ink: '#e9d5ff' },
  weak: { line: '#7c5aa6', ink: '#c9b8e3' },
  vweak: { line: COLORS.line, ink: COLORS.na },
  none: { line: COLORS.line, ink: COLORS.na },
};
/** A structure direction as drawn: ▲ bullish, ▼ bearish, – none yet. */
const MARK = { 1: { arrow: '▲', tone: 'bull' }, '-1': { arrow: '▼', tone: 'bear' }, 0: { arrow: '–', tone: 'na' } };
const ARROWS = ['▲', '▼', '–'];
const velColor = (tone) => (tone === 'bull' || tone === 'bear' ? COLORS[tone] : COLORS.muted);

/**
 * Assumed corner radius of a phone's floating window, in CSS px. Measured on an OPPO A6
 * (ColorOS 17): about 44 device px on a 513 px window at 2× = 22 CSS px. Other Android
 * skins use about 16–24, iPhones about 12; 28 leaves a little to spare.
 */
export const CORNER_CSS = 28;
/** Cell width needed, in cell heights, for gauge | text side by side at full size. */
const MIN_ASPECT = 2.05;
/** Header height, in cell heights. */
const HEAD = 0.3;
/** A cell taller than its text spreads the rows over at most this many units. */
const STRETCH = 1.25;
/** Text column at least this many units wide = a wide row: larger text, spread over the width. */
const WIDE = 2.6;
/** Opacity of the smaller side of the Close Estimate (the larger one is drawn bright). */
const DIM = 0.45;
/** Opacity of the Close Estimate bar when it rests on few past candles ("~64%"). */
const ROUGH = 0.45;
/** Opacity of a cell whose data is not live (offline, stale, syncing). */
const FROZEN = 0.55;
/**
 * The R / S badges' top under the arc ends, in units below the gauge's centre line (the arc
 * ends' level), and their least gap to a triangle reaching into that corner.
 */
export const SR_TOP = 0.03;
export const SR_CLEAR = 0.005;
/** The meter's score under the gauge (u): a size smaller than before (0.2 / 0.17), the gauge reads first. */
export const SCORE_SIZE = { wide: 0.175, narrow: 0.15 };

/** Margin that keeps a rectangle clear of a rounded corner of radius r (plus 2 px). */
export function cornerPad(radius) {
  return Math.ceil(Math.max(0, radius) * (1 - Math.SQRT1_2)) + 2;
}

/**
 * Where everything goes in a width × height picture. radius: the window's corner radius in
 * picture px. n: number of timeframes. Returns the header and cell rectangles, the margin and
 * the unit (cell content height) the fonts are sized from.
 */
export function pipLayout(width, height, radius = 0, n = 4) {
  const pad = Math.max(cornerPad(radius), Math.round(Math.min(width, height) * 0.015));
  const gap = Math.max(4, Math.round(Math.min(width, height) * 0.014));
  const W = width - 2 * pad, H = height - 2 * pad;
  const fit = (cols) => {
    const rows = Math.ceil(n / cols);
    const cw = (W - (cols - 1) * gap) / cols;
    let ch = (H - rows * gap) / (rows + HEAD);
    let u = Math.min(ch, cw / MIN_ASPECT);
    const head = HEAD * u;
    ch = (H - head - rows * gap) / rows;
    u = Math.min(ch, cw / MIN_ASPECT);
    return { cols, rows, cw, ch, u, head };
  };
  // the layout with the larger text wins, unless its cells would be left half empty
  const score = (x) => x.u * Math.sqrt(Math.min(1, (STRETCH * x.u) / x.ch));
  const g = [fit(2), fit(1)].sort((a, b) => score(b) - score(a))[0];
  const cells = [];
  for (let i = 0; i < n; i++) {
    const col = i % g.cols, row = Math.floor(i / g.cols);
    cells.push({ x: pad + col * (g.cw + gap), y: pad + g.head + gap + row * (g.ch + gap), w: g.cw, h: g.ch });
  }
  return { width, height, pad, gap, cols: g.cols, rows: g.rows, unit: g.u, head: { x: pad, y: pad, w: W, h: g.head }, cells };
}

const font = (size, weight) => `${weight} ${Math.max(1, size).toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

/** Measured text widths by font and text: the same texts are measured every half second. */
const widths = new Map();
const WIDTHS_MAX = 2000;

function measure(c, str, size, weight) {
  const f = font(size, weight);
  c.font = f;
  const key = `${f}|${str}`;
  let w = widths.get(key);
  if (w == null) {
    w = c.measureText(str).width;
    if (widths.size >= WIDTHS_MAX) widths.clear();
    widths.set(key, w);
  }
  return w;
}

/**
 * Draws one line of text (middle baseline). It is shrunk, never cut, when wider than maxW.
 * Returns the width drawn.
 */
function text(c, str, x, y, size, { weight = 700, color = COLORS.text, align = 'left', maxW = Infinity, alpha = 1 } = {}) {
  let s = size;
  let w = measure(c, str, s, weight);
  if (w > maxW && maxW > 0) {
    s = Math.floor(((size * maxW) / w) * 10) / 10;
    w = measure(c, str, s, weight);
  }
  const was = c.globalAlpha;
  c.globalAlpha = was * alpha;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
  c.globalAlpha = was;
  return Math.min(w, maxW);
}

function roundRect(c, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** Canvas angle of a score: −100 = left, 0 = top, +100 = right (upper half circle). */
const angleOf = (score) => Math.PI + ((Math.max(-100, Math.min(100, score)) + 100) / 200) * Math.PI;

/** The triangles' size (u): from base to tip, half the base, and how far the base sits off the band. */
export const TRI = { length: 0.117, half: 0.055, off: 0.03 };
/** The triangles' dark outline (u), drawn on top of the fill, mitred: the same for both. */
export const TRI_LINE = 0.012;

/**
 * Corners of a meter triangle at score `net`. 'white' (the fast sections): its base TRI.off
 * outside the band, pointing in, its tip across the band. 'level' (cyan): the white one
 * mirrored across the band's middle line: its base TRI.off inside the band, pointing out, its
 * tip across the band to the other side, so it sits on the arc from inside as the white one
 * does from outside, at the same size. pad: how far its (mitred) outline reaches beyond the
 * corners (at most 1.2 × the line width, at the sharp tip).
 */
export function meterTriangle(kind, cx, cy, R, sw, u, net) {
  const a = angleOf(net), sign = kind === 'level' ? -1 : 1;
  const base = R + sign * (sw / 2 + TRI.off * u), tip = base - sign * TRI.length * u, half = TRI.half * u;
  // a straight base across the radius (as the dashboard's triangles): both exactly the same shape
  const ca = Math.cos(a), sa = Math.sin(a), bx = cx + base * ca, by = cy + base * sa;
  return {
    pts: [[bx + half * sa, by - half * ca], [bx - half * sa, by + half * ca], [cx + tip * ca, cy + tip * sa]],
    pad: Math.max(1, TRI_LINE * u) * 1.2,
  };
}

/** Fills a triangle and draws its dark outline over the fill (the same for both triangles). */
function triangle(c, t, fill, u) {
  c.lineJoin = 'miter';
  c.fillStyle = fill;
  c.strokeStyle = COLORS.panel;
  c.lineWidth = Math.max(1, TRI_LINE * u);
  polygon(c, t.pts);
  c.fill();
  c.stroke();
}

function polygon(c, pts) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) c.lineTo(x, y);
  c.closePath();
}

/**
 * The Master Meter gauge: red | yellow | green zones, needle = score, white triangle = the fast
 * sections' score, cyan triangle = the price between the nearest resistance and support.
 * Returns the two triangles as drawn ({ pts, pad }), so the level badges can keep clear of them.
 */
function gauge(c, f, cx, cy, R, sw, u) {
  const T = f.threshold;
  const drawn = [];
  c.lineWidth = sw;
  c.lineCap = 'butt';
  for (const [a, b, tone] of [[-100, -T, 'bear'], [-T, T, 'warn'], [T, 100, 'bull']]) {
    c.strokeStyle = COLORS[tone];
    c.beginPath();
    c.arc(cx, cy, R, angleOf(a), angleOf(b));
    c.stroke();
  }
  // the level triangle on the arc from inside, over the band (its head reaches into it, no gap):
  // +100 at the support (green end), −100 at the resistance (red end), the middle halfway
  if (f.level && Number.isFinite(f.level.net)) {
    const t = meterTriangle('level', cx, cy, R, sw, u, f.level.net);
    triangle(c, t, COLORS.level, u);
    drawn.push(t);
  }
  // the small white triangle on the arc from outside, pointing in: the fast sections' score
  // (where the needle may head); always white, the zone under it tells the side. Drawn last
  // of the two: where they meet it lies over the cyan one, and both stay recognisable.
  if (f.pointer) {
    const t = meterTriangle('white', cx, cy, R, sw, u, f.pointer.net);
    triangle(c, t, COLORS.text, u);
    drawn.push(t);
  }
  // needle (always solid; hidden without a score)
  if (f.net != null) {
    const a = angleOf(f.net), len = R - sw / 2 - 0.02 * u, base = 0.028 * u;
    c.fillStyle = COLORS.text;
    c.beginPath();
    c.moveTo(cx + len * Math.cos(a), cy + len * Math.sin(a));
    c.lineTo(cx + base * Math.cos(a + Math.PI / 2), cy + base * Math.sin(a + Math.PI / 2));
    c.lineTo(cx + base * Math.cos(a - Math.PI / 2), cy + base * Math.sin(a - Math.PI / 2));
    c.closePath();
    c.fill();
  }
  c.fillStyle = COLORS.panel;
  c.strokeStyle = COLORS.text;
  c.lineWidth = Math.max(1, 0.014 * u);
  c.beginPath();
  c.arc(cx, cy, 0.045 * u, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  return drawn;
}

/**
 * Close Estimate as Binance Up/Down: a red | green bar between "DN x%" and "UP y%", with a
 * hairline at 50%. size / bar in units. The larger side is bright and the other dimmed, so
 * the colour alone says which way past candles like this one closed (a bright DN under a
 * BULLISH bias is a conflict). An estimate from few similar past candles reads "~64%" and
 * its bar is faded.
 */
function closeBar(c, f, x, y, w, u, { size = 0.14, bar = 0.075, share = 0.32 } = {}) {
  const rw = text(c, f.down, x, y, size * u, { weight: 800, color: COLORS.bear, maxW: w * share, alpha: f.closeLead === 'up' ? DIM : 1 });
  const gw = text(c, f.up, x + w, y, size * u, { weight: 800, color: COLORS.bull, align: 'right', maxW: w * share, alpha: f.closeLead === 'down' ? DIM : 1 });
  const bx = x + rw + 0.05 * u, bw = Math.max(0, w - rw - gw - 0.1 * u), bh = bar * u;
  c.fillStyle = COLORS.line;
  roundRect(c, bx, y - bh / 2, bw, bh, bh / 2);
  c.fill();
  if (!f.close || bw <= 0) return;
  c.save();
  roundRect(c, bx, y - bh / 2, bw, bh, bh / 2);
  c.clip();
  if (f.closeRough) c.globalAlpha *= ROUGH;
  let at = bx;
  for (const [share, tone] of [[f.close.down, 'bear'], [f.close.up, 'bull']]) {
    const sw = Math.max(0, share) * bw;
    c.fillStyle = COLORS[tone];
    c.fillRect(at, y - bh / 2, sw, bh);
    at += sw;
  }
  c.restore();
  // a hairline at 50%: which side of even the estimate is
  c.fillStyle = COLORS.text;
  c.globalAlpha *= 0.8;
  c.fillRect(bx + bw / 2 - 0.004 * u, y - bh / 2 - 0.012 * u, 0.008 * u, bh + 0.024 * u);
  c.globalAlpha /= 0.8;
}

/** Width of a caution pill (text + padding), at most maxW. */
const pillWidth = (c, flag, size, maxW) => Math.min(measure(c, flag.text, size, 900) + 0.8 * size, maxW);

/**
 * A caution flag, centred on x, starting at x or ending at x (align). Returns its width.
 * TURN? and VOL↑: dark text on a filled yellow pill. EARLY (soft, it lasts long): yellow
 * outline and text, so the filled pill keeps its pull for the cautions that come and go.
 */
function pill(c, flag, x, y, size, maxW, align = 'center') {
  const padX = 0.4 * size, h = 1.1 * size;
  const tw = Math.max(0, Math.min(measure(c, flag.text, size, 900), maxW - 2 * padX));
  const bw = tw + 2 * padX;
  const left = align === 'center' ? x - bw / 2 : align === 'right' ? x - bw : x;
  const warn = flag.tone === 'warn';
  roundRect(c, left, y - h / 2, bw, h, h / 2);
  if (warn && flag.soft) {
    c.lineWidth = Math.max(1.5, 0.1 * size);
    c.strokeStyle = COLORS.warn;
    c.stroke();
  } else {
    c.fillStyle = warn ? COLORS.warn : COLORS.line;
    c.fill();
  }
  const ink = warn ? (flag.soft ? COLORS.warn : COLORS.ink) : COLORS.text;
  text(c, flag.text, left + bw / 2, y, size, { weight: 900, color: ink, align: 'center', maxW: tw });
  return bw;
}

/** The ten section squares, centred on cx: [VWAP Structure Price] gap [the other seven]. */
function dots(c, f, cx, y, width, u) {
  const alpha = c.globalAlpha;
  const split = f.dotSplit ?? 0;
  const n = f.dots.length, g = 0.012 * u, gg = split ? 0.07 * u : g;
  const sq = (width - (n - 2) * g - gg) / n, dh = 0.06 * u;
  let at = cx - width / 2;
  f.dots.forEach((tone, i) => {
    if (i && i === split) at += gg - g;
    c.globalAlpha = alpha * (tone === 'na' ? 0.4 : 1);
    c.fillStyle = toneColor(tone);
    c.fillRect(at, y - dh / 2, sq, dh);
    at += sq + g;
  });
  c.globalAlpha = alpha;
}

/**
 * Measures the structure block at text size s: row key column ("E" / "I"), then the CHoCH and
 * BOS columns, each as wide as its widest form ("CH▲", "CH▼", "CH–"), so the rows line up.
 */
function smcLayout(c, rows, s, long) {
  const names = long ? ['CH', 'BOS'] : ['C', 'B'];
  const keyW = Math.max(...rows.map((r) => measure(c, r.key, s, 800)));
  const colW = names.map((n) => Math.max(...ARROWS.map((a) => measure(c, n + a, s, 800))));
  const gap = 0.35 * s;
  return { s, names, keyW, colW, gap, w: keyW + colW[0] + colW[1] + 2 * gap };
}

/**
 * The market-structure block (pipModel smcOf): two rows, E (external) and I (internal), each
 * the latest CHoCH and BOS (a BOS against the CHoCH, older than it, in grey), right-aligned at
 * `right` and centred on y1 and y2. "CH" / "BOS"
 * where they fit in maxW at `size`, else "C" / "B", shrunk together if still too wide.
 * Returns the width used.
 */
function smcBlock(c, f, right, y1, y2, size, maxW) {
  const rows = f.smc ?? [];
  if (!rows.length || !(maxW > 0) || !(size > 0)) return 0;
  let L = smcLayout(c, rows, size, true);
  if (L.w > maxW) L = smcLayout(c, rows, size, false);
  if (L.w > maxW) L = smcLayout(c, rows, Math.floor(((size * maxW) / L.w) * 10) / 10, false);
  const x0 = right - L.w;
  rows.forEach((r, i) => {
    const y = i ? y2 : y1;
    text(c, r.key, x0, y, L.s, { weight: 800, color: COLORS.muted, maxW: L.keyW });
    let x = x0 + L.keyW + L.gap;
    [r.choch, r.bos].forEach((d, k) => {
      const m = MARK[d] ?? MARK[0];
      // a BOS from before the latest CHoCH (against it) is grey: the CHoCH is the state now
      const tone = k === 1 && r.bosOld ? 'na' : m.tone;
      text(c, `${L.names[k]}${m.arrow}`, x, y, L.s, { weight: 800, color: toneColor(tone), maxW: L.colW[k] });
      x += L.colW[k] + L.gap;
    });
  });
  return L.w;
}

/**
 * The score of the nearest resistance or support (pipModel srOf) as a small badge in the
 * Levels list's strength colours ("—" outlined when there is none on that side), its top at
 * `top`, centred on ax where it fits between lo and hi (shrunk when the room is smaller: a
 * wide score such as -100 leaves less room beside it). Where a triangle (`shapes`, as drawn)
 * reaches lower than `top` over the badge's width, the badge sits `clear` under it instead.
 */
function srBadge(c, z, ax, top, size, lo, hi, shapes = [], clear = 0) {
  const str = z ? String(z.score) : '—';
  const pal = LEVEL_COLORS[z ? z.key ?? 'none' : 'none'] ?? LEVEL_COLORS.none;
  const room = hi - lo, pad = 0.25;
  if (!(room > 0)) return;
  let s = size;
  let tw = measure(c, str, s, 900);
  if (tw + 2 * pad * s > room) {
    s = Math.floor(((size * room) / (tw + 2 * pad * size)) * 10) / 10;
    tw = measure(c, str, s, 900);
  }
  const bw = tw + 2 * pad * s, bh = 1.2 * s;
  const left = Math.max(lo, Math.min(ax - bw / 2, hi - bw));
  top = Math.max(top, lowestIn(shapes, left, left + bw) + clear);
  const y = top + bh / 2;
  roundRect(c, left, top, bw, bh, 0.25 * s);
  if (pal.fill) {
    c.fillStyle = pal.fill;
    c.fill();
  } else {
    c.lineWidth = Math.max(1, 0.09 * s);
    c.strokeStyle = pal.line;
    c.stroke();
  }
  text(c, str, left + bw / 2, y, s, { weight: 900, color: pal.ink, align: 'center', maxW: tw });
}

/**
 * The structure block's rows, centred in the band between the progress bar (top) and the
 * second line of text (bottom), at most `target` large. Returns { size, y1, y2 }.
 */
function smcRows(top, bottom, target) {
  const size = Math.max(0, Math.min(target, (bottom - top) / 2.2));
  const mid = (top + bottom) / 2;
  return { size, y1: mid - 0.55 * size, y2: mid + 0.55 * size };
}

/**
 * One timeframe. A 2 × 2 cell keeps its texts in one column beside the gauge: bias and the
 * market-structure block, agreement and speed arrow, change from the open and caution, Close
 * Estimate. A wide row (four full-width rows, in a square or tall window) spreads them over
 * the width and draws them larger: bias, caution and speed arrow on the first line with the
 * structure block at its right, agreement left and change right on the second, the Close
 * Estimate across the third.
 */
function cell(c, f, r, u) {
  // sizes follow u; rows spread over v when the cell is taller than its text
  const v = Math.min(r.h, STRETCH * u);
  const x = r.x, w = r.w, y0 = r.y + (r.h - v) / 2;
  const ip = 0.06 * u;
  roundRect(c, x, r.y, w, r.h, 0.07 * u);
  c.fillStyle = COLORS.panel;
  c.fill();
  c.strokeStyle = f.ready ? toneColor(f.tone) : COLORS.line;
  c.lineWidth = Math.max(1.5, 0.02 * u);
  c.stroke();

  // progress of the candle: a thin bar along the top, yellow in its last 10%
  const px = x + ip, pw = w - 2 * ip, ph = 0.03 * u, py = y0 + 0.025 * v;
  c.fillStyle = COLORS.line;
  roundRect(c, px, py, pw, ph, ph / 2);
  c.fill();
  if (f.progress != null && f.progress > 0) {
    c.fillStyle = f.late ? COLORS.warn : COLORS.info;
    roundRect(c, px, py, Math.max(ph, pw * f.progress), ph, ph / 2);
    c.fill();
  }

  const gx = x + ip, gW = 0.68 * u;
  const wide = x + w - ip - (gx + gW + 0.07 * u) >= WIDE * u;
  const tx = gx + gW + (wide ? 0.1 : 0.07) * u, tw = x + w - ip - tx;
  const top = y0 + (wide ? 0.17 : 0.155) * v;
  const changeColor = toneColor(f.changeTone === 'flat' ? 'muted' : f.changeTone);
  const agree = f.agree || (f.ready ? '' : 'no score yet');

  // gauge column: timeframe, meter, score (coloured by the zone of its needle), ten section squares
  text(c, f.label, gx, top, (wide ? 0.2 : 0.19) * u, { weight: 900, color: COLORS.info, maxW: gW });
  const cx = gx + gW / 2;
  const gy = y0 + 0.59 * v, R = 0.27 * u;
  const shapes = gauge(c, f, cx, gy, R, 0.075 * u, u);
  const scoreW = text(c, f.score, cx, y0 + (wide ? 0.745 : 0.74) * v, (wide ? SCORE_SIZE.wide : SCORE_SIZE.narrow) * u,
    { weight: 900, color: toneColor(f.scoreTone ?? f.tone), align: 'center', maxW: gW });
  // nearest resistance under the red end, nearest support under the green end: just under the
  // arc ends (0.03 u), lower only while a triangle reaches into that corner (exactly as far as it
  // reaches), beside the score, inside the cell's edge and the text column
  if (f.sr) {
    const bs = 0.11 * u, top = gy + SR_TOP * u, clear = 0.02 * u;
    srBadge(c, f.sr.resistance, cx - R, top, bs, x + clear, cx - scoreW / 2 - clear, shapes, SR_CLEAR * u);
    srBadge(c, f.sr.support, cx + R, top, bs, cx + scoreW / 2 + clear, tx - clear, shapes, SR_CLEAR * u);
  }
  if (f.dots.length) dots(c, f, cx, y0 + (wide ? 0.915 : 0.9) * v, gW * 0.92, u);
  const barEnd = py + ph + 0.015 * u; // the structure block starts under the progress bar

  if (!wide) {
    // A cell with width to spare (the rows of a portrait window) draws its texts up to 25 % larger.
    const g = Math.min(1.25, Math.max(1, tw / (1.6 * u)));
    const right = x + w - ip, gap = 0.08 * u;
    // line 2's position first: the structure block must end above it
    const y2 = y0 + 0.4 * v, s2 = 0.14 * g * u;
    // line 1: bias ........ structure block (two rows: E and I)
    const rows = smcRows(barEnd, y2 - s2 / 2 - 0.015 * u, 0.11 * g * u);
    const smcW = smcBlock(c, f, right, rows.y1, rows.y2, rows.size, tw * 0.45);
    text(c, f.bias, tx, top, Math.min(0.19 * g, 0.22) * u, { weight: 900, color: toneColor(f.tone), maxW: tw - smcW - 0.06 * u });
    // line 2: agreement ........ speed arrow (both shrink together if they would meet)
    const aw = agree ? measure(c, agree, s2, 700) : 0, vw = f.vel?.text ? measure(c, f.vel.text, s2, 800) : 0;
    const k = Math.min(1, (tw - (aw && vw ? gap : 0)) / Math.max(1, aw + vw));
    if (agree) text(c, agree, tx, y2, s2, { weight: 700, color: COLORS.muted, maxW: aw * k });
    if (vw) text(c, f.vel.text, right, y2, s2, { weight: 800, color: velColor(f.vel.tone), align: 'right', maxW: vw * k });
    // line 3: change from the open, the move still to come ........ caution
    const y3 = y0 + 0.615 * v, fs = 0.13 * g * u;
    const fw = f.flag ? pillWidth(c, f.flag, fs, tw * 0.45) : 0;
    const room3 = tw - fw - (fw ? gap : 0);
    const chW = text(c, f.change, tx, y3, 0.17 * g * u, { weight: 800, color: changeColor, maxW: f.risk ? room3 * 0.6 : room3 });
    if (f.risk) {
      // only where it fits at 70% of its size or more: the change and the caution come first
      const rx = tx + chW + 0.05 * u, rs = 0.125 * g * u, roomR = tx + room3 - rx;
      if (roomR >= 0.7 * measure(c, f.risk, rs, 700)) text(c, f.risk, rx, y3, rs, { weight: 700, color: f.late ? COLORS.text : COLORS.muted, maxW: roomR });
    }
    if (f.flag) pill(c, f.flag, right, y3, fs, fw, 'right');
    // line 4: Close Estimate (larger in the last part of the candle)
    const big = f.late ? 1.15 : 1;
    closeBar(c, f, tx, y0 + 0.84 * v, tw, u, { size: 0.14 * g * big, bar: 0.075 * g, share: f.late ? 0.36 : 0.32 });
    return;
  }

  // wide row, line 1: bias [caution] ........ structure block (two rows: E and I), above line 2
  const line2 = y0 + 0.505 * v, gap = 0.12 * u;
  const rows = smcRows(barEnd, line2 - 0.115 * u - 0.015 * u, 0.14 * u);
  const smcW = smcBlock(c, f, x + w - ip, rows.y1, rows.y2, rows.size, tw * 0.3);
  const flagSize = 0.15 * u;
  const flagW = f.flag ? pillWidth(c, f.flag, flagSize, tw * 0.3) : 0;
  const biasRoom = tw - smcW - flagW - (f.flag ? 0.24 : 0.12) * u;
  const biasW = text(c, f.bias, tx, top, 0.25 * u, { weight: 900, color: toneColor(f.tone), maxW: biasRoom });
  if (f.flag) pill(c, f.flag, tx + biasW + 0.1 * u, top, flagSize, flagW, 'left');
  const flagEnd = tx + biasW + (f.flag ? 0.1 * u + flagW : 0);
  velAfter(c, f, flagEnd, top, tx + tw - smcW - 0.12 * u - flagEnd, 0.17 * u, u);
  // line 2: agreement ........ move still to come, change from the open (all shrink together if they would meet)
  const aw = measure(c, agree, 0.2 * u, 700), cw = measure(c, f.change, 0.23 * u, 800);
  const rw = f.risk ? measure(c, f.risk, 0.17 * u, 700) : 0;
  const k = Math.min(1, (tw - gap - (rw ? 0.08 * u : 0)) / Math.max(1, aw + cw + rw));
  if (agree) text(c, agree, tx, line2, 0.2 * u, { weight: 700, color: COLORS.muted, maxW: aw * k });
  const chW = text(c, f.change, tx + tw, line2, 0.23 * u, { weight: 800, color: changeColor, align: 'right', maxW: cw * k });
  if (rw) text(c, f.risk, tx + tw - chW - 0.08 * u, line2, 0.17 * u, { weight: 700, color: f.late ? COLORS.text : COLORS.muted, align: 'right', maxW: rw * k });
  // line 3: Close Estimate across the width (larger in the last part of the candle)
  closeBar(c, f, tx, y0 + 0.82 * v, tw, u, { size: f.late ? 0.21 : 0.19, bar: 0.1, share: 0.25 });
}

/**
 * The speed arrow ("▼-20") after the bias, only where it fits: the bias and the structure
 * block keep their size, the arrow may shrink to 70% and is left out below that.
 */
function velAfter(c, f, x, y, room, size, u) {
  if (!f.vel?.text) return;
  const gap = 0.05 * u;
  const w = measure(c, f.vel.text, size, 800);
  if (room - gap < w * 0.7) return;
  text(c, f.vel.text, x + gap, y, size, { weight: 800, color: velColor(f.vel.tone), maxW: room - gap });
}

/** A small speaker: waves when the alert sound can play, a cross when it cannot. */
function speaker(c, x, y, s, on) {
  c.fillStyle = on ? COLORS.text : COLORS.na;
  c.beginPath();
  c.moveTo(x, y - 0.18 * s);
  c.lineTo(x + 0.22 * s, y - 0.18 * s);
  c.lineTo(x + 0.48 * s, y - 0.42 * s);
  c.lineTo(x + 0.48 * s, y + 0.42 * s);
  c.lineTo(x + 0.22 * s, y + 0.18 * s);
  c.lineTo(x, y + 0.18 * s);
  c.closePath();
  c.fill();
  c.lineWidth = Math.max(1, 0.09 * s);
  c.lineCap = 'round';
  c.strokeStyle = on ? COLORS.text : COLORS.bear;
  c.beginPath();
  if (on) {
    c.arc(x + 0.5 * s, y, 0.22 * s, -0.9, 0.9);
    c.moveTo(x + 0.5 * s + 0.4 * s * Math.cos(-0.9), y + 0.4 * s * Math.sin(-0.9));
    c.arc(x + 0.5 * s, y, 0.4 * s, -0.9, 0.9);
  } else {
    c.moveTo(x + 0.62 * s, y - 0.2 * s); c.lineTo(x + 0.95 * s, y + 0.2 * s);
    c.moveTo(x + 0.95 * s, y - 0.2 * s); c.lineTo(x + 0.62 * s, y + 0.2 * s);
  }
  c.stroke();
}

/** Widest usual texts of the M5 signal: the pill keeps this width while the seconds count. */
export const SIGNAL_REF = { text: '▼ DOWN 00:00', sub: '00:00 ago' };

/**
 * Header: BTC price · the M5 signal · connection state and sound. The signal sits in the
 * middle (signalPill).
 */
function header(c, m, h, u, { sound, flash }) {
  const y = h.y + h.h / 2;
  const left = h.x, right = h.x + h.w;
  const iconW = sound ? 0.2 * u : 0;
  // right: state (+ speaker)
  if (sound) speaker(c, right - iconW, y, iconW, sound === 'on');
  const stateW = text(c, m.state.toUpperCase(), right - iconW - (sound ? 0.06 * u : 0), y, 0.14 * u,
    { weight: 900, color: toneColor(m.stateTone), align: 'right', maxW: h.w * 0.2 });
  const rightStart = right - iconW - (sound ? 0.06 * u : 0) - stateW;
  // left: symbol and live price
  const symW = text(c, 'BTC', left, y, 0.13 * u, { weight: 800, color: COLORS.muted, maxW: h.w * 0.1 });
  // a price that is not live (offline, stale) is grey, like the cells it belongs to
  const priceW = text(c, m.price, left + symW + 0.05 * u, y, 0.19 * u, { weight: 900, color: m.priceLive === false ? COLORS.na : COLORS.text, maxW: h.w * 0.25 });
  const leftEnd = left + symW + 0.05 * u + priceW;
  // centre: the M5 signal
  signalPill(c, m.signal, h, u, leftEnd, rightStart, flash);
}

/**
 * The M5 signal in the middle of the header (signalOf, src/ui/pipModel.js): "▲ UP 14:40 ......
 * in 0:25" outlined in green (▼ DOWN in red) before its candle opens, filled while it runs
 * ("0:12 ago"), outlined again after the close with the result ("✓ FOR"); without a signal
 * "M5 ▲62% ...... →14:40" in grey, the pill filled faintly to 62% in the colour it leans to;
 * a thick white outline for a few seconds after it sounded (flash). It is as wide as the widest usual texts (SIGNAL_REF), so it does
 * not change size as the seconds count. A header too narrow for both parts at 75% of their
 * size (a portrait window) shows one text: signalOf `short` ("▲ UP 14:35", then "▲ UP ✓")
 * where it fits at 75%, else `tiny` ("▲ UP", then "▲ ✓"), shrunk if it must be.
 */
function signalPill(c, sig, h, u, leftEnd, rightStart, flash) {
  const s = sig ?? { tone: 'na', text: 'M5 --%', sub: '', short: 'M5 --%', tiny: '--%', running: false };
  const on = s.tone === 'bull' || s.tone === 'bear', filled = on && s.running;
  const y = h.y + h.h / 2, ph = Math.min(h.h, 0.25 * u);
  const size = 0.155 * u, subSize = 0.82 * size, padX = 0.1 * u, inner = 0.2 * u;
  const room = rightStart - leftEnd - 0.16 * u - 2 * padX;
  if (room <= 0) return;
  const tw = Math.max(measure(c, s.text, size, 900), measure(c, SIGNAL_REF.text, size, 900));
  const sw = Math.max(measure(c, s.sub, subSize, 800), measure(c, SIGNAL_REF.sub, subSize, 800));
  const k = Math.min(1, room / (tw + inner + sw));
  const both = k >= 0.75;
  const ones = [s.short, s.tiny].filter(Boolean);
  const one = both ? '' : ones.find((x) => measure(c, x, size, 900) * 0.75 <= room) ?? ones.at(-1) ?? s.text;
  const shortW = both ? 0 : measure(c, one, size, 900);
  const ks = both ? k : Math.min(1, room / Math.max(1, shortW));
  const bw = (both ? tw + inner + sw : shortW) * ks + 2 * padX;
  const mid = Math.min(Math.max(h.x + h.w / 2, leftEnd + 0.08 * u + bw / 2), rightStart - 0.08 * u - bw / 2);
  const left = mid - bw / 2;
  roundRect(c, left, y - ph / 2, bw, ph, ph / 2);
  c.fillStyle = filled ? toneColor(s.tone) : COLORS.panel;
  c.fill();
  // waiting: the share of the way to a signal, a faint fill in the colour the rule leans to
  if (!on && Number.isFinite(s.progress) && s.progress > 0 && s.lean) {
    c.save();
    c.clip();
    c.globalAlpha = 0.28;
    c.fillStyle = toneColor(s.lean === 'Up' ? 'bull' : 'bear');
    c.fillRect(left, y - ph / 2, bw * s.progress, ph);
    c.restore();
    roundRect(c, left, y - ph / 2, bw, ph, ph / 2);
  }
  c.lineWidth = Math.max(1.5, (flash ? 0.035 : 0.015) * u);
  c.strokeStyle = flash ? COLORS.text : on ? toneColor(s.tone) : COLORS.line;
  c.stroke();
  const ink = filled ? COLORS.ink : on ? toneColor(s.tone) : COLORS.na;
  if (!both) {
    text(c, one, mid, y, size * ks, { weight: 900, color: ink, align: 'center', maxW: shortW * ks });
    return;
  }
  text(c, s.text, left + padX, y, size * k, { weight: 900, color: ink, maxW: tw * k });
  text(c, s.sub, left + bw - padX, y, subSize * k, { weight: 800, color: filled ? COLORS.ink : COLORS.muted, align: 'right', maxW: sw * k });
}

/**
 * Paints the whole floating window. model: pipModel(). opts: width, height (picture px),
 * radius (window corner radius in picture px), sound ('on' | 'off' | null) and flash (the
 * M5 signal just sounded: its pill in the header gets a thick outline). Returns the layout
 * used, with `chart`: the chart cell's rectangle and `frames`: the timeframe cells'.
 */
export function drawPip(c, model, { width, height, radius = 0, sound = null, flash = false } = {}) {
  const L = pipLayout(width, height, radius, Math.max(1, model.frames.length) + 1);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  header(c, model, L.head, L.unit, { sound, flash });
  const [chart, ...frames] = L.cells;
  chartCell(c, model, chart, L.unit);
  // a cell whose data is frozen is dimmed on its own (the header says why); a resyncing
  // M15 at its new candle does not dim the two live cells
  model.frames.forEach((f, i) => {
    c.globalAlpha = f.live ? 1 : FROZEN;
    cell(c, f, frames[i], L.unit);
  });
  c.globalAlpha = 1;
  return { ...L, chart, frames };
}

/**
 * The charts' label row, price row and least candle slot (u). A slot of 0.045 u: about 13
 * candles a chart at 1280 × 720, each half again as wide as at the 0.03 u before. Display choice.
 */
export const CHART = { label: 0.1, price: 0.085, slot: 0.045, minSlotPx: 5 };

/** The chart cell: three small candle charts over its whole height, M15, M5, M1 from the left. */
function chartCell(c, model, r, u) {
  const ip = 0.06 * u;
  roundRect(c, r.x, r.y, r.w, r.h, 0.07 * u);
  c.fillStyle = COLORS.panel;
  c.fill();
  c.strokeStyle = COLORS.line;
  c.lineWidth = Math.max(1.5, 0.02 * u);
  c.stroke();
  const charts = model.charts ?? [];
  const n = Math.max(1, charts.length || 3), gap = 0.05 * u;
  const top = r.y + ip, bottom = r.y + r.h - ip;
  const cw = (r.w - 2 * ip - (n - 1) * gap) / n;
  for (let i = 0; i < n; i++) {
    const box = { x: r.x + ip + i * (cw + gap), y: top, w: cw, h: bottom - top };
    const ch = charts[i] ?? { label: ['M15', 'M5', 'M1'][i] ?? '', candles: [], live: false };
    c.globalAlpha = ch.live ? 1 : FROZEN;
    candleChart(c, ch, box, u);
  }
  c.globalAlpha = 1;
}

/** Whole-dollar price for a chart's scale: "97,512". */
const priceText = (x) => (Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : '');

/**
 * One small candle chart: its label (top left), the highest price of the candles shown (top
 * right) and the lowest (bottom right), the candles in between (Japanese candles: body open →
 * close, wick high → low; green up, red down, grey unchanged), the newest on the right moving
 * with the price, and a faint line at the price now. As many of the newest candles as fit at
 * CHART.slot u each (never under CHART.minSlotPx). No candles: "no data yet".
 */
function candleChart(c, ch, r, u) {
  const ls = CHART.label * u, ps = CHART.price * u;
  const head = Math.max(ls, ps) * 1.15;
  const area = { x: r.x, y: r.y + head, w: r.w, h: r.h - head - ps * 1.15 };
  roundRect(c, r.x, r.y, r.w, r.h, 0.04 * u);
  c.fillStyle = COLORS.bg;
  c.fill();
  const labelW = text(c, ch.label, r.x + 0.03 * u, r.y + head / 2, ls, { weight: 900, color: COLORS.info, maxW: r.w * 0.4 });
  const slot = Math.max(CHART.minSlotPx, CHART.slot * u);
  const fit = Math.max(1, Math.floor((area.w - 0.02 * u) / slot));
  const list = (ch.candles ?? []).slice(-fit);
  if (!list.length || !(area.h > 0)) {
    text(c, 'no data yet', r.x + r.w / 2, area.y + area.h / 2, ps, { weight: 700, color: COLORS.na, align: 'center', maxW: r.w * 0.9 });
    return;
  }
  let hi = -Infinity, lo = Infinity;
  for (const b of list) { if (b.h > hi) hi = b.h; if (b.l < lo) lo = b.l; }
  if (!(hi > lo)) { hi += 1; lo -= 1; }
  const py = (p) => area.y + ((hi - p) / (hi - lo)) * area.h;
  text(c, priceText(hi), r.x + r.w - 0.03 * u, r.y + head / 2, ps, { weight: 700, color: COLORS.muted, align: 'right', maxW: Math.max(0, r.w - labelW - 0.1 * u) });
  text(c, priceText(lo), r.x + r.w - 0.03 * u, area.y + area.h + (ps * 1.15) / 2, ps, { weight: 700, color: COLORS.muted, align: 'right', maxW: r.w * 0.9 });
  // newest candle at the right edge; one path and one fill per colour (not a fill per bar):
  // the chart adds as little as possible to the half-second drawing
  const right = area.x + area.w - 0.01 * u;
  const body = Math.max(1, slot * 0.66), wick = Math.max(1, Math.min(body / 3, 0.008 * u));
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
    c.fillStyle = toneColor(tone);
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
