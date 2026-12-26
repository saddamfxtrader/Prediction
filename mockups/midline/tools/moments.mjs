/* node mockups/midline/tools/moments.mjs : the moments of the pictures, the app's whole state and the 36 votes at each → data/moments.json, .data/models.json */
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { load, votesAt, snapshot, count, FREE, LIST, M5 } from '../lib/votes.mjs'; import { modelsAt } from '../lib/app.mjs';
const HERE = new URL('..', import.meta.url).pathname, read = (n) => JSON.parse(fs.readFileSync(`${HERE}.data/${n}.json`, 'utf8')), bar = ([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }), D = load(), C = { M1: read('btc-M1').map(bar), M5: D.C, M15: read('btc-M15').map(bar) };
const last = D.C.at(-1).t + M5, extra = snapshot(D, read('before'));
const WANT = [['buy', 'BUY অনেক এগিয়ে', Date.UTC(2026, 11, 24, 6, 30), 132], ['sell', 'SELL অনেক এগিয়ে', Date.UTC(2026, 11, 23, 14, 35), 78], ['equal', 'দুটি সমান', Date.UTC(2026, 11, 22, 20, 20), 201], ['now', 'এখনকার মতো (৩০টির ডেটা আছে)', last, 104]];
const out = WANT.map(([id, name, T, s]) => {
  const f = `${HERE}.data/s-${T}.json`; const old = fs.existsSync(f) && JSON.parse(fs.readFileSync(f)); if (!old || old.at(-1)[0] < T + s * 1000 - 5000) fs.writeFileSync(f, execFileSync('curl', ['-sS', '-m', '30', '--compressed', `https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1s&limit=300&startTime=${T}&endTime=${T + M5 - 1}`]));
  const secs = JSON.parse(fs.readFileSync(f)).map((k) => bar([k[0], +k[1], +k[2], +k[3], +k[4], +k[5], +k[9]])), V = votesAt(D, T, { extra: T === last ? extra : null }); if (secs.at(-1).t < T + s * 1000 - 5000) throw new Error(`${id}: seconds missing`);
  return { id, name, at: new Date(T + s * 1000).toISOString(), T, votes: V, count: count(V), ...modelsAt(C, secs, T + s * 1000) };
});
// the same moment with nothing but the app's own candles: every outside source closed
const now = out.at(-1), own = votesAt(D, now.T, { only: FREE }); out.push({ id: 'part', name: 'বাইরের সব উৎস বন্ধ', at: now.at, T: now.T, votes: own, count: count(own), same: 'now' });
const less = (k, x) => (typeof x === 'number' && !Number.isInteger(x) ? +x.toPrecision(10) : x);
fs.writeFileSync(`${HERE}.data/models.json`, JSON.stringify(out, less)); // (the app's whole state: big, not in git)
fs.writeFileSync(`${HERE}data/moments.json`, `[\n${out.map(({ wide, board, ...m }) => `  ${JSON.stringify(m, less)}`).join(',\n')}\n]\n`);
for (const m of out) console.log(m.id.padEnd(6), m.at, m.count, m.wide ? JSON.stringify(m.wide.market) : '', '| not known:', Object.entries(m.votes).filter(([, v]) => !v.side).map(([n]) => LIST[n]).join(', ').slice(0, 200));
