/*
 * Paints the double tops and bottoms (src/analyzers/doubles.js) on the floating window's M5
 * chart. Only canvas calls: no DOM,
 * so tests can run it on a recording fake context. No text here: the picture is a live video with
 * no hover or tap, so every meaning is a shape; only its name stands next to it, in very small letters
 * (src/ui/patternName.js writes it, at a place of doubleSpots here).
 *  - One colour of its own, champagne, that nothing else on the chart has (candles and structure
 *    green / red, ranges blue, POC amber, key level violet, trendlines aqua; measured: told apart
 *    from every one of them with normal, protan, deutan and tritan colour vision, mockups/doubles
 *    README). It has no side: an M is a top and a W a bottom by its shape, so the pattern never
 *    looks like a buy or a sell.
 *  - The pattern is drawn as what it is, an M (a W) standing on its neckline: a thin line from its
 *    left foot up to the first top, down to the trough, up to the second top and down to where it
 *    broke, over a soft glow that fills its two humps. Nothing else on the chart is a zig-zag or a
 *    filled shape, so it is told from the level lines without the colour. Its neckline starts at
 *    the M's foot (the key level runs across the whole chart, a range's edges along its box only).
 *  - On each top a short bar across the wick's tip, the two at their own heights: "=", two tops alike.
 *  - Armed (the M stands, its neckline not broken): the glow faint, the right leg dashed down to the
 *    newest close, the neckline dashed on to the right edge (the line price has to break).
 *  - Confirmed: the right leg lands on the neckline at the breaking candle, a small chevron there
 *    points the break's way, the glow is stronger; past it the neckline goes on dotted. The
 *    measured move (the pattern's height mirrored past the neckline) as geometry: a dashed drop from
 *    the break with a short tick at its end, never a price or a word. Reached: the tick solid.
 *  - Failed (closed back inside): grey, the chevron hollow (as the range's failed breakout).
 *    Void (the tops gave way, a third top, or no break in time): grey and dashed, a small cross
 *    where it went void. Done: the whole pattern faded. A finished pattern is gone a few candles later (DB_KEEP).
 *  - Developing (the running candle; never kept): a second top forming is the M drawn dashed, its
 *    second bar hollow and breathing (bigger on the even second of the market clock, as the LIVE
 *    dot); the neckline giving way now is a hollow chevron on the running candle, the tops giving
 *    way now a hollow grey cross, a confirmed one back inside now a hollow grey chevron, the measured
 *    move reached now a hollow ring.
 *  - Behind the candles (the lines and the glow) and over them (the bars and marks), clipped to the
 *    candles' area: the price column at the right of the dashboard and the top line are never reached.
 *    It never changes
 *    the price scale (what is off it is cut).
 *  - The whole picture dimmed (data not live): it dims with it, once (its colours carry their own
 *    opacity; the canvas's own opacity is never set here).
 */

/** The patterns' colours: champagne (the pattern), grey (failed or void), the dark rim that keeps a mark off a wick. */
export const DB_COLORS = Object.freeze({ line: '#eedd88', dim: '#8a93a6', ring: '#05070b' });

/** Per state: line width (in lines), line opacity, dash of the skeleton (at 79 px a line; null solid), glow opacity (0 none). */
export const DB_STYLE = Object.freeze({
  dev: Object.freeze({ w: 0.028, a: 0.85, dash: [10, 7], glow: 0 }),
  armed: Object.freeze({ w: 0.032, a: 0.95, dash: null, glow: 0.13 }),
  confirmed: Object.freeze({ w: 0.036, a: 1, dash: null, glow: 0.2 }),
  done: Object.freeze({ w: 0.032, a: 0.6, dash: null, glow: 0.09 }),
  failed: Object.freeze({ w: 0.03, a: 0.75, dash: null, glow: 0.06 }),
  void: Object.freeze({ w: 0.03, a: 0.7, dash: [10, 7], glow: 0 }),
});
const STATES = new Set(Object.keys(DB_STYLE));
const LIVE = new Set(['break', 'over', 'back', 'hit']);
const WHY = new Set(['over', 'third', 'time', 'back', 'hit', 'stall']);

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const grey = (st) => st === 'failed' || st === 'void';

