#!/usr/bin/env node
/**
 * The M5 signal research: replays past days (tools/replay.js) and writes, every 5 seconds of
 * every M5 candle, what each strategy said at that moment and how the candle closed. The
 * rows feed tools/research-m5-analyze.mjs, which compares candidate signal rules (fitted on
 * the older days, checked once on the newer ones). Nothing in the app changes.
 *
 *   node tools/research-m5.mjs --zips DIR --from 2026-09-01 --to 2026-12-09 [--warm 30]
 *                              [--workers 4] [--out .research]
 *
 * --zips: a folder of data.binance.vision daily 1s kline zips (BTCUSDT-1s-YYYY-MM-DD.zip),
 * including --warm days before --from (contexts and the 30-day Close Estimate history).
 * Output: one CSV per day in --out (COLUMNS below), reused when present.
 */
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDayZip, History, Replayer, DAY, upTo } from './replay.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';
import { sigmaOf } from '../src/engine/m5Signal.js';

const finite = (x) => x != null && Number.isFinite(x);
const REGIMES = ['TREND', 'RANGE', 'EXPANSION'];
const sideCode = (side) => (side === 'Bullish' ? 1 : side === 'Bearish' ? -1 : side === 'Balanced' ? 0 : null);
const num = (x, d = 4) => (finite(x) ? +x.toFixed(d) : '');
const bool = (x) => (x == null ? '' : x ? 1 : 0);

export const COLUMNS = [
  't', 'm5', 'off', 'price', 'open', 'close', 'y', 'sig1m', 'z', 'hour', 'wd',
  'm5_ready', 'm5_net', 'm5_side', 'm5_fast', 'm5_agree', 'm5_bullW', 'm5_bearW', 'm5_vel', 'm5_turn', 'm5_conflict',
  'm5_volup', 'm5_early', 'm5_regime', 'm5_cov', 'm5_up', 'm5_n',
  ...SECTION_ORDER.map((id) => `sec_${id}`),
  'iTrend', 'iBos', 'iChoch', 'eTrend', 'eBos', 'eChoch', 'lvlUp', 'lvlDn', 'atr5', 'prevHigh', 'prevLow',
  'm15_net', 'm15_side', 'm15_fast', 'm15_up', 'm15_open', 'm15_off',
  'm1_net', 'm1_side', 'm1_fast', 'm1_up', 'm1_open',
];
const trendCode = (t) => (t === 'up' || t === 'Uptrend' || t === 1 ? 1 : t === 'down' || t === 'Downtrend' || t === -1 ? -1 : t == null ? '' : 0);

/** One row: the strategies at moment `at` of the M5 candle (bar: its final OHLC). */
export function rowOf(at, bar, sigma) {
  const f5 = at.frames.M5, m = f5.model, s = f5.snap, ses = f5.session;
  const open = bar.o;
  const left = (300 - at.off) / 60;
  const z = finite(sigma) && sigma > 0 ? Math.log(at.price / open) / (sigma * Math.sqrt(left)) : null;
  const d = new Date(at.tau);
  const y = bar.c > bar.o ? 1 : bar.c < bar.o ? 0 : -1;
  const sec = Object.fromEntries((m?.rows ?? []).map((r) => [r.id, finite(r.bull) ? r.bull - 50 : null]));
  const lv = ses?.levels ?? [];
  const up = lv.filter((l) => l.price > at.price).map((l) => l.price - at.price);
  const dn = lv.filter((l) => l.price < at.price).map((l) => at.price - l.price);
  const st = s?.structure ?? {};
  const f15 = at.frames.M15, f1 = at.frames.M1;
  const fr = (f) => [num(f?.model?.ready ? f.model.net : null, 2), sideCode(f?.model?.side) ?? '', num(f?.model?.pointer?.net, 2), num(f?.model?.bull?.close, 4)];
  const vals = [
    at.tau, at.m5, at.off, at.price, open, bar.c, y, num(sigma, 7), num(z, 4), d.getUTCHours(), d.getUTCDay(),
    bool(m?.ready), num(m?.ready ? m.net : null, 2), sideCode(m?.side) ?? '', num(m?.pointer?.net, 2), num(m?.agree?.weight, 0),
    num(m?.bull?.weight, 0), num(m?.bear?.weight, 0), num(m?.velocity?.delta, 2), bool(m?.turning), bool(m?.conflict),
    bool(m?.volUp), bool(m?.early), m?.regime ? REGIMES.indexOf(m.regime) : '', num(m?.coverage, 0), num(m?.bull?.close, 4), num(m?.closeN, 0),
    ...SECTION_ORDER.map((id) => num(sec[id], 2)),
    trendCode(st.internal?.trend), num(st.internal?.bos, 0), num(st.internal?.choch, 0),
    trendCode(st.external?.trend), num(st.external?.bos, 0), num(st.external?.choch, 0),
    num(up.length ? Math.min(...up) : null, 2), num(dn.length ? Math.min(...dn) : null, 2), num(ses?.context?.atr, 2),
    num(ses?.context?.prevHigh != null ? ses.context.prevHigh - at.price : null, 2), num(ses?.context?.prevLow != null ? at.price - ses.context.prevLow : null, 2),
    ...fr(f15), num(f15?.session?.open, 2), f15?.session ? (at.tau - f15.session.openTime) / 1000 : '',
    ...fr(f1), num(f1?.session?.open, 2),
  ];
  return vals.join(',');
}

