/*
 * Chooses by data/plan-step2.json: node …/choose.mjs <layer> [id,id…] : per depth and kind (id) the setting with the best
 * mean match over the three timeframes on Train (within 1 point of it: the fewest new sides), then its Validation.
 */
import { kept, sum, split, choice, DEPTHS, TFS } from '../lib/research.js';
export function choose(layer, d, { ids = null, use = (tf) => split(tf).train, slack = 1 } = {}) {
  const R = TFS.map((tf) => kept(layer, tf, d)), kinds = {};
  R[0].forEach((r, j) => {
    if (ids && !ids.includes(r.id)) return;
    const s = R.map((x, q) => sum(x[j].q, use(TFS[q]))), m = s.reduce((a, x) => a + x.exact, 0) / 3, c = s.reduce((a, x) => a + x.per100, 0) / 3;
    (kinds[r.id] ??= []).push({ j, id: r.id, set: r.set, m, c });
  });
  return Object.fromEntries(Object.entries(kinds).map(([id, L]) => { const top = Math.max(...L.map((x) => x.m)); return [id, L.filter((x) => x.m >= top - slack).sort((a, b) => a.c - b.c)[0]]; }));
}
export const result = (layer, d, j, part) => TFS.map((tf) => sum(kept(layer, tf, d)[j].q, split(tf)[part]));
if (process.argv[1].endsWith('choose.mjs')) {
  const [layer, ids] = process.argv.slice(2);
  for (const d of DEPTHS) {
    console.log(`== ${d}`);
    if (!ids) choice(layer, d, Object.values(choose(layer, d)));
    for (const x of Object.values(choose(layer, d, { ids: ids?.split(',') })).sort((a, b) => b.m - a.m)) {
      const v = result(layer, d, x.j, 'val'), f = (k) => v.map((r) => r[k]).join('/');
      console.log(x.id.padEnd(16), JSON.stringify(x.set).padEnd(34), `Train ${x.m.toFixed(1)} · Val ${f('match')} (second ${f('second')}) right ${f('right')} wrong ${f('wrong')} false ${f('false')} per100 ${f('per100')}`);
    }
  }
}
