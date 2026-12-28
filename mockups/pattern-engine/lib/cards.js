/*
 * Three designs of the Pattern Engine's card, one line each: draw(c, r, u, kit, m). r: its box; u: a line of the picture; kit: the app's own { text, measure, roundRect, alpha, mark }; m: sample.js.
 *  A  the cascade: H4 → M1 in a fixed order, M5 open (its pattern's name and prices in it).
 *  B  the tug of war: the timeframes stand on the side they pull to, the score where the two sides meet.
 *  C  the price rail: where price is between the pattern's end and its trigger, the timeframes as a small table.
 * One language in all: ▲ ▼ the side; filled: confirmed; hollow: ready; dotted: forming; ✕: failed; a thin arrow and grey letters: no pattern, only what the market does.
 */
import { TFS, WEIGHT } from './sample.js';
const K = { up: '#22c58b', down: '#ff5367', warn: '#f5b83d', ink: '#eef1f7', muted: '#aab2c3', na: '#8a93a6', white: '#ffffff', plate: 'rgba(255,255,255,0.06)', edge: 'rgba(255,255,255,0.16)' };
const OLD = { up: '#8fa39b', down: '#a8959a', warn: '#b3a683' }; // (not live: the sides nearly without colour)
const price = (p) => Math.round(p).toLocaleString('en-US');
const inks = (m) => { const P = m.old ? { ...K, ...OLD } : K; return { ...P, side: (d) => (d > 0 ? P.up : d < 0 ? P.down : P.na) }; };
const main = (m, P) => (m.kind === 'clash' ? P.warn : m.kind === 'side' ? P.side(m.dir) : P.na);

