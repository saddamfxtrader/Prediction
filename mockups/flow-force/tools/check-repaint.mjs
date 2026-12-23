/*
 * No repaint, the same after a reload: the app's way (999 finished candles of each timeframe, one more close at a time, M1 and M15 coming a moment late) against the whole history read at once.
 *   node tools/check-repaint.mjs [closes a stretch] [stretches]   (tools/words.mjs work, old, now first)
 *  1 before the last M1 candle (and, at a quarter hour, M15's) is there the line says it waits and shows no word
 *  2 once it is there, the word is the one the whole history gives when read at once (tools/words.mjs, other windows)
 *  3 the four closes after it read it again, from other windows, to the last digit
 *  4 the running candle changes no confirmed word
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { load, ROOT } from '../lib/candles.js';
import { rsiHistory, pullbackHistory, rsiModel } from '../../../src/analyzers/rsi.js';
import { forceHistory, forceModel } from '../lib/engine.js';
const [many = 260, stretches = 10, part = ''] = process.argv.slice(2), PARTS = 4;
if (part === '') { const all = await Promise.all(Array.from({ length: PARTS }, (_, p) => new Promise((ok) => { let s = ''; const c = spawn('node', [process.argv[1], many, stretches, p]); c.stdout.on('data', (d) => (s += d)); c.stderr.pipe(process.stderr); c.on('exit', () => ok(JSON.parse(s))); }))), sum = {}; for (const r of all) for (const [k, v] of Object.entries(r)) if (typeof v === 'number') sum[k] = (sum[k] ?? 0) + v; else (sum[k] ??= []).push(...v); sum.odd = sum.odd.slice(0, 6);
  sum.ok = !sum.waitWrong && !sum.wordWrong && !sum.againWrong && !sum.liveWrong && sum.closes > 0; fs.writeFileSync(path.join(ROOT, 'data', 'repaint.json'), JSON.stringify(sum, null, 1)); console.log(JSON.stringify(sum, null, 1)); process.exitCode = sum.ok ? 0 : 1; process.exit(); }
const res = { closes: 0, quarterHours: 0, waits: 0, waitWrong: 0, words: 0, wordWrong: 0, again: 0, againWrong: 0, live: 0, liveWrong: 0, entries: 0, odd: [] };
const set = ['work', 'work', 'old', 'now'][part], K = Object.fromEntries(['M1', 'M5', 'M15'].map((id) => [id, load(id, set)])), W = new Map(); for (const l of fs.readFileSync(path.join(ROOT, '.work', `${set}-words.jsonl`), 'utf8').trim().split('\n')) { const r = JSON.parse(l); W.set(r[0], r); }
const at = (t, x) => { let lo = 0, hi = t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < x) lo = m + 1; else hi = m; } return lo; }, bar = (k, i) => ({ t: k.t[i], o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i], v: k.v[i], bv: k.bv[i], n: k.cnt[i] });
const newest = (id, ms, now, keep = 999) => { const k = K[id], e = at(k.t, now - ms + 1); return Array.from({ length: keep }, (_, q) => bar(k, e - keep + q)); }, bare = ({ t, o, h, l, c }) => ({ t, o, h, l, c });
let seed = 7 + 31 * part; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), N = K.M5.n;
for (let s = 0; s < stretches; s++) {
  const from = 4000 + Math.floor(rnd() * (N - 5000 - many)), seen = new Map();
  for (let i = from; i < from + +many; i++) {
    const T = K.M5.t[i], now = T + 300_000; if (K.M5.t[i] - K.M5.t[i - 998] !== 998 * 300_000) continue; // an outage of the exchange in the window
    const m5 = newest('M5', 300_000, now).map(bare), m1 = newest('M1', 60_000, now), m15 = newest('M15', 900_000, now), H5 = rsiHistory(m5, 300_000), quarter = now % 900_000 === 0; res.closes++; if (quarter) res.quarterHours++;
    // the moment after the close: M5 is there (the app builds it itself), M1's last candle and M15's are not
    const late1 = newest('M1', 60_000, now - 60_000), late15 = quarter ? newest('M15', 900_000, now - 900_000) : m15, P0 = pullbackHistory(H5, late15.map(bare)), a = forceModel(forceHistory({ m1: late1, m15: late15, P: P0 }), rsiModel(P0)); res.waits++; if (a.kind !== 'wait' || a.word) { res.waitWrong++; res.odd.push(['wait', T, a]); }
    if (quarter) { const b = forceModel(forceHistory({ m1, m15: late15, P: P0 }), rsiModel(P0)), P1 = pullbackHistory(H5, m15.map(bare)), c = forceModel(forceHistory({ m1: late1, m15, P: P1 }), rsiModel(P1)); res.waits += 2; if (b.kind !== 'wait' || c.kind !== 'wait') { res.waitWrong++; res.odd.push(['wait15', T, b, c]); } }
    const P = pullbackHistory(H5, m15.map(bare)), H = forceHistory({ m1, m15, P }), r = H.rows.at(-1), w = W.get(T); if (!r || !w) { res.odd.push(['none', T]); res.wordWrong++; continue; }
    res.words++; if (r.state === 'entry') res.entries++; if (JSON.stringify([r.state, r.dir, r.market, r.push, r.dip, r.back, r.now]) !== JSON.stringify(w.slice(1, 8))) { res.wordWrong++; res.odd.push(['word', T, r, w]); }
    for (const x of H.rows.slice(0, -1)) if (seen.has(x.t)) { res.again++; if (seen.get(x.t) !== JSON.stringify(x)) { res.againWrong++; res.odd.push(['again', x.t, seen.get(x.t), x]); } } seen.set(T, JSON.stringify(r));
    // the running candle, minute by minute: only an entry's return, marked developing, may be read from it
    const base = forceModel(H, rsiModel(P)), j = at(K.M1.t, now); let v = 0, bv = 0, o = K.M1.o[j], h = -Infinity, l = Infinity;
    for (let q = 0; q < 4 && K.M1.t[j + q] === now + q * 60_000; q++) { v += K.M1.v[j + q]; bv += K.M1.bv[j + q]; h = Math.max(h, K.M1.h[j + q]); l = Math.min(l, K.M1.l[j + q]); const x = forceModel(H, rsiModel(P, { t: now, o, h, l, c: K.M1.c[j + q] }), { v, bv, share: (q + 1) / 5 }); res.live++; if (!x.dev && JSON.stringify(x) !== JSON.stringify(base)) { res.liveWrong++; res.odd.push(['live', T, x, base]); } if (x.dev && x.kind !== 'back') res.liveWrong++; }
  }
}
res.odd = res.odd.slice(0, 4); console.log(JSON.stringify(res));
