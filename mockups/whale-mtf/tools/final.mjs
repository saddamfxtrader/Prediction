/*
 * node mockups/whale-mtf/tools/final.mjs DIR [2025] : the app's own rule (src/analyzers/whale.js, nothing copied) against the M15 row it takes the place of, on Binance's public BTCUSDT 1-second candles. DIR: BTCUSDT-1s-YYYY-MM.zip.
 * Without 2025: the one final test, 14 July to 30 November 2026: days no whale rule has been read on → ../data/final.json. With 2025: July to December 2025, the half year the rule was not chosen on → ../data/chosen.json.
 *
 * Written down before the final test was run:
 *  1. It names a side: in 54 of 100 or more the big ones trade more on that side in the next 5 minutes too (2025: 56.1). Little, and told as little.
 *  2. Better than before: at its strongest quarter of the time at least 2 points more than the M15 row at its strongest quarter (2025: 4.3), and the difference is above 0 with 95 % certainty (whole days drawn again 2,000 times).
 *  3. Calmer than before: ▲ turns into ▼, or back, more seldom an hour than in the M15 row.
 *  4. Something to say: no big trader in it at most 2 % of the time (the M15 row, which was hidden then: some 15 %).
 * Only told, whatever it is: how often price is on that side 5 and 15 minutes later. If it is under 55 of 100 the app says so.
 */
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
import { WHALE, leadOf, whaleOf } from '../../../src/analyzers/whale.js';
const STEP = WHALE.tick / 1000, KEEP = WHALE.calm / WHALE.tick + 1, H4 = 14400, sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0), BANDS = [55, 60, 65, 70];

async function month({ dir, y, m, from }) {
  const t0 = Date.UTC(y, m - 1, 1) / 1000, n = Date.UTC(y, m, 1) / 1000 - t0, [U, P, Q, c] = Array.from({ length: 4 }, () => new Float64Array(n + 1)), p = spawn('unzip', ['-p', path.join(dir, `BTCUSDT-1s-${y}-${String(m).padStart(2, '0')}.zip`)]); let rest = '', newest = 0;
  for await (const chunk of p.stdout.setEncoding('latin1')) { const s = rest + chunk; let at = 0, e; while ((e = s.indexOf('\n', at)) >= 0) { const f = s.slice(at, e).split(','), i = Math.floor(+f[0] / 1e6) - t0; at = e + 1; if (i >= 0 && i < n) { const usd = +f[5] * +f[4]; c[i] = +f[4]; U[i + 1] = usd; if (usd >= WHALE.usd) { P[i + 1] = +f[9] * +f[4]; Q[i + 1] = usd - P[i + 1]; } newest = Math.max(newest, i); } } rest = s.slice(at); }
  if (newest < n - 60) throw new Error(`the month ends at ${newest} of ${n}`);
  const bigs = []; for (let i = 0; i < n; i++) { if (P[i + 1] + Q[i + 1] > 0) bigs.push({ t: 1000 * (t0 + i), buy: P[i + 1], sell: Q[i + 1] }); U[i + 1] += U[i]; P[i + 1] += P[i]; Q[i + 1] += Q[i]; if (!c[i]) c[i] = c[i - 1] ?? 0; }
  const days = {}, hit = (a, side, way) => { if (side && way) { a[1]++; if (side === way) a[0]++; } }; let L = [], last = 0, lastOld = 0, compared = 0;
  for (let t = Math.max(H4, from ? Math.ceil((Date.parse(from) / 1000 - t0) / STEP) * STEP : 0); t + 900 <= n; t += STEP) {
    const now = 1000 * (t0 + t), at = (ms) => ms / 1000 - t0, open = Math.floor((t - 1) / H4) * H4, D = (days[new Date(now - 1).toISOString().slice(0, 10)] ??= { n: 0, side: [0, 0], old: [0, 0], none: 0, oldNone: 0, turns: 0, oldTurns: 0, named: 0, oldNamed: 0, by: BANDS.map(() => [0, 0]), p5: [0, 0], p15: [0, 0], s5: [0, 0], s15: [0, 0], q: {}, oldQ: {} });
    if (t - STEP <= open) L = []; L.push(leadOf((T) => [P[t] - P[at(T)], Q[t] - Q[at(T)]], now)); if (L.length > KEEP) L.shift();
    const lead = L.reduce((s, x) => s + x, 0) / L.length, side = Math.abs(lead) < WHALE.even ? 0 : sign(lead), o = Math.floor((t - 1) / 900) * 900, b = P[t] - P[o], a = Q[t] - Q[o], was = b + a > 0 ? (b - a) / (b + a) : 0, oldSide = Math.abs(was) < WHALE.even ? 0 : sign(was);
    const flow = sign(P[t + 300] - P[t] - Q[t + 300] + Q[t]), up5 = sign(c[t + 299] - c[t - 1]), up15 = sign(c[t + 899] - c[t - 1]), share = Math.round(50 * (1 + Math.abs(lead)));
    D.n++; if (!(b + a)) D.oldNone++; if (P[t] - P[open] + Q[t] - Q[open] <= 0) D.none++; if (side) D.named++; if (oldSide) D.oldNamed++; hit(D.side, side, flow); hit(D.old, oldSide, flow); hit(D.p5, side, up5); hit(D.p15, side, up15);
    if (side) { let k = BANDS.length - 1; while (share < BANDS[k]) k--; hit(D.by[k], side, flow); if (share >= 65) { hit(D.s5, side, up5); hit(D.s15, side, up15); } }
    if (side && last && side !== last) D.turns++; if (side) last = side; if (oldSide && lastOld && oldSide !== lastOld) D.oldTurns++; if (oldSide) lastOld = oldSide;
    for (const [Z, x] of [[D.q, lead], [D.oldQ, was]]) if (flow && x) hit((Z[Math.min(200, Math.floor(200 * Math.abs(x)))] ??= [0, 0]), sign(x), flow);
    // the app's own whaleOf() at some moments: the very same
    if (t % 1130 === 0) { const w = whaleOf({ bigs: bigs.filter((z) => z.t >= 1000 * (t0 + open) && z.t < now), traded: (T) => U[t] - U[at(T)], end: now }); if (w.side !== side || w.share !== share) throw new Error(`whaleOf() says ${w.side} ${w.share} and not ${side} ${share} at ${new Date(now).toISOString()}`); compared++; }
  }
  return { days, compared };
}

