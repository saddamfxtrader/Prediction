/* node tools/density.mjs : how often each building block is born per day, 20 May – 30 June 2026, against Appendix B's table: the check that the definitions were read rightly. No price after an event is looked at. */
import { candles, lightWorld } from '../lib/data.mjs';
import { MS, breaksOf, volumeGapsOf, voidsOf } from '../lib/smcContext.mjs';
const A = Date.UTC(2026, 4, 20), B = Date.UTC(2026, 6, 1), D = (B - A) / MS.D1;
const W = lightWorld(candles(Date.UTC(2026, 3, 20), B)), out = {}, tfs = ['M1', 'M5', 'M15'];
W.breaks.M1.E = breaksOf(W.H.M1, 'E', W.disp.M1, W.gaps.M1); // (the engine asks only for M1's internal ones)
const n = (list, t) => list.filter((x) => t(x) >= A && t(x) < B).length / D, f = (x) => x.toFixed(x < 10 ? 1 : 0), row = (name, get) => (out[name] = Object.fromEntries(tfs.map((tf) => [tf, get(tf)])));
row('Displacement (1 candle)', (tf) => f(n(W.disp[tf].filter((d) => d && d.i0 === d.i1), (d) => W.X[tf].t[d.i1])));
row('Displacement (all)', (tf) => f(n(W.disp[tf].filter(Boolean), (d) => W.X[tf].t[d.i1])));
row('FVG', (tf) => f(n(W.gaps[tf].filter((g) => !g.implied), (g) => W.X[tf].t[g.i]))); row('Implied FVG', (tf) => f(n(W.gaps[tf].filter((g) => g.implied), (g) => W.X[tf].t[g.i])));
for (const s of ['I', 'E']) { row(`${s} CHoCH / BOS`, (tf) => ['choch', 'bos'].map((k) => f(n(W.breaks[tf][s].filter((b) => b.type === k), (b) => b.close))).join(' / '));
  row(`${s} CHoCH with displacement / and gap, %`, (tf) => { const l = W.breaks[tf][s].filter((b) => b.type === 'choch' && b.close >= A && b.close < B), p = (k) => Math.round((100 * l.filter(k).length) / l.length); return `${p((b) => b.disp)} / ${p((b) => b.shiftAt < Infinity)}`; });
  row(`${s} CHoCH that took the protected swing, %`, (tf) => { const l = W.breaks[tf][s].filter((b) => b.type === 'choch' && b.close >= A && b.close < B); return Math.round((100 * l.filter((b) => b.full).length) / l.length); }); }
for (const k of ['OB', 'BRK', 'MIT', 'IFVG', 'REJ', 'DEM', 'SUP']) row(k, (tf) => (W.zones[tf] ? f(n(W.zones[tf].filter((z) => z.kind === k), (z) => z.born)) : ''));
row('Volume imbalance', (tf) => f(n(volumeGapsOf(W.X[tf]), (g) => W.X[tf].t[g.i]))); row('Void', (tf) => f(n(voidsOf(W.X[tf]), (g) => W.X[tf].t[g.i1])));
console.table(out);
const s = W.sweeps.filter((w) => w.t >= A && w.t < B); console.log('sweeps a day', f(s.length / D), 'external', f(s.filter((w) => w.external).length / D), 'session', f(s.filter((w) => w.sessions.length).length / D), 'GRAB', s.filter((w) => w.kind === 'GRAB').length, 'SWEEP', s.filter((w) => w.kind === 'SWEEP').length, 'BREAK', W.broken.filter((b) => W.X.M5.t[b.i] >= A).length, '; M5 shifts a day', f(n(W.shifts, (b) => b.shiftAt)));
const X = W.X.M5, c = {}; for (let i = 0; i < X.n; i++) if (X.t[i] >= A) { const r = W.R5.sure[i]; c[r] = (c[r] ?? 0) + 1; } console.log('M5 range sure', c);
