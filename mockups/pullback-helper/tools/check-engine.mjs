/*
 * The changed copy's own behaviour, and what of the app's tests it would touch → data/check-engine.json.
 *   repaint   closes whose state, judged live with the candles there were then, is another one when read back from all candles later        → 0
 *   four      closes that say SETUP or ENTRY without all four cards ready, or have all four ready (power 4 or more, no entry yet) and say neither  → 0
 *   tests     the tests of the app before the plan, on it and on the changed copy: those that fail there pin a word or a colour the plan changes (Phase 2 wrote them anew)
 *   node tools/check-engine.mjs <the folder of tools/models.mjs>
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/moments.mjs';
import { build, before } from '../lib/build.mjs';
import { PICK } from '../lib/changes.mjs';
import { C } from '../lib/market.mjs';
const was = before('.'), home = before('.'), src = build(PICK, home), { rsiHistory, pullbackHistory, shownAt, SETUP } = await import(pathToFileURL(path.join(src, 'analyzers/rsi.js')).href);
const closes = JSON.parse(fs.readFileSync(path.join(process.argv[2], 'closes.json'))), rows = pullbackHistory(rsiHistory(C.M5, 300_000), C.M15).rows, place = new Map(rows.map((r, i) => [r.t + 300_000, i]));
const out = { closes: closes.length, repaint: 0, four: 0 };
for (const x of closes) {
  const i = place.get(x.t), s = shownAt(rows, i), r = rows[i]; if (s.state !== x.plan.state || s.ago !== x.plan.ago) out.repaint++;
  const ready = r.side && r.side === r.E && r.depth >= SETUP.dip && r.candle && r.score >= 4, says = r.state === 'setup' || r.state === 'entry';
  if (says !== Boolean(ready && !['running', 'weak'].includes(r.state))) out.four++;
}
const test = (dir) => new Promise((ok) => execFile('sh', ['-c', 'node --test tests/*.test.js'], { cwd: dir, maxBuffer: 1e9 }, (e, o) => ok({ pass: +/^(?:#|ℹ) pass (\d+)/m.exec(o)[1], fail: +/^(?:#|ℹ) fail (\d+)/m.exec(o)[1], names: [...new Set([...o.matchAll(/^\s*(?:not ok \d+ - |✖ )(.*?)(?: \([\d.]+ms\))?$/gm)].map((m) => m[1]))].filter((n) => !/failing tests|\.test\.js$/.test(n)) })));
const [a, b] = await Promise.all([test(was), test(home)]); out.tests = { now: { pass: a.pass, fail: a.fail }, changed: b };
fs.writeFileSync(path.join(ROOT, 'data/check-engine.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
