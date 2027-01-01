import { LANES } from '../analyzers/stretch.js';

/*
 * The four Stretch Channels (src/analyzers/stretch.js), in a strip of the chart's own right under the candles, called from src/ui/pipDraw.js. Each candle's column stands right under it. Never a price.
 *  - AVG blue, RSI pink, HEAT orange, FAIR yellow, always in this order, each with its name.
 *  - A dark tube while it is normal; Caution: a low dim step; Extreme: a high bright column, the higher the farther, full at twice the limit. Above its usual place it stands on the tube's floor, under it it hangs from the ceiling. A white
 *    edge at the farthest candle, once the spell is over (until then a farther one may come).
 *  - Solid: the candle has closed, and it never changes. Striped: the running candle. A grey dashed box with a cross: an Extreme that did not last to its candle's close, for three candles.
 *  - A divergence: a white line between its two swings, falling for a bearish one, rising for a bullish one; whole when sure, dashed while it develops, grey with a cross when it was cancelled. On the candles the newest one that is alive.
 *  - Left of the tubes, in very small letters: the value now under the name; a scale with the upper Extreme, the middle and the lower Extreme, each with its number, and a dot where the value stands. Beside the upper and the lower one how
 *    far the value is from it (▼ under it, ▲ over it) and how far price is from where the value would be there, in %. The side it leans to is white, the other one grey. Under them the three columns' names.
 *  - Under them the hours in the viewer's time; on the page, after a touch on a channel, that spell or those levels in one line instead (`pick`).
 */
export const STRETCH_HUES = Object.freeze({ AVG: '#2487ff', RSI: '#ff9be3', HEAT: '#ff7d14', FAIR: '#f0e84e' });
/** In lines: a tube, the air between two, over the first one and the row under the last; the gap under the candles that SMC Confluence writes in; the letters of a name, a value, a level's row, the middle's and the columns' names, and the hours. wide: from so many lines on a chart's width has room for larger numbers (big), the middle's then left of the scale. least: the chart must be as high as this to give room. */
export const STRETCH_SIZE = Object.freeze({ lane: 0.56, air: 0.07, top: 0.06, foot: 0.3, gap: 0.2, name: 0.215, value: 0.235, row: 0.2, middle: 0.165, big: 0.255, wide: 18, hour: 0.24, least: 6 });
const INK = '#ffffff', BG = '#05070b', GREY = '#8a96ab', DIM = '#aab4c6', OLD = '#8f97a8', M5 = 300_000, HOUR = 3_600_000, DAY = 86_400_000, TAU = 2 * Math.PI, S = STRETCH_SIZE;
/** How much of the hue a tube, a step and a column have. */
const LIT = Object.freeze({ tube: 0.13, caution: 0.5, extreme: 1 });
/** A divergence is alive for so many candles after its newer swing (src/analyzers/divergence.js, DIV.keep). */
const ALIVE = 20;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), dark = rgb(BG), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mixed = new Map(), mix = (hue, k) => { const key = `${hue}${k}`; if (!mixed.has(key)) mixed.set(key, `rgb(${rgb(hue).map((v, i) => Math.round(v * k + dark[i] * (1 - k))).join(',')})`); return mixed.get(key); };

/** How many lines the strip takes of the chart; 0: the chart is too low for it. */
export const stretchRoom = (chartH, line) => (chartH >= S.least * line ? 4 * S.lane + 3 * S.air + S.top + S.foot : 0);

/** The feed's value as it can be drawn. Nothing known, or not whole: the empty channels. */
export function stretchOf(m) {
  const num = (x) => (Number.isFinite(x) ? x : null), whole = m && Number.isFinite(m.t) && Array.isArray(m.lanes);
  return { t: whole ? m.t : null, lanes: LANES.map((lane) => {
    const l = (whole && m.lanes.find((q) => q?.id === lane.id)) || {}, list = (x, ok) => (Array.isArray(x) ? x.filter((q) => q && ok(q)) : []);
    return { ...lane, hue: STRETCH_HUES[lane.id], h: Array.isArray(l.h) ? l.h : [], v: num(l.v), now: num(l.now) ?? 0, up: num(l.up), mid: num(l.mid), down: num(l.down),
      spells: list(l.spells, (q) => Number.isFinite(q.t0) && Number.isFinite(q.t1) && Number.isFinite(q.peak) && Math.abs(q.side) === 1), divs: list(l.divs, (q) => Number.isFinite(q.i) && Number.isFinite(q.j) && Math.abs(q.d) === 1), gone: list(l.gone, (q) => Number.isFinite(q.t) && Math.abs(q.side) === 1) };
  }) };
}

