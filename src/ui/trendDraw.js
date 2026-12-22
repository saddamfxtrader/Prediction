/*
 * Paints the micro trendlines (src/analyzers/trendlines.js) on the floating window's M5 chart.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context. No text at all: the
 * picture is a live video with no hover or tap, so every meaning is a shape, a dash or a width.
 *  - One colour of its own, aqua, that nothing else on the chart has (range blue, POC amber,
 *    CHoCH / BOS green and red, key level violet), and the only DIAGONAL lines there: every other
 *    line of the chart is level. So a trendline is told apart by its slant even without the colour.
 *    Up or down is its slant: a rising line under the price is the support of a small up leg, a
 *    falling one over it the resistance of a small down leg.
 *  - Its strength is its weight: FORMING (2 touches, its third would confirm it) thin and dashed (as
 *    everything still developing in the picture is dashed), ACTIVE (3) solid, STRONG (4 or more)
 *    solid, wider and with a soft glow. One small dot on the line at every touch, filled: how many
 *    times it held, counted at a glance.
 *  - Behind the candles, from its first point to the right edge of the candles (the running one):
 *    it never hides a candle, and the price column at the right (LEVEL_GUTTER) and the top line are
 *    never reached (clipped to the candles' area, which goes down behind the floating line at the
 *    chart's bottom: that line is drawn over it).
 *  - A break: the line fades up to its breaking candle and goes on beyond it dotted and grey (where
 *    the broken line is now: price may come back to it from the other side). A small diamond on the
 *    breaking candle, in the colour of the break's way (a broken support red, a broken resistance
 *    green), hollow while the break may still fail, filled once it is real. A break that failed: a
 *    hollow grey diamond where it was, the line solid again (as a range's failed breakout, hollow grey).
 *  - A retest: the dotted part brighter and dashed, a ring on the retesting candle in the break's colour.
 *  - The running candle (developing, never kept): touching the line, a ring that breathes on the
 *    line (bigger on the even second of the market clock, as the LIVE dot); piercing or breaking it,
 *    a hollow diamond in the break's colour there; back at a broken line, a hollow ring.
 *  - A broken or retested line shown beside the running ones: its touch dots grey and a little smaller.
 *  - The whole picture dimmed (data not live): the lines dim with it.
 */

/** The trendlines' colours: aqua (the line), its broken grey, the background ring that keeps a dot clear of a wick. */
export const TL_COLORS = Object.freeze({ line: '#3ee0cf', dim: '#7f9e9b', bull: '#22c58b', bear: '#ff5367', ring: '#05070b' });

/** Per state: width (in lines), opacity, dash (at 79 px a line; null solid), glow width (in lines, 0 none) and glow opacity. */
export const TL_STYLE = Object.freeze({
  forming: Object.freeze({ w: 0.03, a: 0.85, dash: [13, 8], gw: 0, ga: 0 }),
  active: Object.freeze({ w: 0.04, a: 0.95, dash: null, gw: 0.12, ga: 0.1 }),
  strong: Object.freeze({ w: 0.05, a: 1, dash: null, gw: 0.17, ga: 0.15 }),
  broken: Object.freeze({ w: 0.034, a: 0.6, dash: null, gw: 0, ga: 0 }),
  retest: Object.freeze({ w: 0.034, a: 0.6, dash: null, gw: 0, ga: 0 }),
});
/** Beyond its break a broken line goes on dotted (retested: dashed), this wide (in lines), at this opacity. */
const TL_AFTER = Object.freeze({ broken: { w: 0.034, a: 0.95, dash: [3, 7] }, retest: { w: 0.034, a: 0.9, dash: [12, 7] } });
const STATES = new Set(Object.keys(TL_STYLE));
const LIVE = new Set(['touch', 'pierce', 'break', 'retest']);
const TAU = Math.PI * 2;

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * The picture's trendlines from the engine's reading (src/analyzers/trendlines.js trendlineReading),
 * or null when it is not whole: { t, a, lines } with every line's numbers finite and its state known;
 * a line that is not whole is left out.
 */
