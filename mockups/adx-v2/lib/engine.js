/*
 * The app's ADX engine as it was before the trend engine v2 (before/trend.js) at every candle, worked out once on all cores and kept
 * in .data/<name>.i8: three numbers a candle (Micro, Middle, Main: bullish − bearish), −128 before it can be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { trendTools, trendNets, TREND_BEHIND } from '../before/trend.js';
import { ROOT, load, trendless, objects } from './candles.js';

const SELF = fileURLToPath(import.meta.url), PART = 6000;
/** The old engine's code as it was in src/ (without the copy's own first line and path): the kept numbers carry its hash. */
const OLD = fs.readFileSync(path.join(ROOT, 'before/trend.js'), 'utf8').replace(/^.*\n/, '').replace('../../../src/analyzers/range.js', './range.js');
const candlesOf = (tf, noise) => (noise ? trendless(load(tf), noise) : load(tf));

if (!isMainThread && workerData?.adx) {
  const { tf, noise, from, to } = workerData, k = candlesOf(tf, noise), out = new Int8Array(3 * (to - from)).fill(-128);
  for (let a = from; a < to; a += PART) {
    const b = Math.min(to, a + PART), s = Math.max(0, a - TREND_BEHIND);
    for (const r of trendNets(trendTools(objects(k, s, b)), { from: k.t[a] })) {
      const i = 3 * ((r.t - k.t[from]) / (k.t[1] - k.t[0]));
      out[i] = r.micro ?? -128; out[i + 1] = r.middle ?? -128; out[i + 2] = r.main ?? -128;
    }
  }
  parentPort.postMessage(out);
}

/** The three numbers of every candle: Int8Array of 3 × n. noise: the seed of the trendless twin, 0 = the real candles. */
export async function engineNets(tf, noise = 0, cores = 4) {
  const code = crypto.createHash('sha256').update(OLD).digest('hex').slice(0, 8);
  const file = path.join(ROOT, '.data', `${tf}${noise ? `-noise${noise}` : ''}-${code}.i8`);
  if (fs.existsSync(file)) { const b = fs.readFileSync(file); return new Int8Array(b.buffer, b.byteOffset, b.byteLength); }
  const { n } = load(tf), cut = (i) => Math.round((i * n) / cores);
  const parts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(SELF, { workerData: { adx: true, tf, noise, from: cut(i), to: cut(i + 1) } });
    w.once('message', ok); w.once('error', no);
  })));
  const all = new Int8Array(3 * n);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  fs.writeFileSync(file, all);
  return all;
}
