/*
 * The app (src/) does exactly what the approved mockup did → data/check-app.json. The mockup is the app before the plan with lib/changes.mjs in it (the look B).
 *   models    what the picture is given at every moment, in the window and on the dashboard, and after every close: those that differ                       → 0
 *   pictures  px that differ, every moment in three window shapes and on the dashboard                                                                    → 0
 *   closes    closes of December 2025 … May 2026 and of 2019 – 2020 whose row is another one than the mockup's                                             → 0
 *   reload    of them, every STEPth judged as the page does it, from its own newest 999 candles: another word than when read back from more candles         → 0
 *   node tools/check-app.mjs <the folder of tools/models.mjs> <the folder mockups/rsi-pullback with its .data and .sealed>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, REPO, MOMENTS } from '../lib/moments.mjs';
import { build } from '../lib/build.mjs';
import { PICK } from '../lib/changes.mjs';
import { page } from './server.mjs';
const [, , models, from, part, tmp] = process.argv, load = (root, f) => import(pathToFileURL(path.join(root, f)).href), SRC = path.join(REPO, 'src'), M5 = 300_000, M15 = 900_000, STEP = 41, WARM = 1500, CHUNK = 9000, OF = 4;
if (part === 'models') {
  const { market } = await import('../lib/market.mjs'), app = await market(SRC), M = JSON.parse(fs.readFileSync(path.join(models, 'models.json'))), was = JSON.parse(fs.readFileSync(path.join(models, 'closes.json'))), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const seen = Object.fromEntries(MOMENTS.map((m) => [m.id, { pip: app.modelAt(m), board: app.modelAt(m, { board: true }) }])), closes = app.closes(was[0].t);
  const differ = MOMENTS.flatMap((m) => ['pip', 'board'].filter((k) => !same(JSON.parse(JSON.stringify(seen[m.id][k])), M[m.id][k === 'pip' ? 'plan' : 'planBoard'])).map((k) => `${m.id} ${k}`)).concat(closes.filter((x, i) => !same(x.rsi, was[i].plan) || !same(JSON.parse(JSON.stringify(x.trend)), was[i].trend)).map((x) => new Date(x.t).toISOString()));
  fs.writeFileSync(path.join(tmp, 'models.json'), JSON.stringify({ moments: 2 * MOMENTS.length, closes: closes.length, differ })); process.exit();
}
if (part) {
  const K = await import(pathToFileURL(path.resolve(from, 'lib/candles.js')).href), A = await load(SRC, 'analyzers/rsi.js'), B = await load(path.join(tmp, 'src'), 'analyzers/rsi.js'), out = { closes: 0, differ: 0, reloads: 0, reloadDiffers: 0, setups: 0, entries: 0 }, U = Date.UTC;
  const say = (r) => [r.state, r.dir, r.reason, r.score, r.held ?? 0, r.candle === true, Math.round(1e6 * r.depth)].join();
  for (const [set, a0, a1] of [['work', U(2025, 11, 1), U(2026, 5, 1)], ['sealed', U(2019, 0, 13), U(2021, 0, 1)]]) {
    const five = K.load('M5', set), high = K.load('M15', set), first = K.placeOf(five.t, a0), end = K.placeOf(five.t, a1);
    for (let q = +part, i0; (i0 = first + q * CHUNK) < end; q += OF) {
      const i1 = Math.min(end, i0 + CHUNK), a = i0 - WARM, list = K.objects(five, a, i1), m15 = K.objects(high, K.placeOf(high.t, list[0].t - 1000 * M15), K.placeOf(high.t, list.at(-1).t + M5 - M15 + 1)); if (m15.length < 1000) continue;
      const R = A.pullbackHistory(A.rsiHistory(list, M5), m15).rows, S = B.pullbackHistory(B.rsiHistory(list, M5), m15).rows;
      for (let i = WARM; i < list.length; i++) {
        out.closes++; if (say(R[i]) !== say(S[i])) out.differ++; if (R[i].state === 'setup') out.setups++; if (R[i].state === 'entry') out.entries++;
        if (i % STEP) continue;
        const done = m15.filter((b) => b.t + M15 <= list[i].t + M5).slice(-999); if (done.length < 999 || list[i].t - list[i - 998].t !== 998 * M5) continue; // (not over a gap of the archive)
        out.reloads++; if (say(A.pullbackHistory(A.rsiHistory(list.slice(i - 998, i + 1), M5), done).rows.at(-1)) !== say(R[i])) out.reloadDiffers++;
      }
    }
  }
  fs.writeFileSync(path.join(tmp, `${part}.json`), JSON.stringify(out)); process.exit();
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'check-app-')); build(PICK, work);
const run = (p) => new Promise((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), models, from, p, work], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(p)) : ok())));
const pictures = async () => {
  const p = await page(`<!doctype html><meta charset="utf-8"><body><script type="module">
import { start, models, pip, modelOf } from '/mockups/pullback-helper/lib/scene.js'; await start();
const DASH = { frame: { width: 1040, height: 1654, base: 1654, radius: 26.25 }, view: { offset: 0 } }, out = { pictures: 0, px: 0 };
const draw = (look, m, o) => { const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }); pip(cv, look, m, o); return new Uint32Array(c.getImageData(0, 0, cv.width, cv.height).data.buffer); };
for (const id of Object.keys(models)) for (const o of [{ shape: '16:9' }, { shape: '1:1' }, { shape: '9:16' }, DASH]) { const m = modelOf(id, 'B', o === DASH), a = draw('app', m, o), b = draw('B', m, o); out.pictures++; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) out.px++; }
window.out = out; window.ready = true;</script>`, { data: models }), r = await p.page.evaluate(() => window.out); await p.close(); return r;
};
const [pics] = await Promise.all([pictures(), run('models'), ...Array.from({ length: OF }, (_, k) => run(String(k)))]);
const parts = Array.from({ length: OF }, (_, k) => JSON.parse(fs.readFileSync(path.join(work, `${k}.json`)))), out = { models: JSON.parse(fs.readFileSync(path.join(work, 'models.json'))), pictures: pics, archive: Object.fromEntries(Object.keys(parts[0]).map((k) => [k, parts.reduce((s, x) => s + x[k], 0)])) };
out.ok = !out.models.differ.length && !out.pictures.px && !out.archive.differ && !out.archive.reloadDiffers;
fs.writeFileSync(path.join(ROOT, 'data/check-app.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out)); process.exit(out.ok ? 0 : 1);
