/*
 * The second round: designs that take nothing of the candles' room. The picture keeps a narrow black margin at both sides of the chart, clear of the window's round corners, and nothing is ever
 * drawn there: 8.7 px of a phone's 300 px window. All five stand in the right one, upright. On the page's chart the round-number scale goes, under a quarter of its column stays for them, the rest goes to the candles.
 * m: a moment's move (tools/moments.mjs), or null: not live.
 */
const INK = '#ffcf7d', WHITE = '#ffffff', LABEL = '#8d97ab', NA = '#6b7280', COOL = '#8fbdf5', HOT = '#ff9d3c', IDS = ['5m', '15m', '60m'], BIG = 1.33, SMALL = 0.75;
/** Three signs at most wide: 226, 1.0K. */
const short = (v) => (v < 999.5 ? String(Math.round(v)) : v < 9950 ? `${(v / 1000).toFixed(1)}K` : `${Math.round(v / 1000)}K`);
const inkOf = (x) => (x >= BIG ? INK : x <= SMALL ? COOL : WHITE), slim = (line) => Math.round(0.28 * line);
/** The margin's box: x0 … x1 between the candles and the window's edge, from y0 down (under the round corner). */
function rail(c, G) { const x0 = G.right + 0.035 * G.line, x1 = c.canvas.width - 0.045 * G.line; return { x0, x1, w: x1 - x0, cx: (x0 + x1) / 2, y0: G.area.y + 0.3 * G.line, y1: G.area.y + G.area.h - 0.1 * G.line, u: G.line }; }
/** One word centred at (x, y), squeezed (never under 0.72 of its width, then smaller) into w. */
function fit(c, G, str, x, y, size, color, w) { let s = size, k = w / G.measure(c, str, s); if (k < 0.72) { s = (s * k) / 0.72; k = w / G.measure(c, str, s); } k = Math.min(1, k); G.measure(c, str, s); c.save(); c.translate(x, y); c.scale(k, 1); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, 0, 0); c.restore(); }
const box = (c, G, x, y, w, h, r, color) => { G.roundRect(c, x, y, w, h, r); c.fillStyle = color; c.fill(); };

/** F: one line of words turned upright, read from the bottom up. */
const F = (m) => ({ slim, front(c, G) { const R = rail(c, G), s = 0.3 * R.u, parts = IDS.flatMap((id) => [[id.toUpperCase(), LABEL, 0.8 * s, 0.16 * R.u], [m ? short(m.d[id][80]) : '--', m ? (m.gone > m.d[id][80] ? HOT : inkOf(m.size[id])) : NA, s, 0.3 * R.u]]), w = parts.map(([t, , z]) => G.measure(c, t, z)); c.save(); c.translate(R.cx + 0.01 * R.u, R.y0 + w.reduce((a, b, i) => a + b + (i < 5 ? parts[i][3] : 0), 0)); c.rotate(-Math.PI / 2); let x = 0; parts.forEach(([t, color, z, gap], i) => { G.plain(c, t, x, 0, z, color); x += w[i] + gap; }); c.restore(); } });

/** G: three upright gauges, no numbers but one: as high as the move is big, the white notch: the usual one of the last days. */
const Gg = (m) => ({ slim, front(c, G) { const R = rail(c, G), h = 0.95 * R.u, gap = 0.05 * R.u, bw = Math.min(0.1 * R.u, (R.w - 2 * gap) / 3), x0 = R.cx - (3 * bw + 2 * gap) / 2, y = R.y0; IDS.forEach((id, i) => { const x = x0 + i * (bw + gap); box(c, G, x, y, bw, h, bw / 2, 'rgba(255,255,255,0.16)'); if (!m) return; const v = Math.min(1, m.size[id] / 2.5), color = m.gone > m.d[id][80] ? HOT : inkOf(m.size[id]); box(c, G, x, y + h * (1 - v), bw, Math.max(bw, h * v), bw / 2, color); c.fillStyle = '#05070b'; c.fillRect(x - 1, y + h * 0.6 - 2.5, bw + 2, 5); c.fillStyle = WHITE; c.fillRect(x - 1, y + h * 0.6 - 1, bw + 2, 2); });
  fit(c, G, m ? short(m.d['15m'][80]) : '--', R.cx, y + h + 0.2 * R.u, 0.28 * R.u, m ? inkOf(m.size['15m']) : NA, R.w); } });

