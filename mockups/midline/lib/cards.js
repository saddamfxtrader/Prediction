/*
 * Five looks of the two cards, drawn on the app's own finished picture (drawPip) in the room between M5 and the badge, on the top line. Nothing else is touched.
 * v: { buy, sell, known, of } (votes), or null: not known (dashes). at: { x0: M5's right end, x1: the badge's left end, room: what is left with the widest badge, y, ls }.
 * Every length is in the top line's letters (ls), so the cards grow and shrink with the picture, as the app's own things do.
 */
const BUY = '#22c58b', SELL = '#ff5367', INK = '#ffffff', DARK = '#05070b', MUTED = '#aab2c3', PLATE = '#12161f', EDGE = 'rgba(255,255,255,0.16)', RAIL = 'rgba(255,255,255,0.17)';
const font = (s) => `800 ${Math.max(1, s).toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const alpha = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
const wide = (c, s, size) => { c.font = font(size); return c.measureText(s).width; };
function text(c, s, x, y, size, color, align = 'left', rim = null) { c.font = font(size); c.textAlign = align; c.textBaseline = 'middle'; const m = c.measureText('0'), d = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; if (rim) { c.lineJoin = 'round'; c.strokeStyle = rim; c.lineWidth = 0.16 * size; c.strokeText(s, x, y + d); } c.fillStyle = color; c.fillText(s, x, y + d); }
function box(c, x, y, w, h, r, fill, edge, lw = 1.5) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); } }
/** ▲ (s 1) or ▼ (−1), d across, as a path. */
function sign(c, s, x, y, d, color) { c.beginPath(); c.moveTo(x, y - 0.44 * s * d); c.lineTo(x + 0.5 * d, y + 0.42 * s * d); c.lineTo(x - 0.5 * d, y + 0.42 * s * d); c.closePath(); c.fillStyle = color; c.fill(); }
const SIDES = [{ s: 1, word: 'BUY', color: BUY }, { s: -1, word: 'SELL', color: SELL }];
/** Which card is lit: the bigger number's; none when they are equal or not known. */
export const leader = (v) => (v ? Math.sign(v.buy - v.sell) : 0);
const said = (v, i) => (v ? String(i ? v.sell : v.buy) : '--');

/** The sign, the word, the number (and a tail) of one card in a row, all in one middle: the tail goes first when there is no room, then the word. → what stayed. */
function line(c, S, value, x, w, y, ls, { size, word, tail = '', ink, num, soft }) {
  const d = 0.36 * ls, g = 0.1 * ls, nw = wide(c, '36', size), ww = wide(c, 'SELL', word), ts = 0.32 * ls, tw = tail ? wide(c, '/36', ts) : 0, pad = 0.15 * ls, free = w - 2 * pad, full = d + g + ww + g + nw, t = tail && full + tw + g <= free, k = Math.min(1, free / full), said = k >= 0.86;
  const W = (said ? word * k : word), D = said ? d * k : d, N = said ? size * k : Math.min(size, ((free - d - g) / nw) * size); const x0 = x + pad, right = x + w - pad - (t ? tw : 0); sign(c, S.s, x0 + D / 2, y, D, ink); if (said) text(c, S.word, x0 + D + g * k, y, W, ink); text(c, value, right, y, N, num, 'right'); if (t) text(c, tail, right + 0.02 * ls, y + 0.13 * ls, ts, soft); return { said, tail: Boolean(t), number: N, word: said ? W : 0 };
}

export const DESIGNS = {
  A: { name: 'ভরা বোতাম', max: 7.2, draw(c, v, b, ls) { // the leader is a solid button; the word, the number, and how many are known
    const gap = 0.14 * ls, w = (b.w - gap) / 2, lead = leader(v); return SIDES.map((S, i) => { const x = b.x + i * (w + gap), lit = lead === S.s; box(c, x, b.y, w, b.h, 0.2 * ls, lit ? S.color : PLATE, lit ? null : v ? alpha(S.color, 0.5) : EDGE, Math.max(1.2, 0.04 * ls));
      return line(c, S, said(v, i), x, w, b.y + b.h / 2, ls, { size: 0.76 * ls, word: 0.38 * ls, tail: v ? `/${v.known}` : '', ink: lit ? DARK : v ? S.color : MUTED, num: lit ? DARK : v ? INK : MUTED, soft: lit ? alpha(DARK, 0.75) : MUTED }); }); } },
  B: { name: 'টানাটানি', max: 6.2, draw(c, v, b, ls) { // the two push from the seam in the middle outwards
    const lead = leader(v), w = b.w / 2, r = 0.2 * ls, size = 0.72 * ls; c.save(); c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.clip(); c.fillStyle = PLATE; c.fillRect(b.x, b.y, b.w, b.h);
    if (v?.known) SIDES.forEach((S, i) => { const f = ((i ? v.sell : v.buy) / v.known) * w; c.fillStyle = alpha(S.color, lead === S.s ? 0.66 : 0.32); c.fillRect(i ? b.x + w : b.x + w - f, b.y, f, b.h); });
    for (const x of [b.x + w / 2, b.x + 1.5 * w]) { c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(x - 0.025 * ls, b.y, 0.05 * ls, 0.13 * ls); c.fillRect(x - 0.025 * ls, b.y + b.h - 0.13 * ls, 0.05 * ls, 0.13 * ls); } c.restore();
    box(c, b.x, b.y, b.w, b.h, r, null, EDGE, Math.max(1.2, 0.035 * ls)); c.fillStyle = DARK; c.fillRect(b.x + w - 0.05 * ls, b.y - 1, 0.1 * ls, b.h + 2);
    return SIDES.map((S, i) => { const out = i ? b.x + b.w - 0.16 * ls : b.x + 0.16 * ls, d = 0.36 * ls; sign(c, S.s, i ? out - d / 2 : out + d / 2, b.y + b.h / 2, d, v ? (lead === S.s ? INK : S.color) : MUTED); text(c, said(v, i), i ? out - d - 0.12 * ls : out + d + 0.12 * ls, b.y + b.h / 2, size, v ? INK : MUTED, i ? 'right' : 'left', 'rgba(5,7,11,0.55)'); return { number: size, word: 0 }; }); } },
  C: { name: '৩৬ ঘর', max: 7.2, draw(c, v, b, ls) { // one small square for every indicator
    const gap = 0.14 * ls, w = (b.w - gap) / 2, lead = leader(v), size = 0.66 * ls, nw = wide(c, '36', size); return SIDES.map((S, i) => { const x = b.x + i * (w + gap), lit = lead === S.s; box(c, x, b.y, w, b.h, 0.18 * ls, lit ? alpha(S.color, 0.2) : PLATE, lit ? S.color : EDGE, Math.max(1.2, 0.045 * ls));
      text(c, said(v, i), x + 0.12 * ls + nw, b.y + b.h / 2, size, v ? (lit ? INK : S.color) : MUTED, 'right'); const gx = x + 0.24 * ls + nw, gw = w - 0.36 * ls - nw, gh = 0.62 * ls, cols = 9, rows = 4, cw = gw / cols, ch = gh / rows, n = v ? (i ? v.sell : v.buy) : 0, blank = v ? 36 - v.known : 36;
      for (let k = 0; k < 36; k++) { const q = Math.floor(k / rows), p = rows - 1 - (k % rows), X = gx + q * cw, Y = b.y + (b.h - gh) / 2 + p * ch, pad = 0.12; c.fillStyle = k < n ? S.color : k >= 36 - blank ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.2)'; c.fillRect(X + pad * cw, Y + pad * ch, cw * (1 - 2 * pad), ch * (1 - 2 * pad)); } return { number: size, word: 0 }; }); } },
  D: { name: 'বড় বিজয়ী', max: 6.4, draw(c, v, b, ls) { // the leader's card is the wide one
    const gap = 0.14 * ls, lead = leader(v), all = b.w - gap, big = 0.63 * all; let x = b.x; return SIDES.map((S, i) => { const lit = lead === S.s, w = lead ? (lit ? big : all - big) : all / 2, h = lit || !lead ? b.h : 0.74 * b.h, y = b.y + (b.h - h) / 2, col = v ? S.color : MUTED;
      box(c, x, y, w, h, 0.2 * ls, lit ? alpha(S.color, 0.42) : PLATE, lit ? S.color : EDGE, Math.max(1.2, (lit ? 0.06 : 0.035) * ls)); let m;
      if (lit) { m = line(c, S, said(v, i), x, w, y + h / 2 - 0.02 * ls, ls, { size: 0.86 * ls, word: 0.42 * ls, ink: INK, num: INK }); const rw = w - 0.4 * ls; c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(x + 0.2 * ls, y + h - 0.1 * ls, rw, 0.05 * ls); c.fillStyle = INK; c.fillRect(x + 0.2 * ls, y + h - 0.1 * ls, (rw * v.known) / 36, 0.05 * ls); }
      else { const size = lead ? 0.54 * ls : 0.7 * ls; sign(c, S.s, x + 0.28 * ls, y + h / 2, 0.3 * ls, col); text(c, said(v, i), x + w - 0.15 * ls, y + h / 2, size, col, 'right'); m = { number: size, word: 0 }; } x += w + gap; return m; }); } },
  E: { name: 'মাঝের দাগ পেরোনো', max: 6.4, draw(c, v, b, ls) { // two equal cards that never move; under each number a rail with the middle marked on it
    const gap = 0.14 * ls, w = (b.w - gap) / 2, lead = leader(v); return SIDES.map((S, i) => { const x = b.x + i * (w + gap), lit = lead === S.s; box(c, x, b.y, w, b.h, 0.2 * ls, lit ? alpha(S.color, 0.42) : PLATE, lit ? S.color : EDGE, Math.max(1.2, (lit ? 0.055 : 0.035) * ls));
      const m = line(c, S, said(v, i), x, w, b.y + 0.385 * b.h, ls, { size: 0.7 * ls, word: 0.4 * ls, ink: v ? (lit ? INK : S.color) : MUTED, num: v ? (lit ? INK : '#dfe4ee') : MUTED });
      // the rail: 36 long, solid as far as the indicators are known, dots for the rest; the yellow notch is the middle of the known ones: over it, that side has more than half
      const rx = x + 0.17 * ls, rw = w - 0.34 * ls, rh = 0.13 * ls, ry = b.y + b.h - 0.23 * ls, n = v ? (i ? v.sell : v.buy) : 0, kw = v ? (rw * v.known) / 36 : 0, step = rw / 12; for (let k = 0; k < 12; k++) if ((k + 0.5) * step > kw + 0.05 * ls) { c.beginPath(); c.arc(rx + (k + 0.5) * step, ry + rh / 2, 0.028 * ls, 0, 7); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill(); }
      if (kw) { c.save(); c.beginPath(); c.roundRect(rx, ry, kw, rh, rh / 2); c.clip(); c.fillStyle = lit ? 'rgba(0,0,0,0.5)' : RAIL; c.fillRect(rx, ry, kw, rh); c.fillStyle = lit ? INK : S.color; c.fillRect(rx, ry, (rw * n) / 36, rh); c.restore(); const mx = rx + kw / 2; c.fillStyle = DARK; c.fillRect(mx - 0.065 * ls, ry - 0.06 * ls, 0.13 * ls, rh + 0.12 * ls); c.fillStyle = '#ffd54a'; c.fillRect(mx - 0.032 * ls, ry - 0.06 * ls, 0.064 * ls, rh + 0.12 * ls); } return m; }); } },
};

/** The room on the top line L.head of a picture, measured as pipDraw.js puts M5 and the badge there. */
export function roomOf(c, L, status) {
  const ls = L.head.h, y = L.head.y + ls / 2, cx = L.head.x + L.head.w / 2, x0 = L.head.x + wide(c, 'M5', ls), pill = (word) => (0.34 * 2 + 0.4 + 0.26) * ls + wide(c, word, 0.6 * ls), left = (word) => cx - pill(word) / 2;
  return { ls, y, x0, x1: left(status), room: left('LOADING') - x0 };
}
/** Draws design `id` there. → the cards' box. Its size is the same whatever the badge says; it stands right beside the badge. */
export function drawCards(c, id, v, at) {
  const D = DESIGNS[id], { ls, y, x1, room } = at, air = 0.28 * ls, w = Math.min(D.max * ls, room - 2 * air), h = 0.92 * ls, b = { x: x1 - air - w, y: y - h / 2, w, h };
  c.save(); c.globalAlpha = 1; c.setLineDash([]); b.parts = D.draw(c, v, b, ls); c.restore(); return b;
}
