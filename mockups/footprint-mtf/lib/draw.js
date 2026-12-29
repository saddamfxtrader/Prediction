/*
 * Six ways to show the eight running candles (lib/engine.mjs) in the very room the Footprint's column has today: FOOT_SIZE.strip lines wide, FOOT_END lines high, from the candles' box's top on. A – E, and R, the recommended one.
 * Signature as the app's footColumn: (c, v, { area, line }, { text, measure }). u: a line's height.
 */
import { FOOT_SIZE as F, FOOT_END, FOOT_COLORS as K } from '/src/ui/footDraw.js';
const DARK = '#05070b', WHITE = '#ffffff', NAME = '#c3cbd9', SPLIT = '#ffb02e', INFO = '#5b9dff', L = 0.05, R = 0.86, big = ['H4', 'H2', 'H1', 'M30', 'M15', 'M5', 'M3', 'M1'];
const byName = (v) => big.map((id) => v.cells.find((x) => x.id === id)), side = (d) => (d > 0 ? K.buy : d < 0 ? K.sell : K.even);
/** A timeframe's colour: grey while its lead is nothing unusual for this timeframe at this age; else its side, the brighter the more unusual. */
const inkOf = (x) => (Math.abs(x.z) < 0.5 ? K.even : side(x.dir)), glow = (x) => (Math.abs(x.z) < 0.5 ? 0.26 : 0.24 + 0.56 * Math.min(1, Math.abs(x.z) / 1.7));
const fill = (c, color, a, x, y, w, h) => { const was = c.globalAlpha; c.globalAlpha = was * a; c.fillStyle = color; c.fillRect(x, y, w, h); c.globalAlpha = was; };
const tri = (c, x, y, s, d, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(x - s / 2, y + d * 0.42 * s); c.lineTo(x + s / 2, y + d * 0.42 * s); c.lineTo(x, y - d * 0.42 * s); c.closePath(); c.fill(); };
const frame = (c, x, y, w, h, line, color = WHITE) => { c.strokeStyle = color; c.lineWidth = Math.max(2, 0.03 * line); c.strokeRect(x, y, w, h); };
/** "72%" round the middle mx. */
function pct(c, T, n, mx, cy, size, color, maxW = Infinity, sign = true) { const s = 0.62 * size, str = String(n), nw = T.measure(c, str, size), sw = sign ? T.measure(c, '%', s) : 0, k = Math.min(1, maxW / (nw + sw)), x0 = mx - (k * (nw + sw)) / 2; T.text(c, str, x0, cy, k * size, color); if (sign) T.text(c, '%', x0 + k * nw, cy + 0.12 * k * size, k * s, color); }
/** The foot of the column, as today: the bar, ▲ and ▼ in %: here the mean of the layers that are there. */
function foot(c, v, y, u, T) { const x = F.x * u, w = F.wide * u, p = v.pct; fill(c, K.buy, 1, x, y, (w * p) / 100, F.bar * u); fill(c, K.sell, 1, x + (w * p) / 100, y, (w * (100 - p)) / 100, F.bar * u); [[1, p, K.buy], [-1, 100 - p, K.sell]].forEach(([d, n, ink], i) => { const cy = y + (F.bar + (i + 0.55) * F.total) * u; tri(c, x + 0.075 * u, cy, 0.15 * u, d, ink); pct(c, T, n, x + 0.43 * u, cy, 0.27 * u, ink, 0.5 * u); }); }
const box = ({ area, line: u }) => ({ u, x: L * u, w: (R - L) * u, y: area.y, end: area.y + FOOT_END * u, foot: area.y + (F.label + 8 * F.cell + F.gap) * u });
/** One row of a timeframe: its name and its leading side's share. */
function row(c, T, x, X, y, W, h, u, { size = 0.29, name = 0.185, sign = false, dim = 1 } = {}) { fill(c, inkOf(x), dim * glow(x), X, y, W, h); const cy = y + h / 2, nw = 0.4 * W; T.text(c, x.id, X + 0.04 * u, cy, Math.min(name * u, 0.62 * h), NAME, { maxW: nw - 0.05 * u }); pct(c, T, x.share, X + nw + (W - nw) / 2, cy, Math.min(size * u, 0.86 * h), WHITE, W - nw - 0.02 * u, sign); }

/** A: today's column as it is, but each of its eight cells is one timeframe. */
function A(c, v, at, T) { const { u, x, w, y } = box(at), h = F.cell * u; T.text(c, 'M1–H4', x + w / 2, y + 0.5 * F.label * u, 0.2 * u, INFO, { align: 'center', maxW: w });
  byName(v).forEach((m, i) => { const yy = y + F.label * u + i * h; row(c, T, m, x, yy + 1, w, h - 2, u); if (m.id === 'M5') frame(c, x, yy + 1, w, h - 2, u); }); foot(c, v, box(at).foot, u, T); }

