/*
 * The Pattern Engine's card (src/data/patternScoreFeed.js), called from src/ui/pipDraw.js: a row of its own right under the chart, over the volume engine's, one line high, in the floating window and on the page. It stands on no
 * other tile and is always there: before the first candles it says what it waits for; while the data is not live it shows the last answer, nearly without colour, with its age.
 *
 *   [ ▲ 78 BULLISH / 5/6 AGREE ]  H4 > H1 > M30 > M15 > [ M5 ▲ DOUBLE BOTTOM / ✓49,981 ✕49,836 / how far ] > M1
 *
 *  - The answer first: the side, the score (0 … 100: how good the case is, not a chance to win, so no %), and how many of the six timeframes are on that side. A conflict: both arrows, amber, and the two that do not agree.
 *  - Then the timeframes as steps, always in the same places, from the big picture down to the timing, as a chart is read. In each its sign and the pattern's code; the stronger, the brighter its ground.
 *  - M5, the one that is traded, is open: the pattern's whole name, its two prices, and a bar: its left end the price that ends the pattern, the white notch its trigger, the colour as far as price is.
 *  - One language: ▲ ▼ filled: confirmed; hollow: ready, the trigger is still to come; dotted: forming, a hint of the running candle; two bars: closed in, no side yet; a grey ✕: failed; a thin grey arrow: no pattern, only where
 *    price goes; three dots: its candles are on their way. At a price: ✓ price has closed beyond the trigger, a flag: it has not (or is back), ✕: a close beyond it ends the pattern.
 *  - Less room: the letters get smaller with the line; a narrow window has narrower steps; under STEPS.words the answer's words go, under STEPS.frames the small timeframes (and the words have room again, down to STEPS.alone).
 *    The side, the score and M5 never go.
 */
export const PATTERN_COLORS = Object.freeze({ up: '#22c58b', down: '#ff5367', warn: '#f5b83d', ink: '#eef1f7', muted: '#aab2c3', na: '#8a93a6', plate: 'rgba(255,255,255,0.06)', edge: 'rgba(255,255,255,0.16)', old: '#ffa04d' });
/** Not live: the sides nearly without colour. */
const FADED = Object.freeze({ ...PATTERN_COLORS, up: '#8fa39b', down: '#a8959a', warn: '#b3a683' });
/** The card's height in lines, and from how many lines of width on it is wide, has the answer's words, the small timeframes, and without those the words again. */
export const PATTERN_ROW = 1, STEPS = Object.freeze({ wide: 14, words: 11.5, frames: 10, alone: 7 });
const FRAMES = Object.freeze(['H4', 'H1', 'M30', 'M15', 'M5', 'M1']), KINDS = ['side', 'clash', 'calm', 'wait'], STATES = ['form', 'ready', 'done', 'fail', 'none', 'wait'], sideOf = (d) => (d === 1 || d === -1 ? d : 0), num = (x) => (Number.isFinite(x) ? x : null), str = (x) => (typeof x === 'string' ? x : '');
const price = (p) => Math.round(p).toLocaleString('en-US');

/** The feed's value as it can be drawn; what is not whole in it is told as not known, so that there is always a card. */
export function patternCardOf(x) {
  const score = num(x?.score), kind = KINDS.includes(x?.kind) && !((x.kind === 'side' || x.kind === 'clash') && (score === null || !x.focus)) ? x.kind : 'wait', F = kind === 'wait' ? null : x.focus, sub = x?.sub;
  return {
    kind, dir: kind === 'side' ? sideOf(x.dir) : 0, score: kind === 'side' || kind === 'clash' ? Math.min(100, Math.max(0, Math.round(score))) : null, word: str(x?.word) || (kind === 'wait' ? 'LOADING' : ''), sub: typeof sub === 'object' && sub ? { tf: str(sub.tf), dir: sideOf(sub.dir), code: str(sub.code) } : str(sub), rival: kind === 'clash' ? str(x.rival) : null,
    cells: FRAMES.map((tf) => { const c = x?.cells?.find?.((y) => y?.tf === tf); return { tf, code: str(c?.code), dir: sideOf(c?.dir), st: STATES.includes(c?.st) ? c.st : 'wait', q: Math.min(1, Math.max(0, num(c?.q) ?? 0)) }; }),
    focus: F ? { name: str(F.name), dir: sideOf(F.dir), st: STATES.includes(F.st) ? F.st : 'none', say: str(F.say), trig: num(F.trig), out: num(F.out), edges: Array.isArray(F.edges) && F.edges.length === 2 && F.edges.every(Number.isFinite) ? [...F.edges] : null, back: F.back === true, now: num(F.now) } : null,
    old: x?.old === null || x?.old === undefined ? null : Math.max(0, Math.floor(num(x.old) ?? 0)),
  };
}

