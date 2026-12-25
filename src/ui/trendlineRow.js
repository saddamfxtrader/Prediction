import { TL_COLORS } from './trendDraw.js';

/*
 * The micro trendlines of M1 and M15 in two rows of words right under the ADX line at the chart's top left, called from
 * src/ui/pipDraw.js. Words and signs only: nothing of M1 or M15 is ever drawn among the M5 candles. The letters are the ADX
 * line's own (size, weight, dark rim); every sign is a path, never a glyph of the phone's font.
 * A line reads: its icon, one word, its touches (grey), the price from it (+ over the line, − under it, in ATRs of that
 * timeframe), and a grey ◇ for every break that failed before (two at the most).
 *  - The icon speaks the M5 chart's language (src/ui/trendDraw.js): a rising stroke is a support, a falling one a resistance;
 *    dashed FORMING (2 touches), solid ACTIVE (3), thick STRONG (4 or more); on it ◇ hollow: a break that may still fail,
 *    ◆ filled: a real one, dotted grey beyond it; ◯ at its end: a retest. Red: a support broke; green: a resistance; aqua: a
 *    line that stands. No triangle: those are the ADX line's, right above.
 *  - What only the running candle says ends in "?": TOUCH? (◉), PIERCE? (a small ◇), BREAK? (the stroke parted, a full ◇),
 *    RETEST? A word without it is a closed candle's.
 *  - No line to show: a short dash. Nothing known: NO DATA.
 * The labels stand at their place whatever the rows say; a line's word keeps the room of the widest word the running candle may
 * put there, so nothing moves when it does. A window too narrow for three lines: that room goes first, then the touches of the
 * broken lines, then the second grey ◇, then every touch count (the word still says how strong); never into the price column.
 */

/** In lines, as the ADX row's (src/ui/adxDraw.js): the letters, that row's middle under the chart's top edge, from row to row. */
export const TL_ROW = Object.freeze({ size: 0.3, y: 0.17, pitch: 0.36 });
export const TL_WORDS = Object.freeze({
  forming: 'FORMING', active: 'ACTIVE', strong: 'STRONG', mayFail: 'BREAK', broken: 'BROKEN', retest: 'RETEST',
  live: Object.freeze({ touch: 'TOUCH?', pierce: 'PIERCE?', break: 'BREAK?', retest: 'RETEST?' }),
});
export const NO_DATA = 'NO DATA';
const IDS = ['M1', 'M15'];
const STATES = new Set(['forming', 'active', 'strong', 'broken', 'retest']);
/** In letters: the icon's width and half its rise. */
const ICON = 1.25, RISE = 0.34;
const TAU = Math.PI * 2;

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const gone = (L) => L.st === 'broken' || L.st === 'retest';
/** A ring stands at the stroke's end, or the running candle may put one there: its room is kept. */
const ringed = (L) => L.st === 'retest' || (L.st === 'broken' && L.sure);
/** The colour of a break's way. */
const wayOf = (L) => (L.d > 0 ? TL_COLORS.bear : TL_COLORS.bull);

