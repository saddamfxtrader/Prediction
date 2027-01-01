import { BOXES, BACK, COUNTS } from '../analyzers/lean.js';
import { patternSign } from './patternScoreDraw.js';
import { touchPart, touchWidth } from './touchDraw.js';

/*
 * The meter under the chart (src/analyzers/lean.js), called from src/ui/pipDraw.js: every signal of the app but SMC Confluence and what the chart itself shows, in one picture that is read from the large to the small. Only canvas calls: no DOM.
 *  1. At the left the two answers: NOW, which way the market leans, and RETURN (orange: it speaks against the run), what says that price comes back. An arrow, a number 0 … 100, a beam from the middle to its side, and at the beam's
 *     ends how many signals lean down and how many up. A full field: strong.
 *  2. Beside them four boxes, every signal always in its own place: its bar goes up or down as price does, its number stands in the empty half; three thin bars are M1, M5 and M15. A box's name lies on its own answer's colour.
 *     In PLACE also the key level itself: its price, what became of it, and the ring: the chance in % that price touches it.
 *  3. Under them the table: a column for each timeframe from M1 to H4, on top which way the whole column leans, and a row for each of what they are read for:
 *     MICRO, MIDDLE, MAIN  the trend engine's three depths, how sure each is, in % (full: CONFIRMED; grey: no side yet, or under 50); under M5's MAIN a thin bar: the next 30 minutes
 *     I, E                 the newest CHoCH or BOS of the small and of the large swings and how many candles ago; full: a BOS, hollow: a CHoCH that no BOS has confirmed yet, orange: a CHoCH right after another one
 *     LINE, RANGE          which way the trendlines and the range lean, in %
 *     FOOT                 the leading side's share of what is traded in the running candle, in % (grey: nothing unusual; an orange edge: that side is trapped)
 *     PATTERN              the pattern's sign and code, as the Pattern Engine has them (full: confirmed, hollow: ready, dotted: forming, a cross: failed; grey: none, only where price goes), and under it what is told of it:
 *       NAME               its whole name, on two lines
 *       CONFIRM, CANCEL    ✓ the price that confirms it (white: price is beyond it now) and ✕ the one that ends it; one that has no side yet: ▲ and ▼, the two prices it waits for
 *       ALSO               a second pattern of that timeframe, its sign and code
 *     ALL                  at the right how each of them leans over all timeframes: the very number that counts in NOW. The M5 column, the chart's own, has a white frame.
 *     Under PATTERN's ALL: on how many timeframes there is a pattern up and on how many down. No word of it is ever cut: what is long gets smaller.
 * Up is green ▲, down is red ▼, and a sign or a place says it too, never the colour alone. Not known: --.
 */
export const METER_COLORS = Object.freeze({ up: '#22c58b', down: '#ff5367', still: '#6f7b91', plate: '#10151f', cell: '#1a2130', rim: '#2b3547', text: '#ffffff', name: '#c3cbd9', soft: '#8a96ab', back: '#ffb02e', dark: '#05070b' });
const K = METER_COLORS;
/** In lines (a line's height is the picture's unit): the air under the chart, a box, the table's head and one of its rows, what is told of a pattern (its name, a price, the second pattern), the air under it all (the window's round corners), the gaps between the parts and the thin ones in the table. */
export const METER = Object.freeze({ top: 0.05, box: 1.5, head: 0.46, row: 0.41, name: 0.43, price: 0.27, also: 0.28, end: 0.14, gap: 0.1, thin: 0.03 });
const ROWS = Object.freeze([['TREND', 'MICRO', 'MIDDLE', 'MAIN'], ['STRUCTURE', 'I', 'E'], ['LINE', 'LINE'], ['RANGE', 'RANGE'], ['FOOTPRINT', 'FOOT'], ['PATTERN', 'PATTERN']]);
const COUNT = ROWS.reduce((n, r) => n + r.length - 1, 0);
/** What is told of the patterns, under the table's last row: its parts' names and heights. */
const MORE = Object.freeze([['NAME', METER.name], ['CONFIRM', METER.price], ['CANCEL', METER.price], ['ALSO', METER.also]]), MORE_H = MORE.reduce((n, [, h]) => n + h, 0);
/** The whole meter's height in lines. */
export const METER_H = METER.top + 2 * METER.box + 2 * METER.gap + METER.head + COUNT * METER.row + MORE_H + METER.end;

