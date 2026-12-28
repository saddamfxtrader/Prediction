/*
 * Four designs of the two rows of regular divergence (M1, M5), right under the four rows at the chart's top left: same letters, same pitch (TL_ROW), same columns. In all of them, before M1 / M5: the arrow and the % as in the rows above,
 * the arrow hollow while the running candle may still undo it. Every sign is a path. Nothing here is the app's; the app's own colours and sizes are only read.
 * div: { M1, M5 }, each { d, pct, n, of, k, sure, names } | {} (no divergence) | null (not known). G: the chart's { area, beside, right, line, measure, text (with the rim), plain, colors }.
 */
import { TL_ROW, NO_DATA } from '/src/ui/trendlineRow.js'; import { TL_COLORS } from '/src/ui/trendDraw.js'; import { RANGE_ROW_COLORS } from '/src/ui/rangeRow.js';
const IDS = ['M1', 'M5'], NAMES = { M1: ['RSI', 'CVD', 'VOL'], M5: ['RSI', 'CVD', 'ADX'] }, KEEP = 20, GROUND = RANGE_ROW_COLORS.ground, WHITE = '#ffffff', CALM = '#7d879b';
const FILL = { 1: 'rgba(14,104,74,0.94)', '-1': 'rgba(150,34,52,0.94)' }, inkOf = (d) => (d > 0 ? TL_COLORS.bull : TL_COLORS.bear);
const boxed = (c, x0, y0, x1, y1, r) => { c.beginPath(); c.moveTo(x0 + r, y0); c.arcTo(x1, y0, x1, y1, r); c.arcTo(x1, y1, x0, y1, r); c.arcTo(x0, y1, x0, y0, r); c.arcTo(x0, y0, x1, y0, r); c.closePath(); };
/** The arrow of the rows above (src/ui/rowLeanDraw.js: SIZE), or the same hollow. */
function arrow(c, x, y, s, d, color, hollow) {
  const w = 0.4 * s, h = 0.36 * s, m = x + w, path = (k) => { c.beginPath(); c.moveTo(m, y - d * h * k); c.lineTo(m + w * k, y + d * h * k); c.lineTo(m - w * k, y + d * h * k); c.closePath(); };
  if (!hollow) { path(1); c.fillStyle = color; c.fill(); return; } path(0.86); c.lineJoin = 'round'; c.strokeStyle = color; c.lineWidth = 0.13 * s; c.stroke();
}
const stroke = (c, x0, y0, x1, y1, w, color, s, dash = null) => { for (const [k, q] of [[TL_COLORS.ring, w + 0.2 * s], [color, w]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.setLineDash(k === color && dash ? dash : []); c.lineCap = dash ? 'butt' : 'round'; c.strokeStyle = k; c.lineWidth = q; c.stroke(); } c.setLineDash([]); };
/** What all four share. after(row, id, x, y): the design's own part, from x on → where it ends; wide(G): the room it keeps, whatever it says; calm(x, y): no divergence. */
function rows(c, div, G, { after, wide, calm }) {
  const { area, beside, right, line, measure, text, colors } = G, s = TL_ROW.size * line, width = (q, k = 1) => measure(c, q, k * s), x0 = beside.x + width('M15') + 0.42 * s, far = Math.min(right, x0 + wide(width, s)), yOf = (i) => area.y + (TL_ROW.y + (5 + i) * TL_ROW.pitch) * line;
  const from = Math.floor(area.x - s); c.save(); c.beginPath(); c.rect(from, Math.floor(area.y), Math.floor(right) - from, Math.ceil(area.h)); c.clip(); c.setLineDash([]);
  IDS.forEach((id, i) => {
    const y = yOf(i), r = div[id], on = Boolean(r?.d), T = { s, width, say: (q, x, color, k = 1) => text(c, q, x, y, k * s, color), plain: (q, x, color, k = 1, o = {}) => G.plain(c, q, x, y, k * s, color, o), ground: (a, b) => { boxed(c, Math.max(a, x0 - 0.1 * s), y - 0.5 * s, b, y + 0.5 * s, 0.24 * s); c.fillStyle = GROUND; c.fill(); }, y, x0, colors, id };
    c.fillStyle = GROUND; c.fillRect(area.x - 0.16 * s, y - 0.5 * s, x0 - area.x + 0.06 * s, s);
    if (on) { arrow(c, area.x, y, s, r.d, inkOf(r.d), !r.sure); T.say(`${r.pct}%`, area.x + s, inkOf(r.d)); } else { c.fillStyle = colors.na; c.fillRect(area.x, y - 0.07 * s, 0.8 * s, 0.14 * s); }
    T.say(id, beside.x, colors.label); if (!r) { T.ground(x0 - 0.1 * s, x0 + width(NO_DATA) + 0.2 * s); T.say(NO_DATA, x0, colors.na); } else if (!on) calm(c, T); else after(c, T, r);
  });
  c.restore(); return { x0: area.x, x1: far, y0: area.y, y1: yOf(1) + (TL_ROW.pitch / 2) * line };
}
/** `11 AGO`, or NOW? while the running candle or the two that must close after the swing may still undo it. → its end */
const ageAt = (T, r, x) => { if (!r.sure) return x + T.say('NOW?', x, inkOf(r.d)); const w = T.say(String(r.k), x, T.colors.text); T.say('AGO', x + w + 0.18 * T.s, T.colors.na, 0.76); return x + w + 0.18 * T.s + T.width('AGO', 0.76); }, ageRoom = (w, s) => Math.max(w('NOW?'), w('20') + 0.18 * s + w('AGO', 0.76));
const noDiv = (c, T) => { T.ground(T.x0 - 0.1 * T.s, T.x0 + T.width('NO DIV', 0.86) + 0.2 * T.s); T.say('NO DIV', T.x0, CALM, 0.86); };
function tiles(cc, T, r) { const { s, x0, y, width } = T, w = Math.max(...['RSI', 'CVD', 'VOL', 'ADX'].map((q) => width(q, 0.8))) + 0.4 * s; let x = x0; T.ground(x0 - 0.1 * s, r ? x0 + 3 * (w + 0.1 * s) + 0.35 * s + ageRoom(width, s) + 0.2 * s : x0 + 3 * (w + 0.1 * s));
  for (const q of NAMES[T.id]) { const lit = r?.names.includes(q); boxed(cc, x, y - 0.46 * s, x + w, y + 0.46 * s, 0.2 * s); if (lit && r.sure) { cc.fillStyle = FILL[r.d]; cc.fill(); } cc.lineWidth = 0.08 * s; cc.strokeStyle = lit ? inkOf(r.d) : 'rgba(125,135,155,0.38)'; cc.setLineDash(lit && !r.sure ? [0.24 * s, 0.14 * s] : []); cc.stroke(); cc.setLineDash([]);
    T.plain(q, x + w / 2, lit ? (r.sure ? WHITE : inkOf(r.d)) : 'rgba(125,135,155,0.75)', 0.8, { align: 'center' }); x += w + 0.1 * s; }
  if (r) ageAt(T, r, x + 0.25 * s); }
export const DESIGNS = {
  /* D1: words only, like the trendlines' rows: BULLISH DIV 3/3 11 AGO */
  D1: (c, div, G) => rows(c, div, G, {
    wide: (w, s) => w('BEAR DIV?') + 0.4 * s + w('3/3') + 0.55 * s + ageRoom(w, s) + 0.3 * s, calm: noDiv,
    after(cc, T, r) { const { s, x0, width } = T, a = x0 + width('BEAR DIV?') + 0.4 * s, b = a + width('3/3') + 0.55 * s; T.ground(x0 - 0.1 * s, b + ageRoom(width, s) + 0.2 * s); T.say(`${r.d > 0 ? 'BULL' : 'BEAR'} DIV${r.sure ? '' : '?'}`, x0, inkOf(r.d)); T.say(`${r.n}/${r.of}`, a, T.colors.text); ageAt(T, r, b); },
  }),
  /* D2: what a divergence is, drawn small: the price's stroke (white) and the indicators' (green or red) going apart; dashed while not sure; two level grey ones: they go together */
  D2: (c, div, G) => rows(c, div, G, {
    wide: (w, s) => 3.1 * s + w('3/3') + 0.55 * s + ageRoom(w, s) + 0.3 * s,
    calm(cc, T) { const { s, x0, y } = T; T.ground(x0 - 0.1 * s, x0 + 2.75 * s); for (const k of [0, 1.42]) stroke(cc, x0 + (k + 0.12) * s, y, x0 + (k + 1.1) * s, y, 0.13 * s, CALM, s); },
    after(cc, T, r) { const { s, x0, y, width } = T, h = 0.3 * s, a = x0 + 3 * s, b = a + width('3/3') + 0.55 * s, dash = r.sure ? null : [0.26 * s, 0.15 * s]; T.ground(x0 - 0.1 * s, b + ageRoom(width, s) + 0.2 * s);
      const one = (at, way, color) => { const xa = x0 + (at + 0.12) * s, xb = x0 + (at + 1.1) * s; stroke(cc, xa, y + way * h, xb, y - way * h, 0.17 * s, color, s, dash); if (!r.sure) return; cc.beginPath(); cc.arc(xb, y - way * h, 0.17 * s, 0, 7); cc.fillStyle = color; cc.fill(); };
      one(0, -r.d, '#e8ebf2'); one(1.42, r.d, inkOf(r.d)); T.say(`${r.n}/${r.of}`, a, T.colors.text); ageAt(T, r, b); },
  }),
  /* D3: who agrees: each indicator's own small tile, lit in the divergence's colour, dark while it does not agree */
  D3: (c, div, G) => rows(c, div, G, {
    wide: (w, s) => 3 * (Math.max(w('RSI', 0.8), w('CVD', 0.8), w('VOL', 0.8), w('ADX', 0.8)) + 0.5 * s) + 0.35 * s + ageRoom(w, s) + 0.3 * s,
    calm: (cc, T) => tiles(cc, T, null), after: tiles,
  }),
  /* D4: the ranges' own room, in their columns: DIV and how many agree in it, filled when closed candles say it, only its dashed outline while not sure; the bright line at its foot burns down with its age (20 candles); its age beside it, where the ranges' stands */
  D4: (c, div, G) => rows(c, div, G, {
    wide: (w, s) => w('RANGE 88', 0.86) + 0.6 * s + 0.4 * s + ageRoom(w, s) + 0.3 * s, calm: noDiv,
    after(cc, T, r) { const { s, x0, y, width } = T, x1 = x0 + width('RANGE 88', 0.86) + 0.6 * s, a = x1 + 0.4 * s, R = 0.24 * s, y0 = y - 0.5 * s, y1 = y + 0.5 * s, ink = inkOf(r.d); T.ground(x0, a + ageRoom(width, s) + 0.2 * s);
      boxed(cc, x0, y0, x1, y1, R); if (r.sure) { cc.fillStyle = FILL[r.d]; cc.fill(); cc.save(); cc.clip(); cc.fillStyle = ink; cc.fillRect(x0, y1 - 0.15 * s, (x1 - x0) * Math.max(0, 1 - r.k / KEEP), 0.15 * s); cc.restore(); } boxed(cc, x0, y0, x1, y1, R); cc.setLineDash(r.sure ? [] : [0.3 * s, 0.17 * s]); cc.strokeStyle = ink; cc.lineWidth = 0.1 * s; cc.stroke(); cc.setLineDash([]);
      T.plain(r.sure ? 'DIV' : 'DIV?', x0 + 0.3 * s, r.sure ? WHITE : ink, 0.86); T.plain(`${r.n}/${r.of}`, x1 - 0.3 * s, r.sure ? WHITE : ink, 0.86, { align: 'right' }); ageAt(T, r, a); },
  }),
};
