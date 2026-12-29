/*
 * Six ways to show ten engines in the room of the market score's three cards: from the status badge's right end to the time left, no higher and no lower than those cards (0.9 of the top line's letters).
 * More room comes only from the empty part on the left and from a smaller time left (CLOCK). A to E, and R, the recommended one.
 * Signature: (c, v, { x0, x1, y, ls }, kit). v: { lean: how far each is on its way to its own bar (−, down … +, up; 1: reached), on: −1, 0 or 1 }, or null: not known. kit: pipDraw.js's own drawing.
 * Nothing moves when a number changes: every engine has its own place for good.
 */
/** The time left's letters, in the top line's. */
export const CLOCK = 0.7;
/** The trap and what belongs to it, then the five that stand alone. */
export const TOP = ['TRAP', 'M15', 'EXIT', 'LADR', 'BOOK'], LOW = ['FUSE', 'GRND', 'FAIR', 'AREA', 'HIDE'], KEY = { LADR: 'LADDER', GRND: 'GRIND', AREA: 'VALUE' };
const ALL = [...TOP, ...LOW], PANEL = 'rgba(22,40,76,0.9)', EDGE = 'rgba(134,208,255,0.36)', WHITE = '#ffffff', QUIET = '#8f9ab0', DARK = '#05130d', H = 0.9, GAP = 0.28;
const get = (v, n) => (v ? { lean: v.lean[KEY[n] ?? n], on: v.on[KEY[n] ?? n] } : { lean: 0, on: 0, no: true });
const side = (d, K) => (d > 0 ? K.colors.bull : d < 0 ? K.colors.bear : QUIET), clamp = (x) => Math.max(-1, Math.min(1, x));
const room = ({ x0, x1, y, ls }) => { const l = x0 + GAP * ls, r = x1 - GAP * ls, h = H * ls; return { u: ls, l, r, w: r - l, h, t: y - h / 2, y }; };
function box(c, K, x, y, w, h, r, fill, edge, lw = 1) { K.roundRect(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); } }
function tri(c, x, y, s, d, color, hollow) { c.beginPath(); c.moveTo(x, y - 0.46 * d * s); c.lineTo(x + 0.52 * s, y + 0.42 * d * s); c.lineTo(x - 0.52 * s, y + 0.42 * d * s); c.closePath(); if (hollow) { c.strokeStyle = color; c.lineWidth = Math.max(1, 0.16 * s); c.stroke(); } else { c.fillStyle = color; c.fill(); } }
/** Letters with the capitals' own middle on y, as big as `size` or as `maxW` lets them be. */
function word(c, K, str, x, y, size, color, align = 'left', maxW = Infinity) { const s = Math.min(size, (maxW / K.measure(c, str, 100)) * 100); K.measure(c, str, s); c.textBaseline = 'middle'; const m = c.measureText('H'), d = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; K.text(c, str, x, y + d, s, color, { align }); return s; }
/** The biggest letters all ten names fit in w with. */
const one = (c, K, w, most, names = ALL) => Math.min(most, ...names.map((n) => (w / K.measure(c, n, 100)) * 100));
/** A rail with a mark at its middle, filled to the right (up) or the left (down) as far as the lean. */
function rail(c, K, x, y, w, h, e, lit) { c.fillStyle = lit ? 'rgba(5,7,11,0.35)' : 'rgba(255,255,255,0.13)'; c.fillRect(x, y, w, h); const d = clamp(e.lean), m = x + w / 2; if (d) { c.fillStyle = lit ? WHITE : K.alpha(side(d, K), 0.95); c.fillRect(d > 0 ? m : m + (d * w) / 2, y, (Math.abs(d) * w) / 2, h); } c.fillStyle = lit ? WHITE : '#c9d2e2'; c.fillRect(m - 0.6, y - 1, 1.2, h + 2); }
const grid = (G, cols, gap) => (i, j) => { const w = (G.w - gap * (cols - 1)) / cols, h = (G.h - gap) / 2; return { x: G.l + i * (w + gap), y: G.t + j * (h + gap), w, h }; };