function plate(c, T, x, y, w, h, r, fill, edge = null, lw = 2, dash = null) {
  T.roundRect(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) { T.roundRect(c, x + lw / 2, y + lw / 2, w - lw, h - lw, r); if (dash) c.setLineDash(dash); c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); if (dash) c.setLineDash([]); }
}

const stroke = (c, ...lines) => { c.beginPath(); for (const [x, y, ...rest] of lines) { c.moveTo(x, y); for (let i = 0; i < rest.length; i += 2) c.lineTo(rest[i], rest[i + 1]); } c.stroke(); };

/** A side's sign by the pattern's state, s wide, centred at (x, y). */
export function patternSign(c, x, y, s, dir, st, color) {
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = color;
  if (st === 'wait') { for (const i of [-1, 0, 1]) { c.beginPath(); c.arc(x + 0.36 * i * s, y, 0.1 * s, 0, 2 * Math.PI); c.fill(); } }
  else if (st === 'fail') { const d = 0.3 * s; c.lineWidth = 0.17 * s; stroke(c, [x - d, y - d, x + d, y + d], [x + d, y - d, x - d, y + d]); }
  else if (st === 'none') { const d = 0.36 * s, e = 0.3 * s * dir, a = Math.atan2(-2 * e, 2 * d), tip = (q) => [x + d + 0.32 * s * Math.cos(a + q), y - e + 0.32 * s * Math.sin(a + q)]; c.lineWidth = 0.13 * s; stroke(c, [x - d, y + e, x + d, y - e], [...tip(2.5), x + d, y - e, ...tip(-2.5)]); }
  else if (!dir) { const d = 0.36 * s; c.lineWidth = 0.15 * s; if (st === 'form') c.setLineDash([0.17 * s, 0.2 * s]); stroke(c, [x - d, y - 0.24 * s, x + d, y - 0.24 * s], [x - d, y + 0.24 * s, x + d, y + 0.24 * s]); if (st === 'form') c.setLineDash([]); }
  else {
    const i = st === 'done' ? 0 : 0.09 * s, h = dir * (0.4 * s - i), w = s / 2 - i; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + w, y + h); c.lineTo(x - w, y + h); c.closePath();
    if (st === 'done') c.fill(); else { c.lineWidth = 0.15 * s; if (st === 'form') { c.lineCap = 'butt'; c.setLineDash([0.17 * s, 0.13 * s]); } c.stroke(); if (st === 'form') c.setLineDash([]); }
  }
}

/** Before a price: 'hit' price has closed beyond it (a tick), 'flag' it has not, 'out' the pattern's end (a cross). */
function pin(c, kind, x, y, s, color) {
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = color; c.lineWidth = 0.16 * s;
  if (kind === 'out') { const d = 0.27 * s; stroke(c, [x - d, y - d, x + d, y + d], [x + d, y - d, x - d, y + d]); }
  else if (kind === 'hit') stroke(c, [x - 0.32 * s, y + 0.02 * s, x - 0.08 * s, y + 0.26 * s, x + 0.34 * s, y - 0.26 * s]);
  else { stroke(c, [x - 0.22 * s, y + 0.4 * s, x - 0.22 * s, y - 0.38 * s]); c.beginPath(); c.moveTo(x - 0.2 * s, y - 0.4 * s); c.lineTo(x + 0.4 * s, y - 0.18 * s); c.lineTo(x - 0.2 * s, y + 0.06 * s); c.closePath(); c.fill(); }
}

/** How old the answer is, with a clock, as bright as on a live picture. */
function age(c, T, minutes, x, y, s, w, K) {
  const was = c.globalAlpha, words = minutes < 1 ? 'NOT LIVE' : minutes < 100 ? `OLD ${minutes} MIN` : minutes < 6000 ? `OLD ${Math.floor(minutes / 60)} H` : 'VERY OLD', z = s * Math.min(1, w / (0.97 * s + T.measure(c, words, s))), r = 0.36 * z;
  c.globalAlpha = 1; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = K.old; c.lineWidth = 0.13 * z; c.beginPath(); c.arc(x + r, y, r, 0, 2 * Math.PI); c.stroke(); stroke(c, [x + r, y - 0.55 * r, x + r, y, x + 1.45 * r, y + 0.15 * r]);
  T.text(c, words, x + 0.97 * z, y, z, K.old); c.globalAlpha = was;
}

