/*
 * Pattern Score that stays: four designs. The same functions as the app's src/ui/patternScoreDraw.js, in whose place they stand (lib/scene.js), as it was then (commit b27322c, with PS6); setDesign says which one.
 * A call is ON when it is sure enough (52.5 % or more) and its two minutes are not over: then the approved PS6, in all but PS9. At every other moment of a live chart the tile is QUIET: it stays, grey and small.
 */
import { ODDS_COLORS as C, ODDS_SIZE } from '/at/b27322c/src/ui/oddsDraw.js';
import { PATTERN_SIZE as S, PATTERN_COLORS, PATTERN_LIFE_MS, patternFuse as fuseOf, patternTile as ps6 } from '/at/b27322c/src/ui/patternScoreDraw.js';

export const QUIET = Object.freeze({ ink: '#9aa5b8', mark: '#7f8aa0', late: 0.7, trio: 0.5, most: 8 });
let design = 'PS10'; export const setDesign = (id) => { design = id; };
const SLIM = { PS7: false, PS8: true, PS9: true, PS10: true };

/** x: { side, pct, speaks, strong, parts, t }, or { wait: true }: the last candles are not there yet. */
export const patternScoreOf = (x) => (!x ? null : x.wait ? { wait: true } : { side: x.side, pct: x.pct, speaks: x.speaks, strong: x.strong, parts: ['M1', 'M5', 'M15'].map((f) => x.parts[f]), t: x.t });
export const patternFuse = (v, running, left) => (v.wait ? 0 : fuseOf(v, running, left));
const onNow = (v, fuse) => !v.wait && v.speaks && fuse > 0;

function parts(c, pct, line, measure) { const size = S.size * line, sign = 0.62 * size, mark = 0.5 * size, gap = 0.1 * size, num = measure(c, String(pct), size); return { size, sign, mark, gap, num, w: mark + gap + num + measure(c, '%', sign) }; }

export function patternPlace(c, { v, fuse, beside, line, rows = [] }, measure) {
  const x1 = beside.x0 - S.apart * line, w = parts(c, 55, line, measure).w + 2 * S.pad * line, slim = SLIM[design] && (design === 'PS9' || !onNow(v, fuse));
  const from = Math.max(-Infinity, ...rows.filter((r) => r.y1 > beside.y0 && r.y0 < beside.y1 && r.x0 < x1).map((r) => r.x1)) + S.apart * line;
  for (const trio of slim ? [false] : [true, false]) { const x0 = x1 - w - (trio ? (S.trio + S.after) * line : 0); if (x0 >= from) return { x0, x1, y0: beside.y0, y1: beside.y1, trio }; }
  return null;
}

/** ▲51%, small and grey; 50: a dash, no side; three dots while it waits. */
function quiet(c, v, at, line, bare, ground, { text, rimmed, measure, roundRect }) {
  const w = at.x1 - at.x0, h = at.y1 - at.y0, r = ODDS_SIZE.corner * line, y = (at.y0 + at.y1) / 2 - 0.012 * line, p = parts(c, v.pct ?? 55, line, measure), put = bare || !ground ? rimmed : text, x = at.x1 - S.pad * line - p.w, was = c.globalAlpha, tone = v.speaks ? (v.side > 0 ? C.up : C.down) : QUIET.mark;
  if (ground && !bare) { roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = C.plate; c.fill(); const b = Math.max(1.2, 0.024 * line); c.lineWidth = b; c.strokeStyle = C.rim; roundRect(c, at.x0 + b / 2, at.y0 + b / 2, w - b, h - b, r); c.stroke(); }
  if (v.wait) { c.fillStyle = QUIET.mark; for (const i of [-1, 0, 1]) { c.beginPath(); c.arc((at.x0 + at.x1) / 2 + 0.13 * i * line, y, 0.028 * line, 0, 2 * Math.PI); c.fill(); } return; }
  const shape = () => { c.beginPath(); if (v.pct === 50) { c.rect(x, y - 0.09 * p.mark, p.mark, 0.18 * p.mark); return; } const d = v.side * 0.42 * p.mark; c.moveTo(x, y + d); c.lineTo(x + p.mark, y + d); c.lineTo(x + p.mark / 2, y - d); c.closePath(); };
  if (bare || !ground) { c.lineJoin = 'round'; c.lineWidth = 0.07 * line; c.strokeStyle = C.dark; shape(); c.stroke(); }
  c.globalAlpha = was * (v.speaks ? QUIET.late : 1); shape(); c.fillStyle = tone; c.fill(); c.globalAlpha = was;
  if (at.trio) { c.globalAlpha = was * QUIET.trio; trio(c, v, at.x0 + S.pad * line, y, line); c.globalAlpha = was; }
  put(c, '%', x + p.mark + p.gap + p.num, y + 0.12 * p.size, p.sign, QUIET.ink); put(c, String(v.pct), x + p.mark + p.gap, y + 0.005 * line, p.size, QUIET.ink);
}
function trio(c, v, x, y, line) {
  const h = S.tall * line, w = S.body * line, thin = S.wick * line;
  v.parts.forEach((q, i) => { const up = q > 0, x0 = x + i * (S.body + S.gap) * line, body = (S.least + (S.most - S.least) * Math.min(1, Math.abs(q) / S.full)) * h, y0 = up ? y - body : y; c.fillStyle = up ? C.up : C.down; c.fillRect(x0, y0, w, body); c.fillRect(x0 + (w - thin) / 2, y0 - (up ? 0.06 : 0.1) * h, thin, body + 0.16 * h); });
}