const sideOf = (v) => (v === null || v === undefined || Math.abs(v) < COUNTS ? 0 : Math.sign(v)), ink = (v) => (sideOf(v) ? (v > 0 ? K.up : K.down) : K.still), num = (v) => (v === null || v === undefined ? '--' : String(Math.abs(v)));
const price = (p) => Math.round(p).toLocaleString('en-US');

/** An arrow head round (x, y), as wide as s: up (d 1) or down (−1); no side: a short bar. */
function arrow(c, x, y, s, d, color, hollow = false) {
  if (!d) { c.fillStyle = color; c.fillRect(x - 0.4 * s, y - 0.08 * s, 0.8 * s, 0.16 * s); return; }
  const w = (hollow ? 0.43 : 0.5) * s, h = (hollow ? 0.34 : 0.41) * s; c.beginPath(); c.moveTo(x - w, y + d * h); c.lineTo(x + w, y + d * h); c.lineTo(x, y - d * h); c.closePath();
  if (hollow) { c.lineWidth = 0.13 * s; c.lineJoin = 'round'; c.strokeStyle = color; c.stroke(); } else { c.fillStyle = color; c.fill(); }
}

/** m: leanMeter's; at: { x, y, w, line }; T: the picture's own { text, measure, roundRect, alpha }. */
export function drawMeter(c, m, { x, y: from, w, line }, T) {
  const y = from + METER.top * line;
  const gap = METER.gap * line, h = 2 * METER.box * line + gap, left = Math.min(0.27 * w, 4.4 * line);
  answers(c, m, { x, y, w: left, h, line }, T);
  boxes(c, m, { x: x + left + gap, y, w: w - left - gap, h, line }, T);
  table(c, m, { x, y: y + h + gap, w, line }, T);
}

function plate(c, T, x, y, w, h, r, fill, edge = null, lw = 2) {
  T.roundRect(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) { T.roundRect(c, x + lw / 2, y + lw / 2, w - lw, h - lw, r); c.lineWidth = lw; c.strokeStyle = edge; c.stroke(); }
}
/** The largest size (at most `size`) at which every one of the words fits in w. */
const fit = (c, T, words, size, w) => Math.min(size, ...words.map((t) => (size * w) / T.measure(c, t, size)));

/* ---------- the two answers ---------- */

function answers(c, m, { x, y, w, h, line }, T) {
  const gap = METER.gap * line, vh = (h - gap) / 2;
  verdict(c, m.now, 'NOW', { x, y, w, h: vh, line }, false, T); verdict(c, m.back, 'RETURN', { x, y: y + vh + gap, w, h: vh, line }, true, T);
}
function verdict(c, q, name, { x, y, w, h, line }, back, T) {
  const d = q.side, col = d ? (d > 0 ? K.up : K.down) : K.soft, full = d !== 0 && q.strong, on = full ? K.dark : null, cy = y + 0.38 * h, u = Math.min(0.5 * h, 0.2 * w), lw = Math.max(1.5, 0.035 * line);
  plate(c, T, x, y, w, h, 0.14 * line, full ? col : d ? T.alpha(col, 0.17) : K.plate, back ? K.back : d ? col : K.rim, back ? 1.5 * lw : lw);
  const size = fit(c, T, ['100'], 1.05 * u, 0.3 * w), nw = T.text(c, num(q.v), x + 0.94 * w, cy, size, on ?? (q.v === null ? K.still : K.text), { align: 'right' }), from = x + 0.26 * w;
  arrow(c, x + 0.14 * w, cy, 0.95 * u, d, on ?? col); T.text(c, name, from, cy, 0.66 * u, on ?? (back ? K.back : K.text), { maxW: x + 0.94 * w - nw - 0.05 * w - from });
  // the beam, and at its ends how many lean down and how many up
  const by = y + 0.8 * h, s = 0.21 * h, t = 0.09 * h, side = Math.max(...['17', '00'].map((q2) => T.measure(c, q2, s))) + 0.95 * s, x0 = x + 0.05 * w + side, x1 = x + 0.95 * w - side, mid = (x0 + x1) / 2;
  for (const [n, e, at] of [[q.down, -1, x + 0.05 * w], [q.up, 1, x + 0.95 * w]]) {
    const tone = on ?? (n ? (e > 0 ? K.up : K.down) : K.still); arrow(c, at - e * 0.33 * s, by, 0.62 * s, e, tone); T.text(c, String(n), at - e * 0.78 * s, by, s, tone, { align: e > 0 ? 'right' : 'left' });
  }
  plate(c, T, x0, by - t / 2, x1 - x0, t, t / 2, full ? T.alpha(K.dark, 0.28) : K.cell);
  if (q.v) { const L = (Math.abs(q.v) / 100) * (mid - x0); c.fillStyle = on ?? (d ? col : K.name); c.fillRect(q.v > 0 ? mid : mid - L, by - t / 2, L, t); }
  c.fillStyle = on ?? K.text; c.fillRect(mid - 0.025 * line, by - t, 0.05 * line, 2 * t);
}

