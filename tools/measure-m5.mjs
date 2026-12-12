#!/usr/bin/env node
/**
 * Measures the M5 signal (src/engine/m5Signal.js, rule 4: during one M5 candle it tells how the
 * NEXT one closes, trend following in layers) on past days, the way the page runs it: how
 * often it sounds, how often the next candle closed its way, and how near the candles
 * without a signal came (the most layers passed at a look).
 *
 *   node tools/measure-m5.mjs [--days 30] [--out tools/measure-report-signal.json] [--cache .measure-cache]
 *                             [--forward-from 2026-12-12T00:00:00Z | off] [--zips DIR]
 *
 * The three dashboards (M15, M5, M1) are replayed second by second on Binance 1s klines with
 * the same code the page uses (tools/replay.js: CandleSession, the Close Estimate, MeterState
 * with its hysteresis). The M5 signal is evaluated as the page does, at the window's seconds
 * (every `everySec`: the page looks every SIGNAL.gridSec), with the hour's maximum (HourCount),
 * the first one for each next candle (the moment its sound plays), and scored on that next
 * candle's close. tools/m5.js turns the signals into the report; tools/scoreboard-summary.mjs
 * into the run page.
 *
 * Downloads (each once, kept in --cache): 1s klines of the replayed days and of the 2 days
 * before them (M1's 5-second calibration blocks), and 1-minute and longer klines of the 30
 * days before (contexts and the 30-day Close Estimate history). --zips: a folder of
 * data.binance.vision daily 1s zips (BTCUSDT-1s-YYYY-MM-DD.zip) for every day instead.
 *
 * Forward test: once FORWARD.from has passed, the window also keeps the --days before it, and
 * the signals from it on are counted apart (the proof that was not used to choose the rule).
 *
 * Order Book Liquidity cannot be replayed (no past order books on REST) and the Levels list is
 * not rebuilt: those components are left out of the count (tools/replay.js REPLAY_SKIPPED), so
 * the signals here are at most what the page would give. Nothing in the app changes.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as api from '../src/data/rest.js';
import { SIGNAL } from '../src/config.js';
import { evaluateSignal, SignalState, HourCount, sigmaOf, targetOf, LAYERS } from '../src/engine/m5Signal.js';
import { componentsOf, agreementOf } from '../src/engine/agreement.js';
import { History, Replayer, readDayZip, upTo, DAY, KLINE_OF_MS, REPLAY_SKIPPED, replayView } from './replay.js';
import { FORWARD, outcomeOf } from './scoreboard.js';
import { m5Report, M5_MS } from './m5.js';

/** Days of history before the replay: contexts and the 30-day Close Estimate (M15, M5). */
export const WARM_DAYS = 30;
/** Of those, the days replayed from 1s bars (M1's 5 s calibration blocks and 15 s ranges: 2 days). */
export const WARM_SECOND_DAYS = 2;
const finite = (x) => x != null && Number.isFinite(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);

/** One stretch of 1s klines, from --zips, from the cache or from the exchange (then cached). */
async function secondsOf({ source, zips, cacheDir }, from, to) {
  if (zips) {
    const file = join(zips, `BTCUSDT-1s-${isoDay(from)}.zip`);
    if (!existsSync(file)) throw new Error(`missing ${file}`);
    return readDayZip(file).filter((b) => b.t >= from && b.t < to);
  }
  const file = cacheDir ? join(cacheDir, `S1-${from}-${to}.json`) : null;
  if (file) try { return JSON.parse(await readFile(file, 'utf8')); } catch { /* not cached */ }
  const bars = await source.klineRange('1s', 1000, from, to);
  if (file) {
    await mkdir(cacheDir, { recursive: true });
    await writeFile(file, JSON.stringify(bars));
    await sleep(250); // be gentle with the exchange
  }
  return bars;
}

/**
 * The rule at one replayed moment, as the page evaluates it (src/signal/signalFeed.js #moment):
 * the reading of every component the replay can rebuild, the running candle's move in σ
 * (sigma: the rms 1-minute return of the hour before it), the M5 path's consistency and the
 * run of passing seconds before (streak: the last result's). count: HourCount.count(target).
 */
let skipIds = null;
export function signalAt(at, count = 0, { sigma = null, streak = null } = {}) {
  const view = componentsOf(replayView(at));
  skipIds ??= new Set(view.components.filter(REPLAY_SKIPPED).map((c) => c.id));
  const s5 = at.frames.M5?.snap ?? null;
  const moveSigma = finite(sigma) && sigma > 0 && s5?.open > 0 && at.price > 0 ? Math.log(at.price / s5.open) / (sigma * Math.sqrt(5)) : null;
  return evaluateSignal({
    off: at.off, live: true, count, agreement: agreementOf(view, { skip: skipIds }),
    moveSigma, consistency: s5?.volatility?.consistency ?? null, streak,
  });
}

