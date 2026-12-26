/*
 * Six small designs of the Touch Probability, all on what is there anyway: the key level's label, its line, the Expected Move's bar. t: { 15, 30, 60 } in whole % (lib/touch.mjs), or null (price is at the level now, or not
 * known): then the label is what it is today. No green or red and no arrow: the chance says "it gets there", never "up" or "down".
 */
const WHITE = '#ffffff', INK = '#f3edff', SOFT = '#c7b3f2', DIM = '#8d7bb8', LINE = '#b48cff', MUTED = '#8d94a6', PLATE = 'rgba(22,17,38,0.94)';
/** The brighter, the likelier. */
export const inkOf = (p) => (p >= 60 ? WHITE : p >= 30 ? SOFT : DIM);
/** The sign of a touch: a dot in a ring (as TOUCH in the trendlines' rows). */
function ring(c, x, cy, s, color) { const r = 0.3 * s; c.beginPath(); c.arc(x + r + 0.05 * s, cy, r, 0, 7); c.lineWidth = 0.13 * s; c.strokeStyle = color; c.stroke(); c.beginPath(); c.arc(x + r + 0.05 * s, cy, 0.12 * s, 0, 7); c.fillStyle = color; c.fill(); }
/** One part of the label: the ring, a number, a small % and, when asked for, a small word before or after it. */
function part(p, { sign = true, before = '', after = '', big = 1.08 } = {}) {
  const d = String(p), lead = sign ? 0.82 : 0, f = (c, x, cy, size, _, T) => { const ink = inkOf(p); let at = x; if (sign) { ring(c, at, cy, size, LINE); at += lead * size; } if (before) at += T.text(c, before, at, cy + 0.06 * size, 0.68 * size, MUTED) + 0.14 * size; at += T.text(c, d, at, cy, big * size, ink); at += T.text(c, '%', at + 0.02 * size, cy + 0.1 * size, 0.68 * size, ink); if (after) T.text(c, after, at + 0.16 * size, cy + 0.06 * size, 0.68 * size, MUTED); };
  f.width = lead + d.length * 0.66 * big + 0.62 + (before ? before.length * 0.44 + 0.14 : 0) + (after ? after.length * 0.44 + 0.2 : 0); return f;
}
/** T1: in the label, in the distance's place. */
const T1 = (t) => ({ parts: () => [[part(t[30]), INK]] });
/** T2: the label itself fills up from the left, like a battery; its words stay. */
const T2 = (t) => ({ fill: battery(t[30], 0.5) });
const battery = (p, a) => (c, tab, line, roundRect) => { const w = ((tab.x1 - tab.x0) * p) / 100; c.save(); roundRect(c, tab.x0, tab.y0, tab.x1 - tab.x0, tab.y1 - tab.y0, 0.1 * line); c.clip(); c.fillStyle = `rgba(150,104,240,${a})`; c.fillRect(tab.x0, tab.y0, w, tab.y1 - tab.y0); c.fillStyle = LINE; c.fillRect(tab.x0 + w - 0.018 * line, tab.y0, 0.018 * line, tab.y1 - tab.y0); c.restore(); };
/** T3: at the right end of the level's line, on the Expected Move's bar. */
const T3 = (t) => ({ front(c, G) { if (!Number.isFinite(G.levelY)) return; const u = G.line, s = 0.27 * u, d = String(t[30]), w = G.measure(c, d, s) + 0.1 * u, h = 0.34 * u, x1 = G.width - 0.03 * u, x0 = x1 - w, y = Math.min(G.area.y + G.area.h - h, Math.max(G.area.y, G.levelY - h / 2)); G.roundRect(c, x0, y, w, h, 0.07 * u); c.fillStyle = PLATE; c.fill(); c.strokeStyle = LINE; c.lineWidth = Math.max(1.5, 0.024 * u); c.stroke(); G.text(c, d, x0 + 0.05 * u, y + h / 2, s, inkOf(t[30])); } });
/** T4: three times: 15 minutes, 30 minutes, an hour. */
const T4 = (t) => ({ parts: (far) => [[part(t[15], { before: '15m' }), INK], ...(far ? [[part(t[30], { sign: false, before: '30m' }), INK]] : []), [part(t[60], { sign: false, before: '1h' }), INK]] });
/** T5: the level's line is the gauge: solid and bright as far as the chance goes, then faint dashes. */
const T5 = (t) => ({ line(c, { y, x0, x1, line, app }) { const a = c.globalAlpha, x = x0 + ((x1 - x0) * t[30]) / 100, w = Math.max(2, 0.05 * line); c.globalAlpha = 0.4 * a; app(); c.globalAlpha = a; c.fillStyle = LINE; c.fillRect(x0, y - w / 2, x - x0, w); c.beginPath(); c.arc(x, y, 1.9 * w, 0, 7); c.fill(); } });
/** T6: T1's number, and along the label's lower edge a thin strip as long as the chance: no letter is covered. */
const strip = (p) => (c, tab, line, roundRect) => { const w = tab.x1 - tab.x0, h = 0.065 * line; c.save(); roundRect(c, tab.x0, tab.y0, w, tab.y1 - tab.y0, 0.1 * line); c.clip(); c.fillStyle = 'rgba(180,140,255,0.2)'; c.fillRect(tab.x0, tab.y1 - h, w, h); c.fillStyle = LINE; c.fillRect(tab.x0, tab.y1 - h, (w * p) / 100, h); c.restore(); };
const T6 = (t) => ({ parts: () => [[part(t[30]), INK]], fill: strip(t[30]) });
export const DESIGNS = { T1, T2, T3, T4, T5, T6 };
export const design = (name, t) => (name && t ? DESIGNS[name](t) : null);
