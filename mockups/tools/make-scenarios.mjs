/*
 * Builds mockups/data/scenarios.json from REAL BTC/USDT candles (Binance, M1 / M5 / M15).
 *
 *   node mockups/tools/make-scenarios.mjs <dir with 1m.all.json, 5m.all.json, 15m.all.json>
 *
 * Each file is an array of { t, o, h, l, c } (open time in ms, oldest first). The reading is what the
 * floating window would do at a moment T when an M1, an M5 and an M15 candle all just closed:
 * every timeframe is read from its own newest 999 finished candles with the very same rules as the
 * app (src/analyzers/structure.js, I = 5-candle fractal, E = 21-candle fractal), plus the extra
 * numbers the mockups show (age, how far price is beyond / back inside the broken level, distance
 * to the swing whose break would be the next CHoCH, ...), all in ATR(14) of that timeframe and from
 * FINISHED candles only (so nothing changes inside a candle).
 *
 * It then picks a few real moments that show the states the mockups must handle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addFractalCandle, INTERNAL_PIVOT, EXTERNAL_PIVOT } from '../../src/analyzers/structure.js';
import { atrSeries } from '../../src/analyzers/range.js';
import { smcOf } from '../../src/ui/pipDraw.js';
import { trendStrength } from '../../src/analyzers/trend.js';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node make-scenarios.mjs <data dir>');
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, `${n}.all.json`)));
const TF = { M1: { ms: 60_000, c: load('1m') }, M5: { ms: 300_000, c: load('5m') }, M15: { ms: 900_000, c: load('15m') } };
const KEPT = 999;

/** The newest `KEPT` candles of tf that finished by time T. */
function window(tf, T) {
  const { ms, c } = TF[tf];
  let lo = 0, hi = c.length; // first index with t + ms > T
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m].t + ms > T) hi = m; else lo = m + 1; }
  return c.slice(Math.max(0, lo - KEPT), lo);
}

/** One structure of a timeframe + the numbers beside it. */
function read(tf, candles, k) {
  const st = { high: null, low: null, trend: 0, bos: 0, choch: 0, chochT: null, bosT: null, chochs: [], run: 0, last: null,
    chochBreak: null, bosBreak: null, recent: [] };
  for (const b of candles) addFractalCandle(st, b, k);
  const atr = atrSeries(candles).at(-1), last = candles.at(-1), ms = TF[tf].ms;
  const age = (t) => (Number.isFinite(t) ? Math.round((last.t - t) / ms) : null);
  const ext = (d, br) => (d && br && atr > 0 ? (d * (last.c - br.price)) / atr : null);
  const opp = st.trend > 0 ? st.low : st.trend < 0 ? st.high : null;
  const same = st.trend > 0 ? st.high : st.trend < 0 ? st.low : null;
  return {
    bos: st.bos, choch: st.choch, bosT: st.bosT, chochT: st.chochT, run: st.run,
    chochAge: age(st.chochT), bosAge: age(st.bosT),
    chochExt: ext(st.choch, st.chochBreak), bosExt: ext(st.bos, st.bosBreak),
    flip: opp && !opp.broken && atr > 0 ? Math.abs(last.c - opp.price) / atr : null,
    next: same && !same.broken && atr > 0 ? Math.abs(same.price - last.c) / atr : null,
  };
}

function cellsAt(T) {
  const out = {};
  for (const tf of Object.keys(TF)) {
    const w = window(tf, T);
    out[tf] = w.length < KEPT ? null : { internal: read(tf, w, INTERNAL_PIVOT), external: read(tf, w, EXTERNAL_PIVOT) };
  }
  return out;
}

const flat = (byTf) => smcOf(byTf).flatMap((r) => r.cells.map((c) => ({ ...c, level: r.key })));

