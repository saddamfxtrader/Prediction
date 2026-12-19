/*
 * Pixel check: with no trendlines the floating window's picture is what it was before the
 * trendlines came, pixel for pixel. Takes src/ui/pipDraw.js as it was at a git commit (default:
 * where this branch left origin/main), and draws the very same real moments with it and with the
 * pipDraw.js of the working tree (the model without the `trendlines` key, with it null, and with
 * a reading that has no line), in Chromium, at three window shapes, live and dimmed; counts the
 * bytes that differ. Exit code 1 if any does.
 *   node mockups/trendlines/tools/pixel-check.mjs [commit] [moments=90]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { start } from '../../tools/serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const ref = process.argv[2] ?? git('merge-base', 'HEAD', 'origin/main');
const moments = Number(process.argv[3] ?? 90);
const old = git('show', `${ref}:src/ui/pipDraw.js`);
if (old.includes('trendDraw.js')) throw new Error(`${ref} already has the trendlines: give the commit before them`);
// the old file beside the mockup, its imports pointed at src/ (it never imports the trendlines)
const dir = path.join(root, 'mockups/trendlines/.pixel-check');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'pipDraw.before.js'), old.replace(/from '\.\.\//g, "from '../../../src/").replace(/from '\.\//g, "from '../../../src/ui/"));
fs.writeFileSync(path.join(dir, 'blank.html'), '<!doctype html><meta charset="utf-8"><title>pixel check</title>');

const { browser, url, close } = await start();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/trendlines/.pixel-check/blank.html`);
  const out = await page.evaluate(async (moments) => {
    const { drawPip: before } = await import('/mockups/trendlines/.pixel-check/pipDraw.before.js');
    const { drawPip: now } = await import('/src/ui/pipDraw.js');
    const { makeSim } = await import('/mockups/trendlines/lib/sim.js');
    const { modelsAt, frameOf } = await import('/mockups/trendlines/lib/pictures.js');
    const data = await (await fetch('/mockups/trendlines/data/candles.json')).json();
    const sim = makeSim(data);
    const m5 = sim.C.M5, first = m5.findIndex((b) => b.t >= data.M1[0][0] + 1000 * 60_000);
    const step = Math.max(1, Math.floor((m5.length - 2 - first) / moments));
    const draw = (fn, model, frame) => {
      const cv = document.createElement('canvas');
      cv.width = frame.width; cv.height = frame.height;
      const c = cv.getContext('2d');
      fn(c, model, { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base });
      return c.getImageData(0, 0, cv.width, cv.height).data;
    };
    const differ = (a, b) => { let n = 0; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) n++; return n; };
    let pictures = 0, bytes = 0, withLines = 0, pixels = 0, control = 0;
    for (let i = first; i < m5.length - 1; i += step) {
      for (const live of [true, false]) {
        const ms = modelsAt(sim, m5[i].t, 1 + (i % 5), { live });
        if (ms.reading?.lines.length) withLines++;
        for (const shape of ['16:9', '1:1', '9:16']) {
          const frame = frameOf(shape);
          const a = draw(before, ms.model, frame);
          for (const model of [ms.model, { ...ms.model, trendlines: null }, { ...ms.model, trendlines: { ...(ms.reading ?? { t: 1, a: 1 }), lines: [] } }]) {
            bytes += differ(a, draw(now, model, frame));
            pictures++;
          }
          pixels += a.length / 4;
          // the control: with the reading in the model the pictures must differ (the check can see a change)
          if (ms.reading?.lines.length && shape === '16:9' && differ(a, draw(now, ms.after, frame)) > 0) control++;
        }
      }
    }
    return { pictures, bytes, withLines, pixels, control };
  }, moments);
  console.log(`base ${ref.slice(0, 12)} · ${out.pictures} pictures compared (${out.pixels.toLocaleString('en-US')} pixels of the old file's pictures; ${out.withLines} of the moments had lines to hide) · bytes that differ: ${out.bytes}`);
  console.log(`control: with the lines drawn, ${out.control} of those ${out.withLines} moments differ (16:9)`);
  process.exitCode = out.bytes === 0 && out.control === out.withLines ? 0 : 1;
} finally {
  await close();
  fs.rmSync(dir, { recursive: true, force: true });
}
