import { BOXES, BACK, COUNTS, STEPS } from '../analyzers/lean.js';
import { ICONS, SHAPES, pathOf } from './meterIcons.js';
import { priceLine } from './priceLine.js';

/*
 * The meter under the chart (src/analyzers/lean.js), called from src/ui/pipDraw.js: every signal of the app but SMC Confluence and what the chart itself shows, in one picture without a letter or a number (the owner's wish): who cannot read
 * sees it from place, shape, size and colour. Only canvas calls: no DOM.
 *  One sign has one meaning, everywhere:
 *     over the line, ▲, green: up · under it, ▼, red: down · a flat grey bar: no side. The longer, the stronger. Bright all over: sure; hollow: not sure yet; an empty dotted field: not known.
 *     the pure white line: the price now, and nothing else; drawn last, never covered. Amber: be careful, and nothing else.
 *  1. Over all of the upper part runs that one line. At its left end the answer NOW: a large arrow from it up or down (wide: strong), a hand: no side, wait. The small ▲ and ▼ beside it: one for each signal that leans that way.
 *  2. Then the boxes, every signal always in its own place with its own sign under it: its arrow grows from the line; three thin ones are M1, M5 and M15, their grounds coloured as far as their mean goes. On a box's head: its sign and its answer.
 *  3. The key level is a brick wall where it is, over or under the line, as far off as it is; the white ball is price, the dots the way it came by the level's state (STATES); the ring round the target: how likely price touches it.
 *  4. In the amber frame RETURN, what says that price comes back: a turning arrow whose head points where to.
 *  5. Under them the table: a column for each timeframe from M1 to H4 (its clock is larger and fuller the longer it is; M5, the chart's own, stands out and has candles), on top which way the whole column leans, and a row for each of
 *     micro, middle, main  the trend engine's three depths, how sure each is (bright: CONFIRMED; hollow and grey: under 50 or no side yet); under M5's main a thin bar: the next 30 minutes
 *     I, E                 the newest CHoCH or BOS of the small and the large swings: the right edge is now, the tail is its age; filled: a BOS, hollow: a CHoCH that no BOS has confirmed yet, an amber zigzag: a CHoCH right after another one
 *     line, range, foot    the leading side's share from half to all (amber teeth: that side is trapped)
 *     pattern, also        the pattern's own shape (bright: confirmed, framed: ready, dotted: forming, crossed out: failed; a thin grey arrow: none, only where price goes), and a second one
 *     at the right         how each of them leans over all timeframes: the very number that counts in NOW; under the patterns' one ▲ or ▼ for each timeframe that has one
 */
export const METER_COLORS = Object.freeze({
  up: '#2edb9e', down: '#f2415a', back: '#ffb02e', ink: '#b7c3d9', still: '#66748f', frame: '#7e8dab', bg: '#090c12', plate: '#111724', cell: '#171f2e', ghost: '#1d2637', rim: '#2b364b', blank: '#4b5976',
  upSoft: '#14503f', downSoft: '#5c1d2c', upDeep: '#0d2c27', downDeep: '#33131e', name: '#c3cbd9',
});
const K = METER_COLORS;
/** In lines (a line's height is the picture's unit): the whole meter's height, and in it the air under the chart and the air under it all (the window's round corners). */
export const METER = Object.freeze({ h: 7.95, top: 0.05, end: 0.14 });
export const METER_H = METER.h;
/** The meter is drawn in its own units: so many make its height, its width is what there is. */
const TALL = 540;
/** The upper part: its top and height, where the price line runs, how far an arrow goes from it, the signs' middle. */
const TOP = Object.freeze({ y: 3.5, h: 206, line: 101.5, reach: 66, sign: 189.5 });
/** The table: its head, and its rows [name, height, the gap under it]. */
const HEAD = Object.freeze({ y: 215.5, h: 32, gap: 5 });
const ROWS = Object.freeze([['micro', 23], ['middle', 23], ['main', 23, 6], ['i', 23], ['e', 23, 6], ['line', 23], ['range', 23], ['foot', 23, 6], ['pat', 34], ['also', 28]]);
/** The signals' signs by their names in lean.js, and the boxes'. */
const SIGN = Object.freeze({ WHAL: 'whal', VOL: 'vol', HITS: 'hits', CLOS: 'clos', RSI: 'rsi', VOTE: 'vote', SETP: 'setp', CNDL: 'cndl', LEVL: 'levl', BRK: 'brk', LIQ: 'liq', TEN: 'ten', HEAT: 'heat', '5MIN': 'min5', DIV: 'div', MONEY: 'money', POWER: 'power', PLACE: 'place', RETURN: 'back' });