function box(c, kit, x, y, w, h, r, fill, edge = null, lw = 2, dash = null) {
  kit.roundRect(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) { kit.roundRect(c, x + lw / 2, y + lw / 2, w - lw, h - lw, r); c.setLineDash(dash ?? []); c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); c.setLineDash([]); }
}
/** A side's sign, s wide, centred at (x, y), by the pattern's state. */
function sign(c, x, y, s, dir, st, color) {
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = color; const h = 0.8 * s;
  if (st === 'fail') { const d = 0.3 * s; c.lineWidth = 0.17 * s; c.beginPath(); c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); c.stroke(); }
  else if (st === 'wait') for (const i of [-1, 0, 1]) { c.beginPath(); c.arc(x + 0.36 * i * s, y, 0.1 * s, 0, 7); c.fill(); }
  else if (st === 'none') { const d = 0.36 * s, e = 0.3 * s * dir; c.lineWidth = 0.13 * s; c.beginPath(); c.moveTo(x - d, y + e); c.lineTo(x + d, y - e); const a = Math.atan2(-2 * e, 2 * d); for (const q of [2.5, -2.5]) { c.moveTo(x + d, y - e); c.lineTo(x + d + 0.32 * s * Math.cos(a + q), y - e + 0.32 * s * Math.sin(a + q)); } c.stroke(); }
  else if (!dir) { const d = 0.36 * s; c.lineWidth = 0.15 * s; c.beginPath(); c.moveTo(x - d, y - 0.24 * s); c.lineTo(x + d, y - 0.24 * s); c.moveTo(x - d, y + 0.24 * s); c.lineTo(x + d, y + 0.24 * s); c.stroke(); } // (two bars: closed in, no side yet)
  else {
    const i = st === 'done' ? 0 : 0.09 * s; c.beginPath(); c.moveTo(x, y - dir * (h / 2 - i)); c.lineTo(x + s / 2 - i, y + dir * (h / 2 - i)); c.lineTo(x - s / 2 + i, y + dir * (h / 2 - i)); c.closePath();
    if (st === 'done') c.fill(); else { c.lineWidth = 0.15 * s; if (st === 'form') { c.lineCap = 'butt'; c.setLineDash([0.17 * s, 0.13 * s]); } c.stroke(); c.setLineDash([]); }
  }
  c.restore();
}
/** Price has gone through (a tick), or it has not (a small flag at the trigger); the pattern's end (a cross). */
function pin(c, kind, x, y, s, color) {
  c.save(); c.strokeStyle = c.fillStyle = color; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 0.16 * s; c.beginPath();
  if (kind === 'out') { const d = 0.27 * s; c.moveTo(x - d, y - d); c.lineTo(x + d, y + d); c.moveTo(x + d, y - d); c.lineTo(x - d, y + d); c.stroke(); }
  else if (kind === 'hit') { c.moveTo(x - 0.32 * s, y + 0.02 * s); c.lineTo(x - 0.08 * s, y + 0.26 * s); c.lineTo(x + 0.34 * s, y - 0.26 * s); c.stroke(); }
  else { c.moveTo(x - 0.22 * s, y + 0.4 * s); c.lineTo(x - 0.22 * s, y - 0.38 * s); c.stroke(); c.beginPath(); c.moveTo(x - 0.2 * s, y - 0.4 * s); c.lineTo(x + 0.4 * s, y - 0.18 * s); c.lineTo(x - 0.2 * s, y + 0.06 * s); c.closePath(); c.fill(); }
  c.restore();
}
/** "OLD 3 MIN" with a clock: at full brightness on the dimmed card, in the box (x, y, w). */
function oldTag(c, kit, x, cy, s, minutes, maxW) {
  const was = c.globalAlpha; c.globalAlpha = 1; const r = 0.36 * s; c.strokeStyle = '#ffa04d'; c.lineWidth = 0.13 * s; c.lineCap = 'round'; c.beginPath(); c.arc(x + r, cy, r, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x + r, cy - 0.55 * r); c.lineTo(x + r, cy); c.lineTo(x + 1.45 * r, cy + 0.15 * r); c.stroke();
  kit.text(c, `OLD ${minutes} MIN`, x + 2 * r + 0.25 * s, cy, s, '#ffa04d', { maxW: maxW - 2 * r - 0.25 * s }); c.globalAlpha = was;
}
/** The two prices of the pattern, or the edges to watch, from x on, w wide. */
function levels(c, kit, F, x, cy, s, w, P) {
  const parts = F.st === 'none' ? [['flag', price(F.hi), P.muted], ['flag', price(F.lo), P.muted]] : F.trig ? [[F.st === 'done' ? 'hit' : 'flag', price(F.trig), P.side(F.dir)], ['out', price(F.out), P.muted]] : [];
  const k = Math.min(1, w / (parts.reduce((a, [, t]) => a + 0.95 * s + kit.measure(c, t, s), 0) + 0.45 * s || 1)), z = s * k;
  for (const [i, t, ink] of parts) { pin(c, i, x + 0.36 * z, cy, z, ink); x += 0.86 * z; x += kit.text(c, t, x, cy, z, ink === P.muted ? P.ink : ink) + 0.45 * z; }
}
/** "M5 ▲ M30 ▼": the two that do not agree. */
function against(c, kit, x, cy, s, w, P, words = [['M5', 1], ['M30', -1]]) {
  const need = words.reduce((a, [t]) => a + kit.measure(c, t, s) + 1.12 * s, -0.4 * s), z = s * Math.min(1, w / need);
  for (const [t, d] of words) { x += kit.text(c, t, x, cy, z, P.ink) + 0.42 * z; sign(c, x, cy, 0.64 * z, d, 'done', P.side(d)); x += 0.7 * z; }
}
/** The small words under the answer: the timeframes that agree, or the two that do not. */
function under(c, kit, m, x, cy, s, w, P) {
  if (m.old) return oldTag(c, kit, x, cy, s, m.old, w);
  if (m.kind !== 'clash') return kit.text(c, m.sub, x, cy, s, P.muted, { maxW: w });
  against(c, kit, x, cy, s, w, P);
}

/** How far price is from the pattern's end (its trigger the notch): long is far, amber is near. No pattern: where price is between the two edges. */
function health(c, kit, F, x, y, w, h, P) {
  if (!F.trig && !F.hi) return; box(c, kit, x, y - h / 2, w, h, h / 2, 'rgba(255,255,255,0.16)');
  if (F.trig) { const step = Math.abs(F.trig - F.out), far = Math.max(0, (F.dir * (F.now - F.out)) / (1.7 * step)), n = x + w / 1.7; box(c, kit, x, y - h / 2, w * Math.min(1, Math.max(0.03, far)), h, h / 2, far < 0.2 ? P.warn : P.side(F.dir)); c.fillStyle = P.white; c.fillRect(n - 0.35 * h, y - 1.1 * h, 0.7 * h, 2.2 * h); }
  else { const n = x + (w * (F.now - F.lo)) / (F.hi - F.lo); c.fillStyle = P.ink; c.beginPath(); c.arc(n, y, 1.1 * h, 0, 7); c.fill(); }
}

