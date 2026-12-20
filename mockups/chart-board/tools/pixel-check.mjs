/*
 * Pixel check: the floating window's picture is what it was before the dashboard's chart came, pixel for
 * pixel. Takes src/ui/pipDraw.js as it was at a git commit (default: where this branch left origin/main) and
 * draws the very same real moments with it and with the pipDraw.js of the working tree, in Chromium, the way
 * the floating window draws (no view): the whole model (every engine), at three window shapes, live and
 * dimmed; counts the bytes that differ. The control: the dashboard's view (scrolled back) must differ.
 * Exit code 1 if any byte differs or the control misses.
 *   node mockups/chart-board/tools/pixel-check.mjs [commit] [moments=160]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { start } from '../../tools/serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
const ref = process.argv[2] ?? git('merge-base', 'HEAD', 'origin/main');
const moments = Number(process.argv[3] ?? 160);
const old = git('show', `${ref}:src/ui/pipDraw.js`);
if (old.includes('chartView')) throw new Error(`${ref} already has the view: give the commit before it`);
const dir = path.join(root, 'mockups/chart-board/.before');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'pipDraw.before.js'), old.replace(/from '\.\.\//g, "from '../../../src/").replace(/from '\.\//g, "from '../../../src/ui/"));
fs.writeFileSync(path.join(dir, 'blank.html'), '<!doctype html><meta charset="utf-8"><title>pixel check</title>');

const { browser, url, close } = await start();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}/mockups/chart-board/.before/blank.html`);
  const out = await page.evaluate(async (moments) => {
    const { drawPip: before } = await import('/mockups/chart-board/.before/pipDraw.before.js');
    const { drawPip: now } = await import('/src/ui/pipDraw.js');
    const { makeSim } = await import('/mockups/trendlines/lib/sim.js');
    const { modelsAt, frameOf } = await import('/mockups/patterns/lib/pictures.js');
    const data = await (await fetch('/mockups/doubles/data/candles.json')).json();
    const sim = makeSim(data);
    const m5 = sim.C.M5, first = m5.findIndex((b) => b.t >= data.replayFrom);
    const step = Math.max(1, Math.floor((m5.length - 2 - first) / moments));
    const draw = (fn, model, frame, view) => {
      const cv = document.createElement('canvas');
      cv.width = frame.width; cv.height = frame.height;
      const c = cv.getContext('2d');
      fn(c, model, { width: frame.width, height: frame.height, radius: frame.radius, base: frame.base, ...(view ? { view } : {}) });
      return c.getImageData(0, 0, cv.width, cv.height).data;
    };
    const differ = (a, b) => { let n = 0; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) n++; return n; };
    let pictures = 0, bytes = 0, pixels = 0, control = 0, controls = 0, worst = null;
    for (let i = first; i < m5.length - 1; i += step) {
      for (const live of [true, false]) {
        const { after: model } = modelsAt(sim, m5[i].t, 1 + (i % 5), { live });
        for (const shape of ['16:9', '1:1', '9:16']) {
          const frame = frameOf(shape);
          const a = draw(before, model, frame), d = differ(a, draw(now, model, frame));
          if (d && !worst) worst = { T: new Date(m5[i].t).toISOString(), shape, live };
          bytes += d;
          pictures++;
          pixels += a.length / 4;
          if (live && shape === '16:9') { controls++; if (differ(a, draw(now, model, frame, { offset: 6 })) > 0) control++; }
        }
      }
    }
    return { pictures, bytes, pixels, control, controls, worst };
  }, moments);
  console.log(`base ${ref.slice(0, 12)} · ${out.pictures} pictures compared (${out.pixels.toLocaleString('en-US')} pixels, 3 shapes, live and dimmed, every engine) · bytes that differ: ${out.bytes}${out.worst ? ' · first at ' + JSON.stringify(out.worst) : ''}`);
  console.log(`control: scrolled back 6 candles (the dashboard's view), ${out.control} of ${out.controls} pictures differ`);
  fs.mkdirSync(path.join(root, 'mockups/chart-board/data'), { recursive: true });
  fs.writeFileSync(path.join(root, 'mockups/chart-board/data/pixel-check.json'), JSON.stringify({ at: new Date().toISOString(), base: ref, ...out }, null, 1));
  process.exitCode = out.bytes === 0 && out.control === out.controls ? 0 : 1;
} finally {
  await close();
  fs.rmSync(dir, { recursive: true, force: true });
}
