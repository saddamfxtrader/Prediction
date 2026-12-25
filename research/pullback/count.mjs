/*
 * The table of README.md again, from results/days.csv alone (each day's bets of each state): node research/pullback/count.mjs
 * The percent and its 95 % limits as research/paper/rule.mjs `won` has them: the bets of one day are one lump.
 */
import fs from 'node:fs';

const rows = fs.readFileSync(new URL('results/days.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
const pc = (x) => (100 * x).toFixed(1);

/** days: [[bets that had a side, won]] → { n, won, p, low, high }. */
function limits(days) {
  const l = days.filter(([n]) => n), n = l.reduce((s, [m]) => s + m, 0), won = l.reduce((s, [, w]) => s + w, 0), p = won / n, k = l.length;
  const t = 1.96 + 2.5 / Math.max(1, k - 1), se = Math.sqrt(l.reduce((s, [m, w]) => s + (w - p * m) ** 2, 0) * (k / (k - 1))) / n;
  return { n, won, p, low: p - t * se, high: p + t * se };
}

for (const coin of ['BTC', 'ETH']) for (const state of ['pullback + DIP', 'pullback without DIP', 'M5 back after it', 'trend without a pullback', "DON'T CHASE", 'all with a main trend']) {
  const mine = rows.filter((r) => r[0] === coin && r[2] === state).map((r) => r.slice(3).map(Number)), bets = mine.reduce((s, r) => s + r[0], 0);
  const say = (won, back) => { const x = limits(mine.map((r) => [r[0] - r[back], r[won]])); return `${pc(x.p)} % (${pc(x.low)} – ${pc(x.high)}) ${x.won} of ${x.n}`; };
  console.log(`${coin} ${state.padEnd(24)} ${String(bets).padStart(6)} bets | at once ${say(1, 2)} | a minute late ${say(3, 4)}`);
}
