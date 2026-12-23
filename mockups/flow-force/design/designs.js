/*
 * The five designs of the FLOW line, each drawn in the very box of today's line r, at today's shrink k, its left chip as wide as today's (W, the app's own flowWidths), so the RSI line under it cannot move.
 * m: lib/engine.js forceModel (words and whole numbers only); K: the app's own drawing helpers, handed over by tools/server.mjs.
 *   your side's colour is the RSI line's; the other side is drawn in plain light grey, never in its own colour: nothing on the line can be read as a call the other way
 *   only the running candle: dashed and hollow; a closed one: solid and filled. No smaller text than 0.3 of the line. "SPOT" is always on it: Binance's spot market is all it sees
 */
const who = (d) => (d > 0 ? 'BUYERS' : 'SELLERS');
/** The chip's words: what is seen, never what comes. */
export const WORDS = {
  none: { null: () => 'FLOW NO DATA' }, wait: { null: () => 'VOLUME WAITS' },
  market: { quiet: () => 'QUIET MARKET', normal: () => 'NORMAL MARKET', busy: () => 'BUSY MARKET' },
  push: { light: (d) => `${who(d)} LIGHT`, normal: (d) => `${who(d)} PUSH`, heavy: (d) => `${who(d)} HEAVY` },
  dip: { weak: (d) => `${who(-d)} WEAKER`, even: (d) => `${who(-d)} EVEN`, strong: (d) => `${who(-d)} STRONGER`, held: (d) => `${who(-d)} ABSORBED`, asleep: () => 'BOTH ASLEEP' },
  back: { strong: (d) => `${who(d)} RETURN`, quiet: (d) => (d > 0 ? 'QUIET BUYING' : 'QUIET SELLING'), light: () => 'WEAKER RETURN', soon: () => 'RETURN ··' },
  now: { on: (d) => `${who(d)} STAY`, less: (d) => `${who(d)} EASE` },
};
export const wordOf = (m) => WORDS[m.kind][m.word](m.dir);
const PART = { market: 'NO SIDE', push: 'IN THE PUSH', dip: 'IN THE DIP', back: 'ON THE CLOSE', now: 'LAST 15 MIN' };
export const underOf = (m) => `SPOT · ${m.kind === 'none' ? '––' : m.kind === 'wait' ? `NO ${m.wait} YET` : m.dev ? 'SO FAR' : m.kind === 'back' && m.ago ? `${5 * m.ago} MIN AGO` : PART[m.kind]}`;
const num = (v) => (v == null ? '––' : v >= 100 ? String(Math.round(v / 10)) : (v / 10).toFixed(1));
const THEM = '#c3c9d6';
/** The part the line speaks of: whose force it is, how much (tenths of normal), and the level it is held against (tenths; what for). */
export function focus(m) {
  const d = m.dir;
  if (m.kind === 'push') return { mine: true, name: who(d), v: m.push?.[0], at: 10, than: 'NORMAL' };
  if (m.kind === 'dip') return { mine: false, name: who(-d), v: m.dip?.[1], at: m.push?.[0], than: `${who(d)} IN PUSH` };
  if (m.kind === 'back') return { mine: true, name: who(d), v: m.back?.[0], at: m.dip?.[1], than: `${who(-d)} IN DIP` };
  if (m.kind === 'now') return { mine: true, name: who(d), v: m.now?.[0], at: m.push?.[0], than: 'IN PUSH' };
  return { mine: null, name: 'MARKET', v: m.market, at: 10, than: 'NORMAL' };
}
const inkOf = (m, K) => (!m.dir || m.kind === 'wait' || m.kind === 'none' || m.word === 'asleep' ? K.RSI_COLORS.na : m.kind === 'dip' ? THEM : K.rsiSide(m.dir));
/** Whether the word is a full one of your side's (drawn filled). */
const full = (m) => !m.dev && ((m.kind === 'back' && m.word !== 'light') || (m.kind === 'push' && m.word === 'heavy') || (m.kind === 'now' && m.word === 'on'));

