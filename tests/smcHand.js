/* Hand-made candles for the tests of SMC Confluence (tests/smc*.test.js). Every one before the pattern has a range of 10, so ATR is 10 and every limit reads easily. */
import { scoreHistory } from '../src/analyzers/structureScore.js';
import { MS, displacementAt, gapsOf } from '../src/analyzers/smcContext.js';

export const T0 = Date.UTC(2026, 2, 2); // a Monday
/** A candle of [o, h, l, c, share the buyers took, volume]. */
const bar = (x, t) => { const [o, h, l, c, share = 0.5, v = 100] = x; return { t, o, h, l, c, v, bv: v * share }; };
/** n quiet candles about 1000, each 10 high, their bodies 2 and one way after the other. */
export const quiet = (n = 30, at = 1000) => Array.from({ length: n }, (_, i) => (i % 2 ? [at + 1, at + 5, at - 5, at - 1] : [at - 1, at + 5, at - 5, at + 1]));
export const list = (rows, tf = 'M5', from = T0) => rows.map((x, i) => bar(x, from + i * MS[tf]));
/** The other way round: every price about 1000, the takers' share too. */
export const flip = (rows) => rows.map(([o, h, l, c, share = 0.5, v = 100]) => [2000 - o, 2000 - l, 2000 - h, 2000 - c, 1 - share, v]);
export function columns(rows, tf = 'M5', from = T0) { const candles = list(rows, tf, from), H = scoreHistory(candles, tf), X = H.X, disp = Array.from({ length: X.n }, (_, i) => (i ? displacementAt(X, i) : null)); return { candles, H, X, disp, gaps: gapsOf(X, disp) }; }
/** A made-up break, as smcContext.mjs breaksOf gives it. */
export const brk = (X, { side = 1, type = 'bos', i, from, L, ext, extAt, shift = true, scope = 'I' }) => ({ side, type, scope, i, close: X.t[i] + X.ms, L, ext, extAt: extAt ?? from, full: false, order: 0, disp: null, gap: null, shiftAt: shift ? X.t[i] + X.ms : Infinity, leg: { side, t0: X.t[extAt ?? from], t1: X.t[i] + X.ms }, failAt: Infinity });
