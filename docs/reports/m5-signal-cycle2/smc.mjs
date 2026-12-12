// SMC internal / external structure of the 300 finished M5 candles before each candle, with the
// app's own code (src/analyzers/structure.js), as src/session/context.js builds it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fractalStructure, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../../../src/analyzers/structure.js';
const rows = JSON.parse(readFileSync(process.argv[2], 'utf8')).map(([t, h, l, c]) => ({ t, h, l, c }));
const out = ['m5,iTrend,iBos,iChoch,eTrend,eBos,eChoch'];
for (let i = 1; i < rows.length; i++) {
  const sc = rows.slice(Math.max(0, i - 300), i).filter((b) => b.t < rows[i].t && b.t >= rows[i].t - 300 * 300000);
  const a = fractalStructure(sc, { strength: INTERNAL_PIVOT }), b = fractalStructure(sc, { strength: EXTERNAL_PIVOT });
  out.push([rows[i].t, a.trend, a.bos, a.choch, b.trend, b.bos, b.choch].join(','));
}
writeFileSync(process.argv[3], out.join('\n'));
console.log(out.length - 1);
