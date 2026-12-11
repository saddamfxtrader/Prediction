#!/usr/bin/env node
/**
 * Measures how the ten card sections behave on past candles of ONE timeframe, so that
 * timeframe's Master Meter weights (TIMEFRAMES[id].meter.weights in src/config.js) can be
 * set from data instead of from how the code looks.
 *
 *   node tools/measure-sections.mjs [--tf M15] [--days 30] [--step 10] [--out tools/measure-report-m15.json] [--cache .measure-cache]
 *                                   [--forward-from 2026-12-11T00:00:00Z | off]
 *
 *   --tf  M15 | M5 | M1 (default M15). Run it once per timeframe:
 *           node tools/measure-sections.mjs --tf M15 --days 60 --step 10
 *           node tools/measure-sections.mjs --tf M5 --days 30 --step 5
 *           node tools/measure-sections.mjs --tf M1 --days 7 --step 2
 *         The default report file is tools/measure-report-<tf>.json; cached seconds are kept
 *         apart per timeframe.
 *
 * Each past candle is rebuilt from Binance 1s klines with the same CandleSession the page
 * uses (like the backfill), sampled every --step seconds. All time spans scale with the
 * candle (M15 values shown): buckets of 0.5-2.5, 2.5-5, 5-10 and 10-15 minutes, persistence
 * lag = 1/6 of the candle (2.5 min), noise lag = 1/60 (15 s), skill at the timeframe's
 * checkpoints (4/8/11 min). For every section:
 *   flip rate    bull ↔ bear switches per 10 minutes (the "speed")
 *   persistence  P(same lean one lag later | it leaned bull or bear)
 *   noise        Var(change over the noise lag) ÷ (2 × Var) — 0 = still, ≈1 = pure noise
 *   skill        walk-forward log-loss gain over the Close Estimate's z alone, at the checkpoints
 *   correlation  Spearman with every other section and with z (redundancy)
 * and a suggested weight = max(0, skill) × persistence × (1 − overlap with higher-ranked sections).
 * Also, for each section, the walk-forward skill with its 95% interval and the direction it
 * points (walkForward), and the scoreboard (tools/scoreboard.js): the meter and the old
 * strength score against the simple rule "price above the open = Up" at every checkpoint.
 *
 * The outcome follows the Binance Up/Down rule: close above the open = Up (1), below = Down
 * (0), exactly equal = a tie (null, left out). (The page's own Green / Red / Neutral result,
 * with its small Neutral band, is still in each candle's `result`.)
 *
 * Forward test (--forward-from, default FORWARD.from in tools/scoreboard.js): once that date
 * has passed, the window also keeps the --days before it, so the models of the forward test
 * are always fitted on the same earlier candles and tested on every candle since the date
 * (per section in `forward`, and in the scoreboard). The window therefore grows by one week
 * every week; --forward-from off measures only the last --days.
 *
 * Order Book Liquidity cannot be measured here: past order books are not available from
 * REST. It keeps its current weight. Nothing in the app changes: copy the suggestion into
 * the timeframe's weights in src/config.js by hand after reading the report.
 *
 * Needs Node 20+ and network access to the Binance market-data hosts in CONFIG.restHosts.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CONFIG, TIMEFRAMES, timeframe } from '../src/config.js';
import * as api from '../src/data/rest.js';
import { CandleSession } from '../src/session/candleSession.js';
import { buildContext } from '../src/session/context.js';
import { aggregateBars } from '../src/session/levels.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import {
  flipRate, persistenceCounts, noiseSums, noiseRatio, spearman, incrementalSkill, suggestWeights, walkForwardSkill, forwardSkill,
} from './sectionStats.js';
import { scoreboard, outcomeOf, FORWARD } from './scoreboard.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const TF = String(arg('tf', 'M15')).toUpperCase();
const DAYS = Number(arg('days', 30));
const STEP = Number(arg('step', 10));
const OUT = arg('out', `tools/measure-report-${TF.toLowerCase()}.json`);
const CACHE = arg('cache', '.measure-cache');
const FORWARD_FROM = String(arg('forward-from', FORWARD.from));
const INTERVAL_MS = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000 };

/** Time spans of one timeframe, in seconds (M15: buckets 0.5-2.5/2.5-5/5-10/10-15 min, lags 150 and 15, checkpoints 240/480/660). */
export function spans(tfIn) {
  const tf = timeframe(tfIn);
  const L = tf.sec;
  return {
    // (M1's score starts at 1/6 of the candle: its first bucket is empty and left out)
    buckets: [[tf.meter.minElapsedSec, L / 6], [L / 6, L / 3], [L / 3, (2 * L) / 3], [(2 * L) / 3, L]].filter(([a, b]) => b > a),
    checkpoints: tf.checkpoints.map((m) => m * 60),
    persistLag: L / 6,
    noiseLag: L / 60,
  };
}
const minutesLabel = (sec) => `${+(sec / 60).toFixed(2)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => process.stderr.write(`${a.join(' ')}\n`);

async function secondsOf(source, openTime, cacheDir, tf) {
  const file = cacheDir ? join(cacheDir, `${tf.id}-${openTime}.json`) : null;
  if (file) try { return JSON.parse(await readFile(file, 'utf8')); } catch { /* not cached */ }
  const bars = await source.klineRange('1s', 1000, openTime, openTime + tf.ms);
  if (file) {
    await mkdir(cacheDir, { recursive: true });
    await writeFile(file, JSON.stringify(bars));
    await sleep(250); // be gentle with the exchange
  }
  return bars;
}

/** One candle: samples every STEP seconds, plus the outcome (y: Binance Up/Down rule, null for a tie). */
function measureHour(openTime, official, context, bars, STEP, tf) {
  const session = new CandleSession(openTime, official.o, context, () => null, tf);
  const samples = [];
  let next = tf.meter.minElapsedSec;
  for (const bar of bars) {
    session.addBar(bar);
    const elapsed = Math.floor((bar.t - openTime) / 1000) + 1;
    if (elapsed >= next && elapsed < tf.sec) {
      const s = session.snapshot();
      samples.push({
        t: elapsed, z: s.z, meter: s.consensus.net, strength: s.strength.net,
        meterSide: s.consensus.side, strengthSide: s.strength.side,
        bull: Object.fromEntries(s.consensus.rows.map((r) => [r.id, r.bull])),
      });
      next = elapsed - (elapsed % STEP) + STEP;
    }
  }
  // the page's own Green / Red / Neutral (|move| within 0.15 × the expected candle move = Neutral)
  const move = official.c - official.o;
  const band = (session.snapshot(official.c).expectedMove || 0) * CONFIG.neutralBandSigma;
  const result = move > band ? 'Green' : move < -band ? 'Red' : 'Neutral';
  return { openTime, result, y: outcomeOf(official.o, official.c), samples };
}

/**
 * Runs the whole measurement for one timeframe and returns the report object.
 * source: { serverTime, klineRange } (src/data/rest.js, or a stub in tests).
 * tf: 'M15' | 'M5' | 'M1' (default M15).
 * forwardFrom: ms where the forward test starts (default FORWARD.from; null = no forward test).
 */
export async function measure({
  source = api, days = 30, step = 10, cacheDir = null, tf: tfIn = 'M15', forwardFrom = Date.parse(FORWARD.from),
} = {}) {
  const tf = timeframe(tfIn);
  const cal = tf.calibration;
  const { buckets: BUCKETS, checkpoints: CHECKPOINTS, persistLag, noiseLag } = spans(tf);
  const DAYS = days, STEP = step;
  const now = await source.serverTime();
  const last = Math.floor(now / tf.ms) * tf.ms - tf.ms; // newest finished candle
  const count = Math.max(1, Math.round((DAYS * 86_400_000) / tf.ms));
  const forward = Number.isFinite(forwardFrom) ? forwardFrom : null;
  // after the forward test has started, also keep the --days before it (the fixed training candles)
  const started = forward != null && forward <= last;
  const first = Math.min(last - (count - 1) * tf.ms, started ? Math.floor(forward / tf.ms) * tf.ms - count * tf.ms : Infinity);
  log(`Measuring ${(last - first) / tf.ms + 1} ${tf.label} candles, ${new Date(first).toISOString()} … ${new Date(last + tf.ms).toISOString()}`);

  const rangeMs = tf.windows.long * 1000;
  // bars under a minute (M1's 5 s blocks and 15 s ranges) are built from the candles' own
  // seconds as the replay goes, as the page builds them from the kept seconds
  const local = (ms) => ms < 60_000;
  const [candleBars, minutes, blocks, ranges] = await Promise.all([
    source.klineRange(tf.interval, tf.ms, first - (tf.contextCandles + 1) * tf.ms, last + tf.ms),
    source.klineRange('1m', 60_000, first - (tf.contextMinutes + 1) * 60_000, last),
    local(cal.blockMs) ? [] : source.klineRange(cal.interval, cal.blockMs, first - (cal.lookback + 2) * cal.blockMs, last),
    tf.rangeInterval === cal.interval ? null
      : local(rangeMs) ? [] : source.klineRange(tf.rangeInterval, INTERVAL_MS[tf.rangeInterval], first - 50 * rangeMs, last),
  ]);

  const candles = [];
  const minBars = Math.round(tf.sec * (5 / 6)); // M15: 750
  for (let t = first; t <= last; t += tf.ms) {
    const official = candleBars.find((b) => b.t === t);
    if (!official) continue;
    const bars = await secondsOf(source, t, cacheDir, tf);
    if (bars.length < minBars) { log(`skip ${new Date(t).toISOString()}: ${bars.length} bars`); continue; }
    const recent = (list, ms) => (local(ms) ? list.slice(-1001) : list); // only bars before t are in a local list
    const context = buildContext({ openTime: t, candles: candleBars, minutes, blocks: recent(blocks, cal.blockMs),
      ranges: ranges ? recent(ranges, rangeMs) : recent(blocks, cal.blockMs) }, tf);
    if (local(cal.blockMs)) blocks.push(...aggregateBars(bars, cal.blockMs));
    if (ranges && local(rangeMs)) ranges.push(...aggregateBars(bars, rangeMs));
    candles.push(measureHour(t, official, context, bars, STEP, tf));
    if (candles.length % 24 === 0) log(`… ${candles.length} candles`);
  }
  const ties = candles.filter((c) => c.y == null).length;
  const later = forward == null ? 0 : candles.filter((c) => c.openTime >= forward).length;
  log(`${candles.length} candles measured (${ties} closed exactly at the open, left out of skill`
    + `${forward == null ? '' : `; ${later} in the forward test since ${new Date(forward).toISOString()}`})`);

  const ids = SECTION_ORDER;
  const stepsPer = (sec) => Math.max(1, Math.round(sec / STEP));
  const report = {
    timeframe: tf.id, days: DAYS, stepSec: STEP, candles: candles.length, generated: new Date().toISOString(),
    period: candles.length ? { from: new Date(candles[0].openTime).toISOString(), to: new Date(candles.at(-1).openTime + tf.ms).toISOString() } : null,
    forwardFrom: forward == null ? null : new Date(forward).toISOString(),
    sections: {},
  };

  for (const id of ids) {
    const r = { buckets: {}, skill: {}, walkForward: {}, forward: {} };
    for (const [a, b] of BUCKETS) {
      let flips = 0, nf = 0;
      const pc = { same: 0, total: 0 };
      const ns = { n: 0, sum: 0, sum2: 0, dn: 0, d2: 0 };
      for (const c of candles) {
        const series = c.samples.filter((x) => x.t >= a && x.t < b).map((x) => x.bull[id]);
        const f = flipRate(series, STEP);
        if (f != null) { flips += f; nf++; }
        const p = persistenceCounts(series, stepsPer(persistLag));
        pc.same += p.same; pc.total += p.total;
        const n = noiseSums(series, stepsPer(noiseLag));
        for (const k of Object.keys(ns)) ns[k] += n[k];
      }
      r.buckets[`${minutesLabel(a)}-${minutesLabel(b)}m`] = {
        flipsPer10m: nf ? flips / nf : null,
        persistence: pc.total ? pc.same / pc.total : null,
        noise: noiseRatio(ns),
      };
    }
    // whole candle (after the first minute)
    const pc = { same: 0, total: 0 };
    for (const c of candles) {
      const p = persistenceCounts(c.samples.map((x) => x.bull[id]), stepsPer(persistLag));
      pc.same += p.same; pc.total += p.total;
    }
    r.persistence = pc.total ? pc.same / pc.total : null;
    let gain = 0, ng = 0;
    for (const cp of CHECKPOINTS) {
      const rows = candles.map((c) => {
        const x = c.samples.find((s) => s.t >= cp);
        return x ? { z: x.z, x: x.bull[id] == null ? null : (x.bull[id] - 50) / 50, y: c.y, openTime: c.openTime } : null;
      }).filter(Boolean);
      const sk = incrementalSkill(rows);
      r.skill[`${cp / 60}m`] = sk;
      r.walkForward[`${cp / 60}m`] = walkForwardSkill(rows);
      r.forward[`${cp / 60}m`] = forward == null ? null
        : forwardSkill(rows.filter((x) => x.openTime < forward), rows.filter((x) => x.openTime >= forward));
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

  // the honest scoreboard: the meter against the simple rule, with 95% intervals
  report.scoreboard = scoreboard(candles, CHECKPOINTS, tf.sec, { forwardFrom: forward });

  const stats = Object.fromEntries(ids.map((id) => [id, { gain: report.sections[id].gain, persistence: report.sections[id].persistence }]));
  report.suggestedWeights = suggestWeights(stats, corr, { fixed: { liquidity: tf.meter.weights.liquidity } });
  report.currentWeights = tf.meter.weights;
  return report;
}

async function main() {
  if (!TIMEFRAMES[TF]) throw new Error(`--tf must be one of ${Object.keys(TIMEFRAMES).join(', ')}`);
  const tf = TIMEFRAMES[TF];
  const forwardFrom = FORWARD_FROM === 'off' ? null : Date.parse(FORWARD_FROM);
  if (Number.isNaN(forwardFrom)) throw new Error('--forward-from must be an ISO date (2026-12-07T00:00:00Z) or off');
  const report = await measure({ days: DAYS, step: STEP, cacheDir: CACHE, tf, forwardFrom });
  await writeFile(OUT, JSON.stringify(report, null, 2));
  const ids = SECTION_ORDER, corr = report.correlation;

  const f = (x, d = 2) => (x == null ? '  —  ' : x.toFixed(d).padStart(6));
  console.log(`\n${tf.label} section flips/10m (${Object.keys(report.sections[ids[0]].buckets).join(',')})   persist  noise   skill gain  ρ(z)   now → suggested`);
  for (const id of ids) {
    const s = report.sections[id], b = Object.values(s.buckets);
    console.log(`${id.padEnd(11)} ${b.map((x) => f(x.flipsPer10m)).join(' ')}   ${f(s.persistence)}  ${f(b[1].noise)}  ${f(s.gain, 4)}   ${f(corr[id].z)}   ${String(tf.meter.weights[id]).padStart(3)} → ${report.suggestedWeights[id]}`);
  }
  for (const [k, v] of Object.entries(report.compare)) {
    console.log(`${k.padEnd(9)} skill gain over z: ${Object.entries(v).map(([m, x]) => `${m} ${f(x?.gain, 4)}`).join('  ')}`);
  }
  console.log('\nScoreboard (meter vs the simple rule "price above open = Up", same candles, 95% interval):');
  const p = (x) => (x == null ? '  —  ' : `${(x * 100).toFixed(1)}%`.padStart(6));
  for (const c of report.scoreboard.checkpoints) {
    const m = c.meter, d = m.paired.diff;
    console.log(`${`${c.minute}m`.padEnd(6)} meter ${p(m.paired.score)}  rule ${p(m.paired.rule)}  diff ${d ? `${(d.mean * 100).toFixed(1)} [${(d.lo * 100).toFixed(1)}, ${(d.hi * 100).toFixed(1)}]` : '—'}  `
      + `disagree ${m.disagree.n}× meter right ${p(m.disagree.rate)}  info ${f(m.info?.gain, 4)} [${f(m.info?.lo, 4)}, ${f(m.info?.hi, 4)}]  ${m.verdict ?? '—'}`);
  }
  const fw = report.scoreboard.forward;
  if (fw) {
    console.log(`\nForward test since ${fw.from}: ${fw.candles} candles (models fitted only on the candles before)`);
    for (const c of report.scoreboard.checkpoints) {
      const m = c.forward;
      console.log(`${`${c.minute}m`.padEnd(6)} meter ${p(m.paired.score)}  rule ${p(m.paired.rule)}  info ${f(m.info?.gain, 4)} [${f(m.info?.lo, 4)}, ${f(m.info?.hi, 4)}]  ${m.verdict ?? '—'}`);
    }
  }
  console.log(`\nFull report: ${OUT}. Liquidity is not measurable from REST and keeps its weight.`);
  console.log(`Readable page: node tools/scoreboard-summary.mjs ${OUT} --out scoreboard.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
