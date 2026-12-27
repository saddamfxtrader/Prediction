/*
 * node tools/year.mjs [full] : how the draft behaves over one year, 1 July 2025 – 30 June 2026 (tests 11 and 15): how often each condition speaks, how many setups and signals, what stops them.
 * It never tells what price did after a signal: that is not what this counts. Four workers, one quarter each, each with its own weeks before it.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { candles, worldOf, YEAR } from '../lib/data.mjs';
import { MS, indexAt, breaksOf, volumeGapsOf, voidsOf } from '../lib/smcContext.mjs';
import { balanced, knownAt } from '../lib/smcZones.mjs';
import { clockAt, biasAt } from '../lib/smcStory.mjs';
import { simulate, judge, signalWord, CONDITIONS, LAYERS } from '../lib/smcConfluence.mjs';

const PARTS = [[2025, 6], [2025, 9], [2026, 0], [2026, 3], [2026, 6]].map(([y, m]) => Date.UTC(y, m, 1)), EVERY = 25; // the conditions are looked at every 125 minutes (a step that falls on every minute of the hour and every hour of the day in turn)
if (isMainThread) {
  const t0 = Date.now(), parts = await Promise.all([0, 1, 2, 3].map((k) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: k }); w.once('message', ok); w.once('error', no); })));
  const sum = (f) => parts.reduce((s, p) => s + f(p), 0), days = (YEAR.to - YEAR.from) / MS.D1, all = parts.flatMap((p) => p.signals), n = sum((p) => p.closes), pct = (x) => `${((100 * x) / n).toFixed(1)}`;
  const out = { days, closes: n, seconds: 0 };
  out.conditions = CONDITIONS.map((c, k) => ({ id: c.id, name: c.name, w: c.weight, bull: pct(sum((p) => p.states[k].BULL)), bear: pct(sum((p) => p.states[k].BEAR)), shared: pct(sum((p) => p.states[k].SHARED)), neutral: pct(sum((p) => p.states[k].NEUTRAL)), missing: pct(sum((p) => p.states[k].MISSING)), inSetup: `${((100 * sum((p) => p.told[k])) / sum((p) => p.judged)).toFixed(0)}` }));
  console.table(out.conditions);
  const grade = (g) => all.filter((x) => x.grade === g).length, model = (m) => all.filter((x) => x.model === m).length, side = (s) => all.filter((x) => x.side === s).length;
  out.signals = { all: all.length, aDay: (all.length / days).toFixed(2), plain: grade(1), strong: grade(2), full: grade(3), REVERSAL: model('REVERSAL'), CONTINUATION: model('CONTINUATION'), pathB: all.filter((x) => x.path === 'B').length, buy: side(1), sell: side(-1), atM1: all.filter((x) => x.t % MS.M5).length, daysWith: new Set(all.map((x) => Math.floor(x.t / MS.D1))).size };
  console.log(out.signals); out.setups = {}; for (const p of parts) for (const [k, v] of Object.entries(p.setups)) out.setups[k] = (out.setups[k] ?? 0) + v; console.log('setups', out.setups);
  out.stage = {}; for (const p of parts) for (const [k, v] of Object.entries(p.stage)) out.stage[k] = (out.stage[k] ?? 0) + v; for (const k of Object.keys(out.stage)) out.stage[k] = ((100 * out.stage[k]) / sum((p) => p.all)).toFixed(1); console.log('% of closes with', out.stage); out.endings = [...new Set(parts.flatMap((p) => p.endings))].sort(); console.log('endings that occurred at least once (never how often: that would be a result)', out.endings);
  // each layer's pass at the best moment of a touched setup, and what alone stood between it and a signal
  const T = parts.flatMap((p) => p.touched), rate = (l, k, at = 'layers') => ((100 * l.filter((x) => x[at][k] === 'PASS').length) / l.length).toFixed(0);
  out.layers = LAYERS.map((l, k) => ({ id: l.id, name: l.name, all: rate(T, k), REVERSAL: rate(T.filter((x) => x.model === 'REVERSAL'), k), CONTINUATION: rate(T.filter((x) => x.model === 'CONTINUATION'), k), atTouch: rate(T, k, 'first'), onlyThis: T.filter((x) => x.layers.every((s, q) => (q === k ? s !== 'PASS' : s === 'PASS'))).length })); console.table(out.layers);
  out.touched = T.length; out.passed = Object.fromEntries([...Array(11).keys()].map((k) => [k, T.filter((x) => x.passed === k).length])); console.log('touched setups', T.length, 'by layers full', out.passed);
  const why = {}; for (const x of T) for (const b of x.blocked) { const w = (why[b] ??= { any: 0, alone: 0 }); w.any++; if (x.blocked.length === 1) w.alone++; } out.blocked = why; console.table(why);
  out.features = {}; for (const p of parts) for (const [k, v] of Object.entries(p.features)) out.features[k] = (out.features[k] ?? 0) + v; out.features = Object.fromEntries(Object.entries(out.features).sort()); console.log('each feature, times in the year', JSON.stringify(out.features));
  out.seconds = Math.round((Date.now() - t0) / 1000); console.log(out.seconds, 's'); mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../data/year.json', import.meta.url), `${JSON.stringify({ ...out, list: all }, null, 1)}\n`);
} else {
  const k = workerData, from = PARTS[k], to = PARTS[k + 1], W = worldOf(candles(from - 45 * MS.D1, to)), keep = new URL(`../.data/levels-${k}.json`, import.meta.url), old = existsSync(keep) ? new Map(JSON.parse(readFileSync(keep))) : new Map(), ask = W.level, X = W.X.M5, a = indexAt(X, from - 2 * MS.D1) + 1, b = X.n - 1;
  W.breaks.M1.E = breaksOf(W.H.M1, 'E', W.disp.M1, W.gaps.M1); // (the engine asks only for M1's internal ones)
  W.level = (T) => { if (!old.has(T)) old.set(T, ask(T) ?? null); return old.get(T); }; // the app's own level costs the most by far, and is the same every time: kept between two runs
  const states = CONDITIONS.map(() => ({ BULL: 0, BEAR: 0, SHARED: 0, NEUTRAL: 0, MISSING: 0 })), told = CONDITIONS.map(() => 0), touched = new Map(), stage = { WATCH: 0, ARMED: 0, NEW: 0, RUNNING: 0 }; let closes = 0, all = 0, judged = 0;
  // what each condition said, its numbers left out: SUP REJECT, OTE, HH HL …
  const words = {}, said = (w) => (words[w] = (words[w] ?? 0) + 1), tell = (J) => { for (const c of J.conditions) if (c.d && c.r >= 0.35 && [8, 9, 12, 16, 17, 19, 20, 23, 24, 25, 26, 27, 28].includes(c.id)) said(`${c.id} ${c.why.replace(/ ?\d+%?( AGO)?| NOW/g, '')}`); if (J.S?.idm) said(`IDM ${J.S.idm.state}`); };
  const seen = new Map(), run = simulate(W, a, b, { each: ({ q, T, live, active }) => {
    if (T <= from) return; all++; if (active) stage[active.stage]++; if (live.some((S) => !S.signal && !(S.sweep || S.idm?.state === 'TAKEN'))) stage.WATCH++; if (live.some((S) => !S.signal && (S.sweep || S.idm?.state === 'TAKEN'))) stage.ARMED++;
    for (const S of live) { if (!seen.has(S.id)) seen.set(S.id, S); if (!S.J) continue; judged++; tell(S.J); S.J.conditions.forEach((c, i) => { if (c.d === S.side && c.u) told[i]++; }); const J = S.J, was = touched.get(S.id); if (!was || J.grade > was.grade || (J.grade === was.grade && J.passed > was.passed)) { // the best moment of its life
      const pct = S.side > 0 ? J.exact : 100 - J.exact, at = (id) => J.layers[id - 1].state === 'PASS', blocked = J.grade ? [] : [...[3, 4, 5].filter((id) => !at(id)).map((id) => `LAYER ${id}`), J.passed < 7 && 'FEWER THAN 7', pct < 55 && 'SCORE UNDER 55', J.known < 80 && 'DATA UNDER 80', !(J.goal?.risk >= 0.5) && 'STOP TOO NEAR', J.veto && `VETO ${J.veto}`, J.against.length > 1 && `AGAINST ${J.against.length}+`].filter(Boolean);
      touched.set(S.id, { model: S.model, side: S.side, grade: J.grade, passed: J.passed, layers: J.layers.map((l) => l.state), first: was?.first ?? J.layers.map((l) => l.state), blocked }); } }
    if (q % EVERY === 0) { closes++; const J = judge(W, T); J.conditions.forEach((c, i) => states[i][c.state]++); tell(J); const k = clockAt(T).zone; if (k) said(`CLOCK ${k}`); for (const h of ['H1', 'H4']) said(`BIAS ${h} ${biasAt(W.hours[h], T).side}`); }
  } });
  const signals = run.signals.filter((g) => g.t > from && g.t <= to).map((g) => ({ t: g.t, model: g.model, path: g.path, side: g.side, grade: g.grade, word: signalWord(g.side, g.grade), passed: g.passed, poi: `${g.poi.frames.join('+')} ${g.poi.kinds.join('+')}`, setup: g.setup }));
  const setups = {}, end = (x) => { const w = x.why ?? 'ALIVE'; setups[`${x.S.model} ${w}`] = (setups[`${x.S.model} ${w}`] ?? 0) + 1; }; run.ended.filter((x) => x.S.shift.shiftAt > from).forEach(end);
  const inY = (list, key) => list.filter((x) => x[key] > from && x[key] <= to).length, features = {}, add = (n, v) => (features[n] = (features[n] ?? 0) + v);
  for (const tf of ['M5', 'M15']) for (const z of W.zones[tf]) if (z.born > from && z.born <= to) { add(z.kind, 1); for (const t of z.tags) add(t, 1); }
  for (const tf of ['M1', 'M5', 'M15']) { add('DISPLACEMENT', W.disp[tf].filter((d) => d && X && W.X[tf].t[d.i1] >= from).length); for (const s of ['I', 'E']) { add('BREAK', inY(W.breaks[tf][s], 'close')); add('MSS', W.breaks[tf][s].filter((x) => x.type === 'choch' && x.shiftAt > from && x.shiftAt <= to).length); add('FAILED BREAK', W.breaks[tf][s].filter((x) => x.failAt > from && x.failAt <= to).length); } }
  for (const tf of ['M1', 'M5', 'M15']) { add(`VOLUME IMBALANCE ${tf}`, volumeGapsOf(W.X[tf]).filter((g) => W.X[tf].t[g.i] >= from).length); add('VOID', voidsOf(W.X[tf]).filter((v) => W.X[tf].t[v.i1] >= from).length); }
  for (const tf of ['M5', 'M15']) add('BPR', W.zones[tf].filter((z) => z.kind === 'FVG' && z.born > from && balanced(z, knownAt(W.zones[tf], z.born, MS.D1).filter((o) => o.badAt > z.born), z.born)).length);
  for (const [k, v] of Object.entries(words)) add(k, v);
  add('T1', run.signals.filter((g) => g.t1 !== null).length); add('T2', run.signals.length);
  for (const w of W.sweeps) if (w.t > from) { add(w.kind, 1); for (const n of w.names) add(`POOL ${n}`, 1); } add('BREAK OF A POOL', W.broken.filter((x) => X.t[x.i] >= from).length);
  writeFileSync(keep, JSON.stringify([...old]));
  parentPort.postMessage({ states, told, judged, closes, all, stage, signals, setups, touched: [...touched.values()], features, endings: [...new Set(run.signals.flatMap((g) => [g.stage, g.why, g.late && 'LATE']).filter(Boolean))] });
}