/* ---------- A: the cascade ---------- */
function chevron(c, x, y, w, h, d, first, last) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w - (last ? 0 : d), y); if (!last) c.lineTo(x + w, y + h / 2); c.lineTo(x + w - (last ? 0 : d), y + h); c.lineTo(x, y + h); if (!first) c.lineTo(x + d, y + h / 2); c.closePath(); }
export const A = { id: 'A', at: 'under', h: 1, draw(c, r, u, kit, m) {
  const P = inks(m), { text, alpha } = kit, W = r.w / u, wide = W > 14, y = r.y + 0.05 * u, h = r.h - 0.1 * u, tone = main(m, P), vw = (wide ? 3.95 : 2.95) * u, cw = (wide ? 1.08 : 0.97) * u, d = (wide ? 0.15 : 0.12) * u, gap = 0.02 * u, small = (wide ? 0.27 : 0.25) * u, tip = (wide ? 0.24 : 0.21) * u;
  // the answer
  box(c, kit, r.x, y, vw, h, 0.2 * u, alpha(tone, m.kind === 'side' ? 0.3 : 0.14), m.kind === 'side' || m.kind === 'clash' ? tone : P.edge, 0.035 * u, m.old ? [0.12 * u, 0.09 * u] : null);
  let x = r.x + 0.16 * u; const cy = y + h / 2;
  if (m.kind === 'clash') { sign(c, x + 0.2 * u, cy - 0.19 * u, 0.36 * u, 1, 'done', P.up); sign(c, x + 0.2 * u, cy + 0.19 * u, 0.36 * u, -1, 'done', P.down); x += 0.5 * u; }
  else if (m.kind === 'side') { sign(c, x + 0.24 * u, cy, 0.5 * u, m.dir, 'done', tone); x += 0.56 * u; } else { sign(c, x + 0.2 * u, cy, 0.42 * u, 0, m.kind === 'wait' ? 'wait' : 'none', P.na); x += 0.5 * u; }
  if (m.score !== null) x += text(c, String(m.score), x, cy + 0.02 * u, (wide ? 0.7 : 0.6) * u, m.kind === 'clash' ? P.warn : P.white) + 0.13 * u;
  const room = r.x + vw - x - 0.1 * u; text(c, m.word, x, y + 0.31 * h, 0.35 * u, tone, { maxW: room }); under(c, kit, m, x, y + 0.71 * h, 0.29 * u, room, P);
  // H4 → M1
  let q = r.x + vw + 0.14 * u; const five = r.x + r.w - q - 5 * cw - 5 * gap - 0.02 * u;
  for (const [i, tf] of TFS.entries()) {
    const T = m.cells[tf], big = tf === 'M5', w = big ? five : cw, ink = T.st === 'none' || T.st === 'fail' || T.st === 'wait' ? P.na : T.dir ? P.side(T.dir) : P.ink, on = T.dir && T.st !== 'none' && T.st !== 'fail';
    chevron(c, q, y, w + (i === 5 ? 0 : d), h, d, i === 0, i === 5); c.fillStyle = on ? alpha(ink, (T.st === 'done' ? 0.16 : 0.07) + 0.16 * T.q) : P.plate; c.fill();
    if (big) { c.lineJoin = 'round'; c.lineWidth = 0.035 * u; c.strokeStyle = m.kind === 'clash' ? P.warn : on ? ink : P.edge; chevron(c, q, y, w + d, h, d, false, false); c.stroke(); }
    if (!big) {
      const mid = q + (i === 0 ? w / 2 : w / 2 + d / 2), lw = kit.measure(c, tf, small); text(c, tf, mid - (lw + tip) / 2 - 0.02 * u, y + 0.3 * h, small, P.muted); sign(c, mid + (lw + tip) / 2 - 0.5 * tip + 0.05 * u, y + 0.3 * h, tip, T.dir, T.st, ink);
      text(c, T.code, mid, y + 0.69 * h, 0.32 * u, ink, { align: 'center', maxW: w - 0.12 * u });
    } else {
      const F = m.focus, x0 = q + d + 0.12 * u, tw = text(c, 'M5', x0, cy, 0.46 * u, P.ink) + 0.12 * u; sign(c, x0 + tw + 0.16 * u, cy, 0.36 * u, T.dir, T.st, ink);
      const x1 = x0 + tw + 0.42 * u, rw = q + w - x1 - 0.02 * u; const nw = text(c, F.name, x1, y + 0.295 * h, 0.31 * u, on ? ink : P.muted, { maxW: rw }); levels(c, kit, F, x1, y + 0.63 * h, 0.3 * u, rw, P);
      const sw = kit.measure(c, F.say, 0.27 * u); if (F.say && nw + 0.2 * u + sw <= rw) text(c, F.say, x1 + rw - sw - 0.04 * u, y + 0.295 * h, 0.27 * u, m.kind === 'clash' ? P.warn : P.muted);
      health(c, kit, F, x1, y + 0.87 * h, rw - 0.04 * u, 0.07 * u, P);
    }
    q += w + gap;
  }
} };

