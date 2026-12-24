/*
 * The changed copy's own behaviour, and what of the app's tests it would touch → data/check-engine.json.
 *   repaint   closes whose state, judged live with the candles there were then, is another one when read back from all candles later        → 0
 *   four      closes that say SETUP or ENTRY without all four cards ready, or have all four ready (power 4 or more, no entry yet) and say neither  → 0
 *   tests     the app's tests on the app as it is, and on the changed copy: those that fail there pin a word or a colour the plan changes
 *   node tools/check-engine.mjs <the folder of tools/models.mjs>
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, REPO } from '../lib/moments.mjs';
import { build } from '../lib/build.mjs';
import { PICK } from '../lib/changes.mjs';
import { C } from '../lib/market.mjs';
const src = build(PICK), home = path.dirname(src), { rsiHistory, pullbackHistory, shownAt, SETUP } = await import(pathToFileURL(path.join(src, 'analyzers/rsi.js')).href);
const closes = JSON.parse(fs.readFileSync(path.join(process.argv[2], 'closes.json'))), rows = pullbackHistory(rsiHistory(C.M5, 300_000), C.M15).rows, place = new Map(rows.map((r, i) => [r.t + 300_000, i]));
const out = { closes: closes.length, repaint: 0, four: 0 };
for (const x of closes) {
  const i = place.get(x.t), s = shownAt(rows, i), r = rows[i]; if (s.state !== x.plan.state || s.ago !== x.plan.ago) out.repaint++;
  const ready = r.side && r.side === r.E && r.depth >= SETUP.dip && r.candle && r.score >= 4, says = r.state === 'setup' || r.state === 'entry';
  if (says !== Boolean(ready && !['running', 'weak'].includes(r.state))) out.four++;
}
const test = (dir) => new Promise((ok) => execFile('sh', ['-c', 'node --test tests/*.test.js'], { cwd: dir, maxBuffer: 1e9 }, (e, o) => ok({ pass: +/^(?:#|ℹ) pass (\d+)/m.exec(o)[1], fail: +/^(?:#|ℹ) fail (\d+)/m.exec(o)[1], names: [...new Set([...o.matchAll(/^\s*(?:not ok \d+ - |✖ )(.*?)(?: \([\d.]+ms\))?$/gm)].map((m) => m[1]))].filter((n) => !/failing tests|\.test\.js$/.test(n)) })));
for (const f of fs.readdirSync(REPO)) if (!['src', '.git', 'mockups', 'package.json', 'node_modules'].includes(f)) fs.cpSync(path.join(REPO, f), path.join(home, f), { recursive: true });
fs.symlinkSync(path.join(REPO, 'mockups'), path.join(home, 'mockups')); fs.copyFileSync(path.join(REPO, 'package.json'), path.join(home, 'package.json'));
const [a, b] = await Promise.all([test(REPO), test(home)]); out.tests = { now: { pass: a.pass, fail: a.fail }, changed: b };
fs.writeFileSync(path.join(ROOT, 'data/check-engine.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
