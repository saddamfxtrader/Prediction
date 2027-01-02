import { footPlace } from './footDraw.js';
import { breakPlaces } from './breakDraw.js';
import { fiveFront } from './fiveDraw.js';

/*
 * SMC Confluence on the M5 chart (src/analyzers/smcConfluence.js, src/data/smcFeed.js), called from src/ui/pipDraw.js. Only canvas calls: no DOM.
 * Its words stand outside the candles' box, so that without a signal nothing at all lies on the chart but thin lines:
 *  - Left of the candles, under the Footprint's column: which way M1, M5 and M15 go (three arrow heads in this order, without letters) and where price stands between the range's top (premium: red) and bottom (discount: green), a thin needle on an upright bar, under the arrows or, in little room, beside them, in the strip's middle; under it SMC, how many of the layers are full (6/10) and the % of the
 *    side that is ahead, with its arrow head (it may be the other way than the setup, whose way the layers' colour tells; a new signal: both sides'). A wide window has room for one of the two there: then the first, and the count and the % stand in the gap.
 *  - In the gap right under the candles: the layers, always in the same order. Full, half full, empty, a dot: not known. Their colour is pale until M5 has turned (the layer SHIFT), and strong from then on. Before them what the setup waits for (WAITS M1), or what became of the last signal.
 *  - On the chart only what belongs to a price: the zone's thin bracket with its name, a small hook where the stops were taken (where no candle and no word covers it) and, with a signal, two thin lines: where it is wrong (a cross) and where it is to go (a ring).
 *  - A NEW signal: its plate at the lower left, the layers' names beside their cells, both sides' %. STRONG is filled, a plain one dark with a rim, all layers full has its count on white and a white frame.
 *    Later (RUNNING) the plate is gone, its words stand quietly in the gap.
 *  - Where the five-minute call's plate stands it draws nothing; while it has its frame round the chart, the plate is smaller and stands clear of that frame.
 * The way is told by the arrow heads' shape too, not by colour alone. Takes no room from the candles and never changes the price scale.
 * The % is how much of SMC's conditions is met, not a chance to win.
 */
export const SMC_COLORS = Object.freeze({ up: '#22c58b', down: '#ff5367', text: '#eef1f7', dim: '#8a93a6', dark: '#05070b', plate: 'rgba(5,7,11,0.88)', track: 'rgba(138,147,166,0.3)', rim: 'rgba(138,147,166,0.55)', dear: 'rgba(255,83,103,0.8)', cheap: 'rgba(34,197,139,0.8)' });
const C = SMC_COLORS, M5 = 300_000;
/** Sizes in lines (the picture's line height). small: the smallest letters; gap: the room under the candles; row: one of the three rows left of the candles; strip: how wide they are. */
export const SMC_SIZE = Object.freeze({ small: 0.3, plate: 0.42, tight: 0.38, gap: 0.2, row: 0.32, strip: 0.86 });
const S = SMC_SIZE;
/**
 * The timeframes' three arrow heads and the range's upright bar, in lines. over: the arrows over the bar, where there is room (a tall window, the page), all of it smaller together down to `small` of this size; beside: in less room (a wide window) the bar right of the arrows, as high as they are.
 * h: how high at most; way: an arrow head's width; step: from one to the next; bar: the bar's width; air: between the two. least: how high at the least; rows: with the three rows under them.
 */
export const SMC_TALE = Object.freeze({ over: Object.freeze({ h: 3.7, way: 0.44, step: 0.46, bar: 0.22, air: 0.12, small: 0.75 }), beside: Object.freeze({ h: 1.6, way: 0.36, bar: 0.2, air: 0.13 }), least: 0.95, rows: 1.09 });
/** The most of the candles' box its plates and words may cover, in %, by the stage; thin lines and brackets apart. What would go over it is made smaller, then left to the gap, then left out. */
export const SMC_MOST = Object.freeze({ NEW: 2.5, WATCH: 1, ARMED: 1, other: 0.5 });
/** How strong the layers' colour is while M5 has not turned yet (stage WATCH), over the empty cell's grey. */
export const SMC_PALE = 0.4;
/** The layers' names where whole ones have no room. */
export const SMC_SHORT = Object.freeze({ HTF: 'HTF', STRUCT: 'STR', LIQ: 'LIQ', SHIFT: 'SHF', POI: 'POI', LOC: 'LOC', TIME: 'TIM', M1: 'M1', PROOF: 'PRF', TARGET: 'TGT' });

const SIGNALS = ['NO TRADE', 'BUY', 'SELL', 'STRONG BUY', 'STRONG SELL'], STAGES = ['NONE', 'WATCH', 'ARMED', 'NEW', 'RUNNING', 'REACHED', 'INVALID', 'EXPIRED'], STATES = ['PASS', 'PART', 'FAIL', 'UNKNOWN'];
const lit = (a) => a.stage === 'NEW', runs = (a) => a.stage === 'RUNNING', over = (a) => ['REACHED', 'INVALID', 'EXPIRED'].includes(a.stage), waits = (a) => a.stage === 'WATCH' || a.stage === 'ARMED', strong = (a) => a.signal.startsWith('STRONG');

