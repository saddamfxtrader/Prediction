/* What moves the number much: every 5-minute move over 25 points with what closed then, and every minute in which only M1 closed (job of tools/leaps.mjs). */
import { prepare, scoreAt, SLOTS, MS, START } from './structureScore.js';
import { FINAL } from './final.js';
export function run(C, { from, to, minuteFrom, cfgName }) {
  const cfg = cfgName === 'START' ? START : FINAL, P = prepare(C, cfg), out = { big: [], m1: [], other: [] };
  const news = (a, b) => SLOTS.flatMap((s) => { const ms = MS[s.tf], r = []; for (const e of P.S[s.id].events) { if (e.t + ms > b || e.t + ms * 60 < a) continue; if (e.t + ms > a) r.push(`${s.id} ${e.type}${e.side > 0 ? '▲' : '▼'}`); for (const l of e.life) { const t = e.t + (l.n + 1) * ms; if (l.n && t > a && t <= b && ['FAILED', 'STRUCTURE_FAILURE', 'RECLAIMED'].includes(l.state)) r.push(`${s.id} ${l.state}`); } } return r; });
  let was = null;
  for (let t = from; t < to; t += 3e5) { const b = scoreAt(P, t).bull; if (was != null && b != null && Math.abs(b - was) > 25) out.big.push({ t, from: was, to: b, news: news(t - 3e5, t) }); was = b; }
  const only = []; was = null; for (let t = Math.max(from, minuteFrom); t < to; t += 6e4) { const b = scoreAt(P, t).bull; if (was != null && b != null) (t % 3e5 ? out.m1 : out.other).push(Math.abs(b - was)); was = b; }
  return out;
}
