/* The same measures on a market with no memory at all: what a T1 above 0.5 is worth (job of tools/random.mjs). */
import { randomMarket } from './data.mjs'; import { run as evaluate } from './evalJob.mjs'; import { prepare, START } from './structureScore.js';
export function run(_, { part, sets, days }) {
  const C = randomMarket(days * 1440, 77 + part, { from: Date.UTC(2020 + part, 0, 1) }), from = C.M1[0].t + 10 * 864e5, end = C.M1.at(-1).t + 6e4, r = evaluate(C, { from, to: end - 2 * 864e5, end, step: 15, sets });
  const ev = prepare(C, START).S['M15-E'].events; let opp = 0; for (let k = 1; k < ev.length; k++) if (ev[k].side !== ev[k - 1].side) opp++; return { ...r, turn: [opp, ev.length - 1] };
}
