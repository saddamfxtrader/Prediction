/* The app's src/ copied to a folder with the plan's changes in it (lib/changes.mjs). The real src/ is only read. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO } from './moments.mjs';
import { ENGINE, LOOKS } from './changes.mjs';
/** → the folder of the changed copy of src/. Each change must find its text exactly once. */
export function build(look, to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'helper-')), 'src')) {
  fs.cpSync(path.join(REPO, 'src'), to, { recursive: true });
  fs.writeFileSync(path.join(path.dirname(to), 'package.json'), '{"type":"module"}');
  for (const [file, was, is] of [...ENGINE, ...LOOKS[look]]) {
    const f = path.join(to, file), s = fs.readFileSync(f, 'utf8');
    if (s.split(was).length !== 2) throw new Error(`${file}: found ${s.split(was).length - 1} times: ${was.slice(0, 90)}`);
    fs.writeFileSync(f, s.replace(was, () => is));
  }
  return to;
}
