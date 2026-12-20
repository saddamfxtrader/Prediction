/*
 * Finds the real moments the mockup shows (in data/candles.json's replay days), by what the engine
 * itself reads at each close and each minute of the running candle; never placed by hand.
 *   node mockups/doubles/tools/find-stories.mjs [--write]   → data/stories.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { doubleHistory, doubleReading } from '../../../src/analyzers/doubles.js';
import { efficiency } from '../../../src/analyzers/trendlines.js';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
import { makeSim } from '../../trendlines/lib/sim.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(fs.readFileSync(path.join(here, '../data/candles.json')));
const m5 = D.M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const m1 = D.M1.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const at1 = new Map(m1.map((b, i) => [b.t, i]));
const KEPT = 999, SHOWN = 30; // a pattern whose left foot is at most this many candles back fits the 16:9 chart (34 candles)
const iso = (t) => new Date(t).toISOString().slice(0, 16) + 'Z';

const outcome = new Map(doubleHistory(m5, { all: true }).pats.map((p) => [p.id, p.why])); // how each pattern ended (the clean examples went on to their move)
const frames = []; // every (close, minute)
for (let e = KEPT; e < m5.length; e++) {
  const T = m5[e].t + 300_000; // the running candle opens after the newest finished one
  if (T < D.replayFrom) continue;
  const H = doubleHistory(m5.slice(e - KEPT + 1, e + 1));
  let prev = null, run = null;
  const i0 = at1.get(T);
  for (let m = 1; m <= 5; m++) {
    const b = i0 != null ? m1[i0 + m - 1] : null;
    if (!b || b.t !== T + (m - 1) * 60_000) break;
    run = run ? { h: Math.max(run.h, b.h), l: Math.min(run.l, b.l), c: b.c } : { h: b.h, l: b.l, c: b.c };
    const R = doubleReading(H, run, prev);
    prev = R;
    frames.push({ T, m, e, H, R, er: efficiency(m5, e, 12) ?? 0 });
  }
}
const pick = {};
const best = (k, f, score, extra = {}) => { if (score > (pick[k]?.score ?? -Infinity)) pick[k] = { T: iso(f.T), m: f.m, score: +score.toFixed(3), id: f.R?.pat?.id ?? null, ...extra }; };
for (const f of frames) {
  const P = f.R?.pat;
  if (P) {
    const fits = P.f <= SHOWN;
    const tidy = (P.p1 - P.p2) + 0.0;
    if (P.st === 'confirmed' && fits && !P.live && P.ci != null && P.ci <= 2) best(P.s > 0 ? 'top' : 'bottom', f, 10 + (outcome.get(P.id) === 'hit' ? 3 : 0) - P.ci - Math.max(0, P.f - 24) * 0.5 + (f.m === 3 ? 0.5 : 0) + tidy * 0.05);
    if (P.st === 'failed' && fits && P.end <= 1) best('failed', f, 5 - P.end + (f.m === 3 ? 0.5 : 0) + tidy * 0.05);
    if (P.st === 'void' && fits && P.end <= 1 && P.why !== 'time') best('void', f, 5 - P.end + (P.why === 'over' ? 1 : 0) + (f.m === 3 ? 0.5 : 0));
    if (P.st === 'dev' && fits && P.p2 === -1) best('dev', f, 3 + tidy * 0.1 - P.f * 0.05);
    if (P.live === 'break' && P.st === 'armed' && fits) best('liveBreak', f, 3 - P.f * 0.05 + (f.m >= 3 ? 1 : 0));
  } else if (f.m === 3 && !f.H.pats.length && !f.H.open.some(Boolean)) best('chop', f, 1 - f.er);
}
// the life of one pattern: a second top seen forming, then armed, then confirmed, then done (all on the chart)
const byId = new Map();
for (const f of frames) {
  const P = f.R?.pat;
  if (!P) continue;
  const key = P.id.split('-')[0];
  const L = byId.get(key) ?? { states: new Set(), first: f, last: f, fmax: 0 };
  L.states.add(P.st + (P.live ? `:${P.live}` : ''));
  L.last = f; L.fmax = Math.max(L.fmax, P.f);
  byId.set(key, L);
}
for (const [key, L] of byId) {
  const has = (s) => L.states.has(s);
  const score = (has('dev') ? 2 : 0) + (has('armed') ? 1 : 0) + (has('armed:break') ? 2 : 0) + (has('confirmed') ? 1 : 0) + (has('done') ? 2 : 0) - Math.max(0, L.fmax - 34) * 0.2;
  if (score > (pick.life?.score ?? -Infinity)) pick.life = { first: iso(L.first.T), last: iso(L.last.T), key, states: [...L.states], score };
}
// a crowded moment: a pattern alive with a key level, a trendline and a CHoCH / BOS line on the chart (the full model)
const sim = makeSim(D);
const tlCache = new Map();
let tries = 0;
for (const f of frames) {
  const P = f.R?.pat;
  if (!P || !['armed', 'confirmed'].includes(P.st) || P.f > SHOWN || f.m !== 3) continue;
  if (++tries > 600) break;
  const { model, running } = sim.frame(f.T, f.m);
  if (!tlCache.has(f.T)) tlCache.set(f.T, trendlineHistory(sim.finished('M5', f.T)));
  const tl = trendlineReading(tlCache.get(f.T), running);
  const crowd = (model.level ? 1 : 0) + (tl?.lines?.length ? 1 : 0) + (model.chart.lines?.length ? 1 : 0) + (model.chart.ranges?.length ? 0.5 : 0);
  if (model.level && Math.abs(model.level.price - P.trp) / model.level.a < 1) best('crowd', f, crowd + 1, { crowd });
  else best('crowd', f, crowd, { crowd });
}
console.log(JSON.stringify(pick, null, 1));
if (process.argv.includes('--write')) fs.writeFileSync(path.join(here, '../data/stories.json'), JSON.stringify(pick, null, 1));
