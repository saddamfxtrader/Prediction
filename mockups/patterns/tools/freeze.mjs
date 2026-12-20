/*
 * Pins the engines' rules and the test before the hold-out is read: the sha256 of every file the
 * test runs (the three engines in src/analyzers, their imports, the candle grouping, the test, the
 * plan) and the development result. tools/holdout.mjs refuses to run unless every file still has the
 * hash written here.
 *   node mockups/patterns/tools/freeze.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
export const PINNED = ['src/analyzers/headShoulders.js', 'src/analyzers/flags.js', 'src/analyzers/engulfing.js', 'src/analyzers/range.js', 'src/analyzers/structure.js',
  'mockups/doubles/lib/candles.js', 'mockups/patterns/tools/test.mjs', 'mockups/patterns/data/plan.json'];
export const hashOf = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
/** The plan's verdict on one engine's primary (real against all placebos): its 98.3% CI above 0. */
export const above = (x) => x.ci983[0] > 0;

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const out = path.join(here, '../data/freeze.json');
  if (fs.existsSync(path.join(here, '../data/holdout.json'))) throw new Error('the hold-out was already read: the freeze cannot change');
  const dev = JSON.parse(fs.readFileSync(path.join(here, '../data/test-dev.json')));
  const development = Object.fromEntries(['hs', 'flag', 'eg'].map((k) => [k, { primary: dev[k].ft.all,
    verdict: above(dev[k].ft.all) ? 'above placebo (98.3% CI above 0)' : 'not above placebo (98.3% CI includes or is below 0)' }]));
  const freeze = { at: new Date().toISOString(), files: Object.fromEntries(PINNED.map((f) => [f, hashOf(f)])), development };
  fs.writeFileSync(out, JSON.stringify(freeze, null, 1));
  console.log(JSON.stringify(freeze, null, 1));
}
