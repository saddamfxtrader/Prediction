/*
 * Pattern Score on the picture (src/analyzers/patternScore.js), called from src/ui/pipDraw.js: one number an M5 candle, how it was said to close when it began. It stays all five minutes, in the row at the top right, left of
 * the others there, as high; how it looks says whether it is worth a look.
 *  - Sure enough (52.5 % or more; about one candle in five) and in the candle's first two minutes, the whole tile:
 *    three small candles, M1, M5 and M15: green above the middle for a timeframe that leans to a candle that closes up, red under it for down, the longer the more;
 *    then the whole score: ▲ or ▼, how the M5 candle that has just begun is said to close, and how likely in %, by the engine's own count.
 *    Strong (54 % or more): filled with the side's colour. Else dark, with a rim of it. A line along its foot, a fuse, burns down in the two minutes: the news is of the candle's beginning; after that the Close Odds know more.
 *  - Any other time a slim one, grey: the arrow and the %. Its arrow keeps a dim colour when it was sure enough at the beginning. 50 %: a dash, no side.
 *  - Its candles are still on their way (some seconds after the close), or not known: three dots. The last candle's number is never shown for the new one.
 *  - Its right end does not move: it opens to the left.
 *  - No room for the small candles between the rows at the left and the tiles: the score alone; not for that either: nothing.
 *  - A candle that reaches up to the tile: its ground is left out, and what is on it stands alone with a dark rim.
 *  - The data is not live: nothing.
 */
import { ODDS_COLORS as C, ODDS_SIZE } from './oddsDraw.js';
import { PATTERN_FRAMES } from '../analyzers/patternScore.js';

export const PATTERN_COLORS = Object.freeze({ upRim: 'rgba(34,197,139,0.5)', downRim: 'rgba(255,83,103,0.5)', ink: '#9aa5b8', mark: '#7f8aa0' }); // (ink, mark: the slim tile's number and arrow)
/** In lines: the room at its ends and to the tile beside it, the three small candles (their box, one, the room between two), its number, the fuse. least, most: a small candle's body, of half their box; full: at this part of the log-odds. */
export const PATTERN_SIZE = Object.freeze({ pad: 0.07, apart: 0.07, trio: 0.28, tall: 0.32, body: 0.07, gap: 0.035, wick: 0.025, after: 0.06, size: 0.34, fuse: 0.05, least: 0.14, most: 0.44, full: 0.12 });
/** How dim the slim tile's arrow is when it was sure enough. */
const DIM = 0.7;
/** The whole tile stands this long after the close it was read at. */
export const PATTERN_LIFE_MS = 120_000;
const M5_MS = 300_000, FRAMES = Object.keys(PATTERN_FRAMES);

/** The feed's value as it can be drawn: { wait: true }, or all of it; or null: nothing. */
export function patternScoreOf(x) {
  if (x?.wait === true) return { wait: true };
  return x && (x.side === 1 || x.side === -1) && Number.isInteger(x.pct) && x.pct >= 50 && x.pct <= 99 && Number.isFinite(x.t) && FRAMES.every((f) => Number.isFinite(x.parts?.[f]))
    ? { side: x.side, pct: x.pct, speaks: x.speaks === true, strong: x.speaks === true && x.strong === true, parts: FRAMES.map((f) => x.parts[f]), t: x.t } : null;
}

/** How much of the fuse is left, 1 … 0. 0: the slim tile (it waits, it is not sure enough, or the two minutes are over). running: the running M5 candle; left: the whole seconds until it closes, as the clock shows them. */
export const patternFuse = (v, running, left) => (v.speaks && Number.isFinite(left) && running ? Math.min(1, Math.max(0, 1 - (running.t + M5_MS - left * 1000 - v.t) / PATTERN_LIFE_MS)) : 0);

/** The widths of ▲55% at a line's height: all of it and its parts. */
function parts(c, pct, line, measure) {
  const size = PATTERN_SIZE.size * line, sign = 0.62 * size, mark = 0.5 * size, gap = 0.1 * size, num = measure(c, String(pct), size);
  return { size, sign, mark, gap, num, w: mark + gap + num + measure(c, '%', sign) };
}

/** Where the tile stands, as wide for every number: { x0, x1, y0, y1, trio: whether the small candles have room }, or null: no room at all. whole: not the slim one; beside: the tile it stands left of, as high; rows: what is at the left already ({ x0, x1, y0, y1 }). */
export function patternPlace(c, { whole, beside, line, rows = [] }, measure) {
  const S = PATTERN_SIZE, x1 = beside.x0 - S.apart * line, w = parts(c, 55, line, measure).w + 2 * S.pad * line;
  const from = Math.max(-Infinity, ...rows.filter((r) => r.y1 > beside.y0 && r.y0 < beside.y1 && r.x0 < x1).map((r) => r.x1)) + S.apart * line;
  for (const trio of whole ? [true, false] : [false]) { const x0 = x1 - w - (trio ? (S.trio + S.after) * line : 0); if (x0 >= from) return { x0, x1, y0: beside.y0, y1: beside.y1, trio }; }
  return null;
}

