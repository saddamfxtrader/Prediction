/* The moments of the mockups, by a rule and not by looks: the first one from 2026-12-11 on that fits. node …/moments.mjs → data/moments.json */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, load } from '../lib/candles.js';
import { statesOf } from '../lib/moment.js';
import { atrRef, measureTruth, truthOf } from '../lib/truth.js';
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, '../doubles/data/candles.json'))).M5, list = raw.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }));
const col = (j) => Float64Array.from(raw, (r) => r[j]), k = { tf: 'M5', n: raw.length, t: col(0), o: col(1), h: col(2), l: col(3), c: col(4), v: col(5) };
const real = load('M5'), truth = truthOf(k, atrRef(k), measureTruth(real, atrRef(real)).main).side; // the true Main (known afterwards), sized as in step 2
const { rows } = statesOf(list, 'M5'), off = raw.length - rows.length, at = (i) => rows[i - off], side = (d, i) => at(i)[d].side, W = 34, out = {};
const rules = {
  up: ['the true Main up for all 34 candles in the picture, the line ▲ in at least 30, Middle and Micro ▲', (i, w) => w.every((j) => truth[j] === 1) && w.filter((j) => side('main', j) === 1).length >= 30 && side('micro', i) === 1 && side('middle', i) === 1],
  down: ['the same for down', (i, w) => w.every((j) => truth[j] === -1) && w.filter((j) => side('main', j) === -1).length >= 30 && side('micro', i) === -1 && side('middle', i) === -1],
  pullback: ['Main on one side in all 34 and truly so, not ending, Middle with it, Micro against it', (i, w) => { const q = side('main', i); return q && truth[i] === q && w.every((j) => side('main', j) === q) && side('middle', i) === q && side('micro', i) === -q && at(i).main.phase !== 'ending'; }],
  flat: ['the true Main sideways for all 34, the line sideways in at least 26', (i, w) => w.every((j) => truth[j] === 0) && w.filter((j) => side('main', j) === 0).length >= 26],
  change: ['Main on the other side for 4 to 9 candles, its former side in the picture too', (i, w) => { const { side: q, age } = at(i).main; if (!q || age < 4 || age > 9) return false; let j = i - age - 1; while (j > w[0] && !side('main', j)) j--; return side('main', j) === -q && j > w[8]; }],
  fast: ['a FAST CHANGE of Main in the last 14', (i, w) => w.slice(-14).some((j) => at(j).main.fast)],
};
for (const [id, [rule, fits]] of Object.entries(rules)) for (let i = raw.findIndex((r) => r[0] >= Date.parse('2026-12-11T00:00Z')); i < raw.length - 60; i++) if (fits(i, Array.from({ length: W }, (_, j) => i - W + 1 + j))) { out[id] = { t: raw[i][0] + 300_000, at: new Date(raw[i][0] + 300_000).toISOString().slice(0, 16), rule }; break; }
fs.writeFileSync(path.join(ROOT, 'data/moments.json'), JSON.stringify(out, null, 1)); console.log(Object.entries(out).map(([k2, x]) => `${k2} ${x.at}`).join('\n'));