if (!isMainThread) month(workerData).then((r) => parentPort.postMessage(r)); else {
  const [dir, chosen] = process.argv.slice(2), jobs = chosen ? [7, 8, 9, 10, 11, 12].map((m) => ({ dir, y: 2025, m })) : [7, 8, 9, 10, 11].map((m) => ({ dir, y: 2026, m, from: m === 7 ? '2026-07-14T00:00:00Z' : null })), out = [];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift());) out.push(await new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData: j }).on('message', ok).on('error', no))); }));
  const days = Object.assign({}, ...out.map((r) => r.days)), names = Object.keys(days).sort(), list = names.map((d) => days[d]), PAIRS = ['side', 'old', 'p5', 'p15', 's5', 's15'], ONES = ['n', 'none', 'oldNone', 'turns', 'oldTurns', 'named', 'oldNamed'];
  const sum = (X) => { const T = { by: BANDS.map(() => [0, 0]), q: Array.from({ length: 201 }, () => [0, 0]), oldQ: Array.from({ length: 201 }, () => [0, 0]) }, add = (a, b) => { a[0] += b[0]; a[1] += b[1]; }; for (const k of PAIRS) T[k] = [0, 0]; for (const k of ONES) T[k] = 0; for (const d of X) { for (const k of PAIRS) add(T[k], d[k]); for (const k of ONES) T[k] += d[k]; d.by.forEach((x, i) => add(T.by[i], x)); for (const z of ['q', 'oldQ']) for (const k in d[z]) add(T[z][k], d[z][k]); } return T; };
  /** The rate at the strongest readings, as many as a quarter of those of the M15 row and of this one. */
  const rate = ([a, b]) => (100 * a) / b, quarter = (Z, need) => { let a = 0, b = 0; for (let k = 200; k >= 0 && b < need; k--) { const take = Math.min(1, (need - b) / (Z[k][1] || 1)); a += take * Z[k][0]; b += take * Z[k][1]; } return rate([a, b]); }, both = (T) => { const need = Math.min(...['q', 'oldQ'].map((z) => T[z].reduce((s, x) => s + x[1], 0))) / 4; return [quarter(T.q, need), quarter(T.oldQ, need)]; }, gain = (T) => { const [a, b] = both(T); return a - b; };
  let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), sure = (f) => { const a = Array.from({ length: 2000 }, () => f(sum(Array.from(list, () => list[Math.floor(rnd() * list.length)])))).sort((p, q) => p - q); return [a[50], a[1949]].map((x) => +x.toFixed(1)); }, r1 = (x) => +x.toFixed(1), T = sum(list), h = (T.n * STEP) / 3600, of = (k) => r1((100 * T[k]) / T.n);
  const res = { days: `${names[0]} … ${names.at(-1)}`, readings: T.n, 'whaleOf() said the same at': out.reduce((s, r) => s + r.compared, 0), 'the big ones trade more on that side in the next 5 minutes %': { 'when it names a side': r1(rate(T.side)), ...Object.fromEntries(BANDS.map((b, i) => [`${b}${i < 3 ? ` – ${b + 4}` : ' or more'} %`, r1(rate(T.by[i]))])), 'its strongest quarter': r1(both(T)[0]), 'before: the M15 row': r1(rate(T.old)), "before: the M15 row's strongest quarter": r1(both(T)[1]) },
    'when it names a side, 95 %': sure((X) => rate(X.side)), 'the strongest quarter more than before, points': r1(gain(T)), 'and that, 95 %': sure(gain), 'of the time %': { 'a side': of('named'), 'no big trader in it': of('none'), 'before: a side': of('oldNamed'), 'before: no big trader, hidden': of('oldNone'), ...Object.fromEntries(BANDS.map((b, i) => [`${b}${i < 3 ? ` – ${b + 4}` : ' or more'} %`, r1((100 * T.by[i][1]) / T.side[1])])) },
    '▲ to ▼ or back, an hour': { now: r1(T.turns / h), before: r1(T.oldTurns / h) }, 'price on that side %': { '5 minutes later': r1(rate(T.p5)), '15 minutes later': r1(rate(T.p15)), 'at 65 or more, 5 minutes later': r1(rate(T.s5)), 'at 65 or more, 15 minutes later': r1(rate(T.s15)) } };
  res.conditions = { 1: rate(T.side) >= 54, 2: gain(T) >= 2 && res['and that, 95 %'][0] > 0, 3: T.turns < T.oldTurns, 4: T.none / T.n <= 0.02 };
  fs.writeFileSync(new URL(`../data/${chosen ? 'chosen' : 'final'}.json`, import.meta.url), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
}
