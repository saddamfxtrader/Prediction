/*
 * node mockups/footprint-mtf/tools/final.mjs DIR [2025] : the app's own engine (src/analyzers/footprint.js, nothing copied) against the M15 engine it takes the place of, on Binance's public BTCUSDT 1-second candles. DIR: BTCUSDT-1s-YYYY-MM.zip.
 * Without 2025: the one final test, 14 July to 30 November 2026, days nobody has looked at → ../data/final.json. With 2025: July to December 2025, where the rule was chosen → ../data/chosen.json (that the tool works; no proof).
 *
 * Written down before the final test was run:
 *  1. Three bars: in 67 of 100 or more the same side trades more in the next 5 minutes too (2025: 70).
 *  2. More bars, more often: one < two < three.
 *  3. Better than before: at three bars at least 4 points more than the M15 engine's strongest moments, as many of them; and the difference is above 0 with 95 % certainty (whole days drawn again 2,000 times).
 *  4. Calmer than before: fewer changes of the word an hour than the M15 engine's, both read every 5 seconds.
 *  5. SPLIT is right to name no side: the small timeframes' side goes on in fewer than 57 of 100.
 * Only told, whatever it is: how often price is on that side 5 and 15 minutes later. If it is under 55 of 100 the app says so.
 */
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
import { FOOT, SILENT, strengthOf, steady, footprint, usualLead } from '../../../src/analyzers/footprint.js';
const MIN = 60, Q = 900;

/** A month and the 17 hours before it as sums over seconds: traded V, bought B; and high, low, close. */
async function load(dir, y, m, from) {
  const t0 = Date.UTC(y, m - 1, 1) / 1000, n = Date.UTC(y, m, 1) / 1000 - t0, [v, b, h, l, c] = Array.from({ length: 5 }, () => new Float64Array(n)), p = spawn('unzip', ['-p', path.join(dir, `BTCUSDT-1s-${y}-${String(m).padStart(2, '0')}.zip`)]); let rest = '', newest = 0;
  for await (const chunk of p.stdout.setEncoding('latin1')) { const s = rest + chunk; let at = 0, e; while ((e = s.indexOf('\n', at)) >= 0) { const f = s.slice(at, e).split(','), i = Math.floor(+f[0] / 1e6) - t0; at = e + 1; if (i >= 0 && i < n) { v[i] = +f[5]; b[i] = +f[9]; h[i] = +f[2]; l[i] = +f[3]; c[i] = +f[4]; newest = Math.max(newest, i); } } rest = s.slice(at); }
  if (newest < n - 60) throw new Error(`the month ends at ${newest} of ${n}`);
  const V = new Float64Array(n + 1), B = new Float64Array(n + 1); for (let i = 0; i < n; i++) { V[i + 1] = V[i] + v[i]; B[i + 1] = B[i] + b[i]; if (!c[i]) c[i] = h[i] = l[i] = c[i - 1] ?? 0; }
  return { t0, n, v, b, h, l, c, V, B, first: Math.max(from ? Date.parse(from) / 1000 - t0 : 0, FOOT.past * MIN) };
}

async function month({ dir, y, m, from }) {
  const { t0, n, v, b, h, l, c, V, B, first } = await load(dir, y, m, from), ms = (s) => 1000 * (t0 + s), days = {}, old = [], hold = (day) => (days[day] ??= { n: 0, by: {}, price5: [0, 0], price15: [0, 0], split: [0, 0], turns: 0, oldTurns: 0, word: [0, 0] }), minutes = [];
  for (let i = 0; i < n; i += MIN) { let H = -Infinity, L = Infinity; for (let k = i; k < i + MIN; k++) if (v[k] > 0) { H = Math.max(H, h[k]); L = Math.min(L, l[k]); } minutes.push({ t: ms(i), h: H > 0 ? H : c[i + 59], l: L < Infinity ? L : c[i + 59], c: c[i + 59], v: V[i + MIN] - V[i], bv: B[i + MIN] - B[i] }); }
  const read = (t, pace) => strengthOf((T) => { const i = T / 1000 - t0; return [V[t] - V[i], B[t] - B[i]]; }, ms(t), pace), sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0), hit = (a, side, way) => { if (way) { a[1]++; if (side === way) a[0]++; } };
  let said = '', saidOld = 0, compared = 0;
  for (let open = Math.ceil(first / Q) * Q; open + Q + 900 <= n; open += Q) {
    const at = open / MIN; let sq = 0, k = 0; for (const x of minutes.slice(at - FOOT.past, at)) if (x.v > 0) { sq += ((2 * x.bv - x.v) / x.v) ** 2; k++; } const pace = Math.sqrt(sq / k) / usualLead(60_000);
    let w = SILENT; for (let i = FOOT.replay; i >= 0; i--) w = steady(w, read(open - i * MIN, pace), 60_000);
    for (let t = open + 5; t <= open + Q; t += 5) {
      w = steady(w, read(t, pace), 5000); const day = hold(new Date(ms(t - 1)).toISOString().slice(0, 10)), flow = sign(2 * (B[t + 300] - B[t]) - (V[t + 300] - V[t])), all = V[t] - V[open], lead = all > 0 ? (2 * (B[t] - B[open]) - all) / all : 0, was = Math.abs(lead) >= 0.12 ? sign(lead) : 0;
      day.n++; if (w.word !== said) { said = w.word; day.turns++; } if (was !== saidOld) { saidOld = was; day.oldTurns++; } if (was) hit(day.word, was, flow);
      if (w.side) { hit((day.by[w.level] ??= [0, 0]), w.side, flow); if (w.level === 3) { hit(day.price5, w.side, sign(c[t + 299] - c[t - 1])); hit(day.price15, w.side, sign(c[t + 899] - c[t - 1])); } } else if (w.word === 'EVEN') hit((day.by[0] ??= [0, 0]), sign(w.S), flow); else if (w.word === 'SPLIT') hit(day.split, sign(w.small), flow); else day.new = (day.new ?? 0) + 1;
      if (flow && lead) old.push([Math.abs(lead), sign(lead) === flow ? 1 : 0, day]);
    }
    // the app's own footprint() at one moment of this candle: the very same word
    const end = open + 1 + Math.floor((open * 7919) % 899), secs = []; for (let i = open; i < end; i++) if (v[i] > 0) secs.push({ t: ms(i), h: h[i], l: l[i], c: c[i], v: v[i], bv: b[i] });
    const full = footprint({ minutes: minutes.slice(at - 960, at), seconds: secs, open: ms(open), end: ms(end) }); let x = SILENT; for (let i = FOOT.replay; i >= 0; i--) x = steady(x, read(open - i * MIN, pace), 60_000); for (let t = open + 5; t <= end; t += 5) x = steady(x, read(t, pace), 5000);
    if (at >= 960) { if (!full || full.word !== x.word || full.level !== x.level) throw new Error(`footprint() says ${full?.word}${full?.level} and not ${x.word}${x.level} at ${new Date(ms(end)).toISOString()}`); compared++; }
  }
  // the old engine's leads, by day and in steps of a two-hundredth
  for (const [a, ok, day] of old) { const k = Math.min(200, Math.floor(200 * a)), x = ((day.old ??= {})[k] ??= [0, 0]); x[0] += ok; x[1]++; }
  return { days, compared };
}

