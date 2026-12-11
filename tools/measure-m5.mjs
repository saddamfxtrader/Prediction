#!/usr/bin/env node
/**
 * Measures BTC Up or Down 5m (Binance Prediction) the way it is traded with the floating
 * window: what the PiP showed at every moment, when the M5 signal sounded, and how the
 * 5-minute candle closed.
 *
 *   node tools/measure-m5.mjs [--days 30] [--out tools/measure-report-signal.json] [--cache .measure-cache]
 *                             [--forward-from 2026-12-12T00:00:00Z | off] [--zips DIR]
 *
 * The three dashboards (M15, M5, M1) are replayed second by second on Binance 1s klines with
 * the same code the page uses (tools/replay.js: CandleSession, the Close Estimate, MeterState
 * with its hysteresis). Every 5 seconds one row is kept: the 5-minute candle the moment falls
 * in, how far into it (off), where the price stands against its open in sigmas of the time
 * left (z: sigma from the 60 one-minute bars before the 5-minute open, nothing later), each
 * timeframe's side (the ALL 3 banner) and the close by the Binance rule (y: above the open 1,
 * below 0, exactly equal null). Beside the rows, the M5 signal (src/engine/m5Signal.js, rule 2:
 * during one M5 candle it tells how the NEXT one closes) is evaluated as the page does, every
 * SIGNAL.gridSec seconds with the hour's quota (HourCount), the first one for each next candle
 * (the moment its sound plays), and scored on that next candle's close. tools/m5.js turns the
 * rows into the report; tools/scoreboard-summary.mjs into the run page.
 *
 * Downloads (each once, kept in --cache): 1s klines of the replayed days and of the 2 days
 * before them (M1's 5-second calibration blocks), and 1-minute and longer klines of the 30
 * days before (contexts and the 30-day Close Estimate history). --zips: a folder of
 * data.binance.vision daily 1s zips (BTCUSDT-1s-YYYY-MM-DD.zip) for every day instead.
 *
 * Forward test: as in measure-sections, once FORWARD.from has passed the window also keeps
 * the --days before it, so the fair-price model is always fitted on the same earlier candles.
 *
 * Order Book Liquidity cannot be replayed (no past order books on REST), so that section has
 * no reading here; the M5 signal does not read it. Nothing in the app changes.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as api from '../src/data/rest.js';
import { SIGNAL } from '../src/config.js';
import { evaluateSignal, SignalState, HourCount, sigmaOf, targetOf } from '../src/engine/m5Signal.js';
import { History, Replayer, readDayZip, upTo, DAY, KLINE_OF_MS } from './replay.js';
import { FORWARD, outcomeOf } from './scoreboard.js';
import { m5Report, sideCode, FRAMES, M5_MS, OFFSETS, SPREAD } from './m5.js';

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

/** The finished M5 candles the page hands the signal (its context's, src/main.js look()). */
export const SIGNAL_CANDLES = 60;

/**
 * The inputs of the M5 signal at one replayed moment (what src/main.js look() hands the live
 * rule). at: Replayer sample; sigma: σ of the 1-minute bars before the M5 open; candles: the
 * finished M5 bars before it, oldest first ({ t, o, h, l, c, v, bv }); quota: HourCount.quota().
 */
export function signalInput(at, open, sigma, candles = [], quota = undefined) {
  const f5 = at.frames.M5, f15 = at.frames.M15, f1 = at.frames.M1;
  const ctx = f5.session?.context ?? {};
  const s = f5.snap;
  const hour = Math.floor(at.m5 / 3_600_000) * 3_600_000;
  return {
    off: at.off, price: at.price, open, sigma, live: true, quota,
    high: s?.high ?? null, low: s?.low ?? null, volume: s?.volume?.total ?? null, buyVolume: s?.volume?.buy ?? null,
    candles, h1Open: at.m5 === hour ? open : candles.find((b) => b.t === hour)?.o ?? null,
    levels: s?.levels ?? [], structure: { internal: s?.structure?.internal ?? null, external: s?.structure?.external ?? null },
    m5: f5.model, m15: f15?.model ?? null, m1: f1?.model ?? null,
    atr: ctx.atr ?? null, prevHigh: ctx.prevHigh ?? null, prevLow: ctx.prevLow ?? null,
    m15Open: f15?.session?.open ?? null,
  };
}

/**
 * Runs the replay and returns the report (m5Report of the rows).
 * source: { serverTime, klineRange } (src/data/rest.js, or a stub in tests).
 * forwardFrom: ms where the forward test starts (default FORWARD.from; null = none).
 * zips: a folder of daily 1s zips (no download). keepRows: also return the raw rows and signals.
 */
