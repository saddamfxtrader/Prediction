/*
 * CONFIRMED, a second grade for a side (data/plan-confirmed.json): every rule on every timeframe and depth, chosen on Train, read on Validation.
 *   node …/confirm.mjs → prints, data/confirmed.json (needs .data/state-<tf>.i8 of tools/phases.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { ROOT, MS, TFS, load } from '../lib/candles.js';
import { setup, DEPTHS } from '../lib/setup.js';
import { median } from '../lib/truth.js';

const STAY = { micro: 1, middle: 2, main: 4 }, LEN = { micro: 7, middle: 26, main: 110 }, UP = { M1: 'M5', M5: 'M15' }, pct = (a, b) => (b ? +((100 * a) / b).toFixed(1) : 0);
export const RULES = [];
for (const level of [2, 3]) for (const q of [0, 0.5, 0.7, 1]) for (const back of q ? [9, 0.3, 0.5, 0.7] : [9]) for (const age of q ? [9, 0.2, 0.36, 0.6] : [9]) for (const up of [0, 1]) for (const keep of [0, 1, 2]) RULES.push({ level, q, back, age, up, keep });
RULES.push({ level: 3, q: 1, back: 0.3, age: 0.2, up: 1, keep: 0, calm: 1 }); // the plan's "added"
const states = (tf) => { const z = fs.readFileSync(path.join(ROOT, `.data/state-${tf}.i8`)); return new Int8Array(z.buffer, z.byteOffset, z.length); };

/** The swings as they are known at each candle (m: how many ATRref turn one): its way, how far price is back from its best (in m), the best's age. */
export function swings(k, ref, m) {
  const { n, h, l, c } = k, dir = new Int8Array(n), back = new Float32Array(n), age = new Int32Array(n);
  let d = 0, hi = 20, lo = 20;
  for (let i = 21; i < n; i++) {
    if (d >= 0 && h[i] >= h[hi]) hi = i; else if (d <= 0 && l[i] <= l[lo]) lo = i;
    else if (d >= 0 && h[hi] - l[i] > m * ref[i]) { d = -1; lo = i; } else if (d <= 0 && h[i] - l[lo] > m * ref[i]) { d = 1; hi = i; }
    if (!d) { if (h[i] >= h[hi]) hi = i; if (l[i] <= l[lo]) lo = i; }
    const b = d > 0 ? hi : lo; dir[i] = d; back[i] = (d > 0 ? h[b] - c[i] : c[i] - l[b]) / (m * ref[i]); age[i] = i - b;
  }
  return { dir, back, age };
}
/** One line of sides against one yardstick. */
export function score(s, t, [a, b]) {
  let on = 0, r = 0, w = 0, trend = 0, flat = 0, quiet = 0;
  for (let i = a; i < b; i++) { const x = s[i], y = t[i]; if (y) trend++; else { flat++; if (!x) quiet++; } if (x) { on++; if (x === y) r++; else if (x === -y) w++; } }
  return { shown: pct(on, b - a), right: pct(r, on), opposite: pct(w, on), silent: pct(quiet, flat), caught: pct(r, trend) };
}
export function stay(s, [a, b], perDay) { const L = []; let f = a, c = 0; for (let i = a + 1; i < b; i++) if (s[i] !== s[i - 1]) { if (s[i - 1]) L.push(i - f); f = i; if (s[i]) c++; } return { stay: median(L), begins: +((c * perDay) / (b - a)).toFixed(1) }; }

