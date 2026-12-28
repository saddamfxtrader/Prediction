import { rsiSeries } from './rsi.js';
import { atrSeries } from './range.js';
import { volumeProfile, niceStep } from './levels.js';

/*
 * The Midline engine: the owner's 36 indicators, one rule. Each has its own Middle Level, as RSI has 50: over it the buyers are the stronger ones (BUY), under it the
 * sellers (SELL). Every vote is one vote, none weighs more; what comes out is only how many say BUY and how many say SELL.
 *  - RSI 14 is the measure of the others' speed: it stays about 42 minutes on one side of its 50. Every other setting here was picked so that its indicator stays about as
 *    long on one side of its own Middle Level, and of those that do, the one that is on RSI's side most often. On 2025, checked on 1 January to 13 July 2026
 *    (mockups/midline-speed/README.md, with what could not be had). Never on what the price did afterwards. Change a setting and that has to be measured again.
 *  - Each still measures its own thing. Nothing was turned over and no price put in to make it look like RSI: some keep its pace and not its moment.
 *  - Exactly on the Middle Level, or no data: no vote, on neither card. Nothing is ever guessed.
 *  - Of the BTC candles only M5's finished ones are read.
 *  - Ten of the 36 are not counted. Four have no free source (NO_SOURCE). Six come once a day or a week and stay on one side for days or months whatever M5 does
 *    (TOO_SLOW): their votes only leaned on one card, and a number that comes once a day cannot be cut smaller than a day. So 26 can vote (VOTERS).
 *  - What has no middle of its own near the market is held against its own average (DVOL, funding, the skew, Binance's two long / short ratios, Coinbase's premium for the
 *    ETF flows, the demand for USDT for the liquidity, the dealers' gamma, the order book). They say where it is going now, not where it stands. What jumps from candle to candle
 *    (funding, premium, USDT, the book) is a short average against the long one.
 *  - INVERSE: a bigger number is the sellers' there; it is turned over, so the one rule holds for all.
 *  - An indicator without a side of its own (ADX, ATR, Volume, Open Interest, Correlation) is measured together with the price's.
 *    How the Middle Levels were found: mockups/midline/README.md, and how many of the votes are opinions of their own: mockups/true-votes/README.md.
 * A mark is [value, Middle Level] or null (not known). Pure functions: the data comes from src/data/midlineFeed.js, the two cards are src/ui/midlineDraw.js.
 * How many indicators stand on a side now is not a chance to win, and was never tested as one.
 */
const M5 = 300_000, M1 = 60_000, DAY = 86_400_000;

/** Every setting, in M5 candles where nothing else is said. */
export const MIDLINE = Object.freeze({
  rsi: 14, ema: 27, // (the average over 27 candles is crossed at the very close at which RSI 14 crosses 50: the same numbers, written otherwise)
  dmi: 8, superLen: 10, superAtr: 1.1, volume: 14, cvd: 9, vwap: 26, zigzagLen: 14, zigzagAtr: 2.6,
  profile: 48, profileStep: 1, // (its bins in ATR)
  pivot: 24, pivotBack: 6, // (the two hours that ended half an hour ago)
  sameTime: 16, sameDays: 3, // (the coming 80 minutes, on the three days before)
  near: 0.01, book: 18, bookFast: 3, coins: 15, coinHours: 2, ratio: 300, ratioEma: 30, corr: 50, corrEma: 27, interest: 10, liqMs: 25 * M1, puts: 8,
  gamma: 27, gammaFrom: 150, delta: 0.25, skewMs: 30 * DAY, skew: 16, skewFast: 1,
  least: 6, // (of the order book's and the skew's own numbers, which have no past to be asked for: fewer than half an hour of them say nothing)
  dvol: 16, funding: 24, fundingFast: 2, usdt: 14, usdtFast: 3, premium: 48, premiumFast: 6, premiumLeast: 40, accounts: 8, traders: 12,
});

