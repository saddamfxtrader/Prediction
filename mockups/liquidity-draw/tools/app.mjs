/* python3 -I tools/measure.py said ; node tools/app.mjs : the app's own engine and feed (src/) say the same as tools/measure.py, reading by reading. */
import fs from 'node:fs'; import { LiquidityFeed } from '../../../src/data/liquidityFeed.js'; import { groupCandles } from '../../../src/analyzers/levels.js';
const { candles, said } = JSON.parse(fs.readFileSync(new URL('../.data/said.json', import.meta.url))), m5 = candles.map(([t, o, h, l, c]) => ({ t: t * 1000, o, h, l, c, v: 1 })), m15 = groupCandles(m5, 3e5, 9e5), at = new Map(m5.map((b, i) => [b.t, i])), q = new Map(m15.map((b, i) => [b.t, i])); let bad = 0, n = 0, most = 0;
for (const [t, k, p, u, d, x, hi, lo] of said) {
  const T = (t - k) * 1000, i = at.get(T) ?? m5.length, M = Math.floor(T / 9e5) * 9e5, e = q.get(M) ?? m15.length; if (e < 484) continue; n++;
  const kept = m15.slice(Math.max(0, e - 999), e), state = { M15: { candles: kept, last: kept.at(-1).t } }, a = performance.now();
  const r = new LiquidityFeed({ structures: { state }, now: () => t * 1000 }).value({ live: true, ctx: { openTime: T, closed: m5.slice(Math.max(0, i - 999), i) }, running: { t: T, h: hi ?? p, l: lo ?? p, c: p } }); most = Math.max(most, performance.now() - a);
  const ok = x === null ? r === null : r && r.up === u && r.down === d && r.side === (x >= 50 ? 1 : -1) && r.pct === Math.min(99, Math.round(x >= 50 ? x : 100 - x)); if (!ok && bad++ < 5) console.log(new Date(t * 1000).toISOString(), k, p, u, d, x, JSON.stringify(r));
}
console.log(n, 'readings,', bad, 'differ; the slowest took', most.toFixed(1), 'ms'); if (bad || !n) process.exitCode = 1;
