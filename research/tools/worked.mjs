/* node research/tools/worked.mjs: three real moments step by step, as tables → research/data/worked.md. Candles: mockups/trendlines/data/candles.json (in the repository; December 2026, after the time the numbers were chosen on). */
import fs from 'node:fs';
import { prepare, scoreAt, TFS, MS } from '../lib/structureScore.js'; import { FINAL } from '../lib/final.js';
const D = JSON.parse(fs.readFileSync(new URL('../../mockups/trendlines/data/candles.json', import.meta.url))), C = Object.fromEntries(TFS.map((tf) => [tf, D[tf].map(([t, o, h, l, c, v, , bv]) => ({ t, o, h, l, c, v, bv }))]));
const f = (x, n = 2) => x.toFixed(n), out = [];
for (const [name, at] of [['Trend', '2026-12-06T12:41Z'], ['Failed ভাঙন', '2026-12-18T11:06Z'], ['Range', '2026-12-08T14:06Z']]) {
  const asOf = Date.parse(at), kept = Object.fromEntries(TFS.map((tf) => { const n = Math.floor((asOf - C[tf][0].t) / MS[tf]); return [tf, C[tf].slice(Math.max(0, n - 999), n)]; })), r = scoreAt(prepare(kept, FINAL), asOf, { detail: true }), full = scoreAt(prepare(C, FINAL), asOf);
  const rows = r.ledger.filter((q) => q.final >= 1).sort((a, b) => b.final - a.final), rest = (s) => r.ledger.filter((q) => q.side === s && q.final < 1).reduce((a, q) => a + q.final, 0);
  out.push(`#### ${name}: ${at.replace('T', ' ').replace('Z', ' UTC')}`, '', '| Slot | দিক | ঘটনা | অবস্থা | W×ρ | Q | M বা τ | U | C | D | N | গুণফল | Dedupe | যোগ হলো |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const q of rows) out.push(`| ${q.slot} | ${q.side > 0 ? '▲' : '▼'} | ${q.type} | ${q.state} | ${f(q.base, 1)} | ${f(q.q)} | ${f(q.m)} | ${f(q.u)} | ${f(q.c)} | ${f(q.d)} | ${f(q.n)} | ${f(q.v)} | ×${f(q.dedupe ?? 1)} | **${f(q.final)}** |`);
  out.push(`| বাকি ছোটগুলো | ▲ | ${r.ledger.filter((q) => q.side > 0 && q.final > 0 && q.final < 1).length}টি | | | | | | | | | | | ${f(rest(1))} |`, `| বাকি ছোটগুলো | ▼ | ${r.ledger.filter((q) => q.side < 0 && q.final > 0 && q.final < 1).length}টি | | | | | | | | | | | ${f(rest(-1))} |`, '');
  const sum = (s) => r.ledger.filter((q) => q.side === s).reduce((a, q) => a + q.final, 0) + r.adjustments.filter((q) => q.side === s).reduce((a, q) => a + q.value, 0);
  out.push(`B = ${f(r.B)}, R = ${f(r.R)} (ledger-এর যোগফল ${f(sum(1))} ও ${f(sum(-1))}${r.adjustments.length ? ', cap সহ' : ''})`, '', `Bullish % = (${f(r.B)} + 50) ÷ (${f(r.B)} + ${f(r.R)} + 100) × 100 = ${f(r.bull)} → কার্ডে **▼ ${r.bearPct}% ▲ ${r.bullPct}%**, Strength = ${f(r.strength, 0)}`, '');
  if (Math.abs(full.bull - r.bull) > 1e-9) out.push(`(পুরো ইতিহাস দিলে ${f(full.bull, 3)})`, '');
}
fs.writeFileSync(new URL('../data/worked.md', import.meta.url), out.join('\n')); console.log(out.join('\n'));