/* ---------- B: the tug of war ---------- */
export const B = { id: 'B', at: 'top', h: 0.92, draw(c, r, u, kit, m) {
  const P = inks(m), { text, alpha } = kit, W = r.w / u, wide = W > 14, y = r.y, h = r.h, tone = main(m, P), fw = (wide ? 4.1 : 3.25) * u, bar = r.w - fw - 0.12 * u, puck = (m.score === null ? (wide ? 2.7 : 2.2) : wide ? 1.9 : 1.6) * u;
  const at = (tf) => m.cells[tf], pulls = (tf) => (at(tf).st === 'fail' || at(tf).st === 'wait' ? 0 : at(tf).dir), near = ['M5', 'M15', 'M1', 'M30', 'H1', 'H4'], reds = near.filter((tf) => pulls(tf) < 0), greens = near.filter((tf) => pulls(tf) > 0), rest = near.filter((tf) => !pulls(tf));
  const left = [...reds], right = [...greens]; if (left.length <= right.length) left.push(...rest); else right.push(...rest); if (!reds.length && !greens.length) { left.splice(0, 9, 'H4', 'H1', 'M30'); left.reverse(); right.splice(0, 9, 'M15', 'M5', 'M1'); }
  const share = (tf) => 0.75 + 0.55 * (WEIGHT[tf] / 38), sum = near.reduce((a, tf) => a + share(tf), 0), unit = (bar - puck) / sum; let x = r.x;
  const token = (tf, x, w) => { const T = at(tf), s = pulls(tf), ink = s ? P.side(s) : P.na, on = s && T.st !== 'none'; box(c, kit, x + 0.02 * u, y, w - 0.04 * u, h, 0.1 * u, on ? alpha(ink, (T.st === 'done' ? 0.22 : 0.1) + 0.3 * T.q) : s ? alpha(ink, 0.1) : P.plate, on && T.st !== 'done' ? alpha(ink, 0.7) : null, 0.025 * u, T.st === 'form' ? [0.09 * u, 0.07 * u] : null);
    const mid = x + w / 2, lw = kit.measure(c, tf, 0.27 * u); text(c, tf, mid - lw / 2 - 0.13 * u, y + 0.29 * h, 0.27 * u, on ? P.ink : P.muted); sign(c, mid + lw / 2 + 0.05 * u, y + 0.29 * h, 0.24 * u, T.dir, T.st, on ? (T.st === 'done' ? P.white : ink) : ink); text(c, T.code || '··', mid, y + 0.69 * h, 0.32 * u, on ? P.white : ink, { align: 'center', maxW: w - 0.12 * u }); };
  for (const tf of [...left].reverse()) { const w = share(tf) * unit; token(tf, x, w); x += w; }
  const px = x; x += puck; for (const tf of right) { const w = share(tf) * unit; token(tf, x, w); x += w; }
  // where the two sides meet: the score
  box(c, kit, px + 0.03 * u, y - 0.03 * u, puck - 0.06 * u, h + 0.06 * u, 0.2 * u, '#0b0e15', tone, 0.05 * u, m.old ? [0.12 * u, 0.09 * u] : null); const cx = px + puck / 2, cy = y + h / 2;
  if (m.score === null) { text(c, m.word, cx, m.kind === 'calm' || m.old ? y + 0.32 * h : cy, 0.34 * u, P.muted, { align: 'center', maxW: puck - 0.24 * u }); if (!m.old && m.kind === 'calm') text(c, 'SIDEWAYS', cx, y + 0.7 * h, 0.28 * u, P.na, { align: 'center', maxW: puck - 0.24 * u }); }
  else { const s = (wide ? 0.62 : 0.54) * u, n = kit.measure(c, String(m.score), s), t = 0.42 * u, x0 = cx - (n + t + 0.08 * u) / 2; if (m.kind === 'clash') { sign(c, x0 + t / 2, cy - 0.17 * u, 0.3 * u, 1, 'done', P.up); sign(c, x0 + t / 2, cy + 0.17 * u, 0.3 * u, -1, 'done', P.down); } else sign(c, x0 + t / 2, cy, t, m.dir, 'done', tone); text(c, String(m.score), x0 + t + 0.08 * u, cy + 0.02 * u, s, m.kind === 'clash' ? P.warn : P.white); }
  // the pattern of the moment
  const F = m.focus, fx = r.x + r.w - fw; box(c, kit, fx, y, fw, h, 0.18 * u, P.plate); const x1 = fx + 0.14 * u, rw = fw - 0.24 * u; if (m.old) oldTag(c, kit, x1, y + 0.3 * h, 0.31 * u, m.old, rw); else if (m.kind === 'clash') { const z = 0.31 * u, cw = text(c, 'CONFLICT', x1, y + 0.3 * h, z, P.warn) + 0.14 * u; against(c, kit, x1 + cw, y + 0.3 * h, z, rw - cw, P); } else text(c, F.st === 'none' ? 'WATCH THE EDGES' : F.trig ? `${F.tf} ${F.name}` : F.name, x1, y + 0.3 * h, 0.32 * u, F.dir ? P.side(F.dir) : P.muted, { maxW: rw }); levels(c, kit, F, x1, y + 0.7 * h, 0.31 * u, rw, P);
} };

