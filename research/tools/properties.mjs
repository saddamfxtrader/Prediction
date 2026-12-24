/* node research/tools/properties.mjs [START|FINAL]: the properties of the score, tried on many pieces (Section 15 of the instruction). */
import { split } from '../lib/pool.mjs';
const cfgName = process.argv[2] ?? 'START', n = Number(process.argv[3] ?? 12);
const rs = await split(new URL('../lib/checks.mjs', import.meta.url).href, { cfgName, n }, { warm: 30 });
const add = (k) => rs.reduce((a, r) => a.map((x, i) => (i === 2 ? Math.max(x, r[k][2]) : x + r[k][i])), rs[0][k].map(() => 0));
for (const k of ['lookAhead', 'reload', 'mirror', 'scale', 'sums', 'bounds', 'mono', 'bad']) { const [a, b, g] = add(k); console.log(`${k.padEnd(10)} tried ${a}, wrong ${b}${g ? `, worst ${g.toExponential(2)}` : ''}`); }
console.log('limit', rs[0].lim.toFixed(2));
for (const w of [400, 500, 999]) { const x = rs.flatMap((r) => r.window[w]).sort((a, b) => a - b), q = (p) => x[Math.min(x.length - 1, Math.floor(p * x.length))].toFixed(2); console.log(`window ${w} against 28 days: n ${x.length}, over 2 points ${x.filter((v) => v > 2).length}, median ${q(0.5)}, 95% ${q(0.95)}, worst ${x.at(-1).toFixed(2)}`); }
for (const e of rs.flatMap((r) => r.examples).slice(0, 5)) console.log(JSON.stringify(e));
