/* node mockups/midline/tools/scan.mjs : the two cards at every M5 close of the last days, to choose the moments of the pictures from */
import { load, votesAt, count, M5, DAY } from '../lib/votes.mjs';
const D = load(), end = D.C.at(-1).t + M5, all = []; for (let T = end - 4 * DAY; T <= end; T += M5) { const c = count(votesAt(D, T)); all.push({ T, ...c, d: c.buy - c.sell }); }
const show = (x) => `${new Date(x.T).toISOString().slice(5, 16)}  BUY ${x.buy}  SELL ${x.sell}  of ${x.known}`; all.sort((a, b) => b.d - a.d);
console.log(`most BUY\n${all.slice(0, 6).map(show).join('\n')}\nmost SELL\n${all.slice(-6).map(show).join('\n')}\nequal\n${all.filter((x) => x.d === 0).sort((a, b) => b.T - a.T).slice(0, 8).map(show).join('\n')}`); const n = all.length, by = [...all].sort((a, b) => a.T - b.T);
console.log('leader changes a day', (by.reduce((s, x, i) => s + (i && Math.sign(x.d) !== Math.sign(by[i - 1].d) ? 1 : 0), 0) / 4).toFixed(1), 'equal', all.filter((x) => !x.d).length, 'of', n, 'mean step of BUY', (by.reduce((s, x, i) => s + (i ? Math.abs(x.buy - by[i - 1].buy) : 0), 0) / n).toFixed(2));
