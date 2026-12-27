/* node tools/parity.mjs : lib/heat.mjs against tools/measure.py on every 7th minute of December 2025 and January 2026 (.data/said.json, tools/find.py) */
import fs from 'node:fs'; import { heatAt } from '../lib/heat.mjs';
const S = JSON.parse(fs.readFileSync(new URL('../.data/said.json', import.meta.url))), m1 = S.c.map((c, i) => ({ t: i * 60_000, c })); let worst = 0, side = 0;
for (const [i, h] of S.h) { const x = heatAt(m1.slice(Math.max(0, i - 998), i + 1)); worst = Math.max(worst, Math.abs(x - h)); if (Math.abs(x) >= 1 !== Math.abs(h) >= 1) side++; }
console.log(S.h.length, 'readings; farthest apart', worst.toExponential(1), '; hot in one only:', side); process.exit(worst < 1e-4 && !side ? 0 : 1);
