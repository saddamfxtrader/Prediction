/*
 * Paints the head & shoulders (src/analyzers/headShoulders.js) and the flags (src/analyzers/flags.js)
 * on the floating window's M5 chart, in the double tops' own language (src/ui/doubleDraw.js): the
 * same champagne, the same widths and opacities per state, the same marks. One pattern at a time,
 * and only when no double top / bottom is on the chart (src/data/patternFeed.js decides). Only
 * canvas calls: no DOM, so tests can run it on a recording fake context. No text at all: the picture
 * is a live video with no hover or tap, so every meaning is a shape.
 *  - Head & shoulders: a thin line from its left foot over the left shoulder, the left trough, the
 *    head, the right trough and the right shoulder to where it broke, over a soft glow that fills
 *    its three humps; its neckline is the line through the two troughs (it may tilt) and goes on at
 *    that tilt. A short bar ("=") across each shoulder's wick tip (two shoulders alike); the head
 *    needs no mark of its own (it is the highest hump; the diamonds are the trendlines').
 *  - Flag: the pole a stronger line (with a soft halo) from its foot to its top, the flag a slim
 *    channel leaning against it, faintly filled, its two parallel edges drawn.
 *  - Armed: the line price has to break (the neckline, the flag's upper edge) dashed on to the right
 *    edge. Confirmed: a small chevron beyond it at the breaking candle, pointing the break's way; the
 *    measured move as geometry: a dashed line from the break with a short tick at its end, never a
 *    price or a word (reached: the tick solid). Failed: grey, the chevron hollow. Void: grey and
 *    dashed, a small cross where it went void. Done: faded. Developing (the running candle; never
 *    kept): the pattern dashed, the forming point hollow and breathing with the market clock; the
 *    running candle's marks as the double tops' (hollow chevron, hollow grey cross, hollow ring).
 *  - Behind the candles (lines, glow, channel) and over them (bars and marks), clipped to the
 *    candles' area: never the price column or the top line; down behind the floating line at the
 *    chart's bottom. It never changes the price scale (what is off it is cut). Dimmed with the whole picture, once (no canvas opacity here).
 */
import { DB_COLORS, DB_STYLE } from './doubleDraw.js';

/** The patterns' colours: the double tops' own (champagne, grey for failed or void, the dark rim of a mark). */
export const CP_COLORS = DB_COLORS;
/** Per state: the double tops' own widths, opacities, dashes and glows. */
export const CP_STYLE = DB_STYLE;

const STATES = new Set(Object.keys(DB_STYLE));
const WHY = { hs: new Set(['over', 'third', 'time', 'back', 'hit', 'stall']), flag: new Set(['deep', 'time', 'back', 'hit', 'stall']) };
const LIVE = { hs: new Set(['break', 'over', 'back', 'hit']), flag: new Set(['break', 'deep', 'back', 'hit']) };

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const grey = (st) => st === 'failed' || st === 'void';
const whole = (x) => Number.isInteger(x) && x >= -1;
const idx = (x) => (whole(x) ? x : null);
const num = (x) => (Number.isFinite(x) ? x : null);

/**
 * The picture's pattern from the feed's reading ({ t, a, pat }: hsReading or flagReading), or null
 * when it is not whole: every number finite, every candle offset a whole number (−1: the running
 * candle) in its order, the kind and state known. A reading with no pattern stays { t, a, pat: null }.
 */
