/*
 * Pins the engine's rules and the test before the hold-out is read: the sha256 of every file the
 * test runs (the engine, its imports from src/, the test, the plan) and the development result.
 * tools/holdout.mjs refuses to run unless every file still has the hash written here.
 *   node mockups/doubles/tools/freeze.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
export const PINNED = ['mockups/doubles/lib/doubles.js', 'mockups/doubles/lib/candles.js', 'mockups/doubles/tools/test.mjs', 'mockups/doubles/data/plan.json',
  'src/analyzers/range.js', 'src/analyzers/structure.js'];
export const hashOf = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const out = path.join(here, '../data/freeze.json');
  if (fs.existsSync(path.join(here, '../data/holdout.json'))) throw new Error('the hold-out was already read: the freeze cannot change');
  const dev = JSON.parse(fs.readFileSync(path.join(here, '../data/test-dev.json')));
  const freeze = { at: new Date().toISOString(), files: Object.fromEntries(PINNED.map((f) => [f, hashOf(f)])),
    development: { primary: dev.ft.all, verdict: dev.ft.all.ci95[0] > 0 ? 'above placebo (CI above 0)' : 'not above placebo (CI includes or is below 0)' } };
  fs.writeFileSync(out, JSON.stringify(freeze, null, 1));
  console.log(JSON.stringify(freeze, null, 1));
}
