/*
 * What the FLOW of today says at the same closes (the request's table 5-ka): the app's own flowState on the 199 M5 candles its 999 M1 candles give.
 * Its side = the side its "bounce" backs, or HEAVY's own side: this gives the request's counts exactly (337 / 1,008 / 661 and 46 / 117 / 78).
 *    node tools/old-flow.mjs <work|old|now>  → .work/<set>-oldflow, printed for the learning parts
 */
import { kept, keep, load, placeOf, MS } from '../lib/candles.js';
import { market } from '../lib/flow.js';
import { FlowBaselines, flowSeries, flowState, FLOW_MS } from '../../../src/analyzers/volume.js';

const set = process.argv[2] ?? 'work', R = kept(`${set}-rows`), M = market(set), { m5, m15 } = M, NAMES = ['mixed', 'thin', 'fades', 'heavy', 'light', 'heavyPull', 'resumes', 'climax', 'absorbed'];
const quarters = Array.from({ length: m15.n }, (_, j) => ({ t: m15.t[j], o: m15.o[j], h: m15.h[j], l: m15.l[j], c: m15.c[j], v: m15.v[j], bv: m15.bv[j] })), B = new FlowBaselines(1e9).update(quarters), side = new Float64Array(R.n), state = new Float64Array(R.n).fill(-1), way = new Float64Array(R.n);
const memo = new Map(), expected = (t, ms) => { let e = memo.get(t); if (e === undefined) memo.set(t, (e = B.at(t, ms))); return e; };
for (let k = 0; k < R.n; k++) {
  const i = R.i[k], bars = []; for (let j = i - 198; j <= i; j++) bars.push({ t: m5.t[j], o: m5.o[j], h: m5.h[j], l: m5.l[j], c: m5.c[j], v: m5.v[j], bv: m5.bv[j] });
  const s = flowState(flowSeries(bars, FLOW_MS.M5, expected), 198); if (!s) continue;
  side[k] = (s.bounce?.dir ?? (s.state === 'heavy' ? s.side : 0)) * R.d[k]; state[k] = NAMES.indexOf(s.state); way[k] = s.side * R.d[k];
}
keep(`${set}-oldflow`, { side, state, way });
if (set === 'work') for (const which of ['ent', 'big']) for (const [name, a, b] of [['learn', 0, Date.UTC(2025, 11, 1)], ['check', Date.UTC(2025, 11, 1), Infinity]]) {
  const say = (f) => { let n = 0, w = 0, u = 0; for (let k = 0; k < R.n; k++) if (R[which][k] && R.t[k] >= a && R.t[k] < b && f(k)) { n++; if (R.win[k] > 0) w++; if (R.win[k]) u++; } return `${n} ${((100 * w) / u).toFixed(1)}%`; };
  console.log(which, name, 'all', say(() => true), '| backs', say((k) => side[k] > 0), '| points against', say((k) => side[k] < 0), '| nothing', say((k) => !side[k]), '| climax', say((k) => NAMES[state[k]] === 'climax'));
}