export function trendlinesOf(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || !(m.a > 0) || !Array.isArray(m.lines)) return null;
  const backs = (x) => (Array.isArray(x) ? x.filter((b) => Number.isInteger(b) && b >= 0) : []);
  const lines = m.lines.filter((L) => L && (L.d === 1 || L.d === -1) && Number.isInteger(L.b0) && L.b0 >= 0
    && Number.isFinite(L.p0) && Number.isFinite(L.s) && STATES.has(L.st)).map((L) => ({
    id: String(L.id ?? ''), d: L.d, b0: L.b0, p0: L.p0, s: L.s, touches: backs(L.touches), fails: backs(L.fails), st: L.st,
    brk: Number.isInteger(L.brk) && L.brk >= 0 ? L.brk : null, sure: L.sure === true, rt: Number.isInteger(L.rt) && L.rt >= 0 ? L.rt : null,
    main: L.main !== false, live: LIVE.has(L.live) ? L.live : null,
  }));
  return { t: m.t, a: m.a, lines };
}

/**
 * Where the lines go among the candles drawn (G from the chart: list (the candles, newest last),
 * running (the last is the running one), midOf, py, area, right (the candles' right edge), slot,
 * line): the index of the newest finished candle, or −1 when the lines are not of these candles
 * (an older reading: nothing is drawn rather than a line in the wrong place).
 */
function lastOf(tl, G) {
  const i = G.list.length - 1 - (G.running ? 1 : 0);
  return i >= 0 && G.list[i].t === tl.t ? i : -1;
}

/** x of a candle `b` candles back from the newest finished one (−1: the running one); the price of line L there. */
const xOf = (G, iLast, b) => G.midOf(iLast - b);
const priceOf = (L, b) => L.p0 + L.s * (L.b0 - b);

/** Clips to the candles' area (never the price column or the top line; down behind the floating line at the chart's bottom). */
function clipArea(c, G) {
  c.beginPath();
  c.rect(G.area.x, G.area.y, Math.max(0, G.right - G.area.x), G.area.h);
  c.clip();
}

/** One stroke of line L from candle b0 back to candle b1 back ('edge': on to the candles' right edge). */
function stroke(c, G, iLast, L, b0, b1, color, width, dash) {
  const x0 = xOf(G, iLast, b0), x1 = b1 === 'edge' ? G.right : xOf(G, iLast, b1);
  const p1 = b1 === 'edge' ? priceOf(L, b0) + L.s * ((x1 - x0) / G.slot) : priceOf(L, b1);
  if (!(x1 > x0)) return;
  c.setLineDash(dash ? dash.map((d) => (d * G.line) / 79) : []);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x0, G.py(priceOf(L, b0)));
  c.lineTo(x1, G.py(p1));
  c.stroke();
}

/**
 * The lines themselves, behind the candles (call before the candles are drawn). Broken ones first,
 * then the running ones, the strongest last (on top).
 */
export function trendBack(c, tl, G) {
  const iLast = tl?.lines?.length ? lastOf(tl, G) : -1;
  if (iLast < 0) return;
  const order = { broken: 0, retest: 0, forming: 1, active: 2, strong: 3 }; // the canvas's own opacity (a dimmed picture) applies as it is
  c.save();
  clipArea(c, G);
  c.lineCap = 'round';
  for (const L of [...tl.lines].sort((a, b) => order[a.st] - order[b.st])) {
    const S = TL_STYLE[L.st], line = G.line;
    if (L.st === 'broken' || L.st === 'retest') {
      const brk = L.brk ?? 0, A = TL_AFTER[L.st];
      stroke(c, G, iLast, L, L.b0, brk, alpha(TL_COLORS.line, S.a), S.w * line, null);
      stroke(c, G, iLast, L, brk, 'edge', alpha(L.st === 'retest' ? TL_COLORS.line : TL_COLORS.dim, A.a), A.w * line, A.dash);
      continue;
    }
    if (S.gw) stroke(c, G, iLast, L, L.b0, 'edge', alpha(TL_COLORS.line, S.ga), S.gw * line, null);
    stroke(c, G, iLast, L, L.b0, 'edge', alpha(TL_COLORS.line, S.a), S.w * line, S.dash);
  }
  c.setLineDash([]);
  c.restore();
}