/** The 36, in the owner's order. A substitute's own name is in brackets. Those of NO_SOURCE have no free source a web page may read, those of TOO_SLOW change their side after days or months: they never vote. */
export const LIST = Object.freeze([null, 'EMA', 'ADX', 'RSI', 'ATR', 'Volume', 'CVD', 'Volume Profile', 'VWAP', 'Pivot Points', 'ZigZag', 'Depth of Market', 'Open Interest',
  'Commitment of Traders', 'Short Interest (Long/Short Ratio)', 'Funding Rate', 'Liquidations', 'Put/Call Ratio', 'Volatility Index (DVOL)', 'Gamma Exposure', 'Advance/Decline',
  'Relative Strength', 'Correlation', 'Seasonality', 'IV Skew', 'Dark Pool Index', 'ETF Flows (Coinbase Premium)', 'Sentiment (Fear & Greed)', 'Yield Curve', 'High Yield Spread', 'Exchange Netflow',
  'MVRV', 'Price/Earnings', 'Insider Ratio (Top Traders)', 'Economic Surprise', 'Global Liquidity (USDT Demand)', 'Active Addresses']);
export const HOW_MANY = LIST.length - 1;
export const INVERSE = Object.freeze([17, 18, 35]);
export const NO_SOURCE = Object.freeze([25, 29, 32, 34]), TOO_SLOW = Object.freeze([13, 27, 28, 30, 31, 36]);
/** How many can vote at all. */
export const VOTERS = HOW_MANY - NO_SOURCE.length - TOO_SLOW.length;

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const emaLast = (a, n) => { let e = a[0]; for (const x of a) e += (2 / (n + 1)) * (x - e); return e; };
/** [value, Middle Level] when both are numbers, else null. */
export const mark = (value, middle) => (Number.isFinite(value) && Number.isFinite(middle) ? [value, middle] : null);

/** The vote of indicator no: +1 BUY, −1 SELL, 0 exactly on the Middle Level, null not known or not counted. */
export function voteOf(no, m) {
  if (NO_SOURCE.includes(no) || TOO_SLOW.includes(no) || !m || !m.every(Number.isFinite)) return null;
  const side = Math.sign(m[0] - m[1]);
  return side && INVERSE.includes(no) ? -side : side;
}

/** How many say BUY and how many SELL, of marks { no: mark }. */
export function countVotes(marks) {
  let buy = 0, sell = 0;
  for (let no = 1; no <= HOW_MANY; no++) { const v = voteOf(no, marks[no]); if (v > 0) buy++; else if (v < 0) sell++; }
  return { buy, sell };
}

/** Wilder's +DI less −DI. */
function dmi(C, n) {
  let tr = 0, up = 0, down = 0;
  for (let i = 1; i < C.length; i++) {
    const a = C[i - 1], b = C[i], u = b.h - a.h, d = a.l - b.l;
    tr += Math.max(b.h, a.c) - Math.min(b.l, a.c) - tr / n;
    up += (u > d && u > 0 ? u : 0) - up / n;
    down += (d > u && d > 0 ? d : 0) - down / n;
  }
  return (100 * (up - down)) / tr;
}

/** The ATR's trailing line (Supertrend): under the price while it rises, over it while it falls. */
function trailing(C, len, times) {
  const A = atrSeries(C, len);
  let up = -Infinity, down = Infinity, side = 1;
  for (let i = 1; i < C.length; i++) {
    if (!Number.isFinite(A[i])) continue;
    const m = (C[i].h + C[i].l) / 2, u = m - times * A[i], d = m + times * A[i], before = C[i - 1].c;
    up = before > up ? Math.max(up, u) : u;
    down = before < down ? Math.min(down, d) : d;
    side = side > 0 ? (C[i].c < up ? -1 : 1) : (C[i].c > down ? 1 : -1);
  }
  return side > 0 ? up : down;
}

/** The middle of the ZigZag's last leg (its high and its low; it turns after `times` ATRs). */
function zigzagMiddle(C, len, times) {
  const A = atrSeries(C, len);
  let dir = 1, hi = C[0].h, lo = C[0].l;
  for (let i = 1; i < C.length; i++) {
    const b = C[i], turn = times * (A[i] || 0);
    if (dir > 0) { hi = Math.max(hi, b.h); if (turn && hi - b.l > turn) { dir = -1; lo = b.l; } } else { lo = Math.min(lo, b.l); if (turn && b.h - lo > turn) { dir = 1; hi = b.h; } }
  }
  return (hi + lo) / 2;
}