/** B: one ladder of eight prices for all timeframes together; over it eight squares, H4 to M1. */
function B(c, v, at, T) { const { u, y } = box(at), p = v.price, x = F.x * u, w = F.wide * u, h = F.cell * u, y0 = y + F.label * u, top = Math.max(...p.all), poc = p.all.indexOf(top), s = w / 8;
  byName(v).forEach((m, i) => { fill(c, inkOf(m), 0.35 + 0.65 * Math.min(1, Math.abs(m.z) / 1.7), x + i * s + 0.5, y + 0.05 * u, s - 1.5, 0.18 * u); });
  for (let i = 0; i < 8; i++) { const yy = y0 + (7 - i) * h, all = p.all[i], d = all ? (2 * p.buy[i] - all) / all : 0; fill(c, Math.abs(d) < 0.1 ? K.even : side(d), all ? 0.2 + 0.52 * Math.sqrt(all / top) : 0.1, x, yy + 1, w, h - 2); if (all > 0.01 * top) pct(c, T, Math.round(50 + 50 * Math.abs(d)), x + w / 2, yy + h / 2, 0.32 * u, WHITE, 0.94 * w); }
  frame(c, x, y0 + (7 - poc) * h + 1, w, h - 2, u); const ay = y0 + 8 * h * Math.min(0.99, Math.max(0.01, (p.hi - p.c) / (p.hi - p.lo))), a = F.arrow * u; c.fillStyle = WHITE; c.beginPath(); c.moveTo(x + w + 0.02 * u, ay); c.lineTo(x + w + 0.02 * u + a, ay - 0.6 * a); c.lineTo(x + w + 0.02 * u + a, ay + 0.6 * a); c.closePath(); c.fill(); foot(c, v, box(at).foot, u, T); }

/** C: the whole table: a column for each timeframe (H4 left, M1 right, M5 wide), its eight prices upwards. */
function C(c, v, at, T) { const { u, x, w, y } = box(at), y0 = y + F.label * u, h = F.cell * u, unit = w / 9.4; head(c, v, x + w / 2, y + 0.14 * u, u); let at0 = x;
  for (const m of byName(v)) { const ww = m.id === 'M5' ? 2.4 * unit : unit, top = m.buy ? Math.max(...m.buy.map((b, i) => b + m.sell[i])) : 1; for (let i = 0; i < 8; i++) { const all = m.buy ? m.buy[i] + m.sell[i] : 0, d = all ? (m.buy[i] - m.sell[i]) / all : 0; fill(c, Math.abs(d) < 0.1 ? K.even : side(d), all ? 0.22 + 0.78 * Math.sqrt(all / top) : 0.08, at0 + 0.5, y0 + (7 - i) * h + 1, ww - 1, h - 2); }
    fill(c, WHITE, 1, at0 + 0.5, y0 + 8 * h * (1 - Math.min(0.99, Math.max(0.01, m.at))) - 1.5, ww - 1, 3); if (m.id === 'M5') frame(c, at0, y0, ww, 8 * h, u); at0 += ww; } foot(c, v, box(at).foot, u, T); }
/** A small answer in one line: the arrow and up to three bars. */
function head(c, v, mx, cy, u) { if (v.split) { tri(c, mx - 0.13 * u, cy, 0.22 * u, 1, SPLIT); tri(c, mx + 0.13 * u, cy, 0.22 * u, -1, SPLIT); return; } if (!v.level) { fill(c, K.even, 1, mx - 0.15 * u, cy - 0.03 * u, 0.3 * u, 0.06 * u); return; } tri(c, mx - 0.18 * u, cy, 0.24 * u, v.dir, side(v.dir)); for (let i = 0; i < 3; i++) fill(c, i < v.level ? side(v.dir) : K.even, i < v.level ? 1 : 0.3, mx + (0.02 + 0.13 * i) * u, cy - 0.1 * u, 0.08 * u, 0.2 * u); }

/** D: a meter from the middle: up to four cells up (buyers) or down (sellers); beside it the eight timeframes as small squares. */
function D(c, v, at, T) { const { u, x, y } = box(at), y0 = y + F.label * u, h = F.cell * u, w = 0.6 * u, s = Math.abs(v.S), n = v.fresh || v.split ? 0 : s >= 2 ? 4 : s >= 1.5 ? 3 : s >= 1 ? 2 : s >= 0.5 ? 1 : 0; head(c, v, x + 0.4 * u, y + 0.14 * u, u);
  for (let i = 0; i < 8; i++) { const up = i < 4, k = up ? 4 - i : i - 3, on = v.dir === (up ? 1 : -1) && k <= n, yy = y0 + i * h; fill(c, on ? side(v.dir) : K.even, on ? 0.55 + 0.15 * (k - 1) : 0.13, x, yy + 1, w, h - 2); if (on) tri(c, x + w / 2, yy + h / 2, 0.26 * u, v.dir, WHITE); }
  fill(c, v.split ? SPLIT : WHITE, 1, x, y0 + 4 * h - 1.5, w, 3); byName(v).forEach((m, i) => { fill(c, inkOf(m), 0.35 + 0.65 * Math.min(1, Math.abs(m.z) / 1.7), x + w + 0.05 * u, y0 + i * h + 2, 0.14 * u, h - 4); if (m.id === 'M5') frame(c, x + w + 0.05 * u, y0 + i * h + 2, 0.14 * u, h - 4, 0.7 * u); }); foot(c, v, box(at).foot, u, T); }

