/*
 * Six small designs of the break's watch (lib/watch.mjs): only what has happened, nothing foretold. L: the breaks shown, the newest first. Watched: violet; it came back: FAKE, grey with a white cross; all six stayed: HELD, white.
 * No green or red (they are the candles'), no arrow that could be read as advice.
 */
const LINE = '#b48cff', SOFT = '#c7b3f2', DIM = '#7d6ba6', WHITE = '#ffffff', GREY = '#9aa1b3', PLATE = 'rgba(16,13,26,0.86)', M5 = 300_000, AHEAD = 6;
const tone = (w) => (w.word === 'HELD' ? WHITE : w.word === 'FAKE' ? GREY : LINE);
const dot = (c, x, y, r, color, full = true) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (full) { c.fillStyle = color; c.fill(); } else { c.lineWidth = 0.42 * r; c.strokeStyle = color; c.stroke(); } };
const cross = (c, x, y, r, w, color) => { c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x - r, y + r); c.lineTo(x + r, y - r); c.lineWidth = w; c.strokeStyle = color; c.lineCap = 'round'; c.stroke(); c.lineCap = 'butt'; };
const tick = (c, x, y, r, w, color) => { c.beginPath(); c.moveTo(x - r, y); c.lineTo(x - 0.25 * r, y + 0.75 * r); c.lineTo(x + r, y - 0.8 * r); c.lineWidth = w; c.strokeStyle = color; c.lineCap = 'round'; c.stroke(); c.lineCap = 'butt'; };
/** Where a break lies: x of its candle and of the candle n closes later (that may still be to come: inside the chart only), y of its price; null off the chart. */
function place(G, w) { const i = G.objs.findIndex((b) => b.t === w.t), y = G.py(w.price); if (i < 0 || !(y > G.area.y) || !(y < G.area.y + G.area.h)) return null; const at = (n) => G.midOf(i + n); return { y, at, i, inside: (n) => at(n) <= G.right }; }
const plate = (c, G, x0, y0, x1, y1, r, rim) => { G.roundRect(c, x0, y0, x1 - x0, y1 - y0, r); c.fillStyle = PLATE; c.fill(); if (rim) { c.strokeStyle = rim; c.lineWidth = Math.max(1.5, 0.02 * G.line); c.stroke(); } };
/** The beads: a thin line from the breaking candle on, a bead at every close beyond; it ends in a cross (came back) or a tick (six stayed). */
function beads(c, G, w, word = false) {
  const p = place(G, w); if (!p) return; const u = G.line, r = Math.min(0.2 * G.slot, 0.062 * u), h = Math.max(1.5, 0.028 * u), last = w.n, x0 = p.at(0) - 0.4 * G.slot, x1 = p.at(last), ink = tone(w), a = c.globalAlpha;
  c.fillStyle = 'rgba(5,6,10,0.75)'; c.fillRect(x0 - h, p.y - 1.6 * h, x1 - x0 + 2 * h, 3.2 * h); c.fillStyle = ink; c.fillRect(x0, p.y - h / 2, x1 - x0, h);
  for (let n = 0; n <= last; n++) { if (w.word && n === last) break; dot(c, p.at(n), p.y, r + h * 0.7, 'rgba(5,6,10,0.9)'); dot(c, p.at(n), p.y, r, ink); }
  if (w.word) { dot(c, x1, p.y, 2.5 * r, 'rgba(5,6,10,0.92)'); (w.word === 'FAKE' ? cross : tick)(c, x1, p.y, 1.35 * r, 0.8 * r, WHITE); }
  if (word && w.word) { const s = 0.24 * u, tw = G.measure(c, w.word, s), below = w.side < 0 ? 1 : -1, y = Math.min(G.area.y + G.area.h - 0.6 * s, Math.max(G.area.y + 0.6 * s, p.y - below * (2.5 * r + 0.62 * s))), x = Math.min(G.right - tw, Math.max(G.area.x, x1 - tw / 2)); plate(c, G, x - 0.05 * u, y - 0.6 * s, x + tw + 0.05 * u, y + 0.6 * s, 0.06 * u); G.text(c, w.word, x, y, s, w.word === 'FAKE' ? '#dfe3ec' : WHITE); }
  c.globalAlpha = a;
}
const W1 = (L) => (c, G) => { for (const w of [...L].reverse()) beads(c, G, w); };
/** W2: one more row at the top left: the broken price, six cells, the word. */
const W2 = (L) => (c, G) => { const w = L[0], u = G.line, s = 0.27 * u, y = Math.max(G.area.y, ...G.rows.slice(0, 3).map((o) => o.y1)) + 0.26 * u; let x = G.area.x; x += G.text(c, 'BRK', x, y, s, GREY) + 0.1 * u; x += G.text(c, Math.round(w.price).toLocaleString('en-US'), x, y, s, SOFT) + 0.12 * u; for (let n = 0; n < AHEAD; n++) { c.fillStyle = n < (w.word === 'FAKE' ? w.n - 1 : w.n) ? tone(w) : 'rgba(180,140,255,0.22)'; c.fillRect(x, y - 0.1 * u, 0.1 * u, 0.2 * u); x += 0.13 * u; } if (w.word) G.text(c, w.word, x + 0.06 * u, y, s, WHITE); };
/** W3: a small tag at the chart's right end, at the broken price, over the Expected Move's bar. */
const W3 = (L) => (c, G) => { const u = G.line, s = 0.25 * u; for (const w of [...L].reverse()) { const y = G.py(w.price); if (!(y > G.area.y && y < G.area.y + G.area.h)) continue; const t = w.word ?? `${w.n}/${AHEAD}`, tw = G.measure(c, t, s), x1 = G.width - 0.03 * u, x0 = x1 - tw - 0.12 * u; plate(c, G, x0, y - 0.17 * u, x1, y + 0.17 * u, 0.07 * u, tone(w)); G.text(c, t, x0 + 0.06 * u, y, s, w.word ? WHITE : SOFT); } };
/** W4: a small round badge at the breaking candle: how many closes stayed, then a cross or a tick. */
const W4 = (L) => (c, G) => { const u = G.line; for (const w of [...L].reverse()) { const p = place(G, w); if (!p) continue; const b = G.objs[p.i], r = 0.17 * u, x = p.at(0), y = Math.min(G.area.y + G.area.h - r, Math.max(G.area.y + r, w.side > 0 ? G.py(b.l) + 1.35 * r : G.py(b.h) - 1.35 * r)); dot(c, x, y, r, PLATE); dot(c, x, y, r, tone(w), false); if (w.word) (w.word === 'FAKE' ? cross : tick)(c, x, y, 0.42 * r, 0.26 * r, WHITE); else G.text(c, String(w.n), x, y, 0.25 * u, WHITE, { align: 'center' }); } };
/** W5: a bar on the broken price that grows with every close: six candles long when it is held; cut off and grey when price came back. */
const W5 = (L) => (c, G) => { const u = G.line, h = 0.09 * u; for (const w of [...L].reverse()) { const p = place(G, w); if (!p) continue; const x0 = p.at(0) - G.slot / 2, x1 = p.at(w.word === 'FAKE' ? w.n - 1 : w.n) + G.slot / 2, end = Math.min(G.right, p.at(AHEAD) + G.slot / 2); c.fillStyle = 'rgba(180,140,255,0.16)'; if (!w.word) c.fillRect(x0, p.y - h / 2, end - x0, h); c.fillStyle = tone(w); c.fillRect(x0, p.y - h / 2, x1 - x0, h); if (w.word === 'FAKE') cross(c, x1 + 0.1 * u, p.y, 0.065 * u, 0.04 * u, WHITE); } };
/** W6: the beads, and the word itself when it is judged. */
const W6 = (L) => (c, G) => { for (const w of [...L].reverse()) beads(c, G, w, true); };
export const DESIGNS = { W1, W2, W3, W4, W5, W6 };
export const design = (name, L) => (name && L?.length ? { [name === 'W3' ? 'front' : 'mid']: DESIGNS[name](L) } : null);