/**
 * Runs the replay and returns the report (m5Report).
 * source: { serverTime, klineRange } (src/data/rest.js, or a stub in tests).
 * forwardFrom: ms where the forward test starts (default FORWARD.from; null = none).
 * zips: a folder of daily 1s zips (no download). keepRows: also return the scored signals
 * and the number of replayed moments. everySec: the replay's step (the page looks every
 * SIGNAL.gridSec second; a larger step is quicker and sees fewer looks).
 */
export async function measureM5({
  source = api, days = 30, cacheDir = null, zips = null, forwardFrom = Date.parse(FORWARD.from), keepRows = false, log = () => {}, reps,
  everySec = SIGNAL.gridSec,
} = {}) {
  const now = await source.serverTime();
  const end = Math.floor(now / M5_MS) * M5_MS; // close of the newest finished 5-minute candle
  const span = Math.round((days * DAY) / M5_MS) * M5_MS;
  const forward = finite(forwardFrom) ? forwardFrom : null;
  let first = Math.floor((end - span) / DAY) * DAY; // a UTC day: every timeframe's candle starts there
  if (forward != null && forward < end) first = Math.min(first, Math.floor((forward - span) / DAY) * DAY);
  log(`Replaying ${new Date(first).toISOString()} … ${new Date(end).toISOString()} (${Math.round((end - first) / M5_MS)} five-minute candles)`);
  const io = { source, zips, cacheDir };

  // history: 1-minute and longer klines of the warm-up days (or the zips), then 1s bars
  const hist = new History();
  const warmFrom = first - WARM_DAYS * DAY, secondsFrom = first - WARM_SECOND_DAYS * DAY;
  if (zips) {
    for (let d = warmFrom; d < secondsFrom; d += DAY) hist.addDay(await secondsOf(io, d, d + DAY));
  } else {
    for (const [ms, interval] of Object.entries(KLINE_OF_MS)) hist.addBars(Number(ms), await source.klineRange(interval, Number(ms), warmFrom, secondsFrom));
  }
  const rp = new Replayer({ hist, everySec });
  for (let d = secondsFrom; d < first; d += DAY) {
    const secs = await secondsOf(io, d, d + DAY);
    hist.addDay(secs);
    rp.day(secs, () => {}, Infinity); // the sessions run, nothing is sampled
  }

  const list = [];
  let moments = 0;
  const state = new SignalState();
  const hour = new HourCount();
  const sigmas = new Map();
  const sigmaAt = (m5) => {
    if (!sigmas.has(m5)) sigmas.set(m5, sigmaOf(upTo(hist.m1, m5, SIGNAL.sigmaMinutes + 1)));
    return sigmas.get(m5);
  };
  let fives = new Map();
  const closest = new Map(); // decision candle → the most layers passed at a look
  const streaks = new Map(); // decision candle → the run of passing seconds (the hold layer)
  const onSample = (at) => {
    if (at.off < 5 || at.off >= 300 || at.tau > end) return;
    const five = fives.get(at.m5);
    const sigma = sigmaAt(at.m5);
    if (!five || !finite(at.price) || !finite(sigma) || sigma <= 0) return;
    moments++;
    // the M5 signal about the next candle: at the window's seconds, as the page looks (every look is live here)
    const target = targetOf(at.m5);
    if (!at.frames.M5?.session || at.off < SIGNAL.window.fromSec || at.off > SIGNAL.window.toSec || at.off % SIGNAL.gridSec !== 0) return;
    const res = signalAt(at, hour.count(target), { sigma, streak: streaks.get(at.m5) ?? null });
    streaks.set(at.m5, res.streak);
    const layers = Math.round(res.progress * LAYERS.length);
    if (!closest.has(at.m5) || layers > closest.get(at.m5)) closest.set(at.m5, layers);
    const hit = state.step(target, res);
    if (hit) {
      hour.add(target);
      list.push({ t: at.tau, m5: at.m5, target, off: at.off, side: hit.side === 'Up' ? 1 : -1, strength: hit.strength, run: at.price - five.o, y: null });
    }
  };
  for (let d = first; d < end; d += DAY) {
    const stop = Math.min(d + DAY, end);
    const secs = await secondsOf(io, d, stop);
    hist.addDay(secs);
    fives = new Map(upTo(hist.m5, stop, Math.ceil((stop - d) / M5_MS) + 1).filter((b) => b.t >= d && b.t + M5_MS <= end).map((b) => [b.t, b]));
    for (const k of streaks.keys()) if (k < d - M5_MS) streaks.delete(k);
    rp.day(secs, onSample, d);
    log(`… ${new Date(stop).toISOString()} (${moments} moments, ${list.length} signals)`);
  }

  // each signal's result: how its target candle closed (a target past the end is left out)
  const closes = new Map(upTo(hist.m5, end, Math.ceil((end - first) / M5_MS) + 2).map((b) => [b.t, b]));
  const scored = [];
  for (const x of list) {
    const b = closes.get(x.target);
    if (!b || x.target + M5_MS > end) continue;
    scored.push({ ...x, y: outcomeOf(b.o, b.c) });
  }
  // replayed hours per UTC hour of the day (signals per hour), and the whole days replayed
  const hoursByHour = (from) => {
    const h = Array(24).fill(0);
    for (let t = Math.max(first, from); t < end; t += M5_MS) h[new Date(t).getUTCHours()] += M5_MS / 3_600_000;
    return h;
  };
  const wholeDays = [];
  for (let d = first; d + DAY <= end; d += DAY) wholeDays.push(d);
  const m5s = upTo(hist.m5, end, Math.ceil((end - first) / M5_MS) + 1).filter((b) => b.t >= first);
  const report = m5Report({
    days,
    generated: new Date().toISOString(),
    period: { from: new Date(first).toISOString(), to: new Date(end).toISOString() },
    candles: m5s.length,
    ties: m5s.filter((b) => outcomeOf(b.o, b.c) == null).length,
    moments,
    closest: closestSummary([...closest.values()]),
  }, {
    forwardFrom: forward, reps,
    signal: { list: scored, hoursByHour: hoursByHour(first), forwardHoursByHour: forward != null ? hoursByHour(forward) : null, days: wholeDays },
  });
  return keepRows ? { report, moments, signals: scored } : report;
}

