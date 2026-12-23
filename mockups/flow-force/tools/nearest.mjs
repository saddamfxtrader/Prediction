/*
 * The search's best rule looked at closely on the learning years (the conditions of data/plan.json), its cuts frozen → data/nearest.json:
 * limits by days, the price twin, cuts moved by 20 %, each part alone and left out, the RSI engine's entries, the check half-year, the zero-fee months; the warning track's best the same;
 * and the references: the owner's clue 5-kha, volume of the last hour against the day (the RSI's PUSH under another name), dry against asleep.   node tools/nearest.mjs
 */
import { kept, readJson, writeJson, RSI_ROOT } from '../lib/candles.js';
import { market, real, twin, series, zeroFee } from '../lib/flow.js';
import { evidence } from '../lib/evidence.js';
import { bench, sheet, LEARN, known, KNOWN } from '../lib/search.js';
import { freeze, say, gapOf, mean, r2 } from '../lib/judge.js';

const F = readJson('search.json'), M = market('work'), R = kept('work-rows'), atr = kept('work-state', RSI_ROOT).atr, E = evidence(series(M, real(M), atr), R, atr), T = evidence(series(M, twin(M), atr), R, atr), B = bench(R), V = sheet(E, B), W = sheet(T, B);
const all = [...Array(R.n).keys()], inLearn = (t) => t >= LEARN[0] && t < LEARN[1] && !zeroFee(t), PART = { learn: inLearn, check: (t) => t >= LEARN[1], 'zero fee': zeroFee, ...Object.fromEntries([2021, 2022, 2023, 2024, 2025].map((y) => [y, (t) => inLearn(t) && new Date(t).getUTCFullYear() === y])) };
const rows = (which, part) => all.filter((k) => R[which][k] && PART[part](R.t[k]));
const show = (g) => { const { draws, ...x } = g; return x; };
function look(rule, good) { // good: 1 support, −1 warn
  const Z = freeze(rule, V), Y = freeze(rule, W), s = say(Z, E, R.n), y = say(Y, T, R.n), out = { rule, cuts: Z.parts.map((p) => `${p.name} ${p.tail} ${p.share}: ${r2(p.lo)} … ${r2(p.hi)}`), big: {}, entries: {} };
  for (const part of Object.keys(PART)) for (const [name, which] of [['big', 'big'], ['entries', 'ent']]) { const q = rows(which, part); if (q.length < 20) continue; const g = gapOf(R, q, (k) => s.word[k] === 1, (k) => s.word[k] !== 1); out[name][part] = { ...show(g), 'share %': r2((100 * g.n) / q.length) }; if (['learn', 'check'].includes(part)) { const t = gapOf(R, q, (k) => y.word[k] === 1, (k) => y.word[k] !== 1), d = g.draws.map((v, i) => v - t.draws[i]).sort(); out[name][part].twin = t.gap; out[name][part]['more than the twin, 95 %'] = [r2(d[25]), r2(d[974])]; out[name][part]['the opposite words'] = show(gapOf(R, q, (k) => s.word[k] === -1, (k) => s.word[k] !== -1)); out[name][part]['mean move after 3, 6, 12 candles, ATR gross: said / rest'] = ['m3', 'm6', 'm12'].map((c) => [r2(mean(R, q, (k) => s.word[k] === 1, c)), r2(mean(R, q, (k) => s.word[k] !== 1, c))]); } }
  const L = rows('big', 'learn'), gap = (Q) => { const x = say(Q, E, R.n).word; return gapOf(R, L, (k) => x[k] === 1, (k) => x[k] !== 1, 1).gap; };
  out['cuts moved'] = { 'shares × 0.8': gap(freeze({ ...rule, parts: rule.parts.map(([a, b, c]) => [a, b, 0.8 * c]) }, V)), 'shares × 1.2': gap(freeze({ ...rule, parts: rule.parts.map(([a, b, c]) => [a, b, Math.min(0.5, 1.2 * c)]) }, V)), 'values × 0.8': gap({ ...Z, parts: Z.parts.map((p) => ({ ...p, lo: 0.8 * p.lo, hi: 0.8 * p.hi })) }), 'values × 1.2': gap({ ...Z, parts: Z.parts.map((p) => ({ ...p, lo: 1.2 * p.lo, hi: 1.2 * p.hi })) }) };
  if (rule.parts.length > 1) out['without a part'] = Object.fromEntries(Z.parts.map((p, j) => [p.name, gap({ ...Z, parts: Z.parts.filter((_, i) => i !== j) })])); out['a part alone'] = Object.fromEntries(Z.parts.map((p) => [p.name, gap({ how: 'all', at: null, parts: [p] })]));
  if (rule.how === 'sum') out['right % by score'] = Object.fromEntries(['learn', 'check'].map((part) => [part, Object.fromEntries([-3, -2, -1, 0, 1, 2, 3].map((v) => { const q = rows('big', part).filter((k) => R.win[k] && s.score[k] === v); return [v, [q.length, r2((100 * q.filter((k) => R.win[k] > 0).length) / q.length)]]; }))]));
  return out;
}
const out = { support: look(F.support.best.rule), warn: look(F.warn.best.rule) };
// references: every one a try more
const ref = (name, yes) => ({ [name]: Object.fromEntries([['big', 'big'], ['entries', 'ent']].flatMap(([n, w]) => ['learn', 'check'].map((p) => [`${n} ${p}`, show(gapOf(R, rows(w, p), yes, (k) => !yes(k)))]))) }), qs = (f, p) => { const x = B.rows.map((k) => E[f][k]).filter(Number.isFinite).sort((a, b) => a - b); return x[Math.floor(p * x.length)]; };
const busy = qs('aw15', 0.75), rvM = qs('aw48', 0.5), dry = qs('dryMean', 0.5);
out.references = { ...ref('the clue 5-kha: the closing candle sold more than bought, yet closed the agreed way', (k) => E.turnRaw[k] < 0), ...ref('the last hour is the busiest quarter against the day (aw15)', (k) => E.aw15[k] >= busy), ...ref('the leg on 2.5 times normal volume or more', (k) => E.puVol[k] >= 2.5),
  ...ref('dry pullback in a busy market', (k) => E.dryMean[k] <= dry && E.aw48[k] >= rvM), ...ref('dry pullback in a sleeping market', (k) => E.dryMean[k] <= dry && E.aw48[k] < rvM), ...ref('heavy pullback in a busy market', (k) => E.dryMean[k] > dry && E.aw48[k] >= rvM), ...ref('heavy pullback in a sleeping market', (k) => E.dryMean[k] > dry && E.aw48[k] < rvM) };
{ // the busiest quarter by the RSI's own PUSH: is there anything left of aw15 inside each third of ATR now / usual?
  const L = rows('big', 'learn'), v = L.map((k) => R.imp[k]).sort((a, b) => a - b), c = [v[Math.floor(v.length / 3)], v[Math.floor((2 * v.length) / 3)]]; out['aw15 inside the thirds of ATR now / usual (the RSI PUSH)'] = [[-1, c[0]], [c[0], c[1]], [c[1], Infinity]].map(([a, b]) => { const q = L.filter((k) => R.imp[k] > a && R.imp[k] <= b); return { ATR: [r2(a), r2(b)], ...show(gapOf(R, q, (k) => E.aw15[k] >= busy, (k) => !(E.aw15[k] >= busy))) }; }); }
writeJson('nearest.json', out); for (const x of ['support', 'warn']) { const o = out[x]; console.log(x, JSON.stringify(o.rule), o.cuts.join(' | ')); for (const n of ['big', 'entries']) for (const [p, g] of Object.entries(o[n])) console.log(' ', n, p, JSON.stringify(g)); console.log('  ', JSON.stringify(o['cuts moved']), JSON.stringify(o['without a part']), JSON.stringify(o['a part alone']), JSON.stringify(o['right % by score'])); }
for (const [n, v] of Object.entries(out.references)) { console.log(n); for (const [p, g] of Object.entries(v)) console.log('   ', p, g.n, g.right, 'rest', g['rest right'], 'gap', g.gap, g['95 %'].join('..')); } console.log(JSON.stringify(out['aw15 inside the thirds of ATR now / usual (the RSI PUSH)']));