/* ---------- the boxes ---------- */

function boxes(c, m, { x, y, w, h, line }, T) {
  const gap = METER.gap * line, bw = (w - gap) / 2, bh = (h - gap) / 2, tab = 0.36 * line, cw = (bw - tab) / 4, low = 0.4 * line, word = fit(c, T, BOXES.flatMap((b) => b.of), 0.31 * line, 0.86 * cw), label = fit(c, T, BOXES.map((b) => b.id), 0.26 * line, 0.86 * bh);
  BOXES.forEach((B, i) => {
    const X = x + (i % 2) * (bw + gap), Y = y + Math.floor(i / 2) * (bh + gap), back = B.id === BACK, list = B.of.map((id) => m.boxes[id]?.v), has = list.filter((v) => v !== null && v !== undefined), v = has.length ? has.reduce((s, q) => s + q, 0) / has.length : null, tone = sideOf(v) ? ink(v) : null;
    const top = 0.05 * line, half = (bh - low - top) / 2, mid = Y + top + half, lw = Math.max(1.5, 0.03 * line);
    c.save(); T.roundRect(c, X, Y, bw, bh, 0.12 * line); c.clip(); c.fillStyle = K.plate; c.fillRect(X, Y, bw, bh); c.fillStyle = tone ?? K.cell; c.fillRect(X, Y, tab, bh); c.restore();
    plate(c, T, X, Y, bw, bh, 0.12 * line, null, back ? K.back : K.rim, back ? 1.5 * lw : lw);
    c.save(); c.translate(X + 0.52 * tab, Y + bh / 2); c.rotate(-Math.PI / 2); T.text(c, B.id, 0, 0, label, tone ? K.dark : back ? K.back : K.name, { align: 'center' }); c.restore();
    c.fillStyle = T.alpha(K.text, 0.35); c.fillRect(X + tab + 0.06 * line, mid - 0.012 * line, B.of.length * cw - 0.1 * line, 0.024 * line);
    B.of.forEach((id, k) => {
      const s = m.boxes[id], at = X + tab + (k + 0.5) * cw; signal(c, s, { x: at, w: 0.8 * cw, mid, half: half - 0.02 * line, number: Math.min(0.42 * line, 0.8 * half, 0.4 * cw) }, T);
      T.text(c, id, at, Y + bh - 0.5 * low, word, sideOf(s?.v) ? K.text : K.soft, { align: 'center' });
    });
    if (B.id === 'PLACE') keyLevel(c, m.key, { x: X + tab + 3 * cw, y: Y, w: cw, h: bh, line }, T);
  });
}
/** One signal's column: its bar (or its three) from the middle line, its number in the empty half. */
function signal(c, s, { x, w, mid, half, number }, T) {
  const v = s?.v ?? null, p = s?.p, d = sideOf(v), n = p?.length ?? 1, g = 0.1 * w, bw = (w - (n - 1) * g) / n;
  (p ?? [v]).forEach((q, i) => {
    const X = x - w / 2 + i * (bw + g), L = q === null || q === undefined ? 0 : (Math.abs(q) / 100) * half;
    if (L < 0.06 * half) { c.fillStyle = K.still; c.fillRect(X, mid - 0.035 * half, bw, 0.07 * half); return; }
    c.fillStyle = ink(q); c.fillRect(X, q > 0 ? mid - L : mid, bw, L);
  });
  if (v === null) T.text(c, '--', x, mid - 0.5 * half, 0.8 * number, K.still, { align: 'center' });
  else if (d) T.text(c, num(v), x, mid + d * 0.52 * half, number, ink(v), { align: 'center' });
}
/** The key level: its price, its state, and the chance to touch it. */
function keyLevel(c, L, { x, y, w, h, line }, T) {
  const mid = x + w / 2, maxW = 0.92 * w, s = 0.27 * line; c.fillStyle = T.alpha(K.text, 0.12); c.fillRect(x, y + 0.14 * h, 0.02 * line, 0.72 * h);
  if (!L) { T.text(c, 'NO KEY', mid, y + 0.4 * h, s, K.soft, { align: 'center', maxW }); T.text(c, 'LEVEL', mid, y + 0.62 * h, s, K.soft, { align: 'center', maxW }); return; }
  T.text(c, price(L.price), mid, y + 0.25 * h, 1.1 * s, K.text, { align: 'center', maxW }); T.text(c, L.st, mid, y + 0.51 * h, s, L.side > 0 ? K.up : K.down, { align: 'center', maxW });
  if (L.touch === null) T.text(c, 'KEY', mid, y + 0.77 * h, s, K.name, { align: 'center', maxW }); else touchPart(c, mid - touchWidth(c, L.touch, 1.1 * s, T.measure) / 2, y + 0.77 * h, 1.1 * s, L.touch, T);
}

