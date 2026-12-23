/*
 * What the prototype's words are worth and how often they are said → data/words.json. The cuts were set by the shares alone (natural borders: as much as normal, as much as your side in the push);
 * then every word was measured once, on every part, so that nobody takes a word for a promise.   node tools/words-table.mjs [both]   (tools/words.mjs work, old, now first; both: with futures added → data/words-both.json, from February 2020 on)
 */
import fs from 'node:fs';
import path from 'node:path';
import { kept, load, writeJson, ROOT } from '../lib/candles.js';
import { zeroFee } from '../lib/flow.js';
import { LEARN } from '../lib/search.js';
import { gapOf, r2 } from '../lib/judge.js';
const BOTH = process.argv[2] === 'both', SINCE = BOTH ? Date.UTC(2020, 1, 1) : 0;
/** The verdict tried first and given up (it reads worse, not better, on the unseen entries): how many of the two things the textbooks call good are there, the other side not pushing in the dip and force in the closing candle. */
const verdict = (r) => { if (!r.dip || !r.back) return null; const a = r.dip === 'weak' || r.dip === 'held', b = r.back === 'strong' || r.back === 'quiet'; return a && b ? 'both' : a || b ? 'one' : 'none'; };
const PARTS = ['learn', 'check', 'sealed 2018-20', 'sealed 2026'], YEAR = (t) => (zeroFee(t) ? 'zero fee' : String(new Date(t).getUTCFullYear())), share = {}, X = Object.fromEntries(PARTS.map((p) => [p, { ent: [], big: [] }])), all = [];
for (const set of ['old', 'work', 'now']) {
  const M5 = load('M5', set), W = new Map(); for (const l of fs.readFileSync(path.join(ROOT, '.work', `${set}-${BOTH ? 'both-' : ''}words.jsonl`), 'utf8').trim().split('\n')) { const [t, state, dir, market, push, dip, back, now] = JSON.parse(l); if (t < SINCE || (set === 'now' && t < Date.UTC(2026, 5, 1))) continue; const r = { t, state, dir, market, push, dip, back, now }; r.verdict = state === 'entry' ? verdict(r) : null; W.set(t, r);
    if (!market) continue; const y = YEAR(t), S = ((share[state] ??= {})[y] ??= { n: 0 }); S.n++; for (const k of ['market', 'push', 'dip', 'back', 'now', 'verdict']) { const v = r[k]; if (v) { const o = (S[k] ??= {}); o[v] = (o[v] ?? 0) + 1; } } }
  const R = kept(`${set}-rows`); for (let k = 0; k < R.n; k++) { const w = W.get(M5.t[R.i[k]]); if (!w?.market) continue; const p = set === 'old' ? PARTS[2] : set === 'now' ? PARTS[3] : R.t[k] < LEARN[1] ? (zeroFee(R.t[k]) ? null : PARTS[0]) : PARTS[1]; if (!p) continue; const row = { t: R.t[k], win: R.win[k], ...w, verdict: verdict(w) }; if (R.ent[k]) X[p].ent.push(row); if (R.big[k]) X[p].big.push(row); }
}
const pct = {}; for (const [state, ys] of Object.entries(share)) { pct[state] = {}; for (const [y, S] of Object.entries(ys)) pct[state][y] = Object.fromEntries([['closes', S.n], ...Object.entries(S).filter(([k]) => k !== 'n').map(([k, o]) => { const n = Object.values(o).reduce((a, b) => a + b, 0); return [k, Object.fromEntries(Object.entries(o).sort().map(([w, c]) => [w, Math.round((100 * c) / n)]))]; })]); }
const G = (list, yes) => { if (list.length < 10 || !list.some(yes) || list.every(yes)) return null; const { draws, ...g } = gapOf({ t: list.map((r) => r.t), win: list.map((r) => r.win) }, list.map((_, i) => i), (i) => yes(list[i]), (i) => !yes(list[i])); return g; };
const WORDS = [['verdict', 'both'], ['verdict', 'one'], ['verdict', 'none'], ['push', 'heavy'], ['push', 'light'], ['dip', 'weak'], ['dip', 'even'], ['dip', 'strong'], ['dip', 'held'], ['dip', 'asleep'], ['back', 'strong'], ['back', 'quiet'], ['back', 'light'], ['market', 'busy'], ['market', 'quiet']], worth = {};
for (const [name, which] of [['RSI entries', 'ent'], ['big sample', 'big']]) { worth[name] = {}; for (const [k, v] of WORDS) { const o = (worth[name][`${k}: ${v}`] = {}); for (const p of PARTS) o[p] = G(X[p][which], (r) => r[k] === v); o['the sealed together'] = G([...X[PARTS[2]][which], ...X[PARTS[3]][which]], (r) => r[k] === v); } }
writeJson(BOTH ? 'words-both.json' : 'words.json', { 'share % by state and year': pct, 'right % with the word against without it': worth });
for (const s of ['none', 'waiting', 'pullback', 'entry', 'running', 'weak']) { console.log(s); for (const [y, o] of Object.entries(pct[s])) console.log('  ', y, JSON.stringify(o)); }
for (const [n, o] of Object.entries(worth)) { console.log(n); for (const [w, p] of Object.entries(o)) console.log('  ', w.padEnd(16), Object.values(p).map((g) => (g ? `${g.n} ${g.right} ${g.gap > 0 ? '+' : ''}${g.gap} [${g['95 %'].join(' ')}]` : '–')).join(' | ')); }