/** The feed's value (src/data/smcFeed.js) as it can be drawn, or null: nothing whole. */
export function smcSignalOf(x) {
  if (!x || !SIGNALS.includes(x.signal) || !STAGES.includes(x.stage) || ![1, 0, -1].includes(x.side) || !Number.isInteger(x.passed)) return null;
  if (!Array.isArray(x.layers) || !x.layers.length || !x.layers.every((l) => typeof l?.name === 'string' && STATES.includes(l.state))) return null;
  const pct = (p) => Number.isInteger(p) && p >= 0 && p <= 100, on = lit(x) || runs(x);
  if (!(pct(x.bull) && pct(x.bear)) && !(x.bull === null && x.bear === null)) return null;
  if (on !== (x.signal !== 'NO TRADE') || (on && (!x.side || ![x.price, x.invalid, x.target, x.born].every(Number.isFinite)))) return null;
  const p = x.poi, w = x.sweep;
  return { signal: x.signal, stage: x.stage, side: x.side, full: x.full === true, passed: x.passed, layers: x.layers.map(({ name, state }) => ({ name, state })), bull: x.bull, bear: x.bear, waits: typeof x.waits === 'string' ? x.waits : null, price: x.price, invalid: x.invalid, target: x.target, born: x.born, place: Number.isFinite(x.place) ? x.place / 100 : null, tf: x.tf ?? {},
    poi: p && [p.lo, p.hi, p.born].every(Number.isFinite) && p.hi >= p.lo && (p.side === 1 || p.side === -1) ? p : null, sweep: w && Number.isFinite(w.t) && (w.side === 1 || w.side === -1) ? w : null };
}

/* ---------- small parts ---------- */

const tone = (side) => (side > 0 ? C.up : side < 0 ? C.down : C.dim), num = (p) => Math.round(p).toLocaleString('en-US');
const fade = (c, k, draw) => { const was = c.globalAlpha; c.globalAlpha = was * k; draw(); c.globalAlpha = was; };
/** An arrow head s wide, up or down. rim: a dark edge round it, so wide. */
function head(c, x, y, s, side, color, rim = 0) {
  const d = 0.46 * s * Math.sign(side || 1);
  c.beginPath(); c.moveTo(x - s / 2, y + d); c.lineTo(x + s / 2, y + d); c.lineTo(x, y - d); c.closePath();
  if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = C.dark; c.stroke(); }
  c.fillStyle = color; c.fill();
}
/** No side: a short bar. */
const dash = (c, x, y, w, line) => { c.fillStyle = C.dim; c.fillRect(x - w / 2, y - 0.015 * line, w, 0.03 * line); };
/** Where it is wrong. */
function cross(c, x, y, s, color, w) {
  c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s);
  for (const [k, ink] of [[2.6, C.dark], [1, color]]) { c.lineWidth = k * w; c.strokeStyle = ink; c.stroke(); }
  c.lineCap = 'butt';
}
/** Where it is to go. */
function ring(c, x, y, s, color, w) {
  for (const [k, ink] of [[2.4, C.dark], [1, color]]) { c.beginPath(); c.arc(x, y, s, 0, 7); c.lineWidth = k * w; c.strokeStyle = ink; c.stroke(); }
  c.beginPath(); c.arc(x, y, 0.36 * s, 0, 7); c.fillStyle = color; c.fill();
}
/** Price's place in the range: a thin needle across its upright bar (x, y, w, h), at k of its height from the bottom: exactly there, whole also at the ends. No dark edge: that would hide how far it is from the middle. */
function needle(c, x, y, w, h, k, line) {
  const n = 0.045 * line, o = 0.06 * line, at = Math.max(0, Math.min(1, k));
  c.fillStyle = C.text; c.fillRect(x - o, y + (h - n) * (1 - at), w + 2 * o, n);
}
/** One layer: full, its left half full, empty, or dots: not known. k: how strong the colour is, over the empty cell. */
function cell(c, x, y, w, h, state, color, edge, k = 1) {
  const long = w > 3 * h;
  if (state === 'UNKNOWN') { c.fillStyle = C.dim; for (const k of long ? [0.3, 0.5, 0.7] : [0.5]) { c.beginPath(); c.arc(x + k * w, y + h / 2, 0.2 * h, 0, 7); c.fill(); } return; }
  if (state !== 'PASS' || k < 1) {
    c.fillStyle = long ? C.track : C.dark; c.fillRect(x, y, w, h);
    if (!long) { c.lineWidth = edge; c.strokeStyle = state === 'PART' ? color : C.rim; c.strokeRect(x + edge / 2, y + edge / 2, w - edge, h - edge); }
  }
  if (state !== 'FAIL') fade(c, k, () => { c.fillStyle = color; c.fillRect(x, y, state === 'PART' ? w / 2 : w, h); });
}
/** Whether M5 has turned the setup's way. Until then it is only watched for, and its layers are pale. */
const turned = (a) => a.layers.some((l) => l.name === 'SHIFT' && l.state === 'PASS');
/** All of them in a row, without names. */
function cells(c, a, x, y, w, h, gap, color) { const n = a.layers.length, k = (w - gap * (n - 1)) / n, ink = waits(a) && !turned(a) ? SMC_PALE : 1; a.layers.forEach((l, i) => cell(c, x + i * (k + gap), y, k, h, l.state, color, 1, ink)); }

