/*
 * Paints the chart patterns other than the double tops on the floating window's M5 chart: the head &
 * shoulders (src/analyzers/headShoulders.js), the triple tops and bottoms (triples.js), the flags
 * (flags.js), the pennants (pennants.js) and the triangles and wedges (triangles.js), in the double
 * tops' own language (src/ui/doubleDraw.js): the same champagne, the same widths and opacities per
 * state, the same marks. One pattern at a time, and only when no double top / bottom is on the chart
 * (src/data/patternFeed.js decides). Only canvas calls: no DOM, so tests can run it on a recording
 * fake context. No text here: the picture is a live video with no hover or tap, so every meaning is
 * a shape; only its name stands next to it, in very small letters (src/ui/patternName.js writes it, at
 * a place of patternSpots here).
 *  - Head & shoulders: a thin line from its left foot over the left shoulder, the left trough, the
 *    head, the right trough and the right shoulder to where it broke, over a soft glow that fills
 *    its three humps; its neckline is the line through the two troughs (it may tilt) and goes on at
 *    that tilt. A short bar ("=") across each shoulder's wick tip (two shoulders alike); the head
 *    needs no mark of its own (it is the highest hump; the diamonds are the trendlines').
 *  - Triple top (bottom): the same line over three humps alike, a short bar on each; its neckline level.
 *  - Flag: the pole a stronger line (with a soft halo) from its foot to its top, the flag a slim
 *    channel leaning against it, faintly filled, its two parallel edges drawn.
 *  - Pennant: the same pole, and at its top a small triangle instead of the channel.
 *  - Triangle, wedge: its two edges, each from its first touch, closing in, faintly filled between; while it
 *    waits both go on dashed to the tip where they meet (it may break either way). Which one it is
 *    (a flat top, a flat bottom, neither, both rising, both falling) is its shape alone.
 *  - Armed: the line price has to break (the neckline, the flag's upper edge) dashed on to the right
 *    edge. Confirmed: a small chevron beyond it at the breaking candle, pointing the break's way; the
 *    measured move as geometry: a dashed line from the break with a short tick at its end, never a
 *    price or a word (reached: the tick solid). Failed: grey, the chevron hollow. Void: grey and
 *    dashed, a small cross where it went void. Done: faded. Developing (the running candle; never
 *    kept): the pattern dashed, the forming point hollow and breathing with the market clock; the
 *    running candle's marks as the double tops' (hollow chevron, hollow grey cross, hollow ring).
 *  - Behind the candles (lines, glow, channel) and over them (bars and marks), clipped to the
 *    candles' area: never the price column or the top line.
 *    It never changes the price scale (what is off it is cut). Dimmed with the whole picture, once (no canvas opacity here).
 */
import { DB_COLORS, DB_STYLE, toneOf } from './doubleDraw.js';

/** The patterns' colours: the double tops' own (champagne, grey for failed or void, the dark rim of a mark). */
export const CP_COLORS = DB_COLORS;
/** Per state: the double tops' own widths, opacities, dashes and glows. */
export const CP_STYLE = DB_STYLE;

const STATES = new Set(Object.keys(DB_STYLE));
const FORMS = new Set(['asc', 'desc', 'sym', 'rise', 'fall']);
const FLAG_WHY = new Set(['deep', 'time', 'back', 'hit', 'stall']), FLAG_LIVE = new Set(['break', 'deep', 'back', 'hit']), HUMPS_LIVE = new Set(['break', 'over', 'back', 'hit']);
const WHY = { hs: new Set(['over', 'third', 'time', 'back', 'hit', 'stall']), tpl: new Set(['over', 'fourth', 'time', 'back', 'hit', 'stall']), flag: FLAG_WHY, pen: FLAG_WHY, tri: new Set(['time', 'back', 'hit', 'stall']) };
const LIVE = { hs: HUMPS_LIVE, tpl: HUMPS_LIVE, flag: FLAG_LIVE, pen: FLAG_LIVE, tri: new Set(['up', 'down', 'back', 'hit']) };

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const HUMPS = new Set(['hs', 'tpl']);
const grey = (st) => st === 'failed' || st === 'void';
const whole = (x) => Number.isInteger(x) && x >= -1;
const idx = (x) => (whole(x) ? x : null);
const num = (x) => (Number.isFinite(x) ? x : null);