// ---- scan the last days, every 15 minutes (an M1, an M5 and an M15 candle all just closed) ----
const t1 = TF.M1.c;
const from = Math.ceil((t1[0].t + 1100 * 60_000) / 900_000) * 900_000, to = Math.floor((t1.at(-1).t + 60_000 - 15 * 60_000) / 900_000) * 900_000;
const picks = {};
const best = (name, score) => (T, byTf, cells) => { const s = score(byTf, cells); if (s > (picks[name]?.score ?? -Infinity)) picks[name] = { T, score: s, byTf }; };
const rules = [
  ['aligned', (_, cs) => {
    const n = Math.max(...[1, -1].map((d) => cs.filter((c) => c.state === 'bos' && c.dir === d).length));
    return n * 100;
  }],
  ['fresh', (b, cs) => {
    // a hollow CHoCH that just broke (age ≤ 1) on the I of M5 or M15 or the E of M1, others varied
    const hit = (tf, lvl) => { const x = b[tf]?.[lvl]; return x && x.chochAge != null && x.chochAge <= 1 && x.chochT >= (x.bosT ?? 0) ? 1 : 0; };
    const kinds = new Set(cs.map((c) => `${c.state}${c.dir}`)).size;
    return (hit('M5', 'internal') * 3 + hit('M15', 'internal') + hit('M1', 'external') * 2) * 100 + kinds * 10 - cs.filter((c) => c.whipsaw).length * 15;
  }],
  ['whipsaw', (_, cs) => cs.filter((c) => c.whipsaw).length * 100 + new Set(cs.filter((c) => c.whipsaw).map((c) => c.level)).size * 30],
  ['mixed', (b, cs) => {
    const ext = Object.values(b).flatMap((x) => (x ? [x.internal, x.external] : []));
    const lost = ext.filter((x) => x.choch && x.chochExt != null && x.chochExt < 0 && x.chochAge > 3).length;
    const near = ext.filter((x) => x.flip != null && x.flip < 0.7).length;
    const filled = cs.filter((c) => c.state === 'bos').length, hollow = cs.filter((c) => c.state === 'choch').length;
    const partial = ['I', 'E'].some((k) => { const r = smcOf(b).find((x) => x.key === k); return r.pill && r.pill.from === 1; }) ? 1 : 0;
    return Math.min(filled, hollow) * 40 + lost * 25 + Math.min(near, 2) * 30 + partial * 60 - cs.filter((c) => c.whipsaw).length * 20;
  }],
];
const fns = rules.map(([n, f]) => [n, best(n, f)]);
let count = 0;
for (let T = from; T <= to; T += 900_000) {
  const byTf = cellsAt(T);
  if (Object.values(byTf).some((x) => !x)) continue;
  const cells = flat(byTf);
  for (const [, fn] of fns) fn(T, byTf, cells);
  count++;
}
console.error(`scanned ${count} moments`);

// ---- the pictures' context: 60 M5 candles, the running one (half grown), the trend numbers ----
function context(T) {
  const m5 = TF.M5.c, i = m5.findIndex((b) => b.t === T); // the M5 candle that opens at T (the running one)
  const finished = m5.slice(Math.max(0, i - 60), i);
  const nxt = m5[i];
  const running = nxt ? { t: nxt.t, o: nxt.o, h: Math.max(nxt.o, nxt.c + (nxt.h - nxt.c) * 0.5), l: Math.min(nxt.o, nxt.c - (nxt.c - nxt.l) * 0.5), c: nxt.o + (nxt.c - nxt.o) * 0.6 } : null;
  const trend = Object.fromEntries(Object.keys(TF).map((tf) => [tf, trendStrength(window(tf, T).slice(-520))]));
  return { candles: finished, running, trend };
}

const scenarios = [];
const titles = {
  aligned: 'All the timeframes agree and are confirmed',
  fresh: 'A fresh CHoCH just broke',
  whipsaw: 'Whipsaw: CHoCH after CHoCH with no BOS',
  mixed: 'Mixed: a typical busy moment',
};
for (const name of ['mixed', 'aligned', 'fresh', 'whipsaw']) {
  const p = picks[name];
  scenarios.push({ id: name, title: titles[name], T: p.T, iso: new Date(p.T).toISOString(), byTf: p.byTf, ctx: context(p.T) });
}
// data missing: M1 unknown (its feed failed), M15 too young to hold a swing (25 candles): the real reading of those candles
{
  const p = picks.mixed, byTf = structuredClone(p.byTf);
  byTf.M1 = null;
  const w = window('M15', p.T).slice(-25);
  const young = (k) => read('M15', w, k);
  byTf.M15 = { internal: young(INTERNAL_PIVOT), external: young(EXTERNAL_PIVOT) };
  scenarios.push({ id: 'nodata', title: 'No data: M1 unknown, M15 has only 25 candles (no E swing yet)', T: p.T, iso: new Date(p.T).toISOString(), byTf, ctx: context(p.T) });
}

const here = path.dirname(fileURLToPath(import.meta.url));
fs.writeFileSync(path.join(here, '../data/scenarios.json'), JSON.stringify({ made: 'real BTCUSDT candles, Binance', scenarios }, null, 1));
for (const s of scenarios) {
  console.error(`\n${s.id}  ${s.iso}`);
  for (const r of smcOf(s.byTf)) console.error('  ', r.key, r.cells.map((c) => `${c.tf}:${c.state}${c.dir > 0 ? '▲' : c.dir < 0 ? '▼' : ''}${c.whipsaw ? '~' : ''}`).join('  '), r.pill ? `pill ${r.pill.from}-${r.pill.to}${r.pill.sure ? ' sure' : ''}` : '');
  for (const tf of ['M1', 'M5', 'M15']) for (const l of ['internal', 'external']) {
    const x = s.byTf[tf]?.[l]; if (!x) continue;
    const f = (v, d = 1) => (v == null ? '–' : v.toFixed(d));
    console.error(`     ${tf} ${l[0].toUpperCase()}  CHoCH ${x.choch || 0} age ${x.chochAge ?? '–'} ext ${f(x.chochExt)} | BOS ${x.bos || 0} age ${x.bosAge ?? '–'} ext ${f(x.bosExt)} | run ${x.run} flip ${f(x.flip)} next ${f(x.next)}`);
  }
}
