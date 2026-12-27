/*
 * The six designs of SMC Confluence, drawn on the app's own picture (tools/server.mjs says where). a: the draft's answer (lib/smcConfluence.mjs smcAt), or null: nothing is drawn.
 * SM1 a row under the chart, SM2 a tile in a corner, SM3 a strip of ten cells on the chart's foot, SM4 ten steps, SM5 all of it at the zone, SMR the recommendation: words left of the candles, the ten layers in the gap under them.
 * The % is how many of SMC's conditions agree, never a chance to win.
 */
import { fiveFront } from '/src/ui/fiveDraw.js'; import { dipFront } from '/src/ui/dipDraw.js';
export const DESIGNS = ['SM1', 'SM2', 'SM3', 'SM4', 'SM5', 'SMR'];
const C = Object.freeze({ up: '#22c58b', down: '#ff5367', text: '#eef1f7', dim: '#8a93a6', dark: '#05070b', plate: 'rgba(5,7,11,0.88)', track: 'rgba(138,147,166,0.3)', rim: 'rgba(138,147,166,0.55)' });
const M5 = 300_000, SMALL = 0.3; // (the smallest letters, in lines: the instructions' own limit)
export const SHORT = Object.freeze({ HTF: 'HTF', STRUCT: 'STR', LIQ: 'LIQ', SHIFT: 'SHF', POI: 'POI', LOC: 'LOC', TIME: 'TIM', M1: 'M1', PROOF: 'PRF', TARGET: 'TGT' });
const tone = (s) => (s > 0 ? C.up : s < 0 ? C.down : C.dim), num = (p) => Math.round(p).toLocaleString('en-US');

/* ---------- small parts ---------- */
const fade = (c, k, f) => { const was = c.globalAlpha; c.globalAlpha = was * k; f(); c.globalAlpha = was; };
function tri(c, x, y, s, side, color, rim = 0) { c.beginPath(); const d = 0.46 * s * Math.sign(side || 1); c.moveTo(x - s / 2, y + d); c.lineTo(x + s / 2, y + d); c.lineTo(x, y - d); c.closePath(); if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = C.dark; c.stroke(); } c.fillStyle = color; c.fill(); }
function cross(c, x, y, s, color, w) { c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s); for (const [k, col] of [[2.6, C.dark], [1, color]]) { c.lineWidth = k * w; c.strokeStyle = col; c.stroke(); } c.lineCap = 'butt'; }
function ring(c, x, y, s, color, w) { for (const [k, col] of [[2.4, C.dark], [1, color]]) { c.beginPath(); c.arc(x, y, s, 0, 7); c.lineWidth = k * w; c.strokeStyle = col; c.stroke(); } c.beginPath(); c.arc(x, y, 0.36 * s, 0, 7); c.fillStyle = color; c.fill(); }
/** One layer: full, its left half full, empty, or a dot: not known. */
function cell(c, x, y, w, h, state, color, { edge = Math.max(1, 0.09 * h), track = C.track } = {}) {
  if (state === 'UNKNOWN') { c.fillStyle = C.dim; for (const k of w > 3 * h ? [0.3, 0.5, 0.7] : [0.5]) { c.beginPath(); c.arc(x + k * w, y + h / 2, 0.2 * h, 0, 7); c.fill(); } return; }
  if (state !== 'PASS') { c.fillStyle = w > 3 * h ? track : C.dark; c.fillRect(x, y, w, h); if (w <= 3 * h) { c.lineWidth = edge; c.strokeStyle = state === 'PART' ? color : C.rim; c.strokeRect(x + edge / 2, y + edge / 2, w - edge, h - edge); } }
  if (state !== 'FAIL') { c.fillStyle = color; c.fillRect(x, y, state === 'PART' ? w / 2 : w, h); }
}
const row = (c, a, x, y, w, h, gap, color) => { const k = (w - gap * (a.layers.length - 1)) / a.layers.length; a.layers.forEach((l, i) => cell(c, x + i * (k + gap), y, k, h, l.state, color)); };
const lit = (a) => a.stage === 'NEW', runs = (a) => a.stage === 'RUNNING', over = (a) => ['INVALID', 'EXPIRED', 'REACHED'].includes(a.stage), waits = (a) => a.stage === 'WATCH' || a.stage === 'ARMED';
/** Six words for six states. (With SMC beside them always.) */
const wordOf = (a) => (lit(a) || runs(a) ? a.signal : over(a) ? `${a.side > 0 ? 'BUY' : 'SELL'} ${a.stage}` : waits(a) ? a.waits ?? 'WAITS' : 'NO TRADE');
const pctOf = (a) => (a.side > 0 ? a.bull : a.side < 0 ? a.bear : Math.max(a.bull ?? 0, a.bear ?? 0)), pctText = (a) => (a.bull === null ? '--' : `${pctOf(a)}%`), partsOf = (a) => `${a.passed}/${a.layers.length}`;
const hits = (r, list) => list.some((q) => q.x1 > r.x0 && q.x0 < r.x1 && q.y1 > r.y0 && q.y0 < r.y1);
/** Where the five-minute call's or DIP's plate will stand (their own code says so, drawing on nothing). */
function plateOf(c, G) {
  let at = null, frame = false; const nothing = new Proxy({}, { get: (_, k) => (k === 'strokeRect' ? (x, y, w) => { if (w > G.area.w) frame = true; } : () => {}), set: () => true }), put = { ...G, words: G.taken, measure: (_, str, size) => G.measure(c, str, size), text: () => 0, roundRect: (_, x, y, w, h) => { at ??= { x0: x, x1: x + w, y0: y, y1: y + h }; } };
  if (G.five) fiveFront(nothing, G.five, put); else if (G.dip) dipFront(nothing, G.dip, put); return at && { ...at, frame }; // (frame: the thick one they draw round the whole chart, over the gap under it)
}
/** Moved right until it lies on nothing the app has put there (the key level's label and its row, the rows of words); where there is no room at all: as it was. */
const clear = (G, r) => { for (let x = 0; r.x1 + x <= G.right; x += 0.1 * G.line) { const q = { ...r, x0: r.x0 + x, x1: r.x1 + x }; if (!hits(q, G.taken)) return q; } return r; };
const box = (G, r, plate = false) => { G.ink.box({ ...r, plate }); return r; };
/** The candle a time falls in: its middle, or null: not shown. */
const xOf = (G, t) => { const k = G.objs.findIndex((b) => t >= b.t && t < b.t + M5); return k < 0 ? null : G.midOf(k); };