export async function measureM5({
  source = api, days = 30, cacheDir = null, zips = null, forwardFrom = Date.parse(FORWARD.from), keepRows = false, log = () => {}, reps,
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
  const rp = new Replayer({ hist, everySec: 5 });
  for (let d = secondsFrom; d < first; d += DAY) {
    const secs = await secondsOf(io, d, d + DAY);
    hist.addDay(secs);
    rp.day(secs, () => {}, Infinity); // the sessions run, nothing is sampled
  }

  const rows = [], list = [];
  const state = new SignalState();
  const hour = new HourCount();
  const sigmas = new Map();
  const sigmaAt = (m5) => {
    if (!sigmas.has(m5)) sigmas.set(m5, sigmaOf(upTo(hist.m1, m5, SIGNAL.sigmaMinutes + 1)));
    return sigmas.get(m5);
  };
  let fives = new Map();
  const onSample = (at) => {
    if (at.off < 5 || at.off >= 300 || at.tau > end) return;
    const five = fives.get(at.m5);
    const sigma = sigmaAt(at.m5);
    if (!five || !finite(at.price) || !finite(sigma) || sigma <= 0) return;
    const y = outcomeOf(five.o, five.c);
    const sides = FRAMES.map((id) => sideCode(at.frames[id]?.model?.side ?? null));
    // the M5 signal about the next candle: on its grid, as the page looks (every look is live here)
    const target = targetOf(at.m5);
    if (at.frames.M5?.session && at.off % SIGNAL.gridSec === 0) {
      if (at.off >= SIGNAL.window.fromSec && at.off <= SIGNAL.window.toSec) hour.decided(target);
      const res = evaluateSignal(signalInput(at, five.o, sigma, upTo(hist.m5, at.m5, SIGNAL_CANDLES), hour.quota(target)));
      const hit = state.step(target, res);
      if (hit) {
        hour.add(target);
        list.push({
          t: at.tau, m5: at.m5, target, off: at.off, side: hit.side === 'Up' ? 1 : -1, prob: hit.prob, tier: hit.tier,
          forced: !!hit.quota?.forced, run: at.price - five.o, y: null,
        });
      }
    }
    rows.push({
      t: at.tau, m5: at.m5, off: at.off,
      z: Math.log(at.price / five.o) / (sigma * Math.sqrt((300 - at.off) / 60)),
      y, sides,
    });
  };
  for (let d = first; d < end; d += DAY) {
    const stop = Math.min(d + DAY, end);
    const secs = await secondsOf(io, d, stop);
    hist.addDay(secs);
    fives = new Map(upTo(hist.m5, stop, Math.ceil((stop - d) / M5_MS) + 1).filter((b) => b.t >= d && b.t + M5_MS <= end).map((b) => [b.t, b]));
    rp.day(secs, onSample, d);
    log(`… ${new Date(stop).toISOString()} (${rows.length} moments, ${list.length} signals)`);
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
  // typical 1-minute move in dollars over the last 7 days (for the fair-price table)
  const m5s = upTo(hist.m5, end, Math.ceil((end - first) / M5_MS) + 1).filter((b) => b.t >= first);
  const recent = m5s.filter((b) => b.t >= end - 7 * DAY)
    .map((b) => { const s = sigmaAt(b.t); return finite(s) ? s * b.o : null; }).filter(finite).sort((a, b) => a - b);
  const report = m5Report(rows, {
    days,
    generated: new Date().toISOString(),
    period: { from: new Date(first).toISOString(), to: new Date(end).toISOString() },
    candles: m5s.length,
    ties: m5s.filter((b) => outcomeOf(b.o, b.c) == null).length,
    moments: rows.length,
    sigmaUsd: recent.length ? recent[Math.floor(recent.length / 2)] : null,
  }, {
    forwardFrom: forward, reps,
    signal: { list: scored, hoursByHour: hoursByHour(first), forwardHoursByHour: forward != null ? hoursByHour(forward) : null, days: wholeDays },
  });
  return keepRows ? { report, rows, signals: scored } : report;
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
  const s = report.m5Signal?.whole;
  if (s) console.log(`\nM5 signal (next candle): ${s.n} signals, ${s.perHour?.toFixed(2)} per hour, win ${p(s.win)}% [${p(s.lo)},${p(s.hi)}] (strong ${s.strong.n}: ${p(s.strong.win)}%, quota ${s.quota.n}: ${p(s.quota.win)}%), simple reversal ${p(s.simple.win)}%, hours under ${SIGNAL.quota.minPerHour}: ${p(s.hoursUnderMin)}%`);
  console.log(`\nM5: ${report.candles} candles, ${report.moments} moments. Edge in cents (win rate − fair price), 95% interval:`);
  for (const x of report.signals) {
    const cells = Object.entries(x.cells).map(([k, c]) => `${k === 'any' ? 'any' : `${k}s`} ${c.verdict ? `${p(c.edge)} [${p(c.lo)},${p(c.hi)}] n=${c.n}` : `n=${c.n}`}`);
    console.log(`${x.id.padEnd(6)} ${cells.join('  ')}`);
  }
  console.log(`\nFull report: ${out} (offsets ${OFFSETS.join(', ')} s, spread ${SPREAD * 100}¢).`);
  console.log(`Readable page: node tools/scoreboard-summary.mjs ${out} --out scoreboard.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