export function patternsOf(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || !(m.a > 0)) return null;
  const P = m.pat, none = { t: m.t, a: m.a, pat: null };
  if (P == null || typeof P !== 'object' || !(P.s === 1 || P.s === -1) || !STATES.has(P.st)) return none;
  const life = { id: String(P.id ?? ''), s: P.s, st: P.st, ci: idx(P.ci), end: idx(P.end), np: num(P.np), tp: num(P.tp) };
  if (P.kind === 'hs') {
    const ok = [P.f, P.ls, P.t1, P.hd, P.t2, P.rs].every(whole) && [P.lsp, P.t1p, P.hdp, P.t2p, P.rsp].every(Number.isFinite)
      && P.f >= P.ls && P.ls > P.t1 && P.t1 > P.hd && P.hd > P.t2 && P.t2 > P.rs;
    if (!ok) return none;
    return { t: m.t, a: m.a, pat: { kind: 'hs', ...life, why: WHY.hs.has(P.why) ? P.why : null, f: P.f, ls: P.ls, t1: P.t1, hd: P.hd, t2: P.t2, rs: P.rs,
      lsp: P.lsp, t1p: P.t1p, hdp: P.hdp, t2p: P.t2p, rsp: P.rsp, live: LIVE.hs.has(P.live) ? P.live : null } };
  }
  if (P.kind === 'flag') {
    const ok = [P.f, P.p1, P.p2].every(whole) && [P.fp, P.p1p, P.p2p].every(Number.isFinite) && P.w > 0 && P.f > P.p1 && P.p1 > P.p2;
    if (!ok) return none;
    return { t: m.t, a: m.a, pat: { kind: 'flag', ...life, why: WHY.flag.has(P.why) ? P.why : null, f: P.f, p1: P.p1, p2: P.p2,
      fp: P.fp, p1p: P.p1p, p2p: P.p2p, w: P.w, live: LIVE.flag.has(P.live) ? P.live : null } };
  }
  return none;
}

/** The index of the newest finished candle among the candles drawn, or −1 when the reading is not of these candles. */
function lastOf(cp, G) {
  const i = G.list.length - 1 - (G.running ? 1 : 0);
  return i >= 0 && G.list[i].t === cp.t ? i : -1;
}

/** Clips to the candles' area (never the price column or the top line; down behind the floating line at the chart's bottom). */
function clipArea(c, G) {
  c.beginPath();
  c.rect(G.area.x, G.area.y, Math.max(0, G.right - G.area.x), G.area.h);
  c.clip();
}

function path(c, pts) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
}

function strokeLine(c, pts, color, width, dash, u) {
  c.setLineDash(dash ? dash.map((d) => d * u) : []);
  c.strokeStyle = color;
  c.lineWidth = width;
  path(c, pts);
  c.stroke();
}

/** A head & shoulders in the picture: points, the neckline's price at a candle `b` back, the right foot. */
function hsGeometry(P, G, iLast) {
  const x = (b) => G.midOf(iLast - b), y = (p) => G.py(p);
  const neckP = (b) => P.t1p + ((P.t2p - P.t1p) * (P.t1 - b)) / (P.t1 - P.t2);
  const atX = (px) => { // the neckline's y at a picture x (candles are evenly spaced)
    const b = P.t1 - (px - x(P.t1)) / G.slot;
    return y(neckP(b));
  };
  const pt = (b, p) => ({ x: x(b), y: y(p) });
  const F = pt(P.f, neckP(P.f)), LS = pt(P.ls, P.lsp), T1 = pt(P.t1, P.t1p), HD = pt(P.hd, P.hdp), T2 = pt(P.t2, P.t2p), RS = pt(P.rs, P.rsp);
  let R = null, Rdash = false;
  if (P.ci != null && P.np != null) R = { x: x(P.ci), y: y(P.np) };
  else if (P.st === 'armed' || P.st === 'void') {
    const b = P.st === 'void' && P.end != null ? P.end : 0;
    const cl = G.list[iLast - b]?.c;
    if (Number.isFinite(cl) && b < P.rs) {
      const n = neckP(b), lo = Math.min(n, P.rsp), hi = Math.max(n, P.rsp);
      R = { x: x(b), y: y(Math.min(hi, Math.max(lo, cl))) };
      Rdash = true;
    }
  }
  return { F, LS, T1, HD, T2, RS, R, Rdash, x, y, neckP, atX, end: P.end != null ? x(P.end) : null };
}

