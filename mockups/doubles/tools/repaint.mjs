/*
 * No repaint, on the whole development set: at every close the engine reads only the newest 999
 * finished candles (as the app does after a page reload), and every pattern it reports must be
 * the very same as in one long run over all candles: the same points (left foot, tops, trough),
 * the same prices, the same state as of that close, the same confirming and ending candle.
 *   node mockups/doubles/tools/repaint.mjs [step=1]   → data/repaint.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { doubleHistory } from '../../../src/analyzers/doubles.js';
import { group } from '../lib/candles.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const m5 = group(JSON.parse(fs.readFileSync(path.join(here, '../.data/dev.json'))).M1, 300_000);
const full = doubleHistory(m5, { all: true });
const byId = new Map(full.pats.map((p) => [p.id, p]));
const KEPT = 999, step = Number(process.argv[2] ?? 1);
let windows = 0, comparisons = 0, differ = 0, missing = 0, ms = 0;
const geo = (p, off) => [p.fi + off, p.ai + off, p.mi + off, p.bi + off, p.ap, p.bp, p.np, p.tp].join(',');
for (let e = KEPT; e <= m5.length; e += step) {
  const t = performance.now();
  const H = doubleHistory(m5.slice(e - KEPT, e));
  ms += performance.now() - t; windows++;
  const off = e - KEPT, last = e - 1;
  for (const p of H.pats) {
    comparisons++;
    const f = byId.get(p.id);
    if (!f) { missing++; continue; }
    const st = f.end != null && f.end <= last ? f.st : f.ci != null && f.ci <= last ? 'confirmed' : 'armed';
    if (geo(p, off) !== geo(f, 0) || p.st !== st || (p.end != null && p.end + off !== f.end) || (p.ci != null && p.ci + off !== f.ci)) differ++;
  }
}
const out = { at: new Date().toISOString(), windows, comparisons, differ, missing, msPerWindow: +(ms / windows).toFixed(3) };
console.log(JSON.stringify(out));
fs.writeFileSync(path.join(here, '../data/repaint.json'), JSON.stringify(out, null, 1));
process.exitCode = differ || missing ? 1 : 0;
