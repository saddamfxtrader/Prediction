/* The rule chosen on 2021 .. Nov 2025 (data/winner.json). */
import { RULE } from './rule.js';
export const WINNER = { ...RULE, depth: 1, by: 'min7', points: { impulse: 1, m15: 1, kept: 2, reset: 2, back: 2, extreme: 2 }, limit: 8 };