/** H: on the chart's own prices: where the next 15 minutes end (bright: half of the times, dim: 8 of 10), an arrow where the end is off the chart. */
const H = (m) => ({ slim, front(c, G) { const R = rail(c, G), top = G.area.y + 0.06 * G.line, bottom = G.area.y + G.area.h; if (!m) return; const d = m.d['15m'], y = (v) => Math.min(bottom, Math.max(top, G.py(v))), w = 0.13 * R.u, x = R.x0 + 0.03 * R.u, ink = m.gone > d[80] ? HOT : INK;
  for (const [q, a] of [[80, 0.38], [50, 1]]) { const a0 = y(m.p + d[q]), a1 = y(m.p - d[q]); c.globalAlpha *= a; box(c, G, x, a0, w, Math.max(2, a1 - a0), w / 2, ink); c.globalAlpha /= a; } const yy = y(m.p); c.fillStyle = '#05070b'; c.fillRect(x - 1, yy - 2, w + 2, 4);
  for (const k of [1, -1]) { const v = m.p + k * d[80], out = k > 0 ? G.py(v) < top : G.py(v) > bottom, e = y(v), s = 0.13 * R.u; if (out) { c.fillStyle = ink; c.beginPath(); const t = k > 0 ? e + 0.02 * R.u : e - 0.02 * R.u; c.moveTo(R.x1 - 0.09 * R.u, t); c.lineTo(R.x1 - 0.09 * R.u - s / 1.6, t + k * s); c.lineTo(R.x1 - 0.09 * R.u + s / 1.6, t + k * s); c.fill(); } else { c.fillStyle = ink; c.fillRect(x, e - 1.5, R.w * 0.8, 3); } } } });

/** I: one small place for all three, one after the other, two seconds each (the picture is drawn every second as it is). phase: which. */
const I = (m, phase) => ({ slim, front(c, G) { const R = rail(c, G), i = phase ?? Math.floor((G.ch.left ?? 0) / 2) % 3, id = IDS[i], y = R.y0; fit(c, G, id.toUpperCase(), R.cx, y, 0.22 * R.u, LABEL, R.w); const hot = m && m.gone > m.d[id][80]; fit(c, G, m ? short(m.d[id][80]) : '--', R.cx, y + 0.27 * R.u, 0.3 * R.u, m ? (hot ? HOT : inkOf(m.size[id])) : NA, R.w); IDS.forEach((_, k) => { c.beginPath(); c.arc(R.cx + (k - 1) * 0.11 * R.u, y + 0.49 * R.u, 0.032 * R.u, 0, 7); c.fillStyle = k === i ? WHITE : 'rgba(255,255,255,0.28)'; c.fill(); }); } });

/** J: a column of tiny upright words: 5, 15 and 60 minutes, each its number under it; its last line: how much of this hour's move is gone. The colour tells big, usual or small; a filled plate: price is past it. */
const J = (m, slots) => ({ slim, front(c, G) { const R = rail(c, G), u = R.u, a = 0.18 * u, b = 0.28 * u, step = 0.47 * u; let y = R.y0; for (const id of IDS) { const hot = m && m.gone > m.d[id][80]; if (hot) box(c, G, R.x0 - 0.01 * u, y - 0.12 * u, R.w + 0.02 * u, 0.45 * u, 0.07 * u, HOT); fit(c, G, id.toUpperCase(), R.cx, y, a, hot ? '#1a1206' : LABEL, R.w - 0.04 * u); fit(c, G, m ? short(m.d[id][80]) : '--', R.cx, y + 0.2 * u, b, m ? (hot ? '#1a1206' : inkOf(m.size[id])) : NA, R.w - 0.03 * u); y += step; }
    const h = 0.3 * u, w = 0.11 * u, x = R.cx - w / 2, v = m ? Math.min(1, m.hour.used) : 0; y -= 0.06 * u; box(c, G, x, y, w, h, w / 2, 'rgba(255,255,255,0.2)'); if (v) box(c, G, x, y + h * (1 - v), w, Math.max(w, h * v), w / 2, m.hour.used >= 1 ? HOT : '#c9d2e3'); y += h;
    if (slots) slots.count = places(c, G, R, y + 0.06 * u, y - R.y0 + 0.12 * u); } });
/** The room left for engines to come, blocks as high as J's, in both margins (only for the picture that shows it). */
function places(c, G, R, from, h) { let n = 2; const L = { x0: 0.045 * G.line, x1: G.area.x - 0.035 * G.line }; const one = (x0, x1, y) => { G.roundRect(c, x0 + 1, y, x1 - x0 - 2, h, 0.08 * R.u); c.fillStyle = 'rgba(79,176,255,0.16)'; c.fill(); c.setLineDash([5, 4]); c.strokeStyle = '#4fb0ff'; c.lineWidth = 1.6; c.stroke(); c.setLineDash([]); fit(c, G, String(n++), (x0 + x1) / 2, y + h / 2, 0.3 * R.u, '#4fb0ff', x1 - x0); }; for (let y = from; y + h <= R.y1 + 4; y += h + 0.06 * R.u) one(R.x0, R.x1, y); for (let y = R.y0 - 0.12 * R.u; y + h <= R.y1 + 4; y += h + 0.06 * R.u) one(L.x0, L.x1, y); return n - 2; }
export const RAILS = { F, G: Gg, H, I, J };
