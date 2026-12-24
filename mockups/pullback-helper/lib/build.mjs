/* The app before the plan (its last commit, BEFORE) in a temporary folder, as it was or with the plan's changes in it (lib/changes.mjs). The real src/ is not read: it has the look B since then. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { REPO } from './moments.mjs';
import { ENGINE, LOOKS } from './changes.mjs';
export const BEFORE = '075698b';
/** Folders of that commit put in a new one. */
export function before(what = 'src package.json', to = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-'))) {
  execSync(`git archive ${BEFORE} ${what} | tar -x -C "${to}"`, { cwd: REPO });
  return to;
}
/** → the folder of the changed copy of src/ (in `home`). Each change must find its text exactly once. */
export function build(look, home = undefined) {
  const to = path.join(before('src package.json', home), 'src');
  for (const [file, was, is] of [...ENGINE, ...LOOKS[look]]) {
    const f = path.join(to, file), s = fs.readFileSync(f, 'utf8');
    if (s.split(was).length !== 2) throw new Error(`${file}: found ${s.split(was).length - 1} times: ${was.slice(0, 90)}`);
    fs.writeFileSync(f, s.replace(was, () => is));
  }
  return to;
}
