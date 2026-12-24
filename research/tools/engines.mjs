/*
 * The golden snapshot of every other engine: node research/tools/engines.mjs save|check [folder for the whole output]
 *  save   (before the app is changed) runs them all at many real moments, keeps a sha-256 of each engine's whole output in research/data/engines.json
 *         and, with a folder, the output itself;
 *  check  (after) runs the same again: every engine must give the very same characters.
 * Fed as the page feeds them (src/main.js): the newest 999 finished candles of each timeframe, the running M5 candle, the page's own feeds.
 */
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
import { buildContext } from '../../src/session/context.js'; import { CandleSession } from '../../src/session/candleSession.js'; import { structureOf } from '../../src/analyzers/structure.js';
import { volatilityHistory, volatilityNow } from '../../src/analyzers/volatility.js'; import { rsiHistory } from '../../src/analyzers/rsi.js'; import { trendlineHistory } from '../../src/analyzers/trendlines.js';
import { doubleHistory } from '../../src/analyzers/doubles.js'; import { hsHistory } from '../../src/analyzers/headShoulders.js'; import { flagHistory } from '../../src/analyzers/flags.js'; import { engulfHistory, engulfReading } from '../../src/analyzers/engulfing.js';
import { TrendFeed } from '../../src/data/trendFeed.js'; import { RsiFeed } from '../../src/data/rsiFeed.js'; import { VolumeFeed } from '../../src/data/volumeFeed.js'; import { LevelFeed } from '../../src/data/levelFeed.js';
import { TrendlineFeed } from '../../src/data/trendlineFeed.js'; import { TrendlineRowFeed } from '../../src/data/trendlineRowFeed.js'; import { DoubleFeed } from '../../src/data/doubleFeed.js'; import { PatternFeed } from '../../src/data/patternFeed.js';
import { chartOf, smcOf, trendOf, volOf, cardLines } from '../../src/ui/pipDraw.js';
const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, STEP = 47 * 60_000, PARTS = 4;
/** An output as text: typed arrays, Maps, NaN and −0 written out, so nothing is lost. */
const text = (x) => JSON.stringify(x, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? `#${v}` : Object.is(v, -0) ? '#-0' : v instanceof Map ? { map: [...v] } : ArrayBuffer.isView(v) ? { [v.constructor.name]: [...v].map((q) => (Number.isFinite(q) ? q : `#${q}`)) } : v));
function moment(C, now) {
  const done = (tf) => { const n = Math.floor((now - C[tf][0].t) / MS[tf]); return C[tf].slice(Math.max(0, n - 999), n); }, m1 = done('M1'), m5 = done('M5'), m15 = done('M15'), open = Math.floor(now / MS.M5) * MS.M5;
  const structures = { state: { M1: { candles: m1, last: m1.at(-1).t }, M15: { candles: m15, last: m15.at(-1).t } } }, part = m1.filter((b) => b.t >= open), first = part[0]?.o ?? m5.at(-1).c;
  const running = { t: open, o: first, h: Math.max(first, ...part.map((b) => b.h)), l: Math.min(first, ...part.map((b) => b.l)), c: part.at(-1)?.c ?? first };
  const context = buildContext({ openTime: open, candles: m5 }), ses = new CandleSession(open, first, context, 'M5'), history = m5.map(({ t, o, h, l, c }) => ({ t, o, h, l, c })), m = { history, running };
  const trends = new TrendFeed({ structures }), rsiFeed = new RsiFeed({ structures }), vol = volatilityHistory(m5), rsiH = rsiHistory(m5, MS.M5), tl = trendlineHistory(m5), dbl = doubleHistory(m5), hs = hsHistory(m5), flag = flagHistory(m5), eng = engulfHistory(m5);
  const trend = trends.value({ now, m5: m }), card = trends.card({ now, m5: { history } }), rsi = rsiFeed.value({ now, m5: { history: rsiH, running } }), doubles = new DoubleFeed(), dv = doubles.value({ history: dbl, running });
  const S = { M1: structureOf(m1, MS.M1), M15: structureOf(m15, MS.M15), M5: ses.smc };
  return { structure: { context, S }, range: { ranges: ses.ranges, breakouts: ses.breakouts, breakout: ses.breakout }, trend: { trend, card, output: trends.output(), shown: trendOf(trend.rows, card.hint) }, rsi: { rsiH, judged: rsiFeed.last?.judged, rsi },
    volume: new VolumeFeed({ structures }).value({ now, judged: rsi && rsiFeed.last?.judged, rsi }), level: new LevelFeed({ structures }).value({ now, price: running.c, running, ranges: ses.ranges }), trendline: { tl, now: new TrendlineFeed().value({ history: tl, running }) },
    trendlineRows: new TrendlineRowFeed({ structures, seconds: { bars: new Map() } }).value({ now }), doubles: { dbl, dv }, headShoulders: hs, flag, patterns: new PatternFeed().value({ hs, flag, running, doubles: doubles.prev }), engulfing: { eng, now: engulfReading(eng) },
    volatility: { vol, now: volOf(volatilityNow(vol, running, 0.5)) }, line: { smc: smcOf(S), lines: cardLines(ses.smc), chart: chartOf(history.slice(-60), running, 'M5', ses.ranges, 30, ses.smc) } };
}
const file = new URL('../data/engines.json', import.meta.url);
if (!isMainThread) {
  const D = JSON.parse(fs.readFileSync(new URL('../../mockups/trendlines/data/candles.json', import.meta.url))), C = Object.fromEntries(Object.keys(MS).map((tf) => [tf, D[tf].map(([t, o, h, l, c, v, , bv]) => ({ t, o, h, l, c, v, bv }))])), { part, folder } = workerData;
  const from = C.M1[0].t + 1000 * 60_000 * 3, to = C.M15.at(-1).t, H = {}, out = folder ? fs.openSync(path.join(folder, `engines-${part}.jsonl`), 'w') : null; let n = 0;
  for (let t = from, k = 0; t < to; t += STEP, k++) { if (k % PARTS !== part) continue; const x = moment(C, t); n++; for (const [id, v] of Object.entries(x)) { const s = text(v) ?? 'undefined'; (H[id] ??= createHash('sha256')).update(`${t} ${s}\n`); if (out) fs.writeSync(out, `${t} ${id} ${s}\n`); } }
  parentPort.postMessage({ part, n, H: Object.fromEntries(Object.entries(H).map(([k, h]) => [k, h.digest('hex')])) });
} else {
  const [, , mode, folder = null] = process.argv; if (!['save', 'check'].includes(mode)) throw new Error('save or check');
  if (mode === 'save' && fs.existsSync(file)) throw new Error('already saved: it is the state before the change, never made again');
  const rs = await Promise.all(Array.from({ length: PARTS }, (_, part) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, folder } }); w.on('message', ok); w.on('error', no); }))), n = rs.reduce((a, r) => a + r.n, 0);
  const sums = Object.fromEntries(Object.keys(rs[0].H).map((id) => [id, rs.map((r) => r.H[id])]));
  if (mode === 'save') { fs.writeFileSync(file, `${JSON.stringify({ about: 'sha-256 of every other engine\'s whole output, before the score was added to the app', moments: n, sums }, null, 1)}\n`); console.log(`saved: ${Object.keys(sums).length} engines, ${n} moments`); }
  else { const was = JSON.parse(fs.readFileSync(file)); let bad = was.moments === n ? 0 : 1; for (const [id, h] of Object.entries(was.sums)) { const same = JSON.stringify(h) === JSON.stringify(sums[id]); if (!same) bad++; console.log(`${same ? 'same     ' : 'DIFFERENT'} ${id}`); } console.log(`${n} moments, ${bad} different`); process.exitCode = bad ? 1 : 0; }
}
