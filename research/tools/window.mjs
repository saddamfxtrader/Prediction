/* node research/tools/window.mjs: the newest 400 / 500 / 700 / 999 candles against 28 days, many moments (Section 15 "Window"). */
import { split } from '../lib/pool.mjs';
const rs = await split(new URL('../lib/windowJob.mjs', import.meta.url).href, { n: 60 });
for (const w of [400, 500, 700, 999]) { const x = rs.flatMap((r) => r[w]).sort((a, b) => a - b); console.log(w, `n ${x.length}, over 0.01: ${x.filter((v) => v > 0.01).length}, over 2: ${x.filter((v) => v > 2).length}, 99% ${x[Math.floor(0.99 * x.length)].toFixed(2)}, worst ${x.at(-1).toFixed(2)}`); }