const known = (v) => v !== null && v !== undefined, sideOf = (v) => (!known(v) || Math.abs(v) < COUNTS ? 0 : Math.sign(v));
const tone = (d) => (d > 0 ? K.up : d < 0 ? K.down : K.still), soft = (d) => (d > 0 ? K.upSoft : d < 0 ? K.downSoft : K.rim), deep = (d) => (d > 0 ? K.upDeep : d < 0 ? K.downDeep : K.cell);

/** The pen: it draws in the meter's units from its left top corner (X, Y), u pixels each. */
function penOf(c, X, Y, u, T) {
  const x = (v) => X + u * v, y = (v) => Y + u * v;
  const ink = (color, lw, dash) => { c.lineCap = dash ? 'butt' : 'round'; c.lineJoin = 'round'; c.strokeStyle = color; c.lineWidth = u * lw; if (dash) c.setLineDash?.(dash.map((v) => u * v)); c.stroke(); if (dash) c.setLineDash?.([]); };
  const p = {
    box(a, b, w, h, r, color) { if (w <= 0 || h <= 0) return; T.roundRect(c, x(a), y(b), u * w, u * h, u * r); c.fillStyle = color; c.fill(); },
    /** A frame, its line whole inside the box. */
    frame(a, b, w, h, r, color, lw, dash) { T.roundRect(c, x(a + lw / 2), y(b + lw / 2), u * (w - lw), u * (h - lw), u * r); ink(color, lw, dash); },
    disc(a, b, r, color) { c.beginPath(); c.arc(x(a), y(b), u * r, 0, 2 * Math.PI); c.fillStyle = color; c.fill(); },
    /** A ring, or its part from the top on, clockwise. */
    ring(a, b, r, color, lw, part = 1, dash) { c.beginPath(); c.arc(x(a), y(b), u * r, -Math.PI / 2, (2 * part - 0.5) * Math.PI); ink(color, lw, dash); },
    /** Lines through the points, one after the other. */
    line(color, lw, ...lists) { c.beginPath(); for (const l of lists) l.forEach(([a, b], i) => (i ? c.lineTo(x(a), y(b)) : c.moveTo(x(a), y(b)))); ink(color, lw); },
    /** A filled shape through the points; lw: with soft corners. */
    area(color, pts, lw = 0, edge = color) { c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(x(a), y(b)) : c.moveTo(x(a), y(b)))); c.closePath(); c.fillStyle = color; c.fill(); if (lw) ink(edge, lw); },
    /** The same, hollow. */
    hollow(color, pts, lw, dash) { c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(x(a), y(b)) : c.moveTo(x(a), y(b)))); c.closePath(); ink(color, lw, dash); },
    /** A path of meterIcons.js, its own point (ox, oy) at (a, b), k units each (ky: turned over); width 0: filled. */
    path(d, { a, b, ox, oy, k, ky = k }, color, width, dash) {
      const at = (v, w) => [x(a + k * (v - ox)), y(b + ky * (w - oy))]; let px = 0, py = 0; c.beginPath();
      for (const [step, ...n] of pathOf(d)) {
        if (step === 'Z') { c.closePath(); continue; }
        if (step === 'C') c.bezierCurveTo(...at(n[0], n[1]), ...at(n[2], n[3]), ...at(n[4], n[5]));
        if (step === 'H') px = n[0]; else if (step === 'V') py = n[0]; else [px, py] = n.slice(-2);
        if (step === 'M') c.moveTo(...at(px, py)); else if (step !== 'C') c.lineTo(...at(px, py));
      }
      if (width) ink(color, width * k, dash); else { c.fillStyle = color; c.fill('evenodd'); }
    },
    /** What `draw` draws, only inside the box. */
    inside(a, b, w, h, r, draw) { c.save(); T.roundRect(c, x(a), y(b), u * w, u * h, u * r); c.clip(); draw(); c.restore(); },
    faint(k, draw) { const was = c.globalAlpha; c.globalAlpha = was * k; draw(); c.globalAlpha = was; },
  };
  return p;
}

/* ---------- the signs ---------- */

