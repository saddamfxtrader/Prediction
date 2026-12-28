import { MIDLINE, LIST, HOW_MANY, voteOf, countVotes, ownMarks, bookShare, advanceMark, ethMarks, interestMark, liquidationMark, putCallMark, optionName, optionsRead, gammaMark, ownAverage, premiumMark } from '../analyzers/midline.js';
import { CONFIG } from '../config.js';
import { candleStart } from '../core/utils.js';

/*
 * The Midline engine's data (src/analyzers/midline.js): how many of its indicators say BUY and how many SELL.
 *  - Worked out once a closed M5 candle: ASK_AFTER_MS after the close what is due is asked for, once, and when all of it has answered or failed (ASK_MS at the
 *    most) the count is made and stays until the next one. Until then the last candle's stays. Older than that, or the data is not live: not known.
 *  - Eleven come from the M5 engine's finished candles: no request. For the others SOURCES says who is asked: once a candle, each address once for all its indicators. No key, no connection, no timer of its own (the page's drawing calls value()).
 *  - A source that does not answer blocks nothing: its indicators do not vote, and it is asked again ever more seldom (a candle, two, four … LONGEST_MS).
 *  - What came is kept in the browser (localStorage: a few KB of numbers), so a reload shows the same count and asks for nothing twice. A number of another candle
 *    does not vote. What has no past to be asked for (the order book, the open interest, the skew) is remembered here from one candle to the next.
 *  - The addresses are asked for public market data alone: no cookie, no key, and not even this page's address goes with it.
 */
const M1 = 60_000, M5 = 300_000, H1 = 3_600_000, S = MIDLINE;
/** The candle's final numbers are there a moment after its close, when the other feeds have asked for theirs. */
export const ASK_AFTER_MS = 4000;
/** One source may take this long, whatever hosts it has. */
export const ASK_MS = 10_000;
export const LONGEST_MS = 6 * H1;
export const KEPT_KEY = 'btc-midline';
/** What is kept has this form; an older app's is not read (its count was of other indicators). */
export const KEPT_FORM = 4;
const NOTHING = Object.freeze({ buy: null, sell: null });

