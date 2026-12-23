/*
 * The five designs of the RSI line, each drawn in the very box of today's line r, at today's shrink k (so the FLOW line above cannot move), its left chip as wide as today's.
 * p: design/model.js; t: the app's rows of M1, M5, M15 (rsiOf); K: the app's own drawing helpers (src/ui/pipDraw.js), handed over by tools/server.mjs.
 * Nothing smaller than 0.3 of the line; a side is said by a word and a sign as well as a colour; only-if-it-closes = dashed and hollow, confirmed = solid and filled.
 */
const BUY = (d) => (d > 0 ? 'BUY' : 'SELL');
export const WORDS = {
  'NO DATA': () => 'RSI NO DATA', NONE: () => 'NO COMMON SIDE', WAITING: () => 'WAIT PULLBACK', PULLBACK: () => 'PULLBACK RUNS', ENTRY: (d) => `${BUY(d)} ENTRY`, RUNNING: () => 'MOMENTUM ON', WEAK: () => 'MOMENTUM WEAK', CANCELLED: () => 'SETUP CANCELLED',
};
const REASON = { 'TOO DEEP': 'TOO DEEP', 'TOO LONG': 'TOO LONG', 'E TURNED': 'E TURNED', 'TREND TURNED': 'TREND TURNED' };
const under = (p) => (p.dev ? 'IF IT CLOSES' : p.state === 'ENTRY' ? (p.ago ? `${5 * p.ago} MIN AGO` : 'CONFIRMED') : p.state === 'CANCELLED' ? REASON[p.reason] ?? 'CANCELLED' : p.state === 'NONE' ? (p.side === 0 ? 'CARD WAITS' : 'TREND, E DIFFER') : p.state === 'NO DATA' ? '' : p.dir > 0 ? 'UP SIDE' : 'DOWN SIDE');
const inkOf = (p, K) => { const T = K.RSI_COLORS; return p.state === 'WEAK' ? T.warn : p.state === 'NONE' || p.state === 'CANCELLED' || p.state === 'NO DATA' ? T.na : p.dir > 0 ? T.bull : T.bear; };
const n1 = (v) => (v == null ? '––' : (v / 10).toFixed(1));

function box(c, K, x, r, w, { fill, edge, dash } = {}) {
  const h = r.h, y = r.y + 0.06 * h, hh = 0.88 * h;
  if (fill) { K.roundRect(c, x, y, w, hh, 0.2 * h); c.fillStyle = fill; c.fill(); }
  if (edge) { K.roundRect(c, x, y, w, hh, 0.2 * h); if (dash) K.dashed(c, h, edge); else { c.strokeStyle = edge; c.lineWidth = Math.max(1.5, 0.05 * h); c.stroke(); } }
}
function cross(c, x, y, s, color) { c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.13 * s); c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 0.28 * s, y - 0.28 * s); c.lineTo(x + 0.28 * s, y + 0.28 * s); c.moveTo(x + 0.28 * s, y - 0.28 * s); c.lineTo(x - 0.28 * s, y + 0.28 * s); c.stroke(); }
function tick(c, x, y, s, color) { c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.14 * s); c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 0.32 * s, y + 0.02 * s); c.lineTo(x - 0.08 * s, y + 0.27 * s); c.lineTo(x + 0.34 * s, y - 0.27 * s); c.stroke(); }
/** The state's sign, s high, centred at (x, y): its shape alone tells the state. */
function sign(c, K, p, x, y, s, color) {
  const d = p.dir || 1;
  if (p.state === 'ENTRY') K.mark(c, x, y, 1.25 * s, d > 0, p.dev, color);
  else if (p.state === 'RUNNING') K.chevrons(c, x, y, 0.95 * s, d, color, 2);
  else if (p.state === 'WEAK') K.chevrons(c, x, y, 0.95 * s, d, color, 1);
  else if (p.state === 'PULLBACK') K.stepArrow(c, x - 0.42 * s, y, 0.85 * s, d, color);
  else if (p.state === 'CANCELLED') cross(c, x, y, s, color);
  else if (p.state === 'WAITING') K.mark(c, x, y, 0.8 * s, d > 0, true, color);
  else K.bar(c, x, y, 0.9 * s, color);
}
/** The left chip (as wide as today's and the FLOW line's): the sign, the state's word, a small line under it. */
function chip(c, K, p, r, k, W, small = under(p)) {
  const h = r.h, ink = inkOf(p, K), w = W.state * k, big = p.state === 'ENTRY' && !p.dev;
  box(c, K, r.x, r, w, { fill: K.alpha(ink, big ? 0.34 : 0.13), edge: p.state === 'NO DATA' || p.dev ? ink : big || p.state === 'WEAK' ? ink : null, dash: p.dev || p.state === 'NO DATA' });
  sign(c, K, p, r.x + 0.42 * h * k, r.y + h / 2, 0.5 * h * k, ink);
  const tx = r.x + 0.78 * h * k, room = w - 0.9 * h * k;
  K.text(c, WORDS[p.state](p.dir), tx, r.y + (small ? 0.36 : 0.5) * h, 0.4 * h * k, ink, { maxW: room });
  if (small) K.text(c, small, tx, r.y + 0.72 * h, 0.3 * h, p.dev ? ink : K.RSI_COLORS.muted, { maxW: room });
  return r.x + w;
}
/** M5's RSI 3 · 7 · 14 as today's chip, at the right end; returns its left edge. */
function numbers(c, K, t, r, k, W, label = true) {
  const w = (label ? W.tf : W.chip) * k, x = r.x + r.w - w;
  K.rsiTf(c, 'M5', t.M5 && { ...t.M5, div: null }, x, r, k, W, label); return x;
}