/**
 * How near the candles came: the most layers passed at a look per decision candle (of
 * LAYERS.length; all = a signal) { candles, layers, max, p90, median, all }.
 */
export function closestSummary(layers) {
  const x = layers.filter(finite).sort((a, b) => a - b);
  const q = (p) => (x.length ? x[Math.min(x.length - 1, Math.floor(p * x.length))] : null);
  return { candles: x.length, layers: LAYERS.length, max: x.at(-1) ?? null, p90: q(0.9), median: q(0.5), all: x.filter((v) => v === LAYERS.length).length };
}

async function main() {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
  };
  const days = Number(arg('days', 30));
  const out = arg('out', 'tools/measure-report-signal.json');
  const from = String(arg('forward-from', FORWARD.from));
  const forwardFrom = from === 'off' ? null : Date.parse(from);
  if (Number.isNaN(forwardFrom)) throw new Error('--forward-from must be an ISO date (2026-12-12T00:00:00Z) or off');
  const report = await measureM5({
    days, cacheDir: arg('cache', '.measure-cache'), zips: arg('zips', null), forwardFrom, log: (...a) => process.stderr.write(`${a.join(' ')}\n`),
  });
  await writeFile(out, JSON.stringify(report, null, 2));
  const p = (x) => (x == null ? '   —  ' : `${(x * 100).toFixed(1)}`.padStart(6));
  for (const [name, s] of [['whole period', report.m5Signal?.whole], ['forward test', report.m5Signal?.forward]]) {
    if (!s) continue;
    console.log(`\nM5 signal (next candle), ${name}: ${s.n} signals, ${s.perHour?.toFixed(2) ?? '—'} per hour, win ${p(s.win)}% [${p(s.lo)},${p(s.hi)}], edge ${p(s.edge.edge)} points, simple trend ${p(s.simple.win)}%, hours without a signal: ${p(s.hoursWithout)}%, lead ${s.minLeadSec ?? '—'}–${s.maxLeadSec ?? '—'} s`);
  }
  const c = report.closest;
  console.log(`\nM5: ${report.candles} candles, ${report.moments} moments; closest look per candle: ${c?.max ?? '—'} of ${c?.layers ?? '—'} layers at best (median ${c?.median ?? '—'}). Full report: ${out}.`);
  console.log(`Readable page: node tools/scoreboard-summary.mjs ${out} --out scoreboard.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
