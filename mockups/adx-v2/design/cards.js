/*
 * The mockups' card: the line of M1 · M5 · M15 trend strength (in the place of pipDraw.js trendRow), one line high like the
 * RSI and FLOW lines above it. At its left the one answer (as wide as their state chips), then M1 · M5 · M15.
 * card: { M1, M5, M15: { micro, middle, main (lib/state.js), word, side } or null, bias: { side, why } }.
 */
const id = new URL(import.meta.url).searchParams.get('d') ?? 'A';
export const CARD_H = 1;
const T = { bull: '#12b5a0', bear: '#ff5c5c', na: '#8a93a6', warn: '#f5b83d', text: '#f2f5fa', label: '#7f8aa3' }, DEPTHS = ['micro', 'middle', 'main'], ROW = ['M1', 'M5', 'M15'];
const tone = (s) => T[s > 0 ? 'bull' : s < 0 ? 'bear' : 'na'];
const alpha = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const font = (s) => `800 ${s.toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const measure = (c, s, size) => { c.font = font(size); return c.measureText(s).width; };
function text(c, s, x, y, size, color, align = 'left', maxW = Infinity) { const w = measure(c, s, size); if (w > maxW) { size *= maxW / w; c.font = font(size); } c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y); return Math.min(w, maxW); }
function box(c, x, y, w, h, r, fill, edge = null, dash = null, lw = 2) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.setLineDash(dash ?? []); c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); c.setLineDash([]); } }

/** A depth as one mark of size s: ▲ ▼ on (amber edge: weakening), hollow amber: ending, hollow in its colour: forming, a bar: sideways. */
function mark(c, x, y, s, q) {
  const side = q.side || q.to, up = side > 0, w = 0.6 * s, h = 0.52 * s;
  if (!side) { c.fillStyle = alpha(T.na, 0.75); c.beginPath(); c.roundRect(x - 0.42 * s, y - 0.09 * s, 0.84 * s, 0.18 * s, 0.09 * s); c.fill(); return; }
  const path = (k) => { c.beginPath(); c.moveTo(x, y + (up ? -h : h) * k); c.lineTo(x + w * k, y + (up ? h : -h) * k); c.lineTo(x - w * k, y + (up ? h : -h) * k); c.closePath(); };
  c.lineJoin = 'round'; c.lineWidth = Math.max(2, 0.14 * s);
  if (q.side && q.phase !== 'ending') { path(1); c.fillStyle = tone(side); c.fill(); if (q.phase === 'weakening') { path(0.92); c.strokeStyle = T.warn; c.stroke(); } } else { path(0.85); c.strokeStyle = q.side ? T.warn : tone(side); if (!q.side) c.setLineDash([0.16 * s, 0.13 * s]); c.stroke(); c.setLineDash([]); }
}
/** The answer: BULL SIDE ONLY, BEAR SIDE ONLY or WAIT, and why. */
function answer(c, b, x, y, w, h, line, small = false) {
  const word = b.side > 0 ? 'BULL SIDE ONLY' : b.side < 0 ? 'BEAR SIDE ONLY' : 'WAIT', col = b.side ? tone(b.side) : T.warn, pad = 0.2 * line;
  box(c, x, y, w, h, 0.2 * line, alpha(b.side ? col : T.na, b.side ? 0.3 : 0.14), b.side ? col : null, null, 0.035 * line);
  const s = small ? 0.34 : 0.42, m = 0.34 * line; let a = x + pad;
  if (b.side) { mark(c, a + 0.17 * line, y + h / 2, m, { side: b.side, phase: 'steady' }); } else { c.fillStyle = col; for (const q of [-1, 1]) c.fillRect(a + 0.17 * line + q * 0.085 * line - 0.04 * line, y + h / 2 - 0.16 * line, 0.08 * line, 0.32 * line); }
  a += 0.52 * line; const room = x + w - a - 0.1 * line;
  text(c, word, a, y + 0.35 * h, s * line, b.side ? T.text : col, 'left', room);
  text(c, b.why, a, y + 0.74 * h, 0.3 * line, b.side ? T.label : T.text, 'left', room);
}

export function cardRow(c, card, r, line) {
  globalThis.seenCard = { r, line, m: c.getTransform() }; // for a picture of the card alone
  c.save();
  const y = r.y + 0.04 * line, h = r.h - 0.08 * line, L = 5.45 * line, gap = 0.2 * line, lab = 0.32 * line, mid = y + h / 2, rad = 0.2 * line;
  const small = id === 'B', W = r.w, K = Math.min(1, W / ((small ? 13.2 : 14.9) * line)), ln = line * K, right = r.x + W;
  const lw = 0.72 * ln, ansW = (small ? 4.6 : 5.45) * ln, ansX = r.x;
  answer(c, card.bias, ansX, y, ansW, h, ln, small);
  let x = r.x + ansW + gap; const cell = (right - x - 2 * gap * K) / 3;
  for (const tf of ROW) {
    const q = card[tf], cx = x + lw, cw = cell - lw, side = q?.main.side ?? 0, run = q && (q.main.phase === 'ending' || q.main.phase === 'weakening');
    text(c, tf, x + lw - 0.1 * ln, mid, lab * K, T.label, 'right');
    const shade = side ? alpha(tone(side), 0.1 + 0.34 * Math.min(1, (q.main.strength ?? 0) / 95)) : alpha(T.na, 0.12);
    box(c, cx, y, cw, h, rad, q ? shade : null, q ? (id !== 'C' && q.main.phase === 'ending' ? T.warn : null) : alpha(T.na, 0.6), q ? null : [6, 5], 0.035 * ln);
    if (!q) { text(c, '––', cx + cw / 2, mid, 0.4 * ln, T.na, 'center'); x += cell + gap * K; continue; }
    if (id === 'A') { // three marks over three strengths
      DEPTHS.forEach((d, j) => { const a = cx + cw * (0.19 + 0.31 * j), s = q[d]; mark(c, a, y + 0.32 * h, [0.26, 0.31, 0.38][j] * ln, s); text(c, s.side ? String(s.strength) : '–', a, y + 0.75 * h, 0.32 * ln, s.side ? T.text : T.na, 'center'); });
    } else if (id === 'B') { // today's card: Main's number over three bars, the bars in the lines' language
      const s = q.main, n = s.side ? String(s.strength) : '≈'; mark(c, cx + cw / 2 - 0.3 * ln, y + 0.36 * h, 0.3 * ln, s); text(c, n, cx + cw / 2 - 0.02 * ln, y + 0.37 * h, 0.42 * ln, s.side ? T.text : T.na);
      const len = [0.3, 0.42, 0.62].map((f) => f * ln), tot = len[0] + len[1] + len[2] + 0.16 * ln; let a = cx + (cw - tot) / 2;
      DEPTHS.forEach((d, j) => { const z = q[d], t = 0.13 * ln, yy = y + 0.78 * h; const col = z.phase === 'ending' ? T.warn : z.side || z.to ? tone(z.side || z.to) : alpha(T.na, 0.7);
        if (z.to) for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(a + len[j] * (0.2 + 0.3 * i), yy, t * 0.42, 0, 7); c.fillStyle = col; c.fill(); }
        else { box(c, a, yy - t / 2, len[j], t, t / 2, col); if (z.phase === 'weakening') box(c, a + len[j] * 0.55, yy - t / 2, len[j] * 0.45, t, t / 2, T.warn); } a += len[j] + 0.08 * ln; });
    } else if (id === 'C') { // ladders: up to three steps up or down from the middle
      const w = [0.24, 0.32, 0.44].map((f) => f * ln), tot = w[0] + w[1] + w[2] + 0.24 * ln, st = 0.115 * h, g = 0.028 * h; let a = cx + (cw - tot) / 2;
      DEPTHS.forEach((d, j) => { const z = q[d], n = Math.abs(z.level); box(c, a, mid - 0.018 * h, w[j], 0.036 * h, 1, alpha(T.na, 0.8));
        for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const yy = mid - s * (0.05 * h + i * (st + g)) - (s > 0 ? st : 0), on = z.side === s && i < n; box(c, a, yy, w[j], st, 2, on ? (z.phase === 'ending' || (z.phase === 'weakening' && i === n - 1) ? T.warn : tone(s)) : z.to === s && !i ? null : alpha(T.na, 0.13), z.to === s && !i ? tone(s) : null, [4, 3], 2); } a += w[j] + 0.12 * ln; });
    } else if (id === 'D') { // a word and three marks
      text(c, q.word, cx + cw / 2, y + 0.3 * h, 0.32 * ln, q.side ? T.text : T.na, 'center', cw - 0.2 * ln);
      DEPTHS.forEach((d, j) => mark(c, cx + cw / 2 + [-0.5, 0, 0.56][j] * ln, y + 0.72 * h, [0.22, 0.28, 0.36][j] * ln, q[d]));
    } else { // E: the three marks, smallest to largest, with Main's strength, over the word for the three together
      const s = q.main, n = s.side ? String(s.strength) : '', nw = n ? measure(c, n, 0.42 * ln) + 0.1 * ln : 0, a = cx + (cw - 1.42 * ln - nw) / 2;
      DEPTHS.forEach((d, j) => mark(c, a + [0.16, 0.56, 1.1][j] * ln, y + 0.34 * h, [0.25, 0.32, 0.42][j] * ln, q[d]));
      if (n) text(c, n, a + 1.42 * ln + 0.1 * ln, y + 0.36 * h, 0.42 * ln, T.text);
      text(c, q.word, cx + cw / 2, y + 0.78 * h, 0.3 * ln, run ? T.warn : q.side ? T.text : T.na, 'center', cw - 0.16 * ln);
    }
    x += cell + gap * K;
  }
  c.restore();
}