/* ---------- C: the price rail ---------- */
export const C = { id: 'C', at: 'under', h: 1, draw(c, r, u, kit, m) {
  const P = inks(m), { text, alpha } = kit, W = r.w / u, wide = W > 14, y = r.y + 0.04 * u, h = r.h - 0.08 * u, tone = main(m, P), vw = (wide ? 3.1 : 2.45) * u, tw = (wide ? 5.3 : 5.0) * u, cy = y + h / 2, F = m.focus;
  // the answer: the side, the score, and a bar a timeframe
  box(c, kit, r.x, y, vw, h, 0.2 * u, m.kind === 'side' && !m.old ? tone : alpha(tone, 0.14), m.kind === 'side' && !m.old ? null : m.kind === 'calm' || m.kind === 'wait' ? P.edge : tone, 0.035 * u, m.old ? [0.12 * u, 0.09 * u] : null);
  const ink = m.kind === 'side' && !m.old ? '#06110d' : tone; let x = r.x + 0.15 * u;
  if (m.score !== null) { const s = (wide ? 0.6 : 0.52) * u; if (m.kind === 'clash') { sign(c, x + 0.16 * u, y + 0.24 * h, 0.27 * u, 1, 'done', P.up); sign(c, x + 0.16 * u, y + 0.52 * h, 0.27 * u, -1, 'done', P.down); x += 0.4 * u; } else { sign(c, x + 0.2 * u, y + 0.38 * h, 0.4 * u, m.dir, 'done', ink); x += 0.48 * u; } x += text(c, String(m.score), x, y + 0.4 * h, s, ink) + 0.1 * u; if (m.old) oldTag(c, kit, x, y + 0.38 * h, 0.27 * u, m.old, r.x + vw - x - 0.08 * u); else text(c, m.word === 'CONFLICT' ? 'CLASH' : m.dir > 0 ? 'BULL' : 'BEAR', x, y + 0.4 * h, 0.36 * u, ink, { maxW: r.x + vw - x - 0.08 * u }); }
  else text(c, m.word, r.x + vw / 2, y + 0.36 * h, 0.36 * u, P.muted, { align: 'center', maxW: vw - 0.2 * u });
  { const g = 0.05 * u, x0 = r.x + 0.15 * u, w = vw - 0.3 * u - 5 * g, all = Object.values(WEIGHT).reduce((a, b) => a + b, 0); let q = x0; for (const tf of TFS) { const T = m.cells[tf], bw = (w * WEIGHT[tf]) / all, s = T.st === 'fail' || T.st === 'wait' ? 0 : T.dir; box(c, kit, q, y + 0.76 * h, bw, 0.13 * h, 0.04 * u, m.kind === 'side' && !m.old ? (s === m.dir ? '#06110d' : 'rgba(6,17,13,0.25)') : s ? alpha(P.side(s), T.st === 'none' ? 0.5 : 1) : 'rgba(255,255,255,0.18)'); q += bw + g; } }
  // the rail: low prices left, high ones right
  const x0 = r.x + vw + 0.16 * u, x1 = r.x + r.w - tw - 0.16 * u, w = x1 - x0; text(c, F.trig ? `${F.tf} ${F.name}` : F.name, x0, y + 0.19 * h, 0.32 * u, F.dir ? P.side(F.dir) : P.muted, { maxW: 0.66 * w }); { const s = 0.27 * u, sw = Math.min(0.32 * w, kit.measure(c, F.say, s)); text(c, F.say, x1 - sw, y + 0.19 * h, s, m.kind === 'clash' ? P.warn : P.muted, { maxW: 0.32 * w }); }
  const ry = y + 0.52 * h, th = 0.12 * u; box(c, kit, x0, ry - th / 2, w, th, th / 2, 'rgba(255,255,255,0.14)');
  if (F.trig) {
    const up = F.dir > 0, span = Math.abs(F.trig - F.out) * 1.7, lo = up ? F.out : F.out - span, to = (p) => x0 + w * Math.min(1, Math.max(0, (p - lo) / span)), t = to(F.trig), n = Math.min(x1 - 0.14 * u, Math.max(x0 + 0.14 * u, to(F.now))), good = P.side(F.dir);
    box(c, kit, up ? t : x0, ry - th / 2, up ? x1 - t : t - x0, th, th / 2, alpha(good, F.st === 'done' ? 0.95 : 0.4)); c.fillStyle = P.ink; c.fillRect(t - 0.025 * u, ry - 0.16 * u, 0.05 * u, 0.32 * u);
    const e = up ? x0 : x1; pin(c, 'out', e + (up ? 0.1 : -0.1) * u, ry, 0.34 * u, P.ink); c.beginPath(); c.arc(n, ry, 0.125 * u, 0, 7); c.fillStyle = P.white; c.fill(); c.lineWidth = 0.04 * u; c.strokeStyle = '#05070b'; c.stroke();
    const s = 0.29 * u, a = price(F.out), b = price(F.trig), bw = kit.measure(c, b, s); if (up) { text(c, a, x0, y + 0.85 * h, s, P.muted); text(c, b, Math.min(x1 - bw, Math.max(x0 + kit.measure(c, a, s) + 0.2 * u, t - bw / 2)), y + 0.85 * h, s, P.ink); } else { const aw = kit.measure(c, a, s); text(c, a, x1 - aw, y + 0.85 * h, s, P.muted); text(c, b, Math.max(x0, Math.min(x1 - aw - 0.2 * u - bw, t - bw / 2)), y + 0.85 * h, s, P.ink); }
  } else if (F.hi) { const to = (p) => x0 + (w * (p - F.lo)) / (F.hi - F.lo), s = 0.29 * u; for (const e of [x0, x1]) { c.fillStyle = P.muted; c.fillRect(e - (e === x1 ? 0.05 * u : 0), ry - 0.16 * u, 0.05 * u, 0.32 * u); } c.beginPath(); c.arc(to(F.now), ry, 0.125 * u, 0, 7); c.fillStyle = P.white; c.fill(); text(c, price(F.lo), x0, y + 0.85 * h, s, P.muted); const b = price(F.hi); text(c, b, x1 - kit.measure(c, b, s), y + 0.85 * h, s, P.muted); }
  // the timeframes: a small table
  const cw = tw / 3, X = r.x + r.w - tw, rh = h / 2; TFS.forEach((tf, i) => {
    const T = m.cells[tf], bx = X + (i % 3) * cw, by = y + Math.floor(i / 3) * rh, on = T.dir && T.st !== 'none' && T.st !== 'fail', ink = on ? P.side(T.dir) : T.st === 'ready' ? P.ink : P.na; box(c, kit, bx + 0.02 * u, by + 0.02 * u, cw - 0.04 * u, rh - 0.04 * u, 0.1 * u, on ? alpha(ink, 0.1 + 0.25 * T.q) : P.plate, tf === 'M5' ? (on ? ink : P.edge) : null, 0.03 * u);
    const s = (wide ? 0.28 : 0.265) * u, ty = by + rh / 2, lw = kit.measure(c, 'M30', s), tx = bx + 0.08 * u + lw + 0.34 * u; text(c, tf, bx + 0.08 * u, ty, s, tf === 'M5' ? P.ink : P.muted); sign(c, bx + 0.08 * u + lw + 0.18 * u, ty, 0.24 * u, T.dir, T.st, ink); text(c, T.code, tx, ty, s, ink, { maxW: bx + cw - tx - 0.07 * u });
  });
} };
export const DESIGNS = Object.freeze({ A, B, C });
