#!/usr/bin/env node
/**
 * Rule 3 of the M5 signal on past days (README "M5 সিগনাল"): replays Binance 1s klines
 * (tools/replay.js) and, at every second of the look window of every M5 candle, asks
 * src/engine/agreement.js whether every component points the same way. Writes per day how
 * near each candle came, the first look where everything agreed (the signal) and how the
 * next candle closed; --report adds the days up. Nothing in the app changes.
 *
 *   node tools/research-agree.mjs --zips DIR --from 2026-10-15 --to 2026-12-11 [--warm 30]
 *                                 [--workers 4] [--every 1] [--out .research-agree]
 *   node tools/research-agree.mjs --report [--out .research-agree]
 *
 * What a replay cannot rebuild is left out of the count (tools/replay.js REPLAY_SKIPPED): the order book
 * (no history of it: the Liquidity cards, its total and square, Book Imbalance) and the
 * levels (the S/R badges and the level triangle need the dashboard's Levels list). Futures
 * are off. Leaving a component out can only remove a blocker, so the signals counted here
 * are at most what the app would give on the same data (the meters differ a little too:
 * without a book the Liquidity section does not move them).
 */
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDayZip, History, Replayer, DAY, upTo, REPLAY_SKIPPED as SKIPPED, replayView } from './replay.js';
import { componentsOf, agreementOf } from '../src/engine/agreement.js';
import { SIGNAL } from '../src/config.js';


function dayList(from, to) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
const zipOf = (dir, day) => join(dir, `BTCUSDT-1s-${day}.zip`);

/** Worker: replays days[] after `warm` days of history, writes one JSON per day. */
async function work({ zips, days, warm, out, every }) {
  const { fromSec, toSec } = SIGNAL.window;
  const hist = new History();
  const first = Date.parse(`${days[0]}T00:00:00Z`);
  const warmDays = dayList(new Date(first - warm * DAY).toISOString().slice(0, 10), new Date(first - DAY).toISOString().slice(0, 10));
  const rp = new Replayer({ hist, everySec: every });
  for (const day of warmDays) {
    if (!existsSync(zipOf(zips, day))) continue;
    const secs = readDayZip(zipOf(zips, day));
    hist.addDay(secs);
    if (day === warmDays[warmDays.length - 1]) rp.day(secs, () => {}, Infinity);
  }
  let skip = null;
  for (const day of days) {
    const secs = readDayZip(zipOf(zips, day));
    hist.addDay(secs);
    const dayStart = Date.parse(`${day}T00:00:00Z`);
    const bars = new Map(upTo(hist.m5, dayStart + DAY + 300_000, 300).map((b) => [b.t, b]));
    const candles = new Map(); // m5 → { best, fired }
    const block = {}, directional = {}, gates = {};
    let looks = 0;
    rp.day(secs, (at) => {
      if (at.off < fromSec || at.off > toSec || !at.frames.M5.session) return;
      const view = componentsOf(replayView(at));
      skip ??= new Set(view.components.filter(SKIPPED).map((c) => c.id));
      const a = agreementOf(view, { skip });
      looks++;
      for (const c of view.components) {
        if (skip.has(c.id) || c.counted === false) continue;
        if (c.dir === 1 || c.dir === -1) directional[c.id] = (directional[c.id] ?? 0) + 1;
      }
      for (const id of [...a.against, ...a.balanced, ...a.missing]) block[id] = (block[id] ?? 0) + 1;
      for (const id of a.gatesOn) gates[id] = (gates[id] ?? 0) + 1;
      const bad = a.against.length + a.balanced.length + a.missing.length + a.gatesOn.length;
      const c = candles.get(at.m5) ?? { best: null, fired: null };
      if (!c.best || bad < c.best.bad) c.best = { off: at.off, bad, side: a.side, pct: a.pct, against: a.against.length, balanced: a.balanced.length, na: a.missing.length, gates: a.gatesOn.length };
      if (a.all && !c.fired) c.fired = { off: at.off, side: a.side, strength: a.strength };
      candles.set(at.m5, c);
    });
    const rows = [];
    for (const [m5, c] of candles) {
      const bar = bars.get(m5 + 300_000);
      const y = bar ? (bar.c > bar.o ? 1 : bar.c < bar.o ? -1 : 0) : null;
      rows.push({ m5, y, ...c });
    }
    writeFileSync(join(out, `${day}.json`), JSON.stringify({ day, every, looks, skipped: [...(skip ?? [])], candles: rows, block, directional, gates }));
    process.send?.({ day, looks, fired: rows.filter((r) => r.fired).length });
  }
}

const wilson = (k, n, z = 1.96) => {
  if (!n) return [null, null];
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - r) / d, (c + r) / d];
};
const pct = (x, d = 2) => (x == null ? 'N/A' : (x * 100).toFixed(d));

