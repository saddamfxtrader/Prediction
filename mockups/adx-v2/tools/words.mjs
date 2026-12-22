/* What the card's words are worth and how often each reason to wait is given. node …/words.mjs → data/words.json (needs tools/phases.mjs run) */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, MS, TFS } from '../lib/candles.js';
import { setup } from '../lib/setup.js';
import { pct } from '../lib/score.js';
import { reading, decide } from '../lib/moment.js';
import { PHASES } from '../lib/state.js';
const out = { words: {}, combos: {}, why: {} }, X = {}, S = {};
const row = (t, i) => { const o = 12 * i, z = X[t], d = (j) => ({ side: z[o + 4 * j], phase: PHASES[Math.abs(z[o + 4 * j + 2])] }); return { micro: d(0), middle: d(1), main: d(2) }; };
for (const tf of TFS) {
  S[tf] = setup(tf); const z = fs.readFileSync(path.join(ROOT, `.data/state-${tf}.i8`)); X[tf] = new Int8Array(z.buffer, z.byteOffset, z.length);
  const [a, b] = S[tf].P.val[0], t = S[tf].truth.main, c = {}, m = {}, sign = (x) => (x > 0 ? '▲' : x < 0 ? '▼' : '─');
  for (let i = a; i < b - 55; i++) { const w = reading(row(tf, i)), q = (c[w.word] ??= [0, 0, 0, 0, 0]); q[0]++;
    { const r = row(tf, i), g = r.main.side || r.middle.side || r.micro.side || 1, e = (m[[r.micro.side, r.middle.side, r.main.side].map((x) => sign(x * g)).join('')] ??= [0, 0, 0, 0, 0]); e[0]++; if (t[i] === g) e[1]++; if (t[i] === -g) e[2]++; let nx = 0; for (let j = i + 1; j <= i + 55 && !nx; j++) nx = X[tf][12 * j + 8] === r.main.side ? 0 : X[tf][12 * j + 8]; if (nx === g) e[3]++; else if (nx) e[4]++; }
    if (w.side) { if (t[i] === w.side) q[1]++; if (t[i] === -w.side) q[2]++; } if (w.word === 'SWING') { let nx = 0; for (let j = i + 1; j <= i + 55 && !nx; j++) nx = X[tf][12 * j + 8]; if (nx === w.side) q[3]++; else if (nx) q[4]++; } }
  out.combos[tf] = { ...m, n: b - 55 - a };
  out.words[tf] = Object.fromEntries(Object.entries(c).map(([w, q]) => [w, { share: pct(q[0], b - 55 - a), right: pct(q[1], q[0]), wrong: pct(q[2], q[0]), ...(w === 'SWING' ? { mainFollows: pct(q[3], q[0]), mainOther: pct(q[4], q[0]) } : {}) }]));
}
{ const k = S.M5.k, q = S.M15.k, [a, b] = S.M5.P.val[0], c = {}; let j = -1; for (let i = 0; i < b; i++) { while (j + 1 < q.n && q.t[j + 1] + MS.M15 <= k.t[i] + MS.M5) j++; if (i < a) continue; const d = decide({ M5: row('M5', i), M15: row('M15', j) }), w = d.side ? 'side' : d.why; c[w] = (c[w] ?? 0) + 1; } out.why = Object.fromEntries(Object.entries(c).map(([w, x]) => [w, pct(x, b - a)])); }
for (const tf of TFS) out.combos[tf] = Object.fromEntries(Object.entries(out.combos[tf]).map(([k, e]) => [k, { share: pct(e[0], out.combos[tf].n), right: pct(e[1], e[0]), wrong: pct(e[2], e[0]), nextSame: pct(e[3], e[0]), nextOther: pct(e[4], e[0]) }]).filter(([k]) => k !== 'n'));
fs.writeFileSync(path.join(ROOT, 'data/words.json'), JSON.stringify(out)); for (const t of TFS) console.log(t, JSON.stringify(out.words[t])); console.log(JSON.stringify(out.why));
