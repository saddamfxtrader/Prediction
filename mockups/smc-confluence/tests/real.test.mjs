/* §16, tests 2 and 3, on real candles (from before 14 July 2026): nothing later is ever looked at, and upside down everything is upside down. 320 moments, about half of them around a signal. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
const COUNT = 320, PARTS = 4, all = Promise.all([...Array(PARTS).keys()].map((part) => new Promise((ok, no) => { const w = new Worker(new URL('./real.worker.mjs', import.meta.url), { workerData: { part, parts: PARTS, count: COUNT } }); w.once('message', ok); w.once('error', no); })));
const show = (l) => JSON.stringify(l.slice(0, 4)).slice(0, 1500);
test('test 2: the answer of T stays the same, letter for letter, when 300 more candles are there', async (t) => { const r = await all, bad = r.flatMap((x) => x.ahead), n = r.reduce((s, x) => s + x.n, 0), said = {}; for (const x of r) for (const [k, v] of Object.entries(x.said)) said[k] = (said[k] ?? 0) + v; t.diagnostic(`${n} moments: ${JSON.stringify(said)}`); assert.ok(n >= 300); assert.equal(bad.length, 0, show(bad)); });
test('test 3: upside down BUY is SELL and the percents change places', async (t) => { const r = await all, bad = r.flatMap((x) => x.mirror), v = [0, 1, 2].map((k) => r.reduce((a, x) => a + x.level[k], 0)); t.diagnostic(`the app's own engines, asked upside down ${v[0]} times: the key level said something else ${v[1]} times, the trendlines ${v[2]} times`); assert.equal(bad.length, 0, `${bad.length} moments: ${show(bad)}`); });
test('test 5 on the same moments: no event counts more than twice', async () => { const bad = (await all).flatMap((x) => x.twice); assert.equal(bad.length, 0, show(bad)); });