/* ---------- the table ---------- */

/** A cell's ground: a side's colour, k strong (0 … 1); full: the whole of it, its words dark then. */
function ground(c, T, x, y, w, h, r, d, k, { full = false, edge = null, dash = null, lw = 2 } = {}) {
  const tone = d ? (d > 0 ? K.up : K.down) : null; T.roundRect(c, x, y, w, h, r); c.fillStyle = tone ? (full ? tone : T.alpha(tone, 0.12 + 0.42 * k)) : K.plate; c.fill();
  if (edge) { T.roundRect(c, x + lw / 2, y + lw / 2, w - lw, h - lw, r); if (dash) c.setLineDash?.(dash); c.lineWidth = lw; c.strokeStyle = edge; c.stroke(); if (dash) c.setLineDash?.([]); }
  return full && tone ? K.dark : K.text;
}

/** A cell's words in its middle: an arrow (or none) and parts [text, its size's share, colour]; the last ones go when there is no room, then all get smaller. */
function words(c, T, parts, { x, y, w, h, s, mark = null }) {
  const space = 0.2 * s, room = w - 0.3 * s, all = (l) => (mark ? 0.85 * s : 0) + l.reduce((n, [t, k]) => n + T.measure(c, t, k * s) + space, -space); let list = parts;
  while (list.length > 1 && 0.7 * all(list) > room) list = list.slice(0, -1);
  const f = Math.min(1, room / all(list)); let at = x + (w - f * all(list)) / 2; const cy = y + 0.52 * h;
  if (mark) { mark(at + 0.32 * s * f, cy, 0.62 * s * f); at += 0.85 * s * f; }
  for (const [t, k, color] of list) at += T.text(c, t, at, cy, k * s * f, color) + space * f;
}

