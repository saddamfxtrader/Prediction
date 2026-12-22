/* One real day, candle by candle, as the app's card says it, and where the sound would have played → data/day.json.   node day.mjs [2026-12-10] */
import fs from 'node:fs'; import { makeSim } from '../../trendlines/lib/sim.js'; import { steps } from '../lib/rules.js';
const day = process.argv[2] ?? '2026-12-10', d = JSON.parse(fs.readFileSync(new URL('../../doubles/data/candles.json', import.meta.url))), sim = makeSim(d), list = [], M5 = 3e5, from = Date.parse(day);
for (let T = from - 6 * 36e5; T < from + 864e5; T += M5) { const { model } = sim.frame(T, 3), b = model.trend.bias, c = sim.finished('M5', T).at(-1).c; list.push({ t: T, c, side: b.side, sure: b.sure, confirmed: b.confirmed }); }
const out = steps(list).filter((x) => x.t >= from); fs.writeFileSync(new URL('../data/day.json', import.meta.url), JSON.stringify({ day, candles: out.map((x) => [x.t, x.c, x.side, x.sure, x.level, x.sound]) }));
console.log(out.filter((x) => x.sound).map((x) => new Date(x.t).toISOString().slice(11, 16) + (x.sound > 0 ? ' BULL' : ' BEAR')).join(', '), 'hint candles', out.filter((x) => x.level === 1).length, 'confirmed', out.filter((x) => x.level === 2).length);
