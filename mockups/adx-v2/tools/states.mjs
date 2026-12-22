/* What the state machine's signs are worth, on Train and on Validation: levels, weakening, ending, which way it ends, fast moves. node …/states.mjs M5 → data/states-M5.json */
import fs from 'node:fs';
import path from 'node:path';
import { bench, SIZE, DEPTHS } from '../lib/research.js';
import { chosen } from '../lib/chosen.js';
import { ROOT } from '../lib/candles.js';
import { runs } from '../lib/truth.js';
import { pct } from '../lib/score.js';
import * as F from '../lib/filters.js';
const tf = process.argv[2], S = bench(tf), { k, ref } = S, st = F.structures(k, ref), all = Object.fromEntries(DEPTHS.map((d) => [d, chosen(S, d)])), out = { tf };
for (const d of DEPTHS) {
  const { v, side } = all[d], t = S.truth[d], L = SIZE[d], w = Math.max(2, Math.round(L / 6)), lower = d === 'main' ? all.middle.side : d === 'middle' ? all.micro.side : null, o = (out[d] = {});
  for (const part of ['train', 'val']) {
    const [a, b] = S.P[part][0], R = runs(side, a, b - w), p = (o[part] = {}), n = b - a;
    // levels: how often they change, how often each is right, with a give g before a level is left again
    p.levels = [0, 0.05, 0.1, 0.15].map((g) => {
      let l = 0, was = 0, ch = 0, one = 0; const c = [0, 0, 0, 0, 0, 0, 0, 0];
      for (let i = a; i < b; i++) {
        const s = side[i], x = s * v[i], iBad = d === 'main' && st.I.dir[i] === -s, mag = Math.abs(was);
        let m = !s ? 0 : x >= 1 ? 3 : x >= 0.6 ? 2 : 1;
        if (s && Math.sign(was) === s && m < mag && x >= (mag === 3 ? 1 : 0.6) - g) m = mag; // held by the give
        if (m === 3 && iBad) m = 2;
        l = s * m; if (l !== was) { ch++; if (Math.abs(l - was) === 1) one++; } was = l;
        c[2 * m + 1]++; if (s && t[i] === s) c[2 * m]++;
      }
      return { give: g, per100: +((100 * ch) / n).toFixed(1), oneStep: pct(one, ch), right: [1, 2, 3].map((m) => pct(c[2 * m], c[2 * m + 1])), share: [0, 1, 2, 3].map((m) => pct(c[2 * m + 1], n)) };
    });
    // signs that a side runs out: any candle of a side at which the sign is there
    const signs = { any: () => true, 'under half of its peak': (i, s, x, pk) => x < 0.5 * pk, 'under a third': (i, s, x, pk) => x < pk / 3, 'under a quarter': (i, s, x, pk) => x < pk / 4, 'under 0.3': (i, s, x) => x < 0.3 };
    if (lower) { signs['lower line against'] = (i, s) => lower[i] === -s; signs['half + lower against'] = (i, s, x, pk) => x < 0.5 * pk && lower[i] === -s; signs['third or half + lower against'] = (i, s, x, pk) => x < pk / 3 || (x < 0.5 * pk && lower[i] === -s); }
    if (d === 'main') { signs['I against'] = (i, s) => st.I.dir[i] === -s; signs['half + I against'] = (i, s, x, pk) => x < 0.5 * pk && st.I.dir[i] === -s; signs['half + I and lower against'] = (i, s, x, pk) => x < 0.5 * pk && st.I.dir[i] === -s && lower[i] === -s; signs['half + I or lower against'] = (i, s, x, pk) => x < 0.5 * pk && (st.I.dir[i] === -s || lower[i] === -s); }
    p.signs = Object.fromEntries(Object.entries(signs).map(([id, f]) => {
      let c = 0, e = 0, over = 0, seen = 0, came = 0, begins = 0;
      for (const r of R) { let pk = 0, was = false, any = false; for (let i = r.from; i <= r.to; i++) { const x = r.dir * v[i]; if (x > pk) pk = x; const on = f(i, r.dir, x, pk); if (on) { c++; any = true; if (r.to - i < w) e++; if (t[i] !== r.dir) over++; if (!was) { begins++; if (r.to - i < w) came++; } } was = on; } if (any) seen++; }
      return [id, { share: pct(c, R.reduce((s, r) => s + r.to - r.from + 1, 0)), endsWithin: pct(e, c), whenItBegins: pct(came, begins), perSide: +(begins / R.length).toFixed(2), sides: pct(seen, R.length), notTrend: pct(over, c) }];
    }));
    // which way a side ends: the next side is the other one, within half of its size, by what was there at its end
    const W = Math.round(L / 2), next = (r) => { for (let i = r.to + 1; i < Math.min(k.n, r.to + 1 + W); i++) if (side[i]) return side[i] === -r.dir ? 'other' : 'same'; return 'none'; };
    const ways = { all: () => true, ...(lower ? { 'lower against': (r) => lower[r.to + 1] === -r.dir, 'lower not against': (r) => lower[r.to + 1] !== -r.dir } : {}), 'I against': (r) => st.I.dir[r.to + 1] === -r.dir, 'I with': (r) => st.I.dir[r.to + 1] === r.dir, 'E against': (r) => st.E.dir[r.to + 1] === -r.dir, 'E with': (r) => st.E.dir[r.to + 1] === r.dir };
    if (lower) { ways['lower and I against'] = (r) => lower[r.to + 1] === -r.dir && st.I.dir[r.to + 1] === -r.dir; ways['neither'] = (r) => lower[r.to + 1] !== -r.dir && st.I.dir[r.to + 1] === r.dir; }
    p.ways = Object.fromEntries(Object.entries(ways).map(([id, f]) => { const q = R.filter(f), g = q.map(next), sh = (x) => pct(g.filter((y) => y === x).length, q.length); return [id, { n: q.length, share: pct(q.length, R.length), other: sh('other'), same: sh('same'), none: sh('none') }]; }));
    // fast moves against a side
    p.fast = [1.5, 2, 2.5, 3, 3.5, 4, 5, 6].map((X) => { let c = 0, off = 0, opp = 0, base = 0, bn = 0, ends = 0, last = -99;
      for (let i = a; i < b - w; i++) { const s = side[i - 1]; if (!s) continue; bn++; if (t[i] !== s) base++; let m = 0; for (let j = 1; j <= 3; j++) m = Math.max(m, (-s * (k.c[i] - k.c[i - j])) / ref[i]); if (m >= X && i - last > 3) { last = i; c++; if (t[i] !== s) off++; if (t[i] === -s) opp++; let gone = false; for (let j = i; j < i + w; j++) if (side[j] !== s) gone = true; if (gone) ends++; } }
      return { X, per100: +((100 * c) / n).toFixed(2), over: pct(off, c), opposite: pct(opp, c), lineEnds: pct(ends, c), base: pct(base, bn) }; });
    let sf = 0, so = 0; for (let i = a + 1; i < b; i++) if (side[i] && side[i - 1] === -side[i]) { sf++; if (t[i] === side[i]) so++; }
    p.straight = { per100: +((100 * sf) / n).toFixed(2), right: pct(so, sf) };
  }
}
fs.writeFileSync(path.join(ROOT, `data/states-${tf}.json`), JSON.stringify(out)); console.log(tf, 'done');
