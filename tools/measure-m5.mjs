#!/usr/bin/env node
/**
 * Measures BTC Up or Down 5m (Binance Prediction) the way it is traded with the floating
 * window: what the PiP showed at every moment, and how the 5-minute candle closed.
 *
 *   node tools/measure-m5.mjs [--days 30] [--out tools/measure-report-m5.json] [--cache .measure-cache]
 *                             [--forward-from 2026-12-07T00:00:00Z | off]
 *
 * The four dashboards (H8, H4, H1, M15) are replayed second by second on Binance 1s klines
 * with the same code the page uses (CandleSession, MeterState: masterBias with its hysteresis, the PiP's
 * ALL 4 banner and AlignAlert, the "all four agree" sound). Every 30 seconds one row is kept:
 * the 5-minute candle the moment falls in, how far into it (off), where the price stands
 * against its open in sigmas of the time left (z: sigma from the 60 one-minute bars before
 * the 5-minute open, nothing later), each timeframe's side, the sound, and the close by the
 * Binance rule (y: above the open 1, below 0, exactly equal null). tools/m5.js turns the rows
 * into the report; tools/scoreboard-summary.mjs into the run page.
 *
 * Forward test: as in measure-sections, once FORWARD.from has passed the window also keeps
 * the --days before it, so the fair-price model is always fitted on the same earlier candles.
 *
 * Order Book Liquidity cannot be replayed (no past order books on REST), so that section has
 * no reading here, as in measure-sections. Nothing in the app changes.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TIMEFRAMES, timeframe } from '../src/config.js';
import * as api from '../src/data/rest.js';
import { CandleSession } from '../src/session/candleSession.js';
import { buildContext } from '../src/session/context.js';
import { MeterState } from '../src/engine/meterState.js';
import { AlignAlert } from '../src/ui/pipModel.js';
import { FORWARD, outcomeOf } from './scoreboard.js';
import { m5Report, sideCode, FRAMES, M5_MS, OFFSETS, SPREAD } from './m5.js';

const MIN = 60_000, SAMPLE = 30_000, DAY = 86_400_000;
const INTERVAL_MS = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '4h': 14_400_000, '8h': 28_800_000 };
const SIGMA_MINUTES = 60;
const finite = (x) => x != null && Number.isFinite(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Bars with t < time (sorted by t), the last `keep` of them. */
function upTo(bars, time, keep) {
  let lo = 0, hi = bars.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (bars[mid].t < time) lo = mid + 1; else hi = mid; }
  return bars.slice(Math.max(0, lo - keep), lo);
}

/** Realized sigma of 1-minute log returns (close to close) of the bars, or null. */
export function sigmaOf(bars) {
  const r = [];
  for (let i = 1; i < bars.length; i++) r.push(Math.log(bars[i].c / bars[i - 1].c));
  if (r.length < 20) return null;
  return Math.sqrt(r.reduce((a, x) => a + x * x, 0) / r.length);
}

