import { STRENGTH, strengthOf } from '../session/levelStrength.js';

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

/**
 * The nearest support and resistance among the shown zones, as the Levels list splits them:
 * above the price = resistance, at or below it = support; nearest = the smallest distance
 * from the price. Price crossing a zone turns its role by itself (it is read again every draw).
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
      out[side] = { score: z.score, key: z.strength?.key ?? strengthOf(z.score)?.key ?? null, price: z.price, label: z.label ?? '' };
    }
  }
  return out;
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
