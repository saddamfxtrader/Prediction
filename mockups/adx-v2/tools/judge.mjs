/*
 * Does a layer stay? (data/plan-step2.json) node …/judge.mjs <layer> <base layer> <base id> : every kind of the layer with
 * its setting chosen on Train, against the base, on Validation. Prints a table and keeps it (data/judge-<layer>.json).
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, rng } from '../lib/candles.js';
import { setup } from '../lib/setup.js';
import { choose } from './choose.mjs';
import { kept, sum, split, lineOf, DEPTHS, TFS } from '../lib/research.js';
import { table, match, read, starts } from '../lib/line.js';
import { timing } from '../lib/score.js';
const [layer, bLayer, bId] = process.argv.slice(2), S = Object.fromEntries(TFS.map((tf) => [tf, setup(tf, { second: true })])), out = {}, mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const weeks = (s, line, truth) => { const [[a, b]] = s.P.val, w = Math.round(604_800_000 / (s.k.t[1] - s.k.t[0])), L = []; for (let i = a; i + w <= b; i += w) L.push(table(line, truth, [[i, i + w]])); return L; };
/** 95 % range of match(A) − match(B), the same weeks drawn for both. */
function range(A, B) { const r = rng(5), v = [], a = new Float64Array(9), b = new Float64Array(9); for (let j = 0; j < 1000; j++) { a.fill(0); b.fill(0); for (let x = 0; x < A.length; x++) { const w = Math.floor(r() * A.length); for (let i = 0; i < 9; i++) { a[i] += A[w][i]; b[i] += B[w][i]; } } v.push(match(a) - match(b)); } v.sort((x, y) => x - y); return [+v[25].toFixed(1), +v[974].toFixed(1)]; }
const good = (m, low, c) => (low > 0) || (c <= 0.9 && m >= -0.5);
for (const d of DEPTHS) {
  out[d] = [];
  const C = choose(layer, d), B = choose(bLayer, d)[bId], bl = Object.fromEntries(TFS.map((tf) => [tf, lineOf(bLayer, tf, d, bId)]));
  for (const x of Object.values(C)) {
    if (x.id === bId || x.id === 'layer 1' || x.id === 'layer 2' || x.id === 'present engine') continue;
    const R = TFS.map((tf) => {
      const s = S[tf], P = s.P.val, line = lineOf(layer, tf, d, x.id), a = read(table(line, s.truth[d], P)), b = read(table(bl[tf], s.truth[d], P)), T = timing(line, s.trends[d], s.k, P), U = timing(bl[tf], s.trends[d], s.k, P);
      const ci = range(weeks(s, line, s.truth[d]), weeks(s, bl[tf], s.truth[d])), diff = +(match(table(line, s.truth[d], P)) - match(table(bl[tf], s.truth[d], P))).toFixed(1), second = +(match(table(line, s.truthB[d], P)) - match(table(bl[tf], s.truthB[d], P))).toFixed(1);
      return { tf, ...a, diff, ci, second, per100: +starts(line, P).toFixed(2), sides: +(starts(line, P) / starts(bl[tf], P)).toFixed(2), gone: T.goneMean, late: +(T.goneMean / U.goneMean).toFixed(2), breaks: T.breaksPerTrend, unbroken: T.unbroken, right0: b.right };
    });
    // walk forward: chosen again on the quarters before, scored on the next one, against the base chosen the same way
    const walk = []; for (const tf of ['M5', 'M15']) { const Q = kept(layer, tf, d)[0].q.length; for (let q = 2; q < Q; q++) { const back = tf === 'M15' ? q : q, use = (t) => Array.from({ length: t === 'M15' ? (tf === 'M15' ? back : back + 4) : (tf === 'M15' ? Math.max(1, back - 4) : back) }, (_, j) => j); const m = choose(layer, d, { ids: [x.id], use })[x.id], n = choose(bLayer, d, { ids: [bId], use })[bId]; const a = sum(kept(layer, tf, d)[m.j].q, [q]), b = sum(kept(bLayer, tf, d)[n.j].q, [q]); walk.push(a.exact > b.exact || (a.per100 <= 0.9 * b.per100 && a.exact >= b.exact - 0.5) ? 1 : 0); } }
    // settings next to it: one number moved one step
    const all = kept(layer, 'M5', d).map((r, j) => ({ ...r, j })).filter((r) => r.id === x.id), keys = Object.keys(x.set), steps = Object.fromEntries(keys.map((k) => [k, [...new Set(all.map((r) => r.set[k]))].sort((p, q) => p - q)]));
    const near = all.filter((r) => { const o = keys.filter((k) => r.set[k] !== x.set[k]); return o.length === 1 && Math.abs(steps[o[0]].indexOf(r.set[o[0]]) - steps[o[0]].indexOf(x.set[o[0]])) === 1; }), gain = (j) => mean(TFS.map((tf) => sum(kept(layer, tf, d)[j].q, split(tf).val).exact - sum(kept(bLayer, tf, d)[B.j].q, split(tf).val).exact)), less = (j) => 1 - mean(TFS.map((tf) => sum(kept(layer, tf, d)[j].q, split(tf).val).per100 / sum(kept(bLayer, tf, d)[B.j].q, split(tf).val).per100));
    // half of the gain, in the way it was won: a better match, or fewer new sides at no worse a match
    const byMatch = R.filter((r) => r.ci[0] > 0).length >= 2, holds = (j) => (byMatch ? gain(j) >= gain(x.j) / 2 : less(j) >= less(x.j) / 2 && gain(j) >= -0.5), ng = near.map((r) => holds(r.j));
    // the grid's steps are wide (0.6 → 0.8 is a third): the kept line is also moved a little (tools/layerA.mjs: ±0.1, ±15 %)
    let small = null; if (x.id === 'two limits' && layer === '2') { const g0 = gain(x.j), l0 = less(x.j), b0 = (tf) => sum(kept(bLayer, tf, d)[B.j].q, split(tf).val); const J = kept('A', 'M5', d).map((r, j) => ({ r, j })).filter((o) => o.r.id.startsWith('small change')); small = J.map(({ r, j }) => { const g = mean(TFS.map((tf) => sum(kept('A', tf, d)[j].q, split(tf).val).exact - b0(tf).exact)), l = 1 - mean(TFS.map((tf) => sum(kept('A', tf, d)[j].q, split(tf).val).per100 / b0(tf).per100)); return { id: r.id, gain: +g.toFixed(1), fewer: +(100 * l).toFixed(0), keeps: byMatch ? g >= g0 / 2 : l >= l0 / 2 && g >= -0.5 }; }); }
    const rule = { ...(small ? { small: `${small.filter((o) => o.keeps).length} of ${small.length}` } : {}), better: R.filter((r) => good(r.diff, r.ci[0], r.sides)).length, walk: `${mean(walk).toFixed(2)}`, late: R.every((r) => r.late <= 1.25), second: R.filter((r) => r.second >= -1).length, won: byMatch ? 'match' : 'calm', near: ng.length ? +mean(ng.map((y) => (y ? 1 : 0))).toFixed(2) : null };
    out[d].push({ id: x.id, set: x.set, train: +(x.m - B.m).toFixed(1), rule, stays: rule.better >= 2 && +rule.walk > 0.5 && rule.late && rule.second >= 2 && (small ? small.filter((o) => o.keeps).length / small.length : (rule.near ?? 1)) >= 0.5, small, R });
  }
  console.log(`== ${d} (against ${bId})`);
  for (const o of out[d].sort((a, b) => mean(b.R.map((r) => r.diff)) - mean(a.R.map((r) => r.diff)))) console.log(o.stays ? 'STAYS' : '  –  ', o.id.padEnd(42), JSON.stringify(o.set).padEnd(36), 'match', o.R.map((r) => `${r.diff > 0 ? '+' : ''}${r.diff} [${r.ci}]`).join(' '), '| second', o.R.map((r) => r.second).join('/'), '| sides ×', o.R.map((r) => r.sides).join('/'), '| late ×', o.R.map((r) => r.late).join('/'), '|', JSON.stringify(o.rule));
}
fs.writeFileSync(path.join(ROOT, `data/judge-${layer}.json`), JSON.stringify(out));