/** Words and signs in a row, all smaller when there is no room: [word, side or undefined, the word's colour]. */
function signed(c, T, items, x, y, s, w, K) {
  const need = items.reduce((q, [t, d]) => q + T.measure(c, t, s) + (d === undefined ? 0.3 : 1.12) * s, -0.35 * s), z = s * Math.min(1, w / need);
  for (const [t, d, ink = K.ink] of items) { x += T.text(c, t, x, y, z, ink); if (d === undefined) { x += 0.3 * z; continue; } patternSign(c, x + 0.42 * z, y, 0.64 * z, d, 'done', d > 0 ? K.up : K.down); x += 1.12 * z; }
}

/** The answer's box: the side, the score, two lines of words. */
function answer(c, T, m, x0, y, w, h, u, wide, K, tone) {
  const cy = y + h / 2, told = m.kind === 'side' || m.kind === 'clash'; let x = x0 + 0.16 * u;
  plate(c, T, x0, y, w, h, 0.2 * u, T.alpha(tone, m.kind === 'side' ? 0.3 : 0.14), told ? tone : K.edge, 0.035 * u, m.old === null ? null : [0.12 * u, 0.09 * u]);
  if (m.kind === 'clash') { patternSign(c, x + 0.2 * u, cy - 0.19 * u, 0.36 * u, 1, 'done', K.up); patternSign(c, x + 0.2 * u, cy + 0.19 * u, 0.36 * u, -1, 'done', K.down); x += 0.5 * u; }
  else if (m.kind === 'side') { patternSign(c, x + 0.24 * u, cy, 0.5 * u, m.dir, m.focus.st === 'ready' ? 'ready' : 'done', tone); x += 0.56 * u; }
  else { const M = m.focus; patternSign(c, x + 0.2 * u, cy, 0.42 * u, M?.dir ?? 0, M ? M.st === 'fail' ? 'none' : M.st : 'wait', M?.st === 'form' && M.dir ? (M.dir > 0 ? K.up : K.down) : K.na); x += 0.5 * u; }
  if (told) x += T.text(c, String(m.score), x, cy + 0.02 * u, (wide ? 0.7 : 0.6) * u, m.kind === 'clash' ? K.warn : K.ink) + 0.13 * u;
  const room = x0 + w - x - 0.1 * u, low = y + 0.71 * h, s = 0.29 * u; if (room < 0.8 * u) return;
  T.text(c, m.word, x, y + 0.31 * h, 0.35 * u, told ? tone : K.muted, { maxW: room });
  if (m.old !== null) age(c, T, m.old, x, low, s, room, PATTERN_COLORS);
  else if (m.kind === 'clash') { const M5 = m.cells[4].dir; signed(c, T, [['M5', M5], [m.rival, -M5]], x, low, s, room, K); }
  else if (typeof m.sub === 'object') signed(c, T, [[m.sub.tf, m.sub.dir], [m.sub.code, undefined, K.muted]], x, low, s, room, K);
  else if (m.sub) T.text(c, m.sub, x, low, s, K.muted, { maxW: room });
}

/** A step's outline: its left side bent in (but the first's), its right one out (but the last's). */
function step(c, x, y, w, h, d, first, last) { const x1 = x + w - (last ? 0 : d); c.beginPath(); c.moveTo(x, y); c.lineTo(x1, y); if (!last) c.lineTo(x + w, y + h / 2); c.lineTo(x1, y + h); c.lineTo(x, y + h); if (!first) c.lineTo(x + d, y + h / 2); c.closePath(); }

/** The two prices of M5's pattern, or those it waits for, and under them how far price is. */
function levels(c, T, F, x, y, h, w, u, K) {
  const s = 0.3 * u, tone = F.dir > 0 ? K.up : F.dir < 0 ? K.down : K.ink, pair = F.trig !== null && F.out !== null, parts = pair ? [[F.st === 'done' && !F.back ? 'hit' : 'flag', price(F.trig), tone, tone], ['out', price(F.out), K.muted, K.ink]] : F.edges ? F.edges.map((p) => ['flag', price(p), K.muted, K.ink]) : [];
  if (!parts.length) return;
  const z = s * Math.min(1, w / (parts.reduce((q, [, t]) => q + 1.31 * s + T.measure(c, t, s), -0.45 * s))), cy = y + 0.63 * h; let q = x;
  for (const [kind, t, mark, ink] of parts) { pin(c, kind, q + 0.36 * z, cy, z, mark); q += 0.86 * z; q += T.text(c, t, q, cy, z, ink) + 0.45 * z; }
  if (F.now === null) return;
  const by = y + 0.87 * h, t = 0.07 * u; plate(c, T, x, by - t / 2, w, t, t / 2, 'rgba(255,255,255,0.16)');
  if (pair) { // the notch stands at 1 of 1.7: there is room beyond the trigger
    const far = (F.dir * (F.now - F.out)) / (1.7 * Math.abs(F.trig - F.out) || 1), at = x + w / 1.7; plate(c, T, x, by - t / 2, w * Math.min(1, Math.max(0.03, far)), t, t / 2, far < 0.2 ? K.warn : tone); c.fillStyle = K.ink; c.fillRect(at - 0.35 * t, by - 1.1 * t, 0.7 * t, 2.2 * t);
  } else { const [top, foot] = F.edges; c.fillStyle = K.ink; c.beginPath(); c.arc(x + w * Math.min(1, Math.max(0, (F.now - foot) / (top - foot || 1))), by, 1.1 * t, 0, 2 * Math.PI); c.fill(); }
}

