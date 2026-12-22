/* CONFIRMED from the app's 999 candles only, against the whole stretch (tools/confirm.mjs): the same after a reload? node …/confirm-again.mjs [first candle's place] → prints; data/confirmed-again.json */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, MS, TFS, load, objects, rng } from '../lib/candles.js';
import { atrRef } from '../lib/truth.js';
import { swings } from './confirm.mjs';
import { SWING, LENGTH, BACK, YOUNG } from '../lib/confirmed.js';
const r = rng(5), out = {};
for (const tf of TFS) {
  const k = load(tf), ref = atrRef(k); out[tf] = {};
  for (const d of ['micro', 'middle', 'main']) {
    const m = SWING[tf][d], full = swings(k, ref, m), yes = (w, i) => (w.back[i] < BACK && w.age[i] <= YOUNG * LENGTH[d] ? w.dir[i] : 0), c = { looked: 0, way: 0, said: 0 };
    for (let j = 0; j < 3000; j++) {
      const e = 5000 + Math.floor(r() * (k.n - 5001)), a = e - 998, sub = (x) => x.subarray(a, e + 1), z = { n: 999, h: sub(k.h), l: sub(k.l), c: sub(k.c) }, w = swings(z, sub(ref), m); // (the window's own ATRref is the full one's from candle 214 on)
      for (const q of [998, 700, 500]) { c.looked++; if (w.dir[q] !== full.dir[a + q]) c.way++; if (yes(w, q) !== yes(full, a + q)) c.said++; }
    }
    out[tf][d] = { ...c, wayPct: +((100 * c.way) / c.looked).toFixed(3), saidPct: +((100 * c.said) / c.looked).toFixed(3) };
  }
}
fs.writeFileSync(path.join(ROOT, 'data/confirmed-again.json'), JSON.stringify(out)); console.log(JSON.stringify(out, null, 1));
