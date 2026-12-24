/*
 * The four weeks on paper (README.md):   node research/paper/run.mjs            after END; before it, it refuses
 * The same count on days already seen:   node research/paper/run.mjs 2026-06-01 2026-06-29
 * It asks Binance for the public candles of the days needed, nothing else, and writes result.json only for the four weeks themselves.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseKline } from '../../src/core/utils.js';
import { bets, won, money, verdict, MS } from './rule.mjs';

const START = Date.UTC(2026, 11, 25), END = Date.UTC(2027, 0, 22);
const WARM = 1300; // candles before the first one asked for: the lines need 500, and are then the same from any earlier beginning
const here = new URL('./', import.meta.url), run = promisify(execFile);
const iso = (t) => new Date(t).toISOString().slice(0, 16), pc = (x) => (100 * x).toFixed(1);

// what was frozen is what runs
for (const line of fs.readFileSync(new URL('frozen.sha256', here), 'utf8').trim().split('\n')) {
  const [sum, file] = line.split(/\s+/), now = crypto.createHash('sha256').update(fs.readFileSync(new URL(`../../${file}`, here))).digest('hex');
  if (now !== sum) throw new Error(`${file} changed since the plan was written: run it from the commit that added research/paper (git worktree add)`);
}

const [a, b] = process.argv.slice(2).map((s) => Date.parse(`${s}T00:00:00Z`)), check = process.argv.length > 2;
if (check && !(a < b && b <= START)) throw new Error('two days, the second not after the start of the four weeks');
if (!check && Date.now() < END + 10 * MS.M1) {
  console.log(`Not yet: the four weeks end at ${iso(END)} UTC. No look before that.`);
  process.exit(2);
}
const from = check ? a : START, to = check ? b : END;

/** The candles opening in [first, last), oldest first, 1000 a request and six requests at a time. */
async function candles(interval, ms, first, last) {
  const starts = [], parts = [];
  for (let t = first; t < last; t += 1000 * ms) starts.push(t);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < starts.length) {
      const i = next++, end = Math.min(last, starts[i] + 1000 * ms) - 1;
      const url = `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=1000&startTime=${starts[i]}&endTime=${end}`;
      const { stdout } = await run('curl', ['-sS', '--fail', '--retry', '4', '--max-time', '30', url], { maxBuffer: 1 << 26 });
      parts[i] = JSON.parse(stdout).map(parseKline);
    }
  }));
  const list = parts.flat(), want = Math.round((last - first) / ms);
  if (list.length !== want) console.log(`${interval}: ${want - list.length} of ${want} candles missing at Binance`);
  return list;
}
const [M1, M5, M15] = await Promise.all([
  candles('1m', MS.M1, from, to + 10 * MS.M1),
  candles('5m', MS.M5, from - WARM * MS.M5, to),
  candles('15m', MS.M15, from - WARM * MS.M15, to),
]);

const { bets: list, missing } = bets({ M1, M5, M15 }, { from, to }), days = (to - from) / 864e5;
const out = { from: iso(from), to: iso(to), bets: list.length, missing, even: list.filter((x) => !x.move).length };
console.log(`${out.from} → ${out.to} UTC, ${days} days: ${list.length} bets (${(list.length / days).toFixed(0)} a day), ${out.even} without a move, ${missing} without data`);
for (const [who, way, name] of [['rule', 1, 'with the trend'], ['other', -1, 'the other side']]) {
  for (const [key, when] of [['move', 'at once'], ['late', 'a minute late']]) {
    const r = won(list, way, key), m = money(list, way, key);
    out[`${who}.${key}`] = { ...r, ...m };
    console.log(`${name}, ${when.padEnd(13)} won ${pc(r.p)} % (95 %: ${pc(r.low)} – ${pc(r.high)}) of ${r.n} | $1 → $2: ${m.cash} $, ${((100 * m.cash) / m.staked).toFixed(1)} per 100 staked, worst day ${m.worstDay}, ${m.row} losses in a row`);
  }
}
out.verdict = verdict(out['rule.move'], out['other.late']);
console.log(`the rule: ${out.verdict.rule}; the other side, a minute late: ${out.verdict.other}`);
if (!check) fs.writeFileSync(new URL('result.json', here), `${JSON.stringify(out, null, 1)}\n`);
