/*
 * The five designs of the M1 / M15 trendline rows under the ADX line (only canvas calls). Every icon is a path, never a font's glyph.
 * One language in all five, the M5 chart's own (src/ui/trendDraw.js): a rising stroke = support, a falling one = resistance; dashes = FORMING (2 touches),
 * solid = ACTIVE (3), thick = STRONG (4 or more); dotted grey beyond a break; ◇ hollow = broken, may still fail; ◆ filled = broken for real; grey ◇ = a break that
 * failed; ◯ = back at the broken line (retest); ◉ = touching now. Red: a support broke, green: a resistance. Aqua: a trendline.
 * What only the running candle says is never drawn like what a close said: "?" behind it (A, C, D) or a white dashed line under it (B, E).
 * A number with a sign: price against the line in ATRs of that timeframe: + above it, − below it. The number at the stroke: its touches.
 * ROWS_OF[design](c, model, G): model { M1, M15 } (lib/rowFeed.js); G { x, right, y (the ADX row's middle), pitch (from row to row), s (the ADX row's letter size),
 * text(str, x, y, color) → width, width(str), colors }. Returns the box it takes { x0, x1, y0, y1 }.
 */
import { TL_COLORS } from '../../../src/ui/trendDraw.js';

const TAU = Math.PI * 2, IDS = ['M1', 'M15'];
const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const BG = TL_COLORS.ring;
const sideOf = (L) => (L.d > 0 ? TL_COLORS.bear : TL_COLORS.bull); // a break's way: a support broken is red, a resistance green
const gone = (L) => L.st === 'broken' || L.st === 'retest';
export const signed = (x) => (Math.abs(x) < 0.05 ? '0.0' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`);
const count = (n) => String(Math.min(9, n));

/** A stroke with the dark rim the ADX letters have. path(): the path; w: its width. */
function ink(c, path, w, color, s, dash = null, dots = false) {
  c.lineJoin = 'round';
  c.setLineDash([]); c.lineCap = 'round'; c.strokeStyle = BG; c.lineWidth = w + 0.2 * s; path(); c.stroke();
  c.lineCap = dash && !dots ? 'butt' : 'round'; c.setLineDash(dash ?? []); c.strokeStyle = color; c.lineWidth = w; path(); c.stroke();
  c.setLineDash([]);
}
const seg = (c, x0, y0, x1, y1) => () => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); };

const SLANT = 1.25, RISE = 0.34;
/** The line's own icon, SLANT × s wide from x: its way, and its state in dashes and width. */
function slant(c, x, y, s, L, { cut = false } = {}) {
  const x1 = x + SLANT * s, y0 = y + L.d * RISE * s, y1 = y - L.d * RISE * s, mx = x + 0.5 * SLANT * s, len = Math.hypot(x1 - x, y1 - y0);
  if (gone(L)) {
    ink(c, seg(c, x, y0, mx, y), 0.12 * s, alpha(TL_COLORS.line, 0.8), s);
    if (L.st === 'retest') ink(c, seg(c, mx, y, x1, y1), 0.13 * s, TL_COLORS.line, s, [0.2 * s, 0.12 * s]);
    else ink(c, seg(c, mx + 0.16 * s, y - (0.32 / SLANT) * L.d * RISE * s, x1, y1), 0.15 * s, TL_COLORS.dim, s, [0.001, 0.25 * s], true);
    return;
  }
  const w = { forming: 0.11, active: 0.14, strong: 0.24 }[L.st] * s;
  if (cut) { // breaking now: the stroke is parted in the middle
    const g = 0.2;
    ink(c, seg(c, x, y0, x + g * SLANT * s, y0 + g * (y1 - y0)), w, TL_COLORS.line, s); ink(c, seg(c, x1 - g * SLANT * s, y1 - g * (y1 - y0), x1, y1), w, TL_COLORS.line, s);
    return;
  }
  const d = len / 4.6;
  ink(c, seg(c, x, y0, x1, y1), w, TL_COLORS.line, s, L.st === 'forming' ? [1.1 * d, 0.65 * d] : null);
}
/** A diamond of half-height r at (x, y). */
function diamond(c, x, y, r, color, hollow, s) {
  const path = () => { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + 0.86 * r, y); c.lineTo(x, y + r); c.lineTo(x - 0.86 * r, y); c.closePath(); };
  c.setLineDash([]); c.lineJoin = 'round'; path(); c.strokeStyle = BG; c.lineWidth = (hollow ? 0.32 : 0.2) * s; c.stroke();
  path(); c.fillStyle = hollow ? BG : color; c.fill();
  if (hollow) { path(); c.strokeStyle = color; c.lineWidth = 0.115 * s; c.stroke(); }
}
function ring(c, x, y, r, color, s, { fill = null } = {}) {
  const path = () => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
  c.setLineDash([]); path(); c.strokeStyle = BG; c.lineWidth = 0.32 * s; c.stroke(); path(); c.fillStyle = BG; c.fill();
  path(); c.strokeStyle = color; c.lineWidth = 0.115 * s; c.stroke();
  if (fill) { c.beginPath(); c.arc(x, y, 0.13 * s, 0, TAU); c.fillStyle = fill; c.fill(); }
}
/** The running candle's mark at (x, y): ◉ touching, a small ◇ a little beyond, a full ◇ breaking, ◯ back at a broken line. */
function liveMark(c, x, y, s, L, big = 1) {
  if (L.live === 'touch') ring(c, x, y, 0.3 * s * big, TL_COLORS.line, s, { fill: TL_COLORS.line });
  else if (L.live === 'retest') ring(c, x, y, 0.28 * s * big, sideOf(L), s);
  else if (L.live) diamond(c, x, y, (L.live === 'break' ? 0.44 : 0.27) * s * big, sideOf(L), true, s);
}
/** A white dashed line under x0 .. x1: "the candle is still running". */
function pending(c, x0, x1, y, s, color) { ink(c, seg(c, x0, y, x1, y), 0.09 * s, color, 0.5 * s, [0.2 * s, 0.14 * s]); }
const dash = (c, x, y, s, color) => ink(c, seg(c, x, y, x + 0.5 * s, y), 0.12 * s, color, s);
/** The box the rows take, of what they drew. */
const boxOf = (G, x1, rows, up = 0.5, down = 0.55) => ({ x0: G.x, x1, y0: G.y + G.pitch - up * G.s, y1: G.y + rows * G.pitch + down * G.s });
/** The room for a label: M15's, for both. */
const labelW = (G) => G.width('M15') + 0.42 * G.s;
/** A label, and "NO DATA" when nothing is known (→ its right end), or null: go on. */
function head(c, G, id, x, y, row) {
  G.text(id, x, y, G.colors.label);
  return row ? null : x + labelW(G) + G.text('NO DATA', x + labelW(G), y, G.colors.na);
}

/** A · the ADX line's twin: two rows; per line its stroke with the touches, the distance, then the marks in the order they came; the last place is kept for the running candle. */
function A(c, model, G) {
  const { s } = G, C = G.colors; let far = G.x;
  IDS.forEach((id, i) => {
    const y = G.y + (i + 1) * G.pitch, row = model?.[id], none = head(c, G, id, G.x, y, row);
    if (none) { far = Math.max(far, none); return; }
    let x = G.x + labelW(G);
    if (!row.lines.length) { dash(c, x, y, s, C.na); far = Math.max(far, x + 0.5 * s); return; }
    row.lines.forEach((L, k) => {
      if (k) x += 0.12 * s;
      slant(c, x, y, s, L); x += (SLANT + 0.14) * s;
      x += G.text(count(L.n), x, y, gone(L) ? TL_COLORS.dim : TL_COLORS.line) + 0.3 * s;
      const w = G.width(signed(L.x)), full = G.width(Math.abs(L.x) >= 9.95 ? '+00.0' : '+0.0');
      G.text(signed(L.x), x + full - w, y, C.text); x += full + 0.22 * s;
      for (let f = 0; f < Math.min(2, L.fails); f++) { diamond(c, x + 0.3 * s, y, 0.3 * s, TL_COLORS.dim, true, s); x += 0.68 * s; }
      if (L.brk != null) { diamond(c, x + 0.36 * s, y, 0.42 * s, sideOf(L), !L.sure, s); x += 0.84 * s; }
      if (L.rt != null) { ring(c, x + 0.32 * s, y, 0.3 * s, sideOf(L), s); x += 0.76 * s; }
      if (L.live) { liveMark(c, x + 0.38 * s, y, s, L); G.text('?', x + 0.84 * s, y, C.text); }
      x += (gone(L) && (!L.sure || L.st === 'retest') ? 0.35 : 1.42) * s; // (a break not yet sure, or retested, has no mark of the running candle)
    });
    far = Math.max(far, x - 0.2 * s);
  });
  return boxOf(G, far, 2);
}

/** B · one row: M1 in the left half, M15 in the right one, each at its fixed place; the marks lie on the stroke itself, as on the M5 chart. */
/** A ring stands at the stroke's end (its room is kept from the break's being real on: the running candle may put one there). */
const retested = (L) => L.st === 'retest' || (L.st === 'broken' && L.sure);
export const B_HALF = 17;
function B(c, model, G) {
  const { s } = G, C = G.colors, y = G.y + G.pitch, half = Math.min(B_HALF * s, (G.right - G.x) / 2); let far = G.x;
  IDS.forEach((id, i) => {
    const x0 = G.x + i * half, row = model?.[id], none = head(c, G, id, x0, y, row);
    if (none) { far = none; return; }
    let x = x0 + G.width(id) + 0.45 * s;
    if (!row.lines.length) { dash(c, x, y, s, C.na); far = x + 0.5 * s; return; }
    for (const L of row.lines) {
      const from = x;
      marked(c, x, y, s, L); x += (SLANT + (retested(L) ? 0.3 : 0.12)) * s;
      x += G.text(count(L.n), x, y, gone(L) ? TL_COLORS.dim : TL_COLORS.line) + 0.26 * s;
      x += G.text(signed(L.x), x, y, C.text);
      if (L.live) pending(c, from, x, y + 0.52 * s, s, C.text);
      x += 0.42 * s;
    }
    far = x - 0.42 * s;
  });
  return boxOf(G, far, 1, 0.5, 0.62);
}
/** The stroke with its marks on it: what a close said in the middle (a break that failed: a small grey ◇ at its start), the running candle's mark over it. */
function marked(c, x, y, s, L) {
  const at = (f) => [x + f * SLANT * s, y + L.d * RISE * s * (1 - 2 * f)];
  slant(c, x, y, s, L, { cut: L.live === 'break' });
  if (L.fails) diamond(c, ...at(gone(L) ? 0.06 : 0.12), 0.24 * s, TL_COLORS.dim, true, s);
  if (L.brk != null) diamond(c, ...at(retested(L) ? 0.4 : 0.5), 0.4 * s, sideOf(L), !L.sure, s);
  if (L.rt != null) ring(c, ...at(1), 0.24 * s, sideOf(L), s);
  if (L.live) liveMark(c, ...at(L.live === 'retest' ? 1 : 0.58), s, L, L.live === 'retest' ? 0.85 : 1);
}

/** C · a tiny picture of each timeframe, two rows high: its lines at their true slope and place, price the white dot at the right; beside it the resistance's numbers over the support's. */
const PIC = Object.freeze({ w: 5.2, back: 18, step: [2.6, 5.2, 10.4] });
export const C_HALF = 16.6;
function C3(c, model, G) {
  const { s } = G, C = G.colors, half = Math.min(C_HALF * s, (G.right - G.x) / 2), y1 = G.y + G.pitch, y2 = y1 + G.pitch, top = y1 - 0.5 * s, h = y2 + 0.5 * s - top, cy = top + h / 2; let far = G.x;
  IDS.forEach((id, i) => {
    const x0 = G.x + i * half, row = model?.[id];
    G.text(id, x0, y1, C.label);
    const px = x0 + labelW(G), pw = PIC.w * s, now = px + pw - 0.75 * s, slot = (now - px) / PIC.back;
    c.save();
    c.beginPath(); c.rect(px, top, pw, h); c.fillStyle = alpha(BG, 0.8); c.fill();
    c.setLineDash(row ? [] : [0.2 * s, 0.16 * s]); c.strokeStyle = alpha(C.na, 0.55); c.lineWidth = 0.06 * s; c.stroke(); c.setLineDash([]);
    if (!row) { c.restore(); G.text('NO DATA', px + (pw - G.width('NO DATA')) / 2, cy, C.na); far = px + pw; return; }
    const most = Math.max(0, ...row.lines.map((L) => Math.abs(L.x))), span = PIC.step.find((q) => most <= q) ?? 1.05 * most, u = (0.47 * h) / span;
    c.clip();
    for (const L of [...row.lines].sort((p, q) => gone(q) - gone(p))) {
      const at = (b) => [now - (b + 1) * slot, cy + (L.x + L.k * (b + 1)) * u]; // b candles before the newest closed one (−1: now)
      if (gone(L)) {
        c.lineWidth = 0.09 * s; c.strokeStyle = alpha(TL_COLORS.line, 0.7); seg(c, ...at(L.b0), ...at(L.brk))(); c.stroke();
        c.lineWidth = 0.11 * s; c.setLineDash(L.st === 'retest' ? [0.2 * s, 0.12 * s] : [0.09 * s, 0.14 * s]); c.strokeStyle = L.st === 'retest' ? TL_COLORS.line : TL_COLORS.dim; seg(c, ...at(L.brk), ...at(-1 - 0.75 * s / slot))(); c.stroke(); c.setLineDash([]);
        diamond(c, ...at(L.brk), 0.34 * s, sideOf(L), !L.sure, 0.85 * s); if (L.rt != null) ring(c, ...at(L.rt), 0.22 * s, sideOf(L), 0.85 * s);
      } else {
        c.lineWidth = { forming: 0.1, active: 0.12, strong: 0.2 }[L.st] * s; c.setLineDash(L.st === 'forming' ? [0.32 * s, 0.2 * s] : []); c.strokeStyle = TL_COLORS.line; seg(c, ...at(L.b0), ...at(-1 - 0.75 * s / slot))(); c.stroke(); c.setLineDash([]);
        for (const b of L.at) if (b <= PIC.back) { c.beginPath(); c.arc(...at(b), 0.13 * s, 0, TAU); c.fillStyle = TL_COLORS.line; c.fill(); }
        for (const b of L.bad) if (b <= PIC.back) diamond(c, ...at(b), 0.24 * s, TL_COLORS.dim, true, 0.85 * s);
      }
      if (L.live) liveMark(c, ...at(-1), s, L);
    }
    c.beginPath(); c.arc(now, cy, (row.lines.some((L) => L.live) ? 0.1 : 0.16) * s, 0, TAU); c.fillStyle = C.text; c.fill(); c.strokeStyle = BG; c.lineWidth = 0.06 * s; c.stroke();
    c.restore();
    let end = px + pw;
    for (const [d, y] of [[-1, y1], [1, y2]]) {
      let x = px + pw + 0.3 * s;
      for (const L of row.lines.filter((q) => q.d === d)) {
        x += G.text(count(L.n), x, y, gone(L) ? TL_COLORS.dim : TL_COLORS.line) + 0.16 * s;
        x += G.text(signed(L.x), x, y, gone(L) ? C.na : C.text) + 0.06 * s;
        if (L.fails) { diamond(c, x + 0.28 * s, y, 0.27 * s, TL_COLORS.dim, true, s); x += 0.6 * s; }
        if (L.live) G.text('?', x, y, C.text);
        x += 0.62 * s; end = Math.max(end, x - 0.2 * s);
      }
    }
    if (!row.lines.length) { dash(c, px + pw + 0.35 * s, cy, s, C.na); end = px + pw + 0.9 * s; }
    far = end;
  });
  return { x0: G.x, x1: far, y0: top, y1: top + h };
}

/** D · an icon and one word a line, two rows. */
export const WORDS = Object.freeze({ forming: 'FORMING', active: 'ACTIVE', strong: 'STRONG', brk: 'BREAK', broken: 'BROKEN', retest: 'RETEST', live: Object.freeze({ touch: 'TOUCH?', pierce: 'PIERCE?', break: 'BREAK?', retest: 'RETEST?' }) });
export const wordOf = (L) => (L.live ? WORDS.live[L.live] : L.st === 'broken' && !L.sure ? WORDS.brk : WORDS[L.st]);
function D(c, model, G) {
  const { s } = G, C = G.colors; let far = G.x;
  IDS.forEach((id, i) => {
    const y = G.y + (i + 1) * G.pitch, row = model?.[id], none = head(c, G, id, G.x, y, row);
    if (none) { far = Math.max(far, none); return; }
    let x = G.x + labelW(G);
    if (!row.lines.length) { dash(c, x, y, s, C.na); far = Math.max(far, x + 0.5 * s); return; }
    // too wide for the window: first the room kept for the running candle's word goes, then the touches of a broken line, then one of two grey ◇, last every touch count (the word still says how strong)
    const items = (t) => row.lines.map((L) => {
      const own = wordOf({ ...L, live: null }), may = t ? [wordOf(L)] : [own, ...(gone(L) ? (L.st === 'broken' && L.sure ? ['RETEST?'] : []) : ['PIERCE?'])], n = (t > 1 && gone(L)) || t > 3 ? '' : count(L.n), fails = Math.min(t > 2 ? 1 : 2, L.fails);
      const icon = (SLANT + (retested(L) ? 0.4 : 0.2)) * s, word = Math.max(...may.map(G.width)) + 0.2 * s, num = n ? G.width(n) + 0.2 * s : 0, end = (t ? 0.4 : 0.6) * s;
      return { L, n, fails, icon, word, num, end, w: icon + word + num + G.width(signed(L.x)) + 0.64 * s * fails + end };
    });
    const list = [0, 1, 2, 3, 4].map(items).find((q, t) => t === 4 || x + q.reduce((w, i) => w + i.w, -0.35 * s) <= G.right);
    for (const { L, n, fails, icon, word, num, end } of list) {
      marked(c, x, y, s, { ...L, fails: 0 }); x += icon;
      G.text(wordOf(L), x, y, L.live && L.live !== 'touch' ? sideOf(L) : gone(L) ? alpha(sideOf(L), 0.9) : TL_COLORS.line); x += word; // (the widest word the running candle may put there: nothing moves when it does)
      if (n) G.text(n, x, y, C.na); x += num;
      x += G.text(signed(L.x), x, y, C.text) + 0.2 * s;
      for (let f = 0; f < fails; f++) { diamond(c, x + 0.28 * s, y, 0.3 * s, TL_COLORS.dim, true, s); x += 0.64 * s; }
      x += end - 0.2 * s;
    }
    far = Math.max(far, x - 0.35 * s);
  });
  return boxOf(G, far, 2);
}

/** E · a ribbon: price in the middle, every line where it is: left = below price, right = above it, a notch an ATR. */
const RIB = Object.freeze({ atr: 3.1, side: 3 });
function E(c, model, G) {
  const { s } = G, C = G.colors, w = RIB.side * RIB.atr * s, x0 = G.x + labelW(G) + 0.2 * s, mid = x0 + w; let far = G.x;
  IDS.forEach((id, i) => {
    const y = G.y + (i + 1) * G.pitch, row = model?.[id], none = head(c, G, id, G.x, y, row);
    if (none) { far = Math.max(far, none); return; }
    ink(c, seg(c, mid - w, y, mid + w, y), 0.07 * s, alpha(C.na, 0.6), 0.6 * s);
    for (let k = -RIB.side; k <= RIB.side; k++) if (k) ink(c, seg(c, mid + k * RIB.atr * s, y - 0.17 * s, mid + k * RIB.atr * s, y + 0.17 * s), 0.07 * s, C.na, 0.6 * s);
    // every line at its place; two in one place are moved apart, the nearer to price keeps its own
    const wide = (L) => (SLANT + (retested(L) ? 0.3 : 0.1)) * s + G.width(count(L.n)) + (Math.abs(L.x) > RIB.side ? G.width(signed(L.x)) + 0.1 * s : 0), at = [];
    for (const L of [...row.lines].sort((p, q) => Math.abs(p.x) - Math.abs(q.x))) {
      const W = wide(L), v = -Math.max(-RIB.side, Math.min(RIB.side, L.x)); let x = mid + v * RIB.atr * s - (SLANT / 2) * s;
      x = Math.min(Math.max(x, mid - w), mid + w - W + 0.6 * s);
      for (let t = 0; t < 4; t++) for (const o of at) if (x < o.x1 + 0.15 * s && x + W > o.x0 - 0.15 * s) x = v >= o.v ? o.x1 + 0.16 * s : o.x0 - W - 0.16 * s;
      at.push({ L, x0: x, x1: x + W, v });
    }
    ink(c, seg(c, mid, y - 0.5 * s, mid, y + 0.5 * s), 0.14 * s, C.text, s);
    for (const { L, x0: x, x1 } of at) {
      marked(c, x, y, s, L);
      const n = x + (SLANT + (retested(L) ? 0.3 : 0.1)) * s, nw = G.text(count(L.n), n, y, gone(L) ? TL_COLORS.dim : TL_COLORS.line);
      if (Math.abs(L.x) > RIB.side) G.text(signed(L.x), n + nw + 0.1 * s, y, C.text);
      if (L.live) pending(c, x, x1, y + 0.52 * s, s, C.text);
      far = Math.max(far, x1);
    }
    far = Math.max(far, mid + w);
  });
  return boxOf(G, far, 2, 0.5, 0.62);
}

export const ROWS_OF = Object.freeze({ A, B, C: C3, D, E });
/** Draws a design in its own canvas state. */
export function drawRows(c, design, model, G) { c.save(); c.setLineDash([]); const box = ROWS_OF[design](c, model, G); c.restore(); return box; }
