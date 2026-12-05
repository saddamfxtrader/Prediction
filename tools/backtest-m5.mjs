#!/usr/bin/env node
/**
 * Walk-forward backtest of the 5-minute prediction (src/predict/), on Binance's free 1m klines.
 * Exactly the code the page runs: features.js → model.js → evaluate.js.
 *
 *   node tools/backtest-m5.mjs [--days 30] [--payout 1] [--min-edge 0.05] [--out tools/backtest-m5-report.json]
 *   node tools/backtest-m5.mjs --file BTCUSDT-1m-2026-11.csv [--file BTCUSDT-1m-2026-10.csv …]
 *
 * Without --file it downloads the 1m bars from the public REST API (about 1 request per
 * 1000 minutes; cached in .measure-cache/m5-1m.json, so a second run downloads only new bars).
 * With --file it reads monthly/daily CSVs from https://data.binance.vision (spot → klines →
 * BTCUSDT → 1m), useful where api.binance.com is blocked. Timestamps in microseconds (newer
 * files) are converted.
 *
 * Prints: out-of-sample log loss and Brier of the fitted model vs the base (Φ(z)), whether the
 * fitted model is used, the reliability table, and the trading tables (fixed payout by entry
 * time, and against a fairly priced market). Nothing here is tuned on the test data.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PREDICT } from '../src/config.js';
import * as api from '../src/data/rest.js';
import { buildDataset } from '../src/predict/features.js';
import { evaluate } from '../src/predict/evaluate.js';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const files = args.flatMap((a, i) => (a === '--file' && args[i + 1] ? [args[i + 1]] : []));
const DAYS = Number(arg('days', PREDICT.fitDays));
const PAYOUT = Number(arg('payout', PREDICT.payout));
const MIN_EDGE = Number(arg('min-edge', PREDICT.minEdge));
const OUT = arg('out', 'tools/backtest-m5-report.json');
const CACHE = arg('cache', '.measure-cache');

/** Binance Vision CSV rows → bars (open time ms or µs, o, h, l, c, v, …, taker buy base at index 9). */
function parseCsv(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const f = line.split(',');
    if (f.length < 10 || !/^\d+$/.test(f[0])) continue; // header or blank
    let t = Number(f[0]);
    if (t > 1e14) t = Math.floor(t / 1000); // microseconds
    out.push({ t, o: +f[1], h: +f[2], l: +f[3], c: +f[4], v: +f[5], bv: +f[9] });
  }
  return out;
}

async function fromFiles() {
  const byT = new Map();
  for (const f of files) for (const b of parseCsv(await readFile(f, 'utf8'))) byT.set(b.t, b);
  return [...byT.values()].sort((a, b) => a.t - b.t);
}

async function fromApi() {
  const end = Math.floor(Date.now() / 60_000) * 60_000;
  const from = end - DAYS * 86_400_000;
  const file = join(CACHE, 'm5-1m.json');
  let rows = [];
  try { rows = JSON.parse(await readFile(file, 'utf8')); } catch { /* first run */ }
  rows = rows.filter((r) => r[0] >= from && r[0] < end);
  const start = rows.length ? rows[rows.length - 1][0] + 60_000 : from;
  if (start < end) {
    process.stderr.write(`downloading 1m bars ${new Date(start).toISOString()} → ${new Date(end).toISOString()} …\n`);
    const fresh = await api.klineRange('1m', 60_000, start, end);
    const byT = new Map(rows.map((r) => [r[0], r]));
    for (const b of fresh) byT.set(b.t, [b.t, b.o, b.h, b.l, b.c, b.v, b.bv]);
    rows = [...byT.values()].sort((a, b) => a[0] - b[0]);
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, JSON.stringify(rows));
  }
  return rows.map(([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }));
}

const pct = (x, d = 1) => (x == null ? 'n/a' : `${(x * 100).toFixed(d)}%`);
const num = (x, d = 4) => (x == null ? 'n/a' : x.toFixed(d));