/* ---------- on the chart: the zone, the sweep, where it ends ---------- */

/** The zone: a thin bracket where it begins and two faint edges, never a filled box (the app's broken ranges are). */
function poiPlan(G, a) {
  const p = a.poi; if (!p || over(a)) return null; const { py, area, right, line } = G, top = py(p.hi), bot = py(p.lo), end = area.y + area.h, x = Math.max(area.x + 0.05 * line, xOf(G, p.born - 1) ?? area.x); if (bot < area.y || top > end) return { off: bot < area.y ? 1 : -1, x: right, p };
  return { x, top: Math.max(area.y, top), bot: Math.min(end, bot), p };
}
function poiDraw(c, G, a, P, { bright = lit(a) || waits(a) } = {}) {
  if (!P) return; const { line, right, area } = G, color = tone(P.p.side); if (P.off) { const y = P.off > 0 ? area.y + 0.12 * line : area.y + area.h - 0.12 * line; fade(c, 0.8, () => tri(c, right - 0.12 * line, y, 0.16 * line, P.off, color, 0.05 * line)); return; }
  const w = Math.max(2, 0.045 * line), y0 = Math.min(P.top, (P.top + P.bot) / 2 - 0.06 * line), y1 = Math.max(P.bot, (P.top + P.bot) / 2 + 0.06 * line), arm = 0.14 * line, x = Math.min(P.x, right - 3 * arm); G.ink.rule({ x0: x, x1: right, y0, y1 });
  fade(c, bright ? 0.6 : 0.3, () => { c.fillStyle = color; for (const y of [y0, y1]) c.fillRect(x, y - 0.6, right - x, Math.max(1.4, 0.02 * line)); });
  fade(c, bright ? 1 : 0.5, () => { c.lineWidth = w; c.lineJoin = 'miter'; c.strokeStyle = color; for (const [e, s] of [[x, 1], [right - w / 2, -1]]) { c.beginPath(); c.moveTo(e + s * arm, y0); c.lineTo(e, y0); c.lineTo(e, y1); c.lineTo(e + s * arm, y1); c.stroke(); } });
}
const poiText = (a, state = true) => { const p = a.poi; return p ? `${p.tf} ${p.kind}${state ? ` ${p.state}` : ''}` : ''; };
/** A place for a line of words near the zone: over it or under it, further from the price first; clear of `keep`. */
function beside(c, G, str, size, P, keep) {
  const { measure, area, right, line } = G, w = measure(c, str, size) + 0.08 * line, h = 0.84 * size, away = P.p.side > 0 ? 1 : -1, tries = [];
  for (const s of [away, -away]) for (const x of [P.x, Math.max(area.x, P.x - w - 0.08 * line), Math.min(right - w, P.x + 2 * line), right - w]) { const y = s > 0 ? P.bot + 0.07 * line : P.top - 0.07 * line - h; tries.push({ x0: Math.min(x, right - w), x1: Math.min(x, right - w) + w, y0: y, y1: y + h }); }
  if (P.x - w - 0.1 * line > area.x) { const y = (P.top + P.bot - h) / 2; tries.push({ x0: P.x - w - 0.1 * line, x1: P.x - 0.1 * line, y0: y, y1: y + h }); }
  const ok = tries.filter((r) => r.y0 >= area.y && r.y1 <= area.y + area.h && r.x0 >= area.x && !hits(r, keep)), cover = (r) => G.list.reduce((n, b, i) => { const x = G.midOf(G.objs.length - G.list.length + i); return n + (x + G.slot / 2 > r.x0 && x - G.slot / 2 < r.x1 && G.py(b.h) < r.y1 && G.py(b.l) > r.y0 ? 1 : 0); }, 0);
  return ok.map((r, i) => [cover(r) + 0.1 * i, r]).sort((p, q) => p[0] - q[0])[0]?.[1] ?? null;
}
const words = (c, G, str, r, size, color) => G.rimmed(c, str, r.x0 + 0.04 * G.line, (r.y0 + r.y1) / 2 + 0.02 * size, size, color);
/** The sweep: a small hook at the taken price, on the candle that took it. */
function sweepPlan(G, a) { if (!a.sweep || over(a) || runs(a)) return null; const x = xOf(G, a.sweep.t); if (x === null) return null; const s = 0.13 * G.line, d = a.sweep.side, k = G.objs.find((b) => a.sweep.t >= b.t && a.sweep.t < b.t + M5), y = G.py(d > 0 ? k.l : k.h) + d * 0.14 * G.line; return y > G.area.y + G.area.h || y < G.area.y ? null : { x, y, s, d, r: { x0: x - s, x1: x + 1.6 * s, y0: Math.min(y, y - d * 1.2 * s) - 0.2 * s, y1: Math.max(y, y - d * 1.2 * s) + 1.1 * s } }; }
function sweepMark(c, G, W) {
  if (!W) return; const { x, y, s, d } = W;
  c.lineCap = 'round'; for (const [w, col] of [[0.1, C.dark], [0.04, C.text]]) { c.lineWidth = w * G.line; c.strokeStyle = col; c.beginPath(); c.arc(x, y, s, d > 0 ? 0 : Math.PI, d > 0 ? Math.PI : 2 * Math.PI); c.moveTo(x + s, y); c.lineTo(x + s, y - d * 1.1 * s); c.moveTo(x + 0.45 * s, y - d * 0.6 * s); c.lineTo(x + s, y - d * 1.15 * s); c.lineTo(x + 1.55 * s, y - d * 0.6 * s); c.stroke(); } c.lineCap = 'butt'; G.ink.rule({ x0: x - s, x1: x + 1.5 * s, y0: y - s, y1: y + s });
}
/** Where the signal is wrong and where it is to go: two thin lines from its candle on, a cross and a ring, their prices at the right end. */
function railPlan(c, G, a, keep, say = true) {
  if (!(lit(a) || runs(a))) return null; const { py, area, right, line, measure } = G, size = SMALL * line, h = 0.8 * size, end = area.y + area.h, x = Math.max(area.x, Math.min(right - 1.2 * line, (xOf(G, a.born - 1) ?? area.x) + G.slot / 2)), out = { x, at: py(a.price), list: [] };
  for (const [kind, p] of [['invalid', a.invalid], ['target', a.target]]) {
    const y = py(p), off = y < area.y ? 1 : y > end ? -1 : 0; if (!say) { out.list.push({ kind, p, y, off, r: null }); continue; } const str = num(p), w = measure(c, str, size) + 0.24 * line, far = (kind === 'target') === (a.side > 0) ? 1 : -1; let best = null; // (far: this price is over the signal's: 1, or under it)
    for (const dy of off ? [0, 1, 2, 3] : [0, -1]) for (let k = 0; k < 14 && !best; k++) { const x1 = right - 0.06 * line - k * 0.5 * line, up = (far > 0) === (dy === 0), y0 = off > 0 ? area.y + (0.06 + 0.38 * dy) * line : off < 0 ? end - h - (0.06 + 0.38 * dy) * line : up ? y - h - 0.06 * line : y + 0.06 * line, r = { x0: x1 - w, x1, y0, y1: y0 + h }; if (r.x0 < area.x) break; if (r.y0 >= area.y && r.y1 <= end && !hits(r, [...keep, ...out.list.map((q) => q.r)])) best = r; }
    out.list.push({ kind, p, y, off, str, size, r: best ?? { x0: right - w, x1: right, y0: Math.max(area.y, Math.min(end - h, y)), y1: Math.max(area.y, Math.min(end - h, y)) + h } });
  }
  return out;
}
const rects = (R) => (R?.list ?? []).map((q) => q.r).filter(Boolean);
function railDraw(c, G, a, R) {
  if (!R) return; const { line, right, area } = G, color = tone(a.side), end = area.y + area.h, soft = runs(a) ? 0.6 : 1, t = Math.max(1.5, 0.028 * line), inY = (y) => Math.max(area.y, Math.min(end, y));
  fade(c, soft, () => {
    c.lineWidth = t; c.strokeStyle = C.dim; const ys = R.list.map((q) => inY(q.y)); c.beginPath(); c.moveTo(R.x, Math.min(...ys)); c.lineTo(R.x, Math.max(...ys)); c.stroke(); G.ink.rule({ x0: R.x, x1: right, y0: Math.min(...ys), y1: Math.max(...ys) });
    for (const q of R.list) { const bad = q.kind === 'invalid', col = bad ? C.text : color; if (!q.off) { c.lineWidth = t; c.strokeStyle = col; c.setLineDash(bad ? [0.1 * line, 0.07 * line] : []); c.beginPath(); c.moveTo(R.x, q.y); c.lineTo(right, q.y); c.stroke(); c.setLineDash([]); }
      const m = q.r ? q.r.x0 + 0.1 * line : right - 0.13 * line, y = q.r ? (q.r.y0 + q.r.y1) / 2 : Math.max(area.y + 0.13 * line, Math.min(end - 0.13 * line, q.y)); if (bad) cross(c, m, y, 0.065 * line, col, 0.035 * line); else ring(c, m, y, 0.08 * line, col, 0.03 * line); if (q.r) { G.rimmed(c, q.str, q.r.x0 + 0.21 * line, y + 0.02 * q.size, q.size, col); box(G, q.r); } }
    if (R.at > area.y && R.at < end) { c.beginPath(); c.arc(R.x, R.at, 0.07 * line, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 0.03 * line; c.strokeStyle = C.dark; c.stroke(); }
  });
}

/* ---------- the signal's own plate ---------- */

/** ▲ SMC STRONG BUY 10/10. Filled: strong; dark with a rim: plain; the special mark of ten of ten: its count on white and a white frame. */
function plateSize(c, G, a, u, { count = false, flat = 1.24 } = {}) { const { measure } = G, pad = 0.26 * u, t = 0.62 * u, s = Math.max(0.72 * u, SMALL * G.line), w1 = measure(c, 'SMC', s), w2 = measure(c, wordOf(a), u), n = a.full || count ? measure(c, partsOf(a), s) + 0.3 * s : 0; return { u, pad, t, s, w1, w2, n, w: 2 * pad + t + 0.16 * u + w1 + 0.2 * u + w2 + (n ? 0.24 * u + n : 0), h: flat * u }; }
function plateDraw(c, G, a, at, Z) {
  const { u, pad, t, s, w1, w2, n } = Z, strong = /STRONG/.test(a.signal) && lit(a), color = tone(a.side), ink = strong ? C.dark : color, y = (at.y0 + at.y1) / 2, r = 0.2 * u; G.roundRect(c, at.x0, at.y0, at.x1 - at.x0, at.y1 - at.y0, r); c.fillStyle = strong ? color : C.plate; c.fill();
  const b = Math.max(1.6, (a.full ? 0.09 : 0.055) * u); c.lineWidth = b; c.strokeStyle = a.full ? C.text : color; G.roundRect(c, at.x0 + b / 2, at.y0 + b / 2, at.x1 - at.x0 - b, at.y1 - at.y0 - b, r); c.stroke();
  let x = at.x0 + pad; tri(c, x + t / 2, y, t, a.side, ink); x += t + 0.16 * u; G.text(c, 'SMC', x, y + 0.03 * u, s, strong ? C.dark : C.text); x += w1 + 0.2 * u; G.text(c, wordOf(a), x, y + 0.03 * u, u, ink); x += w2 + 0.24 * u;
  if (n) { const h = 1.1 * s; if (a.full) { G.roundRect(c, x, y - h / 2, n, h, 0.2 * s); c.fillStyle = C.text; c.fill(); } G.text(c, partsOf(a), x + n / 2, y + 0.03 * u, s, strong ? C.dark : C.text, { align: 'center' }); }
  box(G, at, true);
}

/* ---------- the designs ---------- */

/** What stands on the chart in every design but SM5: the zone, the sweep, the two prices. say: the zone's name on the chart too. */
function onChart(a, { say = true, short = false } = {}) {
  let P = null, R = null, T = null, W = null; const size = SMALL, name = poiText(a, !(short && lit(a)));
  return {
    back: (c, G) => { P = poiPlan(G, a); if (!runs(a)) poiDraw(c, G, a, P); },
    /** keep: what this design has put on the chart already. → the places taken */
    place(c, G, keep = [], { tell = true, zone = true } = {}) { const other = plateOf(c, G), all = [...G.taken, ...keep, ...(other ? [other] : [])]; W = sweepPlan(G, a); if (W) all.push(W.r); R = railPlan(c, G, a, all, tell); const more = [...all, ...rects(R)]; T = say && zone && P && !P.off && !runs(a) ? beside(c, G, name, size * G.line, P, more) : null; return [...keep, ...(W ? [W.r] : []), ...rects(R), ...(T ? [T] : [])]; },
    front(c, G) { sweepMark(c, G, W); railDraw(c, G, a, R); if (T) { words(c, G, name, T, size * G.line, tone(a.poi.side)); box(G, T); } },
  };
}

/** SM1 · Signal Line: a row of its own under the chart, like RSI's and FLOW's. */
function SM1(a) {
  const on = onChart(a); return { lines: 1, back: on.back, place: (c, G) => on.place(c, G), front: on.front, rows(c, { L, line, text, measure, roundRect }) {
    const r = L.rows[2], y0 = r.y + 0.04 * line, h = r.h - 0.08 * line, w = r.w, color = tone(a.side), strong = lit(a) && /STRONG/.test(a.signal), A = 0.365 * w, ink = strong ? C.dark : lit(a) ? color : C.dim; roundRect(c, r.x, y0, A, h, 0.14 * line); c.fillStyle = strong ? color : '#15181f'; c.fill(); if (lit(a)) { c.lineWidth = 0.035 * line; c.strokeStyle = a.full ? C.text : color; c.stroke(); }
    if (a.side && a.stage !== 'NONE') tri(c, r.x + 0.3 * line, y0 + h / 2, 0.3 * line, a.side, ink); else { c.fillStyle = C.dim; c.fillRect(r.x + 0.18 * line, y0 + h / 2 - 0.03 * line, 0.22 * line, 0.06 * line); }
    const x = r.x + 0.56 * line, m = A - 0.66 * line; text(c, wordOf(a), x, y0 + 0.32 * h, 0.42 * line, ink, { maxW: m }); text(c, `SMC ${partsOf(a)}${a.model ? ` · ${a.model}` : ''}`, x, y0 + 0.74 * h, SMALL * line, strong ? C.dark : C.text, { maxW: m });
    const bx = r.x + A + 0.16 * line, bw = 0.2 * w; for (const [i, s, v] of [[0, 1, a.bull], [1, -1, a.bear]]) { const cx = bx + (i * bw) / 2, big = 0.36 * line, was = s === a.side ? 1 : 0.55; fade(c, was, () => { tri(c, cx + 0.12 * line, y0 + 0.36 * h, 0.2 * line, s, tone(s)); text(c, v ?? '--', cx + 0.28 * line, y0 + 0.38 * h, big, tone(s)); text(c, '%', cx + 0.3 * line + measure(c, String(v ?? '--'), big), y0 + 0.4 * h, SMALL * line, tone(s)); }); }
    const full = bw - 0.1 * line; c.fillStyle = C.down; c.fillRect(bx, y0 + 0.74 * h, full, 0.07 * line); c.fillStyle = C.up; c.fillRect(bx, y0 + 0.74 * h, (full * (a.bull ?? 50)) / 100, 0.07 * line);
    const cx = bx + bw + 0.1 * line, cw = r.x + w - cx, k = cw / 10; a.layers.forEach((l, i) => { const q = k - 0.08 * line, xx = cx + i * k; cell(c, xx, y0 + 0.12 * h, q, 0.34 * h, l.state, color, {}); if (measure(c, 'STR', SMALL * line) < q) text(c, SHORT[l.name], xx + q / 2, y0 + 0.74 * h, SMALL * line, l.state === 'PASS' ? C.text : C.dim, { align: 'center' }); });
  } };
}

/** SM2 · Corner Tile: at the chart's lower left. */
function SM2(a) {
  const on = onChart(a, { say: false }); let at = null, Z = null; const line2 = () => (a.poi && !over(a) ? poiText(a) : '');
  const lay = (c, G) => { const u = SMALL * G.line, big = 0.4 * G.line, { measure } = G, h1 = lit(a) ? 1.2 * big : 1.24 * u, head = lit(a) ? 1.1 * big + measure(c, `SMC ${wordOf(a)}`, big) : measure(c, `SMC ${partsOf(a)}`, u) + 0.9 * u + measure(c, pctText(a), u), foot = lit(a) ? measure(c, `${partsOf(a)}  ▲${a.bull}%  ▼${a.bear}%`, u) : waits(a) || over(a) ? measure(c, wordOf(a), u) : 0; Z = { u, big, h1, w: Math.max(head, foot, line2() ? measure(c, line2(), u) : 0) + 0.7 * u, h: h1 + (foot ? 1.2 * u : 0) + (line2() ? 1.2 * u : 0) + 0.62 * u }; const y1 = G.area.y + G.area.h - 0.04 * G.line; return clear(G, { x0: G.area.x, x1: G.area.x + Z.w, y0: y1 - Z.h, y1 }); };
  return { back: on.back, place: (c, G) => { at = lay(c, G); return on.place(c, G, [at]); }, front(c, G) {
    on.front(c, G); const { u, big, h1, w } = Z, color = tone(a.side), strong = lit(a) && /STRONG/.test(a.signal), x = at.x0 + 0.35 * u; G.roundRect(c, at.x0, at.y0, w, at.y1 - at.y0, 0.3 * u); c.fillStyle = C.plate; c.fill(); c.lineWidth = Math.max(1.5, 0.07 * u); c.strokeStyle = lit(a) ? (a.full ? C.text : color) : 'rgba(138,147,166,0.45)'; c.stroke(); box(G, at, true);
    let y = at.y0 + 0.14 * u + h1 / 2; if (lit(a)) { if (strong) { G.roundRect(c, at.x0, at.y0, w, h1 + 0.2 * u, 0.3 * u); c.fillStyle = color; c.fill(); } tri(c, x + 0.4 * big, y, 0.7 * big, a.side, strong ? C.dark : color); G.text(c, `SMC ${wordOf(a)}`, x + 0.95 * big, y, big, strong ? C.dark : color); }
    else fade(c, a.stage === 'NONE' ? 0.75 : 1, () => { G.text(c, `SMC ${partsOf(a)}`, x, y, u, C.text); const q = x + G.measure(c, `SMC ${partsOf(a)}`, u) + 0.75 * u; tri(c, q, y, 0.6 * u, a.side, color); G.text(c, pctText(a), q + 0.45 * u, y, u, color); });
    y += h1 / 2 + 0.6 * u; if (lit(a)) { let q = x; G.text(c, partsOf(a), q, y, u, C.text); q += G.measure(c, partsOf(a), u) + 0.8 * u; for (const [s, v] of [[1, a.bull], [-1, a.bear]]) { tri(c, q, y, 0.55 * u, s, tone(s)); G.text(c, `${v}%`, q + 0.42 * u, y, u, tone(s)); q += G.measure(c, `${v}%`, u) + 1.1 * u; } y += 1.2 * u; } else if (waits(a) || over(a)) { G.text(c, wordOf(a), x, y, u, waits(a) ? color : C.dim); y += 1.2 * u; }
    if (line2()) { G.text(c, line2(), x, y, u, C.text); }
    row(c, a, x, at.y1 - 0.42 * u, w - 0.7 * u, 0.26 * u, 0.12 * u, a.stage === 'NONE' || over(a) ? C.dim : color);
  } };
}

/** SM3 · Layer Strip: ten cells with their names along the chart's foot, a % at each end. */
function SM3(a) {
  const on = onChart(a); let at = null, up = null, Z = null; return { back: on.back, place(c, G) { const h = 0.36 * G.line, y1 = G.area.y + G.area.h; at = { x0: G.area.x, x1: G.right, y0: y1 - h, y1 }; up = null; if (a.stage !== 'NONE') { Z = lit(a) ? plateSize(c, G, a, 0.42 * G.line, { count: true }) : { u: SMALL * G.line, w: G.measure(c, `SMC ${wordOf(a)}`, SMALL * G.line) + 0.2 * G.line, h: 0.34 * G.line }; up = clear(G, { x0: at.x0, x1: at.x0 + Z.w, y0: at.y0 - Z.h - 0.05 * G.line, y1: at.y0 - 0.05 * G.line }); } return on.place(c, G, up ? [at, up] : [at]); }, front(c, G) {
    on.front(c, G); const { line, measure, text } = G, u = SMALL * line, color = tone(a.side), soft = a.stage === 'NONE' || over(a) || runs(a), y = (at.y0 + at.y1) / 2, end = 0.24 * line + measure(c, '88%', u); c.fillStyle = C.plate; c.fillRect(at.x0, at.y0, at.x1 - at.x0, at.y1 - at.y0); box(G, at, true);
    fade(c, soft ? 0.6 : 1, () => { for (const [s, x, v] of [[1, at.x0, a.bull], [-1, at.x1 - end, a.bear]]) { tri(c, x + 0.12 * line, y, 0.18 * line, s, tone(s)); text(c, `${v ?? '--'}%`, x + 0.24 * line, y, u, tone(s)); }
      const x0 = at.x0 + end + 0.08 * line, w = at.x1 - end - 0.08 * line - x0, k = w / 10, g = 0.05 * line; a.layers.forEach((l, i) => { const x = x0 + i * k, q = k - g, h = 0.3 * line; if (l.state === 'UNKNOWN') cell(c, x, y - h / 2, q, h, l.state, color); else { c.fillStyle = 'rgba(138,147,166,0.16)'; c.fillRect(x, y - h / 2, q, h); if (l.state !== 'FAIL') { c.fillStyle = color; c.fillRect(x, y - h / 2, l.state === 'PART' ? q / 2 : q, h); } }
        const full = measure(c, l.name, u) <= q - 0.04 * line, str = full ? l.name : SHORT[l.name]; (l.state === 'PART' ? G.rimmed : text)(c, str, x + q / 2, y + 0.02 * u, u, l.state === 'PASS' ? C.dark : l.state === 'PART' ? C.text : C.dim, { align: 'center', maxW: q }); }); });
    if (up) { if (lit(a)) plateDraw(c, G, a, up, Z); else { G.rimmed(c, `SMC ${wordOf(a)}`, up.x0 + 0.06 * line, (up.y0 + up.y1) / 2, u, over(a) ? C.dim : color); box(G, up); } }
  } };
}

/** SM4 · Layer Ladder: ten steps up for a buy, down for a sell; a full layer fills its step. */
function SM4(a) {
  const on = onChart(a); let at = null, up = null, Z = null; return { back: on.back, place(c, G) { const { line, area } = G, k = lit(a) || waits(a) ? 1 : 0.72, w = 3.5 * line * k, h = 1.16 * line * k, y1 = area.y + area.h - 0.04 * line; at = { ...clear(G, { x0: area.x, x1: area.x + Math.max(w, a.stage === 'NONE' ? 2.6 * line : 0), y0: y1 - h - (a.stage === 'NONE' ? 0.3 : 0.4) * line, y1 }), y0: y1 - h, k }; at.x1 = at.x0 + w; up = null; if (a.stage !== 'NONE') { Z = lit(a) ? plateSize(c, G, a, 0.42 * line) : { w: G.measure(c, `SMC ${wordOf(a)}`, SMALL * line) + 0.12 * line, h: 0.34 * line }; up = { x0: at.x0, x1: at.x0 + Z.w, y0: at.y0 - Z.h - 0.06 * line, y1: at.y0 - 0.06 * line }; } return on.place(c, G, up ? [at, up] : [at]); }, front(c, G) {
    on.front(c, G); const { line, rimmed, measure } = G, u = SMALL * line, color = tone(a.side), n = a.layers.length, step = (at.x1 - at.x0) / n, H = at.y1 - at.y0, soft = a.stage === 'NONE' || over(a) || runs(a), rise = a.side >= 0; box(G, at);
    fade(c, soft ? 0.55 : 1, () => a.layers.forEach((l, i) => { const f = ((rise ? i : n - 1 - i) + 1.6) / (n + 0.6), h = H * f, x = at.x0 + i * step, w = 0.86 * step, y = at.y1 - h, e = Math.max(1.4, 0.025 * line); c.fillStyle = C.dark; c.fillRect(x, y, w, h); if (l.state === 'UNKNOWN') { c.fillStyle = C.dim; c.beginPath(); c.arc(x + w / 2, y + 0.1 * line, 0.04 * line, 0, 7); c.fill(); return; } if (l.state !== 'FAIL') { c.fillStyle = color; const q = l.state === 'PART' ? h / 2 : h; c.fillRect(x, at.y1 - q, w, q); } if (l.state !== 'PASS') { c.lineWidth = e; c.strokeStyle = l.state === 'PART' ? color : C.rim; c.strokeRect(x + e / 2, y + e / 2, w - e, h - e); } }));
    const left = rise, x = left ? at.x0 + 0.04 * line : at.x1 - 0.04 * line, o = { align: left ? 'left' : 'right' }; if (at.k === 1) { rimmed(c, partsOf(a), x, at.y0 + 0.17 * line, 0.38 * line, C.text, o); rimmed(c, pctText(a), x, at.y0 + 0.52 * line, u, color, o); } else fade(c, 0.85, () => rimmed(c, `SMC ${partsOf(a)} ${pctText(a)}`, at.x0 + 0.04 * line, at.y0 - 0.14 * line, u, C.text));
    if (up && lit(a)) plateDraw(c, G, a, up, Z); else if (up) { const yy = (up.y0 + up.y1) / 2 - (at.k === 1 ? 0 : 0.3 * line); rimmed(c, `SMC ${wordOf(a)}`, up.x0 + 0.04 * line, yy, u, over(a) ? C.dim : color); box(G, up); }
  } };
}

/** SM5 · Zone First: all of it written at the zone; without a zone, at the price line's left end. */
function SM5(a) {
  let P = null, at = null, R = null, W = null; const rows = () => (lit(a) ? [[wordOf(a), 0.42], [`SMC ${partsOf(a)} · ${pctText(a)}`, SMALL], [poiText(a), SMALL]] : a.poi && !over(a) ? [[`SMC ${partsOf(a)} · ${pctText(a)}`, SMALL], ...(waits(a) ? [[wordOf(a), SMALL]] : []), [poiText(a), SMALL]] : [[`SMC ${partsOf(a)} · ${pctText(a)}`, SMALL], ...(a.stage !== 'NONE' ? [[wordOf(a), SMALL]] : [])]);
  return { back(c, G) { P = poiPlan(G, a); poiDraw(c, G, a, P); }, place(c, G) {
    const { line, area, right } = G, w = Math.max(...rows().map(([s, z]) => G.measure(c, s, z * line))) + 0.5 * line, h = rows().reduce((n, [, z]) => n + 1.12 * z * line, 0) + 0.3 * line, y = P && !P.off ? (P.top + P.bot) / 2 : G.py(G.price), end = area.y + area.h, other = plateOf(c, G), keep = [...G.taken, ...(other ? [other] : [])], tries = [];
    const base = P && !P.off ? P.x : right - 3 * line; for (const dx of [-w - 0.1 * line, 0.2 * line, -w - 1.5 * line, 1.5 * line, -w - 3 * line, -w - 5 * line]) for (const dy of [-h / 2, 0.12 * line, -h - 0.12 * line]) { const x0 = Math.min(right - w, Math.max(area.x, base + dx)), y0 = Math.min(end - h, Math.max(area.y, y + dy)); tries.push({ x0, x1: x0 + w, y0, y1: y0 + h }); }
    const cover = (r) => G.list.reduce((n, b, i) => { const x = G.midOf(G.objs.length - G.list.length + i); return n + (x + G.slot / 2 > r.x0 && x - G.slot / 2 < r.x1 && G.py(b.h) < r.y1 && G.py(b.l) > r.y0 ? 1 : 0); }, 0); at = tries.map((r, i) => [cover(r) + (hits(r, keep) ? 40 : 0) + 0.05 * i, r]).sort((p, q) => p[0] - q[0])[0][1]; W = sweepPlan(G, a); R = railPlan(c, G, a, [...keep, at, ...(W ? [W.r] : [])]); return [at, ...(W ? [W.r] : []), ...rects(R)];
  }, front(c, G) {
    const { line } = G, color = tone(a.side), strong = lit(a) && /STRONG/.test(a.signal), w = at.x1 - at.x0; sweepMark(c, G, W); railDraw(c, G, a, R); fade(c, runs(a) || over(a) || a.stage === 'NONE' ? 0.7 : 1, () => { G.roundRect(c, at.x0, at.y0, w, at.y1 - at.y0, 0.1 * line); c.fillStyle = C.plate; c.fill(); c.lineWidth = Math.max(1.5, 0.028 * line); c.strokeStyle = lit(a) ? (a.full ? C.text : color) : waits(a) ? color : C.rim; c.stroke();
      let y = at.y0 + 0.06 * line; rows().forEach(([s, z], i) => { const h = 1.12 * z * line, yy = y + h / 2; if (i === 0 && strong) { G.roundRect(c, at.x0, at.y0, w, h + 0.06 * line, 0.1 * line); c.fillStyle = color; c.fill(); } const ink = i === 0 && strong ? C.dark : i === 0 && lit(a) ? color : i === 0 ? C.text : i === rows().length - 1 && a.poi ? C.dim : waits(a) ? color : C.text; if (i === 0) tri(c, at.x0 + 0.24 * line, yy, 0.6 * z * line, a.side, i === 0 && strong ? C.dark : color); G.text(c, s, at.x0 + (i === 0 ? 0.42 : 0.12) * line, yy, z * line, ink); y += h; }); row(c, a, at.x0 + 0.1 * line, at.y1 - 0.17 * line, w - 0.2 * line, 0.1 * line, 0.03 * line, over(a) || a.stage === 'NONE' ? C.dim : color); }); box(G, at, true);
  } };
}

/**
 * SMR · the recommendation. Its words stand left of the candles, under the Footprint's column; its ten layers in the gap under the candles, always in the same order: both outside the chart's box.
 * On the chart only what belongs to a price: the zone's bracket, the sweep's hook, the two prices; and for 30 minutes a new signal's plate.
 */
function SMR(a) {
  const on = onChart(a, { short: true }); let at = null, Z = null, aside = null, frame = false, told = false, list = null;
  const gapOf = (G) => { const y0 = G.area.y + G.area.h, h = Math.round(0.2 * G.line); return { y0, h, mid: y0 + h / 2 }; };
  /** Left of the candles, down at the end; null: an event's tile is there and leaves no room. */
  const room = (G) => { const bottom = G.area.y + G.area.h + 0.08 * G.line, from = G.eventAt?.tile ? G.eventAt.y1 + 0.05 * G.line : G.footEnd + G.under * G.line, need = 3 * 0.32 * G.line; return bottom - from >= need && G.area.x > 0.8 * G.line ? { y: bottom - need, free: bottom - from } : null; };
  /** The ten layers with their names from x on: whole names, short ones, or only those of the layers that are not full; null: no room. */
  const names = (c, G, x, end, kinds) => { const { line, measure } = G, u = SMALL * line, m = 0.15 * line, g = 0.045 * line; for (const f of kinds.map((q) => [(l) => l.name, (l) => SHORT[l.name], (l) => (l.state === 'PASS' ? '' : l.name)][q])) { const w = a.layers.map((l) => m + (f(l) ? g + measure(c, f(l), u) : 0)), left = end - x - w.reduce((p, q) => p + q, 0); if (left >= 9 * 0.065 * line) return { w, m, g, u, f, x, space: Math.min(left / 9, 0.6 * line) }; } return null; };
  const prices = (c, G) => [a.invalid, a.target].reduce((n, p) => n + 0.2 * G.line + G.measure(c, num(p), SMALL * G.line), 0.12 * G.line), foot = (G) => G.right - G.area.x, shares = (c, G) => 2 * 0.42 * G.line + G.measure(c, `${a.bull}%${a.bear}%`, SMALL * G.line);
  return { back: on.back, place(c, G) {
    const { line, area, right } = G, gap = gapOf(G); at = null; list = null; told = false; aside = room(G); frame = Boolean(plateOf(c, G)?.frame);
    if (lit(a)) {
      Z = plateSize(c, G, a, (frame ? 0.38 : 0.42) * line, { flat: 1.1, count: !aside }); const lead = aside || frame ? 0 : shares(c, G); const from = (y1) => clear(G, { x0: area.x, x1: area.x + Z.w, y0: y1 - Z.h, y1 }), low = from(gap.y0 + gap.h - 0.02 * line), tail = right - prices(c, G) - 0.14 * line, wide = area.w > 1.6 * area.h;
      if (!frame && wide && (list = names(c, G, low.x1 + 0.14 * line + lead, tail, [1, 2]))) { at = low; told = true; } // (a wide window: all of it in the gap, the plate half in it)
      else { at = from(gap.y0 + (frame ? 0.05 : -0.05) * line); if (!frame) list = names(c, G, area.x + lead, right, [0, 1, 2]); }
      if (list) list.lead = lead; // (a narrow one: the plate over the gap, the names all along it)
    } else if (runs(a)) told = !frame;
    return on.place(c, G, at ? [at] : [], { tell: !told, zone: !(frame && lit(a)) }); // (one minute of theirs: the zone's bracket stays, its words come after it)
  }, front(c, G) {
    on.front(c, G); const { line, area, right, text, measure } = G, gap = gapOf(G), color = tone(a.side), u = SMALL * line, soft = a.stage === 'NONE' || over(a) ? 0.55 : runs(a) ? 0.65 : 1, tint = over(a) ? C.dim : color, y = frame ? gap.y0 - 0.16 * line : gap.mid; let x = area.x; if (at) plateDraw(c, G, a, at, Z);
    const say = (str, col, k = 1) => { fade(c, k, () => G.rimmed(c, str, x, y + 0.02 * u, u, col)); const w = measure(c, str, u); box(G, { x0: x, x1: x + w, y0: y - 0.37 * u, y1: y + 0.37 * u }); x += w + 0.18 * line; };
    const sums = (k) => { for (const [bad, p] of [[true, a.invalid], [false, a.target]]) { fade(c, k, () => (bad ? cross(c, x + 0.08 * line, y, 0.065 * line, C.text, 0.035 * line) : ring(c, x + 0.08 * line, y, 0.08 * line, color, 0.03 * line))); x += 0.2 * line; say(num(p), bad ? C.text : color, k); x -= 0.06 * line; } };
    if (!aside && !lit(a)) say(`SMC ${partsOf(a)} ${pctText(a)}`, C.text, 0.85); // (an event's tile stands in the strip: here instead)
    if (!lit(a) && a.stage !== 'NONE') { if (over(a)) cross(c, x + 0.1 * line, y, 0.07 * line, C.dim, 0.035 * line); else fade(c, soft, () => tri(c, x + 0.11 * line, y, 0.2 * line, a.side, color)); x += 0.26 * line; say(runs(a) || over(a) ? `SMC ${wordOf(a)}` : wordOf(a), over(a) ? C.dim : runs(a) ? color : C.text, runs(a) ? 0.75 : 1); if (runs(a) && told) { sums(0.8); x += 0.06 * line; } }
    if (list?.lead) { x = list.x - list.lead; for (const [s, v] of [[1, a.bull], [-1, a.bear]]) { tri(c, x + 0.07 * line, y, 0.14 * line, s, tone(s)); x += 0.17 * line; say(`${v}%`, tone(s)); } }
    if (list) { x = list.x; a.layers.forEach((l, i) => { cell(c, x, gap.mid - list.m / 2, list.m, list.m, l.state, color, { edge: 0.025 * line }); text(c, list.f(l), x + list.m + list.g, gap.mid + 0.02 * u, u, l.state === 'PASS' ? C.text : C.dim); x += list.w[i] + list.space; }); if (told) { x = right - prices(c, G) + 0.06 * line; sums(1); } }
    else fade(c, soft, () => (frame ? row(c, a, area.x, gap.y0 + 0.01 * line, foot(G), 0.05 * line, 0.07 * line, tint) : row(c, a, x, gap.mid - 0.045 * line, right - x, 0.09 * line, 0.07 * line, tint))); // (inside their frame while DIP or the five-minute call has one: a minute or so)
    G.ink.rule({ x0: area.x, x1: right, y0: gap.y0, y1: gap.y0 + gap.h });
  }, strip(c, G) {
    if (!aside) return; const { line, text, measure, roundRect } = G, u = SMALL * line, mid = 0.43 * line, wide = 0.82 * line, h = 0.32 * line, color = tone(a.side), calm = a.stage === 'NONE' || over(a) ? 0.7 : 1, line1 = (i) => aside.y + (i + 0.5) * h;
    const share = (i, side, str, col) => { const t = 0.12 * line, w = measure(c, str, u), x = Math.max(0.01 * line, mid - (t + 0.02 * line + w) / 2); if (side) tri(c, x + t / 2, line1(i), t, side, col); else { c.fillStyle = C.dim; c.fillRect(x, line1(i) - 0.015 * line, t, 0.03 * line); } text(c, str, x + t + 0.02 * line, line1(i), u, col); };
    if (lit(a)) fade(c, 0.75, () => share(0, -a.side, `${a.side > 0 ? a.bear : a.bull}%`, tone(-a.side))); else text(c, 'SMC', mid, line1(0), u, C.dim, { align: 'center', maxW: wide }); // (a new signal: both sides' %, the plate beside it says SMC)
    const n = partsOf(a), full = a.full && (lit(a) || runs(a)); if (full) { roundRect(c, 0.01 * line, line1(1) - 0.15 * line, 0.84 * line, 0.3 * line, 0.06 * line); c.fillStyle = C.text; c.fill(); }
    if (aside.free > 4.2 * line && !over(a) && a.stage !== 'NONE') { // (the narrow window and the page have the room: which way each timeframe goes, and where price stands in its range)
      let y = aside.y - 2.55 * line; for (const f of ['M1', 'M5', 'M15']) { text(c, f, 0.04 * line, y, u, C.dim); const d = a.tf[f]; if (d) tri(c, 0.755 * line, y, 0.16 * line, d, tone(d)); else { c.fillStyle = C.dim; c.fillRect(0.68 * line, y - 0.015 * line, 0.15 * line, 0.03 * line); } y += 0.31 * line; }
      if (Number.isFinite(a.place)) { const top = y + 0.02 * line, H = 1.1 * line, x = 0.56 * line, yy = top + H * (1 - Math.max(0, Math.min(1, a.place))); c.fillStyle = 'rgba(255,83,103,0.55)'; c.fillRect(x, top, 0.05 * line, H / 2); c.fillStyle = 'rgba(34,197,139,0.55)'; c.fillRect(x, top + H / 2, 0.05 * line, H / 2); text(c, 'P', 0.24 * line, top + 0.14 * line, u, C.dim, { align: 'center' }); text(c, 'D', 0.24 * line, top + H - 0.14 * line, u, C.dim, { align: 'center' }); c.beginPath(); c.arc(x + 0.025 * line, yy, 0.09 * line, 0, 7); c.fillStyle = C.text; c.fill(); c.lineWidth = 0.03 * line; c.strokeStyle = C.dark; c.stroke(); }
    }
    fade(c, calm, () => { text(c, n, mid, line1(1), u, full ? C.dark : C.text, { align: 'center', maxW: wide }); share(2, a.side, pctText(a), color); });
  } };
}
const MAKE = { SM1, SM2, SM3, SM4, SM5, SMR };
export const design = (name, a) => (name && a && MAKE[name] ? MAKE[name](a) : null);
