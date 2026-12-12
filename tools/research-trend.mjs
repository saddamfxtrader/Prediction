#!/usr/bin/env node
/**
 * Rule 4 of the M5 signal on past days (README "M5 সিগনাল"): replays Binance 1s klines
 * (tools/replay.js) and, at every second of the look window of every M5 candle, evaluates the
 * rule exactly as the page does (tools/measure-m5.mjs signalAt: the same evaluateSignal, the
 * run of passing seconds, the hour's maximum). Writes per day each candle's first signal, how
 * near it came (the most layers passed, which failed), and how the next candle closed;
 * --report adds the days up, beside two simple rules on the same candles. Nothing in the app changes.
 *
 *   node tools/research-trend.mjs --zips DIR --from 2026-10-15 --to 2026-12-11 [--warm 30]
 *                                 [--workers 4] [--out .research-trend]
 *   node tools/research-trend.mjs --report [--out .research-trend]
 *
 * What a replay cannot rebuild is left out (tools/replay.js REPLAY_SKIPPED): the order book
 * (the Liquidity cards, its total and square, Book Imbalance) and the levels (the S/R badges and
 * the level triangle). They only vote inside their families, so the page can differ a little.
 * Futures are off. A tie (close = open) counts as Down, the project's rule.
 */
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDayZip, History, Replayer, DAY, upTo } from './replay.js';
import { signalAt } from './measure-m5.mjs';
import { HourCount, targetOf, sigmaOf, LAYERS } from '../src/engine/m5Signal.js';
import { SIGNAL } from '../src/config.js';
import { wilson } from './m5.js';

function dayList(from, to) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
const zipOf = (dir, day) => join(dir, `BTCUSDT-1s-${day}.zip`);
const sideOf = (b) => (b ? (b.c > b.o ? 1 : -1) : null); // a tie is Down

/** Worker: replays days[] after `warm` days of history, writes one JSON per day. */
async function work({ zips, days, warm, out }) {
  const { fromSec, toSec } = SIGNAL.window;
  const hist = new History();
  const first = Date.parse(`${days[0]}T00:00:00Z`);
  const rp = new Replayer({ hist, everySec: SIGNAL.gridSec });
  for (let t = first - warm * DAY; t < first; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (!existsSync(zipOf(zips, day))) continue;
    const secs = readDayZip(zipOf(zips, day));
    hist.addDay(secs);
    if (t + DAY >= first) rp.day(secs, () => {}, Infinity);
  }
  const hour = new HourCount();
  for (const day of days) {
    const secs = readDayZip(zipOf(zips, day));
    hist.addDay(secs);
    const dayStart = Date.parse(`${day}T00:00:00Z`);
    const bars = new Map(upTo(hist.m5, dayStart + DAY + 300_000, 300).map((b) => [b.t, b]));
    const candles = new Map();
    rp.day(secs, (at) => {
      if (at.off < fromSec || at.off > toSec || at.off % SIGNAL.gridSec !== 0 || !at.frames.M5.session) return;
      let c = candles.get(at.m5);
      if (!c) {
        c = { m5: at.m5, sigma: sigmaOf(upTo(hist.m1, at.m5, SIGNAL.sigmaMinutes + 1)), streak: null, fired: null, best: null, run240: null };
        candles.set(at.m5, c);
      }
      if (at.off === 240) c.run240 = at.price - at.frames.M5.snap.open;
      if (c.fired) return;
      const target = targetOf(at.m5);
      const res = signalAt(at, hour.count(target), { sigma: c.sigma, streak: c.streak });
      c.streak = res.streak;
      const layers = Math.round(res.progress * LAYERS.length);
      if (!c.best || layers > c.best.layers) {
        c.best = { off: at.off, layers, failed: LAYERS.filter((n) => !res.conditions.find((x) => x.name === n)?.ok).join(','), against: res.familiesAgainst.join(',') };
      }
      if (res.fire) {
        hour.add(target);
        c.fired = { off: at.off, side: res.side === 'Up' ? 1 : -1, strength: res.strength, run: at.price - at.frames.M5.snap.open };
      }
    }, dayStart);
    const rows = [...candles.values()].map(({ streak, sigma, ...c }) => ({ ...c, y: sideOf(bars.get(c.m5 + 300_000)) }));
    writeFileSync(join(out, `${day}.json`), JSON.stringify({ day, rule: SIGNAL.ruleVersion, candles: rows }));
    process.send?.({ day, fired: rows.filter((r) => r.fired).length });
  }
}

