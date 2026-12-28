/*
 * node tools/measure.mjs : every M5 close of 2025 and of 1 January to 13 July 2026, counted by the app's own code as it was before (.data/before, commit bddd929) and as it is now
 * → data/result.json: how long each indicator stays on one side of its Middle Level, and how often on RSI's. By PLAN.md. What the price did afterwards is not read.
 * Reads mockups/true-votes/.data/packed.json (its fetch.sh and pack.py) and .data/ (tools/fetch.sh). About a minute on four cores.
 */
import fs from 'node:fs'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { stat } from './lib.mjs';
const HERE = new URL('../', import.meta.url).pathname, M5 = 3e5, D = 288, P = JSON.parse(fs.readFileSync(`${HERE}../true-votes/.data/packed.json`)), N = P.n, read = (f) => JSON.parse(fs.readFileSync(`${HERE}.data/${f}.json`)), at = (...x) => (Date.UTC(...x) - P.t0) / M5;
const SPANS = { 2025: [at(2025, 0, 1), at(2026, 0, 1)], 2026: [at(2026, 0, 1), at(2026, 6, 14)] }, SINCE = { 11: at(2025, 4, 20), 35: at(2026, 3, 14, 5) + 300 }; // (11: Binance's file of the futures book stood still for weeks before that; 35: its USDC price has a step ten times finer since then)
// 11 is measured on Binance Futures' book within 1 % of the price: Spot's has no past to be had. An hour or more of the very same number is a file that stood still: not known
const book = P.book.slice(); for (let i = 1, k; i < book.length; i = k + 1) { for (k = i; k < book.length && P.book[k] !== null && P.book[k] === P.book[i - 1];) k++; if (k - i >= 11) book.fill(null, i, k); }
if (!isMainThread) {
  const old = await import(`${HERE}.data/before/src/analyzers/midline.js`), oldFeed = await import(`${HERE}.data/before/src/data/midlineFeed.js`), now = await import('../../../src/analyzers/midline.js'), feed = await import('../../../src/data/midlineFeed.js');
  const bars = P.btc.map((b, i) => ({ t: P.t0 + i * M5, o: b[0], h: b[1], l: b[2], c: b[3], v: b[4], bv: b[5] })), coins = Object.entries(P.coins), vol = read('coinvol'), opt = read('options-trades'), sums = Object.fromEntries(coins.map(([c]) => [c, vol[c].map((L) => { const S = new Float64Array(N + 1); for (let i = 0; i < N; i++) S[i + 1] = S[i] + L[i]; return S; })]));
  const [a, b] = workerData, out = { old: {}, now: {} }, put = (k, i, M, mod) => { for (const [no, m] of Object.entries(M)) (out[k][no] ??= new Int8Array(b - a).fill(9))[i - a] = mod.voteOf(+no, m) ?? 0; };
  const ratio = (L, i, n) => { const x = []; for (let k = i - n + 2; k <= i + 1; k++) if (L[k] !== null) x.push({ longShortRatio: L[k], timestamp: P.t0 + k * M5 }); return x; };
  for (let i = a; i < b; i++) {
    const T = P.t0 + (i + 1) * M5, C = bars.slice(i - 999, i + 1), last = (L, n) => L.slice(i + 1 - n, i + 1), eth = last(P.coins.ETH, 300), cb = last(P.coinbase, 48), us = last(P.usdc, 48), clock = T + 4000;
    put('old', i, old.ownMarks(C, T), old); put('now', i, now.ownMarks(C, T), now); put('old', i, old.ethMarks(C, eth), old); put('now', i, now.ethMarks(C, eth), now);
    put('old', i, { 20: old.advanceMark(coins.map(([, L]) => ({ openPrice: L[i - 288], lastPrice: L[i] }))), 26: old.premiumMark(C, cb, us), 35: old.ownAverage(us, 20) }, old);
    put('now', i, { 20: now.advanceMark(coins.map(([c, L]) => { const [v, q] = sums[c], n = now.MIDLINE.coinHours * 12; return { lastPrice: L[i], volume: v[i + 1] - v[i + 1 - n], quoteVolume: q[i + 1] - q[i + 1 - n] }; })), 26: now.premiumMark(C, cb, us), 35: now.ownAverage(us, now.MIDLINE.usdt, now.MIDLINE.usdtFast) }, now);
    for (const [name, no, L] of [['accounts', 14, P.people], ['traders', 33, P.top]]) { put('old', i, { [no]: oldFeed.SOURCES[name].read(ratio(L, i, 24), { T, now: clock })?.marks[no] ?? null }, old); put('now', i, { [no]: feed.SOURCES[name].read(ratio(L, i, now.MIDLINE[name]), { T, now: clock })?.marks[no] ?? null }, now); }
    const oi = (k) => ({ oi: P.oi[k + 1] ?? NaN, price: bars[k].c }); put('old', i, { 12: old.interestMark(oi(i), oi(i - 1)) }, old); put('now', i, { 12: now.interestMark(Array.from({ length: now.MIDLINE.interest + 1 }, (_, k) => oi(i - now.MIDLINE.interest + k))) }, now);
    const of = (n) => Array.from({ length: n }, (_, k) => opt[P.t0 / M5 + i - n + 1 + k]); if (opt[P.t0 / M5 + i]) { const day = of(D); if (day.filter(Boolean).length > 200) { const s = day.reduce((x, o) => (o ? [x[0] + o[0], x[1] + o[1]] : x), [0, 0]); put('old', i, { 17: old.mark(s[0] / s[1], 1) }, old); put('now', i, { 17: now.putCallMark(of(now.MIDLINE.puts).map((o) => (o ? [o[2], o[3]] : [0, 0]))) }, now); } }
    if (book[i + 1] !== null) { const L = book.slice(i + 2 - now.MIDLINE.book, i + 2).filter((x) => x !== null); put('old', i, { 11: old.mark(book[i + 1], 50) }, old); put('now', i, { 11: L.length < now.MIDLINE.least ? null : now.ownAverage(L, L.length, now.MIDLINE.bookFast) }, now); }
  }
  parentPort.postMessage(out);
} else {
  const all = { old: {}, now: {} }, jobs = Object.values(SPANS).flatMap(([a, b]) => Array.from({ length: 16 }, (_, k) => [a + Math.round(((b - a) * k) / 16), a + Math.round(((b - a) * (k + 1)) / 16)])); let next = 0;
  await Promise.all([1, 2, 3, 4].map(async () => { while (next < jobs.length) { const j = jobs[next++], o = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: j }).on('message', ok).on('error', no)); for (const k of ['old', 'now']) for (const [no, v] of Object.entries(o[k])) (all[k][no] ??= new Int8Array(N).fill(9)).set(v, j[0]); } }));
  fs.writeFileSync(`${HERE}.data/sides.json`, JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).map(([no, v]) => [no, Buffer.from(v.buffer).toString('base64')]))]))));
  const rsi = all.now[3], out = {}; for (const [y, span] of Object.entries(SPANS)) { out[y] = {}; for (const no of Object.keys(all.now).map(Number)) { const s = [Math.max(span[0], SINCE[no] ?? 0), span[1]]; if (s[0] >= s[1]) continue; const f = (v) => (v ? stat(v, s, rsi) : null); out[y][no] = { before: f(all.old[no]), now: f(all.now[no]), rsi: stat(rsi, s, rsi) }; } }
  fs.writeFileSync(`${HERE}data/result.json`, JSON.stringify(out, null, 1)); const w = (s) => (s ? `${String(s.min).padStart(6)} min · same ${s.same} % · ±10 min ${s.hit} % · longest ${s.max} h${s.none > 1 ? ` · no vote ${s.none} %` : ''}` : '–');
  for (const [y, o] of Object.entries(out)) { console.log(y); for (const [no, r] of Object.entries(o)) console.log(String(no).padStart(3), 'before', w(r.before).padEnd(76), 'now', w(r.now), `(RSI ${r.rsi.min}, ${Math.round((100 * r.now.min) / r.rsi.min - 100)} %)`); }
}
