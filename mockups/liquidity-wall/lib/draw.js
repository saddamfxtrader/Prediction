/*
 * The designs of the Liquidity Wall. m: a moment (.data/moments.json: wall = { walls, ended, book, grid, t0 } of tools/walls.py), G: the places of the app's own picture (tools/server.mjs).
 * One colour, ice blue, for both sides: a wall says WHERE an order waits, not which way price goes (README.md: it did not hold, pull or point). Shown: walls that have stood 30 minutes or more, within 3 ATR, the nearest above and below.
 */
export const INK = { wall: '#8fd3ff', fresh: 'rgba(143,211,255,0.5)', gone: '#8b93a5', plate: 'rgba(5,7,11,0.88)' }, OLD = 30;
const btc = (w) => String(Math.max(1, Math.round(w.btc))), time = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? `${m % 60}m` : ''}` : `${m}m`), mid = (w) => (w.p0 + w.p1) / 2;
export const nearest = (m) => [1, -1].map((s) => m.wall.walls.filter((w) => w.side === s && w.age >= OLD).sort((a, b) => a.far - b.far)[0]).filter(Boolean);
export const pulled = (m) => m.wall.ended.filter((w) => w.how === 'pulled' && w.ago <= 10 && !m.wall.walls.some((x) => x.p0 === w.p0 && x.age >= OLD)).slice(0, 1);
const inside = (G, y) => y > G.area.y + 0.04 * G.line && y < G.area.y + G.area.h - 0.04 * G.line, hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0, thick = (G, w, least = 0.07) => Math.max(least * G.line, Math.abs(G.py(w.p0) - G.py(w.p1))), long = (w, k = 1) => k * Math.min(1, 0.35 + 0.65 * Math.sqrt(w.btc / 40));
function arrow(c, x, y, s, up, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - (up ? s : -s)); c.lineTo(x - 0.8 * s, y + (up ? 0.6 * s : -0.6 * s)); c.lineTo(x + 0.8 * s, y + (up ? 0.6 * s : -0.6 * s)); c.closePath(); c.fill(); }
export const DESIGNS = {
  /** Notches alone, in the margin right of the candles, over the Expected Move's bar. */
  D1: { front(c, G, m) { for (const w of nearest(m)) { const y = G.py(mid(w)); if (!inside(G, y)) continue; const h = thick(G, w, 0.09), x = G.right + 0.01 * G.line; c.fillStyle = '#05070b'; c.fillRect(x, y - h / 2 - 0.02 * G.line, G.width - x, h + 0.04 * G.line); c.fillStyle = INK.wall; c.fillRect(x, y - h / 2, G.width - x, h); } } },
  /** A line from where the wall began, and a plate on it: how much, since when. */
  D2: {
    back(c, G, m) { for (const w of nearest(m)) { const y = G.py(mid(w)); if (!inside(G, y)) continue; const n = Math.ceil(w.age / 5), x = Math.max(G.area.x, G.right - n * G.slot); c.fillStyle = INK.wall; c.globalAlpha = 0.75; c.fillRect(x, y - 0.03 * G.line, G.right - x, 0.06 * G.line); c.globalAlpha = 1; } },
    front(c, G, m) { for (const w of nearest(m)) { const y = G.py(mid(w)); if (!inside(G, y)) continue; const s = 0.3 * G.line, h = 0.42 * G.line, t = `WALL ${btc(w)} BTC`, u = time(w.age), a = G.measure(c, t, s), b = G.measure(c, u, 0.85 * s), W = a + b + 0.42 * G.line, x = G.right - W - 0.08 * G.line; G.roundRect(c, x, y - h / 2, W, h, 0.1 * G.line); c.fillStyle = INK.plate; c.fill(); c.lineWidth = 0.03 * G.line; c.strokeStyle = INK.wall; c.stroke(); G.text(c, t, x + 0.13 * G.line, y, s, INK.wall); G.text(c, u, x + 0.13 * G.line + a + 0.14 * G.line, y, 0.85 * s, '#c3cbd9'); } },
  },
  /** The book's past behind the candles: every step with a big order, candle by candle, the brighter the bigger. */
  D3: { back(c, G, m) { const day = Date.parse(m.at.slice(0, 10)), at = new Map(G.objs.map((o, k) => [o.t, k])); c.save(); c.beginPath(); c.rect(G.area.x, G.area.y, G.right - G.area.x, G.area.h); c.clip(); m.wall.grid.forEach((col, i) => { const k = at.get(day + (m.wall.t0 + 5 * i) * 6e4); if (k === undefined) return; const x = G.midOf(k) - G.slot / 2; for (const [p, , v] of col) { const y = G.py(p + 10), h = Math.max(1.5, G.py(p) - y); c.globalAlpha = Math.min(0.72, 0.1 + 0.62 * Math.sqrt(Math.max(0, v - 15) / 150)); c.fillStyle = v > 110 ? '#ffe9a8' : v > 55 ? '#8fd3ff' : '#3f7fd0'; c.fillRect(x, y, G.slot + 0.6, h); } }); c.restore(); } },
  /** All that waits now, as a profile from the chart's right end, behind the candles. */
  D4: { back(c, G, m) { const top = Math.max(...m.wall.book.map((b) => b[2]).sort((a, b) => a - b).slice(0, -1)), w1 = 1.9 * G.line, old = new Set(nearest(m).map((w) => w.p0)); for (const [p, , q] of m.wall.book) { const y = G.py(p + 10), h = Math.max(1, G.py(p) - y - 0.6); if (!inside(G, y) || !inside(G, y + h)) continue; const w = Math.max(1, w1 * Math.min(1, Math.sqrt(q / top))); c.globalAlpha = old.has(p) ? 0.95 : 0.34; c.fillStyle = INK.wall; c.fillRect(G.right - w, y, w, h); } c.globalAlpha = 1; } },
  /** A tile under the Footprint: ▲ how much above, ▼ how much below, and how far. */
  D5: { front(c, G, m) { const L = G.line, W = nearest(m), x = 0.12 * L, w = 0.62 * L, h = 0.95 * L, y = Math.min(G.area.y + (0.29 + 8 * 0.42 + 0.09 + 0.07 + 0.6 + 0.12) * L, G.area.y + G.area.h - h); if (!W.length) return; G.roundRect(c, x, y, w, h, 0.09 * L); c.fillStyle = INK.plate; c.fill(); c.lineWidth = 0.028 * L; c.strokeStyle = INK.wall; c.stroke();
    [1, -1].forEach((s, i) => { const q = W.find((a) => a.side === s), cy = y + (0.25 + 0.46 * i) * L; arrow(c, x + 0.11 * L, cy, 0.06 * L, s > 0, q ? INK.wall : INK.gone); G.text(c, q ? btc(q) : '–', x + 0.21 * L, cy - (q ? 0.05 * L : 0), 0.28 * L, q ? '#fff' : INK.gone, { maxW: 0.38 * L }); if (q) G.text(c, `${q.far.toFixed(1)}`, x + 0.21 * L, cy + 0.15 * L, 0.17 * L, '#aeb6c6'); }); } },
  /** The recommended one: a short thick stub on the wall's price at the chart's right end, behind the candles, and a small number: BTC. The bigger, the longer. Pulled away unmet in the last ten minutes: hollow, grey, the number struck through. */
  D6: {
    back(c, G, m) { for (const [w, gone] of [...nearest(m).map((w) => [w, false]), ...pulled(m).map((w) => [w, true])]) { const y = G.py(mid(w)); if (!inside(G, y)) continue; const h = thick(G, w, 0.08), n = long(w, 1.15 * G.line), lw = Math.max(1.5, 0.025 * G.line); if (gone) { c.setLineDash([0.07 * G.line, 0.05 * G.line]); c.lineWidth = lw; c.strokeStyle = INK.gone; c.strokeRect(G.right - n, y - h / 2, n - lw / 2, h); c.setLineDash([]); } else { c.fillStyle = INK.wall; c.fillRect(G.right - n, y - h / 2, n, h); } } },
    front(c, G, m) {
      const s = 0.29 * G.line, box = []; for (const [w, gone] of [...nearest(m).map((w) => [w, false]), ...pulled(m).map((w) => [w, true])]) {
        const y = G.py(mid(w)), t = btc(w), tw = G.measure(c, t, s), col = gone ? INK.gone : INK.wall, x1 = G.right - 0.05 * G.line, h = thick(G, w, 0.08);
        if (!inside(G, y)) { if (gone) continue; const up = y < G.area.y + G.area.h / 2, cy = up ? G.area.y + 0.24 * G.line : G.area.y + G.area.h - 0.2 * G.line; arrow(c, x1 - 0.08 * G.line, cy, 0.09 * G.line, up, col); G.rimmed(c, t, x1 - 0.22 * G.line, cy, s, col, { align: 'right' }); box.push({ x0: x1 - tw - 0.3 * G.line, x1, y0: cy - s / 2, y1: cy + s / 2 }); continue; }
        const at = (cy, x = x1) => ({ x0: x - tw, x1: x, y0: cy - 0.42 * s, y1: cy + 0.42 * s }), d = h / 2 + 0.5 * s, out = w.side > 0 ? -1 : 1, free = (b) => ![...G.taken, ...box].some((r) => hits(b, r)) && b.y0 > G.area.y && b.y1 < G.area.y + G.area.h, b = [at(y + out * d), at(y - out * d), at(y, G.right - long(w, 1.15 * G.line) - 0.06 * G.line)].find(free); if (!b) continue;
        box.push(b); G.rimmed(c, t, b.x1, (b.y0 + b.y1) / 2, s, col, { align: 'right' }); if (gone) { c.fillStyle = col; c.fillRect(b.x0 - 0.03 * G.line, (b.y0 + b.y1) / 2 - 0.015 * G.line, tw + 0.06 * G.line, 0.035 * G.line); }
      }
    },
  },
};
export const design = (name, m) => { const d = DESIGNS[name]; if (!d || !m) return null; const wrap = (f) => f && ((c, G) => { c.save(); f(c, G, m); c.restore(); }); return { back: wrap(d.back), front: wrap(d.front) }; };
