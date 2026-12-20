/*
 * Reads the sealed hold-out ONCE, with the rules data/freeze.json pinned: checks that the sealed file
 * is the one downloaded (data/sealed.json's sha256) and that every pinned file is unchanged, then
 * runs tools/test.mjs's run() on it and writes data/holdout.json. A second run only prints the
 * stored result: it never reads the hold-out again.
 *   node mockups/patterns/tools/holdout.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PINNED, hashOf, above } from './freeze.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const done = path.join(here, '../data/holdout.json');
if (fs.existsSync(done)) {
  console.log('already read once; the stored result:');
  console.log(fs.readFileSync(done, 'utf8'));
  process.exit(0);
}
const freeze = JSON.parse(fs.readFileSync(path.join(here, '../data/freeze.json')));
for (const f of PINNED) if (freeze.files[f] !== hashOf(f)) throw new Error(`changed since the freeze: ${f}`);
const sealed = JSON.parse(fs.readFileSync(path.join(here, '../data/sealed.json')));
const body = fs.readFileSync(path.join(root, sealed.file));
const sha = crypto.createHash('sha256').update(body).digest('hex');
if (sha !== sealed.sha256) throw new Error('the sealed file is not the one downloaded');
const { run } = await import('./test.mjs');
const out = { readAt: new Date().toISOString(), freezeAt: freeze.at, sealedSha256: sha, ...run(JSON.parse(body).M1) };
out.verdict = { rule: 'an engine is predictive only if its development 98.3% CI is above 0 AND its hold-out difference is above 0 with its own 98.3% CI above 0 (data/plan.json)' };
for (const k of ['hs', 'flag', 'eg']) {
  const dev = freeze.development[k].primary, ho = out[k].ft.all;
  out.verdict[k] = { development: dev, holdout: ho, predictive: above(dev) && ho.diffPP > 0 && above(ho) };
}
fs.writeFileSync(done, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
