/* How often the cards change on the real December candles (every M1 close from 5 to 19 December 2026): node tools/calm.mjs → data/calm.json */
import fs from 'node:fs';
import { C } from '../../trendline-rows/lib/market.mjs';
import { prepare, scoreAt } from '../../../research/lib/structureScore.js';
import { FINAL, LIT, STEPS } from '../lib/score.mjs';
const P = prepare(C, FINAL), from = Date.UTC(2026, 11, 5), to = Math.floor(C.M1.at(-1).t / 60_000) * 60_000, L = [];
for (let t = from; t <= to; t += 60_000) { const r = scoreAt(P, t); L.push(r.status === 'ok' ? [r.bull, r.bullPct, r.strength] : null); }
const hours = L.length / 60, out = { minutes: L.length, unknown: L.filter((x) => !x).length }; let lit = 0, plain = 0, same = 0, flips = 0, plainFlips = 0, steps = 0, pct = 0, back = 0, last = null, step = 0; const on = { 1: 0, 0: 0, [-1]: 0 }, held = [];
for (const x of L) { if (!x) continue; const [b, p, s] = x, was = lit;
  if (lit && (lit > 0 ? b : 100 - b) < LIT.off) lit = 0; if (!lit) lit = b >= LIT.on ? 1 : b <= 100 - LIT.on ? -1 : 0; const pl = b >= LIT.on ? 1 : b <= 100 - LIT.on ? -1 : 0, st = s < STEPS[0] ? 1 : s < STEPS[1] ? 2 : 3;
  if (last) { if (lit !== was) { flips++; held.push(same); same = 0; } if (pl !== plain) plainFlips++; if (st !== step) steps++; if (p !== last) pct++; } else back = 0; same++; plain = pl; step = st; last = p; on[lit]++; }
held.sort((a, b) => a - b); Object.assign(out, { perHour: { percent: pct / hours, lit: flips / hours, litPlain: plainFlips / hours, step: steps / hours }, share: Object.fromEntries(Object.entries(on).map(([k, v]) => [k, v / L.length])), heldMedian: held[held.length >> 1] });
// the stateless reading (the last hour of closes) against the one that remembers everything
{ let k = 0, off = 0; let full = 0; const at = (i) => L[i]?.[0]; for (let i = 0; i < L.length; i++) { const b = at(i); if (b == null) { full = 0; continue; } if (full && (full > 0 ? b : 100 - b) < LIT.off) full = 0; if (!full) full = b >= LIT.on ? 1 : b <= 100 - LIT.on ? -1 : 0; if (i < LIT.back) continue; let q = 0; for (let j = i - LIT.back + 1; j <= i; j++) { const y = at(j); if (y == null) { q = 0; continue; } if (q && (q > 0 ? y : 100 - y) < LIT.off) q = 0; if (!q) q = y >= LIT.on ? 1 : y <= 100 - LIT.on ? -1 : 0; } k++; if (q !== full) off++; } out.replay = { minutes: k, different: off }; }
fs.writeFileSync(new URL('../data/calm.json', import.meta.url), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
