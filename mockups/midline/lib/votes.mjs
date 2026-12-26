/*
 * The 36 indicators, each with its Middle Level: a draft for the mockups (Node only; the app does not use it), so that the numbers on the cards are real ones.
 * One rule: over the Middle Level BUY (+1), under it SELL (−1); exactly on it, or no data: no vote (0 / null). Every vote is one, none weighs more.
 * Only M5 candles that are closed at T are read; a daily or weekly number is the last one known at T.
 */
import fs from 'node:fs';
import { rsiSeries } from '../../../src/analyzers/rsi.js'; import { atrSeries } from '../../../src/analyzers/range.js'; import { volumeProfile, niceStep } from '../../../src/analyzers/levels.js';
const DATA = new URL('../.data/', import.meta.url).pathname, read = (n) => JSON.parse(fs.readFileSync(`${DATA}${n}.json`, 'utf8'));
export const M5 = 3e5, DAY = 864e5, KEPT = 1000;
const bar = ([t, o, h, l, c, v, bv]) => ({ t, o, h, l, c, v, bv }), mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
export const ema = (a, n) => { let e = a[0]; return a.map((x) => (e += (2 / (n + 1)) * (x - e))); };

/** What the app has: name, the value's own Middle Level and the value, all from the closed M5 candles C (the newest last). */
const OWN = {
  1: (C) => [C.at(-1).c, ema(C.map((b) => b.c), 50).at(-1)],
  2: (C) => { // Wilder's +DI and −DI of 14
    let tr = 0, up = 0, dn = 0; for (let i = 1; i < C.length; i++) { const a = C[i - 1], b = C[i], u = b.h - a.h, d = a.l - b.l; tr += Math.max(b.h, a.c) - Math.min(b.l, a.c) - tr / 14; up += (u > d && u > 0 ? u : 0) - up / 14; dn += (d > u && d > 0 ? d : 0) - dn / 14; }
    return [(100 * (up - dn)) / tr, 0]; },
  3: (C) => [rsiSeries(C.map((b) => b.c), 14).values.at(-1), 50],
  4: (C) => { // Supertrend 10, 3
    const A = atrSeries(C, 10); let up = -Infinity, dn = Infinity, side = 1;
    for (let i = 1; i < C.length; i++) { const m = (C[i].h + C[i].l) / 2, a = A[i]; if (!Number.isFinite(a)) continue; const u = m - 3 * a, d = m + 3 * a, p = C[i - 1].c; up = p > up ? Math.max(up, u) : u; dn = p < dn ? Math.min(dn, d) : d; side = side > 0 ? (C[i].c < up ? -1 : 1) : (C[i].c > dn ? 1 : -1); }
    return [C.at(-1).c, side > 0 ? up : dn]; },
  5: (C) => { const L = C.slice(-20), all = L.reduce((s, b) => s + b.v, 0); return [(100 * L.reduce((s, b) => s + (b.c > b.o ? b.v : b.c === b.o ? b.v / 2 : 0), 0)) / all, 50]; },
  6: (C, T) => [today(C, T).reduce((s, b) => s + 2 * b.bv - b.v, 0), 0],
  7: (C) => { const L = C.slice(-288), a = atrSeries(C, 14).at(-1); return [C.at(-1).c, volumeProfile(L, niceStep(0.5 * a)).poc]; },
  8: (C, T) => { const L = today(C, T), v = L.reduce((s, b) => s + b.v, 0); return [C.at(-1).c, L.reduce((s, b) => s + ((b.h + b.l + b.c) / 3) * b.v, 0) / v]; },
  9: (C, T) => { const d = dayOf(T), L = C.filter((b) => b.t >= d - DAY && b.t < d); return L.length === 288 ? [C.at(-1).c, (Math.max(...L.map((b) => b.h)) + Math.min(...L.map((b) => b.l)) + L.at(-1).c) / 3] : null; },
  10: (C) => { // the last leg: it turns after 3 ATRs
    const A = atrSeries(C, 14); let dir = 1, hi = C[0].h, lo = C[0].l; for (let i = 1; i < C.length; i++) { const a = 3 * (A[i] || 0), b = C[i]; if (dir > 0) { if (b.h > hi) hi = b.h; if (a && hi - b.l > a) { dir = -1; lo = b.l; } } else { if (b.l < lo) lo = b.l; if (a && b.h - lo > a) { dir = 1; hi = b.h; } } }
    return [C.at(-1).c, (hi + lo) / 2]; },
  23: (C) => { const h = Math.floor(C.at(-1).t / 36e5) % 24, L = C.slice(0, -12).filter((b) => Math.floor(b.t / 36e5) % 24 === h); return L.length >= 24 ? [1e4 * mean(L.map((b) => b.c / b.o - 1)), 0] : null; },
};
const dayOf = (T) => Math.floor((T - 1) / DAY) * DAY, today = (C, T) => C.filter((b) => b.t >= dayOf(T));
/** The names, in the owner's order. up −1: a bigger number is the sellers' (it is turned over before it votes). */
export const LIST = [null, 'EMA', 'ADX', 'RSI', 'ATR', 'Volume', 'CVD', 'Volume Profile', 'VWAP', 'Pivot Points', 'ZigZag', 'DOM', 'Open Interest', 'COT', 'Short Interest', 'Funding Rate', 'Liquidation Heatmap', 'Put/Call Ratio', 'VIX (DVOL)', 'GEX', 'A/D Line', 'RS Line', 'Correlation', 'Seasonality', 'IV Skew', 'DIX', 'ETF Flows', 'AAII (Fear & Greed)', 'Yield Curve', 'High Yield Spread', 'Exchange Netflow', 'MVRV Z-Score', 'P/E', 'Insider Ratio', 'Economic Surprise', 'Global Liquidity', 'Active Addresses'];
export const INVERSE = new Set([17, 18, 29, 30]);