/** The three small candles, their left end at x, the middle they lean from at y. ink: for all of them (on a filled tile), or null: each its side's. */
function trio(c, v, x, y, line, ink, rim) {
  const S = PATTERN_SIZE, h = S.tall * line, w = S.body * line, thin = S.wick * line;
  v.parts.forEach((q, i) => {
    const up = q > 0, x0 = x + i * (S.body + S.gap) * line, body = (S.least + (S.most - S.least) * Math.min(1, Math.abs(q) / S.full)) * h, y0 = up ? y - body : y;
    if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = C.dark; c.strokeRect(x0, y0, w, body); }
    c.fillStyle = ink ?? (up ? C.up : C.down);
    c.fillRect(x0, y0, w, body);
    c.fillRect(x0 + (w - thin) / 2, y0 - (up ? 0.06 : 0.1) * h, thin, body + 0.16 * h);
  });
}

/** The slim tile: ▲51%, small and grey. */
function slim(c, v, at, line, bare, { text, rimmed, measure, roundRect }) {
  const S = PATTERN_SIZE, w = at.x1 - at.x0, h = at.y1 - at.y0, r = ODDS_SIZE.corner * line, y = (at.y0 + at.y1) / 2 - 0.012 * line, put = bare ? rimmed : text;
  if (!bare) {
    roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = C.plate; c.fill();
    const b = Math.max(1.2, 0.024 * line); c.lineWidth = b; c.strokeStyle = C.rim; roundRect(c, at.x0 + b / 2, at.y0 + b / 2, w - b, h - b, r); c.stroke();
  }
  if (v.wait) {
    c.fillStyle = PATTERN_COLORS.mark;
    for (const i of [-1, 0, 1]) { c.beginPath(); c.arc((at.x0 + at.x1) / 2 + 0.13 * i * line, y, 0.028 * line, 0, 2 * Math.PI); c.fill(); }
    return;
  }
  const p = parts(c, v.pct, line, measure), x = at.x1 - S.pad * line - p.w, d = v.side * 0.42 * p.mark, was = c.globalAlpha;
  c.beginPath();
  if (v.pct === 50) c.rect(x, y - 0.09 * p.mark, p.mark, 0.18 * p.mark); else { c.moveTo(x, y + d); c.lineTo(x + p.mark, y + d); c.lineTo(x + p.mark / 2, y - d); c.closePath(); }
  if (bare) { c.lineJoin = 'round'; c.lineWidth = 0.07 * line; c.strokeStyle = C.dark; c.stroke(); }
  if (v.speaks) c.globalAlpha = was * DIM;
  c.fillStyle = !v.speaks ? PATTERN_COLORS.mark : v.side > 0 ? C.up : C.down; c.fill(); c.globalAlpha = was;
  put(c, '%', x + p.mark + p.gap + p.num, y + 0.12 * p.size, p.sign, PATTERN_COLORS.ink);
  put(c, String(v.pct), x + p.mark + p.gap, y + 0.005 * line, p.size, PATTERN_COLORS.ink);
}

/** The tile. v: patternScoreOf's; at: patternPlace's; bare: a candle is there; fuse: patternFuse's (0: the slim one). T: the picture's own { text, rimmed, measure, roundRect }. */
export function patternTile(c, v, at, line, bare, fuse, T) {
  if (!(fuse > 0)) { slim(c, v, at, line, bare, T); return; }
  const { text, rimmed, measure, roundRect } = T;
  const S = PATTERN_SIZE, w = at.x1 - at.x0, h = at.y1 - at.y0, r = ODDS_SIZE.corner * line, up = v.side > 0, tone = up ? C.up : C.down, filled = v.strong && !bare, rim = bare ? 0.07 * line : 0;
  if (!bare) {
    roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = v.strong ? (up ? C.upDeep : C.downDeep) : C.plate; c.fill();
    c.save(); roundRect(c, at.x0, at.y0, w, h, r); c.clip(); c.fillStyle = tone; c.fillRect(at.x0, at.y1 - S.fuse * line, w * fuse, S.fuse * line); c.restore();
    const b = Math.max(1.2, 0.024 * line); c.lineWidth = b; c.strokeStyle = v.strong ? tone : up ? PATTERN_COLORS.upRim : PATTERN_COLORS.downRim; roundRect(c, at.x0 + b / 2, at.y0 + b / 2, w - b, h - b, r); c.stroke();
  }
  const p = parts(c, v.pct, line, measure), y = (at.y0 + at.y1) / 2 - 0.012 * line, x = at.x1 - S.pad * line - p.w, put = bare ? rimmed : text, d = v.side * 0.42 * p.mark;
  if (at.trio) trio(c, v, at.x0 + S.pad * line, y, line, filled ? C.white : null, bare ? 0.05 * line : 0);
  c.beginPath(); c.moveTo(x, y + d); c.lineTo(x + p.mark, y + d); c.lineTo(x + p.mark / 2, y - d); c.closePath();
  if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = C.dark; c.stroke(); }
  c.fillStyle = filled ? C.white : tone; c.fill();
  put(c, '%', x + p.mark + p.gap + p.num, y + 0.12 * p.size, p.sign, C.white);
  put(c, String(v.pct), x + p.mark + p.gap, y + 0.005 * line, p.size, C.white);
}
