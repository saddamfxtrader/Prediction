/*
 * The five-minute calls on days nobody has seen (FOUR-WEEKS.md):   node research/five/run.mjs            after END; before it, it refuses
 * The same count on days the model learned from, only to check it: node research/five/run.mjs 2026-06-01 2026-06-29
 * It asks Binance for the public candles of the days needed, nothing else, and writes result.json only for the days of the test themselves.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseKline } from '../../src/core/utils.js';
import { moved, won, money, MS } from '../paper/rule.mjs';
import { calls, single, verdict } from './rule.mjs';

const START = Date.UTC(2026, 11, 26), END = Date.UTC(2027, 0, 22), LEARNED = Date.UTC(2026, 6, 14), WARM = 1100;
const here = new URL('./', import.meta.url), run = promisify(execFile), iso = (t) => new Date(t).toISOString().slice(0, 16), pc = (x) => (100 * x).toFixed(1);
for (const line of fs.readFileSync(new URL('frozen.sha256', here), 'utf8').trim().split('\n')) {
  const [sum, file] = line.split(/\s+/), now = crypto.createHash('sha256').update(fs.readFileSync(new URL(`../../${file}`, here))).digest('hex');
  if (now !== sum) throw new Error(`${file} changed since the plan was written: run it from the commit that added research/five/run.mjs (git worktree add)`);
}
const [a, b] = process.argv.slice(2).map((s) => Date.parse(`${s}T00:00:00Z`)), check = process.argv.length > 2;
if (check && !(a < b && b <= LEARNED)) throw new Error('two days, the second not after 2026-07-14: the days after it are kept unseen');
if (!check && Date.now() < END + 10 * MS.M1) {
  console.log(`Not yet: the days end at ${iso(END)} UTC. No look before that.`);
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
      parts[i] = JSON.parse((await run('curl', ['-sS', '--fail', '--retry', '4', '--max-time', '30', url], { maxBuffer: 1 << 26 })).stdout).map(parseKline);
    }
  }));
  return parts.flat();
}
const [M1, M5, M15] = await Promise.all([candles('1m', MS.M1, from - WARM * MS.M1, to + 10 * MS.M1), candles('5m', MS.M5, from - WARM * MS.M5, to), candles('15m', MS.M15, from - WARM * MS.M15, to)]);
const m1 = new Map(M1.map((x) => [x.t, x])), days = (to - from) / 864e5;
const all = calls({ M1, M5, M15 }, { from, to }).map((x) => ({ ...x, move: moved(m1, x.T), late: moved(m1, x.T, 1) })).filter((x) => x.move !== null && x.late !== null);
const out = { from: iso(from), to: iso(to) };
console.log(`${out.from} → ${out.to} UTC${check ? ' (days the model learned from: this checks the count, it proves nothing)' : ''}`);
const trend = all.filter((x) => x.grade > 0);
for (const [name, list] of [['with the trend', trend], ['STRONG', all.filter((x) => x.grade === 2)], ['plain', all.filter((x) => x.grade === 1)], ['no clear trend', all.filter((x) => x.grade === 0)], ['all shown', all], ['one at a time', single(trend)]]) {
  const bets = list.map((x, i) => ({ ...x, first: !i }));
  out[name] = { calls: bets.length };
  for (const [key, when] of [['move', 'at once'], ['late', 'a minute late']]) {
    const r = won(bets, 1, key), m = name === 'one at a time' ? money(bets, 1, key) : null;
    out[name][key] = { ...r, ...m };
    console.log(`${name.padEnd(15)} ${when.padEnd(13)} ${pc(r.p)} % (95 %: ${pc(r.low)} – ${pc(r.high)}) of ${r.n}, ${(r.n / days).toFixed(1)} a day${m ? ` | $1 → $2: ${m.cash} $, ${((100 * m.cash) / m.staked).toFixed(1)} per 100 staked, worst day ${m.worstDay}, ${m.row} losses in a row` : ''}`);
  }
}
if (check) fs.writeFileSync(process.env.FIVE_CALLS ?? '/dev/null', JSON.stringify(all));
else {
  out.verdict = verdict(out['with the trend'].move, out['with the trend'].late);
  console.log(`The calls with the trend: ${out.verdict}`);
  fs.writeFileSync(new URL('result.json', here), `${JSON.stringify(out, null, 1)}\n`);
}