/** The price from the line, as shown. */
export const awayOf = (x) => (Math.abs(x) < 0.05 ? '0.0' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`);
export const tlWordOf = (L) => (L.live ? TL_WORDS.live[L.live] : L.st === 'broken' && !L.sure ? TL_WORDS.mayFail : TL_WORDS[L.st]);

/**
 * The rows from the feed's value (src/data/trendlineRowFeed.js), checked: { M1, M15 }, each { lines } or null (not known); a line
 * that is not whole is left out, and a word of the running candle that its state cannot have.
 */
export function trendlineRowsOf(m) {
  const row = (r) => (Array.isArray(r?.lines) ? { lines: r.lines.filter((L) => L && (L.d === 1 || L.d === -1) && STATES.has(L.st)
    && Number.isInteger(L.n) && L.n >= 0 && Number.isFinite(L.x)).slice(0, 3).map((L) => {
    const sure = L.st === 'retest' || (L.st === 'broken' && L.sure === true), may = gone(L) ? ['retest'] : ['touch', 'pierce', 'break'];
    return { d: L.d, st: L.st, n: L.n, x: L.x, sure, live: may.includes(L.live) ? L.live : null, fails: Number.isInteger(L.fails) && L.fails > 0 ? L.fails : 0 };
  }) } : null);
  return m && typeof m === 'object' ? { M1: row(m.M1), M15: row(m.M15) } : null;
}

/** A piece of a stroke with the letters' dark rim. */
function piece(c, [x0, y0, x1, y1], w, color, s, dash = null, dots = false) {
  const path = () => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); };
  c.lineJoin = 'round';
  c.setLineDash([]); c.lineCap = 'round'; c.strokeStyle = TL_COLORS.ring; c.lineWidth = w + 0.2 * s; path(); c.stroke();
  c.setLineDash(dash ?? []); c.lineCap = dash && !dots ? 'butt' : 'round'; c.strokeStyle = color; c.lineWidth = w; path(); c.stroke();
  c.setLineDash([]);
}

function diamond(c, x, y, r, color, hollow, s) {
  const path = () => { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + 0.86 * r, y); c.lineTo(x, y + r); c.lineTo(x - 0.86 * r, y); c.closePath(); };
  c.setLineDash([]); c.lineJoin = 'round';
  path(); c.strokeStyle = TL_COLORS.ring; c.lineWidth = (hollow ? 0.32 : 0.2) * s; c.stroke();
  path(); c.fillStyle = hollow ? TL_COLORS.ring : color; c.fill();
  if (hollow) { path(); c.strokeStyle = color; c.lineWidth = 0.115 * s; c.stroke(); }
}

function ring(c, x, y, r, color, s, dot = false) {
  const path = (q) => { c.beginPath(); c.arc(x, y, q, 0, TAU); };
  c.setLineDash([]);
  path(r); c.strokeStyle = TL_COLORS.ring; c.lineWidth = 0.32 * s; c.stroke();
  path(r); c.fillStyle = TL_COLORS.ring; c.fill();
  path(r); c.strokeStyle = color; c.lineWidth = 0.115 * s; c.stroke();
  if (dot) { path(0.13 * s); c.fillStyle = color; c.fill(); }
}

/** The line's icon from x, its middle at y: the stroke, what a close said on it, what the running candle says over that. */
function icon(c, x, y, s, L) {
  const at = (f) => [x + f * ICON * s, y + L.d * RISE * s * (1 - 2 * f)], part = (a, b) => [...at(a), ...at(b)];
  if (gone(L)) {
    piece(c, part(0, 0.5), 0.12 * s, alpha(TL_COLORS.line, 0.8), s);
    if (L.st === 'retest') piece(c, part(0.5, 1), 0.13 * s, TL_COLORS.line, s, [0.2 * s, 0.12 * s]);
    else piece(c, part(0.5 + 0.16 / ICON, 1), 0.15 * s, TL_COLORS.dim, s, [0.001, 0.25 * s], true);
    diamond(c, ...at(ringed(L) ? 0.4 : 0.5), 0.4 * s, wayOf(L), !L.sure, s);
    if (L.st === 'retest') ring(c, ...at(1), 0.24 * s, wayOf(L), s);
  } else {
    const w = { forming: 0.11, active: 0.14, strong: 0.24 }[L.st] * s, d = Math.hypot(ICON, 2 * RISE) * s / 4.6;
    if (L.live === 'break') { piece(c, part(0, 0.2), w, TL_COLORS.line, s); piece(c, part(0.8, 1), w, TL_COLORS.line, s); } // (parted)
    else piece(c, part(0, 1), w, TL_COLORS.line, s, L.st === 'forming' ? [1.1 * d, 0.65 * d] : null);
  }
  if (L.live === 'touch') ring(c, ...at(0.58), 0.3 * s, TL_COLORS.line, s, true);
  else if (L.live === 'retest') ring(c, ...at(1), 0.85 * 0.28 * s, wayOf(L), s);
  else if (L.live) diamond(c, ...at(0.58), (L.live === 'break' ? 0.44 : 0.27) * s, wayOf(L), true, s);
}

/** The parts of a row's lines and their widths, at one of the five ways to save room (0: none). */
function fitted(lines, save, s, width) {
  return lines.map((L) => {
    const own = tlWordOf({ ...L, live: null }), live = TL_WORDS.live, may = save ? [tlWordOf(L)] : [own, ...(gone(L) ? (ringed(L) && L.st === 'broken' ? [live.retest] : []) : [live.pierce])];
    const n = (save > 1 && gone(L)) || save > 3 ? '' : String(Math.min(9, L.n)), fails = Math.min(save > 2 ? 1 : 2, L.fails);
    const p = { L, n, fails, icon: (ICON + (ringed(L) ? 0.4 : 0.2)) * s, word: Math.max(...may.map(width)) + 0.2 * s, num: n ? width(n) + 0.2 * s : 0, end: (save ? 0.4 : 0.6) * s };
    return { ...p, w: p.icon + p.word + p.num + width(awayOf(L.x)) + 0.64 * s * fails + p.end };
  });
}

/**
 * Draws the two rows. rows: trendlineRowsOf's; G: the chart's { area, right (the candles' right edge), line, k (the ADX row's own
 * shrink), measure(c, str, size), text(c, str, x, y, size, color) → width (the ADX row's, with the rim), colors }.
 */
export function trendlineRows(c, rows, { area, right, line, k = 1, measure, text, colors }) {
  const s = TL_ROW.size * line * k, width = (str) => measure(c, str, s), say = (str, x, y, color) => text(c, str, x, y, s, color);
  c.save();
  const x0 = area.x + width('M15') + 0.42 * s;
  let far = x0;
  // never the price column (cut at whole pixels: a cut within one would change the edges of every sign a little)
  const from = Math.floor(area.x - s), top = Math.floor(area.y);
  c.beginPath(); c.rect(from, top, Math.floor(right) - from, Math.ceil(area.h)); c.clip();
  c.setLineDash([]);
  IDS.forEach((id, i) => {
    const y = area.y + (TL_ROW.y + (i + 1) * TL_ROW.pitch) * line, row = rows[id];
    say(id, area.x, y, colors.label);
    if (!row) { say(NO_DATA, x0, y, colors.na); return; }
    if (!row.lines.length) { piece(c, [x0, y, x0 + 0.5 * s, y], 0.12 * s, colors.na, s); return; }
    let x = x0, parts = null;
    for (let save = 0; save < 5; save++) {
      parts = fitted(row.lines, save, s, width);
      if (x0 + parts.reduce((w, p) => w + p.w, -0.35 * s) <= right) break;
    }
    for (const { L, n, fails, icon: iw, word, num, end } of parts) {
      icon(c, x, y, s, L); x += iw;
      say(tlWordOf(L), x, y, L.live && L.live !== 'touch' ? wayOf(L) : gone(L) ? alpha(wayOf(L), 0.9) : TL_COLORS.line); x += word;
      if (n) say(n, x, y, colors.na);
      x += num;
      x += say(awayOf(L.x), x, y, colors.text) + 0.2 * s;
      for (let f = 0; f < fails; f++) { diamond(c, x + 0.28 * s, y, 0.3 * s, TL_COLORS.dim, true, s); x += 0.64 * s; }
      x += end - 0.2 * s;
      far = Math.max(far, x);
    }
  });
  c.restore();
  return { x1: far, y1: area.y + (TL_ROW.y + (IDS.length + 0.5) * TL_ROW.pitch) * line }; // where the rows' words end, for what must keep clear of them
}
