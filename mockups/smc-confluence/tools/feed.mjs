/*
 * node tools/feed.mjs [stretch, default 2] [closes, default 300] : the feed (src/data/smcFeed.js) on real candles, as the app runs it (with the real score, level and liquidity feeds beside it), minute by minute, against a page opened anew at that minute and what each close costs. Run alone when it is
 * the cost that is asked: about half a minute.
 */
import { isDeepStrictEqual } from 'node:util';
import * as D from '../lib/data.mjs';
import { SmcFeed } from '../../../src/data/smcFeed.js'; import { ScoreFeed } from '../../../src/data/scoreFeed.js'; import { LevelFeed } from '../../../src/data/levelFeed.js'; import { LiquidityFeed } from '../../../src/data/liquidityFeed.js';
import { trendlineHistory } from '../../../src/analyzers/trendlines.js'; import { buildContext } from '../../../src/session/context.js';
const seed = +(process.argv[2] ?? 2), N = +(process.argv[3] ?? 300), M1 = 60000, M5 = 300000, M15 = 900000, DAY = 864e5, day0 = Math.floor((D.YEAR.from + (20 + seed * 37.37 % 320) * DAY) / DAY) * DAY;
const all = D.candles(day0 - 75 * DAY, day0 + Math.ceil(N / 288 + 1) * DAY); let now = 0, asked = 0;
const raw = (l) => l.map((b) => [b.t, b.o, b.h, b.l, b.c, b.v, 0, 0, 0, b.bv ?? 0]), ask = async (urls) => { asked++; const u = new URL(urls[0]), eth = u.searchParams.get('symbol') === 'ETHUSDT', ms = eth ? M5 : DAY, list = eth ? all.eth : all.days, n = Math.floor((now - list[0].t) / ms) + 1; return raw(list.slice(Math.max(0, n - u.searchParams.get('limit')), n)); };
function app() { const structures = { state: { M1: {}, M15: {} } }, scores = new ScoreFeed({ structures }), levels = new LevelFeed({ structures }), liquidity = new LiquidityFeed({ structures, now: () => now }), smc = new SmcFeed({ structures, scores, levels, liquidity, now: () => now, ask }); return { structures, scores, levels, liquidity, smc, ctx: null }; }
function tick(A, T, turn = 0) { // the candles of T have come, and the picture is made
  const w = D.windowAt(all, T), T5 = Math.floor(T / M5) * M5, st = A.structures.state; st.M1 = { candles: w.m1, last: w.m1.at(-1).t }; if (st.M15.last !== w.m15.at(-1).t) st.M15 = { candles: w.m15, last: w.m15.at(-1).t };
  if (A.ctx?.openTime !== T5) { const closed = w.m5; A.ctx = { openTime: T5, closed, tl: trendlineHistory(closed), context: buildContext({ openTime: T5, candles: closed }) }; }
  now = T + 4000 + 500 * turn; const c = w.m1.at(-1).c, running = { t: T5, o: c, h: c, l: c, c }; A.scores.value({ now, m5: A.ctx.closed }); A.levels.value({ now, price: c, running, ranges: A.ctx.context.range?.ranges ?? [] }); A.liquidity.value({ live: true, ctx: A.ctx, running }); const a = performance.now(), out = A.smc.value({ live: true, ctx: A.ctx }); return [out, performance.now() - a];
}
const later = () => new Promise((r) => setTimeout(r)), diff = (a, b, p = '') => { if (isDeepStrictEqual(a, b)) return []; if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return [`${p}: ${a} / ${b}`]; return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => diff(a[k], b[k], `${p}.${k}`)); }, strip = (a, T) => a && { ...a, signals: a.signals.filter((g) => g.t > T - 60 * M5) };
const A = app(), t5 = [], t1 = [], tr = [], q = (l, p) => l.sort((a, b) => a - b)[Math.floor(p * (l.length - 1))]?.toFixed(1); let n = 0, bad = 0, sig = 0, noted = 0;
for (let k = 0; k < N * 5; k++) {
  const T = day0 + k * M1, five = T % M5 === 0; let [o, ms] = tick(A, T); let most = ms; for (let i = 0; i < 4 && five && A.smc.last?.T5 !== T; i++) { await later(); [o, ms] = tick(A, T, i + 1); most = Math.max(most, ms); } if (k > 30) (five ? t5 : t1).push(most); // (a close takes a call or two: the longest is told)
  const x = A.smc.explain(); if (x.signal !== 'NO TRADE' && five) sig++;
  if (k % 97 === 0 || (x.signal !== 'NO TRADE' && k % 7 === 0) || (A.smc.last.wake && k % 11 === 0)) { const B = app(); let r = null, m = 0; for (let i = 0; i < 4 && !B.smc.last; i++) { [r, m] = tick(B, T, i); await later(); } tr.push(m); n++; const d = diff(strip(x, T), strip(B.smc.explain(), T)); if (d.length) { bad++; if (bad < 4) console.log(seed, new Date(T).toISOString(), d.slice(0, 5)); } noted += !isDeepStrictEqual(o, r); }
}
console.log(`seed ${seed}: ${n} pages opened anew, ${bad} said something else (${noted} on the picture); ${sig} closes with a signal; ${asked} requests; M5 close ${q(t5, 0.5)} ms (95 % ${q(t5, 0.95)}, most ${q(t5, 1)}), M1 close ${q(t1, 0.5)} (95 % ${q(t1, 0.95)}, most ${q(t1, 1)}), page opened ${q(tr, 0.5)} (95 % ${q(tr, 0.95)}, most ${q(tr, 1)})`);
if (bad) process.exitCode = 1;
