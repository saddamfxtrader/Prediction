/* The draft became the app's own engine (Phase 3); what is here only says where it is, so that the tests and tools beside it are the engine's. The draft itself: commit 7ca92df. */
export * from '../../../src/analyzers/smcConfluence.js';
import { runFrom, runTo } from '../../../src/analyzers/smcConfluence.js';
/** The whole of the M5 closes a … b, every judgement worked out in full; each({ q, T, live, active, last, signals }) is called at every one of them, before the M1 closes after it. */
export function simulate(W, a, b, { each = null, minutes = true, until = Infinity } = {}) {
  const R = runFrom(W, a); if (!each) return runTo(W, R, b, { minutes, until, brief: false });
  for (let q = a; q <= b; q++) { runTo(W, R, q, { minutes, until: W.X.M5.t[q] + W.X.M5.ms, brief: false }); each({ q, T: R.t, live: R.live, active: R.active, last: R.last, signals: R.signals }); }
  return runTo(W, R, b, { minutes, until, brief: false });
}
