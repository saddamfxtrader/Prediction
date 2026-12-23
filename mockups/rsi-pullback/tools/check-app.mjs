/*
 * The app's own engine (src/analyzers/rsi.js, src/data/rsiFeed.js) run as the page runs it, candle after candle, on real stretches: at every M5 close the feed gets
 * the newest 999 finished candles; at a quarter hour it is first asked with the M15 candle still missing, then with it; then in every minute of the running candle.
 *   node check-app.mjs [work|sealed] [stretches] [closes in each] [part/of] [from date]        npm-free, about a minute per 800 closes
 *  1 the entries it confirms are exactly those of the research table (lib/lab.js on the whole run)
 *  2 no repaint: what a close was said to be never changes in any later reading of it (the last 300 closes compared at every close, the quarter hours included)
 *  3 reload: a feed made new at that moment, with another first candle, says the same picture
 *  4 nothing is confirmed while the M15 candle is missing
 *  5 how the running candle's announcements end
 */
import { load, objects, placeOf, MS } from '../lib/candles.js';
import { view, table } from '../lib/lab.js';
import { signals } from '../lib/rule.js';
import { WINNER } from '../lib/winner.js';
import { rsiHistory } from '../../../src/analyzers/rsi.js';
import { RsiFeed } from '../../../src/data/rsiFeed.js';

const [set = 'work', many = '2', length = '300', slice = '0/1', since = null] = process.argv.slice(2), [part, of] = slice.split('/').map(Number), m1 = load('M1', set), m5 = load('M5', set), m15 = load('M15', set);
const T = table([view(set, 1), view(set, -1)], { deep: WINNER.deep, long: WINNER.long }), want = new Map(signals(T, WINNER).map((i) => [T.t[i], T.d[i]])), nan = new Set(); for (let i = 0; i < T.n; i++) if (Number.isNaN(T.win[i])) nan.add(T.t[i]);
let seed = 4242 + 97 * part + of; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const dueOf = (t) => Math.floor((t + MS.M5) / MS.M15) * MS.M15 - MS.M15, feedOf = (list) => new RsiFeed({ structures: { state: { M15: { candles: list } } } });
const n = { closes: 0, quarters: 0, entries: 0, wrongEntries: 0, repaint: 0, reload: 0, early: 0, gaps: 0, announced: 0, cameTrue: 0, unannounced: 0, compared: 0 }; let ms = [];
for (let q = 0; q < +many; q++) {
  const a = since ? placeOf(m5.t, Date.parse(`${since}T00:00Z`)) + q * +length + part * +many * +length : 6000 + Math.floor(rnd() * (m5.n - 7000 - +length));
  const said = new Map(); let feed = null, state = null;
  for (let e = a; e < a + +length; e++) {
    const close = m5.t[e] + MS.M5; if (m5.t[e + 1] !== close || m5.t[e] - m5.t[e - 998] !== 998 * MS.M5) { n.gaps++; continue; }
    const j = placeOf(m15.t, dueOf(m5.t[e]) + 1) - 1, list = objects(m15, j - 998, j + 1), history = rsiHistory(objects(m5, e - 998, e + 1), MS.M5); if (list.at(-1).t !== dueOf(m5.t[e])) { n.gaps++; continue; }
    const mins = objects(m1, placeOf(m1.t, close), placeOf(m1.t, close + MS.M5)), run = (k) => { const L = mins.slice(0, k); return { t: close, o: L[0].o, h: Math.max(...L.map((x) => x.h)), l: Math.min(...L.map((x) => x.l)), c: L.at(-1).c }; };
    feed ??= feedOf(list); n.closes++;
    if (close % MS.M15 === 0) { // M15's candle comes a moment later
      n.quarters++; feed.structures.state.M15.candles = list.slice(0, -1); const v = feed.value({ now: close + 700, m5: { history, running: run(1) } }), before = feed.last.judged;
      if (before.waiting !== 1 || (v?.state === 'entry' && !v.dev && v.ago === 0 && before.rows.at(-2).state !== 'entry')) n.early++;
    }
    feed.structures.state.M15.candles = list; const v = feed.value({ now: close + 2500, m5: { history, running: run(1) } }), P = feed.last.judged;
    for (const r of P.rows.slice(-300)) { const s = `${r.state} ${r.dir}`; n.compared++; if (said.has(r.t)) { if (said.get(r.t) !== s) n.repaint++; } else said.set(r.t, s); }
    const now = P.rows.at(-1), g = now.state === 'entry' ? now.dir : 0; if (g) n.entries++; if (!nan.has(now.t) && g !== (want.get(now.t) ?? 0)) { n.wrongEntries++; console.log('differs', new Date(now.t).toISOString(), g, want.get(now.t)); }
    if (state !== null) { if (state && g) n.cameTrue++; else if (g) n.unannounced++; } // what the minute before this close said
    if (e % 7 === 0) { const cut = 1 + Math.floor(rnd() * 150), w = feedOf(list.slice(cut)).value({ now: close + 2500, m5: { history: rsiHistory(objects(m5, e - 998 + cut, e + 1), MS.M5), running: run(1) } }); if (JSON.stringify(w) !== JSON.stringify(v)) n.reload++; }
    for (let k = 1; k <= 4; k++) { const t0 = performance.now(), x = feed.value({ now: close + k * 60_000 - 500, m5: { history, running: run(k) } }); ms.push(performance.now() - t0); if (k === 4) { state = Boolean(x?.dev && x.state === 'entry'); if (state) n.announced++; } }
  }
}
ms.sort((x, y) => x - y); console.log(JSON.stringify({ part: slice, ...n, halfSecondMs: +ms[ms.length >> 1].toFixed(2), most: +ms.at(-1).toFixed(1) }));
if (n.wrongEntries || n.repaint || n.reload || n.early) process.exitCode = 1;
