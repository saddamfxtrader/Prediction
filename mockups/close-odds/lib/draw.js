/*
 * The designs of Close Odds. m: a moment (.data/moments.json: odds of lib/odds.mjs, open), G: the places of the app's own picture (../tools/server.mjs).
 * Green: it is above its opening and closes there so many times of 100; red: below. Grey under 60: as good as a coin still. Nothing at the opening itself, in the last 10 seconds, or while the data is not live.
 */
import { MOVE_COLORS } from '/src/ui/moveDraw.js'; import { FOOT_SIZE as F, FOOT_END as END } from '/src/ui/footDraw.js'; import { WHALE_SIZE as W } from '/src/ui/whaleDraw.js';
export const INK = { up: '#22c58b', down: '#ff5367', even: '#c3cbd9', plate: 'rgba(5,7,11,0.82)', rest: 'rgba(138,150,171,0.3)', upDeep: '#0f7a55', downDeep: '#a82c3d' };
const LOW = 60, SURE = 90, col = (o) => (o.pct < LOW ? INK.even : o.side > 0 ? INK.up : INK.down), inside = (G, y) => y > G.area.y && y < G.area.y + G.area.h;
const tri = (c, x, y, s, up) => { c.beginPath(); c.moveTo(x, y + up * 0.42 * s); c.lineTo(x + s, y + up * 0.42 * s); c.lineTo(x + s / 2, y - up * 0.42 * s); c.closePath(); c.fill(); };
/** ▲78% as wide as it is: { w, draw(x, y, color) }, from its left end x and its middle y. sign: with the %. */
function mark(c, G, o, size, { sign = true, name = '' } = {}) {
  const num = String(o.pct), small = 0.66 * size, t = 0.5 * size, gap = 0.1 * size, nw = G.measure(c, num, size), sw = sign ? G.measure(c, '%', small) : 0, ww = name ? G.measure(c, name, 0.82 * size) + gap : 0;
  return { w: ww + t + gap + nw + sw, draw(x, y, color, arrow = color) { if (name) G.text(c, name, x, y, 0.82 * size, INK.even); x += ww; c.fillStyle = arrow; tri(c, x, y, t, o.side); G.text(c, num, x + t + gap, y, size, color); if (sign) G.text(c, '%', x + t + gap + nw, y + 0.12 * size, small, color); } };
}
/** The place right under the clock: its right end, the thin bar's top, the row's middle. */
const under = (G) => { const L = G.line, H = G.head; return { right: H.right, bar: Math.max(H.y + 0.41 * H.s, G.area.y - 0.05 * L), row: G.area.y + 0.24 * L, w: H.w }; };
function clockBar(c, G, o, U) { const h = 0.065 * G.line, x = U.right - U.w; c.fillStyle = INK.plate; c.fillRect(x - 2, U.bar - 2, U.w + 4, h + 4); c.fillStyle = INK.rest; c.fillRect(x, U.bar, U.w, h); c.fillStyle = col(o); c.fillRect(x, U.bar, (U.w * o.pct) / 100, h); }
export const DESIGNS = {
  /** Right under the clock, small: ▲78%. */
  CO1: { front(c, G, m) { const U = under(G), L = G.line, k = mark(c, G, m.odds, 0.3 * L), x = U.right - k.w, pad = 0.05 * L; c.fillStyle = INK.plate; G.roundRect(c, x - pad, U.row - 0.17 * L, k.w + 2 * pad, 0.34 * L, 0.06 * L); c.fill(); k.draw(x, U.row, col(m.odds)); } },
  /** A thin bar under the clock's digits, as much of it as the chance: no number, no room at all. */
  CO2: { front(c, G, m) { clockBar(c, G, m.odds, under(G)); } },
  /** On the running candle itself: a white dash at its opening, and the number over it (under it when it falls). */
  CO3: { front(c, G, m) { const L = G.line, k = G.objs.length - 1, o = G.objs[k], x = G.midOf(k), y = G.py(o.o), wide = Math.max(1.5 * G.slot, 0.3 * L), s = m.odds.side, t = mark(c, G, m.odds, 0.26 * L), end = s > 0 ? G.py(o.h) - 0.2 * L : G.py(o.l) + 0.2 * L, cy = Math.min(G.area.y + G.area.h - 0.15 * L, Math.max(G.area.y + 0.15 * L, end)), tx = Math.min(G.right - t.w - 0.02 * L, x - t.w / 2);
    c.fillStyle = '#05070b'; c.fillRect(x - wide / 2 - 1, y - 0.03 * L, wide + 2, 0.06 * L); c.fillStyle = '#fff'; c.fillRect(x - wide / 2, y - 0.016 * L, wide, 0.032 * L); c.fillStyle = INK.plate; G.roundRect(c, tx - 0.04 * L, cy - 0.15 * L, t.w + 0.08 * L, 0.3 * L, 0.05 * L); c.fill(); t.draw(tx, cy, col(m.odds)); } },
  /** At the Expected Move's own bar at the right edge: the number at the end that the candle is on, without the %. */
  CO4: { front(c, G, m) { const v = G.move, L = G.line, s = m.odds.side; if (!v) return; const y = G.py(v.p + s * v.far), cy = Math.min(G.area.y + G.area.h - 0.16 * L, Math.max(G.area.y + 0.16 * L, y - s * 0.2 * L)), k = mark(c, G, m.odds, 0.26 * L, { sign: false }), x = G.width - k.w - 0.05 * L; G.markY = cy; c.fillStyle = INK.plate; G.roundRect(c, x - 0.04 * L, cy - 0.15 * L, k.w + 0.08 * L, 0.3 * L, 0.05 * L); c.fill(); k.draw(x, cy, col(m.odds)); } },
  /** The strip's last row, under the Footprint and the whales: 5 (this M5 candle) and the number. */
  CO5: { front(c, G, m) { const L = G.line, y = G.area.y + (END + (G.whale ? W.row : 0) + 0.24) * L, k = mark(c, G, m.odds, 0.25 * L, { name: '5' }); if (y + 0.16 * L > G.area.y + G.area.h) return; G.markY = y; k.draw(Math.max(F.left * L, F.x * L + (F.wide * L - k.w) / 2), y, col(m.odds)); } },
  /** The recommended one: a small tile hanging under the clock. Grey: as good as a coin; then as much of it filled as is sure; from 90 on the whole tile in the colour, so that it is seen without reading. Where a candle reaches up to it, the number alone with a dark rim: no candle is hidden. */
  CO6: { front(c, G, m) { const U = under(G), L = G.line, o = m.odds, sure = o.pct >= SURE, k = mark(c, G, o, 0.34 * L), pad = 0.08 * L, w = Math.max(U.w, k.w + 2 * pad), x = U.right - w, y = G.area.y + 0.045 * L, h = 0.38 * L, b = Math.max(1.2, 0.024 * L), box = () => G.roundRect(c, x, y, w, h, 0.08 * L), kx = x + (w - k.w) / 2, ky = y + h / 2 + 0.005 * L;
    G.bare = G.objs.some((p, i) => { const mid = G.midOf(i); return mid + G.slot / 2 > x && mid - G.slot / 2 < x + w && G.py(p.h) < y + h; });
    if (G.bare) { const fill = c.fillText; c.save(); c.lineJoin = 'round'; c.strokeStyle = 'rgba(5,7,11,0.9)'; c.fillText = function (...a) { this.lineWidth = 0.09 * L; this.strokeText(...a); fill.apply(this, a); }; k.draw(kx, ky, o.pct < LOW ? '#fff' : col(o)); delete c.fillText; c.restore(); return; }
    box(); c.fillStyle = INK.plate; c.fill(); if (sure) { c.fillStyle = o.side > 0 ? INK.upDeep : INK.downDeep; box(); c.fill(); } else { c.save(); box(); c.clip(); c.globalAlpha *= 0.34; c.fillStyle = col(o); c.fillRect(x, y, w * ((o.pct - 50) / 50), h); c.restore(); }
    c.lineWidth = b; c.strokeStyle = sure ? (o.side > 0 ? INK.up : INK.down) : INK.rest; G.roundRect(c, x + b / 2, y + b / 2, w - b, h - b, 0.08 * L); c.stroke(); k.draw(kx, ky, o.pct < LOW ? INK.even : '#fff', sure ? '#fff' : col(o)); } },
};
export const design = (name, m) => { const d = DESIGNS[name]; if (!d || !m?.odds) return null; return { front: (c, G) => { c.save(); d.front(c, G, m); c.restore(); } }; };
