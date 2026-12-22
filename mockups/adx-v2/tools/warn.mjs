/*
 * Who warns before a side of the recommended line ends: the number's own fall, CHoCH (I, E) against it, or the next
 * smaller line against it. For the line's own end and for the true trend's end. node …/warn.mjs M5 → data/warn-M5.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { bench, SIZE, DEPTHS } from '../lib/research.js';
import { chosen } from '../lib/chosen.js';
import { ROOT } from '../lib/candles.js';
import { runs } from '../lib/truth.js';
import { pct } from '../lib/score.js';
import * as F from '../lib/filters.js';
const tf = process.argv[2], S = bench(tf), { k } = S, st = F.structures(k, S.ref), all = Object.fromEntries(DEPTHS.map((d) => [d, chosen(S, d)])), out = { tf }, med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
for (const d of DEPTHS) {
  const L = SIZE[d], w = Math.max(2, Math.round(L / 6)), { v, side } = all[d], truth = S.truth[d], small = d === 'main' ? all.middle.side : d === 'middle' ? all.micro.side : null, smaller = d === 'main' ? all.micro.side : null, R = runs(side, S.P.val[0][0], S.P.val[0][1] - w), rows = {};
  const signs = { 'number under half of its peak': null, 'I CHoCH against': (i, s) => st.I.dir[i] === -s, 'E CHoCH against': (i, s) => st.E.dir[i] === -s, ...(small ? { [`${d === 'main' ? 'Middle' : 'Micro'} line against`]: (i, s) => small[i] === -s } : {}), ...(smaller ? { 'Micro line against': (i, s) => smaller[i] === -s } : {}) };
  for (const [id, f] of Object.entries(signs)) {
    let said = 0, came = 0, told = 0, over = 0; const lead = [];
    for (const r of R) {
      let peak = 0, was = true, first = -1; // a warning is counted where it begins, with the side already on
      for (let i = r.from; i <= r.to; i++) {
        const x = r.dir * v[i]; if (x > peak) peak = x;
        const now = f ? f(i, r.dir) : x < 0.5 * peak;
        if (now && !was) { said++; if (first < 0) first = i; if (r.to - i < w) came++; if (truth[i] !== r.dir || truth[Math.min(k.n - 1, i + w)] !== r.dir) over++; }
        was = now;
      }
      if (first >= 0) { told++; lead.push(r.to + 1 - first); }
    }
    rows[id] = { perSide: +(said / R.length).toFixed(2), endsWithin: pct(came, said), trendOver: pct(over, said), told: pct(told, R.length), lead: med(lead) };
  }
  let n = 0, e = 0, o = 0; for (const r of R) for (let i = r.from; i <= r.to; i++) { n++; if (r.to - i < w) e++; if (truth[i] !== r.dir || truth[Math.min(k.n - 1, i + w)] !== r.dir) o++; }
  out[d] = { within: w, any: { endsWithin: pct(e, n), trendOver: pct(o, n) }, rows };
}
fs.writeFileSync(path.join(ROOT, `data/warn-${tf}.json`), JSON.stringify(out)); console.log(tf, 'done');
