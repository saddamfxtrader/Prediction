/*
 * Overheat on the picture (src/analyzers/overheat.js), called from src/ui/pipDraw.js, only while it is hot: about one minute in twenty. The rest of the time nothing of it is there and no room is kept.
 *  - A small tile left of Draw on Liquidity's (src/ui/liquidityDraw.js), as high: a flame, and beside it the way price is said to go back in the next five minutes, white in a cell of its colour: ▼ after a run up, ▲ after a run down.
 *  - An orange line along its foot, a fuse, burns down within the minute since the close it was read at: the first seconds were the best. Burnt down: the next minute's candle is waited for.
 *  - The candles of the run that heated it glow, the more the nearer to the run's end, so that it is seen without reading. Behind them: they are seen as ever.
 *  - How hot is not said: a hotter one was not a surer one.
 *  - A candle that reaches up to the tile: its ground is left out, and the flame and the arrow stand alone with a dark rim.
 *  - Not hot, not known, or the data is not live: nothing.
 */
import { ODDS_COLORS as C, ODDS_SIZE } from './oddsDraw.js';

export const HEAT_COLORS = Object.freeze({ fire: '#ff8a1f', core: '#ffd97a', mid: 'rgba(255,138,31,0.55)', out: 'rgba(255,138,31,0)' });
/** In lines: one of the tile's two cells, the room between it and the tile beside it, the flame, the arrow, the fuse; the glow's steps, how wide each is and how round, and how far it may shine past the candles' right edge. */
export const HEAT_SIZE = Object.freeze({ cell: 0.34, apart: 0.07, flame: 0.27, mark: 0.2, fuse: 0.055, steps: 14, step: 0.015, round: 0.04, spill: 0.12 });
/** The glow is on this many M5 candles at the most: the last ones. */
export const HEAT_CANDLES = 4;
const M5_MS = 300_000, MINUTE_MS = 60_000;

/** The engine's value as it can be drawn, or null: nothing. */
export function overheatOf(x) {
  return x && (x.side === 1 || x.side === -1) && Number.isFinite(x.from) && Number.isFinite(x.t) && x.from < x.t ? { side: x.side, from: x.from, t: x.t } : null;
}

/** Where the tile stands: { x0, x1, y0, y1 }. beside: the tile it stands left of, as high. */
export function overheatPlace({ beside, line }) {
  const x1 = beside.x0 - HEAT_SIZE.apart * line;
  return { x0: x1 - 2 * HEAT_SIZE.cell * line, x1, y0: beside.y0, y1: beside.y1 };
}

/** How much of the fuse is left, 1 … 0. running: the running M5 candle; left: the whole seconds until it closes, as the clock shows them. */
export const fuseOf = (v, running, left) => (Number.isFinite(left) ? Math.min(1, Math.max(0, 1 - (running.t + M5_MS - left * 1000 - v.t) / MINUTE_MS)) : 0);

/** A rounded box more in the path. */
function box(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** The glow, behind the candles. objs: the chart's candles; area: its box, right: the candles' right edge; spill: whether it may shine a little past that. */
export function overheatGlow(c, v, { objs, midOf, slot, py, area, right, line, spill = true }) {
  const S = HEAT_SIZE, n = objs.length, first = Math.max(0, n - HEAT_CANDLES, objs.findIndex((b) => b.t + M5_MS > v.from)), up = v.side < 0; // (up: the run was)
  const run = objs.slice(first).map((b, i) => ({ x: midOf(first + i) - slot / 2, y0: py(b.h), y1: py(b.l) })), top = Math.min(...run.map((b) => b.y0)), foot = Math.max(...run.map((b) => b.y1)), was = c.globalAlpha;
  c.save();
  c.beginPath(); c.rect(area.x, area.y, right - area.x + (spill ? S.spill * line : 0), area.h); c.clip();
  const g = c.createLinearGradient(0, up ? top : foot, 0, up ? foot : top);
  g.addColorStop(0, HEAT_COLORS.fire); g.addColorStop(0.55, HEAT_COLORS.mid); g.addColorStop(1, HEAT_COLORS.out);
  c.fillStyle = g;
  for (let i = S.steps; i > 0; i--) { // one over the other, each a little narrower: soft at the edge
    const p = S.step * i * line;
    c.globalAlpha = was * (0.028 + 0.004 * (S.steps - i));
    c.beginPath();
    for (const b of run) box(c, b.x - p, b.y0 - p, slot + 2 * p, b.y1 - b.y0 + 2 * p, S.round * line + p);
    c.fill();
  }
  c.restore();
}

/** A flame, h high, its middle at x, y. rim: a dark one that wide, or 0. */
function flame(c, x, y, h, rim) {
  const path = (k, up) => {
    const X = (q) => x + q * h * k, Y = (q) => y + h / 2 - up * h + q * h * k, to = (a, b, d, e, f, g) => c.bezierCurveTo(X(a), Y(b), X(d), Y(e), X(f), Y(g));
    c.beginPath(); c.moveTo(X(0.03), Y(-1));
    to(0.06, -0.74, 0.37, -0.6, 0.37, -0.31); to(0.37, -0.1, 0.2, 0, 0, 0); to(-0.21, 0, -0.37, -0.12, -0.37, -0.33); to(-0.37, -0.5, -0.27, -0.59, -0.23, -0.72); to(-0.17, -0.66, -0.13, -0.6, -0.12, -0.53); to(-0.05, -0.66, -0.06, -0.84, 0.03, -1);
    c.closePath();
  };
  path(1, 0);
  if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = C.dark; c.stroke(); }
  c.fillStyle = HEAT_COLORS.fire; c.fill();
  path(0.5, 0.05); c.fillStyle = HEAT_COLORS.core; c.fill();
}

/** The tile. v: overheatOf's; at: overheatPlace's; bare: a candle is there; fuse: fuseOf's. */
export function overheatTile(c, v, at, line, bare, fuse, { roundRect }) {
  const S = HEAT_SIZE, w = at.x1 - at.x0, h = at.y1 - at.y0, r = ODDS_SIZE.corner * line, cell = S.cell * line, up = v.side > 0, y = (at.y0 + at.y1) / 2 - 0.015 * line, rim = bare ? 0.07 * line : 0;
  if (!bare) {
    roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = C.plate; c.fill();
    c.save(); roundRect(c, at.x0, at.y0, w, h, r); c.clip();
    c.fillStyle = up ? C.upDeep : C.downDeep; c.fillRect(at.x0 + cell, at.y0, w - cell, h);
    if (fuse > 0) { c.fillStyle = HEAT_COLORS.fire; c.fillRect(at.x0, at.y1 - S.fuse * line, w * fuse, S.fuse * line); }
    c.restore();
    const b = Math.max(1.2, 0.024 * line); c.lineWidth = b; c.strokeStyle = HEAT_COLORS.mid; roundRect(c, at.x0 + b / 2, at.y0 + b / 2, w - b, h - b, r); c.stroke();
  }
  flame(c, at.x0 + cell / 2 + 0.01 * line, y, S.flame * line, rim);
  const x = at.x0 + 1.5 * cell - 0.01 * line, s = S.mark * line, d = v.side * 0.42 * s;
  c.beginPath(); c.moveTo(x - s / 2, y + d); c.lineTo(x + s / 2, y + d); c.lineTo(x, y - d); c.closePath();
  if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = C.dark; c.stroke(); }
  c.fillStyle = !bare ? C.white : up ? C.up : C.down; c.fill();
}
