/*
 * The run of 2026-07-14 → 2026-12-01 taken apart, from bets.csv alone (every bet of it): node research/dip/once/count.mjs
 * All DIPs, STRONG DIP (M15 closed with it) and the plain ones, DON'T CHASE; each month (UTC). 1 dollar on every bet; the counting is research/paper/rule.mjs's.
 */
import fs from 'node:fs';
import { won, money } from '../../paper/rule.mjs';

const bets = fs.readFileSync(new URL('bets.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')).map(([time, kind, strong, side, card, move, late]) => ({ T: Date.parse(`${time}Z`), month: time.slice(0, 7), kind, strong: strong === '1', side: +side, card: +card, move: +move, late: +late }));
const pc = (x) => (100 * x).toFixed(1);
function say(name, list) {
  for (const [key, when] of [['move', 'at once'], ['late', 'a minute late']]) {
    const r = won(list, 1, key), flat = list.reduce((s, b) => s + (b[key] ? (b[key] === b.side ? 1 : -1) : 0), 0);
    console.log(`${name.padEnd(20)} ${when.padEnd(13)} ${String(list.length).padStart(5)} bets  ${pc(r.p)} % (${pc(r.low)} – ${pc(r.high)}) ${r.won} of ${r.n}, back ${list.length - r.n} | ${flat} $ | ${money(list, 1, key).row} losses in a row`);
  }
}
const dips = bets.filter((b) => b.kind === 'dip');
say('DIP, all', dips); say('  STRONG DIP', dips.filter((b) => b.strong)); say('  DIP, plain', dips.filter((b) => !b.strong)); say("DON'T CHASE", bets.filter((b) => b.kind === 'chase'));
for (const kind of ['dip', 'chase']) for (const month of [...new Set(bets.map((b) => b.month))].sort()) say(`${kind === 'dip' ? 'DIP' : "DON'T CHASE"} ${month}`, bets.filter((b) => b.kind === kind && b.month === month));
