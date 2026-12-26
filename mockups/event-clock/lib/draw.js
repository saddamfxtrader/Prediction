/*
 * The designs of the Event Risk Clock. v: lib/clock.mjs' eventAt, G: the places of the app's own picture (tools/server.mjs).
 * Yellow, the colour of no side: this clock says WHEN, never which way. Full yellow while it is `hot` (lib/clock.mjs), else the outline alone. The lesser one (New York opens): a grey-white outline.
 */
export const INK = { strong: '#ffd43b', lesser: '#c3cbd9', dark: '#0b0d12', plate: 'rgba(5,7,11,0.9)' };
const FOOT_END = 0.29 + 8 * 0.42 + 0.09 + 0.07 + 2 * 0.3, X = 0.12, WIDE = 0.62; // where the Footprint's column ends and how it stands (src/ui/footDraw.js)
export const minutes = (v) => (v.m > 0 ? `${v.m}m` : v.m > -1 ? 'NOW' : `+${-v.m}m`), ink = (v) => (v.strong ? INK.strong : INK.lesser);
function plate(c, v, x, y, w, h, G) { G.roundRect(c, x, y, w, h, Math.min(0.09 * G.line, h / 3)); c.fillStyle = v.hot ? ink(v) : INK.plate; c.fill(); if (!v.hot) { c.lineWidth = Math.max(1.5, 0.028 * G.line); c.strokeStyle = ink(v); G.roundRect(c, x + c.lineWidth / 2, y + c.lineWidth / 2, w - c.lineWidth, h - c.lineWidth, Math.min(0.09 * G.line, h / 3)); c.stroke(); } return v.hot ? INK.dark : ink(v); }
/** The name and the minutes on one plate of height h; gx(w): the plate's left end. */
function chip(c, v, gx, cy, h, G) { const s = 0.72 * h, gap = 0.3 * s, pad = 0.32 * s, t = minutes(v), a = G.measure(c, v.name, 0.86 * s), b = G.measure(c, t, s), w = a + gap + b + 2 * pad, x = gx(w), col = plate(c, v, x, cy - h / 2, w, h, G); G.text(c, v.name, x + pad, cy, 0.86 * s, col); G.text(c, t, x + pad + a + gap, cy, s, col); return { x, w }; }
function upright(c, v, x, y, len, w, G) { c.save(); c.translate(x + w / 2, y + len / 2); c.rotate(-Math.PI / 2); const s = 0.78 * w, t = minutes(v), a = G.measure(c, v.name, 0.88 * s), b = G.measure(c, t, s), all = a + 0.3 * s + b, k = Math.min(1, (0.92 * len) / all), col = plate(c, v, -len / 2, -w / 2, len, w, G); G.text(c, v.name, (-k * all) / 2, 0, 0.88 * k * s, col); G.text(c, t, (-k * all) / 2 + k * (a + 0.3 * s), 0, k * s, col); c.restore(); }
export const DESIGNS = {
  /** After the VOL row, at the top left of the chart. */
  E1(c, G, v) { const r = G.rows[0]; chip(c, v, () => (r ? r.x1 : G.area.x) + 0.18 * G.line, G.vy, 0.36 * G.line, G); },
  /** Hanging under the time left, at the top right. */
  E2(c, G, v) { chip(c, v, (w) => G.right - w - 0.04 * G.line, G.area.y + 0.21 * G.line, 0.34 * G.line, G); },
  /** Upright in the margin right of the candles, at that end of it which the Expected Move leaves free. */
  E3(c, G, v) { const len = 1.7 * G.line, x = G.right + 0.02 * G.line, w = Math.min(0.27 * G.line, G.width - x - 0.01 * G.line), low = G.move ? G.py(G.move.p - G.move.far) : 0, end = G.area.y + G.area.h, up = G.move ? G.py(G.move.p + G.move.far) : end, down = end - low > len || end - low > up - G.area.y; G.low = down; upright(c, v, x, down ? end - len - 0.05 * G.line : G.area.y + 0.08 * G.line, len, w, G); },
  /** A round clock under the Footprint: its rim runs empty, the minutes inside. */
  E4(c, G, v) { const L = G.line, r = 0.3 * L, x = (X + WIDE / 2) * L, y = Math.min(G.area.y + (FOOT_END + 0.5) * L, G.area.y + G.area.h - r - 0.3 * L), col = ink(v); if (v.hot) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    c.lineWidth = 0.075 * L; c.strokeStyle = 'rgba(195,203,217,0.22)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.strokeStyle = v.hot ? '#fff' : col; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.max(0.02, v.left)); c.stroke();
    G.text(c, v.m > 0 ? String(v.m) : v.m > -1 ? '0' : `+${-v.m}`, x, y, 0.34 * L, v.hot ? INK.dark : '#fff', { align: 'center', maxW: 1.5 * r }); G.text(c, v.name, x, y + r + 0.17 * L, 0.24 * L, col, { align: 'center', maxW: 0.8 * L }); },
  /** On the chart's low left corner, the largest: name, minutes and a line that runs empty. */
  E5(c, G, v) { const L = G.line, h = 0.52 * L, y = G.area.y + G.area.h - h / 2 - 0.1 * L, q = chip(c, v, () => G.area.x + 0.08 * L, y, h, G); c.fillStyle = v.hot ? INK.dark : ink(v); c.fillRect(q.x + 0.12 * L, y + 0.4 * h, (q.w - 0.24 * L) * v.left, 0.035 * L); },
  /** The recommended one: a small tile in the Footprint's own strip, under its column: the name, large minutes, and a line that runs empty. Where the chart is too low for it (the page on a wide computer screen), as E1. */
  E6(c, G, v) {
    const L = G.line, x = X * L, w = WIDE * L, h = 0.68 * L, y = G.area.y + (FOOT_END + 0.14) * L; if (y + h > G.area.y + G.area.h) { DESIGNS.E1(c, G, v); return; }
    const col = plate(c, v, x, y, w, h, G), mid = x + w / 2;
    G.text(c, v.name, mid, y + 0.17 * L, 0.25 * L, col, { align: 'center', maxW: 0.86 * w }); G.text(c, v.m > 0 ? String(v.m) : v.m > -1 ? 'NOW' : `+${-v.m}`, mid, y + 0.42 * L, 0.36 * L, col, { align: 'center', maxW: 0.86 * w });
    c.fillStyle = col; c.fillRect(x + 0.09 * w, y + h - 0.085 * L, 0.82 * w * v.left, 0.04 * L);
  },
};
export const design = (name, v) => { const d = DESIGNS[name]; return d && v ? (c, G) => { c.save(); d(c, G, v); c.restore(); } : null; };