function box(c, K, x, r, w, { fill, edge, dash } = {}) {
  const h = r.h, y = r.y + 0.06 * h, hh = 0.88 * h;
  if (fill) { K.roundRect(c, x, y, w, hh, 0.2 * h); c.fillStyle = fill; c.fill(); }
  if (edge) { K.roundRect(c, x, y, w, hh, 0.2 * h); if (dash) K.dashed(c, h, edge); else { c.strokeStyle = edge; c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke(); } }
}
/** "×1.4", the sign drawn as the app's FLOW line draws it. right: x is its right end. Returns its width. */
function force(c, K, v, x, y, s, color, right = false) {
  const t = num(v), tw = K.measure(c, t, s), cw = v == null ? 0 : 0.52 * s, x0 = right ? x - tw - cw : x;
  if (v != null) { c.save(); K.times(c, x0 + 0.24 * s, y, s, color); c.restore(); }
  K.text(c, t, x0 + cw, y, s, color); return tw + cw;
}
/** The part's sign, told by its shape alone: a push two chevrons, a dip a step, a return a triangle (hollow so far), force staying two chevrons, easing one, asleep or no side a bar, waiting three dots. */
function sign(c, K, m, x, y, s, color) {
  const d = m.dir || 1; c.save();
  if (m.kind === 'push') K.chevrons(c, x, y, 0.95 * s, d, color, m.word === 'light' ? 1 : 2);
  else if (m.kind === 'dip' && m.word !== 'asleep') K.stepArrow(c, x - 0.42 * s, y, 0.85 * s, d, color);
  else if (m.kind === 'back') K.mark(c, x, y, (m.word === 'light' ? 0.85 : 1.25) * s, d > 0, m.dev, color);
  else if (m.kind === 'now') K.chevrons(c, x, y, 0.95 * s, d, color, m.word === 'on' ? 2 : 1);
  else if (m.kind === 'wait') for (const q of [-1, 0, 1]) K.dot(c, x + 0.38 * q * s, y, 0.11 * s, color, true);
  else K.bar(c, x, y, 0.9 * s, color);
  c.restore();
}
/** The left chip, as wide as the RSI line's under it: the sign, the word, "SPOT" and the part it speaks of. Returns its right end. */
function chip(c, K, m, r, k, W) {
  const h = r.h, w = W.state * k, ink = inkOf(m, K), off = m.kind === 'wait' || m.kind === 'none', strong = full(m);
  box(c, K, r.x, r, w, { fill: K.alpha(ink, strong && m.kind === 'back' ? 0.34 : 0.13), edge: off || m.dev || (strong && m.kind === 'back') ? ink : null, dash: off || m.dev });
  sign(c, K, m, r.x + 0.42 * h * k, r.y + h / 2, 0.5 * h * k, ink);
  const tx = r.x + 0.78 * h * k, room = w - 0.9 * h * k;
  K.text(c, wordOf(m), tx, r.y + 0.36 * h, K.RSI_SIZE.word * h * k, ink, { maxW: room });
  K.text(c, underOf(m), tx, r.y + 0.72 * h, K.RSI_SIZE.small * h, m.dev ? ink : K.RSI_COLORS.muted, { maxW: room });
  return r.x + w;
}
/** Where a force (tenths of normal) stands on a gauge, 0 … 1: by its square root, full at six times normal, so that both a sleepy market and a storm can be told on it (normal: 0.41). */
const place = (v) => Math.sqrt(Math.min(60, Math.max(0, v)) / 60);
/** A bar of force v in x … x + w: filled, or hollow and dashed so far; a notch at `at`. */
function gauge(c, K, x, y, w, th, v, color, { dev = false, at = null } = {}) {
  K.roundRect(c, x, y - th / 2, w, th, th / 2); c.fillStyle = 'rgba(255,255,255,0.10)'; c.fill();
  if (v != null && v > 0) { const len = Math.max(th, place(v) * w); K.roundRect(c, x, y - th / 2, len, th, th / 2); if (dev) { c.save(); c.setLineDash([0.5 * th, 0.4 * th]); c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.22 * th); c.stroke(); c.restore(); } else { c.fillStyle = color; c.fill(); } }
  if (at != null) { const nx = x + place(at) * w; c.fillStyle = '#0c0e13'; c.fillRect(nx - 2.6, y - th * 0.95, 5.2, th * 1.9); c.fillStyle = '#ffffff'; c.fillRect(nx - 1.2, y - th * 0.95, 2.4, th * 1.9); }
}