/** The eleven of the app's own candles. C: M5's finished candles ({ t, o, h, l, c, v, bv }) that end at T, the oldest first. → { no: mark }. */
export function ownMarks(C, T) {
  const last = C?.at(-1), S = MIDLINE;
  if (!last || last.t !== T - M5 || C.length < 300) return {};
  const c = last.c, closes = C.map((b) => b.c), sum = (list, f) => list.reduce((s, b) => s + f(b), 0), lately = C.slice(-S.vwap), before = C.slice(-S.pivot - S.pivotBack, -S.pivotBack);
  const profile = volumeProfile(C.slice(-S.profile), niceStep(S.profileStep * atrSeries(C).at(-1)));
  const same = C.filter((b) => { const into = (b.t - T) % DAY + DAY; return T - b.t <= S.sameDays * DAY && into % DAY < S.sameTime * M5; });
  let rose = 0, all = 0, bought = 0; // (the volume's averages are Wilder's, as RSI's)
  for (const b of C) { rose += ((b.c > b.o ? b.v : b.c === b.o ? b.v / 2 : 0) - rose) / S.volume; all += (b.v - all) / S.volume; }
  const cvd = C.map((b) => (bought += 2 * b.bv - b.v));
  return {
    1: mark(c, emaLast(closes, S.ema)),
    2: mark(dmi(C, S.dmi), 0),
    3: mark(rsiSeries(closes, S.rsi).values.at(-1), 50),
    4: mark(c, trailing(C, S.superLen, S.superAtr)),
    5: mark((100 * rose) / all, 50), // (the rising candles' share)
    6: mark(cvd.at(-1), emaLast(cvd, S.cvd)),
    7: mark(c, profile?.poc),
    8: mark(c, sum(lately, (b) => ((b.h + b.l + b.c) / 3) * b.v) / sum(lately, (b) => b.v)),
    9: mark(c, (Math.max(...before.map((b) => b.h)) + Math.min(...before.map((b) => b.l)) + before.at(-1).c) / 3),
    10: mark(c, zigzagMiddle(C, S.zigzagLen, S.zigzagAtr)),
    23: same.length === S.sameDays * S.sameTime ? mark(1e4 * mean(same.map((b) => b.c / b.o - 1)), 0) : null,
  };
}

/** The bids' share (%) of the order book near the price: as far as both sides reach, at the most `near` of the price; null: no book. book: { bids, asks: [[price, quantity], …] }, the best first. */
export function bookShare({ bids, asks } = {}) {
  if (!bids?.length || !asks?.length) return null;
  const middle = (+bids[0][0] + +asks[0][0]) / 2, reach = Math.min(MIDLINE.near * middle, middle - bids.at(-1)[0], asks.at(-1)[0] - middle);
  const sum = (list) => list.reduce((s, [p, q]) => s + (Math.abs(p - middle) <= reach ? +q : 0), 0), b = sum(bids), a = sum(asks);
  return a + b > 0 ? (100 * b) / (a + b) : null;
}

/** The share (%) of coins that stand over their own average price (VWAP) of the last hours. list: [{ lastPrice, volume, quoteVolume }, …] of those hours. */
export function advanceMark(list) {
  const known = (list ?? []).filter((x) => +x.lastPrice > 0 && +x.volume > 0 && +x.quoteVolume > 0);
  return known.length >= MIDLINE.coins ? mark((100 * known.filter((x) => +x.lastPrice > +x.quoteVolume / +x.volume).length) / known.length, 50) : null;
}