/** The lines as segments of the picture ({ x0, y0, x1, y1 }, on to the candles' right edge), for the chart's words to keep clear of; none when not of these candles. */
export function trendSegments(tl, G) {
  const iLast = tl?.lines?.length ? lastOf(tl, G) : -1;
  return iLast < 0 ? [] : tl.lines.map((L) => {
    const x0 = xOf(G, iLast, L.b0);
    return { x0, y0: G.py(L.p0), x1: G.right, y1: G.py(L.p0 + L.s * ((G.right - x0) / G.slot)) };
  });
}

/** A filled dot of radius r at (x, y) with a thin background ring (a dot on a wick stays a dot). */
function dot(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = Math.max(1, 0.35 * r);
  c.strokeStyle = TL_COLORS.ring;
  c.stroke();
}

/** A diamond of half-size s at (x, y): filled, or hollow (an outline of width w). */
function diamond(c, x, y, s, color, hollow, w) {
  c.beginPath();
  c.moveTo(x, y - s); c.lineTo(x + 0.8 * s, y); c.lineTo(x, y + s); c.lineTo(x - 0.8 * s, y);
  c.closePath();
  if (hollow) {
    c.fillStyle = TL_COLORS.ring;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineJoin = 'round';
    c.stroke();
  } else { // a dark rim under the fill: the break candle has the break's colour, the rim keeps the mark off it
    c.strokeStyle = TL_COLORS.ring;
    c.lineWidth = Math.max(2, 0.6 * s);
    c.lineJoin = 'round';
    c.stroke();
    c.fillStyle = color;
    c.fill();
  }
}

/** A ring of radius r at (x, y), its outline w wide. */
function ring(c, x, y, r, color, w) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

/**
 * The marks over the candles (call after the candles): a dot at every touch, a diamond at a break
 * (hollow grey: a break that failed), a ring at a retest, and the running candle's developing mark.
 * G.left: the seconds left of the running candle (its even second makes a touching ring bigger).
 */
export function trendFront(c, tl, G) {
  const iLast = tl?.lines?.length ? lastOf(tl, G) : -1;
  if (iLast < 0) return;
  const u = G.line, r = 0.08 * u, s = 0.2 * u, w = Math.max(1.5, 0.045 * u);
  const inside = (x, y) => x >= G.area.x && x <= G.right && y >= G.area.y && y <= G.area.y + G.area.h;
  const at = (L, b) => { const x = xOf(G, iLast, b), y = G.py(priceOf(L, b)); return inside(x, y) ? { x, y } : null; };
  c.save();
  c.setLineDash([]);
  for (const L of tl.lines) {
    const breakColor = L.d > 0 ? TL_COLORS.bear : TL_COLORS.bull, side = !L.main;
    const tone = side ? TL_COLORS.dim : TL_COLORS.line;
    for (const b of L.touches) { const p = at(L, b); if (p) dot(c, p.x, p.y, side ? 0.85 * r : r, tone); }
    for (const b of L.fails) { const p = at(L, b); if (p) diamond(c, p.x, p.y, s, alpha(TL_COLORS.dim, 0.95), true, w); }
    if (L.brk != null) { const p = at(L, L.brk); if (p) diamond(c, p.x, p.y, s, breakColor, !L.sure, w); }
    if (L.rt != null) { const p = at(L, L.rt); if (p) ring(c, p.x, p.y, 1.5 * r + w / 2, breakColor, 1.2 * w); }
    if (L.live) {
      const p = at(L, -1);
      if (!p) continue;
      const beat = !Number.isFinite(G.left) || G.left % 2 === 0;
      if (L.live === 'touch') {
        ring(c, p.x, p.y, (beat ? 2.1 : 1.6) * r, alpha(TL_COLORS.line, beat ? 0.95 : 0.7), w);
        dot(c, p.x, p.y, 0.8 * r, TL_COLORS.line);
      } else if (L.live === 'retest') ring(c, p.x, p.y, 1.6 * r, breakColor, w);
      else diamond(c, p.x, p.y, (beat ? 1.15 : 1) * s, breakColor, true, w); // piercing or breaking: not a break until the close
    }
  }
  c.restore();
}
