/*
 * How often the RSI line's words change while a candle runs, now and with the plan: every second of 23 December 2026 (UTC), BTCUSDT spot, from the archive's
 * 1-second candles → data/live.json. Only how often words change is counted, not what the price did after them.   node tools/live.mjs <a new empty folder>
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/moments.mjs';
import { build, before } from '../lib/build.mjs';
import { PICK } from '../lib/changes.mjs';
import { C } from '../lib/market.mjs';
const dir = process.argv[2], name = 'BTCUSDT-1s-2026-12-23', zip = path.join(dir, `${name}.zip`), M5 = 300_000;
if (!fs.existsSync(zip)) fs.writeFileSync(zip, Buffer.from(await (await fetch(`https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/${name}.zip`)).arrayBuffer()));
const secs = execFileSync('unzip', ['-p', zip], { maxBuffer: 1e8 }).toString().trim().split('\n').map((l) => { const x = l.split(','); return { t: Math.round(+x[0] / 1000), o: +x[1], h: +x[2], l: +x[3], c: +x[4], n: +x[8] }; });
const five = C.M5, from = secs[0].t, copies = { now: path.join(before(), 'src'), plan: build(PICK) }, out = { seconds: secs.length };
for (const [id, root] of Object.entries(copies)) {
  const { rsiHistory, pullbackHistory, rsiModel } = await import(pathToFileURL(path.join(root, 'analyzers/rsi.js')).href);
  let was = null, changes = 0, inside = 0, said = 0, kept = 0, P = null, open = null, r = null, devs = new Set();
  for (const b of secs) {
    const T = Math.floor(b.t / M5) * M5;
    if (T !== open) {
      const i = five.findIndex((x) => x.t === T), M15 = C.M15.filter((x) => x.t + 900_000 <= T).slice(-999);
      open = T; r = null; P = pullbackHistory(rsiHistory(five.slice(i - 999, i), M5), M15);
      const now = rsiModel(P, null); for (const d of devs) { said++; if (now.state === d) kept++; } devs = new Set(); was = `${now.state} false`;
    }
    if (!b.n) continue;
    r = r ? { t: T, o: r.o, h: Math.max(r.h, b.h), l: Math.min(r.l, b.l), c: b.c } : { t: T, o: b.o, h: b.h, l: b.l, c: b.c };
    const m = rsiModel(P, r), k = `${m.state} ${m.dev}`;
    if (k !== was) changes++;
    if (m.dev) devs.add(m.state);
    was = k;
  }
  out[id] = { changesPerHour: Math.round((10 * changes * 3600) / secs.length) / 10, announced: said, cameTrue: kept };
}
fs.writeFileSync(path.join(ROOT, 'data/live.json'), JSON.stringify(out, null, 1)); console.log(from && new Date(from).toISOString(), out);
