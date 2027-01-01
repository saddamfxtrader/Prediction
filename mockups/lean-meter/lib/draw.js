/* The six designs of the Lean Meter. Only canvas calls. Each: (c, M, box) with M: leanMeter's (lean.js), box: { x, y, w, h } the room under the chart. Up is green ▲, down is red ▼, and shape or place says it too. */
import { GROUPS, COUNTS } from './lean.js';

export const INK = Object.freeze({ up: '#22c58b', down: '#ff5367', still: '#6f7b91', plate: '#10151f', cell: '#1a2130', rim: '#2b3547', text: '#ffffff', name: '#c3cbd9', soft: '#8a96ab', back: '#ffb02e', dark: '#05070b' });
const F = (s) => `800 ${Math.max(1, s).toFixed(1)}px Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
export const ink = (v) => (v === null || Math.abs(v) < COUNTS ? INK.still : v > 0 ? INK.up : INK.down);
const fade = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const rect = (c, x, y, w, h, r, fill, edge = null, lw = 2) => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.lineWidth = lw; c.strokeStyle = edge; c.stroke(); } };
function say(c, s, x, y, size, color, { align = 'left', maxW = Infinity } = {}) {
  c.font = F(size); let w = c.measureText(s).width; if (w > maxW) { size *= maxW / w; c.font = F(size); w = maxW; }
  c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = color; c.fillText(s, x, y + 0.36 * size); return w;
}
const wide = (c, s, size) => { c.font = F(size); return c.measureText(s).width; };
function arrow(c, x, y, s, d, color, hollow = false) {
  if (!d) { c.fillStyle = color; c.fillRect(x - s / 2, y - 0.09 * s, s, 0.18 * s); return; }
  c.beginPath(); c.moveTo(x - s / 2, y + d * 0.4 * s); c.lineTo(x + s / 2, y + d * 0.4 * s); c.lineTo(x, y - d * 0.42 * s); c.closePath();
  if (hollow) { c.lineWidth = 0.13 * s; c.lineJoin = 'round'; c.strokeStyle = color; c.stroke(); } else { c.fillStyle = color; c.fill(); }
}
/** The largest size (at most `size`) at which every one of the words fits in w. */
const fit = (c, list, size, w) => Math.min(size, ...list.map((t) => (size * w) / wide(c, t, size)));
const IDS = GROUPS.flatMap((g) => g.of);
const sideOf = (v) => (v === null || Math.abs(v) < COUNTS ? 0 : Math.sign(v)), num = (v) => (v === null ? '--' : String(Math.abs(v)));
const sig = (M, id) => M.all.find((s) => s.id === id);

/** A: twenty lines, a bar to the left (down) or to the right (up) of its middle. */
function A(c, M, { x, y, w, h }) {
  const n = w > 1.6 * h ? 5 : 2, rows = Math.ceil(5 / n), g = 0.012 * w, cw = (w - (n - 1) * g) / n, ch = (h - (rows - 1) * g) / rows;
  GROUPS.forEach((G, i) => {
    const X = x + (i % n) * (cw + g), Y = y + Math.floor(i / n) * (ch + g), q = M.groups[G.id], head = 0.2 * ch, rh = (ch - head) / 4;
    rect(c, X, Y, cw, ch, 0.05 * h, INK.plate, INK.rim);
    say(c, G.id, X + 0.06 * cw, Y + 0.55 * head, 0.6 * head, G.id === 'RETURN' ? INK.back : INK.name); arrow(c, X + 0.9 * cw, Y + 0.55 * head, 0.55 * head, q.side, ink(q.side ? q.v : 0));
    G.of.forEach((id, k) => {
      const s = sig(M, id), cy = Y + head + (k + 0.45) * rh, x0 = X + 0.44 * cw, x1 = X + 0.95 * cw, f = fit(c, IDS, 0.5 * rh, 0.34 * cw), mid = (x0 + x1) / 2, H = (x1 - x0) / 2;
      say(c, id, X + 0.06 * cw, cy, f, s.v === null ? INK.still : sideOf(s.v) ? INK.text : INK.soft);
      rect(c, x0, cy - 0.17 * rh, x1 - x0, 0.34 * rh, 99, INK.cell);
      if (s.v) { c.save(); c.beginPath(); c.roundRect(x0, cy - 0.27 * rh, x1 - x0, 0.54 * rh, 0.1 * rh); c.clip(); const L = Math.max(0.05, Math.abs(s.v) / 100) * H; c.fillStyle = ink(s.v); c.fillRect(s.v > 0 ? mid : mid - L, cy - 0.27 * rh, L, 0.54 * rh); c.restore(); }
      c.fillStyle = INK.text; c.fillRect(mid - 1.5, cy - 0.34 * rh, 3, 0.68 * rh);
    });
  });
}

/** One upright signal: its bar goes up or down from the line in the middle; three timeframes: three thin bars. */
function column(c, s, { x, w, mid, half, bar = 0.5, number = 0, thin = true }) {
  const list = thin && s.p ? s.p : [s.v], each = (bar * w) / list.length, x0 = x + w / 2 - (bar * w) / 2;
  list.forEach((v, i) => {
    const X = x0 + i * each, W = each * (list.length > 1 ? 0.8 : 1);
    if (v === null) { c.fillStyle = INK.rim; c.fillRect(X, mid - 2, W * 0.4, 4); return; }
    const L = (Math.abs(v) / 100) * half; if (Math.abs(v) < COUNTS) { c.fillStyle = INK.still; c.fillRect(X, mid - 3, W, 6); return; }
    c.fillStyle = ink(v); c.beginPath(); c.roundRect(X, v > 0 ? mid - L : mid, W, L, v > 0 ? [0.12 * W, 0.12 * W, 0, 0] : [0, 0, 0.12 * W, 0.12 * W]); c.fill();
  });
  if (!number || !sideOf(s.v)) return;
  const y = s.v > 0 ? mid + 0.72 * number : mid - 0.72 * number; c.font = F(number); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.lineWidth = 0.42 * number; c.strokeStyle = INK.plate;
  if (list.some((v) => v && Math.sign(v) !== Math.sign(s.v))) c.strokeText(num(s.v), x + w / 2, y + 0.36 * number); // (one timeframe leans the other way: its bar stands behind the number)
  say(c, num(s.v), x + w / 2, y, number, ink(s.v), { align: 'center' });
}
/** B: one equalizer of twenty. */
function B(c, M, { x, y, w, h }) {
  const g = 0.008 * w, gw = (w - 4 * g) / 5, head = 0.13 * h, foot = 0.13 * h, mid = y + head + (h - head - foot) / 2, half = (h - head - foot) / 2 - 0.02 * h, f = fit(c, IDS, 0.6 * foot, (0.92 * 0.96 * gw) / 4);
  GROUPS.forEach((G, i) => {
    const X = x + i * (gw + g), cw = (gw - 0.04 * gw) / 4; rect(c, X, y, gw, h, 0.05 * h, INK.plate, INK.rim);
    say(c, G.id, X + gw / 2, y + 0.55 * head, 0.66 * head, G.id === 'RETURN' ? INK.back : INK.name, { align: 'center' });
    c.fillStyle = fade(INK.text, 0.5); c.fillRect(X + 0.03 * gw, mid - 1, 0.94 * gw, 2);
    G.of.forEach((id, k) => { const s = sig(M, id), a = X + 0.02 * gw + k * cw; column(c, s, { x: a, w: cw, mid, half, bar: 0.62 }); say(c, id, a + cw / 2, y + h - 0.5 * foot, f, sideOf(s.v) ? INK.text : INK.soft, { align: 'center' }); });
  });
}

/** A half dial: down on the left, up on the right. */
function dial(c, cx, cy, r, v, { th = 0.2, needle = true } = {}) {
  const at = (q) => Math.PI * (1.5 + q / 200);
  c.lineCap = 'butt'; c.lineWidth = th * r;
  for (const [a, b, col] of [[-100, -8, INK.down], [8, 100, INK.up]]) { c.beginPath(); c.arc(cx, cy, r, at(a), at(b)); c.strokeStyle = fade(col, 0.24); c.stroke(); }
  if (v === null) return;
  if (Math.abs(v) >= COUNTS) { c.beginPath(); c.arc(cx, cy, r, v > 0 ? at(0) : at(v), v > 0 ? at(v) : at(0)); c.strokeStyle = ink(v); c.stroke(); }
  if (!needle) return; const t = at(v);
  c.lineCap = 'round'; c.lineWidth = Math.max(3, 0.1 * r); c.strokeStyle = INK.text; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 0.86 * r * Math.cos(t), cy + 0.86 * r * Math.sin(t)); c.stroke(); c.beginPath(); c.arc(cx, cy, 0.12 * r, 0, 7); c.fillStyle = INK.text; c.fill(); c.lineCap = 'butt';
}
/** C: a big dial and twenty small ones. */
function C(c, M, { x, y, w, h }) {
  const L = 0.24 * w, q = M.now; rect(c, x, y, L, h, 0.05 * h, INK.plate, INK.rim);
  const R = Math.min(0.4 * L, 0.52 * h); dial(c, x + L / 2, y + 0.14 * h + R, R, q.v, { th: 0.22 });
  const y2 = y + 0.86 * h, s = 0.15 * h; arrow(c, x + 0.16 * L, y2, 0.9 * s, 1, INK.up); say(c, String(q.up), x + 0.26 * L, y2, s, INK.text); arrow(c, x + 0.6 * L, y2, 0.9 * s, -1, INK.down); say(c, String(q.down), x + 0.7 * L, y2, s, INK.text);
  const x0 = x + L + 0.01 * w, W = w - L - 0.01 * w, cw = W / 10, ch = h / 2, f = fit(c, IDS, 0.22 * ch, 0.84 * cw);
  M.all.forEach((m, i) => { const cx = x0 + (i % 10 + 0.5) * cw, Y = y + Math.floor(i / 10) * ch; rect(c, cx - 0.47 * cw, Y + 0.02 * ch, 0.94 * cw, 0.94 * ch, 0.08 * ch, INK.plate, m.group === 'RETURN' ? fade(INK.back, 0.6) : INK.rim); const r = Math.min(0.39 * cw, 0.46 * ch); dial(c, cx, Y + 0.6 * ch, r, m.v, { th: 0.26 }); say(c, m.id, cx, Y + 0.81 * ch, f, sideOf(m.v) ? INK.text : INK.soft, { align: 'center' }); });
}

/** D: tiles, the fuller the stronger. */
function D(c, M, { x, y, w, h }) {
  const n = 10, g = 0.006 * w, cw = (w - (n - 1) * g) / n, ch = (h - g) / 2, f = fit(c, IDS, 0.24 * ch, 0.86 * cw), F2 = fit(c, ['100'], 0.33 * ch, 0.48 * cw);
  M.all.forEach((m, i) => {
    const X = x + (i % n) * (cw + g), Y = y + Math.floor(i / n) * (ch + g), d = sideOf(m.v), k = Math.abs(m.v ?? 0) / 100, col = ink(m.v);
    rect(c, X, Y, cw, ch, 0.09 * ch, d ? fade(col, 0.12 + 0.75 * k) : INK.plate, m.group === 'RETURN' ? INK.back : d ? fade(col, 0.8) : INK.rim, m.group === 'RETURN' ? 3 : 2);
    say(c, m.id, X + cw / 2, Y + 0.24 * ch, f, d ? INK.text : INK.soft, { align: 'center' });
    if (d) { arrow(c, X + 0.27 * cw, Y + 0.66 * ch, 0.32 * ch, d, INK.text); say(c, num(m.v), X + 0.47 * cw, Y + 0.66 * ch, F2, INK.text); } else arrow(c, X + cw / 2, Y + 0.66 * ch, 0.24 * ch, 0, INK.still);
  });
}

/** E: two teams, the strongest nearest to the middle; who says nothing stands between. */
function E(c, M, { x, y, w, h }) {
  const by = (d) => M.all.filter((s) => sideOf(s.v) === d).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), up = by(1), down = by(-1), mw = 0.16 * w, sw = (w - mw) / 2 - 0.008 * w, cx = x + w / 2;
  rect(c, cx - mw / 2, y, mw, h, 0.05 * h, INK.plate, INK.rim);
  say(c, String(down.length), cx - 0.24 * mw, y + 0.24 * h, 0.27 * h, INK.down, { align: 'center' }); say(c, String(up.length), cx + 0.24 * mw, y + 0.24 * h, 0.27 * h, INK.up, { align: 'center' }); arrow(c, cx - 0.24 * mw, y + 0.5 * h, 0.17 * h, -1, INK.down); arrow(c, cx + 0.24 * mw, y + 0.5 * h, 0.17 * h, 1, INK.up);
  say(c, `${M.all.length - up.length - down.length} SILENT`, cx, y + 0.8 * h, 0.1 * h, INK.soft, { align: 'center' });
  const team = (list, d) => {
    const X = d > 0 ? x + w - sw : x, col = d > 0 ? INK.up : INK.down, cols = 4, rows = Math.max(3, Math.ceil(list.length / cols)), g = 0.012 * w, cw = (sw - (cols - 1) * g / 2) / cols, ch = (h - (rows - 1) * g / 2) / rows, f = fit(c, IDS, 0.38 * ch, 0.86 * cw);
    list.forEach((s, i) => { const k = i % cols, a = d > 0 ? X + k * (cw + g / 2) : X + sw - cw - k * (cw + g / 2), Y = y + Math.floor(i / cols) * (ch + g / 2), v = Math.abs(s.v) / 100;
      rect(c, a, Y, cw, ch, 0.12 * ch, INK.plate, s.group === 'RETURN' ? INK.back : fade(col, 0.55), 2.5); c.save(); c.beginPath(); c.roundRect(a, Y, cw, ch, 0.12 * ch); c.clip(); c.fillStyle = fade(col, 0.55); c.fillRect(d > 0 ? a : a + cw * (1 - v), Y, cw * v, ch); c.restore();
      say(c, s.id, a + cw / 2, Y + 0.3 * ch, f, INK.text, { align: 'center' }); say(c, num(s.v), a + cw / 2, Y + 0.72 * ch, Math.min(0.36 * ch, 0.36 * cw), INK.text, { align: 'center' }); });
  };
  team(down, -1); team(up, 1);
}

/** One of R's two answers: its arrow, its name, its number, and under them a beam from the middle to its side. */
function verdict(c, q, name, { x, y, w, h }, back) {
  const d = q.side, col = q.v === null ? INK.still : d ? (d > 0 ? INK.up : INK.down) : INK.soft, cy = y + 0.41 * h, full = d !== 0 && q.strong, f = fit(c, ['RETURN'], 0.42 * h, 0.44 * w);
  rect(c, x, y, w, h, 0.12 * h, full ? col : d ? fade(col, 0.16) : INK.plate, back ? INK.back : d ? col : INK.rim, back ? 4 : d ? 3 : 2);
  const on = full ? INK.dark : null; arrow(c, x + 0.13 * w, cy, 0.52 * h, d, on ?? col); say(c, name, x + 0.25 * w, cy, f, on ?? (back ? INK.back : INK.text)); say(c, num(q.v), x + 0.95 * w, cy, fit(c, ['100'], 0.56 * h, 0.24 * w), on ?? (q.v === null ? INK.still : INK.text), { align: 'right' });
  const by = y + 0.83 * h, x0 = x + 0.05 * w, W = 0.9 * w, mid = x0 + W / 2; rect(c, x0, by - 0.05 * h, W, 0.1 * h, 99, full ? fade(INK.dark, 0.25) : INK.cell);
  if (q.v) { const L = (Math.abs(q.v) / 100) * (W / 2); c.fillStyle = on ?? col; c.fillRect(q.v > 0 ? mid : mid - L, by - 0.05 * h, L, 0.1 * h); } c.fillStyle = on ?? INK.text; c.fillRect(mid - 2, by - 0.1 * h, 4, 0.2 * h);
}
/** R, the one advised: two answers, then the five groups. Every signal has its own place for good; its bar goes up or down as price does, its number stands in the empty half. A group's name lies on its own answer's colour. */
function R(c, M, { x, y, w, h }) {
  const across = w > 2.4 * h ? 3 : 2, down = 6 / across, g = 0.007 * Math.max(w, h), bw = (w - (across - 1) * g) / across, bh = (h - (down - 1) * g) / down, at = (i) => ({ x: x + (i % across) * (bw + g), y: y + Math.floor(i / across) * (bh + g), w: bw, h: bh });
  const a = at(0), vh = (bh - 0.7 * g) / 2; verdict(c, M.now, 'NOW', { x: a.x, y: a.y, w: a.w, h: vh }, false); verdict(c, M.back, 'RETURN', { x: a.x, y: a.y + vh + 0.7 * g, w: a.w, h: vh }, true);
  const side = 0.1 * bw, cw = (bw - side) / 4, name = fit(c, IDS, 0.2 * bh, 0.88 * cw), foot = 1.3 * name, label = fit(c, GROUPS.map((G) => G.id), 0.66 * side, 0.86 * bh);
  GROUPS.forEach((G, i) => {
    const b = at(i + 1), back = G.id === 'RETURN', q = M.groups[G.id], top = 0.04 * bh, mid = b.y + top + (bh - foot - top) / 2, half = (bh - foot - top) / 2 - 1, gc = q.side ? ink(q.side * 100) : null;
    c.save(); c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 0.06 * bh); c.clip(); c.fillStyle = INK.plate; c.fillRect(b.x, b.y, b.w, b.h); c.fillStyle = gc ?? INK.cell; c.fillRect(b.x, b.y, side, b.h); c.restore();
    rect(c, b.x, b.y, b.w, b.h, 0.06 * bh, null, back ? INK.back : INK.rim, back ? 4 : 2);
    c.save(); c.translate(b.x + 0.52 * side, b.y + b.h / 2); c.rotate(-Math.PI / 2); say(c, G.id, 0, 0, label, gc ? INK.dark : back ? INK.back : INK.name, { align: 'center' }); c.restore();
    c.fillStyle = fade(INK.text, 0.4); c.fillRect(b.x + side + 0.01 * bw, mid - 1, b.w - side - 0.02 * bw, 2);
    G.of.forEach((id, k) => { const s = sig(M, id), X = b.x + side + k * cw; column(c, s, { x: X, w: cw, mid, half, bar: 0.8, number: Math.min(0.32 * cw, 0.62 * half) }); say(c, id, X + cw / 2, b.y + bh - 0.52 * foot, name, sideOf(s.v) ? INK.text : INK.soft, { align: 'center' }); });
  });
}
export const DESIGNS = { A, B, C, D, E, R };
/** What has no side, small, on the chart's top line between x0 and x1: how restless it is, how far price usually goes in 15 minutes, and an event that is near. */
export function noSide(c, M, x0, x1, y, size) {
  const list = [M.event ? [`${M.event.name} ${Math.abs(M.event.m)}m`, INK.back] : null, M.vol ? [M.vol, INK.name] : null, M.move === null ? null : [`±${M.move.toFixed(1)}%`, INK.soft]].filter(Boolean), gap = 0.6 * size, all = (q) => q.reduce((s, [t]) => s + wide(c, t, size) + gap, -gap);
  while (list.length && all(list) > x1 - x0) list.pop(); let x = (x0 + x1 - all(list)) / 2; for (const [t, col] of list) x += say(c, t, x, y, size, col) + gap;
}