/** A side: ▲ or ▼ (hollow: not sure), s wide, its middle at (x, y); none: a flat bar. */
function side(p, x, y, s, d, { color = tone(d), hollow = false, lw = 2.4 } = {}) {
  if (!d) { p.box(x - 0.5 * s, y - 0.13 * s, s, 0.26 * s, 0.13 * s, color); return; }
  const h = 0.41 * s * d, pts = [[x, y - h], [x + 0.5 * s, y + h], [x - 0.5 * s, y + h]]; if (hollow) p.hollow(color, pts, lw); else p.area(color, pts, 0.12 * s);
}
/** An arrow that grows from the line y0, h long, w wide. */
function grow(p, x, y0, w, h, d, { color = tone(d), edge = color, gap = 4, head = 0.62, stem = 0.25 } = {}) {
  const from = y0 - d * gap, tip = y0 - d * h, neck = tip + d * Math.min(0.72 * h, head * w), s = stem * w; p.area(color, [[x, tip], [x + w / 2, neck], [x + s, neck], [x + s, from], [x - s, from], [x - s, neck], [x - w / 2, neck]], 2, edge);
}
/** One of meterIcons.js's ICONS, s wide, its middle at (x, y); ground: what its cuts show. */
function icon(p, id, x, y, s, color = K.ink, ground = K.plate) { for (const [t, width, d] of ICONS[id]) { const draw = () => p.path(d, { a: x, b: y, ox: 128, oy: 128, k: s / 256 }, t === 1 ? ground : color, width); if (t === 2) p.faint(0.4, draw); else draw(); } }
/** A pattern's shape (SHAPES), w wide; dotted: still forming. */
function shape(p, code, d, x, y, w, color, { dotted = false, lw = 2.7 } = {}) {
  const k = w / 48, at = { a: x, b: y, ox: 24, oy: 14, k, ky: d < 0 ? -k : k }, dash = dotted ? [0.9 * lw, 1.9 * lw] : null, rect = (X, Y, W, H) => [x + k * (X - 24), y + at.ky * (Y - 14) - (d < 0 ? k * H : 0), k * W, k * H];
  for (const [kind, a, ...n] of SHAPES[code] ?? []) {
    if (kind === 'line') p.path(a, at, color, ((n[0] ?? 1) * lw) / k, dash); else if (kind === 'fill') { if (dotted) p.path(a, at, color, lw / k, dash); else { p.path(a, at, color, 0); p.path(a, at, color, 1); } }
    else if (kind === 'candle' && !dotted) p.box(...rect(a, ...n), 1.5, color); else p.frame(...rect(a, ...n), 1.5, color, 0.85 * lw);
  }
}
/** The i-th of the eight timeframes: a clock, the longer the fuller. */
function clock(p, i, x, y, r, color = K.ink) {
  const q = r - 2.6, n = 3 * (i + 1); p.ring(x, y, r, color, 2); if (i === 7) { p.disc(x, y, q, color); return; }
  p.area(color, [[x, y], ...Array.from({ length: n + 1 }, (_, k) => [x + q * Math.sin((2 * Math.PI * k) / 24), y - q * Math.cos((2 * Math.PI * k) / 24)])]);
}
/** One small ▲ or ▼ for each signal that leans: away from the line, in two columns when there are many. */
function crowd(p, x, y0, reach, { up, down }, s, gap) {
  const two = Math.max(up, down) > 7, room = reach - gap - 0.4 * s, rows = two ? Math.ceil(Math.max(up, down) / 2) : 0;
  for (const [n, d] of [[up, 1], [down, -1]]) { const step = Math.min(1.45 * s, room / Math.max(1, (two ? rows : n) - 1)); for (let i = 0; i < n; i++) side(p, two ? x + (i % 2 ? 6.2 : -6.2) : x, y0 - d * (gap + (two ? i >> 1 : i) * step), two ? 0.9 * s : s, d); }
}
const DASH = [3, 5];

/* ---------- the upper part ---------- */

/** m: leanMeter's; at: { x, y, w, line }; T: the picture's own { text, measure, roundRect, alpha }. */
export function drawMeter(c, m, { x, y, w, line }, T) {
  const u = (METER.h * line) / TALL, W = w / u, p = penOf(c, x, y, u, T);
  // the widths: the two answers and the key level take their share, what is left is the fifteen signals'
  const gap = 5, now = 0.152 * W, back = 0.128 * W, lane = 0.112 * W, slot = (W - 4 * gap - now - back - lane) / 15, at = { now: 0, MONEY: now + gap, POWER: now + 2 * gap + 4 * slot, PLACE: now + 3 * gap + 8 * slot, RETURN: now + 4 * gap + 11 * slot + lane };
  answer(p, m.now, { x: 0, w: now });
  for (const B of BOXES) box(p, m, B, { x: at[B.id], slot, w: B.of.length * slot + (B.id === 'PLACE' ? lane : B.id === BACK ? back : 0) });
  turn(p, m.back, { x: at.RETURN + 4 * slot + 5, w: back - 6 });
  const wall = level(p, m.key, { x: at.PLACE + 3 * slot, w: lane });
  table(p, m, W);
  // the one white thing, last: nothing ever covers it (not live: the price now is not known, a grey line)
  p.faint(0.55, () => p.box(0, TOP.line - 2.6, W, 5.2, 0, K.bg)); wall.way(); if (m.live) { priceLine(c, y + u * TOP.line, { x, y, w, h: u * TALL }, line); wall.ball(); } else p.line(K.still, 1.6, [[0, TOP.line], [W, TOP.line]]);
}