/**
 * The picture's pattern from the engine's reading (doubleReading: { t, a, pat }), or null when it is
 * not whole: every number finite, every candle offset a whole number (−1: the running candle), the
 * state known. A reading with no pattern stays { t, a, pat: null }.
 */
export function doublesOf(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || !(m.a > 0)) return null;
  const P = m.pat;
  if (P == null) return { t: m.t, a: m.a, pat: null };
  const b = (x) => Number.isInteger(x) && x >= -1;
  const ok = P && (P.s === 1 || P.s === -1) && STATES.has(P.st) && [P.f, P.p1, P.tr, P.p2].every(b)
    && [P.p1p, P.trp, P.p2p].every(Number.isFinite) && P.f >= P.p1 && P.p1 > P.tr && P.tr > P.p2;
  if (!ok) return { t: m.t, a: m.a, pat: null };
  const idx = (x) => (b(x) ? x : null);
  return {
    t: m.t, a: m.a,
    pat: { id: String(P.id ?? ''), s: P.s, st: P.st, why: WHY.has(P.why) ? P.why : null, f: P.f, p1: P.p1, tr: P.tr, p2: P.p2,
      ci: idx(P.ci), end: idx(P.end), p1p: P.p1p, trp: P.trp, p2p: P.p2p, tp: Number.isFinite(P.tp) ? P.tp : null, live: LIVE.has(P.live) ? P.live : null },
  };
}

/**
 * Where the pattern goes among the candles drawn (G from the chart: list (the candles, newest last),
 * running (the last is the running one), midOf, py, area, right (the candles' right edge), slot,
 * line, left): the index of the newest finished candle, or −1 when the reading is not of these
 * candles (an older reading: nothing is drawn rather than a pattern in the wrong place).
 */
function lastOf(db, G) {
  const i = G.list.length - 1 - (G.running ? 1 : 0);
  return i >= 0 && G.list[i].t === db.t ? i : -1;
}