/** A flag in the picture: its pole, its edges' prices at a candle `b` back, its right end. */
function flagGeometry(P, G, iLast) {
  const x = (b) => G.midOf(iLast - b), y = (p) => G.py(p);
  const upP = (b) => P.p1p + ((P.p2p - P.p1p) * (P.p1 - b)) / (P.p1 - P.p2), loP = (b) => upP(b) - P.s * P.w;
  const bR = P.ci ?? (P.st === 'void' && P.end != null ? P.end : P.st === 'dev' ? Math.min(P.p2, 0) : P.end ?? 0);
  return { x, y, upP, loP, bR, foot: { x: x(P.f), y: y(P.fp) }, top: { x: x(P.p1), y: y(P.p1p) }, end: P.end != null ? x(P.end) : null };
}

/** The pattern itself, behind the candles (call after the double top / bottom, before the trendlines and the candles). */
export function patternBack(c, cp, G) {
  const P = cp?.pat, iLast = P ? lastOf(cp, G) : -1;
  if (iLast < 0) return;
  const S = DB_STYLE[P.st], u = G.line / 79, tone = grey(P.st) ? DB_COLORS.dim : DB_COLORS.line;
  const w = Math.max(1, S.w * G.line), nw = Math.max(1, 0.026 * G.line);
  c.save();
  clipArea(c, G);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (P.kind === 'hs') hsBack(c, P, G, iLast, S, u, tone, w, nw);
  else flagBack(c, P, G, iLast, S, u, tone, w, nw);
  c.setLineDash([]);
  c.restore();
}