function dayList(from, to) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
const zipOf = (dir, day) => join(dir, `BTCUSDT-1s-${day}.zip`);

/** Worker: replays days[] after `warm` days of history, writes one CSV per day. */
async function work({ zips, days, warm, out }) {
  const hist = new History();
  const first = Date.parse(`${days[0]}T00:00:00Z`);
  const warmDays = dayList(new Date(first - warm * DAY).toISOString().slice(0, 10), new Date(first - DAY).toISOString().slice(0, 10));
  const rp = new Replayer({ hist });
  for (const day of warmDays) {
    if (!existsSync(zipOf(zips, day))) continue;
    const secs = readDayZip(zipOf(zips, day));
    hist.addDay(secs);
    // the last warm day runs the sessions so the first replayed candles have their meters
    if (day === warmDays[warmDays.length - 1]) rp.day(secs, () => {}, Infinity);
  }
  for (const day of days) {
    const file = join(out, `${day}.csv`);
    const secs = readDayZip(zipOf(zips, day));
    hist.addDay(secs);
    const lines = [COLUMNS.join(',')];
    const sigmas = new Map();
    const dayStart = Date.parse(`${day}T00:00:00Z`);
    const bars = new Map(upTo(hist.m5, dayStart + DAY, 300).map((b) => [b.t, b]));
    rp.day(secs, (at) => {
      if (at.off < 5 || at.off > 295 || !at.frames.M5.session) return;
      const bar = bars.get(at.m5);
      if (!bar) return;
      if (!sigmas.has(at.m5)) sigmas.set(at.m5, sigmaOf(upTo(hist.m1, at.m5, 61)));
      lines.push(rowOf(at, bar, sigmas.get(at.m5)));
    });
    writeFileSync(file, lines.join('\n') + '\n');
    process.send?.({ day, rows: lines.length - 1 });
  }
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  if (process.argv.includes('--worker')) {
    process.on('message', async (job) => { await work(job); process.exit(0); });
    return;
  }
  const zips = arg('zips'), out = arg('out', '.research'), warm = +arg('warm', 30), workers = +arg('workers', 4);
  const days = dayList(arg('from'), arg('to')).filter((d) => !existsSync(join(out, `${d}.csv`)));
  mkdirSync(out, { recursive: true });
  const size = Math.ceil(days.length / workers);
  const jobs = [];
  for (let k = 0; k < workers && k * size < days.length; k++) {
    const part = days.slice(k * size, (k + 1) * size);
    jobs.push(new Promise((resolve) => {
      const child = fork(fileURLToPath(import.meta.url), ['--worker']);
      child.on('message', (m) => console.log(`${m.day}: ${m.rows} rows`));
      child.on('exit', resolve);
      child.send({ zips, days: part, warm, out });
    }));
  }
  await Promise.all(jobs);
  console.log('done');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