/**
 * The picture's pattern from the feed's reading ({ t, a, pat }: an engine's own reading), or null
 * when it is not whole: every number finite, every candle offset a whole number (−1: the running
 * candle) in its order, the kind and state known. A reading with no pattern stays { t, a, pat: null }.
 */
export function patternsOf(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || !(m.a > 0)) return null;
  const P = m.pat, none = { t: m.t, a: m.a, pat: null };
  if (P == null || typeof P !== 'object' || !STATES.has(P.st) || !Object.hasOwn(WHY, P.kind)) return none;
  if (!(P.s === 1 || P.s === -1 || (P.kind === 'tri' && P.s === 0 && P.ci == null))) return none; // (a triangle has no side until it breaks)
  const all = (...xs) => xs.every(Number.isFinite), keep = (...ks) => Object.fromEntries(ks.map((k) => [k, P[k]]));
  const give = (ok, own) => (!ok() ? none : { t: m.t, a: m.a, pat: { kind: P.kind, id: String(P.id ?? ''), s: P.s, st: P.st, ci: idx(P.ci), end: idx(P.end), np: num(P.np), tp: num(P.tp),
    why: WHY[P.kind].has(P.why) ? P.why : null, live: LIVE[P.kind].has(P.live) ? P.live : null, ...own() } });
  if (P.kind === 'hs') {
    return give(() => [P.f, P.ls, P.t1, P.hd, P.t2, P.rs].every(whole) && all(P.lsp, P.t1p, P.hdp, P.t2p, P.rsp) && P.f >= P.ls && P.ls > P.t1 && P.t1 > P.hd && P.hd > P.t2 && P.t2 > P.rs,
      () => keep('f', 'ls', 't1', 'hd', 't2', 'rs', 'lsp', 't1p', 'hdp', 't2p', 'rsp'));
  }
  if (P.kind === 'tpl') {
    return give(() => [P.f, P.p1, P.m1, P.p2, P.m2, P.p3].every(whole) && all(P.p1p, P.m1p, P.p2p, P.m2p, P.p3p, P.np) && P.f >= P.p1 && P.p1 > P.m1 && P.m1 > P.p2 && P.p2 > P.m2 && P.m2 > P.p3,
      () => keep('f', 'p1', 'm1', 'p2', 'm2', 'p3', 'p1p', 'm1p', 'p2p', 'm2p', 'p3p'));
  }
  if (P.kind === 'flag') return give(() => [P.f, P.p1, P.p2].every(whole) && all(P.fp, P.p1p, P.p2p) && P.w > 0 && P.f > P.p1 && P.p1 > P.p2, () => keep('f', 'p1', 'p2', 'fp', 'p1p', 'p2p', 'w'));
  if (P.kind === 'pen') {
    return give(() => [P.f, P.p1, P.p2, P.d, P.e, P.x].every(whole) && all(P.fp, P.p1p, P.p2p, P.dp, P.ep, P.tip) && P.f > P.p1 && P.p1 > P.p2 && P.p1 > P.d && P.d > P.e && P.x === Math.min(P.p2, P.e) && P.tip < P.x,
      () => keep('f', 'p1', 'p2', 'd', 'e', 'x', 'tip', 'fp', 'p1p', 'p2p', 'dp', 'ep'));
  }
  return give(() => FORMS.has(P.form) && [P.xu, P.xl, P.x1].every(whole) && all(P.tip, P.u0, P.u1, P.l0, P.l1) && Math.min(P.xu, P.xl) > P.x1 && P.x1 > P.tip && P.u1 > P.l1,
    () => ({ ...keep('form', 'xu', 'xl', 'x1', 'tip', 'u0', 'u1', 'l0', 'l1'), side: P.side === 1 || P.side === -1 ? P.side : 0 }));
}

/** The index of the newest finished candle among the candles drawn, or −1 when the reading is not of these candles. */
function lastOf(cp, G) {
  const i = G.list.length - 1 - (G.running ? 1 : 0);
  return i >= 0 && G.list[i].t === cp.t ? i : -1;
}

/** Clips to the candles' area (never the price column or the top line). */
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

/**
 * A pattern of humps in the picture (a head & shoulders, a triple top): its points from the left foot
 * on, its tops with a bar ([point, candles back]), the hump its glow is brightest at, the last one,
 * the neckline's price at a candle `b` back, the right foot, where it is given way (`over`: a y).
 */
