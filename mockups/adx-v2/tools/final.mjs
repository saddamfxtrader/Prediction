/*
 * The final test (data/plan-final.json): the app's own trend engine and card, and those before them, on candles never read before.
 *   node …/final.mjs check   the same on Validation: must give the numbers of steps 2 and 3 → data/final-check.json
 *   node …/final.mjs open    ONCE, on the sealed part → data/final.json (refused when that is there, or when the engine is not committed)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { trendHistory, TREND_DEPTHS as DEPTHS, TREND_WARM } from '../../../src/analyzers/trend.js';
import { trendBias, trendWord } from '../../../src/analyzers/trendBias.js';
import { trendTools, trendNets, trendReading, TREND_BEHIND } from '../before/trend.js';
import { ROOT, MS, TFS, GAP, load, objects } from '../lib/candles.js';
import { atrRef, measureTruth, truthOf, runs, median } from '../lib/truth.js';
import { truth2 } from '../lib/setup.js';
import { table, match, read } from '../lib/line.js';
import { counts, shares, timing, stability, after, boot, pct } from '../lib/score.js';

const SELF = fileURLToPath(import.meta.url), SIZE = { micro: 7, middle: 26, main: 110 }, ENGINE = ['trend.js', 'trendLife.js', 'trendBias.js', 'structure.js', 'range.js'].map((f) => `src/analyzers/${f}`), REPO = path.join(ROOT, '../..');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** Every candle to the end of the scored part, and where that part begins. */
function candles(tf, open) {
  const k = load(tf);
  if (!open) return { k, from: k.t.findIndex((t) => t >= Date.UTC(2025, 11, 1)) };
  const raw = fs.readFileSync(path.join(ROOT, '.sealed', `${tf}.f64`)), seal = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sealed.json')))[tf];
  if (sha(raw) !== seal.sha256) throw new Error(`${tf}: not the sealed candles`);
  const x = new Float64Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), m = x.length / 6, all = { tf, n: k.n + m };
  ['t', 'o', 'h', 'l', 'c', 'v'].forEach((key, j) => { const a = new Float64Array(k.n + m); a.set(k[key]); for (let i = 0; i < m; i++) a[k.n + i] = x[6 * i + j]; all[key] = a; });
  if (all.t[k.n] - all.t[k.n - 1] !== MS[tf]) throw new Error(`${tf}: a gap before the final part`);
  return { k: all, from: k.n };
}