/** NOW: the arrow as long as the lean, wide and bright when it is strong; no side: a hand, and the ways an arrow would go (the likelier one filled as far as the lean goes). */
function answer(p, q, { x, w }) {
  const { y, h, line } = TOP, v = q.v ?? 0, d = q.side, mid = x + w / 2 + 8, up = line - y - 8, down = y + h - line - 8, k = Math.min(1.7, Math.max(1, w / 138)), from = d ? 0 : 27;
  p.box(x, y, w, h, 10, K.plate); if (d) p.inside(x, y, w, h, 10, () => p.box(x, d > 0 ? y : line, w, d > 0 ? line - y : y + h - line, 0, deep(d)));
  for (const e of [1, -1]) {
    const R = (e > 0 ? up : down) - from, way = (more) => grow(p, mid, line - e * from, 78 * k, R, e, { color: K.ghost, edge: K.rim, gap: d ? 5 : 0, head: 0.6 / k, stem: 0.24, ...more }); way();
    if (!d && v * e > 0) { const f = (R * Math.abs(v)) / 100; p.inside(mid - 50 * k, e > 0 ? line - from - f : line + from, 100 * k, f, 0, () => way({ color: K.still, edge: K.still })); }
  }
  if (d) grow(p, mid, line, (q.strong ? 84 : 60) * k, 34 + (((d > 0 ? up : down) - 34) * Math.abs(v)) / 100, d, { gap: 5, head: 0.58 / k, stem: q.strong ? 0.27 : 0.2 }); else if (known(q.v)) icon(p, 'hand', mid, line, 62); else side(p, mid, line - 12, 26, 0, { color: K.rim });
  crowd(p, x + 17, line, Math.min(up, down), q, 11, 14);
}

/** RETURN: price's way and back, thicker and longer the stronger; its head points where price may go back to; no side: no head, its way back grey as far as it goes. */
function turn(p, q, { x, w }) {
  const { y, h, line } = TOP, a = Math.abs(q.v ?? 0), d = q.side, k = d || Math.sign(q.v ?? 0) || -1, R = Math.min(line - y, y + h - line) - 12, mid = x + w / 2 + 6, r = 20, lw = d ? 9 + 0.1 * a : 8, top = line + k * (R - lw / 2 - r), end = line - k * (d ? 12 + ((R - 38) * a) / 100 : 10);
  const bend = Array.from({ length: 13 }, (_, i) => [mid - r * Math.cos((Math.PI * i) / 12), top + k * r * Math.sin((Math.PI * i) / 12)]);
  p.line(d ? K.back : K.rim, lw, [[mid - r, line - k * 24], ...bend, [mid + r, end]]); if (d) p.area(tone(d), [[mid + r, end - 26 * d], [mid, end], [mid + 2 * r, end]], 3); else { if (a) p.line(K.still, lw, [[mid + r, top], [mid + r, top + ((end - top) * a) / STEPS.lean]]); p.box(mid + r - 14, end - 4, 28, 9, 4.5, K.still); }
  crowd(p, x + 11, line, R, q, 11, 14);
}

