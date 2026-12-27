/*
 * node tools/moments.mjs : real moments of February – May 2026 as the app draws them today (its own engines and feeds) and what the draft said at the last M5 close (lib/) → .data/moments.json.
 * Public addresses, no key; kept in .data/get. Nothing is learnt or measured on them, and no candle after a moment is read.
 */
import fs from 'node:fs';
import { modelsAt } from '../../midline/lib/app.mjs';
import { MoveFeed } from '../../../src/data/moveFeed.js'; import { FootFeed } from '../../../src/data/footFeed.js'; import { AbsorbFeed } from '../../../src/data/absorbFeed.js'; import { TouchFeed } from '../../../src/data/touchFeed.js'; import { BreakFeed } from '../../../src/data/breakFeed.js';
import { LiquidityFeed } from '../../../src/data/liquidityFeed.js'; import { OverheatFeed } from '../../../src/data/overheatFeed.js'; import { PatternScoreFeed } from '../../../src/data/patternScoreFeed.js'; import { SecondStore } from '../../../src/store/secondStore.js';
import { ownMarks, ethMarks, advanceMark, premiumMark, ownAverage, countVotes } from '../../../src/analyzers/midline.js'; import { MOVE } from '../../../src/analyzers/expectedMove.js'; import { closeOdds } from '../../../src/analyzers/closeOdds.js'; import { eventAt, eventsOf } from '../../../src/analyzers/eventClock.js';
import { candles, windowAt, worldOf, ASIDE } from '../lib/data.mjs'; import { MS } from '../lib/smcContext.mjs'; import { smcAt, explain } from '../lib/smcConfluence.mjs'; import { shownOf } from '../../../src/data/smcFeed.js';
const HERE = new URL('../.data/', import.meta.url).pathname, { M1, M5, M15, D1: DAY } = MS, wait = (ms) => new Promise((k) => setTimeout(k, ms)), bar = (k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], bv: +k[9] });
fs.mkdirSync(`${HERE}get`, { recursive: true });
async function j(url) { const f = `${HERE}get/${url.replace(/[^\w.=-]+/g, '_').slice(-180)}.json`; if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f)); for (let i = 0; ; i++) { try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); const x = await r.json(); fs.writeFileSync(f, JSON.stringify(x)); return x; } catch (e) { if (i > 3) throw e; await wait(900 * (i + 1)); } } }
const kl = (s, iv, from, to) => j(`https://data-api.binance.vision/api/v3/klines?symbol=${s}&interval=${iv}&limit=1000&startTime=${from}&endTime=${to - 1}`).then((L) => L.map(bar)), COINS = ['ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'DOT', 'LTC', 'BCH', 'NEAR', 'UNI', 'APT', 'SUI', 'XLM', 'HBAR', 'ATOM', 'FIL'];
/** The Midline's votes, as its own feed counts them (as in mockups/pattern-score/tools/moments.mjs). */
async function votes(C, T) {
  const list = (m, n) => Array.from({ length: n }, (_, i) => m.get(T - (n - i) * M5) ?? null), A = T - 60 * M5, us = new Map((await kl('USDCUSDT', '5m', A, T)).map((b) => [b.t, b.c])), eth = new Map((await kl('ETHUSDT', '5m', T - 300 * M5, T)).map((b) => [b.t, b.c]));
  const cb = new Map((await j(`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=300&start=${new Date(A).toISOString()}&end=${new Date(T - 1).toISOString()}`)).map((k) => [k[0] * 1000, k[4]])), dv = new Map((await j(`https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${A}&end_timestamp=${T - 1}&resolution=60`)).result.data.map((k) => [k[0] - 4 * M1, k[4]]));
  const coins = await Promise.all(COINS.map(async (c) => { const [a] = await kl(`${c}USDT`, '5m', T - M5 - DAY, T - DAY), [b] = await kl(`${c}USDT`, '5m', T - M5, T); return { openPrice: a?.c, lastPrice: b?.c }; }));
  const c = countVotes({ ...ownMarks(C, T), ...ethMarks(C, C.slice(-300).map((b) => eth.get(b.t))), 18: ownAverage(list(dv, 9), 9), 20: advanceMark(coins), 26: premiumMark(C, list(cb, 48), list(us, 48)), 35: ownAverage(list(us, 48), 20) }); return { buy: c.buy, sell: c.sell };
}
export const AT = {
  ten: '2026-03-24T13:11:25', sbuy: '2026-04-06T06:26:20', buy: '2026-05-05T06:11:10', ssell: '2026-02-17T06:31:30', none: '2026-05-15T23:41:20', armed: '2026-05-28T14:31:10', far: '2026-05-29T08:16:30', invalid: '2026-05-29T09:26:15', crowd: '2026-04-01T08:15:25', run: '2026-02-28T16:31:40', watch: '2026-03-26T00:51:20',
};
const times = Object.values(AT).map((s) => Date.parse(`${s}Z`)), all = candles(Math.floor((Math.min(...times) - 45 * DAY) / DAY) * DAY, Math.ceil(Math.max(...times) / DAY) * DAY), out = {};
for (const [id, when] of Object.entries(AT)) {
  const now = Date.parse(`${when}Z`); if (now >= ASIDE) throw new Error('days set aside'); const T = Math.floor(now / M5) * M5, from = Math.floor(T / M15) * M15, w = windowAt(all, T), smc = smcAt(worldOf(w), T);
  const [mins, secs0] = await Promise.all([kl('BTCUSDT', '1m', T, T + 5 * M1), kl('BTCUSDT', '1s', from, from + 1000 * 1000)]), secs = secs0.filter((b) => b.t + 1000 <= now), K = { M1: [...w.m1, ...mins], M5: w.m5, M15: w.m15 };
  const M = modelsAt(K, secs.filter((b) => b.t >= T), now), store = new SecondStore({}, null); for (const b of secs) store.bars.set(b.t, b);
  const done = (L, ms) => { const list = L.filter((b) => b.t + ms <= now).slice(-999); return { candles: list, last: list.at(-1).t }; }, structures = { state: { M1: done(K.M1, M1), M15: done(K.M15, M15) } }, clock = { structures, now: () => now }, running = M.wide.chart.candles.at(-1), level = M.wide.level, ctx = { closed: w.m5, openTime: T };
  const move = new MoveFeed().value({ live: true, ctx, running }), bf = new BreakFeed(clock); let breaks = null; for (let i = 0; i < 20; i++) breaks = bf.value({ live: true, ctx });
  const feed = new FootFeed({ seconds: store, now: () => now }), foot = feed.value({ live: true, openTime: T }), left = (T + M5 - now) / 1000, vote = await votes(w.m5, T).catch((e) => { console.error(id, 'votes', e.message); return { buy: null, sell: null }; });
  const more = { midline: vote, move, foot, whale: feed.whales(foot), absorb: new AbsorbFeed(clock).value({ live: true, level }), touch: new TouchFeed({ structures, seconds: store, now: () => now }).value({ live: true, level, move }), breaks, event: eventAt(now, eventsOf(now)) ?? null,
    odds: closeOdds({ open: running.o, price: running.c, left, size: move.near / MOVE.near / move.p }), liquidity: new LiquidityFeed(clock).value({ live: true, ctx, running }), heat: new OverheatFeed(clock).value({ live: true }), patternScore: new PatternScoreFeed({ structures }).value({ live: true, ctx }) };
  for (const k of ['wide', 'board']) Object.assign(M[k], more, { smcSignal: shownOf(smc) }); out[id] = { id, at: new Date(now).toISOString(), left, price: running.c, smc, parts: explain(smc).map(({ id: n, name, group, state, why, part }) => ({ id: n, name, group, state, why, part })), wide: M.wide, board: M.board };
  console.log(id.padEnd(7), out[id].at.slice(0, 19), smc.stage.padEnd(8), (smc.full ? '10/10 ' : '') + smc.signal, `${smc.passed}/10`, smc.layers.map((l) => ({ PASS: '#', PART: '+', FAIL: '-', UNKNOWN: '?' })[l.state]).join(''), `▲${smc.bull} ▼${smc.bear}`, `${smc.matched}/${smc.total}`, smc.waits ?? '', smc.poi ? `${smc.poi.tf} ${smc.poi.kind} ${smc.poi.state} ${smc.poi.lo}–${smc.poi.hi}` : '', smc.invalid ?? '', smc.target ?? '', '| dip', Boolean(M.wide.dip), 'five', Boolean(M.wide.five), 'pattern', Boolean(M.wide.patterns), 'heat', Boolean(more.heat), 'whale', Boolean(more.whale), 'event', more.event?.name ?? '-', 'vote', vote.buy, vote.sell);
}
fs.writeFileSync(`${HERE}moments.json`, JSON.stringify(out));