/** Where the lanes are. area: the candles' box; line: a line's height. → { x0: the tubes' left edge, lanes: [{ y0, y1, h, mid }], end, foot: the hours' middle } */
export function stretchPlace({ area, line }, x0) {
  const y = area.y + area.h + (S.gap + S.top) * line, h = S.lane * line;
  return { x0, lanes: LANES.map((_, i) => { const y0 = y + i * (S.lane + S.air) * line; return { y0, y1: y0 + h, h, mid: y0 + h / 2 }; }), end: y + (4 * S.lane + 3 * S.air) * line, foot: y + (4 * S.lane + 3 * S.air + 0.56 * S.foot) * line };
}

function cross(c, x, y, s, line) { c.lineCap = 'round'; for (const [w, k] of [[0.1, BG], [0.045, GREY]]) { c.strokeStyle = k; c.lineWidth = w * line; c.beginPath(); c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s); c.stroke(); } c.lineCap = 'butt'; }
function dot(c, x, y, r, color, line, hollow) { c.beginPath(); c.arc(x, y, r + 0.025 * line, 0, TAU); c.fillStyle = BG; c.fill(); c.beginPath(); c.arc(x, y, r, 0, TAU); if (hollow) { c.strokeStyle = color; c.lineWidth = 0.035 * line; c.stroke(); } else { c.fillStyle = color; c.fill(); } }
function head(c, x, y, s, d) { c.beginPath(); c.moveTo(x, y - (d * s) / 2); c.lineTo(x + 0.6 * s, y + (d * s) / 2); c.lineTo(x - 0.6 * s, y + (d * s) / 2); c.closePath(); c.fill(); }
/** A divergence q from (x0, y0) to (x1, y1); old: it is not alive any more. */
function tie(c, q, x0, y0, x1, y1, line, old = false, k = 1) {
  const off = q.st === 'cancelled', open = off || q.st === 'dev', ink = off ? GREY : old ? OLD : INK;
  for (const [w, color, dash] of [[0.115, BG, []], [0.042, ink, open ? [0.13 * line, 0.08 * line] : []]]) { c.strokeStyle = color; c.lineWidth = w * line * k; c.setLineDash(dash); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  c.setLineDash([]); dot(c, x0, y0, 0.06 * line * k, ink, line, open);
  if (off) cross(c, x1, y1, 0.065 * line * k, line); else dot(c, x1, y1, 0.06 * line * k, ink, line, open);
}

/** The chart's candles by time: the middle, the left and the right edge of the one that opened at t. */
const placeOf = ({ objs, midOf, slot }) => { const t0 = objs[0].t, mid = (t) => midOf((t - t0) / M5); return { mid, left: (t) => mid(t) - slot / 2, right: (t) => mid(t) + slot / 2 }; };
const clock = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const levelText = (lane, side) => { const v = lane.middle + side * lane.extreme; return lane.digits ? `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(v === 0 || Number.isInteger(v) ? 0 : 2)}` : String(v); };
const pctText = (x) => (x === null ? '--' : `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2)}%`), valueText = (lane, v) => (v === null ? '--' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(lane.digits)}`);

/** The columns of the numbers, right of the left strip, the same whatever they say: the scale's x, the right end of the levels, where the arrow heads and the distances begin, the right end of the %, and where the tubes begin. */
function columns(c, { area, right, line: u, measure }) {
  const wide = right - area.x > S.wide * u, z = (wide ? S.big : S.row) * u, scale = area.x + (wide ? 0.4 : 0.06) * u, level = scale + 0.11 * u + measure(c, '−2.86', z), arrow = level + 0.13 * u, gap = arrow + 0.09 * u, pct = gap + measure(c, '8.88', z) + 0.08 * u + measure(c, '−8.88%', z);
  return { wide, z, scale, level, arrow, gap, pct, x0: pct + 0.1 * u };
}
/** Left of a tube: the name, the value, the scale and its levels. */
function numbers(c, l, b, { area, line: u, text }, X) {
  const { z } = X, left = Math.max(2, area.x - 0.84 * u), side = l.v === null ? 0 : Math.sign(l.v - l.middle), room = { maxW: area.x - left - 0.03 * u };
  text(c, l.id, left, b.mid - 0.125 * u, S.name * u, l.hue, room); text(c, valueText(l, l.v), left, b.mid + 0.125 * u, S.value * u, l.v === null ? GREY : INK, room);
  const y0 = b.y0 + 0.55 * z, y1 = b.y1 - 0.55 * z; c.fillStyle = mix(l.hue, 0.5); c.fillRect(X.scale - 0.012 * u, y0, 0.024 * u, y1 - y0); for (const y of [y0, b.mid, y1]) c.fillRect(X.scale - 0.045 * u, y - 0.012 * u, 0.09 * u, 0.024 * u);
  if (l.v !== null) dot(c, X.scale, b.mid - (clamp((l.v - l.middle) / l.extreme, -1.25, 1.25) * (y1 - y0)) / 2, 0.055 * u, INK, u);
  text(c, String(l.middle), X.wide ? X.scale - 0.1 * u : X.level, b.mid, (X.wide ? 0.2 : S.middle) * u, GREY, { align: 'right' });
  for (const [s, y, pct] of [[1, y0, l.up], [-1, y1, l.down]]) {
    const ink = s === side ? INK : DIM; text(c, levelText(l, s), X.level, y, z, ink, { align: 'right' }); if (l.v === null) continue;
    const gap = l.v - l.middle - s * l.extreme; c.fillStyle = mix(l.hue, s === side ? 1 : 0.6); head(c, X.arrow, y, 0.11 * u, gap < 0 ? -1 : 1); text(c, Math.abs(gap).toFixed(l.digits), X.gap, y, z, ink); text(c, pctText(pct), X.pct, y, z, ink, { align: 'right' });
  }
}

/**
 * Draws the strip. m: stretchOf's; G: the chart's { area, right (the candles' right edge), slot, line, midOf, objs, py, text(c, str, x, y, size, color, opts), measure(c, str, size) }; pick: { id, t } a touched channel and the candle under
 * the finger, or null. → stretchPlace's, for the page's touches.
 */
export function stretchStrip(c, m, G, pick = null) {
  const { right, slot, line: u } = G, X = columns(c, G), { x0 } = X, P = placeOf(G), B = stretchPlace(G, x0), open = m.t, only = (b, f) => { c.save(); c.beginPath(); c.rect(x0, b.y0 - 0.03 * u, right - x0, b.h + 0.06 * u); c.clip(); f(); c.restore(); };
  // the tubes, only where a lane is known
  m.lanes.forEach((l, k) => {
    const b = B.lanes[k]; numbers(c, l, b, G, X); const first = l.h.findIndex((v) => v !== null), from = first < 0 || open === null ? right : P.left(open - (l.h.length - first) * M5);
    c.fillStyle = mix(l.hue, LIT.tube / 2); c.fillRect(x0, b.y0, right - x0, b.h); if (from < right) { const x = Math.max(x0, from); c.fillStyle = mix(l.hue, LIT.tube); c.fillRect(x, b.y0, right - x, b.h); }
  });
  const told = pick ? detail(c, m, G, B, P, pick) : null; if (!told) { hours(c, G, B, P); for (const [str, x, align] of [['LEVEL', X.level, 'right'], ['GAP', X.gap, 'left'], ['PRICE', X.pct, 'right']]) G.text(c, str, x, B.foot, S.middle * u, GREY, { align }); }
  if (open === null) return B;
  m.lanes.forEach((l, k) => only(B.lanes[k], () => {
    const b = B.lanes[k], n = l.h.length, column = (t, h) => { const a = Math.round(P.left(t)), w = Math.round(P.right(t)) - a, q = Math.abs(h) * b.h; return { x: a, y: h > 0 ? b.y1 - q : b.y0, w, h: q }; };
    for (let i = n - 1; i >= 0; i--) { // (from the newest back, as far as the window goes)
      const t = open - (n - i) * M5; if (P.left(t) > right) continue; if (P.right(t) < x0) break; if (!l.h[i]) continue;
      const q = column(t, l.h[i]); c.fillStyle = mix(l.hue, Math.abs(l.h[i]) >= 0.6 ? LIT.extreme : LIT.caution); c.fillRect(q.x, q.y, q.w, q.h);
    }
    for (const s of l.spells) if (s.x && s.ended && P.right(s.peak) > x0 && P.left(s.peak) < right) { const h = l.h[n - Math.round((open - s.peak) / M5)]; if (!h) continue; const q = column(s.peak, h), e = 0.055 * u, y = h > 0 ? q.y : q.y + q.h - e; c.fillStyle = BG; c.fillRect(q.x, h > 0 ? y + e : y - 0.025 * u, q.w, 0.025 * u); c.fillStyle = INK; c.fillRect(q.x, y, q.w, e); }
    if (l.now) { // the running candle: only stripes
      const e = 0.02 * u, q = column(open, l.now), x = q.x + e, w = Math.max(2, q.w - 2 * e), y = q.y + (l.now < 0 ? e : 0), h = q.h - e; c.fillStyle = BG; c.fillRect(x, y, w, h);
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = mix(l.hue, 0.8); c.lineWidth = Math.max(1.5, 0.035 * u); c.beginPath(); for (let a = x - h; a < x + w; a += 0.1 * u) { c.moveTo(a, y + h); c.lineTo(a + h, y); } c.stroke(); c.restore();
      c.strokeStyle = l.hue; c.lineWidth = 0.03 * u; c.beginPath(); c.rect(x, y, w, h); c.stroke();
    }
    for (const g of l.gone) { if (open - g.t > 3 * M5) continue; const e = 0.03 * u, q = column(g.t, 0.6 * g.side); c.setLineDash([0.05 * u, 0.04 * u]); c.strokeStyle = GREY; c.lineWidth = 0.022 * u; c.beginPath(); c.rect(q.x + e, q.y + (g.side > 0 ? 0 : e), q.w - 2 * e, q.h - e); c.stroke(); c.setLineDash([]); cross(c, q.x + q.w / 2, q.y + q.h / 2, 0.05 * u, u); }
    for (const q of l.divs) { const a = P.mid(q.i), z = P.mid(q.j); if (z - x0 < (z - a) / 2 || a > right) continue; const y = q.d < 0 ? b.y0 + 0.13 * b.h : b.y1 - 0.13 * b.h; tie(c, q, a, y, z, y - q.d * 0.36 * b.h, u, open - q.j > ALIVE * M5); }
    if (l.id === 'FAIR') for (let t = Math.ceil(G.objs[0].t / DAY) * DAY; t <= open; t += DAY) { c.fillStyle = BG; c.fillRect(P.left(t) - 0.05 * u, b.y0 - 1, 0.1 * u, b.h + 2); } // (it begins anew at 00:00 UTC)
  }));
  if (told?.spell) { const b = told.b, a = Math.max(x0, P.left(told.spell.t0)), z = Math.min(right, P.right(told.spell.t1)); if (z > a) for (const [w, color] of [[0.1, BG], [0.04, INK]]) { c.strokeStyle = color; c.lineWidth = w * u; c.beginPath(); c.rect(a, b.y0 - 0.02 * u, z - a, b.h + 0.04 * u); c.stroke(); } }
  return B;
}

/** The hours, in the viewer's time: a fine line through the tubes and the hour under it; every other one where there is no room. */
function hours(c, { area, right, slot, line: u, objs, text, measure }, B, P) {
  const far = slot * 12 < 2.1 * u ? 2 : 1, z = S.hour * u;
  for (let t = Math.ceil(objs[0].t / HOUR) * HOUR; t <= objs.at(-1).t; t += HOUR) {
    const x = P.left(t); if (x < B.x0 + 1 || x > right) continue; c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(Math.round(x), B.lanes[0].y0, Math.max(1, Math.round(0.016 * u)), B.end - B.lanes[0].y0);
    if (new Date(t).getHours() % far) continue; const str = clock(t), w = measure(c, str, z); if (x - w / 2 > B.x0 - 0.5 * u && x + w / 2 < right + 0.1 * u) text(c, str, x, B.foot, z, GREY, { align: 'center' });
  }
}

/** One line in the hours' place. A touched spell: from when to when, how long, how far (times its own limit) and what price did after it, which is past. Else the channel's three levels and how far price is from each. → { b, spell } or null. */
function detail(c, m, { area, right, line: u, text, measure }, B, P, pick) {
  const k = m.lanes.findIndex((l) => l.id === pick.id); if (k < 0 || m.t === null) return null;
  const l = m.lanes[k], spell = l.spells.findLast((s) => pick.t >= s.t0 && pick.t <= s.t1) ?? null, parts = [[l.id, l.hue]];
  if (spell) { parts.push([null, spell.side], [spell.ended ? `${clock(spell.t0)}–${clock(spell.t1 + M5)}` : `${clock(spell.t0)}–NOW`, INK], [`${(spell.t1 - spell.t0) / 60_000 + 5}m`, INK], [spell.ended ? 'PEAK' : 'SO FAR', GREY], [`${spell.times.toFixed(1)}×`, INK]); if (spell.after) parts.push(['THEN', GREY], [spell.after.n ? `${spell.after.pct.toFixed(2)}% BACK IN ${spell.after.n * 5}m` : 'NOT BACK', INK]); }
  else parts.push([valueText(l, l.v), INK], ...[[1, l.up], [0, l.mid], [-1, l.down]].flatMap(([s, pct]) => [[levelText(l, s), GREY], [pctText(pct), INK]]));
  const z = 0.27 * u, air = (i) => (parts[i][1] === GREY ? 0.09 : 0.18) * u, wide = parts.reduce((s, [str], i) => s + (str === null ? 0.2 * u : measure(c, str, z)) + air(i), 0), fit = Math.min(1, (right - area.x + 0.8 * u) / wide); let x = Math.max(2, area.x - 0.84 * u);
  parts.forEach(([str, color], i) => { if (str === null) { c.fillStyle = l.hue; head(c, x + 0.09 * u, B.foot, 0.16 * u * fit, color); x += 0.2 * u * fit; } else x += text(c, str, x, B.foot, z * fit, color); x += air(i) * fit; });
  return { b: B.lanes[k], spell };
}

/** On the candles, only the newest divergence and only while it is alive: a thin line between price's two swings, the other half of what the channel tells. */
export function stretchTie(c, m, { area, right, line: u, objs, py, midOf, slot }) {
  if (m.t === null) return;
  const P = placeOf({ objs, midOf, slot }), at = new Map(objs.map((b) => [b.t, b])), q = m.lanes.flatMap((l) => l.divs).filter((x) => x.st !== 'cancelled' && m.t - x.j <= ALIVE * M5 && at.has(x.i) && at.has(x.j) && P.mid(x.i) > area.x && P.mid(x.j) < right).sort((a, b) => b.j - a.j || b.i - a.i)[0]; if (!q) return;
  const y = (t) => { const b = at.get(t); return clamp(q.d < 0 ? py(b.h) - 0.14 * u : py(b.l) + 0.14 * u, area.y + 0.08 * u, area.y + area.h - 0.08 * u); }; tie(c, q, P.mid(q.i), y(q.i), P.mid(q.j), y(q.j), u, false, 0.8);
}
/** Which channel and candle a touch at (x, y) of the picture is on: { id, t }, or null. B: stretchStrip's; mid, slot: the newest candle's middle and a candle's width; t: when it opened. */
export function stretchHit(B, x, y, { mid, slot, t }) {
  const k = B?.lanes.findIndex((b) => y >= b.y0 - 0.2 * b.h && y <= b.y1 + 0.2 * b.h) ?? -1;
  return k < 0 ? null : { id: LANES[k].id, t: x < B.x0 ? null : t - Math.round((mid - x) / slot) * M5 };
}