function table(c, m, { x, y, w, line }, T) {
  const lines = ROWS.flatMap(([, ...l]) => l), thin = METER.thin * line, head = METER.head * line, row = METER.row * line, name = 1.2 * line, end = 1.36 * line, n = m.times.length, cw = (w - name - end) / n, r = 0.06 * line, s = 0.33 * line, label = fit(c, T, lines, 0.32 * line, name - 0.14 * line), lw = Math.max(1.2, 0.03 * line), X = (i) => x + name + i * cw, inner = (a, b) => ({ x: a + thin, w: b - 2 * thin });
  const Y = (i) => y + head + i * row;
  // the timeframes, each on its column's own side
  m.times.forEach((t, i) => {
    const d = sideOf(t.v), at = inner(X(i), cw), color = ground(c, T, at.x, y + thin, at.w, head - 2 * thin, r, d, Math.min(1, Math.abs(t.v ?? 0) / 50), { full: Math.abs(t.v ?? 0) >= 35 });
    words(c, T, [[t.id, 1.08, d ? color : K.name]], { x: at.x, y, w: at.w, h: head, s, mark: (px, py, z) => arrow(c, px, py, z, d, d ? (color === K.dark ? K.dark : d > 0 ? K.up : K.down) : K.still) });
  });
  T.text(c, 'ALL', x + w - end / 2, y + head / 2, 1.08 * s, K.name, { align: 'center' });
  lines.forEach((id, i) => { if (i % 2 === 0) { c.fillStyle = T.alpha(K.text, 0.035); c.fillRect(x, Y(i), w, row); } T.text(c, id, x + 0.06 * line, Y(i) + 0.52 * row, label, K.name); });
  m.times.forEach((t, i) => lines.forEach((id, k) => { const at = inner(X(i), cw), box = { x: at.x, y: Y(k) + thin, w: at.w, h: row - 2 * thin, r, s, lw }; CELL[id](c, T, t, box); }));
  details(c, m, { x, y: Y(COUNT), w, line, name, cw, X, inner, r, lw }, T);
  // M5 is the chart's own
  const five = m.times.findIndex((t) => t.id === 'M5'); if (five >= 0) { T.roundRect(c, X(five), y, cw, head + COUNT * row + MORE_H * line, 1.6 * r); c.lineWidth = lw; c.strokeStyle = T.alpha(K.text, 0.8); c.stroke(); }
  // each of them over all timeframes
  let k = 0;
  for (const [id, ...own] of ROWS) {
    const v = m.table[id] ?? null, d = sideOf(v), at = inner(x + w - end, end), last = id === 'PATTERN', h = own.length * row - 2 * thin + (last ? MORE_H * line : 0), y0 = Y(k) + thin, z = own.length > 1 || last ? 1.75 * s : 1.12 * s; k += own.length;
    const color = ground(c, T, at.x, y0, at.w, h, r, d, Math.min(1, Math.abs(v ?? 0) / 60), { full: Math.abs(v ?? 0) >= 60, edge: d ? T.alpha(d > 0 ? K.up : K.down, 0.9) : K.rim, lw });
    words(c, T, [[num(v), 1, d ? color : K.soft]], { x: at.x, y: y0, w: at.w, h: last ? 0.72 * h : h, s: z, mark: (px, py, q) => arrow(c, px, py, q, d, d ? (color === K.dark ? K.dark : d > 0 ? K.up : K.down) : K.still) });
    if (last && m.patterns) tally(c, T, m.patterns, { x: at.x, y: y0 + 0.74 * h, w: at.w, s: 0.9 * s }, color === K.dark);
  }
}
/** On how many timeframes up and on how many down, side by side; on: on a full field. */
function tally(c, T, { up, down }, { x, y, w, s }, on) {
  [[up, 1], [down, -1]].forEach(([n, d], i) => {
    const mid = x + (i ? 0.73 : 0.27) * w, tone = on ? K.dark : n ? tint(d) : K.still, nw = T.measure(c, String(n), s), all = 0.72 * s + nw;
    arrow(c, mid - all / 2 + 0.28 * s, y, 0.56 * s, d, tone); T.text(c, String(n), mid - all / 2 + 0.72 * s, y, s, tone);
  });
}

/* ---------- what is told of each timeframe's pattern ---------- */