function measure(tf) {
  const S = setup(tf, { second: true }), { k, ref, n = k.n } = S, X = states(tf), W = 86_400_000 / MS[tf], out = {}, P = { train: S.P.train[0], val: S.P.val[0] };
  let high = null;
  if (UP[tf]) { const o = load(UP[tf]), z = states(UP[tf]), ms = MS[UP[tf]]; high = new Int8Array(n); let j = -1; for (let i = 0; i < n; i++) { while (j + 1 < o.n && o.t[j + 1] + ms <= k.t[i] + MS[tf]) j++; high[i] = j < 0 ? 0 : z[12 * j + 8]; } }
  DEPTHS.forEach((d, j) => {
    const L = LEN[d], T = [S.truth[d], S.truthB[d]], sw = Object.fromEntries([0.5, 0.7, 1].map((q) => [q, swings(k, ref, q * S.yard[d].m)])), side = new Int8Array(n), level = new Int8Array(n), ending = new Uint8Array(n), weak = new Uint8Array(n), over = new Int8Array(n);
    for (let i = 0; i < n; i++) { const o = 12 * i + 4 * j; side[i] = X[o]; level[i] = Math.abs(X[o + 1]); ending[i] = Math.abs(X[o + 2]) === 7 ? 1 : 0; weak[i] = Math.abs(X[o + 2]) === 6 ? 1 : 0; over[i] = j < 2 ? X[o + 4] : high ? high[i] : 0; }
    const run = ({ level: lv, q, back, age, up, keep, calm }) => {
      const s = new Int8Array(n), w = q ? sw[q] : null, old = age * L; let was = 0;
      for (let i = 1; i < n; i++) {
        const x = side[i], same = x && (!w || w.dir[i] === x) && !(up && over[i] === -x) && !ending[i] && !(calm && weak[i]);
        was = same && level[i] >= lv && (!w || (w.back[i] < back && w.age[i] <= old)) ? x : same && keep && was === x && (keep === 2 || level[i] >= 2) ? x : 0;
        s[i] = was;
      }
      return s;
    };
    const all = (s, part) => ({ a: score(s, T[0], P[part]), b: score(s, T[1], P[part]), ...stay(s, P[part], W) }), strong = Int8Array.from(side, (x, i) => (level[i] === 3 ? x : 0));
    out[d] = { line: { train: all(side, 'train'), val: all(side, 'val') }, strong: { train: all(strong, 'train'), val: all(strong, 'val') }, rules: RULES.map((r) => { const s = run(r); return { train: all(s, 'train'), val: all(s, 'val') }; }) };
  });
  return out;
}

if (!isMainThread) parentPort.postMessage(measure(workerData));
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const X = Object.fromEntries(await Promise.all(TFS.map((tf) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: tf }); w.once('message', (m) => ok([tf, m])); w.once('error', no); }))));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ RULES, X })); // every number, to look around in
  const places = TFS.flatMap((tf) => DEPTHS.map((d) => [tf, d])), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, low = (z) => Math.min(z.a.right - 2 * z.a.opposite, z.b.right - 2 * z.b.opposite);
  const list = RULES.map((rule, i) => { const at = places.map(([tf, d]) => X[tf][d].rules[i]); return { rule, i, points: +mean(at.map((z) => low(z.train))).toFixed(1), shown: Math.min(...at.map((z) => z.train.a.shown)), stays: places.every(([, d], j) => at[j].train.stay >= STAY[d]), val: +mean(at.map((z) => low(z.val))).toFixed(1) }; });
  const fit = list.filter((r) => r.shown >= 10 && r.stays).sort((x, y) => y.points - x.points), best = fit[0];
  const res = { plan: 'data/plan-confirmed.json', tried: RULES.length, fit: fit.length, best, next: fit.slice(1, 12), places: Object.fromEntries(places.map(([tf, d]) => [`${tf} ${d}`, { line: X[tf][d].line, strong: X[tf][d].strong, confirmed: X[tf][d].rules[best.i] }])), all: list.map(({ i, points, shown, stays }) => [i, points, shown, stays ? 1 : 0]) };
  // data/plan-confirmed.json "holds if"
  const V = Object.entries(res.places).map(([key, p]) => ({ key, z: p.confirmed.val, st: p.strong.val })), both = (z, f) => f(z.a) && f(z.b);
  res.holds = { right80: V.filter((v) => !both(v.z, (q) => q.right >= 80)).map((v) => v.key), opposite12: V.filter((v) => !both(v.z, (q) => q.opposite <= 12)).map((v) => v.key), silent93: V.filter((v) => !both(v.z, (q) => q.silent >= 93)).map((v) => v.key), overStrong: V.filter((v) => !(v.z.a.right > v.st.a.right && v.z.b.right > v.st.b.right)).map((v) => v.key) };
  console.log('rules', RULES.length, 'fit', fit.length); for (const r of fit.slice(0, 12)) console.log(JSON.stringify(r));
  fs.writeFileSync(path.join(ROOT, 'data/confirmed.json'), JSON.stringify(res)); console.log('does not hold in', JSON.stringify(res.holds));
  const f = (z) => `right ${z.a.right}/${z.b.right} opp ${z.a.opposite}/${z.b.opposite} silent ${z.a.silent}/${z.b.silent} shown ${z.a.shown} caught ${z.a.caught} stay ${z.stay} begins ${z.begins}/day`;
  for (const [key, p] of Object.entries(res.places)) for (const w of ['line', 'strong', 'confirmed']) console.log(key.padEnd(11), w.padEnd(10), 'T', f(p[w].train), '\n', ' '.repeat(21), 'V', f(p[w].val));
}