const bars = files.length ? await fromFiles() : await fromApi();
if (bars.length < 5000) {
  console.error(`only ${bars.length} 1m bars: not enough for a walk-forward test`);
  process.exit(1);
}
const rows = buildDataset(bars);
const rep = evaluate(rows, PREDICT, { payout: PAYOUT, minEdge: MIN_EDGE });
if (!rep.ok) { console.error(rep.reason); process.exit(1); }

const day = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
console.log(`\nBTC Up or Down 5M — walk-forward backtest (${PREDICT.folds} folds, each tested on a model fitted only on earlier data)`);
console.log(`data: ${bars.length} 1m bars, ${rep.candles} candles; tested ${day(rep.testFrom)} → ${day(rep.testTo)} UTC, ${rep.oosRows} out-of-sample points`);
console.log(`Up won ${pct(rep.upRate)} of tested points (an exact tie = ${PREDICT.tie}; the trading tables count a tie as a loss, conservatively)\n`);
console.log('                 log loss   Brier');
console.log(`base Φ(z)        ${num(rep.base.logLoss)}   ${num(rep.base.brier)}`);
console.log(`fitted model     ${num(rep.model.logLoss)}   ${num(rep.model.brier)}`);
console.log(`gain ${num(rep.gain, 5)} nats → ${rep.use ? 'FITTED MODEL IS USED' : `base is used (gain below ${PREDICT.minLogLossGain})`}`);
console.log(`coefficients: ${Object.entries(rep.coefficients).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', ')}, constant ${rep.intercept.toFixed(3)}\n`);

console.log('By decision time (log loss, fitted / base):');
for (const [sec, s] of Object.entries(rep.pointScores.model)) {
  console.log(`  ${String(sec).padStart(3)} s  ${num(s.logLoss)} / ${num(rep.pointScores.base[sec].logLoss)}   (${s.n} points)`);
}

console.log('\nReliability (fitted model): predicted Up → how often Up happened');
for (const b of rep.reliability.model) if (b.n) console.log(`  ${pct(b.from, 0).padStart(4)}–${pct(b.to, 0).padEnd(4)}  predicted ${pct(b.predicted)}  actual ${pct(b.observed)}  (${b.n})`);

const row = (name, s) => `  ${name.padEnd(16)} ${String(s.trades).padStart(6)}  ${pct(s.coverage).padStart(6)}  ${pct(s.winRate).padStart(6)}  ${num(s.evPerTrade, 3).padStart(7)}  ${String(s.maxLosingStreak).padStart(4)}`;
for (const [name, t] of [['fitted model', rep.trading.model], ['base Φ(z)', rep.trading.base]]) {
  console.log(`\nFixed payout ${pct(PAYOUT, 0)} (break-even ${pct(1 / (1 + PAYOUT))}), edge ≥ ${pct(MIN_EDGE, 0)} — ${name}`);
  console.log('  entry at         trades  cover.    win     EV/1  worst');
  for (const [sec, s] of Object.entries(t.byPoint)) console.log(row(`${sec} s`, s));
  console.log(row('first qualifying', t.first));
}
console.log('  ! Only the 0 s row is close to a real ~50¢ share price. Later rows assume the market still');
console.log('    pays the fixed payout after the price has moved, which a prediction market does not: upper bound.');

const m = rep.market;
console.log(`\nAgainst a market that prices shares at Φ(z) + ${PREDICT.marketSpread / 2} (the fold models, trade when ≥ ${pct(MIN_EDGE, 0)} better):`);
console.log(`  trades ${m.trades} (${pct(m.coverage)} of candles), win ${pct(m.winRate)}, avg price ${num(m.avgPrice, 3)}, EV ${num(m.evPerTrade, 3)} per 1, worst run ${m.maxLosingStreak}`);
console.log('  This is the honest test of skill beyond "where is the price now".\n');

await writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), days: DAYS, files, ...rep }, null, 1));
console.log(`report → ${OUT}`);
