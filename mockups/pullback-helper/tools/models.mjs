/*
 * What the app says now and with the plan at every moment (lib/moments.mjs), for the pictures → <folder>/models.json, and after every close since the four cards
 * were put in the app (23 December, 14:24 on the user's clock) → <folder>/closes.json.   node tools/models.mjs <folder>
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MOMENTS, local } from '../lib/moments.mjs';
import { build, before } from '../lib/build.mjs';
import { PICK } from '../lib/changes.mjs';
import { market } from '../lib/market.mjs';
const [, , out, which, what] = process.argv, FROM = Date.parse('2026-12-23T08:25:00Z'), file = (a, b) => path.join(out, `${a}-${b}.json`), read = (a, b) => JSON.parse(fs.readFileSync(file(a, b)));
if (which) { // one of the four parts, each its own process
  const app = await market(which === 'now' ? path.join(before(), 'src') : build(PICK));
  fs.writeFileSync(file(which, what), JSON.stringify(what === 'closes' ? app.closes(FROM).map(({ t, bar, rsi, row, trend }) => ({ t, bar, rsi, dir: row.dir, score: row.score, trend })) : Object.fromEntries(MOMENTS.map((m) => [m.id, { pip: app.modelAt(m), board: app.modelAt(m, { board: true }) }]))));
} else {
  fs.mkdirSync(out, { recursive: true });
  await Promise.all(['now', 'plan'].flatMap((a) => ['moments', 'closes'].map((b) => new Promise((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), out, a, b], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(`${a} ${b}`)) : ok()))))));
  const say = (r) => r && `${r.state}${r.dev ? '?' : ''} dir ${r.dir} ago ${r.ago} ${r.reason ?? ''} depth ${r.depth / 10} side ${r.side}/${r.E} ${r.power === undefined ? `strong ${r.strong}` : `power ${r.power} candle ${r.candle}`}`;
  const N = read('now', 'moments'), P = read('plan', 'moments'), a = read('now', 'closes'), b = read('plan', 'closes');
  for (const m of MOMENTS) { const t = P[m.id].pip.trend; console.log(m.id.padEnd(8), local(m.at), '| now ', say(N[m.id].pip.rsi), '\n               | plan', say(P[m.id].pip.rsi), '| Main', t.M5.main.phase, t.M5.main.v.toFixed(2), 'risk', t.M5.main.risk, '|', t.bias.why); }
  fs.writeFileSync(path.join(out, 'models.json'), JSON.stringify(Object.fromEntries(MOMENTS.map((m) => [m.id, { ...m, now: N[m.id].pip, plan: P[m.id].pip, nowBoard: N[m.id].board, planBoard: P[m.id].board }]))));
  fs.writeFileSync(path.join(out, 'closes.json'), JSON.stringify(a.map((x, i) => ({ ...x, now: x.rsi, plan: b[i].rsi, score: b[i].score, trend: b[i].trend }))));
  const news = (l, s) => l.filter((x) => x.rsi.state === s && !x.rsi.ago);
  console.log(a.length, 'closes | said anew: SETUP', news(b, 'setup').map((x) => `${local(x.t)} ${x.dir > 0 ? 'BUY' : 'SELL'} ${x.score}`).join(', '), '| ENTRY now', news(a, 'entry').length, 'plan', news(b, 'entry').length, '| CANCELLED now', news(a, 'cancelled').length, 'plan', news(b, 'cancelled').length);
}