/** A box: its ground, its head (its sign and its own answer) and its signals. */
function box(p, m, { id, of }, { x, slot, w }) {
  const { y, h } = TOP, list = of.map((k) => m.boxes[k]?.v).filter(known), d = list.length ? sideOf(list.reduce((s, v) => s + v, 0) / list.length) : 0, wide = of.length * slot - 8, careful = id === BACK, from = careful ? x + 5 : x, mid = from + 4 + wide / 2;
  p.box(x, y, w, h, 10, K.plate); of.forEach((k, i) => signal(p, SIGN[k], m.boxes[k], from + (i + 0.5) * slot, slot));
  p.box(from + 4, y + 4 + (careful ? 1 : 0), wide, 24 - (careful ? 1 : 0), 7, d ? soft(d) : K.rim); icon(p, SIGN[id], mid - 15, y + 16, 19, K.ink, d ? soft(d) : K.rim); if (list.length) side(p, mid + 14, y + 16, 15, d);
  if (careful) { const on = m.back.side !== 0, edge = () => p.frame(x, y, w, h, 9, K.back, on ? 3.4 : 2); if (on) edge(); else p.faint(0.45, edge); }
}
/** A signal: its sign, and from the line its arrow, or its three (M1, M5, M15), their grounds coloured as far as their mean goes. */
function signal(p, sign, s, x, slot) {
  const { line, reach, sign: y } = TOP, v = s?.v ?? null, k = Math.min(1.7, slot / 34), three = s?.p ?? null;
  const shaft = (at, w, q) => (q === null ? p.frame(at - w / 2, line - reach, w, 2 * reach, w / 2, K.blank, 1.9, DASH) : p.box(at - w / 2, line - reach, w, 2 * reach, w / 2, K.ghost));
  const lean = (at, w, q) => {
    if (q === null) return; const d = sideOf(q), n = Math.min(100, Math.abs(q)) / 100; if (d) { const least = 0.75 * w; grow(p, at, line, w, least + ((reach - least) * (100 * n - COUNTS)) / (100 - COUNTS), d); return; } // (at ten its head alone)
    const long = 5.5 + (reach - 4) * n; p.box(at - 0.34 * w, line - (q > 0 ? long : 5.5), 0.68 * w, 5.5 + long, 4, K.still); // (under ten: still, yet as far as it goes)
  };
  if (three) { const at = [-1, 0, 1].map((i) => x + 10.8 * i * k); const far = sideOf(v) ? 4 + ((reach - 4) * Math.abs(v)) / 100 : 0; at.forEach((a, i) => { shaft(a, 9 * k, three[i]); p.box(a - 4.5 * k, v > 0 ? line - far : line, 9 * k, far, 3, soft(v)); }); at.forEach((a, i) => lean(a, 10 * k, three[i])); }
  else { shaft(x, 18 * k, v); lean(x, 24 * k, v); }
  icon(p, sign, x, y, Math.min(27, slot - 5), v === null ? K.blank : sideOf(v) || three?.some((q) => sideOf(q)) ? K.ink : K.still);
}

/* ---------- the key level ---------- */

/** By the level's state: what price did at the wall. A ball that came back has its way drawn; a wall that gave way has a hole. */
export const STATES = Object.freeze(['FRESH', 'TESTED', 'APPROACH', 'TESTING', 'REJECT', 'SWEPT', 'BROKEN', 'RETEST']);
/** How far from the line the wall's far side is, by its distance in ATR: near 36, from 2.5 on 62. */
const wallAt = (L) => (L.st === 'TESTING' ? 22 : 36 + 26 * Math.min(1, (known(L.far) ? Math.abs(L.far) : 1.2) / 2.5));
/** Draws the wall and its target; gives back what goes over the line's ground: { way: the dots, ball }. */
function level(p, L, { x, w }) {
  const { y, h, line } = TOP, mid = x + (w - 3) / 2 + 1; p.box(x + 1, y + 4, w - 4, h - 8, 7, K.cell); target(p, mid, TOP.sign + 1, 14.5, L?.touch ?? null);
  let ball = mid; const done = (way = () => {}) => ({ way, ball: () => { p.disc(ball, line, 6.4, K.bg); p.disc(ball, line, 5, '#ffffff'); } }); if (!L) return done();
  const s = -L.side, k = Math.min(1.5, w / 102), to = tone(s), off = tone(-s), far = line - s * wallAt(L), near = far + s * 15, hole = ['SWEPT', 'BROKEN', 'RETEST'].includes(L.st) ? (L.st === 'BROKEN' ? mid : mid - 8 * k) : null; // (s +1: the wall is over price)
  const dots = (pts, color, n, r = 2.3) => { const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), all = seg.reduce((a, b) => a + b, 0); for (let j = 0; j < n; j++) { let t = (all * j) / (n - 1), i = 0; while (i < seg.length - 1 && t > seg[i]) t -= seg[i++]; const f = Math.min(1, t / seg[i]), [a, b] = pts[i], [e, g] = pts[i + 1]; p.faint(0.45 + (0.55 * j) / (n - 1), () => p.disc(a + f * (e - a), b + f * (g - b), r, color)); } };
  const X = (v) => mid + k * v, tip = (at, v, d) => side(p, at, v, 13, d);
  bricks(p, x + 5, Math.min(far, near), w - 13, hole, k, L.st === 'TESTED' ? near : null);
  if (L.st === 'FRESH') p.line(K.ink, 2.4, [[mid, near + s * 5], [mid, near + s * 11]], [[X(-14), near + s * 4], [X(-18), near + s * 9]], [[X(14), near + s * 4], [X(18), near + s * 9]]);
  if (L.st === 'TESTING') p.line(K.back, 3, ...[-1, 0, 1].map((i) => [[X(13 * i), far - s * (i ? 5 : 6)], [X(21 * i), far - s * (i ? 13 : 17)]]));
  const way = {
    APPROACH: () => { dots([[X(-22), line + s * 26], [mid, line + s * 8]], to, 4); tip(mid, line - s * 13, s); },
    REJECT: () => { dots([[X(-28), line + s * 24], [X(-4), near + s * 6]], K.still, 7); dots([[X(-4), near + s * 6], [ball - 3, line - s * 11]], off, 5, 2.7); tip(ball, line + s * 14, -s); },
    SWEPT: () => { dots([[X(-22), line + s * 18], [hole - 2, far - s * 9], [hole + 10, far - s * 9]], K.still, 9); dots([[hole + 10, far - s * 9], [ball - 1, line - s * 11]], off, 6, 2.9); tip(ball, line + s * 14, -s); },
    BROKEN: () => { dots([[mid, far - s * 8], [mid, line - s * 11]], off, 7, 2.7); tip(mid, line + s * 14, -s); },
    RETEST: () => { dots([[hole, far - s * 9], [hole, line + s * 24], [hole + 10, line + s * 31], [ball - 6, line + s * 31], [ball, line + s * 22], [ball, line + s * 10]], K.still, 13); tip(ball, line - s * 13, s); },
  }[L.st];
  if (L.st === 'REJECT') ball = X(22); else if (L.st === 'SWEPT' || L.st === 'RETEST') ball = X(20); return done(way);
}
/** The wall: two rows of bricks; hole: where it gave way; worn: the side on which it was touched. */
function bricks(p, x, y, w, hole, k, worn) {
  const h = 15, n = Math.max(5, Math.round(w / 18)), cut = K.cell; p.box(x, y, w, h, 2, K.ink); p.line(cut, 1.8, [[x, y + h / 2], [x + w, y + h / 2]], ...Array.from({ length: n - 1 }, (_, i) => [[x + (w * (i + 1)) / n, y], [x + (w * (i + 1)) / n, y + h / 2]]), ...Array.from({ length: n }, (_, i) => [[x + (w * (i + 0.5)) / n, y + h / 2], [x + (w * (i + 0.5)) / n, y + h]]));
  if (worn !== null) { p.disc(x + 0.3 * w, worn, 4.2, cut); p.disc(x + 0.66 * w, worn, 5.2, cut); }
  if (hole !== null) p.area(cut, [[hole - 11, y - 1], [hole - 6, y + 0.4 * h], [hole - 12, y + 0.7 * h], [hole - 8, y + h + 1], [hole + 9, y + h + 1], [hole + 12, y + 0.6 * h], [hole + 7, y + 0.3 * h], [hole + 11, y - 1]]);
}
/** How likely price touches the level: the ring round the target is that full; not known: dotted. */
function target(p, x, y, r, v) { const q = r - 2.5; if (v === null) p.ring(x, y, q, K.blank, 2.4, 1, DASH); else { p.ring(x, y, q, K.rim, 5); if (v > 0) p.ring(x, y, q, K.ink, 5, v / 100); } p.disc(x, y, 0.32 * r, v === null ? K.blank : K.ink); }

