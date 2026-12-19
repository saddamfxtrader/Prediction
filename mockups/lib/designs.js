/*
 * MOCKUPS ONLY (nothing here is used by the app). Four designs of the floating window's lowest line
 * (the E / I CHoCH & BOS line), drawn on a 2D canvas with the same colours, the same font and the
 * same size unit as src/ui/pipDraw.js: s = 0.72 × the line's height (the size of the old marks).
 *
 * Every design gets the same input:
 *   rows  smcOf(byTf)  → [I, E], each { key, cells: [M1, M5, M15], pill }, a cell { tf, dir, state, whipsaw }
 *   raw   byTf         → raw[tf][level] = { bos, choch, bosT, chochT, run, chochAge, bosAge, chochExt, bosExt, flip, next }
 *                         (null when that timeframe is unknown)
 * and paints into `box` = { x, y, w, h } (the line's box, pipLayout's `smc`).
 *
 * Nothing is wider than the old line at the same size (the old one is 11.85 s wide with no ~ and up
 * to 14.8 s with five): the letters and the timeframe numbers are gone and their room is what the new
 * marks use. All four are fixed in width (a ~ or a number never moves anything). Like the old line the
 * whole thing shrinks together when the box is narrower.
 */
import { COLORS } from '../../src/ui/pipDraw.js';

export const DESIGN_IDS = ['A', 'B', 'C', 'D'];