/** A name on two lines: its last word alone on the second. */
const split = (name) => { const at = name.lastIndexOf(' '); return at < 0 ? [name] : [name.slice(0, at), name.slice(at + 1)]; };
/** NAME, CONFIRM, CANCEL and ALSO of every timeframe, each on one plate under its PATTERN cell. y: where they begin; the rest as table() has it. */
function details(c, m, { x, y, w, line, name, cw, X, inner, r, lw }, T) {
  const at = []; let from = y; for (const [id, h] of MORE) { at.push({ id, mid: from + 0.5 * h * line }); from += h * line; }
  const thin = METER.thin * line, label = fit(c, T, MORE.map(([id]) => id), 0.23 * line, name - 0.2 * line), h = from - y - thin, [N, A, B, Z] = at.map((q) => q.mid);
  c.fillStyle = T.alpha(K.text, 0.035); c.fillRect(x, y, w, from - y); for (const { id, mid } of at) T.text(c, id, x + 0.06 * line, mid, label, K.soft);
  const lines = (q) => (q.yes !== null ? [['✓', q.yes], ['✕', q.no]] : q.edges ? [['▲', q.edges[0]], ['▼', q.edges[1]]] : []).map(([k, p]) => k + price(p)), room = cw - 2 * thin - 0.06 * line;
  const size = fit(c, T, m.times.flatMap((t) => (t.detail ? lines(t.detail) : [])).concat('✓64,000'), 0.27 * line, room); // (all prices as large)
  m.times.forEach((t, i) => {
    const q = t.detail, b = inner(X(i), cw), mid = b.x + b.w / 2, mark = (at2, s = size) => T.text(c, '–', mid, at2, s, K.still, { align: 'center' }); if (!q) { ground(c, T, b.x, y, b.w, h, r, 0, 0); mark(y + h / 2, 0.33 * line); return; }
    const d = q.name ? t.pattern?.dir ?? 0 : 0; ground(c, T, b.x, y, b.w, h, r, d, 0.06);
    if (q.name) { const words2 = split(q.name), s = fit(c, T, words2, 0.22 * line, room); words2.forEach((t2, k) => T.text(c, t2, mid, N + (k - (words2.length - 1) / 2) * 0.205 * line, s, K.text, { align: 'center' })); } else mark(N);
    const two = lines(q); if (two.length) { T.text(c, two[0], mid, A, size, q.yes === null ? K.name : q.over ? K.text : K.soft, { align: 'center' }); T.text(c, two[1], mid, B, size, q.yes === null ? K.name : K.soft, { align: 'center' }); } else { mark(A); mark(B); }
    if (!q.also) { mark(Z); return; }
    const s = 0.24 * line, tw = T.measure(c, q.also.code, s), all = 0.85 * s + tw, k = Math.min(1, room / all), x0 = mid - (k * all) / 2, tone = q.also.dir ? tint(q.also.dir) : K.name;
    patternSign(c, x0 + 0.32 * s * k, Z, 0.68 * s * k, q.also.dir, q.also.dir ? q.also.st : 'ready', tone); T.text(c, q.also.code, x0 + 0.85 * s * k, Z, s * k, K.name);
  });
}