async function secondsOf(source, from, to, cacheDir) {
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
 * Runs the replay and returns the report (m5Report of the rows).
 * source: { serverTime, klineRange } (src/data/rest.js, or a stub in tests).
 * forwardFrom: ms where the forward test starts (default FORWARD.from; null = none).
 * keepRows: also return the raw rows (tests, or --rows).
 */
export async function measureM5({
  source = api, days = 30, cacheDir = null, forwardFrom = Date.parse(FORWARD.from), keepRows = false, log = () => {}, reps,
} = {}) {
  const tfs = FRAMES.map((id) => timeframe(id));
  const H8 = TIMEFRAMES.H8.ms;
  const now = await source.serverTime();
  const end = Math.floor(now / M5_MS) * M5_MS; // close of the newest finished 5-minute candle
  const span = Math.round((days * DAY) / M5_MS) * M5_MS;
  const forward = finite(forwardFrom) ? forwardFrom : null;
  let first = Math.floor((end - span) / H8) * H8; // all four candles start together
  if (forward != null && forward < end) first = Math.min(first, Math.floor((forward - span) / H8) * H8);
  log(`Replaying ${new Date(first).toISOString()} … ${new Date(end).toISOString()} (${Math.round((end - first) / M5_MS)} five-minute candles)`);

  // context bars, each interval fetched once from the earliest time any timeframe needs
  const need = new Map();
  const want = (interval, from) => need.set(interval, Math.min(need.get(interval) ?? Infinity, from));
  want('1m', first - (Math.max(SIGMA_MINUTES, ...tfs.map((tf) => tf.contextMinutes)) + 1) * MIN);
  want('5m', first);
  for (const tf of tfs) {
    const cal = tf.calibration;
    want(tf.interval, first - (tf.contextCandles + 1) * tf.ms);
    want(cal.interval, first - (cal.lookback + 2) * cal.blockMs);
    want(tf.rangeInterval, first - 50 * INTERVAL_MS[tf.rangeInterval]);
  }
  const bars = {};
  for (const [interval, from] of need) bars[interval] = await source.klineRange(interval, INTERVAL_MS[interval], from, end);
  const index = (list) => new Map(list.map((b) => [b.t, b]));
  const official = Object.fromEntries(tfs.map((tf) => [tf.id, index(bars[tf.interval])]));
  const fives = index(bars['5m'].filter((b) => b.t + M5_MS <= end));

  const contextOf = (tf, openTime) => {
    const cal = tf.calibration;
    const perDay = Math.ceil(DAY / tf.ms);
    return buildContext({
      openTime,
      candles: upTo(bars[tf.interval], openTime, Math.max(tf.contextCandles, perDay) + 2),
      minutes: upTo(bars['1m'], openTime, tf.contextMinutes),
      blocks: upTo(bars[cal.interval], openTime, cal.lookback),
      ranges: upTo(bars[tf.rangeInterval], openTime, 48),
    }, tf);
  };
  const sigmaCache = new Map();
  const sigmaAt = (m5) => {
    if (!sigmaCache.has(m5)) sigmaCache.set(m5, sigmaOf(upTo(bars['1m'], m5, SIGMA_MINUTES + 1)));
    return sigmaCache.get(m5);
  };

  const state = Object.fromEntries(tfs.map((tf) => [tf.id, { end: -Infinity, session: null, side: null, net: null }]));
  const alert = new AlignAlert();
  const rows = [];
  let price = null;

  const sample = (tau) => {
    const sides = [], nets = [];
    for (const tf of tfs) {
      const st = state[tf.id];
      if (tau >= st.end) { // a new candle of this timeframe starts: a new session, no reading yet
        const open = Math.floor(tau / tf.ms) * tf.ms;
        const bar = official[tf.id].get(open);
        st.end = open + tf.ms;
        st.session = bar ? new CandleSession(open, bar.o, contextOf(tf, open), () => null, tf) : null;
        st.meter = new MeterState(tf.id); // the same side / TURN? memory the page keeps
        st.side = null;
      }
      const elapsed = st.session ? (tau - st.session.openTime) / 1000 : 0;
      if (st.session && elapsed >= tf.meter.minElapsedSec) {
        const model = st.meter.update(st.session.snapshot());
        st.side = model.side;
        st.net = model.ready ? model.net : null;
      } else {
        st.side = null;
        st.net = null;
      }
      sides.push(sideCode(st.side));
      nets.push(finite(st.net) ? Math.round(st.net) : null);
    }
    // the sound, exactly as the page decides it (live = data was flowing)
    const ring = alert.update(sides.map((c) => (c === 1 ? 'Bullish' : c === -1 ? 'Bearish' : c === 0 ? 'Balanced' : null)), tau, price != null);
    const m5 = Math.floor(tau / M5_MS) * M5_MS;
    const five = fives.get(m5);
    const sigma = sigmaAt(m5);
    if (!five || !finite(price) || !finite(sigma) || sigma <= 0) return;
    const left = (m5 + M5_MS - tau) / MIN;
    rows.push({
      t: tau, m5, off: (tau - m5) / 1000,
      z: Math.log(price / five.o) / (sigma * Math.sqrt(left)),
      y: outcomeOf(five.o, five.c),
      sides, nets,
      chime: ring === 'Bullish' ? 1 : ring === 'Bearish' ? -1 : null,
    });
  };

  let tau = first;
  for (let w = first; w < end; w += H8) {
    const stop = Math.min(w + H8, end);
    const secs = await secondsOf(source, w, stop, cacheDir);
    let i = 0;
    for (;;) {
      while (i < secs.length && secs[i].t < tau) {
        for (const tf of tfs) state[tf.id].session?.addBar(secs[i]);
        price = secs[i].c;
        i++;
      }
      if (tau >= stop) break;
      sample(tau);
      tau += SAMPLE;
    }
    log(`… ${new Date(stop).toISOString()} (${rows.length} moments)`);
  }

  // typical 1-minute move in dollars over the last 7 days (for the fair-price table)
  const recent = [...fives.values()].filter((b) => b.t >= end - 7 * DAY)
    .map((b) => { const s = sigmaAt(b.t); return finite(s) ? s * b.o : null; }).filter(finite).sort((a, b) => a - b);
  const m5s = [...fives.values()].filter((b) => b.t >= first);
  const report = m5Report(rows, {
    days,
    generated: new Date().toISOString(),
    period: { from: new Date(first).toISOString(), to: new Date(end).toISOString() },
    candles: m5s.length,
    ties: m5s.filter((b) => outcomeOf(b.o, b.c) == null).length,
    moments: rows.length,
    sigmaUsd: recent.length ? recent[Math.floor(recent.length / 2)] : null,
  }, { forwardFrom: forward, reps });
  return keepRows ? { report, rows } : report;
}

async function main() {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
  };
  const days = Number(arg('days', 30));
  const out = arg('out', 'tools/measure-report-m5.json');
  const from = String(arg('forward-from', FORWARD.from));
  const forwardFrom = from === 'off' ? null : Date.parse(from);
  if (Number.isNaN(forwardFrom)) throw new Error('--forward-from must be an ISO date (2026-12-07T00:00:00Z) or off');
  const report = await measureM5({
    days, cacheDir: arg('cache', '.measure-cache'), forwardFrom, log: (...a) => process.stderr.write(`${a.join(' ')}\n`),
  });
  await writeFile(out, JSON.stringify(report, null, 2));
  const p = (x) => (x == null ? '   —  ' : `${(x * 100).toFixed(1)}`.padStart(6));
  console.log(`\nM5: ${report.candles} candles, ${report.moments} moments. Edge in cents (win rate − fair price), 95% interval:`);
  for (const s of report.signals) {
    const cells = Object.entries(s.cells).map(([k, c]) => `${k === 'any' ? 'any' : `${k}s`} ${c.verdict ? `${p(c.edge)} [${p(c.lo)},${p(c.hi)}] n=${c.n}` : `n=${c.n}`}`);
    console.log(`${s.id.padEnd(6)} ${cells.join('  ')}`);
  }
  console.log(`\nFull report: ${out} (offsets ${OFFSETS.join(', ')} s, spread ${SPREAD * 100}¢).`);
  console.log(`Readable page: node tools/scoreboard-summary.mjs ${out} --out scoreboard.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
