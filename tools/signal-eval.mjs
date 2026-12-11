#!/usr/bin/env node
/**
 * The M5 signal (src/engine/m5Signal.js, SIGNAL in src/config.js) on the research dump of
 * tools/research-m5.mjs (one CSV per day, a row every 5 s of every M5 candle): how often it
 * fires and how often it is right, with 95% ranges from resampling whole days.
 *
 *   node tools/signal-eval.mjs --dir <csv folder> [--from 2026-11-10] [--to 2026-12-09] [--json out.json]
 *
 * Quick (seconds, no replay): use it to compare a changed rule on the same dump. The full
 * check runs the app's own sessions: tools/measure-m5.mjs.
 *   win    a signal is right when the candle closes on its side (a close equal to the open = Down)
 *   edge   win − the fair price paid (fair P of the signal's side, from z alone)
 *   edge10 the same, paying the fair price 10 s later (time to react)
 *   simple the "price side" rule at the same moments (Up when the price is above the open)
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateSignal, fairUp, zOf } from '../src/engine/m5Signal.js';
import { SIGNAL } from '../src/config.js';

const DAY = 86_400_000;
const num = (s) => (s === '' || s == null ? null : +s);

/** The rows of one CSV as objects (numbers or null). */
export function readRows(file) {
  const [head, ...lines] = readFileSync(file, 'utf8').trim().split('\n');
  const cols = head.split(',');
  return lines.map((l) => {
    const v = l.split(',');
    const r = {};
    cols.forEach((c, i) => { r[c] = num(v[i]); });
    return r;
  });
}

/** The rule's input from one research row (the same values the app reads live). */
export function inputOf(r) {
  const rows = ['vwap', 'structure', 'flow', 'volume', 'price', 'levels', 'pressure', 'wick', 'momentum']
    .map((id) => ({ id, bull: r[`sec_${id}`] == null ? null : r[`sec_${id}`] + 50 }));
  return {
    off: r.off, price: r.price, open: r.open, sigma: r.sig1m, live: true,
    m5: { rows, bull: { close: r.m5_up } }, m15: { bull: { close: r.m15_up } }, m1: { bull: { close: r.m1_up } },
    atr: r.atr5,
    prevHigh: r.prevHigh == null ? null : r.price + r.prevHigh,
    prevLow: r.prevLow == null ? null : r.price - r.prevLow,
    m15Open: r.m15_open, m15Off: r.m15_off,
  };
}

/** The first signal of every candle in the rows (time order), with its result. */
export function signalsOf(rows, cfg = SIGNAL) {
  const out = [];
  const byCandle = new Map();
  for (const r of rows) {
    if (!byCandle.has(r.m5)) byCandle.set(r.m5, []);
    byCandle.get(r.m5).push(r);
  }
  for (const [m5, list] of byCandle) {
    list.sort((a, b) => a.off - b.off);
    const at = new Map(list.map((r) => [r.off, r]));
    for (const r of list) {
      if (r.off < cfg.window.fromSec || r.off > cfg.window.toSec) continue;
      const e = evaluateSignal(inputOf(r), cfg);
      if (!e.fire) continue;
      const up = r.close > r.open ? 1 : 0; // a tie is Down
      const won = e.side === 'Up' ? up : 1 - up;
      const later = at.get(r.off + 10);
      const f10 = later ? fairUp(zOf(later.price, later.open, later.sig1m, later.off), later.off, cfg.fair) : null;
      out.push({
        m5, off: r.off, side: e.side, prob: e.prob, fair: e.fairSide, won, tie: r.close === r.open,
        pay10: f10 == null ? null : e.side === 'Up' ? f10 : 1 - f10,
        simple: r.price > r.open ? up : r.price < r.open ? 1 - up : 0.5,
        hour: new Date(m5).getUTCHours(), day: Math.floor(m5 / DAY),
      });
      break;
    }
  }
  return out;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** 95% range of mean(f(signals)) from resampling whole days (seeded, reps times). */
export function dayCI(signals, f, { reps = 2000, seed = 7 } = {}) {
  const days = [...new Set(signals.map((s) => s.day))];
  const byDay = new Map(days.map((d) => [d, signals.filter((s) => s.day === d)]));
  let x = seed;
  const rnd = () => ((x = (x * 48271) % 2147483647) / 2147483647);
  const means = [];
  for (let i = 0; i < reps; i++) {
    let sum = 0, n = 0;
    for (let k = 0; k < days.length; k++) {
      for (const s of byDay.get(days[Math.floor(rnd() * days.length)])) {
        const v = f(s);
        if (v != null && Number.isFinite(v)) { sum += v; n++; }
      }
    }
    if (n) means.push(sum / n);
  }
  means.sort((a, b) => a - b);
  return [means[Math.floor(0.025 * (means.length - 1))], means[Math.ceil(0.975 * (means.length - 1))]];
}

/** Summary of signals over `days` replayed days. */
export function summarize(signals, days) {
  const hours = days * 24;
  const won = (s) => s.won, edge = (s) => s.won - s.fair, edge10 = (s) => (s.pay10 == null ? null : s.won - s.pay10);
  const perDay = new Map();
  for (const s of signals) perDay.set(s.day, (perDay.get(s.day) ?? 0) + 1);
  const side = (k) => signals.filter((s) => s.side === k);
  return {
    signals: signals.length, perHour: signals.length / hours,
    daysWithout: days - perDay.size,
    win: mean(signals.map(won)), winCI: dayCI(signals, won),
    edge: mean(signals.map(edge)), edgeCI: dayCI(signals, edge),
    edge10: mean(signals.map(edge10).filter((v) => v != null)),
    fairPaid: mean(signals.map((s) => s.fair)),
    simpleSameMoments: mean(signals.map((s) => s.simple)),
    up: { n: side('Up').length, win: mean(side('Up').map(won)) },
    down: { n: side('Down').length, win: mean(side('Down').map(won)) },
    ties: signals.filter((s) => s.tie).length,
    meanSecond: mean(signals.map((s) => s.off)),
  };
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []));
  if (!args.dir) { console.error('usage: node tools/signal-eval.mjs --dir <csv folder> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--json out.json]'); process.exit(1); }
  const files = readdirSync(args.dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.csv$/.test(f))
    .filter((f) => (!args.from || f.slice(0, 10) >= args.from) && (!args.to || f.slice(0, 10) <= args.to)).sort();
  let signals = [];
  for (const f of files) signals = signals.concat(signalsOf(readRows(join(args.dir, f))));
  const r = { rule: SIGNAL.ruleVersion, from: files[0]?.slice(0, 10), to: files.at(-1)?.slice(0, 10), days: files.length, ...summarize(signals, files.length) };
  console.log(JSON.stringify(r, null, 1));
  if (args.json) writeFileSync(args.json, `${JSON.stringify(r, null, 1)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