/** The side more of the conditions' weight is on, whichever way the setup goes: { side (0: even, or not known), p: its % }. */
const ahead = (a) => (a.bull === null || a.bull === a.bear ? { side: 0, p: a.bull } : a.bull > a.bear ? { side: 1, p: a.bull } : { side: -1, p: a.bear }), pctText = (p) => (p === null ? '--' : `${p}%`), countOf = (a) => `${a.passed}/${a.layers.length}`;
/** What it says, always beside the letters SMC. */
const wordOf = (a) => (lit(a) || runs(a) ? a.signal : over(a) ? `${a.side > 0 ? 'BUY' : 'SELL'} ${a.stage}` : a.waits ?? 'WAITS');
const hits = (r, list) => list.some((q) => q.x1 > r.x0 && q.x0 < r.x1 && q.y1 > r.y0 && q.y0 < r.y1);
/** Moved right until it lies on nothing that stands there already; where there is no room at all: as it was. */
function clear(G, r) { for (let x = 0; r.x1 + x <= G.right; x += 0.1 * G.line) { const q = { ...r, x0: r.x0 + x, x1: r.x1 + x }; if (!hits(q, G.taken)) return q; } return r; }
/** The middle of the candle a time falls in, or null: it is not on the chart. */
function xOf(G, t) { const k = G.objs.findIndex((b) => t >= b.t && t < b.t + M5), x = k < 0 ? null : G.midOf(k); return x === null || x < G.area.x || x > G.right ? null : x; }
/** How many candles lie under a box. */
const under = (G, r) => G.list.reduce((n, b, i) => { const x = G.midOf(G.objs.length - G.list.length + i); return n + (x + G.slot / 2 > r.x0 && x - G.slot / 2 < r.x1 && G.py(b.h) < r.y1 && G.py(b.l) > r.y0 ? 1 : 0); }, 0);

/**
 * The boxes others draw later: the five-minute call's plate, and the Break Watch's words. Their own code says where, drawing on nothing. → { list, frame: that plate has its frame round the whole chart }
 */
function othersOf(c, G) {
  const list = []; let frame = false;
  const nothing = new Proxy({}, { get: (_, k) => (k === 'strokeRect' ? (x, y, w) => { if (w > G.area.w) frame = true; } : () => {}), set: () => true });
  const T = { text: () => 0, measure: (_, str, size) => G.measure(c, str, size), roundRect: (_, x, y, w, h) => { list.push({ x0: x, x1: x + w, y0: y, y1: y + h }); } }, plate = { area: G.area, right: G.right, line: G.line, words: G.topWords, alpha: G.alpha, ...T };
  if (G.five) fiveFront(nothing, G.five, plate);
  list.length = Math.min(1, list.length); // (the plate itself; what follows lies in it)
  if (G.breaks) list.push(...breakPlaces(c, G.breaks, G, { taken: G.tiles, measure: G.measure }));
  return { list, frame };
}

/* ---------- on the chart ---------- */

/** The zone on the chart: where its bracket begins and its two edges, or `off`: over the chart's top (1), under its bottom (−1). */
function zoneAt(G, a) {
  const p = a.poi, { py, area, right, line } = G; if (!p || over(a) || runs(a)) return null;
  const top = py(p.hi), bottom = py(p.lo), end = area.y + area.h; if (bottom < area.y || top > end) return { off: bottom < area.y ? 1 : -1, side: p.side };
  const y0 = Math.max(area.y, top), y1 = Math.min(end, bottom), mid = (y0 + y1) / 2, least = 0.06 * line;
  return { off: 0, side: p.side, x: Math.min(right - 0.42 * line, Math.max(area.x + 0.05 * line, xOf(G, p.born - 1) ?? area.x)), y0: Math.min(y0, mid - least), y1: Math.max(y1, mid + least) };
}
/** A thin bracket at both ends and two faint edges, never a filled box: the app's broken ranges are. Off the chart: a small arrow head at that edge. */
function zoneDraw(c, G, a, Z) {
  const { area, right, line } = G, color = tone(Z.side), arm = 0.14 * line, w = Math.max(2, 0.045 * line);
  if (Z.off) { fade(c, 0.8, () => head(c, right - 0.12 * line, Z.off > 0 ? area.y + 0.12 * line : area.y + area.h - 0.12 * line, 0.16 * line, Z.off, color, 0.05 * line)); return; }
  fade(c, 0.6, () => { c.fillStyle = color; for (const y of [Z.y0, Z.y1]) c.fillRect(Z.x, y - 0.6, right - Z.x, Math.max(1.4, 0.02 * line)); });
  c.lineWidth = w; c.lineJoin = 'miter'; c.strokeStyle = color;
  for (const [x, s] of [[Z.x, 1], [right - w / 2, -1]]) { c.beginPath(); c.moveTo(x + s * arm, Z.y0); c.lineTo(x, Z.y0); c.lineTo(x, Z.y1); c.lineTo(x + s * arm, Z.y1); c.stroke(); }
}
/** The zone's name with its state (a new signal's zone: without; the state is why there is a signal), and where that is too long, without. */
const zoneNames = (a) => [...(lit(a) ? [] : [`${a.poi.tf} ${a.poi.kind} ${a.poi.state}`]), `${a.poi.tf} ${a.poi.kind}`];
/** A place for the zone's name: under or over it, away from the price first, where the fewest candles are and nothing else is; null: none. */
function nameAt(c, G, str, Z, keep) {
  const { measure, area, right, line } = G, size = S.small * line, w = measure(c, str, size) + 0.08 * line, h = 0.84 * size, tries = [], put = (x, y) => { const x0 = Math.min(x, right - w); tries.push({ x0, x1: x0 + w, y0: y, y1: y + h }); };
  for (const s of [Z.side, -Z.side]) for (const x of [Z.x, Math.max(area.x, Z.x - w - 0.08 * line), Math.min(right - w, Z.x + 2 * line), right - w]) put(x, s > 0 ? Z.y1 + 0.07 * line : Z.y0 - 0.07 * line - h);
  if (Z.x - w - 0.1 * line > area.x) put(Z.x - w - 0.1 * line, (Z.y0 + Z.y1 - h) / 2);
  const ok = tries.map((r, i) => [r, 0.1 * i]).filter(([r]) => r.y0 >= area.y && r.y1 <= area.y + area.h && r.x0 >= area.x && !hits(r, keep));
  return ok.map(([r, k]) => [under(G, r) + k, r]).sort((p, q) => p[0] - q[0])[0]?.[1] ?? null;
}