/* ---------- the table ---------- */

/** Not known: an empty dotted field. */
const empty = (p, b, r = 5) => { p.box(b.x, b.y, b.w, b.h, r, K.bg); p.frame(b.x + 0.4, b.y + 0.4, b.w - 0.8, b.h - 0.8, r, K.blank, 1.6, [3, 4]); };
const none = (p, b, gone = false) => { if (gone) { empty(p, b); return; } p.box(b.x, b.y, b.w, b.h, 5, K.cell); side(p, b.x + 16, b.y + b.h / 2, 15, 0); };
/** A side and how much (0 … 1): the colour goes that far; sure: bright; grey: it has a side, but not enough of one (hollow), or none (flat). */
function share(p, b, d, v, { sure = false, grey = false } = {}) {
  const cap = 32, far = cap + (b.w - cap) * Math.min(1, Math.max(0, v)), y = b.y + b.h / 2, color = tone(d);
  p.box(b.x, b.y, b.w, b.h, 5, sure ? deep(d) : K.cell); p.inside(b.x, b.y, b.w, b.h, 5, () => { p.box(b.x, b.y, far, b.h, 0, grey ? K.ghost : sure ? color : soft(d)); if (!sure && (!grey || v > 0)) p.box(b.x + far - 3, b.y, 3, b.h, 0, grey ? K.still : color); });
  side(p, b.x + 16, y, d ? 17 : 15, d, { hollow: grey, color: sure ? K.bg : color });
}
/** A break: the right edge is now, its sign stands as far from it as it is old. */
function broke(p, b, q) {
  const bos = q.kind === 'BOS', y = b.y + b.h / 2, end = b.x + b.w - 7, at = q.age === null ? b.x + b.w / 2 : Math.max(b.x + 12, end - 21 - ((b.w - 40) * Math.log(Math.max(1, q.age))) / Math.log(99));
  p.box(b.x, b.y, b.w, b.h, 5, bos ? soft(q.dir) : deep(q.dir)); if (q.whip) p.frame(b.x, b.y, b.w, b.h, 4.4, K.back, 2.2); else if (!bos) p.frame(b.x, b.y, b.w, b.h, 4.4, soft(q.dir), 1.8);
  if (q.age !== null) { const from = at + 13; if (q.whip) { const to = Math.max(end, from + 11), n = Math.max(2, Math.round((to - from) / 6)), st = (to - from) / n; p.line(K.back, 2.2, [[from, y], ...Array.from({ length: n }, (_, i) => [from + st * (i + 0.5), y + (i % 2 ? 3.6 : -3.6)]), [to, y]]); } else p.line(K.still, 2.2, [[from, y], [end, y]]); }
  side(p, at, y, 16.5, q.dir, { hollow: !bos, lw: 2.6 });
}
/** A pattern: its side and its own shape. */
function pattern(p, b, q, small) {
  const y = b.y + b.h / 2, w = small ? 40 : 47, x = b.x + Math.min(0.62 * b.w, 62), done = q.st === 'done', fail = q.st === 'fail', color = fail ? K.still : tone(q.dir);
  if (q.st === 'none') { p.box(b.x, b.y, b.w, b.h, 5, K.cell); const a = (-35 * q.dir * Math.PI) / 180, at = (v, e) => [x + v * Math.cos(a) - e * Math.sin(a), y + v * Math.sin(a) + e * Math.cos(a)]; p.line(K.still, 2.4, [at(-12, 0), at(12, 0)], [at(5.3, -5.8), at(12, 0), at(5.3, 5.8)]); return; }
  p.box(b.x, b.y, b.w, b.h, 5, fail ? K.cell : done ? soft(q.dir) : deep(q.dir)); if (q.st === 'ready') p.frame(b.x, b.y, b.w, b.h, 4.4, color, 2); if (q.st === 'form') p.frame(b.x, b.y, b.w, b.h, 4.4, soft(q.dir), 2, [4, 4]);
  side(p, b.x + 16, y, 16.5, q.dir, { hollow: !done && !fail, color, lw: 2.5 }); shape(p, q.code, q.dir, x, y, w, color, { dotted: q.st === 'form', lw: small ? 2.5 : 2.8 });
  if (fail) for (const [ink, lw] of [[K.cell, 7], [K.ink, 2.6]]) p.line(ink, lw, [[x - 0.45 * w, y + 0.34 * b.h], [x + 0.45 * w, y - 0.34 * b.h]]);
}
/** Amber teeth from above and below: the side in them is trapped. */
function teeth(p, b) {
  const from = b.x + 30, n = Math.floor((b.w - 34) / 7), at = from + (b.w - 34 - 7 * n) / 2; for (const [y, d] of [[b.y + b.h - 1.5, -6], [b.y + 1.5, 6]]) for (let i = 0; i < n; i++) p.area(K.back, [[at + 7 * i, y], [at + 7 * i + 3.5, y + d], [at + 7 * i + 7, y]]);
  p.frame(b.x, b.y, b.w, b.h, 4.4, K.back, 2.2);
}
const depth = (k) => (p, t, b) => { const q = t.trend[k]; if (q) share(p, b, q.side, q.p / 100, { sure: q.sure, grey: q.low }); else none(p, b, t.v === null); };
const leaning = (k) => (p, t, b) => { const v = t[k]; if (v === null) none(p, b, true); else share(p, b, Math.sign(v - 50), Math.abs(v - 50) / 50, { grey: Math.abs(v - 50) < COUNTS / 2 }); };
/** The rows by their names: each draws a timeframe's cell in the box b. */
const CELL = {
  micro: depth('micro'), middle: depth('middle'), line: leaning('line'), range: leaning('range'),
  main: (p, t, b) => {
    depth('main')(p, t, b); if (!t.soon) return;
    p.inside(b.x, b.y, b.w, b.h, 5, () => { const y = b.y + b.h; p.box(b.x, y - 7, b.w, 7, 0, K.bg); p.box(b.x, y - 4.5, b.w, 4.5, 0, K.rim); p.box(b.x, y - 4.5, (b.w * t.soon.p) / 100, 4.5, 0, tone(t.soon.side)); });
  },
  i: (p, t, b) => (t.I ? broke(p, b, t.I) : none(p, b, t.v === null)), e: (p, t, b) => (t.E ? broke(p, b, t.E) : none(p, b, t.v === null)),
  foot: (p, t, b) => { const q = t.foot; if (!q) { none(p, b, true); return; } share(p, b, q.side, (q.share - 50) / 50, { grey: !q.side }); if (q.stuck) teeth(p, b); },
  pat: (p, t, b) => (t.pattern ? pattern(p, b, t.pattern, false) : none(p, b, true)), also: (p, t, b) => (t.also ? pattern(p, b, t.also, true) : none(p, b, t.pattern === null)),
};
/** What counts in NOW, by its rows: [its name in lean.js, from, to, its sign's width]. */
const ALL = Object.freeze([['TREND', 'micro', 'main', 42], ['STRUCTURE', 'i', 'e', 28], ['LINE', 'line', 'line'], ['RANGE', 'range', 'range'], ['FOOTPRINT', 'foot', 'foot'], ['PATTERN', 'pat', 'also', 26]]);