if (!isMainThread) month(workerData).then((r) => parentPort.postMessage(r)); else {
  const [dir, chosen] = process.argv.slice(2), jobs = chosen ? [7, 8, 9, 10, 11, 12].map((m) => ({ dir, y: 2025, m })) : [7, 8, 9, 10, 11].map((m) => ({ dir, y: 2026, m, from: m === 7 ? '2026-07-14T00:00:00Z' : null })), out = [];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift());) out.push(await new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData: j }).on('message', ok).on('error', no))); }));
  const days = Object.assign({}, ...out.map((r) => r.days)), names = Object.keys(days).sort(), list = names.map((d) => days[d]);
  /** Everything of these days together. */
  const sum = (L) => { const T = { n: 0, new: 0, turns: 0, oldTurns: 0, price5: [0, 0], price15: [0, 0], split: [0, 0], word: [0, 0], by: [[0, 0], [0, 0], [0, 0], [0, 0]], old: Array.from({ length: 201 }, () => [0, 0]) }, add = (a, b) => { if (b) { a[0] += b[0]; a[1] += b[1]; } }; for (const d of L) { T.n += d.n; T.new += d.new ?? 0; T.turns += d.turns; T.oldTurns += d.oldTurns; for (const k of ['price5', 'price15', 'split', 'word']) add(T[k], d[k]); for (let i = 0; i < 4; i++) add(T.by[i], d.by[i]); for (const [k, v] of Object.entries(d.old ?? {})) add(T.old[k], v); } return T; };
  const rate = ([a, b]) => (100 * a) / b, strongest = (T) => { let a = 0, b = 0; for (let k = 200; k >= 0 && b < T.by[3][1]; k--) { a += T.old[k][0]; b += T.old[k][1]; } return rate([a, b]); };
  let seed = 11; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), T = sum(list), gain = (X) => rate(X.by[3]) - strongest(X), sure = (f) => { const a = Array.from({ length: 2000 }, () => f(sum(Array.from(list, () => list[Math.floor(rnd() * list.length)])))).sort((p, q) => p - q); return [a[50], a[1949]].map((x) => +x.toFixed(1)); };
  const r1 = (x) => +x.toFixed(1), time = (a) => r1((100 * a[1]) / T.n), h = T.n / 720, three = rate(T.by[3]);
  const res = { days: `${names[0]} … ${names.at(-1)}`, readings: T.n, 'footprint() said the same at': out.reduce((s, r) => s + r.compared, 0),
    'the next 5 minutes trade on that side %': { 'one bar': r1(rate(T.by[1])), 'two bars': r1(rate(T.by[2])), 'three bars': r1(three), 'any bar': r1(rate([1, 2, 3].reduce((s, i) => [s[0] + T.by[i][0], s[1] + T.by[i][1]], [0, 0]))), 'EVEN: the side it leans to': r1(rate(T.by[0])), 'SPLIT: the small side': r1(rate(T.split)), 'before: the M15 word': r1(rate(T.word)), 'before: as many of its strongest as three bars': r1(strongest(T)) },
    'of the time %': { 'one bar': time(T.by[1]), 'two bars': time(T.by[2]), 'three bars': time(T.by[3]), EVEN: time(T.by[0]), SPLIT: time(T.split), NEW: r1((100 * T.new) / T.n), 'before: a side': time(T.word) }, 'three bars, 95 %': sure((X) => rate(X.by[3])), 'three bars more than before, points': r1(gain(T)), 'and that, 95 %': sure(gain),
    'the word changes an hour': { now: r1(T.turns / h), before: r1(T.oldTurns / h) }, 'price on that side at three bars %': { '5 minutes later': r1(rate(T.price5)), '15 minutes later': r1(rate(T.price15)) } };
  res.conditions = { 1: three >= 67, 2: rate(T.by[1]) < rate(T.by[2]) && rate(T.by[2]) < three, 3: gain(T) >= 4 && res['and that, 95 %'][0] > 0, 4: T.turns < T.oldTurns, 5: rate(T.split) < 57 };
  fs.writeFileSync(new URL(`../data/${chosen ? 'chosen' : 'final'}.json`, import.meta.url), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
}