/** The hook's sizes, in lines: s the bow's half width, off how far its middle stands from the wick's end, ink and rim its line and the dark edge under it, air what it keeps from candles and words; far: how far it may be moved from its first place; more: how much further to be clear of every price of the running candle. */
export const SMC_HOOK = Object.freeze({ s: 0.13, off: 0.14, ink: 0.04, rim: 0.1, air: 0.02, far: 2.4, more: 1.2 });
/** Where it may stand, the nearest first: [aside, away from the candle (in lines), the arrow head right (1) or left (−1) of the middle, how far that is]. Aside counts more: it shall stay at its own candle. */
const HOOK_PLACES = (() => {
  const list = []; for (let i = -15; i <= 60; i++) for (let k = -10; k <= 10; k++) for (const turn of [1, -1]) { const x = 0.06 * k, y = 0.04 * i, far = (y < 0 ? -1.5 * y : y) + 1.6 * Math.abs(x) + (turn < 0 ? 0.03 : 0); if (far <= SMC_HOOK.far) list.push([x, y, turn, far]); }
  return Object.freeze(list.sort((p, q) => p[3] - q[3]));
})();
/** The room its ink takes: the bow, and the arrow head over its one end. */
const hookParts = (x, y, s, d, turn, e) => { const arm = [x + turn * 0.45 * s, x + turn * 1.55 * s], box = (x0, x1, u, v) => ({ x0: x0 - e, x1: x1 + e, y0: Math.min(u, v) - e, y1: Math.max(u, v) + e }); return [box(x - s, x + s, y, y + d * s), box(Math.min(...arm), Math.max(...arm), y - d * 1.15 * s, y)]; };
/**
 * Where the stops were taken: a small hook at that candle's low or high. The candles are drawn over everything, so it stands where none of them comes, nor any word (taken): the nearest such place to the wick's end; where there is one
 * not much further, clear of the white line at every price of the running candle too. null: its candle, or its low or high, is not on the chart, or there is no such place.
 */
function hookAt(G, a, taken) {
  const w = a.sweep, { area, line, py, objs, now } = G, x = w && !over(a) && !runs(a) ? xOf(G, w.t) : null; if (x === null) return null;
  const b = objs.find((q) => w.t >= q.t && w.t < q.t + M5), d = w.side, s = SMC_HOOK.s * line, end = py(d > 0 ? b.l : b.h), e = (SMC_HOOK.ink / 2 + SMC_HOOK.air) * line; if (end < area.y || end > area.y + area.h) return null;
  const near = { x0: x - 3 * line, x1: x + 3 * line, y0: end - 3 * line, y1: end + 3 * line }, run = objs.at(-1), X1 = G.midOf(objs.length - 1);
  const all = now ? [{ x0: X1 - G.slot / 2, x1: X1 + G.slot / 2, y0: py(run.h) - e, y1: py(run.l) + e }] : [], full = [...G.solid, ...all, ...taken].filter((r) => hits(r, [near])); // (the running candle: its whole column from high to low, so that the hook does not go to and fro with the trades)
  const at = ([dx, dy, turn, far]) => { const X = x + dx * line, Y = end + d * (SMC_HOOK.off + dy) * line; return { x: X, y: Y, s, d, turn, far, parts: hookParts(X, Y, s, d, turn, e) }; };
  const free = (h, more = []) => h.parts.every((r) => r.x0 >= area.x && r.x1 <= G.right && r.y0 >= area.y && r.y1 <= area.y + area.h && !hits(r, full) && !hits(r, more));
  let best = null; for (const q of HOOK_PLACES) { const h = at(q); if (free(h)) { best = h; break; } } if (!best) return null;
  if (now) for (const q of HOOK_PLACES) { if (q[3] > best.far + SMC_HOOK.more) break; const h = at(q); if (free(h, [now.candle])) { best = h; break; } } // (not for the price now alone: it would go to and fro with the trades)
  const [p, q] = best.parts; return { ...best, r: { x0: Math.min(p.x0, q.x0), x1: Math.max(p.x1, q.x1), y0: Math.min(p.y0, q.y0), y1: Math.max(p.y1, q.y1) } };
}
function hookDraw(c, G, { x, y, s, d, turn }) {
  const X = (k) => x + turn * k * s, Y = (k) => y - d * k * s; c.lineCap = 'round';
  for (const [w, ink] of [[SMC_HOOK.rim, C.dark], [SMC_HOOK.ink, C.text]]) {
    c.lineWidth = w * G.line; c.strokeStyle = ink; c.beginPath(); c.arc(x, y, s, d > 0 ? 0 : Math.PI, d > 0 ? Math.PI : 2 * Math.PI);
    c.moveTo(X(1), y); c.lineTo(X(1), Y(1.1)); c.moveTo(X(0.45), Y(0.6)); c.lineTo(X(1), Y(1.15)); c.lineTo(X(1.55), Y(0.6)); c.stroke();
  }
  c.lineCap = 'butt';
}

