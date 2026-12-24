/*
 * What the plan's rules do on the archive's candles, run with the changed copy's own engine code (lib/changes.mjs), beside today's → data/measure.json, and
 * the pictures' typical day → data/day.json. "Right": within 30 minutes the price went 1 ATR the setup's way before 1 ATR the other way (mockups/rsi-pullback/tools/after.mjs), without costs.
 *   learn 2021-01 … 2025-11 · check 2025-12 … 2026-05 · old 2019 – 2020 (opened before by other work, so not a fresh test). Nothing of June 2026 or later is read here.
 *   node tools/measure.mjs <the folder mockups/rsi-pullback with its .data, .sealed and .work>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT } from '../lib/moments.mjs';
import { build, before } from '../lib/build.mjs';
import { PICK } from '../lib/changes.mjs';
const [, , from, tmp, part] = process.argv, DAY = 86_400_000, WARM = 1500, CHUNK = 12_000;
const K = await import(pathToFileURL(path.resolve(from, 'lib/candles.js')).href), U = Date.UTC;
const SPANS = { learn: ['work', U(2021, 0, 13), U(2025, 11, 1)], check: ['work', U(2025, 11, 1), U(2026, 5, 1)], old: ['sealed', U(2019, 0, 13), U(2021, 0, 1)] };
if (part) {
  const [set, k, of] = part.split(':'), five = K.load('M5', set), high = K.load('M15', set), after = K.kept(`${set}-after`), rows = [];
  const copies = { now: path.join(tmp, 'now/src'), plan: path.join(tmp, 'plan/src') }, A = {};
  for (const [id, root] of Object.entries(copies)) A[id] = { ...(await import(pathToFileURL(path.join(root, 'analyzers/rsi.js')).href)), ...(await import(pathToFileURL(path.join(root, 'analyzers/trend.js')).href)), ...(await import(pathToFileURL(path.join(root, 'analyzers/trendBias.js')).href)) };
  const chunks = Math.ceil((five.n - WARM) / CHUNK);
  for (let q = +k; q < chunks; q += +of) {
    const i0 = WARM + q * CHUNK, i1 = Math.min(five.n, i0 + CHUNK), a = i0 - WARM, list = K.objects(five, a, i1), T0 = list[0].t, m15 = K.objects(high, K.placeOf(high.t, T0 - 1000 * 900_000), K.placeOf(high.t, five.t[i1 - 1] + 300_000 - 900_000 + 1));
    if (m15.length < 1000) continue;
    const R = {}; for (const id of ['now', 'plan']) R[id] = A[id].pullbackHistory(A[id].rsiHistory(list, 300_000), m15).rows;
    const t5 = A.plan.trendHistory(list, 'M5').rows, skip = list.length - t5.length;
    for (let i = i0; i < i1; i++) { const n = R.now[i - a], p = R.plan[i - a], m = t5[i - a - skip], S = R.plan; if (!m) continue;
      const amb = (d) => m[d].phase === 'weakening' || m[d].phase === 'ending', d = p.side && p.side === p.E ? p.side : 0;
      const code = { entry: 1, setup: 2, pullback: 3, cancelled: 4 };
      // a SETUP is said anew when the picture did not show one just before
      const shown = p.state === 'setup' && S[i - a - 1]?.state !== 'setup' && !(S[i - a - 1]?.held);
      rows.push([five.t[i], code[n.state] ?? 0, code[p.state] ?? 0, shown ? 1 : 0, p.dir, p.dir > 0 ? after.up[i] : p.dir < 0 ? after.dn[i] : NaN, p.state === 'cancelled' || n.state === 'cancelled' ? 1 : 0,
        d, d && (['micro', 'middle', 'main'].some((x) => m[x].side !== d || amb(x))) ? 1 : 0, m.main.side, m.main.side && amb('main') ? 1 : 0, m.main.risk ? 1 : 0, n.state === 'pullback' && p.candle ? 1 : 0, n.state === 'cancelled' && n.reason === 'deep' ? 1 : 0, p.state === 'cancelled' && p.reason === 'deep' ? 1 : 0, five.c[i], n.dir > 0 ? after.up[i] : n.dir < 0 ? after.dn[i] : NaN]); }
  }
  fs.writeFileSync(path.join(tmp, `${part.replaceAll(':', '-')}.json`), JSON.stringify(rows)); process.exit();
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'measure-')); for (const f of ['now', 'plan']) fs.mkdirSync(path.join(work, f)); before(undefined, path.join(work, 'now')); build(PICK, path.join(work, 'plan'));
const jobs = [...[0, 1, 2].map((k) => `work:${k}:3`), 'sealed:0:1'];
await Promise.all(jobs.map((j) => new Promise((ok, no) => spawn(process.execPath, ['--max-old-space-size=3000', fileURLToPath(import.meta.url), from, work, j], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(j)) : ok())))));
const all = { work: [], sealed: [] }; for (const j of jobs) for (const r of JSON.parse(fs.readFileSync(path.join(work, `${j.replaceAll(':', '-')}.json`)))) all[j.split(':')[0]].push(r);
for (const l of Object.values(all)) l.sort((a, b) => a[0] - b[0]);
const pc = (a, b) => Math.round((1000 * a) / b) / 10, out = {};
for (const [id, [set, a, b]] of Object.entries(SPANS)) {
  const R = all[set].filter((r) => r[0] >= a && r[0] < b), days = Math.round((b - a) / DAY), perDay = (l) => { const n = new Int32Array(days); for (const r of l) n[Math.floor((r[0] - a) / DAY)]++; return n; };
  const race = (l, w = 5) => { const x = l.filter((r) => r[w] != null), y = x.filter((r) => r[w] > 0).length, z = x.filter((r) => r[w] < 0).length; return { n: l.length, perDay: Math.round((100 * l.length) / days) / 100, right: pc(y, y + z), of100: [Math.round((100 * y) / x.length), Math.round((100 * z) / x.length), 100 - Math.round((100 * y) / x.length) - Math.round((100 * z) / x.length)] }; };
  const anew = R.filter((r) => r[3]), entry = R.filter((r) => r[2] === 1), was = R.filter((r) => r[1] === 1), s = [...perDay(anew)].sort((x, y) => x - y), sd = perDay(anew), ed = perDay(entry), side = R.filter((r) => r[7]), main = R.filter((r) => r[9]);
  // warnings over a Main trend: how many had one when it ended, how long before, how many separate ones
  const ends = (w) => { let n = 0, told = 0, st = 0, b0 = 0; const lead = []; for (let i = 1; i < R.length; i++) { if (R[i][9] === R[i - 1][9]) continue; const m = R[i - 1][9], f = b0; b0 = i; if (!m || i - f < 10) continue; n++; let open = -1; for (let q = f; q < i; q++) { if (R[q][w]) { if (open < 0) { open = q; st++; } } else open = -1; } if (open >= 0) { told++; lead.push(i - open); } } lead.sort((x, y) => x - y); return { told: pc(told, n), before: lead[lead.length >> 1], perTrend: Math.round((100 * st) / n) / 100 }; };
  out[id] = { days, entryNow: race(was, 16), entry: race(entry), setup: race(anew), setupDay: { median: s[days >> 1], low: s[Math.floor(0.1 * days)], high: s[Math.floor(0.9 * days)], none: pc(s.filter((x) => !x).length, days) }, noEntry: pc([...perDay(was)].filter((x) => !x).length, days), nothing: pc([...sd].filter((x, i) => !x && !ed[i]).length, days),
    dipCloses: R.filter((r) => r[1] === 3).length, goodCandleHidden: pc(R.filter((r) => r[12]).length, R.filter((r) => r[1] === 3).length), tooDeep: { now: R.filter((r) => r[13]).length, plan: R.filter((r) => r[14]).length },
    warns: { now: pc(side.filter((r) => r[8]).length, side.length), plan: pc(side.filter((r) => r[11]).length, side.length) }, mainAmber: { now: pc(main.filter((r) => r[10]).length, main.length), plan: pc(main.filter((r) => r[11]).length, main.length) }, ends: { now: ends(10), plan: ends(11) } };
  console.log(id, JSON.stringify(out[id]));
}
fs.writeFileSync(path.join(ROOT, 'data/measure.json'), JSON.stringify(out, null, 1));
// the typical day: the newest day of the check months with the usual number of SETUPs, as many right as wrong
const [, a, b] = SPANS.check, med = out.check.setupDay.median, R = all.work;
for (let t = b - DAY; t >= a; t -= DAY) { const l = R.filter((r) => r[0] + 300_000 >= t && r[0] + 300_000 < t + DAY && r[3]); if (l.length !== med) continue; const y = l.filter((r) => r[5] > 0).length, z = l.filter((r) => r[5] < 0).length; if (Math.abs(y - z) > 1) continue;
  const five = K.load('M5', 'work'), i = K.placeOf(five.t, t); fs.writeFileSync(path.join(ROOT, 'data/day.json'), JSON.stringify({ day: t, bars: K.objects(five, i, i + 288).map((x) => [x.t, x.o, x.h, x.l, x.c]), setups: l.map((r) => ({ t: r[0], dir: r[4], win: r[5], c: r[15] })), entries: R.filter((r) => r[0] >= t && r[0] < t + DAY && r[2] === 1).map((r) => ({ t: r[0], dir: r[4], win: r[5], c: r[15] })) })); console.log('day', new Date(t).toISOString().slice(0, 10), y, 'right', z, 'wrong of', l.length); break; }
