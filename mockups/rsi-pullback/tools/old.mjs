/*
 * The present engine (src/analyzers/rsi.js) at every M5 close, finished candles only, the newest 999 as the app: its M5 state for the comparison.
 *   → .work/<set>-old.f64: state (0 other, 1 pullback bounce confirmed, 2 pullback (watch), 3 exhausted, 4 weakening, 5 strong), dir, fuel
 *   node old.mjs [work|sealed]      (four processes, about four minutes for 'work')
 */
import { fork } from 'node:child_process';
import { load, objects, kept, keep, MS } from '../lib/candles.js';
import { rsiHistory, rsiReading, rsiModel } from '../../../src/analyzers/rsi.js';

const set = process.argv[2] ?? 'work', part = process.argv[3];
if (part == null) {
  const n = kept(`${set}-state`).n, step = Math.ceil(n / 4), all = { state: new Float64Array(n), dir: new Float64Array(n), fuel: new Float64Array(n).fill(NaN) };
  await Promise.all([0, 1, 2, 3].map((p) => new Promise((ok) => fork(process.argv[1], [set, String(p)]).on('exit', ok))));
  for (const p of [0, 1, 2, 3]) { const x = kept(`${set}-old-${p}`); for (const k of Object.keys(all)) all[k].set(x[k], p * step); }
  keep(`${set}-old`, all); console.log('kept', n);
} else {
  const s = kept(`${set}-state`), m5 = load('M5', set), step = Math.ceil(s.n / 4), a = step * +part, b = Math.min(s.n, a + step), list = objects(m5, Math.max(0, a - 998), b), off = Math.max(0, a - 998);
  const out = { state: new Float64Array(b - a), dir: new Float64Array(b - a), fuel: new Float64Array(b - a).fill(NaN) };
  for (let i = Math.max(a, 1000); i < b; i++) {
    const H = rsiHistory(list.slice(i - 998 - off, i + 1 - off), MS.M5); if (!H) continue;
    const m = rsiModel({ M5: rsiReading(H) }, { bias: s.E[i] }).m5, q = i - a;
    out.state[q] = m.bounce?.type === 'pb' && m.stage === 'conf' ? 1 : m.state === 'pullback' && m.stage === 'watch' ? 2 : m.state === 'exhausted' ? 3 : m.state === 'weakening' ? 4 : m.state === 'strong' ? 5 : 0;
    out.dir[q] = m.bounce?.dir ?? m.side; out.fuel[q] = m.fuel ?? NaN;
  }
  keep(`${set}-old-${part}`, out);
}