/** The two prices of a signal, from its candle to the chart's right end. say: with their numbers on the chart (else those stand in the gap), clear of `keep`. */
function railsAt(c, G, a, keep, say) {
  const { py, area, right, line, measure } = G, size = S.small * line, h = 0.8 * size, end = area.y + area.h, list = [];
  for (const [bad, p] of [[true, a.invalid], [false, a.target]]) {
    const y = py(p), off = y < area.y ? 1 : y > end ? -1 : 0, rail = { bad, y, off, r: null }; list.push(rail); if (!say) continue;
    rail.str = num(p); const w = measure(c, rail.str, size) + 0.24 * line, high = bad === a.side < 0, tries = []; // (high: this price is over the signal's)
    for (const row of off ? [0, 1, 2, 3] : [0, 1]) for (let k = 0; k < 14; k++) {
      const x1 = right - 0.06 * line - 0.5 * k * line, up = high === (row === 0), y0 = off > 0 ? area.y + (0.06 + 0.38 * row) * line : off < 0 ? end - h - (0.06 + 0.38 * row) * line : up ? y - h - 0.06 * line : y + 0.06 * line;
      tries.push({ x0: x1 - w, x1, y0, y1: y0 + h });
    }
    rail.r = tries.find((r) => r.x0 >= area.x && r.y0 >= area.y && r.y1 <= end && !hits(r, [...keep, ...list.map((q) => q.r).filter(Boolean)])) ?? null; // (no room for the number: the line and its mark alone)
  }
  return { x: Math.max(area.x, Math.min(right - 1.2 * line, (xOf(G, a.born - 1) ?? area.x) + G.slot / 2)), y: py(a.price), list };
}
function railsDraw(c, G, a, R) {
  const { line, right, area, rimmed } = G, color = tone(a.side), end = area.y + area.h, w = Math.max(1.5, 0.028 * line), inside = (y) => Math.max(area.y, Math.min(end, y)), ys = R.list.map((q) => inside(q.y));
  fade(c, runs(a) ? 0.6 : 1, () => {
    c.lineWidth = w; c.strokeStyle = C.dim; c.beginPath(); c.moveTo(R.x, Math.min(...ys)); c.lineTo(R.x, Math.max(...ys)); c.stroke();
    for (const q of R.list) {
      const ink = q.bad ? C.text : color, y = q.r ? (q.r.y0 + q.r.y1) / 2 : Math.max(area.y + 0.13 * line, Math.min(end - 0.13 * line, q.y)), x = q.r ? q.r.x0 + 0.1 * line : right - 0.13 * line;
      if (!q.off) { c.lineWidth = w; c.strokeStyle = ink; c.setLineDash(q.bad ? [0.1 * line, 0.07 * line] : []); c.beginPath(); c.moveTo(R.x, q.y); c.lineTo(right, q.y); c.stroke(); c.setLineDash([]); }
      if (q.bad) cross(c, x, y, 0.065 * line, ink, 0.035 * line); else ring(c, x, y, 0.08 * line, ink, 0.03 * line);
      if (q.r) rimmed(c, q.str, q.r.x0 + 0.21 * line, y + 0.006 * line, S.small * line, ink);
    }
    if (R.y > area.y && R.y < end) { c.beginPath(); c.arc(R.x, R.y, 0.07 * line, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 0.03 * line; c.strokeStyle = C.dark; c.stroke(); }
  });
}

/* ---------- the signal's plate ---------- */

/** Its parts' widths at letters u high. count: with how many layers are full, also when not all are. */
function plateSize(c, G, a, u, count) {
  const { measure } = G, pad = 0.26 * u, t = 0.62 * u, s = Math.max(0.72 * u, S.small * G.line), w1 = measure(c, 'SMC', s), w2 = measure(c, wordOf(a), u), n = a.full || count ? measure(c, countOf(a), s) + 0.3 * s : 0;
  return { u, pad, t, s, w1, w2, n, w: 2 * pad + t + 0.16 * u + w1 + 0.2 * u + w2 + (n ? 0.24 * u + n : 0), h: 1.1 * u };
}
function plateDraw(c, G, a, at, { u, pad, t, s, w1, w2, n }) {
  const { text, roundRect } = G, color = tone(a.side), filled = strong(a), ink = filled ? C.dark : color, y = (at.y0 + at.y1) / 2, r = 0.2 * u, w = at.x1 - at.x0, h = at.y1 - at.y0, rim = Math.max(1.6, (a.full ? 0.09 : 0.055) * u);
  roundRect(c, at.x0, at.y0, w, h, r); c.fillStyle = filled ? color : C.plate; c.fill();
  c.lineWidth = rim; c.strokeStyle = a.full ? C.text : color; roundRect(c, at.x0 + rim / 2, at.y0 + rim / 2, w - rim, h - rim, r); c.stroke();
  let x = at.x0 + pad; head(c, x + t / 2, y, t, a.side, ink); x += t + 0.16 * u;
  text(c, 'SMC', x, y + 0.03 * u, s, filled ? C.dark : C.text); x += w1 + 0.2 * u; text(c, wordOf(a), x, y + 0.03 * u, u, ink); x += w2 + 0.24 * u;
  if (!n) return;
  if (a.full) { roundRect(c, x, y - 0.55 * s, n, 1.1 * s, 0.2 * s); c.fillStyle = C.text; c.fill(); }
  text(c, countOf(a), x + n / 2, y + 0.03 * u, s, filled ? C.dark : C.text, { align: 'center' });
}

/* ---------- the whole of it ---------- */

/**
 * a: smcSignalOf's. now: false while the dashboard's chart is scrolled back to older candles: what is of now is not drawn over those. → its four parts, called in this order while pipDraw draws the chart:
 *  back(c, G)  behind the candles: the zone.
 *  place(c, G) → the boxes it takes on the chart, for every word after it to keep clear of.
 *  front(c, G) its marks and its plate, and the gap below the candles. (The candles themselves are drawn after all of it.)
 *  strip(c, G) left of the candles.
 * G: the chart as pipDraw has it: { py, midOf, objs, list, area, right, slot, line, text, rimmed, measure, roundRect, alpha }; from place on also { taken, topWords, tiles, foot, event, lower, five, breaks }: the boxes taken so far,
 * those the plates at the top right keep under, those the Break Watch's words keep clear of, the Footprint, the event's place, the lines the Whale Tracker takes under it, the engines that draw later, now (the line at the price now: priceRoom's) and solid (the candles' boxes).
 */
export function smcPicture(a, now = true) {
  const color = tone(a.side), done = over(a), plated = lit(a) && now;
  let zone = null, name = null, named = '', left = 0, tale = null, hook = null, rails = null, plate = null, size = null, aside = null, frame = false, told = false, list = null, says = null;

  /**
   * What stands left of the candles, down at the end: `aside` its three rows (SMC, the count, the %), `tale` over them the timeframes' ways and price's place in the range (long: these under each other, else side by side; h: how high, in lines). Where there is room for one of
   * the two only (a wide window) it is the tale, and the count and the % go to the gap (but in the one minute of another engine's frame, which would lie on the arrow heads, it is the rows); where there is none for either (an event's tile
   * stands there, a very low chart) both are null.
   */
  const stripOf = (G) => {
    const { area, line } = G, from = G.event?.tile ? G.event.y1 + 0.05 * line : (G.foot ? footPlace({ area, line }, G.lower)?.end ?? area.y : area.y) + G.lower * line, bottom = area.y + area.h + 0.08 * line, free = (bottom - from) / line, rows = 3 * S.row, known = ['M1', 'M5', 'M15'].some((f) => a.tf[f] !== undefined);
    aside = tale = null; if (!(area.x - (G.from ?? 0) > 0.8 * line)) return;
    const long = free - rows - 0.3 >= SMC_TALE.over.small * SMC_TALE.over.h, air = long ? 0.2 : 0.08, both = known && free >= rows + air + SMC_TALE.rows, alone = known && !both && !frame && free >= SMC_TALE.least;
    if (free >= rows && !alone) aside = { y: bottom - rows * line };
    if (both) { const h = Math.min(SMC_TALE[long ? 'over' : 'beside'].h, free - rows - air - (long ? 0.1 : 0.04)); tale = { long, h, y: aside.y - (h + air) * line }; } else if (alone) { const h = Math.min(SMC_TALE.beside.h, free - 0.04); tale = { long: false, h, y: bottom - h * line }; }
  };
  /** The layers with their names from x to end: whole names (0), short ones (1), or only those of the layers that are not full (2); null: no room. */
  const namesAt = (c, G, x, end, kinds) => {
    const { line, measure } = G, u = S.small * line, m = 0.15 * line, g = 0.045 * line, n = a.layers.length - 1, forms = [(l) => l.name, (l) => SMC_SHORT[l.name] ?? l.name, (l) => (l.state === 'PASS' ? '' : l.name)];
    for (const word of kinds.map((k) => forms[k])) { const w = a.layers.map((l) => m + (word(l) ? g + measure(c, word(l), u) : 0)), left = end - x - w.reduce((p, q) => p + q, 0); if (left >= n * 0.065 * line) return { word, w, m, g, x, space: Math.min(left / n, 0.6 * line) }; }
    return null;
  };
  const pricesW = (c, G) => [a.invalid, a.target].reduce((n, p) => n + 0.2 * G.line + G.measure(c, num(p), S.small * G.line), 0.12 * G.line);
  /** The words in the gap without a plate: how much is met (when the strip has no room), then what it waits for or what became of the signal, an arrow head or a cross before it. */
  const wordsOf = () => [...(aside ? [] : [`SMC ${countOf(a)}`, pctText(ahead(a).p)]), ...(a.stage === 'NONE' ? [] : [waits(a) ? wordOf(a) : `SMC ${wordOf(a)}`])];
  const sharesW = (c, G) => 0.84 * G.line + G.measure(c, `${pctText(a.bull)}${pctText(a.bear)}`, S.small * G.line);

  return {
    back(c, G) { zone = now ? zoneAt(G, a) : null; if (zone) zoneDraw(c, G, a, zone); },

    place(c, G) {
      const { line, area, right, measure } = G, top = area.y + area.h, others = othersOf(c, G), mine = []; frame = others.frame; stripOf(G);
      left = ((SMC_MOST[a.stage] ?? SMC_MOST.other) / 100) * (right - area.x) * area.h; // (what may still be covered)
      const cost = (r) => Math.max(0, Math.min(r.x1, right) - Math.max(r.x0, area.x)) * Math.max(0, Math.min(r.y1, top) - Math.max(r.y0, area.y)), take = (r) => { left -= cost(r); mine.push(r); };
      const small = S.small * line, numbersCost = 2 * (measure(c, '000,000', small) + 0.24 * line) * 0.8 * small, nameCost = zone && !zone.off && !frame ? (measure(c, zoneNames(a).at(-1), small) + 0.08 * line) * 0.84 * small : 0;
      if (plated) {
        // on a wide chart half in the gap, the layers and the prices beside it; on a narrow one over the gap, the names all along it. Too much of the chart: the other way, then smaller
        const wide = area.w > 1.6 * area.h, at = (u, low) => {
          const z = plateSize(c, G, a, u * line, !aside), lead = aside || frame ? 0 : sharesW(c, G), y1 = top + (low ? S.gap - 0.02 : frame ? 0.05 : -0.05) * line, box = clear(G, { x0: area.x, x1: area.x + z.w, y0: y1 - z.h, y1 });
          const l = frame ? null : low ? namesAt(c, G, box.x1 + 0.14 * line + lead, right - pricesW(c, G) - 0.14 * line, [1, 2]) : namesAt(c, G, area.x + lead, right, [0, 1, 2]); if (l) l.lead = lead;
          return { size: z, plate: box, list: l, told: low, ok: frame || !low || Boolean(l), cost: cost(box) + nameCost + (low ? 0 : numbersCost) };
        };
        const sizes = [S.plate, S.tight, 0.34, S.small], tries = (frame ? sizes.slice(1).map((u) => [u, false]) : [[S.plate, wide], [S.plate, !wide], ...sizes.slice(1).map((u) => [u, true]), ...sizes.slice(1).map((u) => [u, false])]).map(([u, low]) => () => at(u, low));
        let best = null; for (const make of tries) { const t = make(); if (!t.ok) continue; if (!best || t.cost < best.cost) best = t; if (t.cost <= left) break; }
        ({ size, plate, list, told } = best); take(plate);
      } else if (runs(a)) told = !frame;
      if (!now) return [];
      if (frame && !plated) { // (inside their frame, on the chart: clear of what is there)
        const y = top - 0.16 * line, str = wordsOf(), w = str.reduce((n, x) => n + measure(c, x, small) + 0.18 * line, (a.stage === 'NONE' ? 0 : 0.26 * line) + (aside ? 0 : 0.07 * line)), r = str.length ? clear({ ...G, taken: [...G.taken, ...others.list] }, { x0: area.x, x1: area.x + w, y0: y - 0.42 * small, y1: y + 0.42 * small }) : null;
        if (r && cost(r) <= left) take((says = r));
      }
      const keep = [...G.taken, ...others.list, ...mine]; hook = hookAt(G, a, keep); if (hook) { mine.push(hook.r); keep.push(hook.r); }
      if (lit(a) || runs(a)) { rails = railsAt(c, G, a, keep, !told && numbersCost <= left); for (const q of rails.list) if (q.r) { take(q.r); keep.push(q.r); } }
      if (zone && !zone.off && !(frame && lit(a))) for (const str of zoneNames(a)) { const r = name ? null : nameAt(c, G, str, zone, keep), m = r && (r.y0 + r.y1) / 2; if (r && cost({ x0: r.x0 + 0.04 * line, x1: r.x1 - 0.04 * line, y0: m - 0.37 * small, y1: m + 0.37 * small }) <= left) { name = r; named = str; } } // (the one minute of their frame: the bracket stays, its words come after it)
      if (name) take(name);
      return mine;
    },

    front(c, G) {
      const { line, area, right, text, rimmed, measure } = G, u = S.small * line, top = area.y + area.h, mid = top + (S.gap / 2) * line, y = frame ? top - 0.16 * line : mid, soft = a.stage === 'NONE' || done ? 0.55 : 1, tint = done ? C.dim : color;
      if (hook) hookDraw(c, G, hook);
      if (rails) railsDraw(c, G, a, rails);
      if (name) rimmed(c, named, name.x0 + 0.04 * line, (name.y0 + name.y1) / 2 + 0.006 * line, u, tone(zone.side));
      if (plate) plateDraw(c, G, a, plate, size);
      let x = says?.x0 ?? area.x;
      const say = (str, ink, k = 1) => { fade(c, k, () => rimmed(c, str, x, y + 0.02 * u, u, ink)); x += measure(c, str, u) + 0.18 * line; };
      const prices = (k) => { for (const [bad, p] of [[true, a.invalid], [false, a.target]]) { fade(c, k, () => (bad ? cross(c, x + 0.08 * line, y, 0.065 * line, C.text, 0.035 * line) : ring(c, x + 0.08 * line, y, 0.08 * line, color, 0.03 * line))); x += 0.2 * line; say(num(p), bad ? C.text : color, k); x -= 0.06 * line; } };
      if (!plated && (!frame || says)) {
        const words = wordsOf(), last = words.at(-1);
        if (!aside) { const to = ahead(a).side; say(words[0], C.text, 0.85); x -= 0.08 * line; fade(c, 0.85, () => (to ? head(c, x + 0.07 * line, y, 0.13 * line, to, tone(to)) : dash(c, x + 0.07 * line, y, 0.12 * line, line))); x += 0.15 * line; say(words[1], tone(to), 0.85); } // (no room in the strip: here instead)
        if (a.stage !== 'NONE') {
          if (done) cross(c, x + 0.1 * line, y, 0.07 * line, C.dim, 0.035 * line); else fade(c, waits(a) ? 1 : 0.75, () => head(c, x + 0.11 * line, y, 0.2 * line, a.side, color));
          x += 0.26 * line; say(last, done ? C.dim : waits(a) ? C.text : color, waits(a) || done ? 1 : 0.75);
          if (runs(a) && told) { prices(0.8); x += 0.06 * line; }
        }
      }
      if (list?.lead) { x = list.x - list.lead; for (const [side, p] of [[1, a.bull], [-1, a.bear]]) { head(c, x + 0.07 * line, y, 0.14 * line, side, tone(side)); x += 0.17 * line; say(pctText(p), tone(side)); } }
      if (list) {
        x = list.x; a.layers.forEach((l, i) => { cell(c, x, mid - list.m / 2, list.m, list.m, l.state, color, 0.025 * line); if (list.word(l)) text(c, list.word(l), x + list.m + list.g, mid + 0.02 * u, u, l.state === 'PASS' ? C.text : C.dim); x += list.w[i] + list.space; });
        if (told) { x = right - pricesW(c, G) + 0.06 * line; prices(1); }
      } else fade(c, soft, () => (frame ? cells(c, a, area.x, top + 0.01 * line, right - area.x, 0.05 * line, 0.07 * line, tint) : cells(c, a, x, mid - 0.045 * line, right - x, 0.09 * line, 0.07 * line, tint))); // (inside their frame while it is there)
    },

    strip(c, G) {
      if (tale) (tale.long ? stacked : beside)(c, G, tale.y, tale.h);
      if (!aside) return;
      const { line, text, measure, roundRect } = G, u = S.small * line, edge = G.from ?? 0, mid = edge + (S.strip / 2) * line, wide = S.strip * line, rowY = (i) => aside.y + (i + 0.5) * S.row * line, full = a.full && (lit(a) || runs(a));
      const share = (i, side, p) => { const t = 0.12 * line, str = pctText(p), w = Math.min(measure(c, str, u), 0.725 * line), x = Math.max(edge + (edge ? 0 : 0.01 * line), mid - (t + 0.02 * line + w) / 2); if (side) head(c, x + t / 2, rowY(i), t, side, tone(side)); else dash(c, x + t / 2, rowY(i), t, line); text(c, str, x + t + 0.02 * line, rowY(i), u, tone(side), { maxW: w }); };
      if (plated) fade(c, 0.75, () => share(0, -a.side, a.side > 0 ? a.bear : a.bull)); else text(c, 'SMC', mid, rowY(0), u, C.dim, { align: 'center', maxW: wide }); // (a new signal: both sides' %, the plate beside it says SMC)
      if (full) { roundRect(c, edge + 0.01 * line, rowY(1) - 0.15 * line, 0.84 * line, 0.3 * line, 0.06 * line); c.fillStyle = C.text; c.fill(); }
      fade(c, a.stage === 'NONE' || done ? 0.7 : 1, () => { text(c, countOf(a), mid, rowY(1), u, full ? C.dark : C.text, { align: 'center', maxW: wide }); const to = plated ? { side: a.side, p: a.side > 0 ? a.bull : a.bear } : ahead(a); share(2, to.side, to.p); });
    },
  };

  /** Which way M1, M5 and M15 go, one under the other in this order, w wide, their middle at x; no letters beside them. y: where the first one's row begins; not known, or no side: a dash. */
  function ways(c, line, x, y, step, w) { ['M1', 'M5', 'M15'].forEach((f, i) => { const d = a.tf[f], at = y + (i + 0.5) * step; if (d) head(c, x, at, w, d, tone(d)); else dash(c, x, at, 0.94 * w, line); }); }
  /** Where price stands between the range's top (premium, red) and bottom (discount, green). */
  function range(c, line, x, y, w, h) { c.fillStyle = C.dear; c.fillRect(x, y, w, h / 2); c.fillStyle = C.cheap; c.fillRect(x, y + h / 2, w, h / 2); needle(c, x, y, w, h, a.place, line); }
  /** The arrows over the bar, both in the strip's middle, between its left edge (from) and the candles. */
  function stacked(c, { line, area, from = 0 }, y, h) {
    const u = (h / SMC_TALE.over.h) * line, mid = from ? from + (S.strip / 2) * line : area.x / 2, top = 3 * SMC_TALE.over.step + SMC_TALE.over.air; ways(c, line, mid, y, SMC_TALE.over.step * u, SMC_TALE.over.way * u);
    if (a.place !== null) range(c, line, mid - (SMC_TALE.over.bar / 2) * u, y + top * u, SMC_TALE.over.bar * u, (SMC_TALE.over.h - top) * u);
  }
  /** The bar beside the arrows, as much room left of the arrows as right of the bar; no bar (price's place not known): the arrows in the middle. */
  function beside(c, { line, area, from = 0 }, y, h) {
    const step = (h / 3) * line, w = Math.min(SMC_TALE.beside.way * line, 0.95 * step), bar = SMC_TALE.beside.bar * line, all = a.place === null ? w : w + SMC_TALE.beside.air * line + bar, x = (from + area.x - all) / 2;
    ways(c, line, x + w / 2, y, step, w); if (a.place !== null) range(c, line, x + all - bar, y, bar, h * line);
  }
}
