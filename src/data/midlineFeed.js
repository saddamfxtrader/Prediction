import { MIDLINE, LIST, HOW_MANY, mark, voteOf, countVotes, ownMarks, bookMark, advanceMark, ethMarks, interestMark, liquidationMark, optionsRead, ownAverage } from '../analyzers/midline.js';
import { CONFIG } from '../config.js';
import { candleStart } from '../core/utils.js';

/*
 * The Midline engine's data (src/analyzers/midline.js): how many of the 36 indicators say BUY and how many SELL.
 *  - Worked out once a closed M5 candle: ASK_AFTER_MS after the close what is due is asked for, once, and when all of it has answered or failed (ASK_MS at the
 *    most) the count is made and stays until the next one. Until then the last candle's stays. Older than that, or the data is not live: not known.
 *  - Eleven come from the M5 engine's finished candles: no request. For the others SOURCES says who is asked and how often: once a candle, an hour, a day
 *    or a week, each address once for all its indicators. No key, no connection, no timer of its own (the page's drawing calls value()).
 *  - A source that does not answer blocks nothing: its indicators do not vote, and it is asked again ever more seldom (a candle, two, four … LONGEST_MS).
 *  - What came is kept in the browser (localStorage: a few KB of numbers), so a reload shows the same count and asks for nothing twice. What is too old
 *    (`old`, by the data's own date) does not vote.
 *  - The addresses are asked for public market data alone: no cookie, no key, and not even this page's address goes with it.
 */
const M5 = 300_000, H1 = 3_600_000, DAY = 86_400_000, WEEK = 7 * DAY;
/** The candle's final numbers are there a moment after its close, when the other feeds have asked for theirs. */
export const ASK_AFTER_MS = 4000;
/** One source may take this long, whatever hosts it has; a big one, which nobody waits for, SLOW_MS. */
export const ASK_MS = 10_000, SLOW_MS = 60_000;
export const LONGEST_MS = 6 * H1;
/** A day's (a week's) numbers are asked for from 5:00 UTC on: America's day and the chain's are in by then. */
const MORNING_MS = 5 * H1;
export const KEPT_KEY = 'btc-midline';
const NOTHING = Object.freeze({ buy: null, sell: null });