function humpGeometry(P, G, iLast) {
  const x = (b) => G.midOf(iLast - b), y = (p) => G.py(p), hs = P.kind === 'hs';
  const neckP = hs ? (b) => P.t1p + ((P.t2p - P.t1p) * (P.t1 - b)) / (P.t1 - P.t2) : () => P.np;
  const atX = (px) => { // the neckline's y at a picture x (candles are evenly spaced)
    const b = hs ? P.t1 - (px - x(P.t1)) / G.slot : 0;
    return y(neckP(b));
  };
  const pt = (b, p) => ({ x: x(b), y: y(p) }), F = pt(P.f, neckP(P.f)), end = P.end != null ? x(P.end) : null;
  const tops = (hs ? [[P.ls, P.lsp], [P.rs, P.rsp]] : [[P.p1, P.p1p], [P.p2, P.p2p], [P.p3, P.p3p]]).map(([b, p]) => [pt(b, p), b]);
  const [bl, pl] = hs ? [P.rs, P.rsp] : [P.p3, P.p3p], last = tops.at(-1)[0];
  const pts = hs ? [F, tops[0][0], pt(P.t1, P.t1p), pt(P.hd, P.hdp), pt(P.t2, P.t2p), last] : [F, tops[0][0], pt(P.m1, P.m1p), tops[1][0], pt(P.m2, P.m2p), last];
  const high = hs ? pts[3] : tops.map(([Q]) => Q).reduce((p, q) => (P.s * (q.y - p.y) < 0 ? q : p));
  let R = null, Rdash = false;
  if (P.ci != null && P.np != null) R = { x: x(P.ci), y: y(P.np) };
  else if (P.st === 'armed' || P.st === 'void') {
    const b = P.st === 'void' && P.end != null ? P.end : 0;
    const cl = G.list[iLast - b]?.c;
    if (Number.isFinite(cl) && b < bl) {
      const n = neckP(b), lo = Math.min(n, pl), hi = Math.max(n, pl);
      R = { x: x(b), y: y(Math.min(hi, Math.max(lo, cl))) };
      Rdash = true;
    }
  }
  return { F, pts, tops, high, last, forming: bl, over: hs ? last.y : high.y, R, Rdash, x, y, neckP, atX, end };
}

/**
 * A pattern between two edges in the picture (a flag, a pennant, a triangle, a wedge): the price
 * `edge(s, b)` of the edge a break the way s goes through, at a candle `b` back; its right end; where
 * it is given way (`gone`: a price at its end); the touch forming (`touch`: candles back, price). A
 * flag and a pennant have a pole (foot, top) and one way to break, a triangle none and two.
 */
function laneGeometry(P, G, iLast) {
  const x = (b) => G.midOf(iLast - b), y = (p) => G.py(p), end = P.end != null ? x(P.end) : null, free = P.kind === 'tri';
  const line = (b0, p0, b1, p1) => (b) => p0 + ((p1 - p0) * (b0 - (P.tip == null ? b : Math.max(b, P.tip)))) / (b0 - b1); // (edges that meet: held level past the tip)
  const up = free ? line(P.xu, P.u0, P.x1, P.u1) : line(P.p1, P.p1p, P.p2, P.p2p);
  const lo = free ? line(P.xl, P.l0, P.x1, P.l1) : P.kind === 'pen' ? line(P.d, P.dp, P.e, P.ep) : (b) => up(b) - P.s * P.w;
  const edge = (s, b) => (s === (free ? 1 : P.s) ? up(b) : lo(b));
  const newest = free ? P.x1 : P.kind === 'pen' ? P.x : P.p2, touch = [newest, free ? edge(P.side || 1, newest) : P.kind === 'pen' && P.x === P.e && P.x !== P.p2 ? P.ep : P.p2p];
  const bR = P.ci ?? (P.st === 'void' && P.end != null ? P.end : P.st === 'dev' ? Math.min(newest, 0) : P.end ?? 0);
  const gone = P.end == null ? null : free ? (up(P.end) + lo(P.end)) / 2 : P.why === 'time' ? up(P.end) : lo(P.end);
  return { x, y, free, up, lo, edge, bR, touch, gone, end, b0: free ? P.xu : P.p1, d0: free ? P.xl : P.kind === 'pen' ? P.d : P.p1,
    ...(free ? {} : { foot: { x: x(P.f), y: y(P.fp) }, top: { x: x(P.p1), y: y(P.p1p) } }) };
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
  if (HUMPS.has(P.kind)) humpBack(c, P, G, iLast, S, u, tone, w, nw);
  else laneBack(c, P, G, iLast, S, u, tone, w, nw);
  c.setLineDash([]);
  c.restore();
}

