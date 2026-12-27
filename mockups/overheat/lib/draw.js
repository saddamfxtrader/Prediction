/*
 * The designs of Overheat. m: a moment (.data/moments.json: hot of lib/heat.mjs, past: the heat at each of the last 35 minutes), G: the places of the app's own picture (../tools/server.mjs).
 * Orange: the heat. The small arrow: where it is said to go now, against the run: green ▲ after a run down, red ▼ after a run up. Nothing while it is not hot, or the data is not live.
 * A hotter one was not a surer one (data/about.json), so the recommended design shows no number.
 */
import { FOOT_SIZE as F, FOOT_END as END } from '/src/ui/footDraw.js'; import { WHALE_SIZE as W } from '/src/ui/whaleDraw.js';
export const INK = { up: '#22c58b', down: '#ff5367', white: '#ffffff', dim: '#8a96ab', plate: 'rgba(5,7,11,0.82)', rest: 'rgba(138,150,171,0.3)', dark: 'rgba(5,7,11,0.9)', fire: '#ff8a1f', core: '#ffd97a', upDeep: '#0f7a55', downDeep: '#a82c3d' };
const tone = (o) => (o.side > 0 ? INK.up : INK.down);
/** ▲ or ▼, s wide, its middle at x, y. */
function tri(c, x, y, s, up, ink, rim = 0) { c.beginPath(); c.moveTo(x - s / 2, y + up * 0.42 * s); c.lineTo(x + s / 2, y + up * 0.42 * s); c.lineTo(x, y - up * 0.42 * s); c.closePath(); if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = INK.dark; c.stroke(); } c.fillStyle = ink; c.fill(); }
/** A flame h high, its middle at x, y; 0.74 h wide. */
export function flame(c, x, y, h, rim = 0) {
  const at = (k, dy) => { const X = (v) => x + v * h * k, Y = (v) => y + h / 2 - dy * h + v * h * k; c.beginPath(); c.moveTo(X(0.03), Y(-1)); c.bezierCurveTo(X(0.06), Y(-0.74), X(0.37), Y(-0.6), X(0.37), Y(-0.31)); c.bezierCurveTo(X(0.37), Y(-0.1), X(0.2), Y(0), X(0), Y(0)); c.bezierCurveTo(X(-0.21), Y(0), X(-0.37), Y(-0.12), X(-0.37), Y(-0.33)); c.bezierCurveTo(X(-0.37), Y(-0.5), X(-0.27), Y(-0.59), X(-0.23), Y(-0.72)); c.bezierCurveTo(X(-0.17), Y(-0.66), X(-0.13), Y(-0.6), X(-0.12), Y(-0.53)); c.bezierCurveTo(X(-0.05), Y(-0.66), X(-0.06), Y(-0.84), X(0.03), Y(-1)); c.closePath(); };
  at(1, 0); if (rim) { c.lineJoin = 'round'; c.lineWidth = rim; c.strokeStyle = INK.dark; c.stroke(); } c.fillStyle = INK.fire; c.fill(); at(0.5, 0.05); c.fillStyle = INK.core; c.fill();
}
/** The candles of the run that heated it: { x0, x1, hi, lo, head }: its box on the chart and the y of its end. */
function run(G, m) {
  const s = -m.hot.side; let k = m.past.length - 1; while (k > 0 && m.past[k - 1].h * s >= 0.35) k--; const t = m.past[k].t - 6e4, n = G.objs.length, i0 = Math.max(G.objs.findIndex((b) => b.t + 3e5 > t), n - 4), L = G.objs.slice(i0), hi = G.py(Math.max(...L.map((b) => b.h))), lo = G.py(Math.min(...L.map((b) => b.l)));
  return { x0: G.midOf(i0) - G.slot / 2, x1: G.midOf(n - 1) + G.slot / 2, hi, lo, end: s > 0 ? hi : lo, s, list: L.map((b, i) => ({ x0: G.midOf(i0 + i) - G.slot / 2, x1: G.midOf(i0 + i) + G.slot / 2, hi: G.py(b.h), lo: G.py(b.l) })) };
}
/** The run's candles glow, each round itself, the more the nearer to the run's end. Behind the candles. */
function glow(c, G, m, most = 1) {
  const L = G.line, r = run(G, m), a = G.area; c.save(); c.beginPath(); c.rect(a.x, a.y, G.right - a.x + 0.12 * L, a.h); c.clip(); const g = c.createLinearGradient(0, r.s > 0 ? r.hi : r.lo, 0, r.s > 0 ? r.lo : r.hi); g.addColorStop(0, INK.fire); g.addColorStop(0.55, 'rgba(255,138,31,0.55)'); g.addColorStop(1, 'rgba(255,138,31,0)'); c.fillStyle = g;
  for (let i = 14; i > 0; i--) { const p = (0.015 * i) * L; c.globalAlpha = G.alpha0 * most * (0.028 + 0.004 * (14 - i)); c.beginPath(); for (const b of r.list) c.roundRect(b.x0 - p, b.hi - p, b.x1 - b.x0 + 2 * p, b.lo - b.hi + 2 * p, 0.04 * L + p); c.fill(); } c.restore(); return r;
}
const behind = (G, b) => G.objs.some((q, i) => { const mid = G.midOf(i); return mid + G.slot / 2 > b.x && mid - G.slot / 2 < b.x + b.w && G.py(q.h) < b.y + b.h && G.py(q.l) > b.y; });
/** The tile left of Draw on Liquidity's, as high as it: the flame, and the arrow, white in a cell of its own colour. fuse: how much of the minute is left (1 … 0), an orange line along its foot that burns down; null: none. num: how hot, after the arrow. */
function tile(c, G, m, { num = null, fuse = null } = {}) {
  const a = G.poolAt ?? G.oddsAt; if (!a) return; const L = G.line, h = a.y1 - a.y0, z = 0.3 * L, one = 0.34 * L, nw = num ? G.measure(c, num, z) + 0.09 * L : 0, w = 2 * one + nw, box = { x: a.x0 - 0.07 * L - w, y: a.y0, w, h }, bare = behind(G, box), r = 0.08 * L, b = Math.max(1.2, 0.024 * L), shape = () => G.roundRect(c, box.x, box.y, w, h, r), up = m.hot.side > 0;
  if (!bare) { shape(); c.fillStyle = INK.plate; c.fill(); c.save(); shape(); c.clip(); c.fillStyle = up ? INK.upDeep : INK.downDeep; c.fillRect(box.x + one, box.y, w - one, h); if (fuse !== null) { c.fillStyle = INK.fire; c.fillRect(box.x, box.y + h - 0.055 * L, w * fuse, 0.055 * L); } c.restore(); c.lineWidth = b; c.strokeStyle = fuse === null ? INK.fire : 'rgba(255,138,31,0.55)'; G.roundRect(c, box.x + b / 2, box.y + b / 2, w - b, h - b, r); c.stroke(); }
  const y = box.y + h / 2 - (fuse === null ? 0 : 0.015 * L), rim = bare ? 0.07 * L : 0; flame(c, box.x + one / 2 + 0.01 * L, y, 0.27 * L, rim); tri(c, box.x + 1.5 * one - 0.01 * L, y, 0.2 * L, m.hot.side, bare ? tone(m.hot) : INK.white, rim); if (num) (bare ? G.rimmed : G.text)(c, num, box.x + 2 * one - 0.02 * L, y + 0.005 * L, z, INK.white); G.markY = y; G.bare = bare;
}
const NUM = (m) => m.hot.heat.toFixed(1);
export const DESIGNS = {
  /** A tile beside the other two, with how hot. */
  OH1: { front: (c, G, m) => tile(c, G, m, { num: NUM(m) }) },
  /** The run's own candles glow, and an arrow back at its end. */
  OH2: { back: (c, G, m) => glow(c, G, m, 1.25), front(c, G, m) { const L = G.line, r = run(G, m), h = 0.34 * L, top = G.area.y + 0.02 * L, end = G.area.y + G.area.h - 0.02 * L, x = Math.min(G.right - 0.17 * L, G.midOf(G.objs.length - 1)), y = Math.max(top + h / 2, Math.min(end - h / 2, r.end - r.s * 0.3 * L)); tri(c, x, y, 0.27 * L, m.hot.side, tone(m.hot), 0.08 * L); G.markY = y; } },
  /** In the margin right of the candles: a flame at that end of the Expected Move's bar to which it ran, the arrow back beside it. */
  OH3: { front(c, G, m) { const L = G.line, s = -m.hot.side, mv = G.move, x = G.right + 0.31 * L, far = mv ? G.py(mv.p + s * mv.far) : G.py(G.price), y = Math.max(G.area.y + 0.36 * L, Math.min(G.area.y + G.area.h - 0.36 * L, far - s * 0.42 * L)); flame(c, x, y - s * 0.12 * L, 0.3 * L, 0.05 * L); tri(c, x, y + s * 0.16 * L, 0.2 * L, m.hot.side, tone(m.hot), 0.05 * L); G.markY = y; } },
  /** A row more in the strip at the left, under the Footprint and the whales. */
  OH4: { front(c, G, m) { const L = G.line, y = G.area.y + (END + (G.whale ? W.row : 0) + 0.24) * L, z = 0.25 * L; if (y + 0.16 * L > G.area.y + G.area.h) return; const nw = G.measure(c, NUM(m), z), w = 0.18 * L + 0.05 * L + 0.14 * L + 0.05 * L + nw, x = Math.max(F.left * L, F.x * L + (F.wide * L - w) / 2); flame(c, x + 0.09 * L, y, 0.25 * L); tri(c, x + 0.3 * L, y, 0.14 * L, m.hot.side, tone(m.hot)); G.text(c, NUM(m), x + 0.42 * L, y, z, INK.white); G.markY = y; } },
  /** A ribbon under the last seven candles: how hot each of their minutes was; at its end the arrow while it is hot. */
  OH5: { always: true, front(c, G, m) { const L = G.line, h = 0.09 * L, y = G.area.y + G.area.h - h - 0.02 * L, n = G.objs.length, w = G.slot / 5; for (const p of m.past) { const i = n - 1 - Math.round((G.objs[n - 1].t - Math.floor(p.t / 3e5) * 3e5) / 3e5); if (i < 0 || i < n - 7) continue; const x = G.midOf(i) - G.slot / 2 + ((p.t % 3e5) / 6e4) * w, q = Math.abs(p.h); c.fillStyle = q >= 1 ? INK.fire : q >= 0.6 ? '#a4550f' : q >= 0.35 ? '#4d2a0c' : '#1b2029'; c.fillRect(x, y, Math.max(1, w - 0.5), h); } if (m.hot) { const s = 0.24 * L; tri(c, Math.min(G.right - s / 2, G.midOf(n - 1)), y - 0.17 * L, s, m.hot.side, tone(m.hot), 0.07 * L); } G.markY = y; } },
  /** The recommended one: the flame and the way back in a small tile beside the other two, only while it is hot; a fuse along its foot burns down with the minute, for the first seconds were the best. And the run's candles glow, so that it is seen without reading. */
  OH6: { back: (c, G, m) => glow(c, G, m), front: (c, G, m) => { tile(c, G, m, { fuse: 1 - (Date.parse(m.at) % 6e4) / 6e4 }); G.markY = run(G, m).end; } },
};
export const design = (name, m) => { const d = DESIGNS[name]; if (!d || !m || (!m.hot && !d.always)) return null; const go = (f) => (c, G) => { if (!f) return; c.save(); G.alpha0 = c.globalAlpha; f(c, G, m); c.restore(); }; return { back: go(d.back), front: go(d.front) }; };
