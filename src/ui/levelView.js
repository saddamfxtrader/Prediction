import { STRENGTH, strengthOf } from '../session/levelStrength.js';
import { srPosition } from './pipModel.js';

/*
 * What the dashboard SHOWS of the scored levels (src/session/levelStrength.js); the scores
 * themselves are not changed here. One place for the Levels list and both meters (the Master
 * Meter and the phone's floating window), so their numbers always agree.
 */

/** Zones scoring below this (the Very Weak category, "<30") are not shown anywhere. */
export const MIN_LEVEL_SCORE = STRENGTH.find((c) => c.key === 'weak').min;

/** The strength categories that are shown: the Levels list's colour key. */
export const SHOWN_STRENGTH = Object.freeze(STRENGTH.filter((c) => c.min >= MIN_LEVEL_SCORE));

/** Levels shown above and below the price (by price), or the strongest (by strength). */
export const LEVELS_EACH_SIDE = 8;
export const LEVELS_STRONGEST = 16;

/** The zones that are shown: a score of MIN_LEVEL_SCORE (Weak) or more. */
export const shownZones = (zones) => (zones ?? []).filter((z) => Number.isFinite(z?.score) && z.score >= MIN_LEVEL_SCORE);

/** One shown level as the meters use it: { score, key, price, label }, or null. */
const entry = (z) => (z ? { score: z.score, key: z.strength?.key ?? strengthOf(z.score)?.key ?? null, price: z.price, label: z.label ?? '' } : null);

/**
 * The nearest support and resistance among the shown zones, as the Levels list splits them:
 * above the price = resistance, at or below it = support; nearest = the smallest distance
 * from the price. Price crossing a zone turns its role by itself (it is read again every draw).
 * The meters read the same pair through LevelTracker below, which keeps a role while the price
 * only tests the level.
 * { support, resistance }: { score, key, price, label } each, null when none on that side.
 */
export function nearestLevels(zones, price) {
  const out = { support: null, resistance: null };
  if (!Number.isFinite(price)) return out;
  const best = { support: Infinity, resistance: Infinity };
  for (const z of shownZones(zones)) {
    if (!Number.isFinite(z.price)) continue;
    const side = z.price > price ? 'resistance' : 'support';
    const d = Math.abs(z.price - price);
    if (d < best[side]) {
      best[side] = d;
      out[side] = entry(z);
    }
  }
  return out;
}

/** Seconds the level triangle takes to go about two-thirds of the way to a new place. */
export const LEVEL_SMOOTH_SEC = 3;

/**
 * The nearest resistance and support under a meter (its R and S badges) and its level triangle,
 * calm when the price moves around a level. Two rules, one per cause of a jumping triangle:
 *
 *  1. A level keeps its role until the price has really broken it. Read plainly, a support
 *     the price dips $1 under is at once a resistance, and the triangle jumps from the S end
 *     to the R end; back above it, it jumps back, again and again while the price tests the
 *     level. Here it turns only as a break does on the chart: once the price is beyond it by
 *     more than `tol` (the timeframe's touch tolerance) and STAYS beyond it for `holdMs` (the
 *     timeframe's short window: M15 15 s, H1 30 s, H4 1 min, H8 2 min). Until then it is the
 *     level being tested: still the support (or resistance), the price AT it (the triangle at
 *     its end). Back on its side first = no break. A move through the next level too is a
 *     break at once (no level in between is skipped).
 *  2. The triangle follows its place smoothly (exponential, LEVEL_SMOOTH_SEC): about a third of
 *     the way in one second, so it never goes from one end to the other in a second, and the
 *     wobble of the price between two close levels shows as where the price sits on average.
 *     A level that really broke still turns the triangle round, over a few seconds.
 *
 * Shown only, as before: nothing here changes a score, the needle or the white triangle.
 */
export class LevelTracker {
  constructor({ holdMs = 30_000, smoothSec = LEVEL_SMOOTH_SEC } = {}) {
    this.holdMs = holdMs;
    this.tauMs = smoothSec * 1000;
    this.last = { support: null, resistance: null }; // prices of the levels shown last
    this.test = null;                                  // { price, role, since }: a level being tested from beyond
    this.pos = null;                                   // the triangle's place, −100 … +100
    this.t = null;
  }

