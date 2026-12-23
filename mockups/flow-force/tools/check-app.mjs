/*
 * The app's own code (src/analyzers/volume.js, src/data/volumeFeed.js, src/data/futuresFeed.js) on real candles, one close after another, everything arriving late the way it does live.
 *   node tools/check-app.mjs [closes a stretch] [stretches]   (tools/words.mjs work, old, now, each with spot and both, first)  → data/check-app.json
 *  1 the app = the prototype the pictures were approved with (lib/engine.js), on spot alone: every word and number, closed and running candle
 *  2 repaint: from the close on the line only waits until M1's last candle, at a quarter hour M15's, and the futures candle are here (they come in any order, by the connection or, when it broke, by a request);
 *    then it says its word, and that word is the one the whole history gives when read at once by another program (tools/words.mjs, from the archive's M5 and M15 files), and never changes again
 *  3 reload: a page opened at that moment, with everything asked for anew, says exactly the same, to the last number
 *  4 the futures break off for a while: spot alone from the next close on, both again after it, and the line names the right one; no close that was shown changes its word
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { load, ROOT } from '../lib/candles.js';
import { rsiHistory, pullbackHistory, rsiModel } from '../../../src/analyzers/rsi.js';
import { flowHistory, flowModel } from '../../../src/analyzers/volume.js';
import { VolumeFeed } from '../../../src/data/volumeFeed.js';
import { FuturesFeed } from '../../../src/data/futuresFeed.js';
import { forceHistory, forceModel } from '../lib/engine.js';
const [many = 200, stretches = 8, part = ''] = process.argv.slice(2), PARTS = 4, M1 = 60_000, M5 = 300_000, M15 = 900_000;
if (part === '') {
  const all = await Promise.all(Array.from({ length: PARTS }, (_, p) => new Promise((ok) => { let s = ''; const c = spawn('node', [process.argv[1], many, stretches, p]); c.stdout.on('data', (d) => (s += d)); c.stderr.pipe(process.stderr); c.on('exit', () => ok(JSON.parse(s))); }))), sum = {};
  for (const r of all) for (const [k, v] of Object.entries(r)) if (typeof v === 'number') sum[k] = (sum[k] ?? 0) + v; else (sum[k] ??= []).push(...v); sum.odd = sum.odd.slice(0, 6);
  sum.ok = Object.entries(sum).every(([k, v]) => !k.startsWith('wrong') || v === 0) && sum.closes > 0 && sum['read from spot'] > 0; fs.writeFileSync(path.join(ROOT, 'data', 'check-app.json'), JSON.stringify(sum, null, 1)); console.log(JSON.stringify(sum, null, 1)); process.exit(sum.ok ? 0 : 1);
}
const res = { closes: 0, 'quarter hours': 0, 'app against prototype': 0, 'wrong: app against prototype': 0, 'pictures while something was late': 0, 'wrong: a word before everything was here': 0, 'words said': 0, 'wrong: not the word of the whole history': 0, 'seen again later': 0, 'wrong: a word that changed': 0, reloads: 0, 'wrong: other after a reload': 0, 'running-candle pictures': 0, 'read from both': 0, 'read from spot': 0, 'wrong: the source': 0, 'futures candles by the connection': 0, 'futures requests': 0, 'break-offs': 0, odd: [] };
const set = ['work', 'work', 'old', 'now'][part], K = Object.fromEntries(['M1', 'M5', 'M15', 'F5'].map((id) => [id, load(id, set)])), words = (src) => { const W = new Map(); for (const l of fs.readFileSync(path.join(ROOT, '.work', `${set}-${src}words.jsonl`), 'utf8').trim().split('\n')) { const r = JSON.parse(l); W.set(r[0], { state: r[1], dir: r[2], market: r[3], push: r[4], dip: r[5], back: r[6], now: r[7] }); } return W; }, W = { spot: words(''), both: words('both-') };
const at = (t, x) => { let lo = 0, hi = t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < x) lo = m + 1; else hi = m; } return lo; }, bar = (k, i) => ({ t: k.t[i], o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i], v: k.v[i], bv: k.bv[i], n: k.cnt[i] }), bare = ({ t, o, h, l, c }) => ({ t, o, h, l, c });
const newest = (id, ms, now, keep = 999) => { const k = K[id], e = at(k.t, now - ms + 1); return Array.from({ length: keep }, (_, q) => bar(k, e - keep + q)); }, lift = (x) => { const { words: w, market, ...rest } = x; return JSON.stringify(rest); }, flat = (x) => { const { src, ...rest } = x; return JSON.stringify(rest); };
const r3 = (x) => Math.round(1000 * x) / 1000, F = K.F5, tick = async () => { for (let i = 0; i < 6; i++) await null; await new Promise((ok) => setImmediate(ok)); };
let seed = 11 + 31 * part; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), say = (what, ...x) => { res[what]++; if (res.odd.length < 6) res.odd.push([what, ...x]); };
/** The exchange's futures at a market time: the candles of an interval, the running one last, as its REST gives them. */
const futuresAt = (clock, down) => async (interval, limit) => {
  res['futures requests']++; if (down()) throw new Error('451'); const now = clock(), ms = interval === '5m' ? M5 : M15, open = Math.floor(now / ms) * ms, out = [];
  for (let t = open - (limit - 1) * ms; t <= open; t += ms) { let v = 0, bv = 0; for (let q = t; q < t + ms; q += M5) { const i = at(F.t, q); if (F.t[i] === q && q <= now) { v += F.v[i]; bv += F.bv[i]; } } out.push({ t, v: r3(v), bv: r3(bv) }); } return out;
};
/** A page: its feeds on a clock of ours. */
function page() {
  const P = { now: 0, down: false, noLine: 0 }, clock = () => P.now; P.structures = { state: { M1: { candles: [], last: null }, M15: { candles: [], last: null } } };
  P.futures = new FuturesFeed({ now: clock, klines: futuresAt(clock, () => P.down), connect: () => { if (P.down || P.now < P.noLine) throw new Error('no line'); return { close() {} }; } }); P.feed = new VolumeFeed({ structures: P.structures, futures: P.futures, seconds: { bars: new Map() } });
  /** Time goes on to `to`, second by second near a close and every 15 s else: the feed's own timer, and the connection's running candle. */
  P.go = async (to) => { while (P.now < to) { const o = Math.floor(P.now / M5) * M5; P.now = Math.min(to, P.now + (P.now - o < 25_000 || P.now - o > 284_000 ? 1000 : 15_000)); P.futures.tick(); if (P.futures.ask.busy) await tick(); if (P.running) P.running(P.now); } };
  P.spot = (id, list) => { P.structures.state[id] = { candles: list, last: list.at(-1).t }; }; P.send = (t, x, v, bv) => P.futures.line.ws?.onmessage?.({ data: JSON.stringify({ e: 'kline', k: { t, i: '5m', x, v: String(v), V: String(bv) } }) }); return P;
}
const N = K.M5.n, first = set === 'old' ? at(K.M5.t, Date.UTC(2020, 1, 1)) : 4000;
for (let s = 0; s < stretches; s++) {
  const from = first + Math.floor(rnd() * (N - 1000 - first - many)), L = page(), shown = new Map(); let breakAt = from + 60 + Math.floor(40 * rnd()), backAt = breakAt + 8 + Math.floor(20 * rnd()), before = null;
  for (let i = from; i < from + +many; i++) {
    const T = K.M5.t[i], end = T + M5; if (T - K.M5.t[i - 998] !== 998 * M5) { before = null; continue; } // an outage of the exchange in the window
    const quarter = end % M15 === 0, m5 = newest('M5', M5, end).map(bare), H5 = rsiHistory(m5, M5), m1 = newest('M1', M1, end), m15 = newest('M15', M15, end); res.closes++; if (quarter) res['quarter hours']++;
    if (i === breakAt) { L.down = true; L.futures.line.ws?.onclose?.(); res['break-offs']++; } if (i === backAt) L.down = false;
    if (!before) { L.now = end - 60_000; L.spot('M1', newest('M1', M1, end - M1)); L.spot('M15', newest('M15', M15, end - M1)); L.running = null; }
    const g0 = at(F.t, T), sofar = (now) => { const o = Math.floor(now / M5) * M5, g = o === T ? g0 : g0 + 1; if (F.t[g] === o) L.send(o, false, r3((F.v[g] * (now - o)) / M5), r3((F.bv[g] * (now - o)) / M5)); }; L.running = sofar;
    if (rnd() < 0.15) { L.noLine = end + 6000; L.lose = true; } await L.go(end - 500); if (L.lose) { L.futures.line.ws?.onclose?.(); L.lose = false; }
    // the arrivals of this close, in a random order: M5 (the app's own) at once, M1 and M15 after about 1.5 s, the futures candle by the connection, or, when that is lost, asked for after 3 s
    const f = at(F.t, T), lost = !L.futures.line.ws, events = [[100, 'm5'], [1500 + 1500 * rnd(), 'm1'], ...(quarter ? [[1500 + 1500 * rnd(), 'm15']] : []), [lost ? 3600 : 200 + 4000 * rnd() * rnd(), lost ? 'ask' : 'fut']].sort((a, b) => a[0] - b[0]), here = new Set(); let P = null, one = null;
    const model = () => L.feed.value({ now: L.now, judged: P, rsi: rsiModel(P) });
    for (const [ms, what] of events) {
      await L.go(end + ms); here.add(what === 'ask' ? 'fut' : what);
      if (what === 'm5' || what === 'm15') { if (what === 'm15') L.spot('M15', m15); P = pullbackHistory(H5, L.structures.state.M15.candles.map(bare)); } else if (what === 'm1') L.spot('M1', m1);
      else if (what === 'fut') { const had = L.futures.last === T; L.send(T, true, F.v[f], F.bv[f]); if (!had && L.futures.last === T) res['futures candles by the connection']++; }
      const m = model(), full = here.has('m1') && (!quarter || here.has('m15')), settled = L.feed.sources.get(T); // everything of spot is here
      if (!full || L.futures.last === T - M5) { res['pictures while something was late']++; if (m.kind !== 'wait' || m.word !== null) say('wrong: a word before everything was here', T, what, m, L.futures.last - T, L.futures.ask); }
      else if (!one) { one = { m, settled }; } else if (flat(one.m) !== flat(m) || one.m.src !== m.src) say('wrong: a word that changed', T, what, one.m, m);
    }
    if (!one) { // the futures did not come: after the longest wait spot alone
      await L.go(end + 21_000); const m = model(); if (m.src !== 'spot') say('wrong: the source', T, m); one = { m, settled: 'spot' };
    }
    const src = one.settled, R = rsiModel(P), m = one.m; res[`read from ${src}`] = (res[`read from ${src}`] ?? 0) + 1;
    const was = m.kind === 'back' && m.ago ? T - m.ago * M5 : T, wsrc = L.feed.sources.get(was) ?? src, w = W[wsrc].get(was); res['words said']++;
    if (m.kind === 'wait' || m.kind === 'none' || !w || w[m.kind] !== m.word || (m.kind !== 'market' && w.dir !== m.dir) || m.src !== wsrc) say('wrong: not the word of the whole history', T, wsrc, m, w, R?.state);
    if (src === 'both' ? L.futures.last < T : !L.down && i > backAt + 1) say('wrong: the source', T, src);
    // the word of an entry is said again at the next closes: always the same
    if (m.kind === 'back') { const old = shown.get(was); if (old) { res['seen again later']++; if (old !== `${m.word} ${m.src} ${m.back}`) say('wrong: a word that changed', T, old, m); } else shown.set(was, `${m.word} ${m.src} ${m.back}`); }
    // the app = the prototype, on spot
    const A = flowHistory({ m1, m15, P }), B = forceHistory({ m1, m15, P }); res['app against prototype']++; if (flat(flowModel(A, R)) !== lift(forceModel(B, R))) say('wrong: app against prototype', T, flowModel(A, R), forceModel(B, R));
    // a page opened now
    if (!L.down) { const Q = page(); Q.now = L.now; Q.spot('M1', m1); Q.spot('M15', m15); Q.futures.tick(); await tick(); const q = Q.feed.value({ now: Q.now, judged: P, rsi: R }), whole = [0, 1, 2, 3, 4].every((k) => L.feed.sources.get(T - k * M5) !== 'spot'); if (whole) { res.reloads++; if (JSON.stringify(q) !== JSON.stringify(model())) say('wrong: other after a reload', T, model(), q); } }
    // the running candle, minute by minute: the futures' and the seconds' volume so far; nothing closed may change
    const j = at(K.M1.t, end); let v = 0, bv = 0, h = -Infinity, l = Infinity; const base = JSON.stringify(model());
    for (let q = 0; q < 4 && K.M1.t[j + q] === end + q * M1; q++) {
      v += K.M1.v[j + q]; bv += K.M1.bv[j + q]; h = Math.max(h, K.M1.h[j + q]); l = Math.min(l, K.M1.l[j + q]); await L.go(end + (q + 1) * M1); for (let z = 0; z < 60; z++) L.feed.seconds.bars.set(end + q * M1 + z * 1000, { v: K.M1.v[j + q] / 60, bv: K.M1.bv[j + q] / 60 });
      const run = { t: end, o: K.M1.o[j], h, l, c: K.M1.c[j + q] }, Rq = rsiModel(P, run), x = L.feed.value({ now: L.now, judged: P, rsi: Rq }); res['running-candle pictures']++;
      if (!x.dev && Rq.state === R.state && JSON.stringify(x) !== base) say('wrong: a word that changed', T, 'running', base, x); if (x.dev && (x.kind !== 'back' || !Rq.dev || Rq.state !== 'entry')) say('wrong: a word that changed', T, 'dev', x);
      const p = { v, bv, share: (q + 1) / 5 }; if (flat(flowModel(A, Rq, p)) !== lift(forceModel(B, Rq, p))) say('wrong: app against prototype', T, q);
    }
    L.feed.seconds.bars.clear(); before = T;
  }
}
console.log(JSON.stringify(res));