/** One timeframe: the app's states (columns), the old engine's numbers, both scored. */
function measure(tf, open) {
  const { k, from } = candles(tf, open), a = from + GAP, V = [[a, k.n]], ref = atrRef(k), yard = measureTruth(k, ref), start = from - 2000;
  const rows = trendHistory(objects(k, start, k.n), tf).rows, base = start + TREND_WARM, col = {}, old = {}, out = { tf, from: new Date(k.t[a]).toISOString(), to: new Date(k.t[k.n - 1]).toISOString(), candles: k.n - a };
  if (rows[0].t !== k.t[base]) throw new Error('rows');
  DEPTHS.forEach((d) => { col[d] = { side: new Int8Array(k.n), v: new Float64Array(k.n), level: new Int8Array(k.n), phase: new Array(k.n), fast: new Int8Array(k.n) }; old[d] = new Float64Array(k.n); });
  rows.forEach((r, i) => DEPTHS.forEach((d) => { const c = col[d], j = base + i; c.side[j] = r[d].side; c.v[j] = r[d].v; c.level[j] = r[d].level; c.phase[j] = r[d].phase; c.fast[j] = r[d].fast; }));
  const dir = new Int8Array(k.n), one = (v) => (v == null ? null : { bull: Math.max(0, v), bear: Math.max(0, -v) });
  for (let p = from; p < k.n; p += 6000) for (const r of trendNets(trendTools(objects(k, p - TREND_BEHIND, Math.min(k.n, p + 6000))), { from: k.t[p] })) { const j = from + Math.round((r.t - k.t[from]) / MS[tf]); DEPTHS.forEach((d) => { old[d][j] = r[d] ?? 0; }); dir[j] = trendReading({ micro: one(r.micro), middle: one(r.middle), main: one(r.main) })?.dir ?? 0; }
  const oldSide = (d) => Int8Array.from(old[d], (x) => (x >= 15 ? 1 : x <= -15 ? -1 : 0));
  let main = null;
  for (const d of DEPTHS) {
    const t = truthOf(k, ref, yard[d]), T = t.side, B = truth2(k, ref, SIZE[d], T.reduce((s, x) => s + (x ? 0 : 1), 0) / k.n), { side, v, level, phase, fast } = col[d], L = SIZE[d], w = Math.max(2, Math.round(L / 6)), W = Math.round(L / 2);
    if (d === 'main') main = T;
    const full = (s) => { const q = read(table(s, T, V)), z = timing(s, t.trends, k, V), y = stability(s, V); return { ...q, second: +match(table(s, B, V)).toFixed(1), balanced: shares(counts(s, T, V)).balanced, per100: y.per100, lasts: y.lasts, unbroken: z.unbroken, late: z.late, gone: z.goneMean, trends: z.trends }; };
    const lev = [0, 1, 2, 3].map(() => [0, 0]), I = { with: [0, 0], against: [0, 0] }, F = [0, 0], end = [0, 0], form = [0, 0]; let moves = 0, step = 0;
    for (let i = a; i < k.n - W; i++) {
      const m = Math.abs(level[i]), s = side[i], good = T[i] === s ? 1 : 0;
      lev[m][1]++; if (s) lev[m][0] += good;
      if (d === 'main' && s && s * v[i] >= 1) { const q = I[m === 3 ? 'with' : 'against']; q[1]++; q[0] += good; }
      if (level[i] !== level[i - 1]) { moves++; if (Math.abs(level[i] - level[i - 1]) === 1) step++; }
      if (fast[i]) { F[1]++; if (T[i] !== -fast[i]) F[0]++; }
      if (phase[i] === 'ending') { end[1]++; for (let x = i + 1; x <= i + w; x++) if (side[x] !== s) { end[0]++; break; } }
      if (phase[i] === 'forming') { form[1]++; const to = Math.sign(v[i]); for (let x = i + 1; x <= i + w; x++) if (side[x] === to) { form[0]++; break; } }
    }
    out[d] = { new: full(side), old: full(oldSide(d)), after: after(side, k, ref, L, V), levels: { weak: pct(...lev[1]), plain: pct(...lev[2]), strong: pct(...lev[3]), oneStep: pct(step, moves) }, ...(d === 'main' ? { strongWith: pct(...I.with), strongAgainst: pct(...I.against) } : {}), fast: { per100: +((100 * F[1]) / (k.n - W - a)).toFixed(2), over: pct(...F), n: F[1] }, ending: pct(...end), forming: pct(...form),
      ci: { right: boot(k, V, (r) => { const c = counts(side, T, r); return [c.right, c.right + c.wrong + c.blind]; }), rightOld: boot(k, V, (r) => { const c = counts(oldSide(d), T, r); return [c.right, c.right + c.wrong + c.blind]; }) } };
  }
  return { out, t: k.t, from, a, n: k.n, states: DEPTHS.map((d) => [col[d].side, col[d].phase.map((p) => p ?? 'flat'), col[d].fast]), truth: main, dir, rows: tf === 'M1' ? null : rows.map((r) => ({ t: r.t, micro: { side: r.micro.side }, middle: { side: r.middle.side }, main: { side: r.main.side, phase: r.main.phase, hit: r.main.hit } })) };
}