/** A: the rope. The two forces the word is about, one at each end; the knot stands where they meet (at the end when one is three times the other). */
const ROPE = { push: ['push', 'push', 'THE PUSH'], dip: ['push', 'dip', 'PUSH · DIP'], back: ['back', 'dip', 'DIP · RETURN'], now: ['now', 'now', 'LAST 15 MIN'] };
function A(c, m, r, W, k, K) {
  const h = r.h, x0 = chip(c, K, m, r, k, W) + W.gap * k, x1 = r.x + r.w, off = m.kind === 'wait' || m.kind === 'none', R = ROPE[m.kind], p = R && !off && m[R[0]] && m[R[1]] ? [m[R[0]][0], m[R[1]][1]] : null; box(c, K, x0, r, x1 - x0, { fill: K.alpha(K.RSI_COLORS.na, 0.1), edge: off || m.dev ? K.RSI_COLORS.na : null, dash: true });
  const pad = 0.2 * h * k, y = r.y + 0.67 * h, s = K.RSI_SIZE.small * h, ink = (sg) => (off || !m.dir ? K.RSI_COLORS.muted : sg === m.dir ? K.rsiSide(sg) : THEM), val = (sg) => (p ? (sg === m.dir ? p[0] : p[1]) : null);
  const n = K.text(c, 'SELLERS', x0 + pad, r.y + 0.3 * h, s, ink(-1)); force(c, K, val(-1), x0 + pad + n + 0.14 * h, r.y + 0.3 * h, s, ink(-1));
  const nb = K.measure(c, 'BUYERS', s); K.text(c, 'BUYERS', x1 - pad - nb, r.y + 0.3 * h, s, ink(1)); force(c, K, val(1), x1 - pad - nb - 0.14 * h, r.y + 0.3 * h, s, ink(1), true);
  if (p) K.text(c, R[2], (x0 + x1) / 2, r.y + 0.3 * h, s, K.RSI_COLORS.muted, { align: 'center' });
  const a = x0 + pad, b = x1 - pad, mid = (a + b) / 2, th = 0.16 * h; K.roundRect(c, a, y - th / 2, b - a, th, th / 2); c.fillStyle = 'rgba(255,255,255,0.10)'; c.fill();
  if (p && p[0] + p[1] > 0) { const you = m.dir * p[0] - m.dir * p[1], q = Math.max(-1, Math.min(1, you / (p[0] + p[1]) / 0.5)), kx = mid + (q * (b - a - th * 2)) / 2, sg = Math.sign(q) || 1; c.fillStyle = ink(sg); if (!m.dev) c.fillRect(Math.min(mid, kx), y - th / 2, Math.abs(kx - mid), th); else { c.strokeStyle = ink(sg); c.lineWidth = Math.max(1.5, 0.03 * h); c.setLineDash([0.08 * h, 0.06 * h]); c.strokeRect(Math.min(mid, kx), y - th / 2, Math.abs(kx - mid), th); c.setLineDash([]); } K.dot(c, kx, y, 0.15 * h, ink(sg), m.dev); }
  c.fillStyle = '#ffffff'; c.fillRect(mid - 1.2, y - th, 2.4, 2 * th);
}
/** B: the fuel gauge. The force of the side the part belongs to, and a notch at the level it is held against. */
function B(c, m, r, W, k, K) {
  const h = r.h, x0 = chip(c, K, m, r, k, W) + W.gap * k, x1 = r.x + r.w, off = m.kind === 'wait' || m.kind === 'none', f = focus(m), ink = off || f.mine === null ? K.RSI_COLORS.muted : f.mine ? K.rsiSide(m.dir) : THEM, pad = 0.2 * h * k, s = K.RSI_SIZE.small * h, y = r.y + 0.3 * h; box(c, K, x0, r, x1 - x0, { fill: K.alpha(K.RSI_COLORS.na, 0.1), edge: off || m.dev ? K.RSI_COLORS.na : null, dash: true });
  const n = K.text(c, off ? 'FORCE' : f.name, x0 + pad, y, s, ink); force(c, K, off ? null : f.v, x0 + pad + n + 0.14 * h, y, s, ink);
  if (!off && f.at != null) { const q = force(c, K, f.at, x1 - pad, y, s, K.RSI_COLORS.muted, true), nw = K.measure(c, f.than, s); K.text(c, f.than, x1 - pad - q - 0.14 * h - nw, y, s, K.RSI_COLORS.muted); }
  const a = x0 + pad, w = x1 - pad - a, N = 15, g = 0.05 * h, sw = (w - (N - 1) * g) / N, gy = r.y + 0.56 * h, gh = 0.26 * h, lit = off || f.v == null ? 0 : Math.max(1, Math.round(place(f.v) * N));
  for (let i = 0; i < N; i++) { const x = a + i * (sw + g); if (i < lit && !m.dev) { c.fillStyle = ink; c.fillRect(x, gy, sw, gh); } else if (i < lit) { c.strokeStyle = ink; c.lineWidth = Math.max(1.5, 0.03 * h); c.strokeRect(x + 1, gy + 1, sw - 2, gh - 2); } else { c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(x, gy, sw, gh); } }
  if (!off && f.at != null) { const nx = a + place(f.at) * w; c.fillStyle = '#0c0e13'; c.fillRect(nx - 3, gy - 0.07 * h, 6, gh + 0.14 * h); c.fillStyle = '#ffffff'; c.fillRect(nx - 1.4, gy - 0.07 * h, 2.8, gh + 0.14 * h); }
}
/** C: the setup's four parts, each right over a question of the RSI line: PUSH → DIP → BACK → NOW, whose force and how much. The part of now is lit. */
function C(c, m, r, W, k, K) {
  const h = r.h, x0 = chip(c, K, m, r, k, W) + W.gap * k, gap = 0.12 * h * k, cw = (r.x + r.w - x0 - 3 * gap) / 4, s = K.RSI_SIZE.small * h, off = m.kind === 'wait' || m.kind === 'none', side = m.dir ? K.rsiSide(m.dir) : K.RSI_COLORS.na;
  const cells = [['PUSH', m.push?.[0], side, 10], ['DIP', m.dip?.[1], THEM, m.push?.[0]], ['BACK', m.back?.[0], side, m.dip?.[1]], ['NOW', m.now?.[0], side, m.push?.[0]]];
  // the numbers: with their × where there is room, without it where there is not, in every cell alike
  const pad = 0.11 * h * k, room = cw - 2 * pad, need = Math.max(...cells.map(([name]) => K.measure(c, name, s))) + 0.05 * h + K.measure(c, '0.0', s), sign = need + 0.52 * s <= room, numbers = need <= room;
  cells.forEach(([name, v, ink, at], i) => {
    const x = x0 + i * (cw + gap), on = name.toLowerCase() === m.kind, known = !off && v != null, dev = m.dev && name === 'BACK', col = known ? ink : K.RSI_COLORS.na;
    box(c, K, x, r, cw, { fill: K.alpha(col, on ? 0.24 : 0.08), edge: off ? K.RSI_COLORS.na : dev ? ink : on ? K.alpha(ink, 0.75) : null, dash: off || dev });
    const y = r.y + 0.32 * h; K.text(c, name, x + pad, y, s, on ? K.RSI_COLORS.text : K.RSI_COLORS.muted, { maxW: room });
    if (known) { if (sign) force(c, K, v, x + cw - pad, y, s, col, true); else if (numbers) K.text(c, num(v), x + cw - pad, y, s, col, { align: 'right' }); } else K.dot(c, x + cw - pad - 0.08 * h * k, y, 0.08 * h * k, K.RSI_COLORS.na, true);
    gauge(c, K, x + pad, r.y + 0.7 * h, room, 0.17 * h, known ? v : null, col, { dev, at: known ? at : null });
  });
}
/** D: one sentence over the whole line; filled only when your side's return is confirmed with force. */
function D(c, m, r, W, k, K) {
  const h = r.h, ink = inkOf(m, K), off = m.kind === 'wait' || m.kind === 'none', strong = full(m) && m.kind === 'back', f = focus(m), rest = off ? '' : { push: ' THE PRICE', dip: ' IN THE DIP', back: '', now: ' ON IT', market: '' }[m.kind];
  box(c, K, r.x, r, r.w, { fill: K.alpha(ink, strong ? 0.38 : 0.13), edge: off || m.dev || strong ? ink : null, dash: off || m.dev });
  sign(c, K, m, r.x + 0.5 * h * k, r.y + h / 2, 0.6 * h * k, ink);
  const say = { 'push heavy': `${who(m.dir)} PUSHED HARD`, 'push normal': `${who(m.dir)} PUSHED AS USUAL`, 'push light': `${who(m.dir)} PUSHED LIGHTLY`, 'dip weak': `${who(-m.dir)} WEAKER IN THE DIP`, 'dip even': `${who(-m.dir)} EVEN IN THE DIP`, 'dip strong': `${who(-m.dir)} STRONGER IN THE DIP`, 'dip held': `${who(-m.dir)} ABSORBED IN THE DIP`, 'dip asleep': 'EVERYBODY ASLEEP', 'back strong': `${who(m.dir)} CAME BACK STRONGER`, 'back quiet': m.dir > 0 ? 'BOUGHT QUIETLY' : 'SOLD QUIETLY', 'back light': `${who(m.dir)} CAME BACK WEAKER`, 'back soon': 'RETURN STARTS', 'now on': `${who(m.dir)} STILL PUSH`, 'now less': `${who(m.dir)} PUSH LESS` }[`${m.kind} ${m.word}`] ?? wordOf(m) + (rest && '');
  const s = K.RSI_SIZE.small * h, right = r.x + r.w - 0.22 * h, sw = Math.max(K.measure(c, 'SPOT', s), K.measure(c, m.dev ? 'SO FAR' : 'SPOT', s), 0.9 * h); K.text(c, say, r.x + 1 * h * k, r.y + 0.52 * h, 0.52 * h, ink, { maxW: r.w - 1.5 * h * k - sw - 0.3 * h });
  K.text(c, 'SPOT', right - K.measure(c, 'SPOT', s), r.y + 0.3 * h, s, K.RSI_COLORS.muted); if (m.dev) K.text(c, 'SO FAR', right - K.measure(c, 'SO FAR', s), r.y + 0.7 * h, s, ink); else if (!off) force(c, K, f.v, right, r.y + 0.7 * h, s, ink, true);
}
/** E: the volume's own questions, answered yes (a tick), no (a cross in plain grey) or not yet (a ring). */
function E(c, m, r, W, k, K) {
  const h = r.h, x0 = chip(c, K, m, r, k, W) + W.gap * k, gap = 0.12 * h * k, cw = (r.x + r.w - x0 - 3 * gap) / 4, s = K.RSI_SIZE.small * h, off = m.kind === 'wait' || m.kind === 'none', d = m.dir || 1, side = m.dir ? K.rsiSide(m.dir) : K.RSI_COLORS.na, T = K.RSI_COLORS;
  const w = m.words, is = (v, ...yes) => (v == null ? null : yes.includes(v));
  const Q = [['PUSH', 'HARD?', is(w.push, 'heavy')], ['DIP', 'WEAK?', m.kind === 'push' ? null : is(w.dip, 'weak')], ['BACK', 'FORCE?', m.kind === 'back' || m.kind === 'now' ? is(w.back, 'strong', 'quiet') : null], ['NOW', 'FORCE?', is(w.now, 'on')]];
  Q.forEach(([a, b, yes], i) => {
    const x = x0 + i * (cw + gap), known = !off && yes !== null, dev = m.dev && i === 2, ink = !known ? T.na : yes ? side : THEM, sg = 0.34 * h * k;
    box(c, K, x, r, cw, { fill: K.alpha(ink, known && yes ? 0.2 : 0.08), edge: off ? T.na : dev ? ink : null, dash: true });
    K.text(c, a, x + 0.12 * h * k, r.y + 0.31 * h, s, known ? T.text : T.muted, { maxW: cw - 0.24 * h * k - sg }); K.text(c, b, x + 0.12 * h * k, r.y + 0.71 * h, s, known ? T.text : T.muted, { maxW: cw - 0.2 * h * k });
    const sx = x + cw - 0.12 * h * k - sg / 2, sy = r.y + 0.31 * h; c.save(); if (!known) K.dot(c, sx, sy, 0.09 * h * k, T.na, true); else if (yes) K.tick(c, sx, sy, sg, ink); else K.cross(c, sx, sy, sg, ink); c.restore();
  });
}
export const DESIGNS = { A, B, C, D, E };
