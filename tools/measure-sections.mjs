#!/usr/bin/env node
/**
 * Measures how the ten card sections behave on past H1 candles, so the Master Meter
 * weights (CONFIG.meter.weights) can be set from data instead of from how the code looks.
 *
 *   node tools/measure-sections.mjs [--days 30] [--step 10] [--out tools/measure-report.json] [--cache .measure-cache]
 *
 * Each past hour is rebuilt from Binance 1s klines with the same CandleSession the page
 * uses (like the 24-hour backfill), sampled every --step seconds. For every section:
 *   flip rate    bull ↔ bear switches per 10 minutes (the "speed")
 *   persistence  P(same lean 10 minutes later | it leaned bull or bear)
 *   noise        Var(1-minute change) ÷ (2 × Var) — 0 = still, ≈1 = pure noise
 *   skill        walk-forward log-loss gain over the Close Estimate's z alone, at 15/30/45 min
 *   correlation  Spearman with every other section and with z (redundancy)
 * and a suggested weight = max(0, skill) × persistence × (1 − overlap with higher-ranked sections).
 *
 * Order Book Liquidity cannot be measured here: past order books are not available from
 * REST. It keeps its current weight. Nothing in the app changes: copy the suggestion into
 * src/config.js by hand after reading the report.
 *
 * Needs Node 20+ and network access to the Binance market-data hosts in CONFIG.restHosts.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CONFIG } from '../src/config.js';
import * as api from '../src/data/rest.js';
import { CandleSession } from '../src/session/candleSession.js';
import { buildContext } from '../src/session/context.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import {
  flipRate, persistenceCounts, noiseSums, noiseRatio, spearman, incrementalSkill, suggestWeights,
} from './sectionStats.js';

const H = 3_600_000;
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const DAYS = Number(arg('days', 30));
const STEP = Number(arg('step', 10));
const OUT = arg('out', 'tools/measure-report.json');
const CACHE = arg('cache', '.measure-cache');
const BUCKETS = [[60, 600], [600, 1200], [1200, 2400], [2400, 3600]];
const CHECKPOINTS = [900, 1800, 2700];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => process.stderr.write(`${a.join(' ')}\n`);

async function secondsOf(source, openTime, cacheDir) {
  const file = cacheDir ? join(cacheDir, `${openTime}.json`) : null;
  if (file) try { return JSON.parse(await readFile(file, 'utf8')); } catch { /* not cached */ }
  const bars = await source.klineRange('1s', 1000, openTime, openTime + H);
  if (file) {
    await mkdir(cacheDir, { recursive: true });
    await writeFile(file, JSON.stringify(bars));
    await sleep(250); // be gentle with the exchange
  }
  return bars;
}

/** One candle: samples every STEP seconds, plus the outcome. */
function measureHour(openTime, official, context, bars, STEP) {
  const session = new CandleSession(openTime, official.o, context, () => null);
  const samples = [];
  let next = 60;
  for (const bar of bars) {
    session.addBar(bar);
    const elapsed = Math.floor((bar.t - openTime) / 1000) + 1;
    if (elapsed >= next && elapsed < 3600) {
      const s = session.snapshot();
      samples.push({
        t: elapsed, z: s.z, meter: s.consensus.net, strength: s.strength.net,
        bull: Object.fromEntries(s.consensus.rows.map((r) => [r.id, r.bull])),
      });
      next = elapsed - (elapsed % STEP) + STEP;
    }
  }
  const result = session.finalize(official).result;
  return { openTime, result, y: result === 'Green' ? 1 : result === 'Red' ? 0 : null, samples };
}

/**
 * Runs the whole measurement and returns the report object.
 * source: { serverTime, klineRange } (src/data/rest.js, or a stub in tests).
 */