function humpBack(c, P, G, iLast, S, u, tone, w, nw) {
  const g = humpGeometry(P, G, iLast);
  const onNeck = (px) => ({ x: px, y: g.atX(px) });
  // the glow: the three humps between the skeleton and the neckline, brightest at the head (the highest top)
  if (S.glow > 0) {
    const rEnd = g.R ? g.R.x : g.last.x;
    const pts = [...g.pts, ...(g.R ? [g.R] : []), onNeck(rEnd)];
    let fill = alpha(tone, S.glow * 0.6);
    const yn = g.atX(g.high.x);
    if (typeof c.createLinearGradient === 'function' && Math.abs(yn - g.high.y) > 1) {
      const gr = c.createLinearGradient(0, g.high.y, 0, yn);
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
    strokeLine(c, [g.F, onNeck(g.last.x)], na, nw, P.st === 'void' ? [10, 7] : null, u);
    if (xEnd > g.last.x) strokeLine(c, [onNeck(g.last.x), onNeck(xEnd)], alpha(tone, 0.7 * S.a), nw, [10, 7], u);
  }
  // the skeleton: foot → left shoulder → trough → head → trough → right shoulder (→ right foot); a triple's three tops the same
  strokeLine(c, g.pts, alpha(tone, S.a), w, S.dash, u);
  if (g.R) strokeLine(c, [g.last, g.R], alpha(tone, S.a), w, g.Rdash ? [6, 6] : S.dash, u);
  // the measured move: the height mirrored past the neckline, a dashed line from the break (geometry, not a target to trade)
  if (g.R && !g.Rdash && P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
    strokeLine(c, [g.R, { x: g.R.x, y: g.y(P.tp) }], alpha(tone, 0.55 * S.a), Math.max(1, 0.02 * G.line), [4, 6], u);
  }
}

function laneBack(c, P, G, iLast, S, u, tone, w, nw) {
  const g = laneGeometry(P, G, iLast), at = (f, b) => ({ x: g.x(b), y: g.y(f(b)) });
  const U0 = at(g.up, g.b0), U1 = at(g.up, g.bR), L0 = at(g.lo, g.d0), L1 = at(g.lo, g.bR), x1 = U1.x;
  // between the edges: faintly filled (a triangle from where both are), then its two edges (a triangle's each from its own first touch, a pennant's lower one from its lowest low)
  if (S.glow > 0 && x1 > U0.x) {
    const both = Math.min(g.b0, g.d0);
    path(c, g.free ? [at(g.up, both), U1, L1, at(g.lo, both)] : [U0, U1, L1, L0]);
    c.closePath();
    c.fillStyle = alpha(tone, S.glow * (g.free ? 0.6 : 0.75));
    c.fill();
  }
  const dash = P.st === 'dev' || P.st === 'void' ? [10, 7] : null, ew = g.free ? w : nw; // (a triangle is its edges)
  strokeLine(c, [U0, U1], alpha(tone, S.a), ew, dash, u);
  strokeLine(c, [L0, L1], alpha(tone, (g.free ? 1 : 0.8) * S.a), ew, dash, u);
  // armed: the edge to break (a triangle's both, to the tip) dashed on to the right edge
  const xEnd = g.end ?? G.right, bE = g.bR - (xEnd - x1) / G.slot;
  if ((P.st === 'armed' || P.st === 'dev') && xEnd > x1) {
    const far = P.tip == null ? bE : Math.max(bE, P.tip), to = P.tip == null ? xEnd : Math.min(xEnd, g.x(P.tip));
    for (const s of g.free ? [1, -1] : [P.s]) if (to > x1) strokeLine(c, [s === (g.free ? 1 : P.s) ? U1 : L1, { x: to, y: g.y(g.edge(s, far)) }], alpha(tone, 0.6 * S.a), nw, [10, 7], u);
  }
  if (g.foot) {
    // the pole: a soft halo, then the line
    strokeLine(c, [g.foot, g.top], alpha(tone, Math.max(0.08, S.glow * 1.2)), 3.2 * w, S.dash, u);
    strokeLine(c, [g.foot, g.top], alpha(tone, S.a), 1.5 * w, S.dash, u);
  }
  // the measured move: the pole's length (a triangle's width) past the break, a dashed line (geometry, not a target to trade)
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
  if (HUMPS.has(P.kind)) humpFront(c, P, G, iLast, u, tone, col, m, inside, beat);
  else laneFront(c, P, G, iLast, u, tone, col, m, inside, beat);
  c.restore();
}

function humpFront(c, P, G, iLast, u, tone, col, m, inside, beat) {
  const g = humpGeometry(P, G, iLast), s = P.s;
  // the bars on the shoulders, or on the three tops (the last one hollow and breathing while it is forming); the head needs no mark (the trendlines own the diamonds)
  for (const [Q, b] of g.tops) {
    if (!inside(Q.x, Q.y)) continue;
    const forming = P.st === 'dev' && b === g.forming;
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
  // void: a cross where it went void (at the right shoulder, the tops, or on the neckline when its time ran out)
  if (P.st === 'void' && P.end != null) {
    const x = g.x(P.end), y = P.why === 'time' ? g.atX(x) : g.over;
    if (inside(x, y)) cross(c, x, y, 0.6 * m.cs, alpha(DB_COLORS.dim, 0.95), m.w);
  }
  if (P.live && G.running) {
    const x = g.x(-1), sz = (beat ? 1.12 : 1) * m.cs, yn = g.atX(x);
    if (P.live === 'break' || P.live === 'back') {
      const y = yn + s * (m.gap + 0.5 * m.cs);
      if (inside(x, y)) chevron(c, x, y, sz, s, alpha(P.live === 'break' ? DB_COLORS.line : DB_COLORS.dim, 0.95), true, m.w);
    } else if (P.live === 'over') { if (inside(x, g.over)) cross(c, x, g.over, 0.6 * sz, alpha(DB_COLORS.dim, 0.95), m.w); }
    else if (P.live === 'hit' && P.tp != null) { const y = g.y(P.tp); if (inside(x, y)) ring(c, x, y, 0.55 * sz, alpha(DB_COLORS.line, 0.95), m.w); }
  }
}

function laneFront(c, P, G, iLast, u, tone, col, m, inside, beat) {
  const g = laneGeometry(P, G, iLast), s = P.s;
  // the touch that is forming (a flag's second high, a pennant's or a triangle's last touch): a hollow bar, breathing
  if (P.st === 'dev') {
    const x = g.x(g.touch[0]), y = g.y(g.touch[1]);
    if (inside(x, y)) bar(c, x, y, m.hw * (beat ? 1.15 : 1), m.th, col, true);
  }
  // the break: a chevron beyond the edge pointing the break's way (hollow grey: it failed)
  if (P.ci != null && P.np != null) {
    const x = g.x(P.ci), y = g.y(P.np) - s * (m.gap + 0.5 * m.cs);
    if (inside(x, y)) chevron(c, x, y, m.cs, -s, col, P.st === 'failed', m.w);
    if (P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
      const yt = g.y(P.tp);
      if (yt >= G.area.y && yt <= G.area.y + G.area.h) tick(c, x, yt, m.hw, tone, P.why === 'hit', u);
    }
  }
  // void: a cross where it went void (on the lower edge when it gave way, on the upper one when its time ran out; a triangle's between the two)
  if (P.st === 'void' && P.end != null) {
    const x = g.x(P.end), y = g.y(g.gone);
    if (inside(x, y)) cross(c, x, y, 0.6 * m.cs, alpha(DB_COLORS.dim, 0.95), m.w);
  }
  if (P.live && G.running) {
    const x = g.x(-1), sz = (beat ? 1.12 : 1) * m.cs;
    if (P.live === 'hit') { const y = g.y(P.tp ?? NaN); if (inside(x, y)) ring(c, x, y, 0.55 * sz, alpha(DB_COLORS.line, 0.95), m.w); }
    else if (P.live === 'deep') { const y = g.y(g.lo(-1)); if (inside(x, y)) cross(c, x, y, 0.6 * sz, alpha(DB_COLORS.dim, 0.95), m.w); }
    else {
      const way = P.live === 'up' ? 1 : P.live === 'down' ? -1 : s, y = g.y(g.edge(way, -1)) - way * (m.gap + 0.5 * m.cs); // giving way now, or back inside now
      if (inside(x, y)) chevron(c, x, y, sz, -way, alpha(P.live === 'back' ? DB_COLORS.dim : DB_COLORS.line, 0.95), true, m.w);
    }
  }
}

/**
 * Where its name may stand (src/ui/patternName.js picks the clearest and writes it): { kind, form, s, tone, spots, own (its lines, for the name
 * to keep clear of) } or null. Humps: over the head (the highest top), beside it, else on the neckline's far side. A flag, a pennant: beside
 * the pole's top, along the lane's edges. A triangle, a wedge: along either edge.
 */
export function patternSpots(cp, G) {
  const P = cp?.pat, iLast = P ? lastOf(cp, G) : -1;
  if (iLast < 0) return null;
  const base = { kind: P.kind, form: P.form ?? null, s: P.s, tone: toneOf(P.st) };
  const line = (p, q) => ({ x0: p.x, y0: p.y, x1: q.x, y1: q.y }), out = P.s > 0 ? -1 : 1;
  if (HUMPS.has(P.kind)) {
    const { F, pts, tops, high, last, R, atX } = humpGeometry(P, G, iLast), all = [...pts, ...(R ? [R] : [])];
    const side = P.kind === 'hs' ? [high, high] : [tops[0][0], last], first = tops[0][0], mid = (first.x + last.x) / 2;
    return { ...base, own: all.slice(1).map((p, i) => line(all[i], p)), spots: [
      { x: P.kind === 'hs' ? high.x : mid, y: high.y, h: 0, v: out, cost: 0 },
      { x: side[1].x + G.slot / 2, y: side[1].y, h: 1, v: -out, cost: 0.1 }, { x: side[0].x - G.slot / 2, y: side[0].y, h: -1, v: -out, cost: 0.12 },
      { x: first.x, y: first.y, h: 0, v: out, cost: 0.3 }, { x: last.x, y: last.y, h: 0, v: out, cost: 0.3 },
      { x: mid, edge: atX, h: 0, v: -out, cost: 0.25 }, { x: (F.x + first.x) / 2, edge: atX, h: 0, v: -out, cost: 0.3 }, { x: high.x, y: high.y, h: 0, v: out, row: 1, cost: 0.4 }] };
  }
  const g = laneGeometry(P, G, iLast), at = (f, b) => ({ x: g.x(b), y: g.y(f(b)) }), xEnd = g.x(g.bR), back = (px) => g.bR + (xEnd - px) / G.slot;
  // along an edge, from its first touch to its end: in its middle, then toward its two ends (cut to what is on the chart)
  const along = (f, b0, v, cost) => {
    const l = Math.max(G.area.x, g.x(b0)), r = Math.min(xEnd, G.right);
    return r > l ? [[0.5, 0], [0.2, 0.04], [0.8, 0.05]].map(([k, more]) => ({ x: l + k * (r - l), edge: (px) => g.y(f(back(px))), h: 0, v, cost: cost + more })) : [];
  };
  const own = [line(at(g.up, g.b0), at(g.up, g.bR)), line(at(g.lo, g.d0), at(g.lo, g.bR))];
  if (g.free) return { ...base, own, spots: [...along(g.up, g.b0, -1, P.form === 'desc' || P.form === 'fall' ? 0.08 : 0), ...along(g.lo, g.d0, 1, P.form === 'desc' || P.form === 'fall' ? 0 : 0.08)] };
  // (a flag's upper edge is the one it breaks through: over it a bull's, under it a bear's)
  own.push(line(g.foot, g.top));
  return { ...base, own, spots: [{ x: g.top.x - G.slot / 2, y: g.top.y, h: -1, v: P.s, cost: 0 }, ...along(g.up, g.b0, -P.s, 0.05), ...along(g.lo, g.d0, P.s, 0.12),
    { x: (g.foot.x + g.top.x) / 2, y: (g.foot.y + g.top.y) / 2, h: -1, v: 0, cost: 0.2 }] };
}