/** The card in the row r of the picture, u: a line's height. m: patternCardOf's; T: the picture's own { text, measure, roundRect, alpha }. → where its parts stand: { answer, cells: { H4: { x0, x1 }, … } }. */
export function patternCard(c, m, r, u, T) {
  const K = m.old === null ? PATTERN_COLORS : FADED, W = r.w / u, wide = W >= STEPS.wide, frames = W >= STEPS.frames, words = W >= (frames ? STEPS.words : STEPS.alone), y = r.y + 0.05 * u, h = r.h - 0.1 * u, tone = m.kind === 'clash' ? K.warn : m.kind === 'side' ? (m.dir > 0 ? K.up : K.down) : K.na, inkOf = (d) => (d > 0 ? K.up : d < 0 ? K.down : K.ink);
  const vw = Math.min(0.45 * r.w, (wide ? 3.95 : words ? 2.95 : 1.75) * u), cw = (wide ? 1.08 : 0.97) * u, d = (wide ? 0.15 : 0.12) * u, gap = 0.02 * u, small = (wide ? 0.27 : 0.25) * u, tip = (wide ? 0.24 : 0.21) * u, list = frames ? m.cells : [m.cells[4]], at = { answer: { x0: r.x, x1: r.x + vw }, cells: {} };
  answer(c, T, m, r.x, y, vw, h, u, wide, K, tone);
  let x = r.x + vw + 0.14 * u; const five = r.x + r.w - x - (list.length - 1) * (cw + gap) - 0.02 * u;
  for (const [i, C] of list.entries()) {
    const big = C.tf === 'M5', w = big ? five : cw, first = i === 0, last = i === list.length - 1, on = C.dir !== 0 && ['form', 'ready', 'done'].includes(C.st), ink = on ? inkOf(C.dir) : C.st === 'ready' || C.st === 'form' ? K.ink : K.na;
    step(c, x, y, w + (last ? 0 : d), h, d, first, last); c.fillStyle = on ? T.alpha(ink, (C.st === 'done' ? 0.16 : 0.07) + 0.16 * C.q) : K.plate; c.fill(); at.cells[C.tf] = { x0: x, x1: x + w };
    if (!big) {
      const mid = x + (first ? w : w + d) / 2, lw = T.measure(c, C.tf, small), from = mid - (lw + tip) / 2; T.text(c, C.tf, from - 0.02 * u, y + 0.3 * h, small, K.muted); patternSign(c, from + lw + 0.5 * tip + 0.05 * u, y + 0.3 * h, tip, C.dir, C.st, ink);
      if (C.code) T.text(c, C.code, mid, y + 0.69 * h, 0.32 * u, ink, { align: 'center', maxW: w - 0.12 * u });
    } else {
      const F = m.focus, x0 = x + (first ? 0 : d) + 0.12 * u; c.lineJoin = 'round'; c.lineWidth = 0.035 * u; c.strokeStyle = m.kind === 'clash' ? K.warn : on ? ink : K.edge; step(c, x, y, w + (last ? 0 : d), h, d, first, last); c.stroke();
      const x1 = x0 + T.text(c, 'M5', x0, y + h / 2, (words ? 0.46 : 0.36) * u, K.ink) + 0.54 * u; patternSign(c, x1 - 0.26 * u, y + h / 2, 0.36 * u, C.dir, C.st, ink);
      const room = x + w - x1 - (last ? 0.12 : 0.06) * u, ny = y + 0.295 * h, nw = T.text(c, F?.name ?? (m.old === null ? 'WAITS FOR CANDLES' : 'NO CANDLES YET'), x1, ny, 0.31 * u, on || C.st === 'ready' ? ink : K.muted, { maxW: room });
      if (F) { const s = 0.27 * u, sw = T.measure(c, F.say, s); if (F.say && nw + 0.2 * u + sw <= room) T.text(c, F.say, x1 + room - sw, ny, s, m.kind === 'clash' ? K.warn : K.muted); levels(c, T, F, x1, y, h, room, u, K); }
    }
    x += w + gap;
  }
  return at;
}