const FONT = (px) => `800 ${Math.max(1, px).toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const side = (d) => COLORS[d > 0 ? 'bull' : d < 0 ? 'bear' : 'na'];
const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const DIM = COLORS.na; // "old / not the current state": the grey the chart gives an old BOS
const AMBER = COLORS.poc; // the whipsaw's amber, and "close to flipping"
const CARD = 'rgba(255,255,255,0.055)';

function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** Same triangle as pipDraw's mark(): a path, 0.78 × 0.62 of `size`; solid, or an outline (hollow). */
function tri(c, cx, cy, size, up, hollow, color) {
  const lw = Math.max(1.5, 0.09 * size), inset = hollow ? lw / 2 : 0;
  const hw = (0.78 * size) / 2 - inset * 1.3, hh = (0.62 * size) / 2 - inset;
  c.beginPath();
  if (up) { c.moveTo(cx, cy - hh); c.lineTo(cx + hw, cy + hh); c.lineTo(cx - hw, cy + hh); } else { c.moveTo(cx, cy + hh); c.lineTo(cx + hw, cy - hh); c.lineTo(cx - hw, cy - hh); }
  c.closePath();
  if (hollow) { c.strokeStyle = color; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); } else { c.fillStyle = color; c.fill(); }
}
/** The amber ~ (a whipsaw) drawn inside a hollow mark of size `size` centred on (cx, cy), nearer its wide side (where the room is). */
function whip(c, cx, cy, size, up) {
  num(c, '~', cx, cy + (up ? 0.085 : -0.085) * size, 0.5 * size, AMBER);
}
/** The grey "no break yet / no data" dash (the old line's). */
function dash(c, cx, cy, size, color = COLORS.na) {
  const w = 0.5 * size, h = Math.max(1.5, 0.11 * size);
  c.fillStyle = color; c.fillRect(cx - w / 2, cy - h / 2, w, h);
}
function num(c, str, cx, cy, size, color) {
  c.font = FONT(size); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, cx, cy);
}
/** A candle count: 0–99, "99+" beyond (smaller, so it keeps its room). */
function age(c, n, cx, cy, s, color) {
  if (!Number.isFinite(n)) return;
  if (n > 99) num(c, '99+', cx, cy, 0.42 * s, color); else num(c, String(Math.round(n)), cx, cy, 0.46 * s, color);
}

/** The line of a half's mark: a lit (current) mark is big, a dim one small and grey: size says it too, not only colour. */
const LIT = 0.9, SMALL = 0.62;

// ---------- what each half of a card says ----------

/** { dir, age, ext } of the cell's latest CHoCH / BOS, or null when there is none (yet) / unknown; `active`: the half that is the current state. */
function halves(cell, x) {
  if (!x || cell.state === 'na') return { choch: null, bos: null, active: null };
  const choch = x.choch ? { dir: x.choch, age: x.chochAge, ext: x.chochExt } : null;
  const bos = x.bos ? { dir: x.bos, age: x.bosAge, ext: x.bosExt } : null;
  return { choch, bos, active: cell.state === 'bos' ? 'bos' : cell.state === 'choch' ? 'choch' : null };
}

// ---------- layout engine: items of a width (in s), pills behind runs of items, shrunk to fit ----------
function layout(c, box, items, pills = [], blocks = []) {
  const s0 = 0.72 * box.h, edge = pills.length ? 0.12 : 0;
  const total = items.reduce((a, it) => a + it.w, 0) + 2 * edge;
  const k = Math.min(1, box.w / (total * s0)), s = s0 * k, y = box.y + box.h / 2;
  let x = box.x + (box.w - total * s) / 2 + edge * s;
  const at = items.map((it) => { const x0 = x; x += it.w * s; return x0; });
  items.forEach((it, i) => { if (it.bg) { rr(c, at[i] - 0.02 * s, box.y + 0.09 * box.h, it.w * s + 0.04 * s, 0.82 * box.h, 0.2 * box.h); c.fillStyle = CARD; c.fill(); } });
  items.forEach((it, i) => { if (it.divider) { const gx = at[i] + (it.w * s) / 2; c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(gx - 0.02 * s, box.y + 0.2 * box.h, 0.04 * s, 0.6 * box.h); } });
  for (const b of blocks) { rr(c, at[b.from] - 0.04 * s, box.y + 0.09 * box.h, at[b.to] + items[b.to].w * s - at[b.from] + 0.08 * s, 0.82 * box.h, 0.2 * box.h); c.fillStyle = CARD; c.fill(); }
  for (const p of pills) {
    const pad = 0.12 * s, x0 = at[p.from] - pad, x1 = at[p.to] + items[p.to].w * s + pad;
    rr(c, x0, box.y + 0.07 * box.h, x1 - x0, 0.86 * box.h, 0.22 * box.h); c.fillStyle = alpha(side(p.dir), p.a); c.fill();
  }
  items.forEach((it, i) => it.draw && it.draw(c, at[i], y, s));
  return { s, k, width: total * s, x0: box.x + (box.w - total * s) / 2, widthInS: total, at, cy: y };
}
const pillA = (r) => (r.pill ? { dir: r.pill.dir, a: (r.pill.from === 0 ? [0.15, 0.32] : [0.09, 0.2])[r.pill.sure ? 1 : 0] } : null);
const space = (w) => ({ w });
const lvl = (ri) => (ri ? 'external' : 'internal');

/** Items of the card layouts: a card per cell, I then a gap then E. */
function cards(rows, raw, card, { gapIn = 0.2, gapGroup = 0.6 } = {}) {
  const items = [], pills = [];
  rows.forEach((r, ri) => {
    if (ri) items.push({ w: gapGroup, divider: true });
    const first = items.length;
    r.cells.forEach((cell, i) => { if (i) items.push(space(gapIn)); items.push(card(cell, raw?.[cell.tf]?.[lvl(ri)], ri)); });
    const p = pillA(r);
    if (p) { const idx = [first, first + 2, first + 4]; pills.push({ from: idx[r.pill.from], to: idx[r.pill.to], dir: p.dir, a: p.a }); }
  });
  return { items, pills };
}

/** Draws a card's two halves with `half(kind, hollow, cx, v, on)`. */
function twin(HW) {
  return (c2, x0, y, s, h, half) => [['choch', true], ['bos', false]].forEach(([kind, hollow], i) => half(kind, hollow, x0 + (i + 0.5) * HW * s, h[kind], h.active === kind));
}

// =====================================================================================
// A · TIME CARDS. Per cell a card of two halves: CHoCH (hollow) | BOS (filled). Above each mark, how
//   many candles ago that break was made. The current half is big and lit, the other small and grey.
// =====================================================================================
function designA(c, rows, raw, box) {
  const HW = 0.84, draw2 = twin(HW);
  const card = (cell, x) => ({
    w: 2 * HW, bg: true,
    draw(c2, x0, y, s) {
      const h = halves(cell, x);
      draw2(c2, x0, y, s, h, (kind, hollow, cx, v, on) => {
        if (!v) { dash(c2, cx, y + 0.16 * s, s * 0.92); return; }
        tri(c2, cx, y + 0.18 * s, (on ? LIT : SMALL) * s, v.dir > 0, hollow, on ? side(v.dir) : DIM);
        age(c2, v.age, cx, y - 0.36 * s, s, on ? COLORS.text : COLORS.na);
        if (kind === 'choch' && cell.whipsaw && on) whip(c2, cx, y + 0.18 * s, LIT * s, v.dir > 0);
      });
    },
  });
  const { items, pills } = cards(rows, raw, card);
  return layout(c, box, items, pills);
}

// =====================================================================================
// B · HOLD GAUGES. Per cell a card of two halves: CHoCH (hollow) | BOS (filled). Under each mark a
//   small bar: where price is now against the level that break crossed (ATR): long solid = more than
//   0.5 ATR beyond it (it holds), short = at it, two amber dashes = back inside it. No digits.
// =====================================================================================
function holdBar(c, cx, cy, s, ext, on, color) {
  if (ext == null) return;
  const w = 0.8 * s, h = 0.16 * s, x0 = cx - w / 2, col = on ? color : DIM;
  c.fillStyle = 'rgba(255,255,255,0.16)'; rr(c, x0, cy - h / 2, w, h, h / 2); c.fill(); // the track
  if (ext >= 0.5) { c.fillStyle = col; rr(c, x0, cy - h / 2, w, h, h / 2); c.fill(); } // beyond the level: it holds
  else if (ext >= 0) { c.fillStyle = col; rr(c, x0, cy - h / 2, 0.42 * w, h, h / 2); c.fill(); } // at the level
  else { // back inside: two amber dashes (grey when it is not the current half)
    c.fillStyle = on ? AMBER : DIM;
    for (const f of [0, 0.56]) { rr(c, x0 + f * w, cy - h / 2, 0.3 * w, h, h / 2); c.fill(); }
  }
}
function designB(c, rows, raw, box) {
  const HW = 0.84, draw2 = twin(HW);
  const card = (cell, x) => ({
    w: 2 * HW, bg: true,
    draw(c2, x0, y, s) {
      const h = halves(cell, x);
      draw2(c2, x0, y, s, h, (kind, hollow, cx, v, on) => {
        if (!v) { dash(c2, cx, y, s * 0.92); return; }
        tri(c2, cx, y - 0.14 * s, (on ? LIT : SMALL) * s, v.dir > 0, hollow, on ? side(v.dir) : DIM);
        holdBar(c2, cx, y + 0.44 * s, s, v.ext, on, side(v.dir));
        if (kind === 'choch' && cell.whipsaw && on) whip(c2, cx, y - 0.14 * s, LIT * s, v.dir > 0);
      });
    },
  });
  const { items, pills } = cards(rows, raw, card);
  return layout(c, box, items, pills);
}

// =====================================================================================
// C · TRIGGER DISTANCE, grouped BY KIND. Four blocks: I·CHoCH [M1 M5 M15] · I·BOS [M1 M5 M15] ·
//   E·CHoCH [M1 M5 M15] · E·BOS [M1 M5 M15]: the three timeframes of one kind side by side. A slot =
//   the mark + a bar that grows as price nears the next break of that kind: CHoCH: the swing against
//   the trend (the flip); BOS: the move's own extreme. Full = within 0.5 ATR (E: 1 ATR); empty = farther than 4 ATR (E: 8): E's swings are about twice I's.
// =====================================================================================
function nearBar(c, cx, cy, s, d, color, ri) {
  const w = 0.72 * s, h = 0.13 * s, cap = ri ? 8 : 4;
  c.fillStyle = 'rgba(255,255,255,0.13)'; rr(c, cx - w / 2, cy - h / 2, w, h, h / 2); c.fill();
  if (d == null) return;
  const f = Math.max(0.1, 1 - Math.min(cap, d) / cap);
  c.fillStyle = d <= cap / 8 ? AMBER : color; rr(c, cx - w / 2, cy - h / 2, w * f, h, h / 2); c.fill();
}
function designC(c, rows, raw, box) {
  const SW = 0.8;
  const slot = (cell, x, kind, ri) => ({
    w: SW,
    draw(c2, x0, y, s) {
      const cx = x0 + (SW * s) / 2, h = halves(cell, x), v = h[kind], on = h.active === kind;
      if (!v) { dash(c2, cx, y, s * 0.92); return; }
      tri(c2, cx, y - 0.14 * s, (on ? LIT : SMALL) * s, v.dir > 0, kind === 'choch', on ? side(v.dir) : DIM);
      const trend = h.choch?.dir ?? h.bos?.dir ?? 0, d = x?.[kind === 'choch' ? 'flip' : 'next'];
      nearBar(c2, cx, y + 0.44 * s, s, d ?? null, kind === 'choch' ? side(-trend) : side(trend), ri);
      if (d == null) num(c2, '–', cx, y + 0.44 * s, 0.4 * s, COLORS.na);
      if (kind === 'choch' && cell.whipsaw && on) whip(c2, cx, y - 0.14 * s, LIT * s, v.dir > 0);
    },
  });
  const items = [], pills = [], blocks = [];
  rows.forEach((r, ri) => {
    if (ri) items.push({ w: 0.6, divider: true });
    const base = items.length;
    ['choch', 'bos'].forEach((kind, ki) => {
      if (ki) items.push(space(0.3));
      const from = items.length;
      r.cells.forEach((cell) => items.push(slot(cell, raw?.[cell.tf]?.[lvl(ri)], kind, ri)));
      blocks.push({ from, to: items.length - 1 });
    });
    const p = pillA(r);
    if (p) [0, 1].forEach((ki) => { const f = base + ki * 4; pills.push({ from: f + r.pill.from, to: f + r.pill.to, dir: p.dir, a: p.a }); });
  });
  return layout(c, box, items, pills, blocks);
}

// =====================================================================================
// D · RECOMMENDED: "STATE CARDS". Per cell a card of two halves: CHoCH (hollow) | BOS (filled). The half
//   that is the current state is big and lit, and carries how many candles ago it broke; the other half
//   is a small grey reminder with no number. Under the card, one "health bar": how far price is from the
//   swing whose break would be the next CHoCH (short = close to flipping, amber within 0.5 ATR; E's bar
//   is scaled twice as long as I's, 8 ATR against 4, since E's swings are about twice as big).
// =====================================================================================
function designD(c, rows, raw, box) {
  const HW = 0.84, draw2 = twin(HW);
  const card = (cell, x, ri) => ({
    w: 2 * HW, bg: true,
    draw(c2, x0, y, s) {
      const h = halves(cell, x);
      draw2(c2, x0, y, s, h, (kind, hollow, cx, v, on) => {
        if (!v) { dash(c2, cx, y + 0.04 * s, s * 0.92); return; }
        tri(c2, cx, y + (on ? 0.1 : 0.14) * s, (on ? LIT : SMALL) * s, v.dir > 0, hollow, on ? side(v.dir) : DIM);
        if (on) age(c2, v.age, cx, y - 0.4 * s, s, COLORS.text);
        if (kind === 'choch' && cell.whipsaw && on) whip(c2, cx, y + 0.1 * s, LIT * s, v.dir > 0);
      });
      if (x && cell.state !== 'na' && x.flip != null) {
        const dir = h.choch?.dir ?? h.bos?.dir ?? 0, w = 1.5 * s, cap = ri ? 8 : 4, f = Math.max(0.1, Math.min(1, x.flip / cap)), near = x.flip <= cap / 8;
        c2.fillStyle = 'rgba(255,255,255,0.13)'; rr(c2, x0 + (2 * HW * s - w) / 2, y + 0.52 * s, w, 0.13 * s, 0.065 * s); c2.fill();
        c2.fillStyle = near ? AMBER : side(dir); rr(c2, x0 + (2 * HW * s - w) / 2, y + 0.52 * s, w * f, 0.13 * s, 0.065 * s); c2.fill();
      }
    },
  });
  const { items, pills } = cards(rows, raw, card);
  return layout(c, box, items, pills);
}

export const DESIGNS = { A: designA, B: designB, C: designC, D: designD };

/** Clears the line's box and paints design `id` into it. Returns { width, widthInS, k, s }. */
export function drawDesign(c, id, rows, raw, box) {
  c.save();
  c.fillStyle = COLORS.bg; c.fillRect(box.x - 2, box.y - 2, box.w + 4, box.h + 4);
  const r = DESIGNS[id](c, rows, raw, box);
  c.restore();
  return r;
}