export function load() {
  const C = read('btc-M5').map(bar), E = read('eth-M5').map(bar), coins = Object.values(read('coins')).map((l) => new Map(l)), at = new Map(C.map((b, i) => [b.t, i])), ethAt = new Map(E.map((b, i) => [b.t, i]));
  const day = (s) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`), chain = read('chain').map((x) => ({ t: day(x.time), act: +x.AdrActCnt, mv: +x.CapMVRVCur, flow: x.FlowInExNtv - x.FlowOutExNtv }));
  const st = new Map(); for (const x of read('stable')) st.set(day(x.time), (st.get(day(x.time)) ?? 0) + +x.SplyCur); const stable = [...st].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v }));
  const fng = read('fng').map((x) => ({ t: x.timestamp * 1000, v: +x.value })).reverse(), cot = read('cot').map((x) => ({ t: day(x.report_date_as_yyyy_mm_dd) + 3 * DAY, v: x.lev_money_positions_long - x.lev_money_positions_short })).reverse();
  const live = read('live'), etf = JSON.parse(live['ETF flows']).filter((x) => x.gecko_id === 'bitcoin').map((x) => ({ t: day(x.day) + DAY, v: x.total_flow_usd })), dv = read('dvol').map(([t, , , , c]) => ({ t: t + DAY / 2, v: c }));
  const S = JSON.parse(live['10Y and 2Y']).series.docs, [y10, y2] = ['10', '02'].map((k) => { const d = S.find((s) => s.series_code.includes(`Y${k}`)); return new Map(d.period.map((p, i) => [p, d.value[i]])); }), curve = [...y10].filter(([p, v]) => typeof v === 'number' && typeof y2.get(p) === 'number').map(([p, v]) => ({ t: day(p) + DAY, v: v - y2.get(p) }));
  return { C, E, coins, at, ethAt, chain, stable, fng, cot, etf, dv, curve, live, NOW: read('now') };
}
const known = (list, T) => { let n = list.length; while (n && list[n - 1].t > T) n--; return list.slice(0, n); };

/** What comes from outside and has a history. chain numbers of a day are there the day after. */
export const OUTSIDE = {
  13: (D, T) => { const L = known(D.cot, T).slice(-13).map((x) => x.v); return [L.at(-1), mean(L)]; }, // (0 or a year's mean: one side all year)
  18: (D, T) => { const L = known(D.dv, T).slice(-61).map((x) => x.v); return [L.at(-1), mean(L)]; },
  20: (D, T) => { const L = D.coins.map((m) => [m.get(T - M5), m.get(T - M5 - DAY)]).filter((x) => x[0] && x[1]); return L.length >= 15 ? [(100 * L.filter(([a, b]) => a > b).length) / L.length, 50] : null; },
  21: (D, T) => { const i = D.at.get(T - M5), j = D.ethAt.get(T - M5); if (i < 300 || j < 300) return null; const r = Array.from({ length: 300 }, (_, k) => D.C[i - 299 + k].c / D.E[j - 299 + k].c); return [r.at(-1), ema(r, 50).at(-1)]; },
  22: (D, T) => { const i = D.at.get(T - M5), j = D.ethAt.get(T - M5); if (i < 60 || j < 60) return null; const b = [], e = []; for (let k = 49; k >= 0; k--) { b.push(Math.log(D.C[i - k].c / D.C[i - k - 1].c)); e.push(Math.log(D.E[j - k].c / D.E[j - k - 1].c)); } const mb = mean(b), me = mean(e); let s = 0, x = 0, y = 0; for (let k = 0; k < 50; k++) { s += (b[k] - mb) * (e[k] - me); x += (b[k] - mb) ** 2; y += (e[k] - me) ** 2; } return [(s / Math.sqrt(x * y)) * Math.sign(D.E[j].c - D.E[j - 50].c), 0]; },
  26: (D, T) => [known(D.etf, T).at(-1).v / 1e6, 0],
  27: (D, T) => [known(D.fng, T).at(-1).v, 50],
  28: (D, T) => { const L = known(D.curve, T).slice(-252).map((x) => x.v); return [L.at(-1), mean(L)]; }, // (0: one side all year)
  30: (D, T) => [known(D.chain, T - DAY).at(-1).flow, 0],
  31: (D, T) => { const L = known(D.chain, T - DAY).slice(-365).map((x) => x.mv); return [L.at(-1), mean(L)]; }, // (Z 0 is MVRV 1: over it 87 % of 15 years)
  35: (D, T) => { const L = known(D.stable, T - DAY).slice(-90).map((x) => x.v); return [L.at(-1) / 1e9, mean(L) / 1e9]; },
  36: (D, T) => { const L = known(D.chain, T - DAY).slice(-30).map((x) => x.act); return [L.at(-1), mean(L)]; },
};

/** What is only known now: nobody gives its past away free. before: { oi, price } a few minutes earlier. */
export function snapshot(D, before = null) {
  const J = (n) => (D.live[n] ? JSON.parse(D.live[n]) : null), out = {}, book = J('Order book');
  if (book) { const mid = (+book.bids[0][0] + +book.asks[0][0]) / 2, near = (l) => l.reduce((s, [p, q]) => s + (Math.abs(p / mid - 1) <= 0.005 ? +q : 0), 0), b = near(book.bids), a = near(book.asks); out[11] = [(100 * b) / (a + b), 50]; }
  const P = J('BTC perpetual')?.result[0]; if (P) { out[15] = [100 * P.funding_8h, 0]; if (before) out[12] = [(P.open_interest - before.oi) * Math.sign(P.last - before.price), 0]; }
  const L = J('Liquidations')?.data.flatMap((x) => x.details).filter((x) => +x.ts > D.NOW - DAY); if (L?.length) { const s = L.reduce((q, x) => q + (x.posSide === 'short' ? +x.sz : 0), 0), all = L.reduce((q, x) => q + +x.sz, 0); out[16] = [(100 * s) / all, 50]; }
  const O = J('Options')?.result; if (O) {
    const o = O.map((x) => { const [, d, k, r] = x.instrument_name.split('-'); return { T: (Date.parse(`${d.replace(/^(\d+)([A-Z]{3})(\d\d)$/, '$1 $2 20$3')} 08:00 UTC`) - D.NOW) / (365 * DAY), K: +k, put: r === 'P', oi: x.open_interest, vol: x.volume, iv: x.mark_iv / 100, F: x.underlying_price }; }).filter((x) => x.T > 0 && x.iv > 0);
    const sum = (f, w) => o.filter(f).reduce((s, x) => s + x[w], 0); out[17] = [sum((x) => x.put, 'vol') / sum((x) => !x.put, 'vol'), 1]; out.pcrOpen = sum((x) => x.put, 'oi') / sum((x) => !x.put, 'oi'); // (the day's trades; by open interest it stays under 1)
    const F = o[0].F, d1 = (S, x) => (Math.log(S / x.K) + (x.iv * x.iv * x.T) / 2) / (x.iv * Math.sqrt(x.T)), gex = (S) => o.reduce((s, x) => s + (x.put ? -1 : 1) * x.oi * (Math.exp(-(d1(S, x) ** 2) / 2) / (S * x.iv * Math.sqrt(x.T))) * S * S, 0);
    let flip = null; for (let S = 0.7 * F; S < 1.3 * F; S += 0.0025 * F) if (gex(S) <= 0 && gex(S + 0.0025 * F) > 0 && (flip === null || Math.abs(S - F) < Math.abs(flip - F))) flip = S; out[19] = flip ? [F, flip] : [gex(F), 0];
    const N = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), q = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - q : q; };
    const exp = [...new Set(o.map((x) => x.T))].sort((a, b) => Math.abs(a - 30 / 365) - Math.abs(b - 30 / 365))[0], leg = o.filter((x) => x.T === exp), near = (put) => leg.filter((x) => x.put === put).sort((a, b) => Math.abs(N(d1(a.F, a)) - (put ? 0.75 : 0.25)) - Math.abs(N(d1(b.F, b)) - (put ? 0.75 : 0.25)))[0]; out[24] = [100 * (near(false).iv - near(true).iv), 0];
  }
  return out;
}

const side = (n, x) => (!x || !x.every(Number.isFinite) ? null : Math.sign(x[0] - x[1]) * (INVERSE.has(n) ? -1 : 1));
/** Every vote at T: { n: { value, mid, side } }; side null: not known. extra: snapshot()'s, at the newest T only; only: these numbers alone. */
export function votesAt(D, T, { extra = null, only = null } = {}) {
  const i = D.at.get(T - M5); if (i == null || i < KEPT - 1) return null; const C = D.C.slice(i - KEPT + 1, i + 1), out = {};
  for (let n = 1; n <= 36; n++) { const x = only && !only.includes(n) ? null : OWN[n]?.(C, T) ?? OUTSIDE[n]?.(D, T) ?? extra?.[n] ?? null; out[n] = { value: x?.[0] ?? null, mid: x?.[1] ?? null, side: side(n, x) }; }
  return out;
}
export const FREE = Object.keys(OWN).map(Number);
/** The two cards: how many say BUY, how many SELL, how many are known. */
export const count = (V) => { const s = Object.values(V).map((x) => x.side); return { buy: s.filter((x) => x === 1).length, sell: s.filter((x) => x === -1).length, known: s.filter((x) => x === 1 || x === -1).length, of: 36 }; };