/** E: a tug of war: each timeframe's bar to the right (buyers) or to the left (sellers), as long as it is unusual. */
function E(c, v, at, T) { const { u, x, w, y } = box(at), y0 = y + F.label * u, h = F.cell * u, mx = x + w / 2; head(c, v, mx, y + 0.14 * u, u);
  byName(v).forEach((m, i) => { const yy = y0 + i * h, five = m.id === 'M5', len = Math.max(0.03, Math.min(1, Math.abs(m.z) / 2.2)) * (w / 2), d = m.dir || 1; fill(c, K.even, five ? 0.34 : 0.12, x, yy + 1, w, h - 2); fill(c, inkOf(m), 1, d > 0 ? mx : mx - len, yy + 3, len, h - 6); T.text(c, m.id, d > 0 ? mx - 0.05 * u : mx + 0.05 * u, yy + h / 2, 0.19 * u, five ? WHITE : NAME, { align: d > 0 ? 'right' : 'left', maxW: w / 2 - 0.05 * u }); });
  fill(c, WHITE, 0.9, mx - 1, y0, 2, 8 * h); foot(c, v, box(at).foot, u, T); }

/** R: the answer first, big; under it the eight timeframes, M5 the biggest. Timeframes that hold the very same trades stand as one block; while there is hardly anything but one such block (NEW) all are dim. An orange edge: that timeframe's leading side is stuck, as TRAPPED today. */
function Rr(c, v, at, T) { const { u, x, w, y } = box(at), ph = 0.84 * u, gap = 0.07 * u, X = x + 0.06 * u, W = w - 0.06 * u, small = 0.323 * u, five = 0.44 * u, ink = side(v.dir), r = 0.09 * u, mx = x + w / 2;
  const plate = (color, a, edge) => { const was = c.globalAlpha; c.beginPath(); c.roundRect(x + 0.02 * u, y + 0.04 * u, w - 0.04 * u, ph - 0.05 * u, r); if (a) { c.globalAlpha = was * a; c.fillStyle = color; c.fill(); c.globalAlpha = was; } if (edge) { c.strokeStyle = color; c.lineWidth = Math.max(2, 0.035 * u); c.stroke(); } };
  if (v.fresh) { plate(K.even, 0.14); c.setLineDash([0.08 * u, 0.06 * u]); plate(K.even, 0, true); c.setLineDash([]); T.text(c, 'NEW', mx, y + ph / 2, 0.27 * u, NAME, { align: 'center', maxW: 0.9 * w }); }
  else if (v.split) { plate(SPLIT, 0.2, true); tri(c, mx - 0.17 * u, y + ph / 2, 0.3 * u, Math.sign(v.big), side(Math.sign(v.big))); tri(c, mx + 0.17 * u, y + ph / 2, 0.3 * u, Math.sign(v.small), side(Math.sign(v.small))); }
  else if (!v.level) { plate(K.even, 0.2); fill(c, NAME, 1, mx - 0.2 * u, y + ph / 2 - 0.035 * u, 0.4 * u, 0.07 * u); }
  else { const full = v.level === 3; plate(ink, full ? 1 : v.level === 2 ? 0.42 : 0.14, !full); const on = full ? DARK : v.level === 2 ? WHITE : ink; tri(c, mx, y + 0.32 * u, 0.52 * u, v.dir, on); for (let i = 0; i < 3; i++) fill(c, on, i < v.level ? 1 : 0.28, mx + (i * 0.2 - 0.29) * u, y + 0.65 * u, 0.17 * u, 0.08 * u); }
  let yy = y + ph + gap; byName(v).forEach((m, i, all) => { const h = m.id === 'M5' ? five : small, next = all[i + 1], one = m.same && next; row(c, T, m, X, yy + 1, W, h - (one ? 0 : 1.5), u, { ...(m.id === 'M5' ? { size: 0.33, name: 0.215 } : { size: 0.27, name: 0.18 }), dim: v.fresh ? 0.42 : 1 }); if (m.stuck && !v.fresh && m.stuck === m.dir && Math.abs(m.z) >= 0.5) fill(c, K.stuck, 1, x, yy + 1, 0.045 * u, h - 2); if (m.id === 'M5') frame(c, X, yy + 1, W, h - 2, u); yy += h; });
  foot(c, v, box(at).foot, u, T); }
export const DESIGNS = { A, B, C, D, E, R: Rr };
