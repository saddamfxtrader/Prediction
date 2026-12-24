/*
 * The numbers proposed after the research (research/README.md says why each one changed). Everything not named here is
 * the instruction's starting number. Written out in full, so no hidden halving: what is here is what is used.
 */
import { withCfg } from './structureScore.js';
export const CHANGES = Object.freeze({
  K: 50, minCandles: 400, graceMs: 60_000,
  rho: { mss: 0.6 }, // a strong CHoCH is already worth more by its Q
  dedupe: { slot: { M1: 1, M5: 1.5, M15: 1.5 }, item: { M1: 1, M5: Infinity, M15: Infinity } },
  q: { bodyScale: 2.6, penScale: 1.95 },
  m: { atBreak: false, fail: 0.5, F: { I: 3, E: 4 } },
  n: { chopBars: { I: 40, E: 160 } },
  c: {
    lim: { G4: [-0.075, 0.075], G5: [-0.075, 0.1], G7: [-0.1, 0.1], G8: [0, 0], G9: [0, 0] },
    prot: 0.05, power: 0.025, powerHi: { I: 2, E: 5 }, powerLo: { I: 1, E: 3 }, dur: 0.025,
    hh: 0.025, failSwing: -0.05, legUp: 0.02, legDown: -0.04, chain: [0, 0, 0.04, 0.06, 0.06, 0.03],
    withBos: 0.05, against: -0.1, withChoch: 0.06, turning: -0.025, turned: -0.05, low: 0.02, high: -0.03,
    htf: 0, wall: 0, sweep: 0, eq: 0, fvg: 0, obOk: 0, obLost: 0,
  },
  sweep: { w: 0, again: 0 },
  align: { all: 1, big: 1, order: 0, max: 1 },
});
export const FINAL = withCfg(CHANGES);