export async function measure({ source = api, days = 30, step = 10, cacheDir = null } = {}) {
  const DAYS = days, STEP = step;
  const now = await source.serverTime();
  const last = Math.floor(now / H) * H - H; // newest finished hour
  const first = last - (DAYS * 24 - 1) * H;
  log(`Measuring ${DAYS * 24} hours, ${new Date(first).toISOString()} … ${new Date(last + H).toISOString()}`);

  const [hours, minutes, bars5m] = await Promise.all([
    source.klineRange('1h', H, first - 49 * H, last + H),
    source.klineRange('1m', 60_000, first - 61 * 60_000, last),
    source.klineRange('5m', 300_000, first - 290 * 300_000, last),
  ]);

  const candles = [];
  for (let t = first; t <= last; t += H) {
    const official = hours.find((b) => b.t === t);
    if (!official) continue;
    const bars = await secondsOf(source, t, cacheDir);
    if (bars.length < 3000) { log(`skip ${new Date(t).toISOString()}: ${bars.length} bars`); continue; }
    candles.push(measureHour(t, official, buildContext({ openTime: t, hours, minutes, bars5m }), bars, STEP));
    if (candles.length % 24 === 0) log(`… ${candles.length} candles`);
  }
  log(`${candles.length} candles measured (${candles.filter((c) => c.y == null).length} Neutral, left out of skill)`);

  const ids = SECTION_ORDER;
  const stepsPer = (sec) => Math.max(1, Math.round(sec / STEP));
  const report = { days: DAYS, stepSec: STEP, candles: candles.length, generated: new Date().toISOString(), sections: {} };

  for (const id of ids) {
    const r = { buckets: {}, skill: {} };
    for (const [a, b] of BUCKETS) {
      let flips = 0, nf = 0;
      const pc = { same: 0, total: 0 };
      const ns = { n: 0, sum: 0, sum2: 0, dn: 0, d2: 0 };
      for (const c of candles) {
        const series = c.samples.filter((x) => x.t >= a && x.t < b).map((x) => x.bull[id]);
        const f = flipRate(series, STEP);
        if (f != null) { flips += f; nf++; }
        const p = persistenceCounts(series, stepsPer(600));
        pc.same += p.same; pc.total += p.total;
        const n = noiseSums(series, stepsPer(60));
        for (const k of Object.keys(ns)) ns[k] += n[k];
      }
      r.buckets[`${a / 60}-${b / 60}m`] = {
        flipsPer10m: nf ? flips / nf : null,
        persistence: pc.total ? pc.same / pc.total : null,
        noise: noiseRatio(ns),
      };
    }
    // whole candle (after the first minute)
    const pc = { same: 0, total: 0 };
    for (const c of candles) {
      const p = persistenceCounts(c.samples.map((x) => x.bull[id]), stepsPer(600));
      pc.same += p.same; pc.total += p.total;
    }
    r.persistence = pc.total ? pc.same / pc.total : null;
    let gain = 0, ng = 0;
    for (const cp of CHECKPOINTS) {
      const rows = candles.map((c) => {
        const x = c.samples.find((s) => s.t >= cp);
        return x ? { z: x.z, x: x.bull[id] == null ? null : (x.bull[id] - 50) / 50, y: c.y } : null;
      }).filter(Boolean);
      const sk = incrementalSkill(rows);
      r.skill[`${cp / 60}m`] = sk;
      if (sk) { gain += sk.gain; ng++; }
    }
    r.gain = ng ? gain / ng : null;
    report.sections[id] = r;
  }

  // the meter itself and the old strength score, for comparison
  report.compare = {};
  for (const key of ['meter', 'strength']) {
    report.compare[key] = Object.fromEntries(CHECKPOINTS.map((cp) => [`${cp / 60}m`, incrementalSkill(candles.map((c) => {
      const x = c.samples.find((s) => s.t >= cp);
      return x ? { z: x.z, x: x[key] == null ? null : x[key] / 100, y: c.y } : null;
    }).filter(Boolean))]));
  }

  // redundancy: Spearman over all samples, plus each section against z
  const all = candles.flatMap((c) => c.samples);
  const corr = {};
  for (const a of ids) {
    corr[a] = { z: spearman(all.map((x) => x.bull[a]), all.map((x) => x.z)) };
    for (const b of ids) if (a !== b) corr[a][b] = spearman(all.map((x) => x.bull[a]), all.map((x) => x.bull[b]));
  }
  report.correlation = corr;

  const stats = Object.fromEntries(ids.map((id) => [id, { gain: report.sections[id].gain, persistence: report.sections[id].persistence }]));
  report.suggestedWeights = suggestWeights(stats, corr, { fixed: { liquidity: CONFIG.meter.weights.liquidity } });
  report.currentWeights = CONFIG.meter.weights;
  return report;
}

async function main() {
  const report = await measure({ days: DAYS, step: STEP, cacheDir: CACHE });
  await writeFile(OUT, JSON.stringify(report, null, 2));
  const ids = SECTION_ORDER, corr = report.correlation;

  const f = (x, d = 2) => (x == null ? '  —  ' : x.toFixed(d).padStart(6));
  console.log('\nsection     flips/10m (1-10,10-20,20-40,40-60m)   persist  noise   skill gain  ρ(z)   now → suggested');
  for (const id of ids) {
    const s = report.sections[id], b = Object.values(s.buckets);
    console.log(`${id.padEnd(11)} ${b.map((x) => f(x.flipsPer10m)).join(' ')}   ${f(s.persistence)}  ${f(b[1].noise)}  ${f(s.gain, 4)}   ${f(corr[id].z)}   ${String(CONFIG.meter.weights[id]).padStart(3)} → ${report.suggestedWeights[id]}`);
  }
  for (const [k, v] of Object.entries(report.compare)) {
    console.log(`${k.padEnd(9)} skill gain over z: ${Object.entries(v).map(([m, x]) => `${m} ${f(x?.gain, 4)}`).join('  ')}`);
  }
  console.log(`\nFull report: ${OUT}. Liquidity is not measurable from REST and keeps its weight.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