if (!isMainThread) parentPort.postMessage(measure(workerData.tf, workerData.open));
else {
  const mode = process.argv[2], open = mode === 'open', file = path.join(ROOT, open ? 'data/final.json' : 'data/final-check.json');
  if (!open && mode !== 'check') throw new Error('check or open');
  const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8' }).trim();
  if (open) {
    if (fs.existsSync(file)) throw new Error('the final part was opened already: data/final.json');
    if (git('status', '--porcelain', '--', ...ENGINE, 'mockups/adx-v2/tools/final.mjs', 'mockups/adx-v2/data/plan-final.json')) throw new Error('commit the engine, this tool and the plan first');
  }
  const X = Object.fromEntries(await Promise.all(TFS.map((tf) => new Promise((ok, no) => { const w = new Worker(SELF, { workerData: { tf, open } }); w.once('message', (m) => ok([tf, m])); w.once('error', no); }))));
  // the card: at every M1 close with the newest candles of M5 and M15 closed by then, as the app reads it
  const M = X.M1, n = M.n, at = {};
  for (const tf of ['M5', 'M15']) { const t = X[tf].t, z = new Int32Array(n); let j = -1; for (let i = 0; i < n; i++) { while (j + 1 < t.length && t[j + 1] + MS[tf] <= M.t[i] + 60_000) j++; z[i] = j; } at[tf] = z; }
  const row = (tf) => { const R = X[tf].rows, first = X[tf].n - R.length; return (i) => R[at[tf][i] - first] ?? null; }, r5 = row('M5'), r15 = row('M15'), now = new Int8Array(n), was = new Int8Array(n), why = {}, words = {}, a = M.from + 15 * GAP, b = n - 15 * 110;
  for (let i = a - 1; i < b; i++) {
    const M5 = r5(i), q = trendBias({ M5, M15: r15(i) }), o = M.dir[i] + X.M5.dir[at.M5[i]] + X.M15.dir[at.M15[i]];
    now[i] = q.side; was[i] = Math.abs(o) >= 2 ? Math.sign(o) : 0;
    if (i >= a) { why[q.side ? 'a side' : q.why] = (why[q.side ? 'a side' : q.why] ?? 0) + 1; const w = trendWord(M5), z = (words[w.word] ??= [0, 0, 0]), x = X.M5.truth[at.M5[i]] * w.side; z[2]++; if (x > 0) z[0]++; else if (x < 0) z[1]++; }
  }
  const k = { t: M.t, n }, T5 = (i) => X.M5.truth[at.M5[i]], T15 = (i) => X.M15.truth[at.M15[i]];
  const card = (o) => {
    let on = 0, g5 = 0, w5 = 0, g15 = 0, w15 = 0, t5 = 0, got = 0, ch = 0, since = a; const last = [];
    for (let i = a; i < b; i++) { const s = o[i], x = T5(i), y = T15(i); if (x) { t5++; if (s === x) got++; } if (s) { on++; if (x === s) g5++; else if (x === -s) w5++; if (y === s) g15++; else if (y === -s) w15++; } if (i > a && s !== o[i - 1]) { ch++; if (o[i - 1]) last.push(i - since); since = i; } }
    const share = (f) => boot(k, [[a, b]], ([[p, q]]) => { let u = 0, c = 0; for (let i = p; i < q; i++) if (o[i]) { c++; if (f(i, o[i])) u++; } return [u, c]; });
    return { wait: pct(b - a - on, b - a), right5: pct(g5, on), wrong5: pct(w5, on), right15: pct(g15, on), wrong15: pct(w15, on), caught5: pct(got, t5), perDay: +(ch / ((b - a) / 1440)).toFixed(1), lasts: median(last), short: pct(last.filter((x) => x < 15).length, last.length), ci: { right5: share((i, s) => T5(i) === s), wrong5: share((i, s) => T5(i) === -s) } };
  };
  const res = { mode, at: new Date().toISOString(), commit: git('rev-parse', 'HEAD'), engine: Object.fromEntries(ENGINE.map((f) => [f, sha(fs.readFileSync(path.join(REPO, f))).slice(0, 16)])), ...Object.fromEntries(TFS.map((tf) => [tf, X[tf].out])), card: { new: card(now), old: card(was), why: Object.fromEntries(Object.entries(why).map(([w, c]) => [w, pct(c, b - a)])), words: Object.fromEntries(Object.entries(words).map(([w, z]) => [w, { share: pct(z[2], b - a), right: pct(z[0], z[2]), wrong: pct(z[1], z[2]) }])) } };
  // data/plan-final.json "holds if"
  const all = (f) => TFS.every((tf) => DEPTHS.every((d) => f(res[tf][d], d))), C = res.card.new;
  res.holds = {
    lines: all((x) => x.new.match > x.old.match), levels: all(({ levels: l }) => l.weak < l.plain && l.plain < l.strong && l.strong >= 75), strongAgainstI: TFS.every((tf) => res[tf].main.strongAgainst < res[tf].main.strongWith),
    fastChange: all((x, d) => d === 'micro' || x.fast.over >= 60), card: C.wait <= 62 && C.right5 >= 68 && C.wrong5 <= 20 && C.perDay <= 26 && C.lasts >= 30,
  };
  fs.writeFileSync(file, JSON.stringify(res, null, 1));
  for (const tf of TFS) for (const d of DEPTHS) { const x = res[tf][d], f = (q) => `match ${q.match} (2nd ${q.second}) right ${q.right} wrong ${q.wrong} false ${q.false} per100 ${q.per100} lasts ${q.lasts} unbroken ${q.unbroken} late ${q.late} gone ${q.gone}`; console.log(tf, d, '\n  old', f(x.old), '\n  new', f(x.new), '\n ', JSON.stringify({ levels: x.levels, with: x.strongWith, against: x.strongAgainst, fast: x.fast, ending: x.ending, forming: x.forming, after: x.after.engine.itsWay })); }
  console.log('card new', JSON.stringify(res.card.new), '\ncard old', JSON.stringify(res.card.old), '\n', JSON.stringify(res.card.why), JSON.stringify(res.card.words), '\nholds', JSON.stringify(res.holds));
}