function hsBack(c, P, G, iLast, S, u, tone, w, nw) {
  const g = hsGeometry(P, G, iLast);
  const onNeck = (px) => ({ x: px, y: g.atX(px) });
  // the glow: the three humps between the skeleton and the neckline, brightest at the head
  if (S.glow > 0) {
    const rEnd = g.R ? g.R.x : g.RS.x;
    const pts = [g.F, g.LS, g.T1, g.HD, g.T2, g.RS, ...(g.R ? [g.R] : []), onNeck(rEnd)];
    let fill = alpha(tone, S.glow * 0.6);
    const yn = g.atX(g.HD.x);
    if (typeof c.createLinearGradient === 'function' && Math.abs(yn - g.HD.y) > 1) {
      const gr = c.createLinearGradient(0, g.HD.y, 0, yn);
      gr.addColorStop(0, alpha(tone, S.glow));
      gr.addColorStop(1, alpha(tone, S.glow * 0.15));
      fill = gr;
    }
    path(c, pts);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  // the neckline: from the foot at its tilt; on to the right edge while it waits (dashed) or after the break (dotted) until it ends
  const na = alpha(tone, Math.min(1, S.a)), xEnd = g.end ?? G.right;
  if (P.st === 'dev') strokeLine(c, [g.F, onNeck(G.right)], alpha(tone, 0.55), nw, [10, 7], u);
  else if (g.R && !g.Rdash) {
    strokeLine(c, [g.F, g.R], na, nw, null, u);
    if (xEnd > g.R.x) strokeLine(c, [g.R, onNeck(xEnd)], alpha(tone, 0.75 * S.a), nw, [2, 6], u);
  } else {
    strokeLine(c, [g.F, onNeck(g.RS.x)], na, nw, P.st === 'void' ? [10, 7] : null, u);
    if (xEnd > g.RS.x) strokeLine(c, [onNeck(g.RS.x), onNeck(xEnd)], alpha(tone, 0.7 * S.a), nw, [10, 7], u);
  }
  // the skeleton: foot → left shoulder → trough → head → trough → right shoulder (→ right foot)
  strokeLine(c, [g.F, g.LS, g.T1, g.HD, g.T2, g.RS], alpha(tone, S.a), w, S.dash, u);
  if (g.R) strokeLine(c, [g.RS, g.R], alpha(tone, S.a), w, g.Rdash ? [6, 6] : S.dash, u);
  // the measured move: the height mirrored past the neckline, a dashed line from the break (geometry, not a target to trade)
  if (g.R && !g.Rdash && P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
    strokeLine(c, [g.R, { x: g.R.x, y: g.y(P.tp) }], alpha(tone, 0.55 * S.a), Math.max(1, 0.02 * G.line), [4, 6], u);
  }
}

function flagBack(c, P, G, iLast, S, u, tone, w, nw) {
  const g = flagGeometry(P, G, iLast);
  const x0 = g.top.x, x1 = Math.max(x0, g.x(g.bR));
  const U0 = { x: x0, y: g.y(g.upP(P.p1)) }, U1 = { x: x1, y: g.y(g.upP(g.bR)) };
  const L0 = { x: x0, y: g.y(g.loP(P.p1)) }, L1 = { x: x1, y: g.y(g.loP(g.bR)) };
  // the channel: faintly filled, its two edges
  if (S.glow > 0 && x1 > x0) {
    path(c, [U0, U1, L1, L0]);
    c.closePath();
    c.fillStyle = alpha(tone, S.glow * 0.75);
    c.fill();
  }
  const dash = P.st === 'dev' || P.st === 'void' ? [10, 7] : null;
  strokeLine(c, [U0, U1], alpha(tone, S.a), nw, dash, u);
  strokeLine(c, [L0, L1], alpha(tone, 0.8 * S.a), nw, dash, u);
  // armed: the upper edge (the line to break) dashed on to the right edge
  const xEnd = g.end ?? G.right;
  if ((P.st === 'armed' || P.st === 'dev') && xEnd > x1) {
    const bE = g.bR - (xEnd - x1) / G.slot;
    strokeLine(c, [U1, { x: xEnd, y: g.y(g.upP(bE)) }], alpha(tone, 0.6 * S.a), nw, [10, 7], u);
  }
  // the pole: a soft halo, then the line
  strokeLine(c, [g.foot, g.top], alpha(tone, Math.max(0.08, S.glow * 1.2)), 3.2 * w, S.dash, u);
  strokeLine(c, [g.foot, g.top], alpha(tone, S.a), 1.5 * w, S.dash, u);
  // the measured move: the pole's length past the break, a dashed line (geometry, not a target to trade)
  if (P.ci != null && P.np != null && P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
    const xb = g.x(P.ci);
    strokeLine(c, [{ x: xb, y: g.y(P.np) }, { x: xb, y: g.y(P.tp) }], alpha(tone, 0.55 * S.a), Math.max(1, 0.02 * G.line), [4, 6], u);
  }
}

/** A short bar ("=") of half-width hw at (x, y): filled, or hollow (an outline). */
function bar(c, x, y, hw, th, color, hollow) {
  c.beginPath();
  c.rect(x - hw, y - th / 2, 2 * hw, th);
  if (hollow) {
    c.fillStyle = DB_COLORS.ring;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = Math.max(1, 0.4 * th);
    c.stroke();
  } else {
    c.strokeStyle = DB_COLORS.ring;
    c.lineWidth = Math.max(1.5, 0.5 * th);
    c.stroke();
    c.fillStyle = color;
    c.fill();
  }
}

/** A chevron (a V) of half-size s at (x, y), its point to `dir` (+1 down, −1 up): filled, or hollow. */
function chevron(c, x, y, s, dir, color, hollow, w) {
  const t = 0.55 * s;
  c.beginPath();
  c.moveTo(x - s, y - dir * 0.55 * s);
  c.lineTo(x, y + dir * 0.45 * s);
  c.lineTo(x + s, y - dir * 0.55 * s);
  c.lineTo(x + s, y - dir * (0.55 * s - t));
  c.lineTo(x, y + dir * (0.45 * s + t));
  c.lineTo(x - s, y - dir * (0.55 * s - t));
  c.closePath();
  c.lineJoin = 'round';
  if (hollow) {
    c.fillStyle = DB_COLORS.ring;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  } else {
    c.strokeStyle = DB_COLORS.ring;
    c.lineWidth = Math.max(1.5, 0.4 * s);
    c.stroke();
    c.fillStyle = color;
    c.fill();
  }
}

/** A cross of half-size s at (x, y). */
function cross(c, x, y, s, color, w) {
  c.lineCap = 'round';
  c.strokeStyle = DB_COLORS.ring;
  c.lineWidth = w + 2;
  for (const k of [0, 1]) {
    c.beginPath();
    c.moveTo(x - s, y - s); c.lineTo(x + s, y + s);
    c.moveTo(x + s, y - s); c.lineTo(x - s, y + s);
    if (k) { c.strokeStyle = color; c.lineWidth = w; }
    c.stroke();
  }
}

/** A ring of radius r at (x, y), its outline w wide. */
function ring(c, x, y, r, color, w) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

/** The measured move's tick at (x, yt), solid once reached. */
function tick(c, x, yt, hw, tone, hit, u) {
  c.setLineDash(hit ? [] : [3 * u / 79, 4 * u / 79]);
  c.strokeStyle = alpha(tone, hit ? 0.95 : 0.7);
  c.lineWidth = Math.max(1.5, 0.035 * u);
  c.beginPath();
  c.moveTo(x - 1.1 * hw, yt); c.lineTo(x + 1.1 * hw, yt);
  c.stroke();
  c.setLineDash([]);
}

/**
 * The marks over the candles (call after the double top / bottom's marks, before the structure
 * lines and words). G.left: the seconds left of the running candle.
 */
export function patternFront(c, cp, G) {
  const P = cp?.pat, iLast = P ? lastOf(cp, G) : -1;
  if (iLast < 0) return;
  const u = G.line, S = DB_STYLE[P.st];
  const tone = grey(P.st) ? DB_COLORS.dim : DB_COLORS.line, col = alpha(tone, Math.max(0.75, S.a));
  const m = { hw: Math.max(3, 0.42 * G.slot), th: Math.max(2, 0.055 * u), gap: 0.11 * u, cs: 0.17 * u, w: Math.max(1.5, 0.045 * u) };
  const inside = (x, y) => x >= G.area.x && x <= G.right && y >= G.area.y && y <= G.area.y + G.area.h;
  const beat = !Number.isFinite(G.left) || G.left % 2 === 0;
  c.save();
  clipArea(c, G);
  c.setLineDash([]);
  if (P.kind === 'hs') hsFront(c, P, G, iLast, u, tone, col, m, inside, beat);
  else flagFront(c, P, G, iLast, u, tone, col, m, inside, beat);
  c.restore();
}

function hsFront(c, P, G, iLast, u, tone, col, m, inside, beat) {
  const g = hsGeometry(P, G, iLast), s = P.s;
  // the bars on the shoulders (the right one hollow and breathing while it is forming); the head needs no mark (the trendlines own the diamonds)
  for (const [Q, b] of [[g.LS, P.ls], [g.RS, P.rs]]) {
    if (!inside(Q.x, Q.y)) continue;
    const forming = P.st === 'dev' && b === P.rs;
    bar(c, Q.x, Q.y, forming ? m.hw * (beat ? 1.15 : 1) : m.hw, m.th, col, forming);
  }
  // the break: a chevron beyond the neckline pointing the break's way (hollow grey: it failed)
  if (g.R && !g.Rdash) {
    const y = g.R.y + s * (m.gap + 0.5 * m.cs);
    if (inside(g.R.x, y)) chevron(c, g.R.x, y, m.cs, s, col, P.st === 'failed', m.w);
  }
  if (g.R && !g.Rdash && P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
    const yt = g.y(P.tp);
    if (yt >= G.area.y && yt <= G.area.y + G.area.h) tick(c, g.R.x, yt, m.hw, tone, P.why === 'hit', u);
  }
  // void: a cross where it went void (at the right shoulder, or on the neckline when its time ran out)
  if (P.st === 'void' && P.end != null) {
    const x = g.x(P.end), y = P.why === 'time' ? g.atX(x) : g.RS.y;
    if (inside(x, y)) cross(c, x, y, 0.6 * m.cs, alpha(DB_COLORS.dim, 0.95), m.w);
  }
  if (P.live && G.running) {
    const x = g.x(-1), sz = (beat ? 1.12 : 1) * m.cs, yn = g.atX(x);
    if (P.live === 'break' || P.live === 'back') {
      const y = yn + s * (m.gap + 0.5 * m.cs);
      if (inside(x, y)) chevron(c, x, y, sz, s, alpha(P.live === 'break' ? DB_COLORS.line : DB_COLORS.dim, 0.95), true, m.w);
    } else if (P.live === 'over') { if (inside(x, g.RS.y)) cross(c, x, g.RS.y, 0.6 * sz, alpha(DB_COLORS.dim, 0.95), m.w); }
    else if (P.live === 'hit' && P.tp != null) { const y = g.y(P.tp); if (inside(x, y)) ring(c, x, y, 0.55 * sz, alpha(DB_COLORS.line, 0.95), m.w); }
  }
}

function flagFront(c, P, G, iLast, u, tone, col, m, inside, beat) {
  const g = flagGeometry(P, G, iLast), s = P.s;
  // the flag's second high while it is forming: a hollow bar, breathing
  if (P.st === 'dev') {
    const x = g.x(P.p2), y = g.y(P.p2p);
    if (inside(x, y)) bar(c, x, y, m.hw * (beat ? 1.15 : 1), m.th, col, true);
  }
  // the break: a chevron beyond the upper edge pointing the break's way (hollow grey: it failed)
  if (P.ci != null && P.np != null) {
    const x = g.x(P.ci), y = g.y(P.np) - s * (m.gap + 0.5 * m.cs);
    if (inside(x, y)) chevron(c, x, y, m.cs, -s, col, P.st === 'failed', m.w);
    if (P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
      const yt = g.y(P.tp);
      if (yt >= G.area.y && yt <= G.area.y + G.area.h) tick(c, x, yt, m.hw, tone, P.why === 'hit', u);
    }
  }
  // void: a cross where it went void (on the lower edge when it gave way, on the upper one when its time ran out)
  if (P.st === 'void' && P.end != null) {
    const x = g.x(P.end), y = g.y(P.why === 'time' ? g.upP(P.end) : g.loP(P.end));
    if (inside(x, y)) cross(c, x, y, 0.6 * m.cs, alpha(DB_COLORS.dim, 0.95), m.w);
  }
  if (P.live && G.running) {
    const x = g.x(-1), sz = (beat ? 1.12 : 1) * m.cs;
    if (P.live === 'break') {
      const y = g.y(g.upP(-1)) - s * (m.gap + 0.5 * m.cs);
      if (inside(x, y)) chevron(c, x, y, sz, -s, alpha(DB_COLORS.line, 0.95), true, m.w);
    } else if (P.live === 'back') {
      const y = g.y(g.upP(-1)) - s * (m.gap + 0.5 * m.cs);
      if (inside(x, y)) chevron(c, x, y, sz, -s, alpha(DB_COLORS.dim, 0.95), true, m.w);
    } else if (P.live === 'deep') { const y = g.y(g.loP(-1)); if (inside(x, y)) cross(c, x, y, 0.6 * sz, alpha(DB_COLORS.dim, 0.95), m.w); }
    else if (P.live === 'hit' && P.tp != null) { const y = g.y(P.tp); if (inside(x, y)) ring(c, x, y, 0.55 * sz, alpha(DB_COLORS.line, 0.95), m.w); }
  }
}
