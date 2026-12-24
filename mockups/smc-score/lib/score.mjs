/* The score at any real moment of the archive, as the app would have it: the newest 999 finished candles of M1, M5 and M15 given to the
 * research's engine (research/lib/structureScore.js) with the proposed numbers (research/lib/final.js). Nothing is written by hand. */
import { prepare, scoreAt, SLOTS, TFS } from '../../../research/lib/structureScore.js';
import { FINAL } from '../../../research/lib/final.js';
import { finished } from '../../trendline-rows/lib/market.mjs';
export { FINAL, SLOTS, TFS };
/** The three steps of the strength: the 33rd and 67th percentiles of the real market (research/data/audit-FINAL.json: 56.2 and 65.2). */
export const STEPS = Object.freeze([56, 65]);
export const step = (s) => (s == null ? 0 : s < STEPS[0] ? 1 : s < STEPS[1] ? 2 : 3);
export const LIT = Object.freeze({ on: 55, off: 52, back: 60 });
/** missing: a timeframe whose candles have not come. detail: with the ledger. */
export function scoreNow(now, { missing = null, detail = false } = {}) {
  const asOf = Math.floor(now / 60_000) * 60_000, C = Object.fromEntries(TFS.map((tf) => [tf, tf === missing ? [] : finished(tf, asOf)])), P = prepare(C, FINAL), r = scoreAt(P, asOf, { detail });
  return { ...r, lit: litOf(P, asOf), step: step(r.strength) };
}
/** Which card is lit: on at 55, off again only under 52, read back over the last hour of M1 closes so that a reload gives the same. */
export function litOf(P, asOf) {
  let lit = 0;
  for (let k = LIT.back - 1; k >= 0; k--) {
    const r = scoreAt(P, asOf - k * 60_000); if (r.status !== 'ok') { lit = 0; continue; }
    if (lit && (lit > 0 ? r.bull : 100 - r.bull) < LIT.off) lit = 0;
    if (!lit) lit = r.bull >= LIT.on ? 1 : r.bull <= 100 - LIT.on ? -1 : 0;
  }
  return lit;
}