/** BTC against ETH: 21 the ratio and its own average, 22 how alike they moved times ETH's side of its own average. C as ownMarks', eth: its closes of the same candles, the newest last. */
export function ethMarks(C, eth) {
  const S = MIDLINE, n = S.ratio;
  if (!(C?.length >= n) || !(eth?.length >= n) || C.at(-1).t - C.at(-n).t !== (n - 1) * M5) return {};
  const b = C.slice(-n).map((x) => x.c), e = eth.slice(-n), ratio = b.map((x, i) => x / e[i]);
  const steps = (a) => a.slice(-S.corr).map((x, i) => Math.log(x / a[n - S.corr + i - 1])), x = steps(b), y = steps(e), mx = mean(x), my = mean(y);
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < S.corr; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
  return { 21: mark(ratio.at(-1), emaLast(ratio, S.ratioEma)), 22: mark((xy / Math.sqrt(xx * yy)) * Math.sign(e.at(-1) - emaLast(e, S.corrEma)), 0) };
}

/** Where the price went while new positions were opened: what the open interest grew by from one close to the next, over it when the price rose, under it when it fell. Positions
 * that are closed say nothing new. list: [{ oi, price }, …] of the last closes, the newest last; null: no two of them. */
export function interestMark(list) {
  const L = (list ?? []).filter((x) => Number.isFinite(x?.oi) && Number.isFinite(x?.price));
  if (L.length < 2 || L.at(-1) !== list.at(-1)) return null;
  return mark(L.slice(1).reduce((s, x, i) => s + Math.max(0, x.oi - L[i].oi) * Math.sign(x.price - L[i].price), 0), 0);
}

/** The shorts' share (%) of what was liquidated: over 50 the sellers were hurt more. list: [{ posSide, sz, ts }, …]: the newest hundred; none in the last minutes (liqMs): null. */
export function liquidationMark(list, now) {
  let short = 0, all = 0;
  for (const x of list ?? []) if (+x.ts > now - MIDLINE.liqMs && +x.ts <= now && +x.sz > 0 && (x.posSide === 'short' || x.posSide === 'long')) { all += +x.sz; if (x.posSide === 'short') short += +x.sz; }
  return mark((100 * short) / all, 50);
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], YEAR = 365 * DAY;
/** Deribit's BTC-29JAN27-36000-P: { end (8:00 UTC of that day), strike, put }, or null. */
export function optionName(name) {
  const m = /^BTC-(\d{1,2})([A-Z]{3})(\d\d)-(\d+)-([CP])$/.exec(name ?? ''), month = m ? MONTHS.indexOf(m[2]) : -1;
  return month < 0 ? null : { end: Date.UTC(2000 + +m[3], month, +m[1], 8), strike: +m[4], put: m[5] === 'P' };
}
/** The normal distribution's share under z (Abramowitz & Stegun 26.2.17). */
function normal(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), q = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}

/** The puts bought for a call bought. list: [[puts, calls], …] of the last candles (contracts whose buyer took the price: a put that is sold is no fear). */
export function putCallMark(list) {
  const [puts, calls] = [0, 1].map((k) => (list ?? []).reduce((s, x) => s + x[k], 0));
  return puts + calls > 0 ? mark(Math.min(puts / calls, 99), 1) : null;
}

/** The dealers' gamma by the price, from 15 % under to 15 % over: a number every STEP. */
const CURVE = Object.freeze({ reach: 0.15, step: 0.0025 });
/**
 * All of Deribit's BTC options at once: { curve: { price, values }: the dealers' gamma at every price near (calls held less puts), skew: a 25-delta call's volatility less
 * a put's (points), 30 days out: straight between the strikes and the expiries on both sides, so it does not jump from one to the next }. What cannot be told is null.
 */
