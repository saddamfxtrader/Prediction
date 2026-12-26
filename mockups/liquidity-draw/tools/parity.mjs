/* python3 -I tools/measure.py said ; node tools/parity.mjs : lib/pools.mjs says the same as tools/measure.py. */
import fs from 'node:fs'; import { drawOnLiquidity } from '../lib/pools.mjs'; import { groupCandles } from '../../../src/analyzers/levels.js';
const { candles, said } = JSON.parse(fs.readFileSync(new URL('../.data/said.json', import.meta.url))), m5 = candles.map(([t, o, h, l, c]) => ({ t: t * 1000, o, h, l, c, v: 1 })), m15 = groupCandles(m5, 3e5, 9e5), at = new Map(m5.map((b, i) => [b.t, i])), q = new Map(m15.map((b, i) => [b.t, i])); let bad = 0;
for (const [t, k, p, u, d, x, hi, lo] of said) {
  const T = (t - k) * 1000, i = at.get(T) ?? m5.length, M = Math.floor(T / 9e5) * 9e5, n = q.get(M) ?? m15.length, r = drawOnLiquidity({ m15: m15.slice(Math.max(0, n - 600), n), m5: m5.slice(i - 6, i), running: k ? { t: T, h: hi, l: lo } : null, price: p });
  const ok = x === null ? r === null : r && r.up.price === u && r.down.price === d && r.side === (x >= 50 ? 1 : -1) && r.pct === Math.min(99, Math.round(x >= 50 ? x : 100 - x)); if (!ok && bad++ < 5) console.log(new Date(t * 1000).toISOString(), k, p, u, d, x, JSON.stringify(r));
}
console.log(said.length, 'readings,', bad, 'differ'); if (bad) process.exitCode = 1;
