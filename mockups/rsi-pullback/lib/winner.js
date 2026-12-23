/* The rule chosen on 2021 .. Nov 2025 (data/winner.json). */
import { RULE } from './rule.js';
export const WINNER = { ...RULE, depth: 1, by: 'min7', points: { impulse: 1, m15: 1, kept: 2, reset: 2, back: 2, extreme: 2 }, limit: 8 };
/** The simplest rule beside it: the same gates and one strength, the ATR at least 1.75 times its 12-hour mean (data/opened.json; picked after the sealed years were open: not a winner). */
export const SIMPLE = { ...WINNER, points: { impulse: 1, m15: 0, kept: 0, reset: 0, back: 0, extreme: 0 }, limit: 3 };
