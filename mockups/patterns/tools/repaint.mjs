/*
 * No repaint on the development data. One long run over the whole history (every pattern ever
 * born, with its whole life) against the app's own window at every close (the last 999 finished M5
 * candles): every pattern the window holds must be the long run's pattern with the same points, and
 * its life up to that close the same (confirmed, ended, why); every pattern of the long run born
 * by that close, whose left end is well inside the window and that is still kept, must be in the
 * window. Also the time of one window's history (what the app pays once per candle).
 *   node mockups/patterns/tools/repaint.mjs [step=1] [--write]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hsHistory, HS_KEEP } from '../../../src/analyzers/headShoulders.js';
import { flagHistory, FL_KEEP } from '../../../src/analyzers/flags.js';
import { engulfHistory, EG_KEEP } from '../../../src/analyzers/engulfing.js';
import { group } from '../../doubles/lib/candles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(fs.readFileSync(path.join(here, '../../doubles/.data/dev.json')));
const m5 = group(D.M1, 300_000);
const stepN = Number(process.argv[2] ?? 1), W = 999, MARGIN = 60;
const E = {
  hs: { run: hsHistory, pts: ['fi', 'ai', 'm1', 'hi', 'm2', 'bi'], px: ['ap', 'p1', 'hp', 'p2', 'bp', 'h', 'a', 'tol'], born: (P) => P.born, left: (P) => P.fi,
    kept: (P, last) => P.end == null || last - P.end <= (P.st === 'void' ? HS_KEEP.void : HS_KEEP.end) },
  flag: { run: flagHistory, pts: ['fi', 'ti', 'bi'], px: ['fp', 'tp1', 'bp', 'w', 'L', 'a'], born: (P) => P.born, left: (P) => P.fi,
    kept: (P, last) => P.end == null || last - P.end <= (P.st === 'void' ? FL_KEEP.void : FL_KEEP.end) },
  eg: { run: engulfHistory, pts: ['i'], px: ['hi', 'lo', 'a'], born: (P) => P.i, left: (P) => P.i - 1, kept: (P, last) => last - P.i <= EG_KEEP.fresh },
};
const out = {};
for (const [name, X] of Object.entries(E)) {
  const long = X.run(m5, { all: true }).pats, byId = new Map(long.map((P) => [P.id, P]));
  let windows = 0, checks = 0, differ = 0, missing = 0, ms = 0;
  const bad = [];
  for (let e = W; e <= m5.length; e += stepN) {
    const base = e - W, last = e - 1;
    const t0 = performance.now();
    const Hw = X.run(m5.slice(base, e), {});
    ms += performance.now() - t0;
    windows++;
    const seen = new Set();
    for (const Pw of Hw.pats) {
      if (X.left(Pw) < MARGIN) continue;
      seen.add(Pw.id);
      checks++;
      const Pl = byId.get(Pw.id);
      const same = Pl && X.pts.every((k) => Pl[k] === Pw[k] + base) && X.px.every((k) => Pl[k] === Pw[k])
        && (Pw.ci == null ? Pl.ci == null || Pl.ci > last : Pl.ci === Pw.ci + base)
        && (Pw.end == null ? Pl.end == null || Pl.end > last : Pl.end === Pw.end + base && Pl.st === Pw.st && Pl.why === Pw.why)
        && (Pw.np === undefined || Pw.ci == null || (Pl.np === Pw.np && Pl.tp === Pw.tp));
      if (!same) { differ++; if (bad.length < 3) bad.push({ e, w: Pw, l: Pl }); }
    }
    for (const Pl of long) { // the long run's patterns that the window must hold
      if (X.born(Pl) > last || X.left(Pl) - base < MARGIN || seen.has(Pl.id)) continue;
      const lifeNow = { ...Pl, end: Pl.end != null && Pl.end <= last ? Pl.end : null };
      if (X.kept(lifeNow, last)) { missing++; if (bad.length < 3) bad.push({ e, missing: Pl }); }
    }
  }
  out[name] = { windows, checks, differ, missing, msPerWindow: +(ms / windows).toFixed(3) };
  console.log(name, out[name], bad.length ? JSON.stringify(bad).slice(0, 600) : '');
}
if (process.argv.includes('--write')) fs.writeFileSync(path.join(here, '../data/repaint.json'), JSON.stringify(out, null, 1));