const DERIBIT = 'https://www.deribit.com/api/v2/public/';
export const COINS = Object.freeze(['ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'DOT', 'LTC', 'BCH', 'NEAR', 'UNI', 'APT', 'SUI', 'XLM', 'HBAR', 'ATOM', 'FIL']);
const spot = (path) => CONFIG.restHosts.map((host) => `${host}/api/v3/${path}`), num = (x) => (x === null || x === undefined || x === '' ? NaN : Number(x));
/** Of rows [time, value] (the oldest first) the value at each of the last n M5 closes up to T: the newest one that is `lag` before the close or older, though not by a candle; none: NaN. */
function atCloses(rows, T, n, lag = 0) {
  return Array.from({ length: n }, (_, i) => { const close = T - (n - 1 - i) * M5, x = rows.findLast(([t]) => t <= close - lag); return x && x[0] > close - lag - M5 ? num(x[1]) : NaN; });
}

/** Of remembered readings [{ at, x }] those of the last n candles before T, and the new one after them. */
const goOn = (list, T, n, x) => [...(list ?? []).filter((k) => k.at < T && k.at >= T - n * M5), { at: T, x }];
/** The average of the newest `fast` of them against that of all; fewer than MIDLINE.least: null. */
const ofItsOwn = (list, fast) => (list.length < S.least ? null : ownAverage(list.map((k) => k.x), list.length, fast));
/**
 * Who is asked, once a candle. nos: their indicators; urls: the addresses, tried in this order ({ now, kept, T, futures }; null: nothing to ask); read(answer, { now, T,
 * C, kept }) → { at: the candle's close it is of, marks: { no: mark }, and what is kept beside them }, or null: it says nothing.
 */
export const SOURCES = Object.freeze({
  book: { nos: [11], urls: () => spot(`depth?symbol=${CONFIG.symbol}&limit=2500`), read: (x, { T, kept }) => { const share = bookShare(x), list = share === null ? kept?.list ?? [] : goOn(kept?.list, T, S.book - 1, share); return { at: T, list, marks: { 11: share === null ? null : ofItsOwn(list, S.bookFast) } }; } },
  coins: { nos: [20], urls: () => spot(`ticker?type=MINI&windowSize=${S.coinHours}h&symbols=${encodeURIComponent(JSON.stringify(COINS.map((c) => `${c}USDT`)))}`), read: (x, { T }) => ({ at: T, marks: { 20: advanceMark(x) } }) },
  // ETH's closes: the last 300 once, then only the new ones (and two more, so that they join)
  eth: { nos: [21, 22], urls: ({ T, kept }) => { const missing = kept?.closes?.length === S.ratio ? (T - kept.at) / M5 : Infinity; return spot(`klines?symbol=ETHUSDT&interval=5m&limit=${missing > 200 ? S.ratio + 2 : missing + 3}`); },
    read: (x, { T, C, kept }) => {
      const fresh = x.map((k) => ({ t: k[0], c: +k[4] })).filter((k) => k.t + M5 <= T), from = fresh[0]?.t, before = kept?.closes && from <= kept.at ? kept.closes.slice(0, Math.max(0, kept.closes.length - (kept.at - from) / M5)) : [];
      if (!fresh.length || fresh.at(-1).t !== T - M5 || fresh.at(-1).t - from !== (fresh.length - 1) * M5) return null;
      const closes = [...before, ...fresh.map((k) => k.c)].slice(-S.ratio);
      return { at: T, closes, marks: ethMarks(C, closes) };
    } },
  // the open interest has no past there: it votes from the second candle on, and a candle that was missed is one longer step
  perpetual: { nos: [12], urls: () => [`${DERIBIT}get_book_summary_by_instrument?instrument_name=BTC-PERPETUAL`],
    read: (x, { T, kept }) => { const p = x.result[0], list = goOn(kept?.list, T, S.interest, { oi: num(p.open_interest), price: num(p.last) }); return { at: T, list, funding: num(p.current_funding), marks: { 12: interestMark(list.map((k) => k.x)) } }; } },
  // the funding's last two hours, once: from then on the perpetual's own number goes on with them (#carry), so no second request is needed
  funding: { nos: [15], urls: ({ T, kept }) => (kept?.at === T - M5 && kept.list.every(Number.isFinite) ? null : [`${DERIBIT}get_funding_chart_data?instrument_name=BTC-PERPETUAL&length=8h`]),
    read: (x, { T }) => fundingOf(atCloses(x.result.data.map((k) => [k.timestamp, k.interest_8h]), T, S.funding), T) },
  dvol: { nos: [18], urls: ({ T, now }) => [`${DERIBIT}get_volatility_index_data?currency=BTC&start_timestamp=${T - (S.dvol + 1) * M5}&end_timestamp=${now}&resolution=60`],
    read: (x, { T }) => ({ at: T, marks: { 18: ownAverage(atCloses(x.result.data.map((k) => [k[0], k[4]]), T, S.dvol, M1), S.dvol) } }) },
  // USDC's price in USDT: under its own average USDT is the dearer one, so money comes in (35); it also makes dollars of Binance's price for Coinbase's premium
  usdt: { nos: [35], urls: () => spot(`klines?symbol=USDCUSDT&interval=5m&limit=${S.premium + 2}`),
    read: (x, { T }) => { const L = x.filter((k) => k[0] + M5 <= T).slice(-S.premium); if (L.at(-1)?.[0] !== T - M5 || L[0][0] !== T - L.length * M5) return null; const closes = L.map((k) => num(k[4])); return { at: T, closes, marks: { 35: ownAverage(closes, S.usdt, S.usdtFast) } }; } },
  // `end` is this very moment, so no copy of an older answer comes (they are kept for five minutes there, with a last candle that had only begun)
  coinbase: { nos: [], urls: ({ T, now }) => [`https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=300&start=${new Date(T - S.premium * M5).toISOString()}&end=${new Date(now).toISOString()}`],
    read: (x, { T }) => { const at = new Map(x.map((k) => [1000 * k[0], num(k[4])])); return { at: T, closes: Array.from({ length: S.premium }, (_, i) => at.get(T - (S.premium - i) * M5) ?? null), marks: {} }; } },
  liquidations: { nos: [16], urls: () => ['https://www.okx.com/api/v5/public/liquidation-orders?instType=SWAP&uly=BTC-USDT&state=filled&limit=100'],
    read: (x, { now, T }) => ({ at: T, marks: { 16: liquidationMark(x.data.flatMap((d) => d.details), now) } }) },
  // Binance's futures (their address is handed in by src/main.js); they do not answer everywhere
  accounts: { nos: [14], urls: ({ futures }) => futures && [`${futures}/futures/data/globalLongShortAccountRatio?symbol=${CONFIG.symbol}&period=5m&limit=${S.accounts}`], read: (x, { T, now }) => ratioOf(x, 14, S.accounts, T, now) },
  traders: { nos: [33], urls: ({ futures }) => futures && [`${futures}/futures/data/topLongShortPositionRatio?symbol=${CONFIG.symbol}&period=5m&limit=${S.traders}`], read: (x, { T, now }) => ratioOf(x, 33, S.traders, T, now) },
  // the options that were bought: the last 40 minutes once, then only the new candle's. The newest thousand, should there be more
  trades: { nos: [17], urls: ({ T, kept }) => [`${DERIBIT}get_last_trades_by_currency?currency=BTC&kind=option&count=1000&start_timestamp=${tradesFrom(kept, T)}&end_timestamp=${T - 1}`],
    read: (x, { T, kept }) => {
      const from = tradesFrom(kept, T), list = [...(from === T - S.puts * M5 ? [] : kept.list), ...Array.from({ length: (T - from) / M5 }, () => [0, 0])].slice(-S.puts);
      for (const t of x.result.trades) { const n = optionName(t.instrument_name), k = S.puts - Math.ceil((T - t.timestamp) / M5); if (n && t.direction === 'buy' && t.amount > 0 && t.timestamp >= from && list[k]) list[k][n.put ? 0 : 1] += t.amount; }
      return { at: T, list, marks: { 17: putCallMark(list) } };
    } },
  options: { nos: [19, 24], urls: () => [`${DERIBIT}get_book_summary_by_currency?currency=BTC&kind=option`],
    read: (x, { now, T, C, kept }) => {
      const o = optionsRead(x.result, now); if (!o) return null;
      const list = o.skew === null ? kept?.list ?? [] : goOn(kept?.list, T, S.skew - 1, o.skew);
      return { at: T, list, marks: { 19: gammaMark(o.curve, C), 24: o.skew === null ? null : ofItsOwn(list, S.skewFast) } };
    } },
});
/** Where the trades that are still missing begin: after the candle that was read last, or all of them. */
const tradesFrom = (kept, T) => (kept?.list?.length === S.puts && kept.at < T ? Math.max(kept.at, T - S.puts * M5) : T - S.puts * M5);
/** The funding's marks: the list of its last M5 closes, the newest last. */
const fundingOf = (list, T) => ({ at: T, list, marks: { 15: ownAverage(list, S.funding, S.fundingFast) } });
/** Binance's long / short ratio against its own average of the last n: the newest number, of the last quarter of an hour, and none missing before it. */
function ratioOf(list, no, n, T, now) {
  const L = list.map((x) => [num(x.timestamp), num(x.longShortRatio)]).sort((a, b) => a[0] - b[0]).slice(-n), last = L.at(-1)?.[0];
  return last > now - 3 * M5 ? { at: T, marks: { [no]: L[0][0] > last - n * M5 ? ownAverage(L.map((x) => x[1]), n) : null } } : null;
}

/** One answer as JSON: the addresses in their order until one gives it, `ms` for all together. A rate limit is not carried to the next host. */
export async function askJson(urls, ms) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    for (let i = 0; ; i++) {
      try {
        const res = await fetch(urls[i], { signal: stop.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { limited: res.status === 429 || res.status === 418 });
        return await res.json();
      } catch (e) { if (e.limited || stop.signal.aborted || i >= urls.length - 1) throw e; }
    }
  } finally { clearTimeout(timer); }
}

/** The browser's own small store; where there is none or it is refused, nothing is kept and all goes on. */
export const browserStore = {
  get() { try { return JSON.parse(globalThis.localStorage.getItem(KEPT_KEY)); } catch { return null; } },
  set(x) { try { globalThis.localStorage.setItem(KEPT_KEY, JSON.stringify(x)); } catch { /* full or refused */ } },
};

export class MidlineFeed {
  /** futures: the address of Binance's futures, or null (14 and 33 do not vote then). ask, store: the network and the browser's store (tests). onChange: a new count. */
  constructor({ futures = null, ask = askJson, store = browserStore, onChange = () => {} } = {}) {
    Object.assign(this, { futures, ask, store, onChange });
    const kept = store.get(), good = kept?.v === KEPT_FORM;
    /** What each source said last: { [name]: { asked, at, marks, … } }. */
    this.kept = good ? { ...kept.kept } : {};
    /** The latest count: { T, shown, marks }. */
    this.last = good && Number.isFinite(kept.last?.T) ? { ...kept.last, shown: Object.freeze({ ...kept.last.shown }) } : null;
    this.later = {}; // after a failure: { n, due }
    this.busy = new Set();
    this.asked = null; // the candle's opening whose numbers are on their way or were
  }

  #due(name, now) {
    return !this.busy.has(name) && now >= (this.later[name]?.due ?? 0);
  }

  async #ask(name, { now, T, C }) {
    const source = SOURCES[name], kept = this.kept[name] ?? null;
    this.busy.add(name);
    try {
      const urls = source.urls({ now, T, kept, futures: this.futures });
      if (!urls) return;
      const said = source.read(await this.ask(urls, ASK_MS), { now, T, C, kept });
      if (!said || !Number.isFinite(said.at)) throw new Error('nothing in it');
      this.kept[name] = { asked: now, ...said };
      delete this.later[name];
    } catch {
      const n = (this.later[name]?.n ?? 0) + 1;
      this.later[name] = { n, due: now + Math.min(LONGEST_MS, M5 * 2 ** (n - 1)) - M5 / 2 };
    } finally { this.busy.delete(name); }
  }

  /** The perpetual's funding goes on with the list that ended a candle ago. */
  #carry(T) {
    const F = this.kept.funding, now = this.kept.perpetual;
    if (F?.at === T - M5 && now?.at === T && Number.isFinite(now.funding)) this.kept.funding = { asked: F.asked, ...fundingOf([...F.list, now.funding].slice(-S.funding), T) };
  }

  /** Every mark that holds at T: the candles' own and those of the sources that answered for this very candle. */
  #marks(T, C) {
    const out = ownMarks(C, T);
    for (const [name, { nos }] of Object.entries(SOURCES)) if (this.kept[name]?.at === T) for (const no of nos) out[no] = this.kept[name].marks[no] ?? null;
    const { coinbase, usdt } = this.kept;
    if (coinbase?.at === T && usdt?.at === T) out[26] = premiumMark(C, coinbase.closes, usdt.closes);
    return out;
  }

  #count(T, C) {
    this.#carry(T);
    const marks = this.#marks(T, C), { buy, sell } = countVotes(marks);
    this.last = { T, marks, shown: buy + sell ? Object.freeze({ buy, sell }) : NOTHING };
    this.#keep();
    this.onChange();
  }

  #keep() { this.store.set({ v: KEPT_FORM, last: this.last, kept: this.kept }); }

  /**
   * What the two cards show: { buy, sell } (how many of those that can vote; both null: not known), the same object until the next candle's count is there.
   * now: the market's clock; live: the data is live; ctx: the M5 engine's context of its running candle, or null.
   */
  value({ now, live = false, ctx = null } = {}) {
    if (!live || !Number.isFinite(now)) return NOTHING;
    const C = ctx?.closed, T = ctx?.openTime;
    if (C?.length && C.at(-1).t === T - M5 && this.asked !== T && this.last?.T !== T && now >= T + ASK_AFTER_MS && now < T + M5) {
      this.asked = T;
      const at = { now: Math.floor(now), T, C } /* (the page's clock may stand on half a millisecond, which an address refuses) */, names = Object.keys(SOURCES).filter((name) => this.#due(name, now)), going = names.map((name) => this.#ask(name, at));
      Promise.all(going).then(() => { if (this.asked === T) this.#count(T, C); });
    }
    return this.last && this.last.T <= now && this.last.T >= candleStart(now, M5) - M5 ? this.last.shown : NOTHING;
  }

  /** The latest count with every indicator's value, Middle Level and vote (+1 BUY, −1 SELL, 0 on it, null not known): why the numbers are what they are. */
  explain() {
    return this.last && { T: this.last.T, ...this.last.shown, votes: Array.from({ length: HOW_MANY }, (_, i) => { const m = this.last.marks[i + 1] ?? null; return { no: i + 1, name: LIST[i + 1], value: m?.[0] ?? null, middle: m?.[1] ?? null, vote: voteOf(i + 1, m) }; }) };
  }
}
