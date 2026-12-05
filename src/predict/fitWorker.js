import { buildDataset } from './features.js';
import { evaluate } from './evaluate.js';

/**
 * Web Worker: builds the training rows from 1m bars and runs the walk-forward evaluation,
 * so the phone's page never freezes while the model is fitted (about a second of work).
 * message in: { bars: [[t,o,h,l,c,v,bv], …] }   message out: the evaluate() report.
 */
export function fitFromRows(packed) {
  const bars = packed.map(([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }));
  return evaluate(buildDataset(bars));
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = (e) => {
    try { self.postMessage({ ok: true, report: fitFromRows(e.data.bars) }); }
    catch (err) { self.postMessage({ ok: false, error: String(err?.message ?? err) }); }
  };
}
