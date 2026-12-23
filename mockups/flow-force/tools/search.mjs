/*
 * The selection of data/plan.json, on the real volumes and again from start to end on shuffled days. Learning years only.
 *   node tools/search.mjs            the real search → .work/search-real.json (every try) and data/search.json (needs the shuffles too, if they are there)
 *   node tools/search.mjs shuffles <from> <to>      the same search on shuffles number from .. to−1 → .work/shuffles-<from>.json (several can run side by side)
 */
import fs from 'node:fs';
import path from 'node:path';
import { kept, writeJson, ROOT, RSI_ROOT } from '../lib/candles.js';
import { market, real, twin, shuffled, series } from '../lib/flow.js';
import { evidence, NAMES, FAMILY } from '../lib/evidence.js';
import { bench, sheet, search } from '../lib/search.js';

export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const work = path.join(ROOT, '.work'), [what = 'real', from, to] = process.argv.slice(2);
const M = market('work'), R = kept('work-rows'), atr = kept('work-state', RSI_ROOT).atr, F = real(M);
const Tw = evidence(series(M, twin(M), atr), R, atr), good = bench(R), bad = bench(R, { good: -1 }), tG = sheet(Tw, good), tB = sheet(Tw, bad);
const brief = (x) => x && { rule: x.rule, value: x.value, z: x.z, gap: x.gap, share: x.share };

if (what === 'shuffles') {
  const out = [], file = path.join(work, `shuffles-${from}.json`);
  for (let q = +from; q < +to; q++) {
    const E = evidence(series(M, shuffled(M, F, rng(1000 + q)), atr), R, atr), a = search(good, sheet(E, good), tG), b = search(bad, sheet(E, bad), tB);
    out.push({ q, support: brief(a.best), warn: brief(b.best), single: a.single?.z ?? 0, tries: a.tries + b.tries });
    if (out.length % 10 === 0) fs.writeFileSync(file, JSON.stringify(out));
  }
  fs.writeFileSync(file, JSON.stringify(out)); console.log(file, out.length);
} else {
  const E = evidence(series(M, F, atr), R, atr), log = [], logW = [], a = search(good, sheet(E, good), tG, { log }), b = search(bad, sheet(E, bad), tB, { log: logW });
  fs.writeFileSync(path.join(work, 'search-real.json'), JSON.stringify({ log, logW }));
  // one year left out at a time: the whole search without it, its winner on it
  const left = good.names.map((y) => {
    const res = { year: y }; for (const [name, g] of [['support', 1], ['warn', -1]]) { const B = bench(R, { good: g, skip: y }), V = sheet(E, B), r = search(B, V, sheet(Tw, B)); const one = bench(R, { good: g, want: (t) => new Date(t).getUTCFullYear() === y && good.rows.some((k) => R.t[k] === t) });
      if (!r.best) { res[name] = null; continue; }
      const m = new Uint8Array(one.n), cuts = r.best.rule.parts.map(([f, tail, p]) => [f, tail === 'hi' ? 1 : -1, p, ...V.cut(f, p)]); one.rows.forEach((k, i) => { let s = 0; for (const [f, sg, p, lo, hi] of cuts) { const v = E[f][k], x = v >= hi && (p < 0.5 || v > lo) ? sg : v <= lo ? -sg : 0; s += r.best.rule.how === 'sum' ? x : +(x === 1); } m[i] = +(r.best.rule.how === 'sum' ? s >= r.best.rule.at : r.best.rule.how === 'any' ? s > 0 : s === cuts.length); });
      let n = 0, w = 0, W = 0; for (let i = 0; i < one.n; i++) { W += one.y[i]; if (m[i]) { n++; w += one.y[i]; } } res[name] = { rule: r.best.rule, learned: r.best.gap, n, of: one.n, gap: 100 * (w / n - (W - w) / (one.n - n)) }; }
    return res; });
  const S = fs.readdirSync(work).filter((f) => /^shuffles-\d+\.json$/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync(path.join(work, f)))), r3 = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(1000 * v) / 1000 : v)));
  const against = (name, best) => { const v = S.map((s) => s[name]?.value ?? 0).sort((x, y) => x - y), g = S.map((s) => s[name]?.gap ?? 0).sort((x, y) => x - y), q = (x, p) => x[Math.min(x.length - 1, Math.floor(p * x.length))]; return S.length ? { shuffles: S.length, 'found nothing': S.filter((s) => !s[name]).length, 'their winners: value 50, 95, 97.5 %': [q(v, 0.5), q(v, 0.95), q(v, 0.975)], 'their gaps 50, 95 %': [q(g, 0.5), q(g, 0.95)], 'beats % of them': (100 * v.filter((x) => x < (best?.value ?? 0)).length) / S.length } : null; };
  const singles = NAMES.map((f) => { const m = log.filter((x) => x.rule.parts.length === 1 && x.rule.parts[0][0] === f).sort((x, y) => Math.abs(y.z) - Math.abs(x.z))[0]; return m && { family: FAMILY[f], name: f, tail: m.rule.parts[0][1], cut: m.rule.parts[0][2], share: m.share, right: m.right, gap: m.gap, z: m.z, least: m.least, own: m.own, twin: m.twin }; });
  writeJson('search.json', r3({ rows: good.n, 'right %': (100 * good.W.reduce((x, y) => x + y, 0)) / good.n, years: Object.fromEntries(good.names.map((y, q) => [y, [good.N[q], (100 * good.W[q]) / good.N[q]]])), tries: { support: a.tries, warn: b.tries, 'left out years': 'not new rules', request: 16 },
    support: { best: a.best, families: a.families, next: a.next, against: against('support', a.best) }, warn: { best: b.best, families: b.families, next: b.next, against: against('warn', b.best) }, 'one year left out': left, 'every evidence, its most telling cut': singles }));
  console.log(JSON.stringify(r3({ best: a.best, against: against('support', a.best), warn: b.best, againstW: against('warn', b.best), left }), null, 1));
}
