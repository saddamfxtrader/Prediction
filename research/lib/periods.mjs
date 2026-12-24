/* The three parts of the time, in order: 60 % to choose numbers on, 20 % to check them, 20 % kept for one last look. */
const DAY = 864e5, A = Date.UTC(2024, 11, 31), Z = Date.UTC(2026, 11, 1), n = (Z - A) / DAY, GAP = 4 * 36e5;
const at = (share) => A + Math.round(n * share) * DAY;
export const PERIODS = Object.freeze({ tune: { from: A, to: at(0.6) }, validate: { from: at(0.6) + GAP, to: at(0.8) }, final: { from: at(0.8) + GAP, to: Z }, seen: { from: A, to: at(0.8) } });
export const iso = (t) => new Date(t).toISOString().slice(0, 16);
