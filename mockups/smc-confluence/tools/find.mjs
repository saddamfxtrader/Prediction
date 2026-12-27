/* node tools/find.mjs : which other engines of the app speak at the draft's signals of the year, to choose real moments for the pictures (the crowded ones too). Nothing here looks at prices after a moment. */
import { readFileSync } from 'node:fs';
import { modelsAt } from '../../midline/lib/app.mjs';
import { candles, windowAt, worldOf } from '../lib/data.mjs';
import { MS } from '../lib/smcContext.mjs';
import { smcAt } from '../lib/smcConfluence.mjs';
const { list } = JSON.parse(readFileSync(new URL('../data/year.json', import.meta.url))), want = process.argv.slice(2), at = want.length ? want.map((s) => Date.parse(`${s}Z`)) : list.map((s) => s.t);
const all = candles(Math.min(...at) - 45 * MS.D1, Math.max(...at) + MS.D1);
for (const t of at) {
  const T = Math.ceil(t / MS.M5) * MS.M5, w = windowAt(all, T), a = smcAt(worldOf(w), T), c = w.m5.at(-1).c, C = { M1: w.m1, M5: w.m5, M15: w.m15 };
  const { wide: m } = modelsAt(C, [{ t: T, o: c, h: c, l: c, c, v: 1, bv: 0.5 }], T + 5000);
  const say = [m.dip && `DIP${m.dip.chase ? ' CHASE' : ''}`, m.five && `FIVE ${m.five.grade}`, m.patterns && 'PATTERN', m.doubles && 'DOUBLE', m.engulfing && 'ENGULF', m.trendlines && 'LINES', m.level && 'LEVEL'].filter(Boolean).join(' ');
  console.log(new Date(T).toISOString().slice(0, 16), a.stage.padEnd(8), (a.full ? '10/10 ' : '') + a.signal.padEnd(11), a.model?.slice(0, 4) ?? '-', a.side > 0 ? '▲' : a.side < 0 ? '▼' : '-', `${a.passed}/10`, `B${a.bull}`, `${a.matched}/${a.total}`, a.poi ? `${a.poi.tf} ${a.poi.kind} ${a.poi.state}` : '-', a.sweep ? `SW ${a.sweep.names}` : '', a.waits ?? '', a.veto ? `VETO ${JSON.stringify(a.veto)}` : '', '|', say);
}