const pct = (x, d = 2) => (x == null ? 'N/A' : (x * 100).toFixed(d));
const rate = (list, won) => {
  const k = list.filter(won).length, [lo, hi] = wilson(k, list.length);
  return `${pct(list.length ? k / list.length : null)}% [${pct(lo, 1)}, ${pct(hi, 1)}] of ${list.length}`;
};

/** Adds the days of `out` up and prints the report's numbers. */
function report(out) {
  const files = readdirSync(out).filter((f) => f.endsWith('.json')).sort();
  const days = files.map((f) => JSON.parse(readFileSync(join(out, f), 'utf8')));
  const all = days.flatMap((d) => d.candles).filter((c) => c.y != null);
  const fired = all.filter((c) => c.fired);
  const hours = new Map();
  for (const c of all) { const h = Math.floor((c.m5 + 300_000) / 3_600_000); hours.set(h, (hours.get(h) ?? 0) + (c.fired ? 1 : 0)); }
  const leads = fired.map((c) => 300 - c.fired.off);
  console.log(`days ${days.length} (${days[0]?.day} … ${days.at(-1)?.day}), rule ${days[0]?.rule}, candles ${all.length}, hours ${hours.size}`);
  console.log(`signals ${fired.length}, per hour ${(fired.length / hours.size).toFixed(2)}, hours without a signal ${[...hours.values()].filter((v) => v === 0).length}, max in an hour ${Math.max(0, ...hours.values())}`);
  console.log(`win rate ${rate(fired, (c) => c.y === c.fired.side)}`);
  console.log(`  Up ${rate(fired.filter((c) => c.fired.side === 1), (c) => c.y === 1)} · Down ${rate(fired.filter((c) => c.fired.side === -1), (c) => c.y === -1)}`);
  console.log(`lead s: mean ${leads.length ? (leads.reduce((a, b) => a + b, 0) / leads.length).toFixed(1) : 'N/A'}, min ${leads.length ? Math.min(...leads) : 'N/A'}, max ${leads.length ? Math.max(...leads) : 'N/A'}`);
  const simple = fired.filter((c) => c.fired.run !== 0);
  console.log(`simple rule at the same moments (the running candle's colour): ${rate(simple, (c) => c.y === Math.sign(c.fired.run))}`);
  const base = all.filter((c) => c.run240 != null && c.run240 !== 0);
  console.log(`simple rule on every candle at 240 s (the running candle's colour): ${rate(base, (c) => c.y === Math.sign(c.run240))}`);
  const none = all.filter((c) => !c.fired && c.best);
  const dist = {};
  for (const c of none) dist[c.best.layers] = (dist[c.best.layers] ?? 0) + 1;
  console.log(`candles without a signal: ${none.length}; most layers passed at a look: ${JSON.stringify(dist)}`);
  const count = (key) => { const m = {}; for (const c of none) for (const k of (c.best[key] || '').split(',').filter(Boolean)) m[k] = (m[k] ?? 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  console.log('layers failed at the closest look:', count('failed').map(([k, v]) => `${k} ${pct(v / none.length, 1)}%`).join(' · '));
  console.log('families against at the closest look:', count('against').slice(0, 10).map(([k, v]) => `${k} ${pct(v / none.length, 1)}%`).join(' · '));
  const byHour = Array.from({ length: 24 }, () => [0, 0]);
  for (const c of fired) { const h = new Date(c.m5 + 300_000).getUTCHours(); byHour[h][0]++; if (c.y === c.fired.side) byHour[h][1]++; }
  console.log('by UTC hour (signals/won):', byHour.map(([n, w], h) => `${h}:${n}/${w}`).join(' '));
  return { days: days.length, candles: all.length, signals: fired.length };
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  if (process.argv.includes('--worker')) {
    process.on('message', async (job) => { await work(job); process.exit(0); });
    return;
  }
  const out = arg('out', '.research-trend');
  if (process.argv.includes('--report')) { report(out); return; }
  const zips = arg('zips'), warm = +arg('warm', 30), workers = +arg('workers', 4);
  const days = dayList(arg('from'), arg('to')).filter((d) => !existsSync(join(out, `${d}.json`)));
  mkdirSync(out, { recursive: true });
  const size = Math.ceil(days.length / workers);
  const jobs = [];
  for (let k = 0; k < workers && k * size < days.length; k++) {
    const part = days.slice(k * size, (k + 1) * size);
    jobs.push(new Promise((resolve) => {
      const child = fork(fileURLToPath(import.meta.url), ['--worker']);
      child.on('message', (m) => console.log(`${m.day}: ${m.fired} signals`));
      child.on('exit', resolve);
      child.send({ zips, days: part, warm, out });
    }));
  }
  await Promise.all(jobs);
  console.log('done');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