/** A: ten small cards in two rows: a name and an arrow; lit in its side's colour when the engine speaks. */
function A(c, v, at, K) { const G = room(at), u = G.u, cell = grid(G, 5, 0.05 * u), w0 = cell(0, 0).w, s = one(c, K, w0 - 0.5 * u, 0.35 * u);
  [TOP, LOW].forEach((row, j) => row.forEach((n, i) => { const b = cell(i, j), e = get(v, n), col = side(e.on, K), m = b.y + b.h / 2;
    box(c, K, b.x, b.y, b.w, b.h, 0.1 * u, e.on ? col : PANEL, e.on ? null : 'rgba(134,208,255,0.2)');
    word(c, K, n, b.x + 0.09 * u, m, s, e.on ? DARK : QUIET); if (e.on) tri(c, b.x + b.w - 0.2 * u, m, 0.22 * u, e.on, DARK); else { c.fillStyle = K.alpha(QUIET, 0.6); c.fillRect(b.x + b.w - 0.29 * u, m - 1, 0.18 * u, 2); } })); }

/** B: ten bars side by side round one middle line, up or down as far as each leans; its name under it. */
function B(c, v, at, K) { const G = room(at), u = G.u, w = G.w / 10, foot = 0.27 * u, hh = (G.h - foot - 0.06 * u) / 2, m = G.t + 0.03 * u + hh, s = one(c, K, w - 0.07 * u, 0.3 * u);
  box(c, K, G.l, G.t, G.w, G.h, 0.14 * u, PANEL, EDGE);
  ALL.forEach((n, i) => { const e = get(v, n), x = G.l + i * w, d = clamp(e.lean), col = side(d, K), bw = 0.52 * w; if (e.on) { c.fillStyle = K.alpha(col, 0.34); c.fillRect(x + 1, G.t + 1, w - 2, G.h - 2); }
    c.fillStyle = e.on ? col : K.alpha(d ? col : QUIET, 0.55); c.fillRect(x + (w - bw) / 2, d > 0 ? m - d * hh : m, bw, Math.max(1, Math.abs(d) * hh)); word(c, K, n, x + w / 2, G.t + G.h - foot / 2 - 0.01 * u, s, e.on ? WHITE : QUIET, 'center'); if (i === 5) { c.fillStyle = EDGE; c.fillRect(x - 0.5, G.t + 0.08 * u, 1, G.h - 0.16 * u); } });
  c.fillStyle = 'rgba(201,210,226,0.55)'; c.fillRect(G.l + 0.05 * u, m - 0.6, G.w - 0.1 * u, 1.2); }

/** C: ten arrows in a row: the bigger the nearer; full when the engine speaks, hollow before; its name under it. */
function C(c, v, at, K) { const G = room(at), u = G.u, w = G.w / 10, foot = 0.29 * u, s = one(c, K, w - 0.06 * u, 0.31 * u), m = G.t + (G.h - foot) / 2;
  ALL.forEach((n, i) => { const e = get(v, n), x = G.l + (i + 0.5) * w, d = Math.sign(e.lean), k = Math.min(1, Math.abs(e.lean)); const z = Math.min(u, 1.6 * w); if (e.on) tri(c, x, m, 0.54 * z, e.on, side(e.on, K)); else if (k > 0.25) tri(c, x, m, (0.2 + 0.24 * k) * z, d, K.alpha(side(d, K), 0.8), true); else { c.fillStyle = K.alpha(QUIET, 0.8); c.beginPath(); c.arc(x, m, 0.055 * u, 0, 7); c.fill(); }
    word(c, K, n, x, G.t + G.h - foot / 2, s, e.on ? WHITE : QUIET, 'center'); if (i === 5) { c.fillStyle = 'rgba(201,210,226,0.4)'; c.fillRect(x - w / 2 - 0.5, G.t + 0.06 * u, 1, G.h - 0.12 * u); } }); }

