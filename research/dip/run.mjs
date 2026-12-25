/*
 * The dip rule on the four weeks of research/paper (README.md):   node research/dip/run.mjs            after END; before it, it refuses
 * The same count on days already seen:                            node research/dip/run.mjs 2026-06-01 2026-06-29
 * It asks Binance for the public candles of the days needed, nothing else, and writes result.json only for the four weeks themselves.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseKline } from '../../src/core/utils.js';
import { moved, won, money, MS } from '../paper/rule.mjs';
import { moments } from './rule.mjs';

const START = Date.UTC(2026, 11, 25), END = Date.UTC(2027, 0, 22), WARM = 1300;
const here = new URL('./', import.meta.url), run = promisify(execFile), iso = (t) => new Date(t).toISOString().slice(0, 16), pc = (x) => (100 * x).toFixed(1);
for (const line of fs.readFileSync(new URL('frozen.sha256', here), 'utf8').trim().split('\n')) {
  const [sum, file] = line.split(/\s+/), now = crypto.createHash('sha256').update(fs.readFileSync(new URL(`../../${file}`, here))).digest('hex');
  if (now !== sum) throw new Error(`${file} changed since the plan was written: run it from the commit that added research/dip (git worktree add)`);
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
      parts[i] = JSON.parse((await run('curl', ['-sS', '--fail', '--retry', '4', '--max-time', '30', url], { maxBuffer: 1 << 26 })).stdout).map(parseKline);
    }
  }));
  return parts.flat();
}
const [M1, M5, M15] = await Promise.all([candles('1m', MS.M1, from, to + 10 * MS.M1), candles('5m', MS.M5, from - WARM * MS.M5, to), candles('15m', MS.M15, from - WARM * MS.M15, to)]);
const m1 = new Map(M1.map((x) => [x.t, x])), all = [];
for (const [T, x] of moments(M5, M15)) {
  if (T < from || T >= to || x.card < 0) continue;
  const move = moved(m1, T), late = moved(m1, T, 1);
  if (move !== null && late !== null) all.push({ T, ...x, move, late });
}
const out = { from: iso(from), to: iso(to) }, days = (to - from) / 864e5;
console.log(`${out.from} → ${out.to} UTC`);
for (const [name, take] of [['dip', (x) => x.kind === 'dip'], ['dip on the quarter', (x) => x.kind === 'dip' && x.quarter], ['chase', (x) => x.kind === 'chase']]) {
  const list = all.filter(take).map((x, i) => ({ ...x, first: !i }));
  out[name] = { bets: list.length };
  for (const [key, when] of [['move', 'at once'], ['late', 'a minute late']]) {
    const r = won(list, 1, key), m = money(list, 1, key);
    out[name][key] = { ...r, ...m };
    console.log(`${name.padEnd(18)} ${when.padEnd(13)} ${pc(r.p)} % (95 %: ${pc(r.low)} – ${pc(r.high)}) of ${r.n}, ${(r.n / days).toFixed(1)} a day | $1 → $2: ${m.cash} $, ${((100 * m.cash) / m.staked).toFixed(1)} per 100 staked, worst day ${m.worstDay}, ${m.row} losses in a row`);
  }
}
const over = (x) => [x.move.p, x.late.p].map((p) => p > 0.5), say = (l, yes, no) => (l.every((x) => x) ? yes : l.some((x) => x) ? 'NOT CLEAR' : no);
out.verdict = { dip: say(over(out.dip), 'HOLDS', 'BROKEN'), chase: say(over(out.chase).map((x) => !x), 'HOLDS', 'BROKEN') };
console.log(`DIP: ${out.verdict.dip}; DON'T CHASE: ${out.verdict.chase}`);
if (!check) fs.writeFileSync(new URL('result.json', here), `${JSON.stringify(out, null, 1)}\n`);