function table(p, m, W) {
  const from = 42, all = Math.min(200, 0.105 * W), cw = (W - from - 3 - all) / m.times.length, w = cw - 4.5, X = (i) => from + i * cw, at = {}; let y = HEAD.y + HEAD.h + HEAD.gap; for (const [id, h, gap = 2] of ROWS) { at[id] = { y, h }; y += h + gap; }
  const end = at.also.y + at.also.h, five = m.times.findIndex((t) => t.id === 'M5'), own = [X(five) - 2.5, HEAD.y - 3, w + 5, end + 5 - HEAD.y]; if (five >= 0) p.box(...own, 8, K.rim);
  // the timeframes, each on its column's own side
  m.times.forEach((t, i) => {
    const d = sideOf(t.v), mid = X(i) + w / 2, cy = HEAD.y + HEAD.h / 2, v = Math.abs(t.v ?? 0), strong = d !== 0 && v >= 35, ink = strong ? K.bg : K.ink, f = Math.min(1, w / 90), chart = i === five;
    if (t.v === null) empty(p, { x: X(i), y: HEAD.y, w, h: HEAD.h }, 7); else p.box(X(i), HEAD.y, w, HEAD.h, 7, strong ? tone(d) : d ? soft(d) : K.ghost);
    clock(p, i, mid - (chart ? 27 : 23) * f, cy, 6.5 + 1.05 * i, ink); if (t.v !== null) side(p, mid + (chart ? 3 : 17) * f, cy, d ? 16 + 8 * Math.min(1, v / 50) : 18, d, { color: strong ? K.bg : tone(d) }); if (chart) icon(p, 'chart', mid + 29 * f, cy, 22, ink);
  });
  for (const [id] of ROWS) { icon(p, id, 19, at[id].y + at[id].h / 2, Math.min(28, at[id].h) - 1, K.ink, K.bg); m.times.forEach((t, i) => CELL[id](p, t, { x: X(i), w, ...at[id] })); }
  if (five >= 0) p.frame(...own, 8, K.frame, 2.4);
  // each of them over all timeframes: three clocks as one
  const x = W - all, mid = x + all / 2, cy = HEAD.y + HEAD.h / 2; p.box(x, HEAD.y, all, HEAD.h, 7, K.ghost); for (const [i, dx, r] of [[7, 15, 12], [3, -3, 9], [0, -17, 6.5]]) { p.disc(mid + dx, cy, r + 2.3, K.ghost); clock(p, i, mid + dx, cy, r); }
  for (const [id, a, b, s] of ALL) total(p, m.table[id] ?? null, { x, y: at[a].y, w: all, h: at[b].y + at[b].h - at[a].y }, s, id === 'PATTERN' ? m.patterns : null);
}
/** A signal over all timeframes: its side, and a bar as long as it leans; tally: on how many timeframes up and on how many down. */
function total(p, v, b, s, tally) {
  const d = sideOf(v), a = Math.min(100, Math.abs(v ?? 0)) / 100, edge = () => p.frame(b.x, b.y, b.w, b.h, 5.4, d ? tone(d) : K.rim, s ? 2 : 1.6); if (v === null) { empty(p, b); return; }
  if (!s) { share(p, b, d, a, { grey: !d }); edge(); return; }
  const y = b.y + b.h - (tally ? 27 : 14), w = b.w - 26; p.box(b.x, b.y, b.w, b.h, 6, deep(d)); edge(); side(p, b.x + b.w / 2, (b.y + y) / 2 + (tally ? 0 : 1), s, d); p.box(b.x + 13, y, w, 5, 2.5, K.bg); if (a) p.box(b.x + 13, y, 5 + (w - 5) * a, 5, 2.5, tone(d)); if (!tally) return;
  const n = tally.up + tally.down, step = Math.min(11, (b.w - 12) / Math.max(1, n)); for (let i = 0; i < n; i++) side(p, b.x + b.w / 2 + step * (i - (n - 1) / 2), b.y + b.h - 12, Math.min(8.5, 0.85 * step), i < tally.up ? 1 : -1);
}

/* ---------- the chart's top line ---------- */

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
