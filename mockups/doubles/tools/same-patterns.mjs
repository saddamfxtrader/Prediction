/*
 * After the freeze one rule of the developing mark changed (openAt: a candle in the second top's
 * zone that a higher, still pending candle follows no longer hides the forming M). It cannot touch
 * the patterns themselves (H.pats: birth, confirmation, failure, void, end), which the test reads;
 * this proves it on the development data: the frozen engine (its file, by the sha256 in
 * data/freeze.json) and the engine now read every close of the whole development set, rolling
 * windows of 999 as the app does, and their patterns must be identical (only `open` may differ).
 * The frozen engine is lib/doubles.js (kept as it was frozen, for this check and tools/test.mjs);
 * the engine now is the app's, src/analyzers/doubles.js.
 *   node mockups/doubles/tools/same-patterns.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { group } from '../lib/candles.js';
import { doubleHistory as now } from '../../../src/analyzers/doubles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const frozenFile = process.argv[2] ?? path.join(here, '../lib/doubles.js');
const freeze = JSON.parse(fs.readFileSync(path.join(here, '../data/freeze.json')));
// the copy's imports may point elsewhere: its hash is checked with them pointed back as the mockup has them
const body = fs.readFileSync(frozenFile, 'utf8').replace(/from '[^']*\/src\//g, "from '../../../src/");
const sha = crypto.createHash('sha256').update(body).digest('hex');
if (sha !== freeze.files['mockups/doubles/lib/doubles.js']) throw new Error('that copy is not the frozen engine');
const { doubleHistory: then } = await import(pathToFileURL(path.resolve(frozenFile)).href);
const m5 = group(JSON.parse(fs.readFileSync(path.join(here, '../.data/dev.json'))).M1, 300_000);
let closes = 0, pats = 0, differ = 0, openDiffer = 0;
const t0 = performance.now();
for (let e = 999; e <= m5.length; e++) {
  const w = m5.slice(e - 999, e);
  const a = then(w), b = now(w);
  closes++;
  pats += a.pats.length;
  if (JSON.stringify(a.pats) !== JSON.stringify(b.pats) || a.t !== b.t || a.atr !== b.atr) differ++;
  if (JSON.stringify(a.open) !== JSON.stringify(b.open)) openDiffer++;
}
const out = { at: new Date().toISOString(), frozenSha256: sha, closes, patternsCompared: pats, closesWithDifferentPatterns: differ, closesWithDifferentDevelopingCandidate: openDiffer, seconds: +((performance.now() - t0) / 1000).toFixed(1) };
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(here, '../data/same-patterns.json'), JSON.stringify(out, null, 1));
process.exitCode = differ ? 1 : 0;