/** A: today's line, only the left chip says the new states. */
function A(c, p, t, r, fit, k, K) {
  const { W, label } = fit; chip(c, K, p, r, k, W, p.state === 'PULLBACK' ? `${p.dir > 0 ? 'UP' : 'DOWN'} · DIP ${n1(p.depth)} ATR` : undefined);
  const each = (label ? W.tf : W.chip) + W.gap, x0 = r.x + (W.state + W.gap) * k, x = x0 + (r.x + r.w - x0 - fit.tfs * k) / 2;
  ['M1', 'M5', 'M15'].forEach((id, i) => K.rsiTf(c, id, t[id] && { ...t[id], div: null }, x + i * each * k, r, k, W, label));
}
/** B: the way of a setup in four stops; where it stands is lit. */
function B(c, p, t, r, fit, k, K) {
  const { W } = fit, T = K.RSI_COLORS, h = r.h, ink = inkOf(p, K), x0 = chip(c, K, p, r, k, W) + W.gap * k, x1 = numbers(c, K, t, r, k, W, false) - W.gap * k;
  const names = ['SIDE', 'DIP', 'ENTRY', 'RUN'], at = { NONE: -1, 'NO DATA': -1, WAITING: 0, PULLBACK: 1, CANCELLED: 1, ENTRY: 2, RUNNING: 3, WEAK: 3 }[p.state], pad = 0.55 * h * k, y = r.y + 0.34 * h, X = (i) => x0 + pad + ((x1 - x0 - 2 * pad) * i) / 3;
  c.lineCap = 'butt';
  for (let i = 0; i < 3; i++) { const lit = i < at && !(p.dev && i === at - 1); c.strokeStyle = lit ? ink : T.dim; c.lineWidth = Math.max(2, 0.07 * h); if (!lit) c.setLineDash?.([0.1 * h, 0.1 * h]); c.beginPath(); c.moveTo(X(i) + 0.2 * h * k, y); c.lineTo(X(i + 1) - 0.2 * h * k, y); c.stroke(); c.setLineDash?.([]); }
  names.forEach((n, i) => {
    const now = i === at;
    if (now && (p.state === 'CANCELLED')) cross(c, X(i), y, 0.42 * h * k, T.warn);
    else if (now && p.state === 'ENTRY') K.mark(c, X(i), y, 0.56 * h * k, p.dir > 0, p.dev, ink);
    else K.dot(c, X(i), y, (now ? 0.17 : 0.11) * h * k, i <= at ? ink : T.dim, i > at || (now && p.state === 'WEAK'));
    K.text(c, now && p.state === 'PULLBACK' ? `${n1(p.depth)} ATR` : n, X(i), r.y + 0.76 * h, 0.3 * h, now ? T.text : T.muted, { align: 'center' });
  });
}
/** C: RSI 7's own line over the last 30 closes: the dip and the way back are seen, not read. */
function C(c, p, t, r, fit, k, K) {
  const { W } = fit, T = K.RSI_COLORS, h = r.h, ink = inkOf(p, K), x0 = chip(c, K, p, r, k, W) + W.gap * k, x1 = numbers(c, K, t, r, k, W, false) - W.gap * k, y0 = r.y + 0.06 * h, hh = 0.88 * h;
  box(c, K, x0, r, x1 - x0, { fill: K.alpha(T.na, 0.1) });
  const lw = K.text(c, 'RSI 7', x0 + 0.14 * h * k, r.y + 0.28 * h, 0.3 * h, T.muted), L = x0 + 0.24 * h * k + lw, n = p.path.length, X = (i) => L + ((x1 - 0.3 * h * k - L) * i) / (n - 1), Y = (v) => y0 + 0.08 * h + (hh - 0.16 * h) * (1 - v / 100);
  c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = Math.max(1, 0.025 * h); c.setLineDash?.([0.1 * h, 0.1 * h]); c.beginPath(); c.moveTo(L, Y(50)); c.lineTo(x1 - 0.14 * h * k, Y(50)); c.stroke(); c.setLineDash?.([]);
  K.text(c, '50', x0 + 0.14 * h * k, r.y + 0.72 * h, 0.3 * h, T.muted);
  const from = p.dip ? Math.max(0, n - 1 - p.dip) : n - 1;
  const way = (a, b, color, wide) => { c.strokeStyle = color; c.lineWidth = Math.max(2, wide * h); c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); for (let i = a; i <= b; i++) if (p.path[i] != null) (i === a ? c.moveTo(X(i), Y(p.path[i])) : c.lineTo(X(i), Y(p.path[i]))); c.stroke(); };
  way(0, from, K.alpha(T.na, 0.9), 0.05); if (p.dip) way(from, n - 1, p.state === 'PULLBACK' ? T.warn : ink, 0.075);
  if (p.at >= 0 && (p.state === 'ENTRY' || p.state === 'RUNNING' || p.state === 'WEAK') && !p.dev) K.mark(c, X(p.at), Y(p.path[p.at]) + (p.path[p.at] > 50 ? 0.26 : -0.26) * h, 0.36 * h * k, p.dir > 0, false, p.dir > 0 ? T.bull : T.bear);
  K.dot(c, X(n - 1), Y(p.path[n - 1]), 0.09 * h, ink, p.dev);
}
/** D: the three gates and the score (POWER: enough or not, never its number; after an entry: as it was at the entry), each with its own yes / not yet. */
function D(c, p, t, r, fit, k, K) {
  const { W } = fit, T = K.RSI_COLORS, h = r.h, x0 = chip(c, K, p, r, k, W, p.dev || p.state === 'ENTRY' || p.state === 'CANCELLED' ? undefined : `RSI ${p.r.join(' · ')}`) + W.gap * k, g = 0.12 * h * k, w = (r.x + r.w - x0 - 3 * g) / 4;
  const on = p.side && p.side === p.E, dead = p.state === 'CANCELLED', dip = p.depth >= 10 && !['WAITING', 'NONE', 'NO DATA'].includes(p.state), fired = ['ENTRY', 'RUNNING', 'WEAK'].includes(p.state);
  const cells = [['SIDE', on ? (p.side > 0 ? 'UP' : 'DOWN') : p.side === 0 ? 'WAITS' : 'DIFFER', on ? 1 : 0, p.side], ['DIP', dip ? `${n1(p.depth)} ATR` : 'NOT YET', dead ? -1 : dip ? 1 : 0], ['POWER', fired || (!dead && p.strong) ? 'ENOUGH' : dead || p.strong == null ? '––' : 'LOW', fired || (!dead && p.strong) ? 1 : 0], ['CANDLE', fired ? (p.dev ? 'ON CLOSE' : 'YES') : 'NOT YET', fired ? (p.dev ? 0.5 : 1) : 0]];
  cells.forEach(([name, value, ok], i) => {
    const x = x0 + i * (w + g), ink = ok === -1 ? T.warn : ok ? (p.dir > 0 ? T.bull : T.bear) : T.na, s = 0.3 * h, iw = 0.36 * h * k;
    box(c, K, x, r, w, { fill: K.alpha(ink, ok ? 0.2 : 0.08), edge: ok === 0.5 ? ink : null, dash: true });
    const nw = K.measure(c, name, s), a = x + (w - Math.min(w, nw + iw)) / 2;
    K.text(c, name, a, r.y + 0.31 * h, s, ok ? T.text : T.muted, { maxW: w - iw });
    if (ok === -1) cross(c, a + nw + 0.26 * h * k, r.y + 0.31 * h, 0.3 * h * k, ink); else if (ok === 1) tick(c, a + nw + 0.26 * h * k, r.y + 0.31 * h, 0.32 * h * k, ink); else K.dot(c, a + nw + 0.24 * h * k, r.y + 0.31 * h, 0.08 * h * k, ok ? ink : T.na, true);
    K.text(c, value, x + w / 2, r.y + 0.7 * h, 0.32 * h * k, ok ? ink : T.na, { align: 'center', maxW: w - 0.08 * h * k });
  });
}
/** E: one loud word over the whole line; quiet while there is nothing to do. */
function E(c, p, t, r, fit, k, K) {
  const { W } = fit, T = K.RSI_COLORS, h = r.h, ink = inkOf(p, K), end = numbers(c, K, t, r, k, W, false) - W.gap * k, w = end - r.x, loud = p.state === 'ENTRY', full = loud && !p.dev, quiet = p.state === 'NONE' || p.state === 'WAITING' || p.state === 'NO DATA';
  box(c, K, r.x, r, w, { fill: full ? ink : K.alpha(ink, quiet ? 0.07 : 0.16), edge: p.dev || p.state === 'WEAK' ? ink : null, dash: p.dev });
  const on = full ? '#04120c' : ink, s = (quiet ? 0.42 : 0.54) * h * k;
  sign(c, K, p, r.x + 0.5 * h * k, r.y + h / 2, 0.62 * h * k, on);
  const small = p.state === 'PULLBACK' ? `${p.dir > 0 ? 'UP' : 'DOWN'} SIDE · DIP ${n1(p.depth)} ATR` : p.state === 'WAITING' ? (p.dir > 0 ? 'UP SIDE' : 'DOWN SIDE') : p.state === 'ENTRY' && !p.dev && p.ago ? `CONFIRMED · ${5 * p.ago} MIN AGO` : under(p), ss = 0.32 * h * k, tx = r.x + 1.0 * h * k, sw = K.measure(c, small, ss), room = w - 1.3 * h * k;
  const bw = K.text(c, WORDS[p.state](p.dir), tx, r.y + h / 2, s, on, { maxW: room - sw - 0.3 * h * k });
  K.text(c, small, r.x + w - 0.24 * h * k, r.y + h / 2, ss, full ? on : p.dev ? ink : T.muted, { align: 'right', maxW: room - bw });
}
/** Each design leaves the canvas as it found it: the FLOW line is drawn after it, and a line cap left behind would show there. */
const clean = (draw) => (c, ...rest) => { c.save(); draw(c, ...rest); c.restore(); };
export const DESIGNS = Object.fromEntries(Object.entries({ A, B, C, D, E }).map(([k, f]) => [k, clean(f)]));