/** Adds the days of `out` up and prints the report's numbers. */
function report(out) {
  const files = readdirSync(out).filter((f) => f.endsWith('.json')).sort();
  const days = files.map((f) => JSON.parse(readFileSync(join(out, f), 'utf8')));
  const all = days.flatMap((d) => d.candles);
  const looks = days.reduce((a, d) => a + d.looks, 0);
  const add = (key) => { const o = {}; for (const d of days) for (const [k, v] of Object.entries(d[key])) o[k] = (o[k] ?? 0) + v; return o; };
  const block = add('block'), directional = add('directional'), gates = add('gates');
  const fired = all.filter((c) => c.fired);
  const hours = new Map();
  for (const c of all) { const h = Math.floor((c.m5 + 300_000) / 3_600_000); hours.set(h, (hours.get(h) ?? 0) + (c.fired ? 1 : 0)); }
  const won = fired.filter((c) => c.y != null && (c.fired.side === 'Up' ? c.y === 1 : c.y === -1)).length;
  const decided = fired.filter((c) => c.y != null).length;
  const [lo, hi] = wilson(won, decided);
  const leads = fired.map((c) => 300 - c.fired.off);
  const bad = all.map((c) => c.best?.bad).filter((x) => x != null).sort((a, b) => a - b);
  const q = (p) => bad[Math.min(bad.length - 1, Math.floor(p * bad.length))];
  const counted = Object.keys(directional).length + Object.keys(block).filter((k) => !(k in directional)).length;
  const never = Object.keys(block).filter((k) => !directional[k]).sort();
  console.log(`days ${days.length} (${days[0]?.day} … ${days[days.length - 1]?.day}), every ${days[0]?.every}s, candles ${all.length}, looks ${looks}`);
  console.log(`components counted ${counted}, skipped ${days[0]?.skipped.length}`);
  console.log(`signals ${fired.length}, per hour ${(fired.length / hours.size).toFixed(3)}, hours ${hours.size}, hours without a signal ${[...hours.values()].filter((v) => v === 0).length}`);
  console.log(`win rate ${pct(decided ? won / decided : null)}% [${pct(lo)}, ${pct(hi)}] of ${decided}; lead mean ${leads.length ? (leads.reduce((a, b) => a + b, 0) / leads.length).toFixed(1) : 'N/A'} min ${leads.length ? Math.min(...leads) : 'N/A'}`);
  console.log(`closest look per candle, components not on the side (+ cautions): min ${bad[0]} p1 ${q(0.01)} p10 ${q(0.1)} median ${q(0.5)}`);
  const best = all.filter((c) => c.best).sort((a, b) => a.best.bad - b.best.bad).slice(0, 5);
  for (const c of best) console.log(`  closest: ${new Date(c.m5).toISOString()} off ${c.best.off} side ${c.best.side} pct ${c.best.pct} against ${c.best.against} balanced ${c.best.balanced} N/A ${c.best.na} cautions ${c.best.gates}`);
  console.log('top blockers (share of looks not on the leading side):');
  for (const [k, v] of Object.entries(block).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${(100 * v / looks).toFixed(1)}% ${k}`);
  console.log('cautions (share of looks):');
  for (const [k, v] of Object.entries(gates).sort((a, b) => b[1] - a[1])) console.log(`  ${(100 * v / looks).toFixed(1)}% ${k}`);
  console.log(`never Up or Down at any look (${never.length}):`);
  for (const k of never) console.log(`  ${k}`);
  return { days: days.length, candles: all.length, looks, signals: fired.length, never };
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  if (process.argv.includes('--worker')) {
    process.on('message', async (job) => { await work(job); process.exit(0); });
    return;
  }
  const out = arg('out', '.research-agree');
  if (process.argv.includes('--report')) { report(out); return; }
  const zips = arg('zips'), warm = +arg('warm', 30), workers = +arg('workers', 4), every = +arg('every', 1);
  const days = dayList(arg('from'), arg('to')).filter((d) => !existsSync(join(out, `${d}.json`)));
  mkdirSync(out, { recursive: true });
  const size = Math.ceil(days.length / workers);
  const jobs = [];
  for (let k = 0; k < workers && k * size < days.length; k++) {
    const part = days.slice(k * size, (k + 1) * size);
    jobs.push(new Promise((resolve) => {
      const child = fork(fileURLToPath(import.meta.url), ['--worker']);
      child.on('message', (m) => console.log(`${m.day}: ${m.looks} looks, ${m.fired} signals`));
      child.on('exit', resolve);
      child.send({ zips, days: part, warm, out, every });
    }));
  }
  await Promise.all(jobs);
  console.log('done');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
