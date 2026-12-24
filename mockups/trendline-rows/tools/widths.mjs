/* The widths of the letters in the app's font as this browser draws it, in letter sizes → data/widths.json   node tools/widths.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from './server.mjs';
const p = await page('<!doctype html><body><script>window.ready = true</script>');
const W = await p.page.evaluate(() => { const c = document.createElement('canvas').getContext('2d'), out = {}; c.font = '800 200px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'; const all = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '▲▼△▽–−·×✓′'; for (const x of all) out[x] = Math.round(c.measureText(x).width * 5) / 1000; return out; });
await p.close(); fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/widths.json'), JSON.stringify(W));