  /**
   * zones: the scored zones (as for nearestLevels), price, t (ms), tol ($).
   * Returns { sr: { support, resistance } (as nearestLevels), level: srPosition() of that pair
   * with its smoothed `net`, or null }.
   */
  update(zones, price, t, tol = 0) {
    const sr = this.#pair(zones, price, t, tol);
    const now = srPosition(sr, price);
    if (!now) this.pos = null;
    else if (this.pos == null || !Number.isFinite(t) || !Number.isFinite(this.t)) this.pos = now.net;
    else this.pos += (now.net - this.pos) * (1 - Math.exp(-Math.max(0, t - this.t) / this.tauMs));
    this.t = t;
    return { sr, level: now && { ...now, net: this.pos } };
  }

  #pair(zones, price, t, tol) {
    const out = { support: null, resistance: null };
    if (!Number.isFinite(price)) {
      this.last = { support: null, resistance: null };
      this.test = null;
      return out;
    }
    const all = shownZones(zones).filter((z) => Number.isFinite(z.price));
    const above = all.filter((z) => z.price > price).sort((a, b) => a.price - b.price);
    const below = all.filter((z) => z.price <= price).sort((a, b) => b.price - a.price);
    // the last support is now above the price, or the last resistance at or below it, with no
    // level in between: it is being tested from beyond
    let held = null;
    if (this.last.support != null && above[0]?.price === this.last.support) held = { role: 'support', z: above[0], beyond: this.last.support - price };
    else if (this.last.resistance != null && below[0]?.price === this.last.resistance) held = { role: 'resistance', z: below[0], beyond: price - this.last.resistance };
    if (held) {
      const same = this.test?.price === held.z.price && this.test.role === held.role;
      const test = same ? this.test : { price: held.z.price, role: held.role, since: null };
      if (test.since == null && held.beyond > tol) test.since = t;
      if (test.since != null && t - test.since >= this.holdMs) { this.test = null; held = null; } // broken: roles by price
      else this.test = test;
    } else this.test = null;
    if (held?.role === 'support') Object.assign(out, { support: entry(held.z), resistance: entry(above[1]) });
    else if (held?.role === 'resistance') Object.assign(out, { support: entry(below[1]), resistance: entry(held.z) });
    else Object.assign(out, { support: entry(below[0]), resistance: entry(above[0]) });
    this.last = { support: out.support?.price ?? null, resistance: out.resistance?.price ?? null };
    return out;
  }
}

/**
 * The rows of the Levels list from scored zones (scoreZones(): highest price first) at `price`,
 * only the shown ones (MIN_LEVEL_SCORE and up) in both orders. mode 'price': `above` = the
 * LEVELS_EACH_SIDE nearest above the price, `below` = the LEVELS_EACH_SIDE nearest at or below
 * it (each still highest first); mode 'strength': `strongest` = the LEVELS_STRONGEST highest
 * scores, the nearer first on a tie. `nearest`: the shown zone nearest the price (its row is
 * marked), `all`: every shown zone.
 */
export function levelRows(zones, price, mode = 'price') {
  const all = shownZones(zones);
  const dist = (z) => Math.abs(z.price - price);
  let nearest = null;
  if (Number.isFinite(price)) for (const z of all) if (Number.isFinite(z.price) && (!nearest || dist(z) < dist(nearest))) nearest = z;
  if (mode === 'strength') {
    const strongest = [...all].sort((a, b) => b.score - a.score || dist(a) - dist(b)).slice(0, LEVELS_STRONGEST);
    return { all, above: [], below: [], strongest, nearest };
  }
  return {
    all,
    above: all.filter((z) => z.price > price).slice(-LEVELS_EACH_SIDE),
    below: all.filter((z) => z.price <= price).slice(0, LEVELS_EACH_SIDE),
    strongest: [],
    nearest,
  };
}