/** D: the trap is big, its four helpers are lamps under it; the other five are small cards beside it. */
function D(c, v, at, K) { const G = room(at), u = G.u, wb = 0.47 * G.w, e = get(v, 'TRAP'), col = side(e.on, K), g = 0.05 * u, top = 0.52 * G.h, h2 = (G.h - g) / 2;
  box(c, K, G.l, G.t, wb, G.h, 0.14 * u, e.on ? K.alpha(col, 0.32) : PANEL, e.on ? col : EDGE, e.on ? 1.6 : 1); word(c, K, 'TRAP', G.l + 0.13 * u, G.t + top / 2 + 0.02 * u, 0.46 * u, e.on ? WHITE : QUIET, 'left', 0.55 * wb); const tx = G.l + wb - 0.36 * u;
  if (e.on) tri(c, tx, G.t + top / 2 + 0.02 * u, 0.4 * u, e.on, col); else rail(c, K, G.l + 0.62 * wb, G.t + top / 2 - 0.02 * u, 0.32 * wb, 0.09 * u, e);
  const lw = (wb - 0.16 * u) / 4, ls = one(c, K, lw - 0.12 * u, 0.27 * u, TOP); TOP.slice(1).forEach((n, i) => { const q = get(v, n), x = G.l + 0.08 * u + i * lw, y = G.t + top + 0.02 * u, h = G.h - top - 0.09 * u; if (q.on) box(c, K, x + 1, y, lw - 2, h, 0.07 * u, side(q.on, K)); word(c, K, n, x + lw / 2, y + h / 2, ls, q.on ? DARK : QUIET, 'center'); });
  const l = G.l + wb + 0.09 * u, w = G.r - l, cols = [3, 2], s = one(c, K, (w - 2 * g) / 3 - 0.36 * u, 0.32 * u, LOW); let k = 0;
  cols.forEach((n, j) => { for (let i = 0; i < n; i++) { const cw = (w - g * (n - 1)) / n, x = l + i * (cw + g), y = G.t + j * (h2 + g), q = get(v, LOW[k++]), m = y + h2 / 2, a = side(q.on, K); box(c, K, x, y, cw, h2, 0.1 * u, q.on ? a : PANEL, q.on ? null : 'rgba(134,208,255,0.2)'); word(c, K, LOW[k - 1], x + 0.08 * u, m, s, q.on ? DARK : QUIET); if (q.on) tri(c, x + cw - 0.17 * u, m, 0.2 * u, q.on, DARK); } }); }

/** E: letters alone, as big as the room lets them be: no boxes; coloured with an arrow when the engine speaks. */
function E(c, v, at, K) { const G = room(at), u = G.u, w = G.w / 5, s = one(c, K, w - 0.36 * u, 0.46 * u); [TOP, LOW].forEach((row, j) => row.forEach((n, i) => { const e = get(v, n), x = G.l + i * w, m = G.t + (j + 0.5) * (G.h / 2), col = side(e.on, K); if (e.on) tri(c, x + 0.13 * u, m, 0.25 * u, e.on, col); else { c.fillStyle = K.alpha(QUIET, 0.55); c.beginPath(); c.arc(x + 0.13 * u, m, 0.045 * u, 0, 7); c.fill(); } word(c, K, n, x + 0.3 * u, m, s, e.on ? col : K.alpha(QUIET, 0.85)); })); }

/** How many of the ten say one side, less those that say the other. */
export const net = (v) => (v ? Object.values(v.on).reduce((a, b) => a + b, 0) : 0);
/** R: the answer first (which side more of them say, and how many; lit from four on), then the ten: a name, and under it how near it is to speaking. */
function R(c, v, at, K) { const G = room(at), u = G.u, wa = 0.98 * u, n = net(v), k = Math.abs(n), d = Math.sign(n), strong = k >= 4, col = side(d, K), y = G.y;
  box(c, K, G.l, G.t, wa, G.h, 0.14 * u, strong ? col : PANEL, strong ? null : d ? K.alpha(col, 0.8) : EDGE, 1.3); const ink = strong ? DARK : d ? col : QUIET;
  if (!v) word(c, K, '--', G.l + wa / 2, y, 0.5 * u, QUIET, 'center'); else if (!d) { c.fillStyle = QUIET; c.fillRect(G.l + 0.3 * u, y - 0.045 * u, wa - 0.6 * u, 0.09 * u); } else { tri(c, G.l + 0.29 * u, y, 0.36 * u, d, ink); word(c, K, String(k), G.l + 0.71 * u, y, 0.6 * u, ink, 'center'); }
  const H2 = { ...G, l: G.l + wa + 0.07 * u, w: G.w - wa - 0.07 * u }, cell = grid(H2, 5, 0.045 * u), w0 = cell(0, 0).w, s = one(c, K, w0 - 0.14 * u, 0.335 * u);
  [TOP, LOW].forEach((row, j) => row.forEach((name, i) => { const b = cell(i, j), e = get(v, name), q = side(e.on, K), rh = 0.055 * u; box(c, K, b.x, b.y, b.w, b.h, 0.08 * u, e.on ? q : PANEL, null);
    word(c, K, name, b.x + b.w / 2, b.y + (b.h - rh - 0.035 * u) / 2, s, e.on ? DARK : '#b9c3d6', 'center'); if (e.on) { const x = b.x + b.w / 2; c.fillStyle = DARK; c.fillRect(e.on > 0 ? x : b.x + 0.07 * u, b.y + b.h - rh - 0.035 * u, b.w / 2 - 0.07 * u, rh); } else rail(c, K, b.x + 0.07 * u, b.y + b.h - rh - 0.035 * u, b.w - 0.14 * u, rh, e); })); }
export const DESIGNS = { A, B, C, D, E, R };
