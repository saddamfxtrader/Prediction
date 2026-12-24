/* A quick look at one design's moments, large: node tools/look.mjs A out.png [shape] [scale] */
import { page } from './server.mjs';
const [, , d, out, shape = '16:9', share = '0.7', lines = '2.2', cols = '2', w = '620'] = process.argv, only = process.env.ONLY;
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222;padding:8px;color:#ddd;font:13px sans-serif;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:8px}canvas{width:${w}px;display:block}</style><body><script type="module">
import { start, models, crop } from '/mockups/trendline-rows/lib/scene.js'; await start();
for (const m of Object.values(models)) { if (${JSON.stringify(only ?? '')} && !${JSON.stringify(only ?? '')}.split(',').includes(m.id)) continue; const el = document.createElement('div'); el.textContent = m.id + ' ' + m.of; const cv = document.createElement('canvas'); el.append(cv); document.body.append(el); const r = crop(cv, m.model, m.rows, ${JSON.stringify(d)}, { shape: ${JSON.stringify(shape)}, share: ${share}, lines: ${lines} }); el.append(' width ' + (r.box ? ((r.box.x1 - r.box.x0) / r.G.s).toFixed(1) + ' s of ' + ((r.G.right - r.G.x) / r.G.s).toFixed(1) : '')); }
window.ready = true;</script>`;
const p = await page(html, { extra: { data: process.env.ROWS_DATA }, viewport: { width: +cols * (+w + 8) + 16, height: 600 } }); await p.page.screenshot({ path: out, fullPage: true }); await p.close();