/** PS9: no small candles, no fuse: along the foot how far from a coin it is, 50 % … 58 %. */
function meter(c, v, at, line, bare, on, T) {
  const { text, rimmed, measure, roundRect } = T; if (v.wait) { quiet(c, v, at, line, bare, true, T); return; }
  const w = at.x1 - at.x0, h = at.y1 - at.y0, r = ODDS_SIZE.corner * line, up = v.side > 0, side = up ? C.up : C.down, tone = on ? side : v.speaks ? side : QUIET.mark, fill = on && v.strong && !bare, p = parts(c, v.pct, line, measure), y = (at.y0 + at.y1) / 2 - 0.02 * line, x = at.x1 - S.pad * line - p.w, d = v.side * 0.42 * p.mark, ink = on ? C.white : QUIET.ink, put = bare ? rimmed : text, was = c.globalAlpha;
  if (!bare) { roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = fill ? (up ? C.upDeep : C.downDeep) : C.plate; c.fill(); c.save(); roundRect(c, at.x0, at.y0, w, h, r); c.clip(); c.globalAlpha = was * (on ? 1 : 0.7); c.fillStyle = tone; c.fillRect(at.x0, at.y1 - 0.06 * line, w * Math.min(1, (v.pct - 50) / QUIET.most), 0.06 * line); c.restore(); const b = Math.max(1.2, 0.024 * line); c.lineWidth = b; c.strokeStyle = on ? (v.strong ? side : up ? PATTERN_COLORS.upRim : PATTERN_COLORS.downRim) : C.rim; roundRect(c, at.x0 + b / 2, at.y0 + b / 2, w - b, h - b, r); c.stroke(); }
  c.beginPath(); if (v.pct === 50) c.rect(x, y - 0.09 * p.mark, p.mark, 0.18 * p.mark); else { c.moveTo(x, y + d); c.lineTo(x + p.mark, y + d); c.lineTo(x + p.mark / 2, y - d); c.closePath(); } if (bare) { c.lineJoin = 'round'; c.lineWidth = 0.07 * line; c.strokeStyle = C.dark; c.stroke(); } c.globalAlpha = was * (on || !v.speaks ? 1 : QUIET.late); c.fillStyle = fill ? C.white : tone; c.fill(); c.globalAlpha = was;
  put(c, '%', x + p.mark + p.gap + p.num, y + 0.12 * p.size, p.sign, ink); put(c, String(v.pct), x + p.mark + p.gap, y + 0.005 * line, p.size, ink);
}

export function patternTile(c, v, at, line, bare, fuse, T) {
  const on = onNow(v, fuse);
  if (design === 'PS9') meter(c, v, at, line, bare, on, T); else if (on) ps6(c, v, at, line, bare, fuse, T); else quiet(c, v, at, line, bare, design !== 'PS8', T);
}