export function optionsRead(list, now) {
  const all = [];
  for (const x of list ?? []) {
    const n = optionName(x.instrument_name), iv = x.mark_iv / 100;
    if (n && n.end > now && iv > 0) all.push({ ...n, iv, years: (n.end - now) / YEAR, oi: +x.open_interest || 0, at: x.underlying_price, index: x.estimated_delivery_price });
  }
  if (!all.length) return null;
  const price = all.find((x) => x.index > 0)?.index ?? all[0].at, held = all.filter((x) => x.oi > 0).map((x) => ({ k: Math.log(x.strike), w: (x.put ? -1 : 1) * (x.oi / (x.iv * Math.sqrt(x.years))), s: x.iv * Math.sqrt(x.years) }));
  const gammaAt = (S) => { const L = Math.log(S); let g = 0; for (const x of held) { const d = (L - x.k) / x.s + x.s / 2; g += x.w * Math.exp((-d * d) / 2); } return g * S; };
  const values = held.length && price > 0 ? Array.from({ length: Math.round((2 * CURVE.reach) / CURVE.step) + 1 }, (_, i) => Math.round(gammaAt(price * (1 - CURVE.reach + i * CURVE.step)))) : null;
  const between = (a, x) => { const i = a.findIndex((p) => p[0] >= x); if (i < 1) return a[i]?.[0] === x ? a[i][1] : NaN; const [[x0, y0], [x1, y1]] = [a[i - 1], a[i]]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); };
  const wing = (end, put) => between(all.filter((x) => x.end === end && x.put === put && x.at > 0).map((x) => { const d = normal((Math.log(x.at / x.strike) + (x.iv * x.iv * x.years) / 2) / (x.iv * Math.sqrt(x.years))); return [put ? 1 - d : d, 100 * x.iv]; }).sort((a, b) => a[0] - b[0]), MIDLINE.delta);
  const skews = [...new Set(all.map((x) => x.end))].sort((a, b) => a - b).map((end) => [end - now, wing(end, false) - wing(end, true)]).filter((x) => Number.isFinite(x[1])), month = between(skews, MIDLINE.skewMs);
  return { curve: values && { price, values }, skew: Number.isFinite(month) ? month : null };
}

/** The dealers' gamma where the price stands now against its own average over the last closes, all of them on the newest curve. Beyond the curve: not known. */
export function gammaMark(curve, C) {
  if (!curve || !C?.length) return null;
  const at = (p) => { const x = (p / curve.price - 1 + CURVE.reach) / CURVE.step, i = Math.min(Math.floor(x), curve.values.length - 2); return x >= 0 && x <= curve.values.length - 1 ? curve.values[i] + (curve.values[i + 1] - curve.values[i]) * (x - i) : NaN; };
  const g = C.slice(-MIDLINE.gammaFrom).map((b) => at(b.c));
  return mark(g.at(-1), emaLast(g, MIDLINE.gamma));
}

/** x against the average m; what only the computer's rounding tells apart (less than `tiny`) is the same. */
const against = (x, m, tiny) => mark(x, Math.abs(x - m) < tiny ? x : m);

/** The newest number (or the average of the newest `fast`) against the average of the newest n, itself among them; null: fewer than n of them. */
export function ownAverage(list, n, fast = 1) {
  if (!(list?.length >= n) || !list.slice(-n).every(Number.isFinite)) return null;
  const x = fast > 1 ? mean(list.slice(-fast)) : list.at(-1);
  return against(x, mean(list.slice(-n)), 1e-12 * Math.abs(x));
}

/**
 * Coinbase's premium: how much dearer (in 1/10000) a BTC is there, in dollars, than on Binance; the last half hour's over the last four hours': America buys more than the others.
 * C as ownMarks'; coinbase, usdc: the closes of the same candles (USDC's price in USDT, which makes dollars of Binance's price), the newest last. A candle without a
 * trade there is left out (null); the newest must be known, and premiumLeast of them.
 */
export function premiumMark(C, coinbase, usdc) {
  const n = MIDLINE.premium;
  if (!(C?.length >= n && coinbase?.length >= n && usdc?.length >= n)) return null;
  const b = C.slice(-n), d = usdc.slice(-n), all = coinbase.slice(-n).map((x, i) => (x > 0 && d[i] > 0 ? 1e4 * ((x * d[i]) / b[i].c - 1) : null)), known = all.filter((x) => x !== null);
  return known.length >= MIDLINE.premiumLeast && all.at(-1) !== null ? against(mean(all.slice(-MIDLINE.premiumFast).filter((x) => x !== null)), mean(known), 1e-9) : null;
}