const DERIBIT = 'https://www.deribit.com/api/v2/public/', CHAIN = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?frequency=1d&page_size=10000';
export const COINS = Object.freeze(['ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'DOT', 'LTC', 'BCH', 'NEAR', 'UNI', 'APT', 'SUI', 'XLM', 'HBAR', 'ATOM', 'FIL']);
const spot = (path) => CONFIG.restHosts.map((host) => `${host}/api/v3/${path}`), ago = (now, days) => new Date(now - days * DAY).toISOString().slice(0, 10), dayOf = (s) => Date.parse(`${String(s).slice(0, 10)}T00:00:00Z`);
const num = (x) => (x === null || x === undefined || x === '' ? NaN : Number(x)), last = (list, f) => list.map(f).at(-1);
/** Newest last, whatever order they came in; only those with a time. */
const byTime = (list, time) => (list ?? []).map((x) => ({ ...x, at: time(x) })).filter((x) => Number.isFinite(x.at)).sort((a, b) => a.at - b.at);

/**
 * Who is asked. nos: their indicators; every: how often at the most; old: how old the data's own time may be (left out: it must be of this very candle);
 * urls: the addresses, tried in this order ({ now, kept, T, futures }: null, nothing to ask); read(answer, { now, T, C, kept }) → { at: the data's own time, marks: { no:
 * mark }, and what is kept beside them (flip: the price level that 19 holds M5's close against) }, or null: it says nothing.
 */
export const SOURCES = Object.freeze({
  book: { nos: [11], every: M5, urls: () => spot(`depth?symbol=${CONFIG.symbol}&limit=1000`), read: (x, { T }) => ({ at: T, marks: { 11: bookMark(x) } }) },
  coins: { nos: [20], every: M5, urls: () => spot(`ticker/24hr?type=MINI&symbols=${encodeURIComponent(JSON.stringify(COINS.map((c) => `${c}USDT`)))}`), read: (x, { T }) => ({ at: T, marks: { 20: advanceMark(x) } }) },
  // ETH's closes: the last 300 once, then only the new ones (and two more, so that they join)
  eth: { nos: [21, 22], every: M5, urls: ({ T, kept }) => { const missing = kept?.closes?.length === MIDLINE.ratio ? (T - kept.at) / M5 : Infinity; return spot(`klines?symbol=ETHUSDT&interval=5m&limit=${missing > 200 ? MIDLINE.ratio + 2 : missing + 3}`); },
    read: (x, { T, C, kept }) => {
      const fresh = x.map((k) => ({ t: k[0], c: +k[4] })).filter((k) => k.t + M5 <= T), from = fresh[0]?.t, before = kept?.closes && from <= kept.at ? kept.closes.slice(0, Math.max(0, kept.closes.length - (kept.at - from) / M5)) : [];
      if (!fresh.length || fresh.at(-1).t !== T - M5 || fresh.at(-1).t - from !== (fresh.length - 1) * M5) return null;
      const closes = [...before, ...fresh.map((k) => k.c)].slice(-MIDLINE.ratio);
      return { at: T, closes, marks: ethMarks(C, closes) };
    } },
  perpetual: { nos: [12, 15], every: M5, urls: () => [`${DERIBIT}get_book_summary_by_instrument?instrument_name=BTC-PERPETUAL`],
    read: (x, { T, kept }) => { const p = x.result[0], now = { oi: num(p.open_interest), price: num(p.last) }; return { at: T, now, marks: { 12: interestMark(now, kept?.at === T - M5 ? kept.now : null), 15: mark(num(p.funding_8h), 0) } }; } },
  liquidations: { nos: [16], every: M5, urls: () => ['https://www.okx.com/api/v5/public/liquidation-orders?instType=SWAP&uly=BTC-USDT&state=filled&limit=100'],
    read: (x, { now, T }) => ({ at: T, marks: { 16: liquidationMark(x.data.flatMap((d) => d.details), now) } }) },
  // Binance's futures (their address is handed in by src/main.js); they do not answer everywhere
  accounts: { nos: [14], every: M5, urls: ({ futures }) => futures && [`${futures}/futures/data/globalLongShortAccountRatio?symbol=${CONFIG.symbol}&period=5m&limit=1`], read: (x, { T, now }) => ratioOf(x, 14, T, now) },
  traders: { nos: [33], every: M5, urls: ({ futures }) => futures && [`${futures}/futures/data/topLongShortPositionRatio?symbol=${CONFIG.symbol}&period=5m&limit=1`], read: (x, { T, now }) => ratioOf(x, 33, T, now) },
  options: { nos: [17, 19, 24], every: H1, old: 3 * H1, urls: () => [`${DERIBIT}get_book_summary_by_currency?currency=BTC&kind=option`],
    read: (x, { now }) => { const o = optionsRead(x.result, now); return o && { at: now, flip: o.flip, marks: { 17: mark(o.pcr ?? NaN, 1), 19: o.flip ? null : mark(o.gamma ?? NaN, 0), 24: mark(o.skew ?? NaN, 0) } }; } },
  dvol: { nos: [18], every: H1, old: DAY, urls: ({ now }) => [`${DERIBIT}get_volatility_index_data?currency=BTC&start_timestamp=${now - 30 * DAY}&end_timestamp=${now}&resolution=43200`],
    read: (x) => { const L = x.result.data, all = L.map((k) => num(k[4])); return { at: L.at(-1)[0], marks: { 18: all.length >= 40 ? ownAverage(all, all.length) : null } }; } },
  chain: { nos: [30, 31, 36], every: DAY, old: 5 * DAY, urls: ({ now }) => [`${CHAIN}&start_time=${ago(now, MIDLINE.mvrv + 8)}&assets=btc&metrics=AdrActCnt,CapMVRVCur,FlowInExNtv,FlowOutExNtv`],
    read: (x) => { const L = byTime(x.data, (d) => dayOf(d.time)); return { at: L.at(-1).at, marks: { 30: mark(last(L, (d) => num(d.FlowInExNtv) - num(d.FlowOutExNtv)), 0), 31: ownAverage(L.map((d) => num(d.CapMVRVCur)), MIDLINE.mvrv), 36: ownAverage(L.map((d) => num(d.AdrActCnt)), MIDLINE.active) } }; } },
  stablecoins: { nos: [35], every: DAY, old: 5 * DAY, urls: ({ now }) => [`${CHAIN}&start_time=${ago(now, MIDLINE.stable + 8)}&assets=usdt,usdc&metrics=SplyCur`],
    read: (x) => { const days = new Map(); for (const d of byTime(x.data, (q) => dayOf(q.time))) days.set(d.at, [...(days.get(d.at) ?? []), num(d.SplyCur)]); const L = [...days].filter(([, v]) => v.length === 2); return { at: L.at(-1)[0], marks: { 35: ownAverage(L.map(([, [a, b]]) => (a + b) / 1e9), MIDLINE.stable) } }; } },
  cot: { nos: [13], every: DAY, old: 24 * DAY, urls: () => [`https://publicreporting.cftc.gov/resource/gpe5-46if.json?$select=report_date_as_yyyy_mm_dd,lev_money_positions_long,lev_money_positions_short&$where=cftc_contract_market_code=%27133741%27&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=${MIDLINE.cot}`],
    read: (x) => { const L = byTime(x, (d) => dayOf(d.report_date_as_yyyy_mm_dd)); return { at: L.at(-1).at, marks: { 13: ownAverage(L.map((d) => num(d.lev_money_positions_long) - num(d.lev_money_positions_short)), MIDLINE.cot) } }; } },
  fear: { nos: [27], every: DAY, old: 3 * DAY, urls: () => ['https://api.alternative.me/fng/?limit=1'], read: (x) => ({ at: 1000 * num(x.data[0].timestamp), marks: { 27: mark(num(x.data[0].value), 50) } }) },
  etf: { nos: [26], every: DAY, old: 7 * DAY, urls: () => ['https://etfs.llama.fi/flows'], read: (x) => { const L = byTime(x.filter((d) => d.gecko_id === 'bitcoin'), (d) => dayOf(d.day)); return { at: L.at(-1).at, marks: { 26: mark(num(L.at(-1).total_flow_usd), 0) } }; } },
  // a megabyte, two weeks behind and slow to change: once a week, and no count waits for it
  curve: { nos: [28], every: WEEK, old: 40 * DAY, slow: true, urls: () => ['https://api.db.nomics.world/v22/series?series_ids=FED/H15/RIFLGFCY10_N.B,FED/H15/RIFLGFCY02_N.B&observations=1&metadata=0'],
    read: (x) => { const of = (code) => { const s = x.series.docs.find((d) => d.series_code.includes(code)); return new Map(s.period.map((p, i) => [p, s.value[i]])); }, two = of('CY02'), L = byTime([...of('CY10')].map(([p, v]) => ({ p, v: typeof v === 'number' && typeof two.get(p) === 'number' ? v - two.get(p) : null })).filter((d) => d.v !== null), (d) => dayOf(d.p)); return { at: L.at(-1).at, marks: { 28: ownAverage(L.map((d) => d.v), MIDLINE.curve) } }; } },
});
/** Binance's long / short ratio, 1 its middle: the newest one, of the last quarter of an hour. */
function ratioOf(list, no, T, now) {
  const x = list.at(-1);
  return x && num(x.timestamp) > now - 3 * M5 ? { at: T, marks: { [no]: mark(num(x.longShortRatio), 1) } } : null;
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
    const kept = store.get(), good = kept?.v === 1;
    /** What each source said last: { [name]: { asked, at, marks, … } }. */
    this.kept = good ? { ...kept.kept } : {};
    /** The latest count: { T, shown, marks }. */
    this.last = good && Number.isFinite(kept.last?.T) ? { ...kept.last, shown: Object.freeze({ ...kept.last.shown }) } : null;
    this.later = {}; // after a failure: { n, due }
    this.busy = new Set();
    this.asked = null; // the candle's opening whose numbers are on their way or were
  }

  #due(name, now) {
    const S = SOURCES[name], was = this.kept[name]?.asked;
    if (this.busy.has(name) || now < (this.later[name]?.due ?? 0)) return false;
    if (S.every <= M5 || !Number.isFinite(was) || was > now) return true;
    return S.every < DAY ? now - was >= S.every - M5 / 2 : candleStart(now - MORNING_MS, S.every) > candleStart(was - MORNING_MS, S.every);
  }

  async #ask(name, { now, T, C }) {
    const S = SOURCES[name], kept = this.kept[name] ?? null;
    this.busy.add(name);
    try {
      const urls = S.urls({ now, T, kept, futures: this.futures });
      if (!urls) return;
      const said = S.read(await this.ask(urls, S.slow ? SLOW_MS : ASK_MS), { now, T, C, kept });
      if (!said || !Number.isFinite(said.at)) throw new Error('nothing in it');
      this.kept[name] = { asked: now, ...said };
      delete this.later[name];
      if (S.slow) this.#keep();
    } catch {
      const n = (this.later[name]?.n ?? 0) + 1;
      this.later[name] = { n, due: now + Math.min(LONGEST_MS, M5 * 2 ** (n - 1)) - M5 / 2 };
    } finally { this.busy.delete(name); }
  }

  /** Every mark that holds at T: the candles' own and those of the sources that are not too old. */
  #marks(T, C) {
    const out = ownMarks(C, T);
    for (const [name, S] of Object.entries(SOURCES)) {
      const K = this.kept[name];
      if (!K || (S.old ? K.at < T - S.old : K.at !== T)) continue;
      for (const no of S.nos) out[no] = K.marks[no] ?? null;
      if (K.flip) out[19] = mark(C.at(-1).c, K.flip);
    }
    return out;
  }

  #count(T, C) {
    const marks = this.#marks(T, C), { buy, sell } = countVotes(marks);
    this.last = { T, marks, shown: buy + sell ? Object.freeze({ buy, sell }) : NOTHING };
    this.#keep();
    this.onChange();
  }

  #keep() { this.store.set({ v: 1, last: this.last, kept: this.kept }); }

  /**
   * What the two cards show: { buy, sell } (how many of the 36; both null: not known), the same object until the next candle's count is there.
   * now: the market's clock; live: the data is live; ctx: the M5 engine's context of its running candle, or null.
   */
  value({ now, live = false, ctx = null } = {}) {
    if (!live || !Number.isFinite(now)) return NOTHING;
    const C = ctx?.closed, T = ctx?.openTime;
    if (C?.length && C.at(-1).t === T - M5 && this.asked !== T && this.last?.T !== T && now >= T + ASK_AFTER_MS && now < T + M5) {
      this.asked = T;
      const at = { now: Math.floor(now), T, C } /* (the page's clock may stand on half a millisecond, which an address refuses) */, names = Object.keys(SOURCES).filter((name) => this.#due(name, now)), going = names.map((name) => [name, this.#ask(name, at)]);
      Promise.all(going.filter(([name]) => !SOURCES[name].slow).map(([, p]) => p)).then(() => { if (this.asked === T) this.#count(T, C); });
    }
    return this.last && this.last.T <= now && this.last.T >= candleStart(now, M5) - M5 ? this.last.shown : NOTHING;
  }

  /** The latest count with every indicator's value, Middle Level and vote (+1 BUY, −1 SELL, 0 on it, null not known): why the numbers are what they are. */
  explain() {
    return this.last && { T: this.last.T, ...this.last.shown, votes: Array.from({ length: HOW_MANY }, (_, i) => { const m = this.last.marks[i + 1] ?? null; return { no: i + 1, name: LIST[i + 1], value: m?.[0] ?? null, middle: m?.[1] ?? null, vote: voteOf(i + 1, m) }; }) };
  }
}
