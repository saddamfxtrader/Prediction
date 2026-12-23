/* How often the prototype's words are said, by year, and its raw numbers' shares (no result is read here): what CUTS of lib/engine.js were set by.   node tools/words.mjs <work|old|now> [spot|both]   (both: with BTCUSDT futures added, from 2020 on) */
import fs from 'node:fs';
import path from 'node:path';
import { load, ROOT } from '../lib/candles.js';
import { market, other, added, real } from '../lib/flow.js';
import { rsiHistory, pullbackHistory } from '../../../src/analyzers/rsi.js';
import { forces, memories, readAt } from '../lib/engine.js';
const [set = 'work', src = 'spot', p0 = '-1'] = process.argv.slice(2), part = Number(p0), PARTS = 4, STEP = 4000, WARM = 1200, five = load('M5', set), high = load('M15', set), N = five.n;
if (src === 'both' && part >= 0) { const M = market(set), F = added(real(M), other(M, load('F5', set))); five.v = F.m5.v; five.bv = F.m5.b; high.v = F.m15.v; high.bv = F.m15.b; } // where there were no futures yet: spot alone (not counted by the tools that read it)
const bar = (K, i) => ({ t: K.t[i], o: K.o[i], h: K.h[i], l: K.l[i], c: K.c[i], v: K.v[i], bv: K.bv[i] }), DUMP = path.join(ROOT, '.work', `${set}-${src === 'both' ? 'both-' : ''}words`);
if (part < 0) { const { spawn } = await import('node:child_process'); await Promise.all(Array.from({ length: PARTS }, (_, p) => new Promise((ok, no) => spawn('node', [process.argv[1], set, src, String(p)], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(`part ${p}`)) : ok())))));
  fs.writeFileSync(`${DUMP}.jsonl`, Array.from({ length: PARTS }, (_, p) => { const f = `${DUMP}.${p}`, s = fs.readFileSync(f, 'utf8'); fs.rmSync(f); return s; }).join('')); console.log('kept', `${DUMP}.jsonl`); process.exit(); }
const out = [], m15 = Array.from({ length: high.n }, (_, i) => bar(high, i)), chunks = Math.ceil((N - WARM) / STEP); let j0 = 0;
for (let c = Math.floor((part * chunks) / PARTS); c < Math.floor(((part + 1) * chunks) / PARTS); c++) {
  const a = c * STEP, b = Math.min(N, a + WARM + STEP), M5 = []; for (let i = a; i < b; i++) M5.push(bar(five, i));
  while (j0 < m15.length && m15[j0].t < M5[0].t - 900 * 900_000) j0++; let j1 = j0; while (j1 < m15.length && m15[j1].t <= M5.at(-1).t) j1++;
  const Q = m15.slice(j0, j1), P = pullbackHistory(rsiHistory(M5.map(({ t, o, h, l, c }) => ({ t, o, h, l, c })), 300_000), Q.map(({ t, o, h, l, c }) => ({ t, o, h, l, c }))); if (!P) continue;
  const F = forces(M5, Q), mem = memories(M5, P.rows);
  for (let i = WARM; i < M5.length; i++) { const r = P.rows[i]; if (!r.state) continue; const R = readAt(F, i, r, mem[i], P.H.atr[i]); out.push(JSON.stringify([R.t, R.state, R.dir, R.market, R.push, R.dip, R.back, R.now, ...['market', 'push', 'dip', 'give', 'back', 'd', 'now', 'them'].map((k) => (Number.isFinite(R.n[k]) ? +R.n[k].toFixed(4) : null)), r.depth, mem[i] ? i - mem[i].x : null, r.score])); }
}
fs.writeFileSync(`${DUMP}.${part}`, out.length ? `${out.join('\n')}\n` : '');