const none = (c, T, b, said = '–') => { ground(c, T, b.x, b.y, b.w, b.h, b.r, 0, 0); T.text(c, said, b.x + b.w / 2, b.y + 0.52 * b.h, b.s, K.still, { align: 'center' }); };
const tint = (d) => (d > 0 ? K.up : d < 0 ? K.down : K.still);
/** A share in %: which way and how much; grey: nothing to say. */
function share(c, T, b, d, p, { full = false, grey = false, edge = null, k = (p - 50) / 50 } = {}) {
  const color = ground(c, T, b.x, b.y, b.w, b.h, b.r, grey ? 0 : d, Math.max(0, k), { full, edge, lw: b.lw }), on = grey ? K.soft : color;
  words(c, T, [[String(p), 1, on], ['%', 0.62, on]], { ...b, mark: (x, y, s) => arrow(c, x, y, s, d, grey ? K.still : full ? K.dark : tint(d), grey && d !== 0) });
}
const depth = (d) => (c, T, t, b) => {
  const q = t.trend[d]; if (!q) none(c, T, b); else share(c, T, b, q.side, q.p, { full: q.sure, grey: q.low });
  if (d !== 'main' || !t.soon) return;
  const h = 0.13 * b.h, y = b.y + b.h - h; c.fillStyle = T.alpha(K.dark, 0.55); c.fillRect(b.x, y, b.w, h); c.fillStyle = q?.sure ? K.text : tint(t.soon.side); c.fillRect(b.x, y, (b.w * t.soon.p) / 100, h);
};
const broke = (k) => (c, T, t, b) => {
  const q = t[k]; if (!q) { none(c, T, b); return; }
  const bos = q.kind === 'BOS', color = ground(c, T, b.x, b.y, b.w, b.h, b.r, q.dir, bos ? 0.85 : 0, { edge: bos ? null : q.whip ? K.back : T.alpha(tint(q.dir), 0.75), lw: b.lw });
  words(c, T, [[q.kind, 0.9, color], ...(q.age === null ? [] : [[String(q.age), 0.9, K.name]])], { ...b, mark: (x, y, s) => arrow(c, x, y, s, q.dir, tint(q.dir), !bos) });
};
const leaning = (k) => (c, T, t, b) => { const p = t[k]; if (p === null) { none(c, T, b); return; } const d = Math.sign(p - 50); share(c, T, b, d, Math.max(p, 100 - p), { grey: Math.abs(p - 50) < COUNTS / 2 }); };
/** The table's rows by their names: each draws a timeframe's cell in the box b. */
const CELL = {
  MICRO: depth('micro'), MIDDLE: depth('middle'), MAIN: depth('main'), I: broke('I'), E: broke('E'), LINE: leaning('line'), RANGE: leaning('range'),
  PATTERN: (c, T, t, b) => {
    const q = t.pattern; if (!q) { none(c, T, b); return; }
    const on = q.dir !== 0 && ['form', 'ready', 'done'].includes(q.st), tone = on ? tint(q.dir) : K.soft; ground(c, T, b.x, b.y, b.w, b.h, b.r, on ? q.dir : 0, q.st === 'done' ? 0.85 : q.st === 'ready' ? 0.3 : 0, { edge: on && q.st !== 'done' ? T.alpha(tone, 0.6) : null, dash: q.st === 'form' ? [0.4 * b.s, 0.3 * b.s] : null, lw: b.lw });
    words(c, T, [[q.code || '–', 0.95, on ? K.text : K.soft]], { ...b, mark: (x, y, s) => patternSign(c, x, y, 1.1 * s, q.dir, q.st, tone) });
  },
  FOOT: (c, T, t, b) => { const q = t.foot; if (!q) none(c, T, b); else share(c, T, b, q.side, q.share, { grey: !q.side, k: (q.share - 50) / 25, edge: q.stuck ? K.back : null }); },
};

/**
 * What has no side, small, on the chart's top line: how restless it is left of the badge (T.vol: the picture's own volatility row), right of it an event that is near and how far price usually goes in 15 minutes
 * (the last one goes when there is no room). left, right: { x0, x1 }, the free spans.
 */
export function drawQuiet(c, m, { left, right, y, size }, T) {
  const room = left.x1 - left.x0; if (m.live && room > 4 * size) T.vol(m.vol, left.x0, y, size, room);
  const list = [m.event ? [m.event.m > 0 ? `${m.event.name} ${m.event.m}m` : m.event.m < 0 ? `${m.event.name} ${-m.event.m}m AGO` : `${m.event.name} NOW`, K.back] : null, m.move === null ? null : [`±${m.move.toFixed(1)}%`, K.name]].filter(Boolean), gap = 0.6 * size;
  const all = () => list.reduce((s, [t]) => s + T.measure(c, t, size) + gap, -gap); while (list.length > 1 && all() > right.x1 - right.x0) list.pop();
  if (!list.length) return;
  const k = Math.min(1, (right.x1 - right.x0) / all()); if (k < 0.6) return;
  let x = (right.x0 + right.x1 - k * all()) / 2; for (const [t, color] of list) x += T.text(c, t, x, y, k * size, color) + k * gap;
}
