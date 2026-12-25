/* What every engine said, by the app's own code. node collect.mjs days part parts | hours part parts → days<part>.json / hours<part>.json */
import fs from 'node:fs'; import { market } from '../score/data.mjs'; import { ctxOf } from '../ms2app/ctx.mjs'; import { random } from '../ms2app/rnd.mjs';
const S = '/home/user/Prediction/src/', { marketFacts } = await import(S + 'data/marketScoreFeed.js'), { trendHistory } = await import(S + 'analyzers/trend.js'), { trendBias } = await import(S + 'analyzers/trendBias.js'), { scoreHistory, scoreAt } = await import(S + 'analyzers/structureScore.js');
const [what, part, parts] = [process.argv[2], +process.argv[3], +process.argv[4]], A = Date.UTC(2025, 9, 1), N = 273, rnd = random(what === 'days' ? 4001 : 4002);
const starts = []; while (starts.length < 40) { const d = A + Math.floor(rnd() * N) * 864e5 + (what === 'days' ? 0 : Math.floor(rnd() * 24) * 36e5); if (!starts.includes(d)) starts.push(d); }
const out = []; let M = null, mk = null;
for (let i = part; i < 40; i += parts) { const T0 = starts[i], day = Math.floor(T0 / 864e5) * 864e5; if (mk !== day) { M = market(day, Math.min(Date.UTC(2026, 6, 1), day + 2 * 864e5)); mk = day; }
  const n = what === 'days' ? 288 : 60, step = what === 'days' ? 3e5 : 6e4; let ctx = null;
  for (let k = 0; k < n; k++) { const T = T0 + k * step, x = M.at(T); if (x.m1.at(-1).t !== T - 6e4) { out.push(null); continue; } if (!ctx || T % 3e5 === 0) ctx = ctxOf(T, x.m5);
    const L = { M1: x.m1, M5: ctx.history, M15: x.m15 }, tr = Object.fromEntries(Object.entries(L).map(([tf, l]) => [tf, trendHistory(l, tf)])), sc = Object.fromEntries([['M1', x.m1], ['M5', x.m5], ['M15', x.m15]].map(([tf, l]) => [tf, scoreHistory(l, tf)]));
    const f = marketFacts({ T, m1: x.m1, m15: x.m15, ctx, kept: { trend: (tf) => tr[tf], score: (tf) => sc[tf] } }); if (!f) { out.push(null); continue; }
    const c = trendBias({ M5: tr.M5.rows.at(-1), M15: tr.M15.rows.at(-1) }), q = scoreAt(sc, T, { detail: true }), by = {}; for (const it of q.ledger) { const y = (by[it.tf] ??= [0, 0]); y[it.side > 0 ? 0 : 1] += it.final; }
    out.push({ ...f, i, card: { side: c.side, why: c.why }, slots: { by, B: q.B, R: q.R } }); } }
fs.writeFileSync(`${what}${part}.json`, JSON.stringify(out)); console.log(what, part, out.length, out.filter((x) => !x).length);
