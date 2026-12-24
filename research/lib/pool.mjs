/* Work split over the machine's cores by time: each worker loads its own part of the candles (with a warm-up before it) and runs the job on it. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { load } from './data.mjs';
const DAY = 86_400_000;
export const FROM = Date.UTC(2024, 11, 1), TO = Date.UTC(2026, 11, 1);
/** Runs `job` (a module exporting run(C, { from, to, ...args })) on [from, to) in `parts` pieces at once; returns their results in time order. warm: days before each piece. */
export async function split(job, args = {}, { from = FROM + 30 * DAY, to = TO, parts = os.availableParallelism(), warm = 30 } = {}) {
  const cut = Array.from({ length: parts + 1 }, (_, i) => Math.round((from + ((to - from) * i) / parts) / DAY) * DAY);
  return Promise.all(cut.slice(0, -1).map((a, i) => new Promise((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { job, args: { ...args, from: a, to: cut[i + 1], part: i }, load: { from: a - warm * DAY, to: cut[i + 1] + (args.after ?? 0) * DAY } } });
    w.once('message', ok); w.once('error', bad);
  })));
}
if (!isMainThread) { const { run } = await import(workerData.job); parentPort.postMessage(await run(load(workerData.load), workerData.args)); }
