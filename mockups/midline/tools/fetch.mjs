/*
 * node mockups/midline/tools/fetch.mjs : the real data of the mockups, into .data/ (not in git). Public addresses, no key, nothing about the owner is sent.
 * Every address is asked as a browser page would (an Origin), and data/sources.json says what came: status, bytes on the wire, may a page read it (CORS).
 */
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const HERE = new URL('..', import.meta.url).pathname, OUT = `${HERE}.data/`, run = promisify(execFile), DAY = 864e5, M5 = 3e5;
fs.mkdirSync(OUT, { recursive: true });
const NOW = Math.floor(Date.now() / M5) * M5, log = [];
/** One address, by curl (the proxy's settings are its own): { body, status, bytes, cors }. */
async function ask(url) {
  const f = `${OUT}tmp-${Math.random().toString(36).slice(2)}`;
  try {
    const { stdout } = await run('curl', ['-sS', '-g', '-m', '30', '--compressed', '-H', 'Origin: https://example.com', '-D', `${f}.h`, '-o', f, '-w', '%{http_code} %{size_download}', url]), [status, bytes] = stdout.split(' ').map(Number);
    return { body: fs.readFileSync(f, 'utf8'), status, bytes, cors: /^access-control-allow-origin/im.test(fs.readFileSync(`${f}.h`, 'utf8')) };
  } finally { for (const x of [f, `${f}.h`]) fs.rmSync(x, { force: true }); }
}
const get = async (url) => { for (let i = 0; ; i++) { try { const r = await ask(url); if (r.status === 200) return JSON.parse(r.body); throw new Error(`${r.status} ${url}`); } catch (e) { if (i > 2) throw e; await new Promise((k) => setTimeout(k, 1500 * (i + 1))); } } };
/** A few at a time. */
async function each(list, f, n = 6) { const out = [], todo = list.map((x, i) => [x, i]); await Promise.all(Array.from({ length: n }, async () => { while (todo.length) { const [x, i] = todo.shift(); out[i] = await f(x); } })); return out; }
const SPOT = 'https://data-api.binance.vision/api/v3/', row = (k) => [k[0], +k[1], +k[2], +k[3], +k[4], +k[5], +k[9]];
async function candles(symbol, interval, ms, from, to = NOW) {
  const starts = []; for (let t = from; t < to; t += 1000 * ms) starts.push(t);
  return (await each(starts, (t) => get(`${SPOT}klines?symbol=${symbol}&interval=${interval}&limit=1000&startTime=${t}&endTime=${Math.min(to, t + 1000 * ms) - 1}`))).flat().map(row).filter((b) => b[0] + ms <= to);
}
const save = (name, x) => fs.writeFileSync(`${OUT}${name}.json`, JSON.stringify(x));
export const COINS = ['ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'DOT', 'LTC', 'BCH', 'NEAR', 'UNI', 'APT', 'SUI', 'XLM', 'HBAR', 'ATOM', 'FIL'];
const CM = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?frequency=1d&page_size=10000&start_time=', since = (d) => new Date(NOW - d * DAY).toISOString().slice(0, 10);
/** What the app itself would ask for: [name, numbers in the owner's list, how often, address]. */
const LIVE = [
  ['Order book', [11], 'M5', `${SPOT}depth?symbol=BTCUSDT&limit=1000`],
  ['20 coins, 24 hours', [20], 'M5', `${SPOT}ticker/24hr?type=MINI&symbols=${encodeURIComponent(JSON.stringify(COINS.map((c) => `${c}USDT`)))}`],
  ['ETH candles', [21, 22], 'M5', `${SPOT}klines?symbol=ETHUSDT&interval=5m&limit=3`],
  ['BTC perpetual', [12, 15], 'M5', 'https://www.deribit.com/api/v2/public/get_book_summary_by_instrument?instrument_name=BTC-PERPETUAL'],
  ['Liquidations', [16], 'M5', 'https://www.okx.com/api/v5/public/liquidation-orders?instType=SWAP&uly=BTC-USDT&state=filled&limit=100'],
  ['Options', [17, 19, 24], 'hour', 'https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=BTC&kind=option'],
  ['DVOL', [18], 'hour', `https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${NOW - 31 * DAY}&end_timestamp=${NOW}&resolution=43200`],
  ['On chain', [30, 31, 36], 'day', `${CM}${since(40)}&assets=btc&metrics=AdrActCnt,CapMVRVCur,FlowInExNtv,FlowOutExNtv`],
  ['Stablecoins', [35], 'day', `${CM}${since(100)}&assets=usdt,usdc&metrics=SplyCur`],
  ['COT', [13], 'day', 'https://publicreporting.cftc.gov/resource/gpe5-46if.json?$select=report_date_as_yyyy_mm_dd,lev_money_positions_long,lev_money_positions_short&$where=cftc_contract_market_code=%27133741%27&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=53'],
  ['Fear & Greed', [27], 'day', 'https://api.alternative.me/fng/?limit=2'],
  ['ETF flows', [26], 'day', 'https://etfs.llama.fi/flows'],
  ['10Y and 2Y', [28], 'day', 'https://api.db.nomics.world/v22/series?series_ids=FED/H15/RIFLGFCY10_N.B,FED/H15/RIFLGFCY02_N.B&observations=1&metadata=0'],
  ['Binance futures: OI', [12], '-', 'https://fapi.binance.com/futures/data/openInterestHist?symbol=BTCUSDT&period=5m&limit=2'],
  ['Binance futures: long / short', [14], '-', 'https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=5m&limit=2'],
  ['Binance futures: top traders', [33], '-', 'https://fapi.binance.com/futures/data/topLongShortPositionRatio?symbol=BTCUSDT&period=5m&limit=2'],
  ['OKX long / short', [14], '-', 'https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=BTC&period=5m'],
  ['OKX top traders', [33], '-', 'https://www.okx.com/api/v5/rubik/stat/contracts/long-short-position-ratio-contract-top-trader?instId=BTC-USDT-SWAP&period=5m'],
  ['FRED high yield spread', [29], '-', 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=BAMLH0A0HYM2'],
  ['DIX', [25], '-', 'https://squeezemetrics.com/monitor/static/DIX.csv'],
  ['Coin Metrics NVT', [32], '-', `${CM}${since(3)}&assets=btc&metrics=NVTAdj`],
];
const live = {};
await Promise.all([
  each(LIVE, async ([name, nos, every, url]) => { const r = await ask(url).catch(() => ({ status: 0, bytes: 0, cors: false, body: '' })); log.push({ name, nos, every, host: new URL(url).host, status: r.status, bytes: r.bytes, cors: r.cors }); if (r.status === 200) live[name] = r.body; }, 7),
  (async () => { save('btc-M1', await candles('BTCUSDT', '1m', 6e4, NOW - 5 * DAY)); save('btc-M15', await candles('BTCUSDT', '15m', 9e5, NOW - 16 * DAY)); save('btc-M5', await candles('BTCUSDT', '5m', M5, NOW - 64 * DAY)); save('eth-M5', await candles('ETHUSDT', '5m', M5, NOW - 64 * DAY)); })(),
  (async () => save('coins', Object.fromEntries(await each(COINS, async (c) => [c, (await candles(`${c}USDT`, '5m', M5, NOW - 6 * DAY)).map((b) => [b[0], b[4]])], 2))))(),
  (async () => save('chain', (await get(`${CM}${since(800)}&assets=btc&metrics=AdrActCnt,CapMVRVCur,FlowInExNtv,FlowOutExNtv`)).data))(),
  (async () => save('stable', (await get(`${CM}${since(800)}&assets=usdt,usdc&metrics=SplyCur`)).data))(),
  (async () => save('fng', (await get('https://api.alternative.me/fng/?limit=800')).data))(),
  (async () => save('cot', await get('https://publicreporting.cftc.gov/resource/gpe5-46if.json?$select=report_date_as_yyyy_mm_dd,lev_money_positions_long,lev_money_positions_short&$where=cftc_contract_market_code=%27133741%27&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=160')))(),
  (async () => { const out = []; for (let a = NOW - 420 * DAY; a < NOW; a += 400 * DAY) out.push(...(await get(`https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${a}&end_timestamp=${Math.min(NOW, a + 400 * DAY)}&resolution=43200`)).result.data); save('dvol', out); })(),
]);
save('live', live); save('now', NOW);
log.sort((a, b) => a.nos[0] - b.nos[0]);
fs.writeFileSync(`${HERE}data/sources.json`, `[\n${log.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n]\n`);
for (const x of log) console.log(String(x.nos).padEnd(9), x.name.padEnd(32), x.every.padEnd(5), x.status, `${(x.bytes / 1024).toFixed(1)} KB`, x.cors ? 'page may read' : 'NO CORS');
