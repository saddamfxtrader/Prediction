/*
 * Mockup: how sure each trend line's side is, in percent, at the head of the line. The numbers are the engine's own chances of the newest
 * finished candle (src/analyzers/trendSure.js `up`, `down`); nothing is computed anew. Called from the served copies of pipDraw.js and
 * adxCard.js (../tools/server.mjs): chart(c, at, plan, kit) over the chart, chip(...) in the three chips of the card (true: the word is still to be written).
 * One language in every design: a line with a side has its colour, white: CONFIRMED, grey: under 50 (the side is as likely wrong or sideways as right);
 * a line without a side: a grey arrow and the chance of the likelier side from 40 on, else nothing. The chance of sideways is never said: for Main it says too much.
 */
const LOW = 50, LEAN = 40, DEPTHS = ['micro', 'middle', 'main'];
const css = (a) => `rgb(${a.map(Math.round).join()})`, mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** What a depth's head says: { side, p: 1 … 99, on: the line has that side, sure, low } or null. */
export function said(q) {
  if (!q || !Number.isFinite(q.up) || !Number.isFinite(q.down)) return null;
  const side = q.side || (q.up >= q.down ? 1 : -1), p = clamp(Math.round(100 * (side > 0 ? q.up : q.down)), 1, 99);
  if (!q.side && p < LEAN) return null;
  return { side, p, on: Boolean(q.side), sure: q.confirmed === true, low: !q.side || p < LOW };
}
const inkOf = (s, C) => (s.sure ? C.sure : s.low ? css(mix(C.bg, C[0], 0.95)) : css(mix(C[s.side], [255, 255, 255], 0.28)));
/** A number with a small % behind it, its middle at x: → its width. rim: the dark edge that keeps it readable over what is behind it. */
function percent(c, s, x, y, size, ink, { font, bg, rim = 0.26, sign = true, draw = true, arrow = !s.on }) {
  const aw = arrow ? 0.62 * size : 0; c.save(); c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round';
  c.font = font(size); const a = c.measureText(String(s.p)).width; c.font = font(0.62 * size); const b = sign ? c.measureText('%').width : 0, w = aw + a + b, x0 = x - w / 2;
  if (draw) {
    c.strokeStyle = bg; c.fillStyle = ink;
    if (aw) { const r = 0.25 * size, m = x0 + r, k = s.side; const tri = () => { c.beginPath(); c.moveTo(m, y - k * r * 0.95); c.lineTo(m + r, y + k * r * 0.8); c.lineTo(m - r, y + k * r * 0.8); c.closePath(); }; if (rim) { tri(); c.lineWidth = rim * size; c.stroke(); } tri(); c.fill(); }
    for (const [t, z, tx, ty] of [[String(s.p), size, x0 + aw, y], ...(sign ? [['%', 0.62 * size, x0 + aw + a, y + 0.13 * size]] : [])]) { c.font = font(z); if (rim) { c.lineWidth = rim * size; c.strokeText(t, tx, ty); } }
    for (const [t, z, tx, ty] of [[String(s.p), size, x0 + aw, y], ...(sign ? [['%', 0.62 * size, x0 + aw + a, y + 0.13 * size]] : [])]) { c.font = font(z); c.fillText(t, tx, ty); }
  }
  c.restore(); return w;
}
/** Per depth the head of its line: the newest finished candle's point, the way the line comes to it, and what is said there. */
function heads(at, plan) {
  let last = plan.points.length - 1; while (last >= 0 && (!plan.points[last].row || plan.points[last].row.ahead)) last--;
  if (last < 0) return []; const row = plan.points[last].row;
  return DEPTHS.map((d) => { const s = said(row[d]); if (!s) return null; const lane = row[d].side || row[d].last || 1, t = at.find((x) => x.d === d && x.lane === lane); return { d, s, lane, last, pts: t.pts }; }).filter(Boolean);
}
const SIZE = { micro: 0.29, middle: 0.31, main: 0.35 };
/** The y of a line at x (its points; where the line has none, the nearest point that has one). */
function yAt(pts, x, last) { let i = last; while (i > 0 && pts[i].x > x) i--; const a = pts[i], b = pts[Math.min(last, i + 1)]; const ok = (p) => p.t; if (ok(a) && ok(b)) return a.y + (b.y - a.y) * clamp((x - a.x) / Math.max(1, b.x - a.x), 0, 1); let j = i; while (j < last && !ok(pts[j])) j++; return pts[j].y; }

