/*
 * Pixel check: with no pattern the floating window's picture is what it was before the double tops
 * and bottoms came, pixel for pixel. Takes src/ui/pipDraw.js as it was at a git commit (default:
 * where this branch left origin/main) and draws the very same real moments with it and with the
 * pipDraw.js of the working tree, in Chromium: the model without the `doubles` key, with it null,
 * with a reading that has no pattern, and with broken readings (bad time, bad ATR, a pattern with no
 * points, not a reading at all); at three window shapes, live and dimmed; counts the bytes that
 * differ. The control: with the pattern drawn the pictures must differ (the check can see a change).
 * Exit code 1 if any byte differs or the control misses.
 *   node mockups/doubles/tools/pixel-check.mjs [commit] [moments=120]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { start } from '../../tools/serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const ref = process.argv[2] ?? git('merge-base', 'HEAD', 'origin/main');
const moments = Number(process.argv[3] ?? 120);
const old = git('show', `${ref}:src/ui/pipDraw.js`);
if (old.includes('doubleDraw.js')) throw new Error(`${ref} already has the double tops / bottoms: give the commit before them`);
// the old file beside the mockup, its imports pointed at src/ (it never imports the double tops / bottoms)
const dir = path.join(root, 'mockups/doubles/.pixel-check');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'pipDraw.before.js'), old.replace(/from '\.\.\//g, "from '../../../src/").replace(/from '\.\//g, "from '../../../src/ui/"));
fs.writeFileSync(path.join(dir, 'blank.html'), '<!doctype html><meta charset="utf-8"><title>pixel check</title>');

const { browser, url, close } = await start();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/doubles/.pixel-check/blank.html`);
  const out = await page.evaluate(async (moments) => {
    const { drawPip: before } = await import('/mockups/doubles/.pixel-check/pipDraw.before.js');
    const { drawPip: now } = await import('/src/ui/pipDraw.js');
    const { makeSim } = await import('/mockups/trendlines/lib/sim.js');
    const { modelsAt, frameOf } = await import('/mockups/doubles/lib/pictures.js');
    const data = await (await fetch('/mockups/doubles/data/candles.json')).json();
    const sim = makeSim(data);
    const m5 = sim.C.M5, first = m5.findIndex((b) => b.t >= data.replayFrom);
    const step = Math.max(1, Math.floor((m5.length - 2 - first) / moments));
    const draw = (fn, model, frame) => {
      const cv = document.createElement('canvas');
      cv.width = frame.width; cv.height = frame.height;
      const c = cv.getContext('2d');
      fn(c, model, { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base });
      return c.getImageData(0, 0, cv.width, cv.height).data;
    };
    const differ = (a, b) => { let n = 0; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) n++; return n; };
    let pictures = 0, bytes = 0, withPat = 0, pixels = 0, control = 0, worst = null;
    for (let i = first; i < m5.length - 1; i += step) {
      for (const live of [true, false]) {
        const ms = modelsAt(sim, m5[i].t, 1 + (i % 5), { live });
        const r = ms.reading ?? { t: m5[i - 1].t, a: 1 };
        if (ms.reading?.pat) withPat++;
        const none = [
          ms.model,
          { ...ms.model, doubles: null },
          { ...ms.model, doubles: { ...r, pat: null } },
          { ...ms.model, doubles: { ...r, t: NaN } },
          { ...ms.model, doubles: { ...r, a: 0 } },
          { ...ms.model, doubles: { ...r, pat: { id: 'x', s: 1, st: 'armed' } } },
          { ...ms.model, doubles: 'junk' },
        ];
        for (const shape of ['16:9', '1:1', '9:16']) {
          const frame = frameOf(shape);
          const a = draw(before, ms.model, frame);
          for (const model of none) {
            const d = differ(a, draw(now, model, frame));
            if (d && !worst) worst = { T: new Date(m5[i].t).toISOString(), shape, live };
            bytes += d;
            pictures++;
          }
          pixels += a.length / 4;
          if (ms.reading?.pat && shape === '16:9' && differ(a, draw(now, ms.after, frame)) > 0) control++;
        }
      }
    }
    return { pictures, bytes, withPat, pixels, control, worst };
  }, moments);
  console.log(`base ${ref.slice(0, 12)} · ${out.pictures} pictures compared (${out.pixels.toLocaleString('en-US')} pixels of the old file's pictures, 3 shapes, live and dimmed, 7 "no pattern" models each) · bytes that differ: ${out.bytes}${out.worst ? ' · first at ' + JSON.stringify(out.worst) : ''}`);
  console.log(`control: with the pattern drawn, ${out.control} of the ${out.withPat} moments that had one differ (16:9)`);
  fs.writeFileSync(path.join(root, 'mockups/doubles/data/pixel-check.json'), JSON.stringify({ at: new Date().toISOString(), base: ref, ...out }, null, 1));
  process.exitCode = out.bytes === 0 && out.control === out.withPat ? 0 : 1;
} finally {
  await close();
  fs.rmSync(dir, { recursive: true, force: true });
}
