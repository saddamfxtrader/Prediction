/* node tools/candles.mjs : M1, M5 and M15 of the seconds → .data/candles.json */
import fs from 'node:fs'; import { DIR, days, packed, candlesOf } from '../lib/data.mjs';
const out = { M1: [], M5: [], M15: [] }; for (const d of days()) { const P = packed(d), t0 = Date.parse(d); for (const [k, s] of [['M1', 60], ['M5', 300], ['M15', 900]]) out[k].push(...candlesOf(P, t0, s).map((b) => [b.t, b.o, b.h, b.l, b.c, b.v, b.bv])); }
fs.writeFileSync(`${DIR}candles.json`, JSON.stringify(out)); console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', '));