/**
 * In the line: the number stands in it as a height does in a map's contour, as near to its head as it is free (right beside the line where that is nearer): not on a mark of a line, not on
 * another number, not under what stands on the chart (kit.taken: the words, tiles and plates that are already there; they never move for it).
 */
function inLine(c, at, plan, kit) {
  const { slot, line, area, right } = plan.G, C = at.inks, bg = css(C.bg), put = [];
  const marks = [], lines = []; for (const t of at) t.pts.forEach((p, i) => { if (p.t?.dot || p.t?.fast) { const r = (p.t.fast ? 0.2 : 0.1) * line; marks.push({ x0: p.x - r, x1: p.x + r, y0: p.y - r, y1: p.y + r }); } const n = t.pts[i + 1]; if (p.t && n?.t && n.t.kind !== 'none') for (const f of [0, 0.5]) lines.push({ t, x: p.x + f * (n.x - p.x), y: p.y + f * (n.y - p.y) }); });
  for (const h of heads(at, plan)) {
    const size = SIZE[h.d] * line, w = percent(c, h.s, 0, 0, size, '', { ...kit, bg, draw: false }), hh = 0.42 * size, from = h.pts[h.last].x - w / 2 - 0.16 * line, own = at.find((t) => t.pts === h.pts), A = size * size;
    const over = (a, b, m) => Math.max(0, Math.min(a.x1, b.x1 + m) - Math.max(a.x0, b.x0 - m)) * Math.max(0, Math.min(a.y1, b.y1 + m) - Math.max(a.y0, b.y0 - m));
    let best = null; for (let k = 0; k <= 20; k++) for (const off of [0, 0.36]) { // in the line, or right beside it on its outer side (inside it would read as the next line's); further from the head only when neither is free
      const x = from - (k * slot) / 2, y = yAt(h.pts, x, h.last) + h.lane * off * line, b = { x, y, x0: x - w / 2, x1: x + w / 2, y0: y - hh, y1: y + hh };
      let q = (0.03 * k + (off ? 0.1 : 0)) * A; if (best && q >= best.q) continue;
      for (const t of [...kit.taken, ...put]) q += 3 * over(b, t, 0); for (const t of marks) q += 2 * over(b, t, 0.03 * line); for (const g of lines) if ((off || g.t !== own) && g.x > b.x0 && g.x < b.x1 && g.y > b.y0 - 0.04 * line && g.y < b.y1 + 0.04 * line) q += 0.3 * A;
      if (b.y0 < area.y || b.y1 > area.y + area.h || b.x1 > right) q += 3 * A; if (!best || q < best.q) best = { ...b, q, off };
    }
    put.push(best); percent(c, h.s, best.x, best.y, size, inkOf(h.s, C), { ...kit, bg, rim: best.off ? 0.26 : 0.42 });
  }
}
/** Rows at the right edge, one per line, as near to its head as they fit without touching: the order is always Micro, Middle, Main away from the candles. */
function stacked(H, gap, area) {
  const out = []; for (const lane of [1, -1]) { let prev = null; for (const h of H.filter((x) => x.lane === lane)) { let y = h.y; if (prev) y = lane > 0 ? Math.max(y, prev.y + gap) : Math.min(y, prev.y - gap); prev = { ...h, y }; out.push(prev); } }
  for (const lane of [1, -1]) { const q = out.filter((x) => x.lane === lane).reverse(); let edge = lane > 0 ? area.y + area.h - gap / 2 : area.y + gap / 2; for (const h of q) { h.y = lane > 0 ? Math.min(h.y, edge) : Math.max(h.y, edge); edge = h.y - lane * gap; } } return out;
}
/** Beside the head: on the outer side of the line's end, at the chart's right edge. */
function beside(c, at, plan, kit) {
  const { line, area, right } = plan.G, C = at.inks, bg = css(C.bg), H = heads(at, plan).map((h) => ({ ...h, y: h.pts[h.last].y + h.lane * 0.27 * line }));
  for (const h of stacked(H, 0.36 * line, area)) { const size = 0.34 * line, w = percent(c, h.s, 0, 0, size, '', { ...kit, bg, draw: false }); percent(c, h.s, right - w / 2 - 0.05 * line, h.y, size, inkOf(h.s, C), { ...kit, bg }); }
}
/** Tags: a dark plate at the right edge, filled from the left as far as the side is sure. */
function tags(c, at, plan, kit) {
  const { line, area, right } = plan.G, C = at.inks, bg = css(C.bg), W = 0.98 * line, hh = 0.38 * line, H = heads(at, plan).map((h) => ({ ...h, y: h.pts[h.last].y }));
  for (const h of stacked(H, hh + 0.05 * line, area)) { const x = right - W, y = h.y - hh / 2, tone = h.s.low ? C[0] : C[h.s.side]; kit.roundRect(c, x, y, W, hh, 0.1 * line); c.fillStyle = bg; c.fill(); c.save(); kit.roundRect(c, x, y, W, hh, 0.1 * line); c.clip(); c.fillStyle = css(mix(C.bg, tone, 0.18)); c.fillRect(x, y, W, hh); c.fillStyle = css(mix(C.bg, tone, h.s.low ? 0.4 : 0.55)); c.fillRect(x, y, (W * h.s.p) / 100, hh); c.restore(); kit.roundRect(c, x, y, W, hh, 0.1 * line); c.strokeStyle = h.s.sure ? C.sure : css(mix(C.bg, tone, 0.9)); c.lineWidth = Math.max(1.5, 0.03 * line); c.stroke(); percent(c, h.s, x + W / 2, h.y, 0.32 * line, h.s.sure ? C.sure : '#eef2f9', { ...kit, bg, rim: 0 }); }
}
/** All nine in the card, the word stays: each mark a little smaller and right behind it its number, where the marks and the strength were; the strength goes (the line's width and the chip's tint tell it). */
function row(c, q, { cx, cw, y, h, u, mark, T, font }) {
  const M = [0.21, 0.25, 0.31], z = 0.31 * u, gap = 0.12 * u, near = 0.035 * u, S = DEPTHS.map((d) => said(q[d])), wide = S.map((s, j) => 1.2 * M[j] * u + (s ? near + percent(c, s, 0, 0, z, '', { font, bg: '', sign: false, arrow: false, draw: false }) : 0)), k = Math.min(1, (cw - 0.12 * u) / (wide[0] + wide[1] + wide[2] + 2 * gap));
  let x = cx + (cw - k * (wide[0] + wide[1] + wide[2] + 2 * gap)) / 2;
  DEPTHS.forEach((d, j) => { const s = S[j], m = 1.2 * M[j] * u * k, my = y + 0.34 * h; mark(x + m / 2, my, M[j] * u * k, d); if (s) { const w = percent(c, s, 0, 0, z * k, '', { font, bg: '', sign: false, arrow: false, draw: false }); percent(c, s, x + m + near * k + w / 2, my + 0.02 * u, z * k, s.sure ? T.sure : s.low ? T.na : T.text, { font, bg: '', rim: 0, sign: false, arrow: false }); } x += k * (wide[j] + gap); });
  return true;
}
/** All nine in the card: under each of the three marks its number, in the word's place; the strength goes. */
function nine(c, q, { cx, cw, y, h, u, mark, T, font }) {
  const at = [0.18, 0.5, 0.82], size = [0.26, 0.32, 0.38];
  DEPTHS.forEach((d, j) => { const x = cx + at[j] * cw, s = said(q[d]); mark(x, y + 0.29 * h, size[j] * u, d); if (s) percent(c, s, x, y + 0.75 * h, 0.31 * u, s.sure ? T.sure : s.low ? T.na : T.text, { font, bg: '', rim: 0, sign: false, arrow: false }); else { c.fillStyle = T.na; c.fillRect(x - 0.09 * u, y + 0.73 * h, 0.18 * u, 0.04 * u); } });
}
export const DESIGNS = { A: { chart: inLine }, B: { chart: beside }, C: { chart: tags }, D: { chip: nine }, E: { chip: row }, R: { chart: inLine, chip: row } };
