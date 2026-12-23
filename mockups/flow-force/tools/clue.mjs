/*
 * The request's clue (5-kha: the closing candle goes the direction's way, its taker delta against it) on every part of the data → data/clue.json. Written after the sealed parts were
 * opened, only to show the clue's whole story, not to choose anything: by year; the same with the candle's body alike; by day-drawn limits on the unseen parts together.   node tools/clue.mjs
 */
import { kept, writeJson, RSI_ROOT } from '../lib/candles.js';
import { market, real, series, zeroFee } from '../lib/flow.js';
import { evidence } from '../lib/evidence.js';
import { gapOf, r2 } from '../lib/judge.js';
const rows = { ent: [], big: [] }, JUN = Date.UTC(2026, 5, 1), DEC = Date.UTC(2025, 11, 1);
for (const set of ['old', 'work', 'now']) { const M = market(set), R = kept(`${set}-rows`), E = evidence(series(M, real(M), kept(`${set}-state`, RSI_ROOT).atr), R, kept(`${set}-state`, RSI_ROOT).atr), at = new Map(Array.from(M.m5.t, (t, i) => [t, i])), atr = kept(`${set}-state`, RSI_ROOT).atr;
  for (let k = 0; k < R.n; k++) { if (set === 'now' && R.t[k] < JUN) continue; const i = at.get(R.t[k]) ?? at.get(R.t[k] - 300_000), y = new Date(R.t[k]).getUTCFullYear(), part = set === 'old' ? `${y} (sealed)` : set === 'now' ? '2026-06 .. 11 (sealed)' : R.t[k] >= DEC ? '2025-12 .. 2026-05 (check)' : zeroFee(R.t[k]) ? 'the zero-fee months' : `${y}`;
    const row = { t: R.t[k], win: R.win[k], yes: E.turnRaw[k] < 0, part, sealed: set !== 'work', body: Math.abs(M.m5.c[i] - M.m5.o[i]) / atr[i], busy: E.aw15[k] }; if (R.ent[k]) rows.ent.push(row); if (R.big[k]) rows.big.push(row); } }
const G = (list, yes = (r) => r.yes, no = (r) => !r.yes) => { const X = { t: list.map((r) => r.t), win: list.map((r) => r.win) }, { draws, ...g } = gapOf(X, list.map((_, i) => i), (i) => yes(list[i]), (i) => no(list[i])); return g; };
/** The same gap where the two kinds of candles have the same bodies: in five equal shares of the body, weighted by the smaller side. */
const alike = (list) => { const s = [...list].sort((a, b) => a.body - b.body), q = []; let w = 0, sum = 0; for (let j = 0; j < 5; j++) { const p = s.slice(Math.floor((j * s.length) / 5), Math.floor(((j + 1) * s.length) / 5)).filter((r) => r.win), y = p.filter((r) => r.yes), n = p.filter((r) => !r.yes), R = (l) => (100 * l.filter((r) => r.win > 0).length) / l.length; if (!y.length || !n.length) continue; const m = (y.length * n.length) / p.length; w += m; sum += m * (R(y) - R(n)); q.push([y.length, r2(R(y)), n.length, r2(R(n))]); } return { gap: r2(sum / w), 'by body, smallest first [n, right, n of the rest, right]': q }; };
const out = {}; for (const which of ['ent', 'big']) { const L = rows[which], o = (out[which === 'ent' ? 'RSI entries' : 'big sample'] = { parts: {} }); for (const p of [...new Set(L.map((r) => r.part))]) o.parts[p] = G(L.filter((r) => r.part === p)); const S = L.filter((r) => r.sealed); o['all the sealed parts together'] = { ...G(S), 'bodies alike': alike(S) }; o['everything together'] = { ...G(L), 'bodies alike': alike(L) }; }
writeJson('clue.json', out); for (const [n, o] of Object.entries(out)) { console.log(n); for (const [p, g] of [...Object.entries(o.parts), ...Object.entries(o).slice(1)]) console.log('  ', p.padEnd(32), g.n, g.right, '·', g['rest n'], g['rest right'], 'gap', g.gap, g['95 %'].join(' … '), g['bodies alike'] ? JSON.stringify(g['bodies alike']) : ''); }
