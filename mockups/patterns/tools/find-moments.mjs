/*
 * Real moments of the kept candles (mockups/doubles/data/candles.json, the app's own engines) where
 * the chart shows each kind and state: a head & shoulders or flag developing, armed, confirmed,
 * done, failed, void, and an engulfing fresh and failed. For the pictures (docs, checks).
 *   node mockups/patterns/tools/find-moments.mjs   → data/moments.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeSim } from '../../trendlines/lib/sim.js';
import { modelsAt } from '../lib/pictures.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(here, '../../doubles/data/candles.json')));
const sim = makeSim(data), M5 = 300_000;
const first = Math.ceil(data.replayFrom / M5) * M5, lastT = data.M1.at(-1)[0] - 5 * 60_000;
const found = {}, counts = {};
let frames = 0;
for (let T = first; T <= lastT; T += M5) {
  for (const m of [2, 5]) {
    const ms = modelsAt(sim, T, m);
    frames++;
    const P = ms.patterns?.pat, E = ms.engulfing?.pat;
    const keys = [];
    if (P) keys.push(`${P.kind}-${P.st}${P.why ? `-${P.why}` : ''}${P.live ? `-live-${P.live}` : ''}`);
    if (E) keys.push(`eg-${E.st}`);
    if (P && E) keys.push(`both-${P.kind}`);
    if (ms.doubles?.pat) keys.push('doubles');
    for (const k of keys) {
      counts[k] = (counts[k] ?? 0) + 1;
      // keep a spread of examples per key: the one whose pattern is the most on the chart (its left end not too far back)
      const span = P ? (P.f ?? 0) : 0;
      (found[k] ??= []).push({ T: new Date(T).toISOString(), m, span, id: P?.id ?? E?.id });
    }
  }
}
const pick = Object.fromEntries(Object.entries(found).map(([k, xs]) => [k, xs.filter((x, i) => i % Math.max(1, Math.floor(xs.length / 6)) === 0).slice(0, 6)]));
fs.writeFileSync(path.join(here, '../data/moments.json'), JSON.stringify({ frames, counts, pick }, null, 1));
console.log('frames', frames);
console.log(Object.entries(counts).sort().map(([k, v]) => `${k}: ${v}`).join('\n'));
