/*
 * Mockup: three things more that the M5 lines can say. (1) how long Main lives: the chance that it keeps its side for 30 minutes; (2) a Main being born: the chance that it has a side within 30 minutes;
 * (3) a side that begins or ends in the running candle: the chance that it is still so at the close. Numbers: ahead.js. Called from the served copies of pipDraw.js, trendTrust.js and adxCard.js (../tools/server.mjs).
 * One language: the number in the line says NOW (it is there already), the bar right under it says IN 30 MINUTES, the filling circle says AT THE CLOSE.
 */
import { lifeOf, birthOf, stayOf } from './ahead.js';
const css = (a, o = 1) => `rgba(${a.map(Math.round).join()},${o})`, mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), DEPTHS = ['micro', 'middle', 'main'];
/** What Main says of the next 30 minutes: { p, side, birth } or null. */
export function soonOf(q) { const l = lifeOf(q); if (l !== null) return { p: l, side: q.side, birth: false }; const b = birthOf(q); return b && { ...b, birth: true }; }
const closed = (plan) => plan.points.find((p) => p.row?.t === plan.t)?.row, running = (plan) => plan.points.find((p) => p.row?.ahead)?.row;
/** The begins and ends in the running candle: [{ d, x, y, side, gone, p, lane, free: the side of it (up −1, down 1) from which its line does not come }]. */
function news(at, plan, left) {
  const a = closed(plan), b = running(plan), i = plan.points.findIndex((p) => p.row?.ahead); if (!a || !b) return [];
  return DEPTHS.flatMap((d) => { const s = stayOf(d, a[d], b[d], left); if (!s) return []; const lane = s.side || a[d].side, l = at.find((q) => q.d === d && q.lane === lane); return [{ d, ...s, lane, x: l.pts[i].x, y: l.pts[i].y, free: l.pts[i - 1].y > l.pts[i].y ? -1 : 1 }]; });
}
const inkOf = (C, side) => (side ? mix(C[side], [255, 255, 255], 0.15) : mix(C.bg, C[0], 0.95));
function words(c, str, x, y, size, tone, bg, { text, font }) { c.save(); c.lineJoin = 'round'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = font(size); c.strokeStyle = bg; c.lineWidth = 0.32 * size; c.strokeText(str, x, y); text(c, str, x, y, size, tone); c.restore(); }
/** A circle that fills up clockwise. */
function pie(c, x, y, r, p, ink, bg) {
  c.save(); c.beginPath(); c.arc(x, y, 1.42 * r, 0, 7); c.fillStyle = bg; c.fill(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = css(ink, 0.22); c.fill();
  c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * p) / 100); c.closePath(); c.fillStyle = css(ink); c.fill(); c.beginPath(); c.arc(x, y, r, 0, 7); c.strokeStyle = css(ink); c.lineWidth = 0.2 * r; c.stroke(); c.restore();
}
function ring(c, x, y, r, p, ink, bg) {
  c.save(); c.beginPath(); c.arc(x, y, 1.5 * r, 0, 7); c.fillStyle = bg; c.fill(); c.lineWidth = 0.42 * r; c.beginPath(); c.arc(x, y, r, 0, 7); c.strokeStyle = css(ink, 0.25); c.stroke();
  c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * p) / 100); c.strokeStyle = css(ink); c.stroke(); c.restore();
}
const main = (boxes) => boxes.find((b) => b.d === 'main'), RAD = { micro: 0.085, middle: 0.1, main: 0.12 };
/** A: everything as small numbers. */
function numbers(c, at, plan, boxes, kit) {
  const { line } = plan.G, C = at.inks, bg = css(C.bg), b = main(boxes), s = soonOf(closed(plan)?.main), z = 0.17 * line;
  if (b && s) words(c, `30′ ${s.p}%`, b.x0, b.y1 + 0.09 * line, z, css(inkOf(C, s.side)), bg, kit);
  for (const n of news(at, plan, kit.left)) { const str = `${n.p}%`; words(c, str, n.x - kit.measure(c, str, z) / 2, n.y + n.lane * 0.2 * line, z, css(inkOf(C, n.side)), bg, kit); }
}
/** B: a bar under Main's number, a filling circle in the running candle. num: the circle's number for Main. */
function bars(c, at, plan, boxes, kit, num = false) {
  const { line } = plan.G, C = at.inks, bg = css(C.bg), b = main(boxes), s = soonOf(closed(plan)?.main), h = 0.055 * line;
  if (b && s) { const w = b.x1 - b.x0, y = b.y1 - 0.005 * line; kit.roundRect(c, b.x0 - 0.035 * line, y - 0.03 * line, w + 0.07 * line, h + 0.06 * line, 0.05 * line); c.fillStyle = bg; c.fill(); c.fillStyle = css(inkOf(C, s.side), 0.27); c.fillRect(b.x0, y, w, h); c.fillStyle = css(inkOf(C, s.side)); c.fillRect(b.x0, y, (w * s.p) / 100, h); }
  for (const n of news(at, plan, kit.left)) {
    pie(c, n.x, n.y, RAD[n.d] * line, n.p, inkOf(C, n.side), bg);
    if (num && n.d === 'main') { const z = 0.17 * line, str = `${n.p}%`; words(c, str, Math.min(n.x - kit.measure(c, str, z) / 2, plan.G.right - kit.measure(c, str, z)), n.y + n.free * 0.26 * line, z, css(inkOf(C, n.side)), bg, kit); }
  }
}
/** C: a ring round Main's head and round what begins or ends. */
function rings(c, at, plan, boxes, kit) {
  const { line } = plan.G, C = at.inks, bg = css(C.bg), i = plan.points.findIndex((p) => p.row?.t === plan.t), row = plan.points[i]?.row, s = soonOf(row?.main);
  if (s && (!s.birth || main(boxes))) { const l = at.find((q) => q.d === 'main' && q.lane === (row.main.side || row.main.last || 1)); ring(c, l.pts[i].x, l.pts[i].y, 0.115 * line, s.p, inkOf(C, s.side), bg); }
  for (const n of news(at, plan, kit.left)) ring(c, n.x, n.y, 0.8 * RAD[n.d] * line, n.p, inkOf(C, n.side), bg);
}
/** On the card, the M5 chip alone: the 30 minutes as a bar along its bottom edge, and under its label their number (the word in the chip stays as large as it is). */
function chip(c, id, q, { cx, cw, y, h, u, T, roundRect, alpha }) {
  const s = id === 'M5' ? soonOf(q.main) : null; if (!s) return;
  const tone = T[s.side > 0 ? 'bull' : 'bear'], bh = 0.08 * u; c.save(); roundRect(c, cx, y, cw, h, 0.2 * u); c.clip(); c.fillStyle = alpha(tone, 0.28); c.fillRect(cx, y + h - bh, cw, bh); c.fillStyle = tone; c.fillRect(cx, y + h - bh, (cw * s.p) / 100, bh); c.restore();
}
function label(c, id, q, { cx, y, h, u, T, text }) {
  const s = id === 'M5' ? soonOf(q.main) : null; if (!s) return false;
  text(c, id, cx - 0.1 * u, y + 0.34 * h, 0.32 * u, T.label, { align: 'right' }); text(c, `${s.p}%`, cx - 0.08 * u, y + 0.76 * h, 0.26 * u, T[s.side > 0 ? 'bull' : 'bear'], { align: 'right' }); return true;
}
const tail = (h) => (d) => (d === 'main' ? h : 0);
export const DESIGNS = {
  A: { chart: numbers, tail: tail(0.17) }, B: { chart: bars, tail: tail(0.07) }, C: { chart: rings }, D: { chip, label },
  R: { chart: (...a) => bars(...a, true), tail: tail(0.07), chip, label },
};
