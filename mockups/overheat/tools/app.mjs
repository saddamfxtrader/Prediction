/* python3 -I tools/find.py ; node tools/app.mjs : the app's own engine and feed (src/) say the same as tools/measure.py, on every 7th minute of December 2025 and January 2026. */
import fs from 'node:fs'; import { OverheatFeed } from '../../../src/data/overheatFeed.js'; import { heatAt } from '../../../src/analyzers/overheat.js';
const S = JSON.parse(fs.readFileSync(new URL('../.data/said.json', import.meta.url))), m1 = S.c.map((c, i) => ({ t: i * 60_000, c })); let far = 0, bad = 0, hot = 0, most = 0;
for (const [i, h] of S.h) {
  const candles = m1.slice(Math.max(0, i - 998), i + 1), t = m1[i].t + 60_000, a = performance.now(), r = new OverheatFeed({ structures: { state: { M1: { candles, last: m1[i].t } } }, now: () => t + 2000 }).value({ live: true }); most = Math.max(most, performance.now() - a); far = Math.max(far, Math.abs(heatAt(candles) - h));
  const ok = Math.abs(h) >= 1 ? r && r.side === (h > 0 ? -1 : 1) && Math.abs(r.heat - Math.abs(h)) < 1e-9 && r.t === t && r.from < m1[i].t : r === null; if (r) hot++; if (!ok && bad++ < 5) console.log(i, h, JSON.stringify(r));
}
console.log(S.h.length, 'readings,', hot, 'hot;', bad, 'differ; the farthest', far.toExponential(1), '; the slowest took', most.toFixed(1), 'ms'); if (bad || !hot) process.exitCode = 1;