/** The pattern's points in the picture: x of a candle `b` back (−1: the running one), y of a price. */
function geometry(P, G, iLast) {
  const x = (b) => G.midOf(iLast - b), y = (p) => G.py(p);
  const yn = y(P.trp);
  const pt = (b, p) => ({ x: x(b), y: y(p) });
  const F = { x: x(P.f), y: yn }, A = pt(P.p1, P.p1p), T = pt(P.tr, P.trp), B = pt(P.p2, P.p2p);
  // the right foot: where it broke (confirmed or after); armed / void: the newest close, never past the neckline or the second top
  let R = null, Rdash = false, end = null;
  if (P.ci != null) R = { x: x(P.ci), y: yn };
  else if (P.st === 'armed' || P.st === 'void') {
    const b = P.st === 'void' && P.end != null ? P.end : 0;
    const c = G.list[iLast - b]?.c;
    if (Number.isFinite(c) && iLast - b > iLast - P.p2) {
      const lo = Math.min(P.trp, P.p2p), hi = Math.max(P.trp, P.p2p);
      R = { x: x(b), y: y(Math.min(hi, Math.max(lo, c))) };
      Rdash = true;
    }
  }
  if (P.end != null) end = x(P.end);
  return { F, A, T, B, R, Rdash, yn, end, x, y };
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
 * The pattern itself, behind the candles (call after the key level line, before the trendlines and
 * the candles): its glow, its neckline, its skeleton and the measured move's drop.
 */
export function doubleBack(c, db, G) {
  const P = db?.pat, iLast = P ? lastOf(db, G) : -1;
  if (iLast < 0) return;
  const S = DB_STYLE[P.st], u = G.line / 79, g = geometry(P, G, iLast), tone = grey(P.st) ? DB_COLORS.dim : DB_COLORS.line;
  const w = Math.max(1, S.w * G.line);
  c.save();
  clipArea(c, G);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // the glow: the two humps between the skeleton and the neckline, brightest at the tops
  if (S.glow > 0) {
    const pts = [g.F, g.A, g.T, g.B, ...(g.R ? [g.R, ...(g.Rdash ? [{ x: g.R.x, y: g.yn }] : [])] : [{ x: g.B.x, y: g.yn }])];
    const yTop = Math.min(g.A.y, g.B.y) * (P.s > 0 ? 1 : 0) + Math.max(g.A.y, g.B.y) * (P.s > 0 ? 0 : 1);
    let fill = alpha(tone, S.glow * 0.6);
    if (typeof c.createLinearGradient === 'function' && Math.abs(g.yn - yTop) > 1) {
      const gr = c.createLinearGradient(0, yTop, 0, g.yn);
      gr.addColorStop(0, alpha(tone, S.glow));
      gr.addColorStop(1, alpha(tone, S.glow * 0.15));
      fill = gr;
    }
    path(c, pts);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  // the neckline: from the M's foot; on to the right edge while it waits (dashed) or after the break (dotted) until the pattern ends
  const nw = Math.max(1, 0.026 * G.line), na = alpha(tone, Math.min(1, S.a));
  const xEnd = g.end ?? G.right;
  if (P.st === 'dev') strokeLine(c, [g.F, { x: G.right, y: g.yn }], alpha(tone, 0.55), nw, [10, 7], u);
  else if (g.R && !g.Rdash) {
    strokeLine(c, [g.F, g.R], na, nw, null, u);
    if (xEnd > g.R.x) strokeLine(c, [g.R, { x: xEnd, y: g.yn }], alpha(tone, 0.75 * S.a), nw, [2, 6], u);
  } else {
    strokeLine(c, [g.F, { x: g.B.x, y: g.yn }], na, nw, P.st === 'void' ? [10, 7] : null, u);
    if (xEnd > g.B.x) strokeLine(c, [{ x: g.B.x, y: g.yn }, { x: xEnd, y: g.yn }], alpha(tone, 0.7 * S.a), nw, [10, 7], u);
  }
  // the skeleton: foot → first top → trough → second top (→ right foot)
  strokeLine(c, [g.F, g.A, g.T, g.B], alpha(tone, S.a), w, S.dash, u);
  if (g.R) strokeLine(c, [g.B, g.R], alpha(tone, S.a), w, g.Rdash ? [6, 6] : S.dash, u);
  // the measured move: the height mirrored past the neckline, a dashed drop from the break (geometry, not a target to trade)
  if (g.R && !g.Rdash && P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
    const yt = g.y(P.tp), x0 = g.R.x;
    strokeLine(c, [{ x: x0, y: g.yn }, { x: x0, y: yt }], alpha(tone, 0.55 * S.a), Math.max(1, 0.02 * G.line), [4, 6], u);
  }
  c.setLineDash([]);
  c.restore();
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
  const t = 0.55 * s; // the arms' thickness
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

/**
 * The marks over the candles (call after the trendlines' marks, before the structure lines and
 * words): the bars on the tops, the chevron of the break, the cross of a void, the measured move's
 * tick, and the running candle's developing mark. G.left: the seconds left of the running candle.
 */
export function doubleFront(c, db, G) {
  const P = db?.pat, iLast = P ? lastOf(db, G) : -1;
  if (iLast < 0) return;
  const u = G.line, g = geometry(P, G, iLast), S = DB_STYLE[P.st];
  const tone = grey(P.st) ? DB_COLORS.dim : DB_COLORS.line, col = alpha(tone, Math.max(0.75, S.a));
  const hw = Math.max(3, 0.42 * G.slot), th = Math.max(2, 0.055 * u), gap = 0.11 * u, cs = 0.17 * u, w = Math.max(1.5, 0.045 * u);
  const inside = (x, y) => x >= G.area.x && x <= G.right && y >= G.area.y && y <= G.area.y + G.area.h;
  const beat = !Number.isFinite(G.left) || G.left % 2 === 0;
  c.save();
  clipArea(c, G);
  c.setLineDash([]);
  // the bars on the tops, across the wick's tip (the second one hollow and breathing while it is forming)
  for (const [Q, b] of [[g.A, P.p1], [g.B, P.p2]]) {
    const y = Q.y;
    if (!inside(Q.x, y)) continue;
    const forming = P.st === 'dev' && b === P.p2;
    bar(c, Q.x, y, forming ? hw * (beat ? 1.15 : 1) : hw, th, col, forming);
  }
  // the break: a chevron beyond the neckline pointing the break's way (hollow grey: it failed)
  if (g.R && !g.Rdash) {
    const y = g.yn + P.s * (gap + 0.5 * cs);
    if (inside(g.R.x, y)) chevron(c, g.R.x, y, cs, P.s, col, P.st === 'failed', w);
  }
  // the measured move's tick (solid once reached)
  if (g.R && !g.Rdash && P.tp != null && (P.st === 'confirmed' || P.st === 'done')) {
    const yt = g.y(P.tp);
    if (yt >= G.area.y && yt <= G.area.y + G.area.h) {
      const hit = P.why === 'hit';
      c.setLineDash(hit ? [] : [3 * u / 79, 4 * u / 79]);
      c.strokeStyle = alpha(tone, hit ? 0.95 : 0.7);
      c.lineWidth = Math.max(1.5, 0.035 * u);
      c.beginPath();
      c.moveTo(g.R.x - 1.1 * hw, yt); c.lineTo(g.R.x + 1.1 * hw, yt);
      c.stroke();
      c.setLineDash([]);
    }
  }
  // void: a cross where it went void (at the tops, or on the neckline when its time ran out)
  if (P.st === 'void' && P.end != null) {
    const x = g.x(P.end), y = P.why === 'time' ? g.yn : Math.min(g.A.y, g.B.y) * (P.s > 0 ? 1 : 0) + Math.max(g.A.y, g.B.y) * (P.s > 0 ? 0 : 1);
    if (inside(x, y)) cross(c, x, y, 0.6 * cs, alpha(DB_COLORS.dim, 0.95), w);
  }
  // the running candle (developing, never kept)
  if (P.live && G.running) {
    const x = g.x(-1), s = (beat ? 1.12 : 1) * cs;
    if (P.live === 'break') { const y = g.yn + P.s * (gap + 0.5 * cs); if (inside(x, y)) chevron(c, x, y, s, P.s, alpha(DB_COLORS.line, 0.95), true, w); }
    else if (P.live === 'back') { const y = g.yn + P.s * (gap + 0.5 * cs); if (inside(x, y)) chevron(c, x, y, s, P.s, alpha(DB_COLORS.dim, 0.95), true, w); }
    else if (P.live === 'over') {
      const y = Math.min(g.A.y, g.B.y) * (P.s > 0 ? 1 : 0) + Math.max(g.A.y, g.B.y) * (P.s > 0 ? 0 : 1);
      if (inside(x, y)) cross(c, x, y, 0.6 * s, alpha(DB_COLORS.dim, 0.95), w);
    } else if (P.live === 'hit' && P.tp != null) { const y = g.y(P.tp); if (inside(x, y)) ring(c, x, y, 0.55 * s, alpha(DB_COLORS.line, 0.95), w); }
  }
  c.restore();
}

/** A pattern's name in its state: grey failed or void, faded once done (as the pattern itself), else champagne. */
export const toneOf = (st) => (grey(st) ? DB_COLORS.dim : st === 'done' ? alpha(DB_COLORS.line, 0.75) : DB_COLORS.line);

/**
 * Where its name may stand (src/ui/patternName.js picks the clearest and writes it): { kind, s, tone, spots, own (its lines, for the name to
 * keep clear of) } or null. Over the two tops, between them, beside them; else on the neckline's far side (a bottom: the mirror).
 */
export function doubleSpots(db, G) {
  const P = db?.pat, iLast = P ? lastOf(db, G) : -1;
  if (iLast < 0) return null;
  const { F, A, T, B, R, yn } = geometry(P, G, iLast), out = P.s > 0 ? -1 : 1, far = P.s > 0 ? Math.min(A.y, B.y) : Math.max(A.y, B.y), mid = (A.x + B.x) / 2;
  const pts = [F, A, T, B, ...(R ? [R] : [])], own = pts.slice(1).map((p, i) => ({ x0: pts[i].x, y0: pts[i].y, x1: p.x, y1: p.y }));
  return { kind: 'dbl', s: P.s, tone: toneOf(P.st), own, spots: [
    { x: mid, y: far, h: 0, v: out, cost: 0 }, { x: mid, y: far, h: 0, v: -out, flush: true, room: B.x - A.x - G.slot, cost: 0.03 },
    { x: B.x + G.slot / 2, y: B.y, h: 1, v: -out, cost: 0.12 }, { x: A.x - G.slot / 2, y: A.y, h: -1, v: -out, cost: 0.12 },
    { x: mid, y: yn, h: 0, v: -out, cost: 0.25 }, { x: (F.x + A.x) / 2, y: yn, h: 0, v: -out, cost: 0.3 }, { x: mid, y: far, h: 0, v: out, row: 1, cost: 0.4 }] };
}
