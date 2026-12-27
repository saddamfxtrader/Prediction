/*
 * SMC Confluence, draft: the stored candles (tools/to-bin.py), and the draft's world as the app would have it at a moment. No network here.
 * Only candles from before 14 July 2026 are ever read (the days set aside are not even stored).
 */
import { readFileSync } from 'node:fs';
import { groupCandles } from '../../../src/analyzers/levels.js';
import { group } from '../../../tests/smcMoves.js';
import { enginesOf } from '../../../src/data/smcFeed.js';
import { MS } from './smcContext.mjs';
import { world } from './smcConfluence.mjs';

export const KEEP = 999, ASIDE = Date.UTC(2026, 6, 14), YEAR = Object.freeze({ from: Date.UTC(2025, 6, 1), to: Date.UTC(2026, 6, 1) });
const rowsOf = (name) => { const b = readFileSync(new URL(`../.data/${name}`, import.meta.url)); return new Float64Array(b.buffer, b.byteOffset, b.byteLength / 8); };
/** The candles of a file opened in from … to. */
function read(name, step, from, to) {
  const F = rowsOf(name), n = F.length / 7, a = Math.max(0, Math.round((from - F[0]) / step)), b = Math.min(n, Math.round((to - F[0]) / step)), out = new Array(Math.max(0, b - a));
  for (let i = a; i < b; i++) { const k = i * 7; out[i - a] = { t: F[k], o: F[k + 1], h: F[k + 2], l: F[k + 3], c: F[k + 4], v: F[k + 5], bv: F[k + 6] }; }
  if (out.length && out.at(-1).t >= ASIDE) throw new Error('days set aside'); return out;
}
/** BTC's M1, M5, M15 and daily candles, and ETH's M5, of from … to (UTC, whole days). */
export function candles(from, to) { const m1 = read('btc-m1.f64', MS.M1, from, to), m5 = group(m1, MS.M1, MS.M5), m15 = group(m5, MS.M5, MS.M15); return { m1, m5, m15, days: groupCandles(m15, MS.M15, MS.D1), eth: read('eth-m5.f64', MS.M5, from, to) }; }

/** What the app keeps at T: the last 999 finished candles of each timeframe (and the daily ones closed by then). */
export function windowAt(all, T, keep = KEEP) {
  const cut = (list, ms) => { const b = Math.floor((T - list[0].t) / ms); return list.slice(Math.max(0, b - keep), b); };
  return { m1: cut(all.m1, MS.M1), m5: cut(all.m5, MS.M5), m15: cut(all.m15, MS.M15), eth: all.eth && cut(all.eth, MS.M5), days: all.days && cut(all.days, MS.D1).slice(-62) };
}
/** What the app's own engines say at an M5 close of these lists (src/data/smcFeed.js): each worked out once. */
export const engines = enginesOf;
/** The draft's world of these lists, with the app's own engines beside it. more: histories, or engines left out. */
export const worldOf = (lists, more = {}) => world({ ...lists, ...engines(lists), ...more });
/** Only for what looks at many hours: without the level and the lines, which cost the most. */
export const lightWorld = (lists, more = {}) => world({ ...lists, ...more });
